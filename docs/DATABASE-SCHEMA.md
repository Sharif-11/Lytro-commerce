# Database schema design — full platform

Status: draft v1, for review before implementation. PostgreSQL 16+. Companion to `SRS.md` / `SRS-detailed.md`; requirement IDs are cited throughout so this design stays traceable.

**Scope.** Every module in the SRS: multi-tenant foundation, catalogue, orders, couriers, payments, balance/billing (including plan lifecycle, add-ons, pay-as-you-go), SMS and notifications, chat and AI, fraud checking, the SMS listener app, tenant-configured webhooks, the notice board, and the operator console. Sections 1–5 are the foundation (unchanged from the first draft); sections 6 onward add every remaining module. This is still a design for **Path A's build order** to follow — build the foundation first, the rest in whatever sequence you choose — but every table now exists on paper so nothing downstream gets redesigned later.

**How every earlier scalability decision shows up here**, so it's easy to check nothing was dropped:

| Decision | Where it appears below |
| --- | --- |
| Control-plane schema separate from tenant data (SCL-06) | Two schemas: `control` and `tenant`, no cross-schema FKs except by value |
| Cell identifier, always 1 at launch (SCL-07) | `cell_id` on `control.tenants`, read by the app, not joined on yet |
| Row-level security (DAT-03) | Policy on every `tenant.*` table, keyed to a session variable |
| One primary server at launch, read/write pool split from day one (DAT-19, DAT-56) | Called out in connection notes, not a schema concern but affects how the app opens connections |
| Canonical location list + courier areas, decoupled (CUS-08, CUS-10 to CUS-13) | `control.locations` and `control.courier_areas`, both platform-wide |
| Catalogue version for cache invalidation (CCH-02) | `tenant.catalogue_state` |
| Order creation unlimited, only handling counted (QTA-01/05/07) | `tenant.orders.handled_at` is the single column the counters key off |
| Delivery-charge Default/Adjustable modes (PRD-16, ORD-06a) | Columns on `tenant.products` / `tenant.product_variants` |
| Multi-identity sign-up, one tenant per channel (AUTH-08, TEN-15) | `control.subscriber_identities` with a unique link to at most one tenant per identity |
| Order line snapshots, never live references (ORD-46) | `tenant.order_lines` stores full copies, FK to product/variant is nullable and advisory only |
| Money never floating point (DAT-05) | `numeric(12,2)` throughout for money, `numeric(10,3)` for weight |

---

## 1. Two schemas, one database at launch

```
control.*   -- platform-wide: subscribers, tenants, plans, rates, canonical reference data
tenant.*    -- every table carries tenant_id; row-level security enforces isolation
```

At launch both live in the same PostgreSQL instance. The split is what lets a future cell (SCL-10) become "a `tenant` schema's worth of data, on its own server, with `control` staying central or being partitioned by cell" without redesigning tables — only where they're hosted changes.

**Rule enforced by convention and reviewed in migrations, not by the database itself:** application code never joins `control.*` to `tenant.*` directly in a query. Anything a tenant-scoped query needs from `control` (plan limits, rate values, canonical location names) is read separately and passed in, or cached. This is what SCL-06 requires ("no cross-schema joins in application code except through a module interface").

---

## 2. `control` schema

### 2.1 Identity and subscribers

```sql
CREATE TABLE control.subscribers (
    id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    password_hash   text,                -- null for an OAuth-only subscriber (AUTH-24)
    terms_version   text,                -- LEG-01: the terms of service accepted; null for staff an owner added, until
                                         -- they open a shop of their own, and for an account from before these were kept
    privacy_version text,                -- LEG-01: the privacy policy accepted, likewise
    terms_accepted_at timestamptz,       -- LEG-01: when, likewise
    created_at      timestamptz NOT NULL DEFAULT now(),
    last_sign_in_at timestamptz
);

CREATE TYPE control.identity_kind AS ENUM ('phone', 'email', 'google', 'facebook');

CREATE TABLE control.subscriber_identities (
    id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    subscriber_id   uuid NOT NULL REFERENCES control.subscribers(id),
    kind            control.identity_kind NOT NULL,
    value           text NOT NULL,        -- normalised phone (AUTH-02), lowercased email, or Facebook account id
    verified_at     timestamptz,          -- null while a staff phone waits for its owner's first code sign-in (D22)
    created_at      timestamptz NOT NULL DEFAULT now(),
    -- AUTH-08: each kind is independently unique platform-wide, never cross-checked against the other kinds
    UNIQUE (kind, value)
);
CREATE INDEX ON control.subscriber_identities (subscriber_id);
```

Why identities are their own table rather than three nullable columns on `subscribers`: AUTH-26 lets a subscriber add a second or third identity to the *same* account later (for recovery redundancy), which is a different thing from TEN-15's "one tenant per channel" rule below — modelling identities as rows lets both coexist without special-casing.

### 2.1a Sessions, one-time codes and sign-in failures

```sql
CREATE TABLE control.sessions (
    id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    token_hash          text NOT NULL UNIQUE,            -- SHA-256 of the cookie value, never the value (SEC-07)
    csrf_hash           text NOT NULL,                   -- SHA-256 of the per-session CSRF token (SEC-14)
    subscriber_id       uuid NOT NULL REFERENCES control.subscribers(id),
    tenant_id           uuid REFERENCES control.tenants(id),  -- null only between identity verification and shop creation (D13)
    user_id             uuid,                            -- staff user; null for the owner
    must_set_password   boolean NOT NULL DEFAULT false,  -- AUTH-19: blocks the dashboard until a password is saved
    sign_in_method      text NOT NULL DEFAULT 'code',    -- code | password | reset (AUTH-20)
    created_at          timestamptz NOT NULL DEFAULT now(),
    last_seen_at        timestamptz NOT NULL DEFAULT now(),
    expires_at          timestamptz NOT NULL,            -- seven days after sign-in (D1)
    revoked_at          timestamptz,
    user_agent          text,
    ip                  inet                             -- the client address behind the edge (D14)
);

CREATE TABLE control.verification_challenges (
    id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    destination     text NOT NULL,                       -- the phone or email address, normalised (AUTH-02)
    channel         text NOT NULL DEFAULT 'sms',         -- sms | email (AUTH-27)
    kind            text NOT NULL DEFAULT 'signin',      -- signin | reset (AUTH-17)
    code_hash       text NOT NULL,                       -- keyed hash, never the code (AUTH-05)
    attempts        integer NOT NULL DEFAULT 0,          -- AUTH-06: five wrong codes lock the challenge
    locked_until    timestamptz,
    expires_at      timestamptz NOT NULL,                -- five minutes (AUTH-05)
    consumed_at     timestamptz,                         -- single use
    requested_ip    inet,                                -- who asked (D14), for SMS-11's per-IP limit; null when unknown
    created_at      timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ON control.verification_challenges (destination, channel, created_at);
CREATE INDEX ON control.verification_challenges (requested_ip, created_at);   -- SMS-11 (Phase 7 Slice 7.1)

-- AUTH-21, SMS-04: the free essential SMS a shop's own use took, in SMS-09's units (D7-13). A row is removed when
-- its SMS never went out (SMS-08); what goes past the allowance is a balance charge instead, never a row here.
CREATE TABLE control.essential_sms_usage (
    id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id       uuid NOT NULL REFERENCES control.tenants(id),
    kind            text NOT NULL,                       -- otp
    units           integer NOT NULL,
    created_at      timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE control.sign_in_failures (
    id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    subscriber_id   uuid REFERENCES control.subscribers(id),  -- null when the number has no account
    operator_id     uuid REFERENCES control.operator_accounts(id),  -- an operator's sign-in (ADM-01); null otherwise
    ip              inet,                                     -- the client address (D14); stored, not used for the lock
    created_at      timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ON control.sign_in_failures (subscriber_id, created_at);
CREATE INDEX ON control.sign_in_failures (operator_id, created_at);
```

AUTH-14, ADM-01: five failures for one account, a seller's or an operator's, in fifteen minutes lock it. The count is taken over a sliding window from `sign_in_failures`, so old failures age out and nothing needs resetting.

### 2.1b OAuth sign-in states

```sql
CREATE TABLE control.oauth_states (
    id                      uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    state                   text NOT NULL UNIQUE,         -- single use (AUTH-24)
    provider                text NOT NULL,                -- google | facebook
    code_verifier           text NOT NULL,                -- PKCE verifier, never sent to the browser
    attach_to_subscriber_id uuid REFERENCES control.subscribers(id),  -- set when adding a provider to a signed-in account (AUTH-26)
    expires_at              timestamptz NOT NULL,         -- ten minutes
    consumed_at             timestamptz,
    created_at              timestamptz NOT NULL DEFAULT now()
);
```

The owner of a shop may be enrolled by phone, by email, or by a provider account. The owner's staff row (`tenant.users`) holds the phone or the email, whichever exists; its phone is nullable and its email is unique per shop (migration 0011).

### 2.2 Tenants

```sql
CREATE TYPE control.tenant_state AS ENUM
    ('trial', 'pay_as_you_go', 'active', 'grace', 'read_only', 'locked', 'archived', 'deleted');

CREATE TABLE control.tenants (
    id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    -- TEN-15 / OD-53: a tenant is created from exactly one identity; the partial unique index
    -- tenants_owner_identity_live_idx (below) enforces "at most one live tenant per identity" at the
    -- database. A deleted tenant doesn't count, so its owner can open a new shop on the same identity (LIF-21).
    owner_identity_id   uuid NOT NULL REFERENCES control.subscriber_identities(id),
    subscriber_id       uuid NOT NULL REFERENCES control.subscribers(id),
    cell_id             integer NOT NULL DEFAULT 1,      -- SCL-07: always 1 at launch
    shop_name           varchar(60) NOT NULL,             -- SEC-06/AUTH-01 cap
    slug                varchar(30) NOT NULL UNIQUE,       -- AUTH-11, immutable after creation
    state               control.tenant_state NOT NULL DEFAULT 'trial',
    plan_id             uuid REFERENCES control.plans(id),
    plan_snapshot        jsonb,                            -- PLN-02: frozen limits/features at purchase
    downgraded_at        timestamptz,                      -- DWN-12: the last downgrade or switch to
    downgrade_over_limit jsonb,                            -- pay-as-you-go, the limit keys it left over then,
    downgrade_final_warning_at timestamptz,                -- and DWN-14's warning; any later plan clears them
    period_start         timestamptz,
    period_end            timestamptz,
    balance_amount        numeric(12,2) NOT NULL DEFAULT 0,  -- BAL-01: one balance per subscriber; since
                                                              -- subscriber:tenant is 1:1 (AUTH-10), it lives
                                                              -- here rather than duplicated in `control.subscribers`.
                                                              -- BAL-02: moved only by a balance_ledger insert
                                                              -- (its trigger, migration 0055); any other change,
                                                              -- or a new row not at 0, is refused for every role
    balance_frozen         boolean NOT NULL DEFAULT false,
    created_at            timestamptz NOT NULL DEFAULT now(),
    suspended_at           timestamptz,
    suspended_reason       text,
    -- TVR-03 (Slice 5.2b, migration 0096): the shop's payment page alone suspended by Lytro, and why.
    payment_page_suspended_at     timestamptz,
    payment_page_suspended_reason text,
    -- TVR-04 (Slice 5.3, migration 0097): the operator's switch for the new-shop payment cap; null keeps its kind's
    -- default (on for pay-as-you-go, off on a plan).
    new_shop_cap           boolean,
    -- D2-11 (added 2026-10-13): cached, updated whenever an order-fee, product-fee or top-up
    -- ledger entry is written (the same denormalized pattern as balance_amount above). Read by
    -- the pay-as-you-go inactivity job (PYG-21) instead of scanning tenant.balance_ledger on
    -- every run. Null for a tenant that was never pay-as-you-go.
    last_activity_at      timestamptz,
    -- LIF-01: the owner's own intent to not renew, set/cleared by POST billing/cancel and
    -- .../cancel/undo. The state machine never reads this (LIF-02 already reaches `grace` at
    -- period end regardless) -- it exists only so the dashboard can show "cancelled, effective
    -- <date>" and offer "Undo". Added by migration 0031_lifecycle_cancellation.sql.
    cancelled_at           timestamptz,
    -- PYG-09, PYG-21: when the tenant entered `archived`; cleared when a plan or pay-as-you-go restores
    -- it. A pay-as-you-go shop's deletion clock (LIF-18, LIF-19) runs from here, since it has no period
    -- end. Added by migration 0047_tenant_archived_at.sql.
    archived_at            timestamptz,
    -- LIF-20/21/22: set once, when the deletion (LIF-19, at day 60 or on request, ADM-13) begins, under the
    -- row's lock (Phase 8 close-out, D8-88); the state turns 'deleted' when it ends, so set with any other
    -- state means a deletion that stopped part way, which the next lifecycle tick finishes. The row and its
    -- state ('deleted') persist after this is set -- deletion removes only the business data
    -- listed in LIF-19, not the tenant row itself (LIF-20 keeps the subscriber link, plan/payment
    -- history, balance and invoices reachable). Anchors the 30-day subdomain-reservation window
    -- (LIF-21) and the 30-day backup-retention window (LIF-22).
    deleted_at            timestamptz,
    kyc_status             text NOT NULL DEFAULT 'unverified'   -- KYC-16: unverified | pending | verified | revoked
                           CHECK (kyc_status IN ('unverified', 'pending', 'verified', 'revoked')),
    -- PLN-15: the auto-buy switches for bandwidth (unused since D9-31) and request packs, off by default. Added by migration
    -- 0076_addon_packs.sql.
    auto_buy_bandwidth     boolean NOT NULL DEFAULT false,
    auto_buy_requests      boolean NOT NULL DEFAULT false,
    -- TEN-30, SFT-21 (UI/UX batch 2, migration 0138_shop_chat_contacts.sql): the shop's chat contacts, beside
    -- its contact phone, email and business address, each null until set and cleared at the day-60 deletion
    -- (LIF-19): a WhatsApp number in its local form (01XXXXXXXXX), a Messenger username, and a Facebook page
    -- link kept as https://www.facebook.com/<page>. The storefront builds wa.me/88<number> and m.me/<username>.
    whatsapp               varchar(30),
    messenger              varchar(100),
    facebook_page          varchar(300)
);
CREATE INDEX ON control.tenants (subscriber_id);
CREATE INDEX ON control.tenants (state);
CREATE INDEX ON control.tenants (cell_id);

CREATE TABLE control.tenant_domains (
    id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id       uuid NOT NULL REFERENCES control.tenants(id),
    hostname        text NOT NULL,
    status          text NOT NULL DEFAULT 'pending', -- pending | active | failed | removed
    verified_at     timestamptz,
    created_at      timestamptz NOT NULL DEFAULT now(),
    -- Slice 13 (0087_custom_domains.sql): the twin (megh.com and www.megh.com) and whether its record points here;
    -- when the 72-hour wait began; the last check; checks running that missed an active domain's record, and when
    -- that sent it back to waiting; when it was removed.
    twin            text NOT NULL,
    twin_active     boolean NOT NULL DEFAULT false,
    pending_since   timestamptz NOT NULL DEFAULT now(),
    checked_at      timestamptz,
    missed_checks   smallint NOT NULL DEFAULT 0,
    lost_at         timestamptz,
    removed_at      timestamptz
);
CREATE INDEX ON control.tenant_domains (tenant_id);
-- TEN-12: an active domain belongs to one tenant platform-wide (kept while its plan does not include it, DWN-10); a
-- waiting one holds no name, since only the shop its records name can verify it. TEN-09: one domain a shop.
CREATE UNIQUE INDEX tenant_domains_active_hostname ON control.tenant_domains (hostname) WHERE status = 'active';
CREATE UNIQUE INDEX tenant_domains_one_per_shop ON control.tenant_domains (tenant_id) WHERE status <> 'removed';
-- TEN-24/25/27: this table plus tenants.slug is the entire data the host resolver reads,
-- cached in process memory for ~60s per TEN-27.
```

### 2.3 Plans, billing terms, rates

```sql
CREATE TABLE control.plans (
    id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    name            text NOT NULL,
    description     text,                       -- PLN-01
    rank            integer NOT NULL,           -- PLN-16: unique among for-sale plans
    for_sale        boolean NOT NULL DEFAULT true, -- PLN-10: not-for-sale plans never returned to tenants
    version         integer NOT NULL DEFAULT 1,
    limits          jsonb NOT NULL,             -- seats, products, storage, order-handling, etc (2.1); no bandwidth (0137)
                                                 -- `staff` counts the owner: Trial 1 (owner only), Starter 2 (D21);
                                                 -- a plan with no `staff` key gets 1 seat
    features        jsonb NOT NULL DEFAULT '{}',
    suggested       boolean NOT NULL DEFAULT false, -- PLN-21: the plan the pricing page highlights; not a plan
                                                 -- term, so never in plan_versions and never a version bump
    created_at      timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX ON control.plans (rank) WHERE for_sale = true; -- PLN-16
CREATE UNIQUE INDEX plans_one_suggested_idx ON control.plans (suggested) WHERE suggested; -- PLN-21: at most one

CREATE TABLE control.billing_terms (
    id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    label_bn        text NOT NULL,              -- TRM-01
    label_en        text NOT NULL,
    months          integer NOT NULL CHECK (months BETWEEN 1 AND 60),
    visible         boolean NOT NULL DEFAULT true,
    display_order   integer NOT NULL DEFAULT 0, -- TRM-01
    default_discount_pct numeric(5,2),
    -- TRM-14: null = platform-wide (the normal case); set = visible to exactly one tenant,
    -- enforced by filtering on this column wherever terms are listed for purchase.
    tenant_id       uuid REFERENCES control.tenants(id),
    retired_at      timestamptz,
    created_at      timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE control.plan_prices (
    plan_id         uuid NOT NULL REFERENCES control.plans(id),
    billing_term_id uuid NOT NULL REFERENCES control.billing_terms(id),
    price           numeric(10,2) NOT NULL,
    PRIMARY KEY (plan_id, billing_term_id)
);

CREATE TABLE control.rates (
    key             text PRIMARY KEY,           -- 'sms_per_unit', 'ai_reply', 'fraud_check',
                                                  -- 'payg_order_fee_min', 'payg_order_fee_pct',
                                                  -- 'payg_product_fee' (10 TK, OD-48), 'sms_unit_size_chars' (RAT-13)
    value           numeric(12,4) NOT NULL,
    effective_from  timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE control.rate_history (
    id              bigserial PRIMARY KEY,
    key             text NOT NULL,
    old_value       numeric(12,4),
    new_value       numeric(12,4) NOT NULL,
    changed_by      uuid,                        -- operator account id
    -- RAT-09, NTC-13: null = no notice was published for this change. Publishing a notice that
    -- names the change sets it (Slice 7.4, the app may update this column only). Not a foreign key:
    -- it was written unchecked before control.notices (section 10) existed (decided 2026-10-13);
    -- control.notices.rate_change_id is the checked link the other way.
    notice_id       uuid,
    changed_at      timestamptz NOT NULL DEFAULT now()
);
-- RAT-01..14: a charge always reads control.rates at the moment it's recorded; rate_history
-- is append-only and never consulted for billing, only for the "current rates" / audit screen.
-- RAT-09's notice_id is set after the fact if the operator publishes the prefilled notice.

-- RAT-14: unlike every other rate above, this one is per-tenant, not platform-wide, so it
-- cannot live in control.rates. One row per tenant that has ever set it; a tenant with no row
-- uses the default of 0.
CREATE TABLE tenant.shop_settings (
    tenant_id                       uuid PRIMARY KEY,
    extra_delivery_charge_per_kg    numeric(10,2) NOT NULL DEFAULT 0,
    default_payment_policy          tenant.payment_policy NOT NULL DEFAULT 'none',  -- PRD-08 shop default
    default_advance_amount          numeric(10,2) CHECK (default_advance_amount >= 0),
    logo_media_id                   uuid,            -- TEN-16: a ready image of the shop's; null shows its monogram
    link_shared_at                  timestamptz,     -- SUP-01 (0077): when a shop or product link was first shared
    storefront_enabled              boolean NOT NULL DEFAULT true,   -- SFT-16 (0084): off, the storefront's pages answer not-found
    icon_media_id                   uuid             -- SB-5 (0143): every plan's square icon; null makes it from the logo
);
-- PRD-08's two columns were built in Phase 3 Slice 1c (0053), with the products' own rule as a check: a partial
-- advance needs its amount, and no other policy takes one. The logo (Slice 6a, 0065) is cleared when its image is
-- deleted (ON DELETE SET NULL (logo_media_id)), and must be a ready image of the shop's (§3.5's attach trigger).
-- The icon (STOREFRONT-BUILDER-PLAN SB-5, 0143) is kept the same way (shop_settings_icon_fk, shop_settings_icon_ready).
-- A shop whose brand identity saved an icon before 0143 shows that one until it sets another (no data is copied).

-- SB-12, SB-14 (0143): a shop's storefront design, one row per shop that has ever saved one; none shows its shop type's
-- starting design (SB-11). Each copy is a whole design document (`storefrontDesignSchema` in packages/validators): the
-- draft the editor saves, the live one, and the one before it, which "Back" restores. media_ids lists every photo any
-- copy names, so the media library counts the uses without reading the documents (no key: a deleted photo is left out
-- where it shows). Erased at day 60 (LIF-19).
CREATE TABLE tenant.storefront_designs (
    tenant_id       uuid PRIMARY KEY,
    draft           jsonb,
    published       jsonb,
    previous        jsonb,
    media_ids       uuid[] NOT NULL DEFAULT '{}',
    draft_saved_at  timestamptz,
    published_at    timestamptz,
    updated_at      timestamptz NOT NULL DEFAULT now(),
    design_cards    boolean NOT NULL DEFAULT true   -- DC-2 (0144): each design its own card in the lists
);

-- DC-6, DC-7 (0144): the seller's order of the shop's cards -- a product, and one of its designs or none -- one row per
-- card placed; a card with none comes first, newest first. Unique per card (no design counted as one value); keys to the
-- product and the design, each cascading.
CREATE TABLE tenant.storefront_card_positions (
    tenant_id         uuid NOT NULL,
    product_id        uuid NOT NULL,
    design_option_id  uuid,
    position          integer NOT NULL
);

-- DC-8 (0144): how a product with two or more designs shows: 'designs' (the default, kept as no row), 'compact' or
-- 'both'.
CREATE TABLE tenant.storefront_product_cards (
    tenant_id   uuid NOT NULL,
    product_id  uuid NOT NULL,
    mode        text NOT NULL CHECK (mode IN ('designs', 'compact', 'both')),
    PRIMARY KEY (tenant_id, product_id)
);

-- OFFERS-PLAN (0145): a named price cut. State: waiting (made ready), running, ended (OF-14); a percent (1 to 90) or whole
-- taka off (OF-2, OF-18); its link name, unique in the shop (OF-21).
CREATE TABLE tenant.offers (
    id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id   uuid NOT NULL,
    name        varchar(60) NOT NULL,
    slug        text NOT NULL,
    cut_kind    text NOT NULL,      -- 'percent' | 'taka'
    cut_amount  integer NOT NULL,
    state       text NOT NULL CHECK (state IN ('waiting', 'running', 'ended')),
    started_at  timestamptz,
    ended_at    timestamptz,
    created_at  timestamptz NOT NULL DEFAULT now(),
    updated_at  timestamptz NOT NULL DEFAULT now(),
    UNIQUE (tenant_id, id),
    UNIQUE (tenant_id, slug)
);

-- OF-9 (0145): what an offer holds -- a product whole (no design) or one of its designs; once per offer (no design
-- counted as one value); kept after it ends. Keys to the offer, the product and the design, each cascading.
CREATE TABLE tenant.offer_items (
    tenant_id         uuid NOT NULL,
    offer_id          uuid NOT NULL,
    product_id        uuid NOT NULL,
    design_option_id  uuid
);

-- OF-6 (0145): while an offer runs, one row per size it priced: its own price and regular price before (null: the
-- product's), the price it sold at when taken, and the offer price (at least 1). One row per size: no size is in two
-- running offers. End writes the before-values back and drops the rows.
CREATE TABLE tenant.offer_prices (
    tenant_id       uuid NOT NULL,
    variant_id      uuid NOT NULL,
    offer_id        uuid NOT NULL,
    product_id      uuid NOT NULL,
    price_before    numeric(10, 2),
    regular_before  numeric(10, 2),
    price_at_start  numeric(10, 2) NOT NULL,
    offer_price     numeric(10, 2) NOT NULL CHECK (offer_price >= 1),
    PRIMARY KEY (tenant_id, variant_id)
);

-- SB-10 (0148, the owner 2026-11-20): what a storefront card says of a product from the shop's counted orders, kept so
-- a product list stops going through the orders on every page: "Ordered N times" (counted orders that ever held it)
-- and "Best seller" (among the shop's STOREFRONT_BEST_SELLER_BADGES most sold over STOREFRONT_BEST_SELLER_DAYS). Only a
-- product ordered at least once has a row. Worked out again by the minute pass (`card_facts_tick`) once the facts are
-- 4 minutes old and an order of the shop changed since (orders.updated_at, index orders_tenant_updated_idx, 0149), and
-- once a day besides: at most 5 minutes behind a delivery or a return. "Only N left" is never kept; it's read live.
-- A run writes only the rows that moved (new, changed, or a product no longer ordered), never the whole shop's.
CREATE TABLE tenant.product_card_facts (
    tenant_id    uuid NOT NULL,
    product_id   uuid NOT NULL,      -- to tenant.products, cascading
    ordered      integer NOT NULL CHECK (ordered > 0),
    best_seller  boolean NOT NULL DEFAULT false,
    PRIMARY KEY (tenant_id, product_id)
);

-- SB-10 (0148): when the shop's card facts were last worked out, by the database's clock. No row, or one over 25 hours
-- old (the pass has stopped), and a list works the facts out from the orders, as before.
CREATE TABLE tenant.card_fact_runs (
    tenant_id  uuid PRIMARY KEY,      -- to control.tenants, cascading
    worked_at  timestamptz NOT NULL
);
```

### 2.4 Invoices and platform audit

```sql
CREATE TABLE control.invoices (
    id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id       uuid NOT NULL REFERENCES control.tenants(id),
    number          bigint NOT NULL UNIQUE,      -- gap-free, from a locked counter row, not a sequence (DAT-07)
    kind            text NOT NULL CHECK (kind IN ('purchase', 'renewal', 'upgrade', 'addon', 'credit_note', 'top_up')),
                                                 -- BIL-12, PLN-14, D8-49; top_up since migration 0133 (Slice 9.8); no default
    plan_snapshot   jsonb,                       -- null on an add-on's own invoice (PLN-14), which names no plan
    amount          numeric(10,2) NOT NULL,
    credit_amount   numeric(10,2) NOT NULL DEFAULT 0, -- UPG-03/UPG-15: the credit line shown on an upgrade invoice
    billing_term_label text,                     -- null on an add-on's own invoice
    -- BIL-12: copied at issue, so a later rename or plan edit never changes an issued invoice. Null on
    -- invoices issued before migration 0045.
    shop_name       text,
    owner_name      text,
    -- Slice 9.9 (D9-29, migration 0136): the buyer's address for Mushak-6.3, the shop's business address as it stood
    -- at issue; null when the shop had none, and on invoices issued before it.
    shop_address    text,
    plan_name       text,
    plan_version    integer,
    period_start    timestamptz,
    period_end      timestamptz,
    discount_amount numeric(10,2) NOT NULL DEFAULT 0, -- saving against the shortest visible term (TRM-12)
    payment_method  text,                        -- balance | wallet | bank (bank since 2026-11-11)
    payment_reference text,                      -- the wallet transaction ID or the bank transfer's reference; null for a balance payment
    recorded_by_platform boolean NOT NULL DEFAULT false,  -- ADM-14
    reverses_invoice_id uuid,                    -- D8-49: on a credit note, the invoice it takes back
    plan_payment_id uuid,                        -- BIL-19: the payment this is the receipt of, copied at issue (an id, no
                                                 -- foreign key, decided 2026-10-23); older invoices filled by their
                                                 -- transaction ID in migration 0080, the rest null
    -- D9-7, LEG-03 (Slice 9.8, migration 0133): VAT, copied at issue once all four VAT platform settings are set. Prices
    -- include VAT: vat_amount is the part of amount that is VAT. Null while Lytro isn't registered and on an invoice
    -- paid from the balance (its money's VAT was on the top-up's own invoice); a credit note copies its invoice's, negated.
    seller_name     text,
    seller_address  text,
    seller_bin      text,
    vat_rate        numeric(5,2),
    vat_amount      numeric(10,2),
    issued_at       timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT invoices_vat_check CHECK (num_nulls(seller_name, seller_address, seller_bin, vat_rate, vat_amount) IN (0, 5))
);
CREATE UNIQUE INDEX ON control.invoices (plan_payment_id) WHERE plan_payment_id IS NOT NULL; -- one invoice per payment

-- BIL-12, PLN-14: what an invoice is for, line by line -- the plan at its term's full price, each add-on, an
-- upgrade's credit (negative), a top-up (Slice 9.8) -- adding up to its amount. Invoices issued before migration 0073 have none.
CREATE TABLE control.invoice_lines (
    id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    invoice_id      uuid NOT NULL REFERENCES control.invoices(id),
    position        integer NOT NULL,
    kind            text NOT NULL CHECK (kind IN ('plan', 'addon', 'credit', 'top_up')), -- top_up: Slice 9.8
    description     text NOT NULL,
    quantity        integer NOT NULL DEFAULT 1,
    amount          numeric(10,2) NOT NULL,
    UNIQUE (invoice_id, position)
);

CREATE TABLE control.invoice_counters (
    id  smallint PRIMARY KEY DEFAULT 1,
    next_number bigint NOT NULL -- no column default (drizzle-kit can't serialize a bigint default);
                                -- the single seed row (id=1, next_number=1) is inserted by hand-written
                                -- SQL in the migration itself, not defaulted per-insert
);
-- BIL-12/DAT-07: invoice number is taken from this single locked row inside the same
-- transaction as the insert, never a native sequence.

CREATE TABLE control.platform_audit_log (
    id              bigserial PRIMARY KEY,
    actor_type      text NOT NULL,               -- operator | system
    actor_id        uuid,
    action          text NOT NULL,
    target_type     text,
    target_id       uuid,
    result          text NOT NULL,
    ip              inet,
    summary         jsonb,
    created_at      timestamptz NOT NULL DEFAULT now()
);
-- AUD/ADM: insert-only at the database role level (no UPDATE/DELETE grant), same pattern as
-- tenant.activity_log below.

-- Added 2026-10-02: ADM-11 ("platform settings shall be editable by the operator with an audit
-- trail") and DAT-01 ("platform settings" live in PostgreSQL) were never given an actual table
-- until now. Holds every platform-wide editable value referenced elsewhere by name: RAT-01's
-- per-use rates, LIF-26's lifecycle stage lengths, BAL-04's top-up min/max, QTA/RTE thresholds,
-- and anything bracketed as [editable] throughout the SRS. The current value lives here; every
-- change is also written to control.platform_audit_log (actor, old value, new value, reason),
-- which is what satisfies ADM-11's audit-trail requirement rather than this table versioning
-- itself.
CREATE TABLE control.platform_settings (
    key             text PRIMARY KEY,            -- e.g. 'balance.topup_min_tk', 'balance.topup_max_tk',
                                                   -- 'rate.sms_per_part_tk', 'lifecycle.grace_days'
    value           jsonb NOT NULL,
    description     text NOT NULL,                -- shown in the operator settings screen
    updated_by      uuid NOT NULL,                -- operator user id
    updated_at      timestamptz NOT NULL DEFAULT now()
);
-- The application reads this table (cached in-process per RED-06's pattern, refreshed on a
-- short interval) rather than an environment variable or a deploy-time config file, so a change
-- here takes effect immediately for every server without a restart or redeploy (RAT-02's
-- "immediate effect" rule, generalized to every setting this table holds).
-- Slice 9.8 (migration 0133): vat_bin, vat_rate, vat_seller_name and vat_seller_address hold Lytro's VAT registration
-- (D9-7), empty until set; invoices carry VAT only once all four are set. terms_version and privacy_version may
-- name only a version whose text is published (LEG-01), and the website's GET /legal-versions reads them.
```

### 2.5 Canonical locations and courier mapping

**Built in Phase 3 Slice 1c (migration 0053, 2026-10-19)**, without divisions: delivery zones name districts,
cities and thanas only (DLV-01, DLV-02), and nothing else needs a division.

```sql
CREATE TABLE control.cities (                       -- CUS-08: one per city corporation; Dhaka North and South
    code            text PRIMARY KEY,               -- together form 'dhaka' ("Dhaka city"), so 11 rows
    name_en         text NOT NULL,
    name_bn         text NOT NULL,
    sort_order      smallint NOT NULL DEFAULT 0
);

CREATE TABLE control.zillas (                       -- CUS-08: the 64 districts
    id              smallint PRIMARY KEY,           -- fixed by the seed: tenants hold it by value
    name_en         text NOT NULL,
    name_bn         text NOT NULL
);
CREATE UNIQUE INDEX ON control.zillas (lower(name_en));

CREATE TABLE control.locations (                    -- CUS-08: every thana
    id              integer PRIMARY KEY,            -- fixed by the seed: tenants (zones, orders) hold it by value
    zilla_id        smallint NOT NULL REFERENCES control.zillas(id),
    name_en         text NOT NULL,
    name_bn         text NOT NULL,
    city_code       text REFERENCES control.cities(code)  -- null = outside every city area
);
CREATE UNIQUE INDEX ON control.locations (zilla_id, lower(name_en));
-- CUS-08: one platform-wide list, identical for every tenant regardless of which couriers it has connected, and
-- seeded from packages/db/data/locations.json: the standard dataset's 64 districts and 494 upazilas (current
-- English spellings), plus the city police thanas of the four cities that dataset leaves out (Dhaka 49 with
-- Uttara as one, Chattogram 15, Khulna 8, Rajshahi 6). The other seven cities are their Sadar upazilas
-- (Narayanganj with Bandar, Cumilla with Sadar Dakshin). 572 thanas in all. A thana belongs to at most one city.
-- Adding a thana or changing its city is a platform data change in a later migration that adds rows rather
-- than renumbering, announced on the notice board (DLV-02).

CREATE TABLE control.courier_areas (
    id              serial PRIMARY KEY,
    courier_key     text NOT NULL,               -- 'pathao', 'redx', ...; none for a courier that books by address text
    area_code       text NOT NULL,               -- the courier's own ID for the area
    name            text NOT NULL,
    location_id     integer NOT NULL REFERENCES control.locations(id),  -- the one canonical thana it sits in
    retired_at      timestamptz,                 -- no longer offered; still readable on orders that hold it
    UNIQUE (courier_key, area_code)
);
CREATE INDEX ON control.courier_areas (courier_key, location_id) WHERE retired_at IS NULL;
-- CUS-10 to CUS-13: a thana may hold many areas of one courier. Delivery zones and charges never read this
-- table; it only gives a courier its exact area, chosen on the order form or by staff before booking.
-- Adding a courier only adds rows here, never touches control.locations or any tenant address.
```

---

## 3. `tenant` schema — row-level security

Every table below has `tenant_id uuid NOT NULL` as its first real column, plus `cell_id integer NOT NULL DEFAULT 1` mirrored from the owning tenant (denormalised on write, read by the connection layer to pick the right pool once cells exist — SCL-07). Pattern, applied once per table:

```sql
ALTER TABLE tenant.orders ENABLE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON tenant.orders
    USING (tenant_id = current_setting('app.tenant_id')::uuid);
-- The application role has no BYPASSRLS; app.tenant_id is set once per transaction
-- (SET LOCAL app.tenant_id = '...') right after the tenant is resolved (TEN-24/DAT-03).
```

**The read pool's role** (Slice 9.2, D9-13, DAT-45): `lytronix_read` logs in like the application role, never a
superuser and never BYPASSRLS, so every policy above applies to it too. It holds SELECT on exactly what the application
role may SELECT (USAGE on its schemas, EXECUTE on its functions), granted by the migration runner after every run
(`packages/db/src/read-role.ts`), so no migration names it. pg-boss's tables are left out. It holds no other right,
and the role opens every transaction read-only (`default_transaction_read_only = on`). It is made with the
application role: `deploy/postgres/10-app-role.sh` on a server, `scripts/db/create-app-role.sql` on a developer's
database (optional there), and the test database preparer.

### 3.1 Staff, roles

```sql
CREATE TABLE tenant.users (
    id                 uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id          uuid NOT NULL,
    phone              varchar(15),             -- null for an owner who enrolled by email only (AUTH-10)
    email              varchar(254),            -- unique per shop (migration 0011)
    password_hash      text,                    -- null for the owner until a password is set
    name               text,
    is_owner           boolean NOT NULL DEFAULT false,
    active             boolean NOT NULL DEFAULT true,
    subscriber_id      uuid,                    -- the platform account behind a staff member; null for the owner (D22)
    must_set_password  boolean NOT NULL DEFAULT false,  -- STF-13: owner reset forces a change at the next sign-in
    language           varchar(2) CHECK (language IS NULL OR language IN ('bn', 'en')),  -- I18N-01 (0116): the
                                                -- language chosen in the dashboard, which email and push use; null = Bangla
    created_at         timestamptz NOT NULL DEFAULT now(),
    UNIQUE (tenant_id, phone),
    UNIQUE (tenant_id, email),
    UNIQUE (tenant_id, id),                     -- lets user_roles prove a role and a user share a tenant
    UNIQUE (subscriber_id)                      -- STF-06: one subscriber is staff in at most one shop, platform-wide
);
-- TEN-31, AUTH-31 (migration 0049): besides tenant_isolation, a SELECT-only policy `own_staff_row` lets a
-- transaction that names a person (set_config('app.subscriber_id', ...)) read that person's own staff row in any
-- shop, so the dashboard can list the shops they belong to and staff can sign in with no shop host. Nothing else
-- becomes readable, and every write still follows tenant_isolation.

CREATE TABLE tenant.roles (
    id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id       uuid NOT NULL,
    name            text NOT NULL,
    permissions     text[] NOT NULL DEFAULT '{}',  -- from the platform's permission list (validators' Permission enum)
    UNIQUE (tenant_id, name),
    UNIQUE (tenant_id, id)
);

CREATE TABLE tenant.user_roles (
    tenant_id uuid NOT NULL,
    user_id   uuid NOT NULL,
    role_id   uuid NOT NULL,
    PRIMARY KEY (tenant_id, user_id, role_id),
    FOREIGN KEY (tenant_id, user_id) REFERENCES tenant.users(tenant_id, id),
    FOREIGN KEY (tenant_id, role_id) REFERENCES tenant.roles(tenant_id, id)
);
```

A staff member's phone is reserved as a platform identity when they are added, and the subscriber link is what makes the platform-wide STF-06 check possible: the unique constraint on `subscriber_id` spans every shop. The phone identity starts pending (`verified_at` null in `control.subscriber_identities`) and is proven by the person's first code sign-in (D22). Staff sign in separately from the owner, at `POST /auth/staff/signin` on the shop's own host, with the password on this table, never the account password (D23).

### 3.2 Catalogue, inventory and purchasing

**Revised 2026-10-17.** Replaces the earlier draft (a `jsonb` `attribute_values` column and an integer
`stock` column on the variant). Attributes are normalized rows (ATL), stock lives in an append-only
ledger with levels, reservations, batches and serials (INV), stock enters through purchasing (PUR), and
quantities follow the product's unit (UOM). Every table carries `tenant_id` and the §3 RLS policy unless
noted; same-tenant references use composite `(tenant_id, id)` keys, the pattern §3.1 already uses.

#### Catalogue

**Built in Phase 3 Slice 1 (migration 0051, 2026-10-19)**, with the decisions noted inline below. Columns a
later slice needs arrive with it: `image_id`, `video_id` and `tenant.product_images` (Slice 6), `avg_cost`,
`pack_amount`, `is_stock_holder` and `shared_stock` (Slice 2), `kind` (Phase 4, CMB) and `item_condition` (Slice 9).
**Slice 1b (migration 0052, 2026-10-19)** added `categories.behaves_like` (PST-06), `attribute_options.swatch_color`
(ATR-18), `tenant.size_charts` and `tenant.option_sets` (below) and `business_type_presets.up_front_fields` (PST-05).
**Slice 6a (migration 0065, 2026-10-21)** added `categories.image_id`, `attribute_options.swatch_image_id`, the size
chart's `image_id` and `tenant.product_images`, each pointing at `tenant.media` (§3.5). **Slice 6b (migration 0066,
2026-10-21)** added `products.video_id`, a ready video of the shop's (`media_ready_video`), cleared when the video is
deleted. `product_variants.image_id` is not built: no SRS row asks for a variant's own photo. **Slice 9a (migration
0068, 2026-10-21)** added what the public catalogue reads:
- `product_variants.stock_state`, each variant's own in, low or out, kept with its product's by the stock ledger, so
  a size selling out moves the catalogue version even while another keeps the product in stock (CCH-08). A product's
  state is now its best variant on sale; an inactive variant keeps its state but no longer counts toward it. The
  migration worked out every existing variant's state by the ledger's rules.
- `products.search_vector`, generated from the name and description with the `simple` configuration (PostgreSQL has no
  Bangla stemmer), with a GIN index, and a trigram GIN index on the name (`pg_trgm`, a new extension). A search matches
  whole words and word starts first, and falls back to trigram similarity only when nothing matches (CCH-12).
- One index per public order over the products the public catalogue shows (active, not archived), so any page of a
  long list starts where the last ended (CCH-11): featured (the position, then newest), newest, and price.
- `control.platform_catalogue_state`, one row, the platform attribute library's version, bumped by the operator's
  edits to it and part of every public cache key (KNOWN-GAPS §66).

```sql
CREATE TABLE tenant.catalogue_state (
    tenant_id       uuid PRIMARY KEY,
    version         bigint NOT NULL DEFAULT 1
);
-- CCH-02/INV-19: incremented in the same transaction as any write that changes public catalogue
-- output, including a stock-state change (in/low/out). Read on every cache-key build.

CREATE TABLE control.platform_catalogue_state (      -- CCH-02, KNOWN-GAPS §66 (built in Slice 9a, 0068)
    id              smallint PRIMARY KEY DEFAULT 1 CHECK (id = 1),
    version         bigint NOT NULL DEFAULT 1
);
-- The platform library's version: an operator's rename, re-colour or retirement of a platform attribute or value
-- bumps it, and every shop's public cache keys carry it beside the shop's own version.

CREATE TABLE tenant.categories (
    id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id       uuid NOT NULL,
    parent_id       uuid,
    name            varchar(80) NOT NULL,
    slug            text NOT NULL,
    image_id        uuid,                         -- tenant.media (MED); optional banner/image
    depth           smallint NOT NULL CHECK (depth BETWEEN 1 AND 4),   -- PRD-03
    behaves_like    text,                         -- PST-06: a control.business_type_presets key; null => nearest
                                                  -- ancestor's, and with none the shop's own type
    sort_order      integer NOT NULL DEFAULT 0,
    visible         boolean NOT NULL DEFAULT true,
    UNIQUE (tenant_id, slug),
    UNIQUE (tenant_id, id),
    FOREIGN KEY (tenant_id, parent_id) REFERENCES tenant.categories(tenant_id, id)
);
-- "Uncategorized" (PRD-03) is a virtual bucket: products with no category, not a row.
-- Decided in Slice 1: a category is deleted outright, not archived. Deleting one with sub-categories or products
-- is refused with their count, unless the products are moved to Uncategorized first.

CREATE TYPE tenant.delivery_mode   AS ENUM ('default', 'adjustable');
CREATE TYPE tenant.stock_unit      AS ENUM ('piece', 'kg', 'g', 'liter', 'ml', 'dozen', 'pack', 'box'); -- UOM-01
CREATE TYPE tenant.stock_tracking  AS ENUM ('tracked', 'not_tracked');                               -- INV-02
CREATE TYPE tenant.stock_state     AS ENUM ('in', 'low', 'out');                                     -- CCH-08
CREATE TYPE tenant.payment_policy  AS ENUM ('none', 'delivery_charge_only', 'partial_advance', 'full_prepayment');  -- PRD-08
CREATE TYPE tenant.product_kind    AS ENUM ('standard', 'combo');                                     -- CMB-01 (Phase 4)

-- Built in Phase 4 Slice 4.6a (TAX-01, agreed 2026-10-30): a shop's tax classes. Prices include the tax, so a rate only
-- says how much of a price is tax. A product names one (tax_class_id, kept by its key), and shop_settings names the one
-- each new product starts with (default_tax_class_id). RLS like every tenant table.
CREATE TABLE tenant.tax_classes (
    id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id       uuid NOT NULL,
    name            varchar(60) NOT NULL,           -- one per shop ignoring case (a unique index on lower(name))
    rate            numeric(5,2) NOT NULL CHECK (rate >= 0 AND rate <= 100),
    created_at      timestamptz NOT NULL DEFAULT now(),
    updated_at      timestamptz NOT NULL DEFAULT now(),
    UNIQUE (tenant_id, id)
);
-- Order lines (Slice 4.6a, TAX-02): tax_class_name and tax_rate as ordered (both or neither), and tax_amount, the tax the
-- line's total includes.

CREATE TABLE tenant.products (
    id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id           uuid NOT NULL,
    name                varchar(200) NOT NULL,
    slug                text NOT NULL,
    kind                tenant.product_kind NOT NULL DEFAULT 'standard',  -- CMB-01: a combo holds no stock
    description         text,
    base_price          numeric(10,2) NOT NULL CHECK (base_price >= 0),
    regular_price       numeric(10,2) CHECK (regular_price >= 0),  -- PRD-19 (0143): on sale from; null for none
    stock_unit          tenant.stock_unit NOT NULL DEFAULT 'piece',
    stock_tracking      tenant.stock_tracking NOT NULL DEFAULT 'tracked',
    batch_tracked       boolean NOT NULL DEFAULT false,     -- INV-12
    serial_tracked      boolean NOT NULL DEFAULT false,     -- INV-14
    shared_stock        boolean NOT NULL DEFAULT false,     -- INV-24: variants draw from one stock
    low_stock_threshold numeric(14,3) NOT NULL DEFAULT 5 CHECK (low_stock_threshold >= 0),  -- INV-08
    delivery_charge     numeric(10,2) CHECK (delivery_charge >= 0),  -- DLV-03 override; null => zone charge
    weight_kg           numeric(10,3),                     -- null => Adjustable unavailable (PRD-16)
    delivery_mode       tenant.delivery_mode NOT NULL DEFAULT 'default',
    payment_policy      tenant.payment_policy,             -- null => shop_settings.default_payment_policy
    advance_amount      numeric(10,2) CHECK (advance_amount >= 0),   -- partial_advance only
    item_condition      tenant.item_condition NOT NULL DEFAULT 'new',  -- FED-02: new | refurbished | used (built in 9b)
    video_id            uuid,                              -- one video (PRD-11; built in 6b, 0066)
    primary_category_id uuid,
    active              boolean NOT NULL DEFAULT true,
    sort_order          integer NOT NULL DEFAULT 0,
    -- denormalised for list pages, kept in sync in the same transaction as any variant/stock write (CCH-11):
    min_price           numeric(10,2),
    max_price           numeric(10,2),
    -- SB-10, PRD-19 (0143): the regular price beside the lowest price (null when not on sale) and the biggest saving
    -- of any variant in whole percent, rounded down (0 for none); a saving of at least 1% is on sale.
    min_regular_price   numeric(10,2),
    best_discount       smallint NOT NULL DEFAULT 0,
    stock_state         tenant.stock_state NOT NULL DEFAULT 'out',
    -- CCH-12 (built in Slice 9a): name weighted A, description B, every word whole in both languages
    search_vector       tsvector GENERATED ALWAYS AS (
                          setweight(to_tsvector('simple', coalesce(name, '')), 'A')
                          || setweight(to_tsvector('simple', coalesce(description, '')), 'B')) STORED,
    created_at          timestamptz NOT NULL DEFAULT now(),
    updated_at          timestamptz NOT NULL DEFAULT now(),
    deleted_at          timestamptz,                       -- PRD-13 soft delete
    UNIQUE (tenant_id, slug),
    UNIQUE (tenant_id, id),
    CHECK (NOT (stock_tracking = 'not_tracked' AND (batch_tracked OR serial_tracked))),
    CHECK (NOT (batch_tracked AND serial_tracked)),
    CHECK (NOT (shared_stock AND serial_tracked)),            -- INV-24
    -- CMB-01 (built in Slice 4.5, 0091): a combo is made to order, with no batches, serials or shared stock.
    CONSTRAINT products_combo_check CHECK (kind <> 'combo' OR (stock_tracking = 'not_tracked'
        AND NOT batch_tracked AND NOT serial_tracked AND NOT shared_stock)),
    FOREIGN KEY (tenant_id, primary_category_id) REFERENCES tenant.categories(tenant_id, id)
);
-- CMB-01 (Slice 4.5): a trigger (products_kind_fixed) refuses any change of kind after creation.
CREATE INDEX ON tenant.products (tenant_id, primary_category_id, sort_order) WHERE deleted_at IS NULL;
-- CCH-11 (built in Slice 9a): one index per public order over the products shown.
CREATE INDEX products_public_featured_idx ON tenant.products (tenant_id, (-sort_order), created_at, id)
    WHERE active AND deleted_at IS NULL;
CREATE INDEX products_public_newest_idx ON tenant.products (tenant_id, created_at, id) WHERE active AND deleted_at IS NULL;
CREATE INDEX products_public_price_idx ON tenant.products (tenant_id, min_price, id) WHERE active AND deleted_at IS NULL;
-- CCH-12 / DAT-13 (built in Slice 9a): full-text words and the name's trigrams (pg_trgm).
CREATE INDEX products_search_idx ON tenant.products USING gin (search_vector) WHERE active AND deleted_at IS NULL;
CREATE INDEX products_name_trgm_idx ON tenant.products USING gin (name gin_trgm_ops) WHERE active AND deleted_at IS NULL;

CREATE TABLE tenant.product_categories (            -- PRD-15; the primary one is products.primary_category_id
    tenant_id       uuid NOT NULL,
    product_id      uuid NOT NULL,
    category_id     uuid NOT NULL,
    PRIMARY KEY (tenant_id, product_id, category_id),
    FOREIGN KEY (tenant_id, product_id)  REFERENCES tenant.products(tenant_id, id),
    FOREIGN KEY (tenant_id, category_id) REFERENCES tenant.categories(tenant_id, id)
);

CREATE TABLE tenant.product_images (                -- PRD-11 ordering of images on a product (built in 6a, 0065)
    tenant_id       uuid NOT NULL,
    product_id      uuid NOT NULL,
    media_id        uuid NOT NULL,
    sort_order      integer NOT NULL CHECK (sort_order >= 0),
    design_option_id uuid,                        -- ATR-19 (PD-13, 0129): the design it shows; NULL = a plain photo
    PRIMARY KEY (tenant_id, product_id, media_id),
    UNIQUE (tenant_id, product_id, sort_order),
    FOREIGN KEY (tenant_id, product_id) REFERENCES tenant.products(tenant_id, id) ON DELETE CASCADE,
    FOREIGN KEY (tenant_id, media_id)   REFERENCES tenant.media(tenant_id, id) ON DELETE CASCADE,
    FOREIGN KEY (tenant_id, design_option_id) REFERENCES tenant.attribute_options(tenant_id, id)
        ON DELETE SET NULL (design_option_id)
);
CREATE INDEX ON tenant.product_images (tenant_id, design_option_id) WHERE design_option_id IS NOT NULL;
-- Up to 10 per product (PRD-11, checked by the request); each a ready image of the shop's (§3.5's attach trigger).
-- Saving a product's photos replaces the set; a duplicated product shows the same items (PRD-18).

CREATE TABLE tenant.product_variants (
    id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id       uuid NOT NULL,
    product_id      uuid NOT NULL,
    combination_key text NOT NULL DEFAULT '',     -- ATL-04: sorted "attr=option" pairs; '' = default variant
    sku             text,
    barcode         text,
    price           numeric(10,2) CHECK (price >= 0),   -- override; null => products.base_price
    regular_price   numeric(10,2) CHECK (regular_price >= 0),  -- PRD-19 (0143) override; null => products.regular_price
    weight_kg       numeric(10,3),                -- ATR-13 overrides; null => product's value
    delivery_charge numeric(10,2),
    delivery_mode   tenant.delivery_mode,
    image_id        uuid,
    avg_cost        numeric(12,4),                -- INV-10; never in a public response; null = unknown
    pack_amount     numeric(14,3) CHECK (pack_amount > 0),  -- INV-24: shared-stock units per unit sold
    is_stock_holder boolean NOT NULL DEFAULT false,         -- INV-24: the hidden variant holding a shared stock
    active          boolean NOT NULL DEFAULT true,
    stock_state     tenant.stock_state NOT NULL DEFAULT 'out',  -- CCH-08 (built in Slice 9a): its own in/low/out
    deleted_at      timestamptz,
    UNIQUE (tenant_id, id),
    UNIQUE (product_id, combination_key),         -- ATR-06 / ATL-04, a real constraint
    FOREIGN KEY (tenant_id, product_id) REFERENCES tenant.products(tenant_id, id)
);
CREATE UNIQUE INDEX ON tenant.product_variants (tenant_id, sku) WHERE sku IS NOT NULL AND deleted_at IS NULL;
-- INV-24: a product with shared_stock has one extra variant with is_stock_holder = true (combination_key
-- '#stock'). Only it has a stock_levels row, batches and movements; it is never sold, never public and not
-- counted by ATR-14. Every sellable variant has pack_amount, and reserving or moving N of it reserves or
-- moves N x pack_amount on the holder inside InventoryLedger.apply().
-- ATR-14 / ATL-03: a trigger refuses the 101st variant of one product.
```

#### Attributes (ATL)

```sql
CREATE TYPE tenant.attribute_data_type AS ENUM ('enum_single', 'enum_multi', 'number_with_unit', 'text', 'boolean');
CREATE TYPE tenant.unit_kind           AS ENUM ('weight', 'volume', 'count');   -- UOM-02
CREATE TYPE tenant.attribute_role      AS ENUM ('variant_defining', 'informational', 'captured_at_order');

CREATE TABLE tenant.attributes (                    -- ATL-01: one table, two scopes
    id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id       uuid,                         -- NULL = platform library row
    name            varchar(80) NOT NULL,
    data_type       tenant.attribute_data_type NOT NULL,
    unit_kind       tenant.unit_kind,             -- number_with_unit only
    retired_at      timestamptz,                  -- ATR-10
    photo_designs   boolean NOT NULL DEFAULT false, -- ATR-19 (PD-13, 0129): the one platform "Design" attribute
    CHECK ((data_type = 'number_with_unit') = (unit_kind IS NOT NULL))
);
CREATE UNIQUE INDEX ON tenant.attributes (tenant_id, lower(name)) WHERE tenant_id IS NOT NULL;
CREATE UNIQUE INDEX ON tenant.attributes (lower(name)) WHERE tenant_id IS NULL;
CREATE UNIQUE INDEX ON tenant.attributes (photo_designs) WHERE photo_designs;    -- at most one
-- RLS exception, the one table in §3 that needs it: SELECT allows tenant_id IS NULL OR the tenant's
-- own rows; INSERT/UPDATE/DELETE allow only the tenant's own rows (platform rows are written by the
-- operator through the control-plane connection).

CREATE TABLE tenant.attribute_options (
    id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    attribute_id    uuid NOT NULL REFERENCES tenant.attributes(id),
    tenant_id       uuid,                         -- its own scope: NULL = platform value, else one shop's (same RLS rule)
    value           varchar(80) NOT NULL,
    swatch_color    char(7) CHECK (swatch_color ~ '^#[0-9A-Fa-f]{6}$'),  -- ATR-18, optional
    swatch_image_id uuid,                         -- ATR-18, optional; at most one of the two
    sort_order      integer NOT NULL DEFAULT 0,
    retired_at      timestamptz,
    product_id      uuid,                         -- ATR-19 (PD-13, 0129): a design, one product's own value
    CHECK (swatch_color IS NULL OR swatch_image_id IS NULL),
    CHECK (product_id IS NULL OR tenant_id IS NOT NULL),
    UNIQUE (attribute_id, id),                    -- lets a value row prove its option belongs to its attribute
    UNIQUE (tenant_id, id),                       -- lets a product photo name its design (0129)
    FOREIGN KEY (tenant_id, product_id) REFERENCES tenant.products(tenant_id, id) ON DELETE CASCADE
);
CREATE UNIQUE INDEX ON tenant.attribute_options (attribute_id, lower(value)) WHERE tenant_id IS NULL;
CREATE UNIQUE INDEX ON tenant.attribute_options (tenant_id, attribute_id, lower(value))
    WHERE tenant_id IS NOT NULL AND product_id IS NULL;
CREATE UNIQUE INDEX ON tenant.attribute_options (tenant_id, product_id, attribute_id, lower(value))
    WHERE product_id IS NOT NULL;
-- ATR-19, ATR-20 (photo designs, PD-13, migration 0129): a product's photos are its designs. One platform attribute,
-- "Design", is `enum_single` with `photo_designs` set (a flag, not a new data type); its options are each one product's
-- (`product_id`), numbered by `sort_order`, a number never reused, so two products may each have "ডিজাইন 1". A product
-- photo names its design (`product_images.design_option_id`), so a design's photos are its product's photos with that
-- option, in photo order, the first its cover. Triggers refuse what the keys cannot: an option of the design attribute
-- without a product, or any other with one (`catalogue_design_product`); a photo naming another product's design
-- (`catalogue_design_photo`); the design attribute as anything but variant-defining (`catalogue_design_role`, in
-- `check_product_attribute`); a variant valued by another product's design (`catalogue_design_variant`, in
-- `check_variant_value`). The attribute is never in a shop's list or the platform library's, and no route adds a value
-- to it but saving the product's photos. An order line keeps its design's cover as `thumbnail` and its value with
-- `design: true` in `attribute_values` (`tenant.order_lines`), so later edits never change a past order's photo.
-- Decided in Slice 1: an option carries its own scope, so a shop adds its own values ("Ruby 05") to a platform
-- attribute ("Shade") and two shops may each hold the same value. Only enum-single, enum-multi and
-- number-with-unit attributes hold options; a number-with-unit option is a number in its unit kind's base unit
-- (grams, millilitres, a count), so it sorts and compares as one (UOM-02).
-- Foreign keys are checked past row-level security, so triggers refuse any attribute or option reference (here,
-- product_attributes, category_attributes and both value tables) that is neither the platform's nor the row's
-- own shop's (SEC-02).
-- Decided in Slice 1b (PST-04, ATL-01): the operator curates the platform rows through the application role, not
-- a separate connection. attributes, attribute_options and option_sets each carry a `platform_curation` policy
-- allowing writes to rows with no tenant only when the transaction has set app.platform_curation = 'on'
-- (TransactionRunner.enablePlatformCuration, called by the operator's routes alone). A shop's transaction never
-- sets it, so its writes stay its own.

CREATE TABLE tenant.product_attributes (            -- ATL-02, ATL-03
    tenant_id       uuid NOT NULL,
    product_id      uuid NOT NULL,
    attribute_id    uuid NOT NULL REFERENCES tenant.attributes(id),
    role            tenant.attribute_role NOT NULL,
    sort_order      integer NOT NULL DEFAULT 0,
    PRIMARY KEY (tenant_id, product_id, attribute_id),
    FOREIGN KEY (tenant_id, product_id) REFERENCES tenant.products(tenant_id, id)
);
-- Triggers: refuse role = 'variant_defining' for an enum_multi attribute (ATR-01/ATL-02), and for any attribute
-- without options (text, boolean): only enum-single and number-with-unit attributes define variants. Refuse a
-- 4th variant_defining row per product (ATR-14/ATL-03), and a role change away from variant_defining while
-- variants still name it. Role changes after the product has orders are refused in the application (ATR-15),
-- since that needs tenant.order_lines. An attribute's type never changes once made.

CREATE TABLE tenant.product_attribute_values (      -- informational values, product level
    tenant_id       uuid NOT NULL,
    product_id      uuid NOT NULL,
    attribute_id    uuid NOT NULL,
    option_id       uuid REFERENCES tenant.attribute_options(id),   -- enum types; enum_multi = several rows
    text_value      text,
    number_value    numeric(14,4),
    bool_value      boolean,
    CHECK (num_nonnulls(option_id, text_value, number_value, bool_value) = 1),
    FOREIGN KEY (tenant_id, product_id, attribute_id)
        REFERENCES tenant.product_attributes(tenant_id, product_id, attribute_id)
);

CREATE TABLE tenant.variant_attribute_values (      -- ATL-04: what makes each variant distinct
    tenant_id       uuid NOT NULL,
    product_id      uuid NOT NULL,
    variant_id      uuid NOT NULL,
    attribute_id    uuid NOT NULL,
    option_id       uuid NOT NULL,
    PRIMARY KEY (tenant_id, variant_id, attribute_id),
    FOREIGN KEY (tenant_id, product_id, variant_id)
        REFERENCES tenant.product_variants(tenant_id, product_id, id) ON DELETE CASCADE,
    FOREIGN KEY (tenant_id, product_id, attribute_id)
        REFERENCES tenant.product_attributes(tenant_id, product_id, attribute_id),
    FOREIGN KEY (attribute_id, option_id) REFERENCES tenant.attribute_options(attribute_id, id)
);
-- product_variants.combination_key is built from these rows, in the same transaction, as the sorted
-- "attributeId=optionId" pairs joined by "&". Keyed to the product's own attribute row (decided in Slice 1), so an
-- attribute still naming live variants cannot be removed from the product; a trigger checks it is variant-defining.
-- A retired variant keeps no rows here, only its combination_key, which brings the same variant back.

CREATE TABLE tenant.category_attributes (           -- ATL-05 / ATR-02: suggestions only
    tenant_id       uuid NOT NULL,
    category_id     uuid NOT NULL,
    attribute_id    uuid NOT NULL REFERENCES tenant.attributes(id),
    PRIMARY KEY (tenant_id, category_id, attribute_id),
    FOREIGN KEY (tenant_id, category_id) REFERENCES tenant.categories(tenant_id, id)
);
```

#### Inventory (INV)

**Built in Phase 3 Slice 2a (migration 0054, 2026-10-20):** `stock_levels`, `stock_movements`, `stock_reason` and
`product_variants.avg_cost`, with these decisions against the design below:
- **The database keeps the levels.** The application only inserts movements. A `BEFORE INSERT` trigger checks the
  variant is the named product's, refuses a fraction for a whole-unit product (UOM-03), makes the level if missing,
  locks it (`FOR UPDATE`, so concurrent movements on a variant apply in turn), fills `on_hand_after` and moves the
  level. A level's `on_hand` cannot otherwise change: a trigger refuses it unless the write comes from the movement
  trigger (`pg_trigger_depth() > 1`), and a level is made empty. INV-05's on-hand half therefore holds by
  construction; the reserved half arrives with reservations (Slice 5).
- **Movements hold the product and variant by value, with no foreign key**, and carry `product_id`. PRD-13 lets a
  product with orders be hard-deleted; its movements stay, so cost of goods sold and losses never change after the
  fact (INV-18). A level does reference its variant, and goes with it.
- **Append-only, with one exception.** An UPDATE of a movement is refused for every role (the application role also
  holds no UPDATE grant). A DELETE is refused too, except LIF-19's day-60 deletion: the transaction must name the
  shop in `app.erasing_tenant`, and the shop must be archived or deleted, so no live shop's ledger can go.
- `stock_levels.low_notified` carries INV-08's once-per-crossing state; `batch_id`, `stock_batches`, serials,
  reservations and stock checks arrive in Slices 2b, 3 and 5.

**Built in Phase 3 Slice 5b (migration 0063, 2026-10-20):** returns of shipped stock (INV-17), with no new table. A
return is movements naming the reservation that shipped, as its sale does: a `return_received` movement for every unit
coming back, then a `damaged` write-off for those the shop marks damaged, both carrying the sale's unit cost, so the
average cost is untouched and a damaged unit is a loss at what it cost.
- **The movement trigger keeps the counts.** A movement naming a reservation is, on the variant that held it, the
  reservation's sale (never more than it held), a return (never more than it shipped less what came back), or the
  damaged write-off of returned units (never more than came back). The return and its write-off take nothing free
  between them, so they go through while expiry has left the level short.
- **Batches.** Units go back into a batch the shipment took from. A batch closed since opens again under its code and
  expiry, never as the "no expiry" batch; an expired one takes its units back expired.
- **Serials stay history.** A sold serial changes only to `returned`; the unit comes back as a new in-stock row, and
  a returned or written-off row never changes.

**Built in Phase 3 Slice 5a (migration 0062, 2026-10-20):** `stock_reservations`, `reservation_status`,
`stock_levels.short_notified`, the platform setting `reservation_expiry_minutes` (default 30) and an index on
`stock_movements (tenant_id, reference_type, reference_id)` (INV-15, INV-16), with these decisions against the design
below:
- **The database keeps `reserved`.** A reservation's trigger raises its level's `reserved` when it is made and lowers it
  when it is resolved; nothing else may change it (the level's guard), so INV-05's reserved half holds by construction.
  A reservation is made `active`, holds stock of a tracked product on the live variant that holds it (the stock holder
  for a size of a shared stock, recording the size, its pack amount and the packs ordered), never more than is free
  (on hand less reserved less expired), in whole units unless measured. It is resolved once, to `consumed` (shipped)
  or `released`, and then never changes; it is deleted only by LIF-19's day-60 deletion and, since Phase 4 (0083),
  once released, with its deleted order or with the item taken off one. `order_id` and `order_line_id` are foreign
  keys to the order and its line (0083); a line holds each variant once at a time.
- **Expiry may leave held units short; nothing else may.** `available` is `GREATEST(on_hand - reserved - unsellable,
  0)`, and the old check that it never falls below zero is replaced by `reserved <= on_hand`. The movement trigger
  refuses a movement taking stock that is free below zero, except two that take nothing free: expired stock leaving (a
  write-off, refused only while what stays on hand would not cover what is held), and a sale naming the reservation it
  ships (`reference_type = 'reservation'`), which takes that reservation's units, never more, once it is `consumed`.
  A commit-time check holds a consumed reservation to having shipped exactly its quantity. The daily expiry pass tells
  the shop once about a level short of what it holds (`short_notified`), and resets that once it recovers.
- **Held stock is kept.** While a variant holds or was ordered on an active reservation it is not retired or deleted;
  its product is not switched to made to order (`keep_held_variants`). The day-60 deletion removes reservations before
  the catalogue.
- **One lock order for every stock writer:** the products, in id order (`FOR NO KEY UPDATE`), then the levels, in
  variant order, then the reservations, then each level's batches and serials. A writer may then update its product
  (the public stock state) without waiting on another writer holding the same product.

**Built in Phase 3 Slice 3b (migration 0059, 2026-10-20):** `serial_numbers`, `serial_status`,
`products.serial_format` and `business_type_presets.default_serial_format` (INV-14, INV-23), with these decisions against
the design below:
- **Unique among the units held, shop-wide:** a partial unique index on `(tenant_id, serial)` for `in_stock` and
  `reserved` rows. A sold or written-off serial stays as history and may come back as a new row (a trade-in, a repair).
  Stored normalised: an IMEI as its 15 digits (spaces and dashes dropped), any other serial upper-cased.
- **Never more serials than units:** a constraint trigger, deferred to commit, on serial rows and on movements, so a
  change that moves stock and marks its serials is judged as a whole. Units with no serial yet are allowed (added
  later); a fall naming fewer serials than units takes those first, and the ledger refuses one it cannot cover.
- **History:** `left_movement_id` records the movement a unit left by (a write-off now, a sale in Phase 4); a row that
  has left never changes, and an in-stock one may be corrected or deleted (a typo). A row goes with its variant, or by
  LIF-19's day-60 deletion.
- Serial tracking is refused on a measured unit (a check), and turned off only while no unit holds a serial (a
  trigger). `default_serial_format` is `imei` for mobiles and gadgets.

**Built in Phase 3 Slice 3a (migration 0058, 2026-10-20):** `stock_batches`, `stock_movements.batch_id` and
`stock_check_lines.batch_id` (INV-12, INV-13), with these decisions against the design below:
- **One movement per batch.** A movement of a batch-tracked product names exactly one open batch of its variant, and
  the movement trigger moves that batch's quantity with the level, under the level's lock. A batch's quantity is its
  `opening_quantity` plus its own movements, and a variant's on hand is the sum of its open batches; a trigger refuses
  any other change to a batch's stock, and a batch is deleted only with its variant or by LIF-19's day-60 deletion.
  `InventoryLedger.apply()` splits a change across batches in the picking order (expiry first, none last, oldest
  received among equals); a sale never takes an expired batch, any other unnamed loss takes it last.
- **Arriving stock** opens a batch (optional code and expiry, never already past), joins an open one with the same code,
  or goes into the variant's one "no expiry" batch (`is_default`), so a missing date never blocks anything (INV-22).
- **`stock_levels.unsellable`** is the stock in expired open batches: the movement trigger works it out with every
  movement, and the daily expiry pass (`tenant.refresh_unsellable`, at 00:05 Asia/Dhaka) at the day boundary.
  `tenant.dhaka_today()` is the day expiry is measured against; an expiry date is the batch's last sellable day.
- **Switching batch tracking** on puts each variant's held stock into its "no expiry" batch as its opening quantity,
  with no movement; off closes the open batches (kept, with their history) and is refused while expired stock waits
  to be written off.
- A stock check counts a variant as a whole or batch by batch, never both (a unique index on the line).
- No per-batch cost: movements keep the variant's average cost (INV-10, INV-11).

**Built in Phase 3 Slice 2b, shared stock (migration 0057, 2026-10-20):** `products.shared_stock`,
`product_variants.pack_amount` and `product_variants.is_stock_holder` (INV-24), as designed in the catalogue section:
- The stock holder has combination key `#stock` (`STOCK_HOLDER_KEY`), no pack amount, and is the only variant of a
  sharing product with a level and movements. The movement trigger refuses a movement on any other variant of a sharing
  product, and on a holder whose product no longer shares. Catalogue reads leave it out in the variant repository
  itself; the price range and ATR-14's limit trigger leave it out too. Turning sharing off retires it, keeping its
  history; turning it on again brings the same row back.
- A pack is a whole number for a whole-unit product (a trigger on `pack_amount`, and `keep_whole_stock` refuses a unit
  change while a pack is a fraction). `shared_stock` changes only while no variant of the product, holder included,
  has stock on hand or reserved (`keep_shared_switch_empty`). Shared stock is never made to order or serial-numbered
  (a check).
- `InventoryLedger.apply()` takes a change named on a sharing variant as that many whole packs and records pack x
  quantity on the holder; no caller multiplies a pack amount itself.

**Built in Phase 3 Slice 2b (migration 0056, 2026-10-20):** `stock_checks` and `stock_check_lines` (INV-07). Against
the design below, a check stores each line it counted: what the variant held (`expected`, read under the level's
lock), what was counted, the variant's average cost at that moment (`unit_cost`, null when unknown) and the recount
movement behind a difference (`movement_id`, null when the count matched). So a check reports the value gained or lost
however the cost moves later, and shows the lines that matched too. Lines hold the product and variant by value, as
movements do. A check is never changed: the application role holds SELECT, INSERT and DELETE (DELETE for LIF-19's
day-60 deletion only). INV-18's figures need no table: they are read from the levels and the movements.

```sql
-- Quantities are numeric(14,3) throughout; a trigger refuses a fractional quantity when the product's
-- stock_unit is discrete (piece, dozen, pack, box) — UOM-03.

CREATE TABLE tenant.stock_levels (                  -- INV-01, one row per tracked variant
    tenant_id       uuid NOT NULL,
    variant_id      uuid NOT NULL,
    on_hand         numeric(14,3) NOT NULL DEFAULT 0 CHECK (on_hand >= 0),
    reserved        numeric(14,3) NOT NULL DEFAULT 0 CHECK (reserved >= 0),
    unsellable      numeric(14,3) NOT NULL DEFAULT 0 CHECK (unsellable >= 0),  -- INV-13 expired, not yet written off
    available       numeric(14,3) GENERATED ALWAYS AS (GREATEST(on_hand - reserved - unsellable, 0)) STORED,
    low_notified    boolean NOT NULL DEFAULT false,  -- INV-08
    short_notified  boolean NOT NULL DEFAULT false,  -- INV-13/INV-15: expiry left held units short, shop told
    PRIMARY KEY (tenant_id, variant_id),
    CHECK (reserved <= on_hand),  -- overselling is impossible at the data layer: the triggers refuse taking more
                                  -- than is free; only expiry can leave held units without sellable stock
    FOREIGN KEY (tenant_id, variant_id) REFERENCES tenant.product_variants(tenant_id, id)
);

CREATE TYPE tenant.stock_reason AS ENUM (           -- INV-04
    'initial', 'purchase_receipt', 'sale', 'return_received', 'damaged', 'lost', 'expired',
    'recount', 'manual_adjustment');

CREATE TABLE tenant.stock_movements (               -- INV-03: append-only ledger
    id              bigserial PRIMARY KEY,
    tenant_id       uuid NOT NULL,
    variant_id      uuid NOT NULL,
    batch_id        uuid,                         -- INV-12, when batch-tracked
    quantity_delta  numeric(14,3) NOT NULL CHECK (quantity_delta <> 0),
    on_hand_after   numeric(14,3) NOT NULL,
    reason          tenant.stock_reason NOT NULL,
    unit_cost       numeric(12,4),                -- INV-11; null = unknown, never 0
    reference_type  text,                         -- 'order' | 'purchase_receipt' | 'stock_check' | null
    reference_id    uuid,
    actor_user_id   uuid,
    note            text,
    created_at      timestamptz NOT NULL DEFAULT now(),
    FOREIGN KEY (tenant_id, variant_id) REFERENCES tenant.product_variants(tenant_id, id)
);
CREATE INDEX ON tenant.stock_movements (tenant_id, variant_id, id DESC);   -- INV-09 history
-- Insert-only trigger (same as tenant.balance_ledger / tenant.activity_log): UPDATE/DELETE refused for
-- every role. INV-05: stock_levels.on_hand = SUM(quantity_delta) per variant, provable by test.

CREATE TABLE tenant.stock_batches (                 -- INV-12
    id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id       uuid NOT NULL,
    variant_id      uuid NOT NULL,
    batch_code      text,
    expires_on      date,                         -- null = no expiry, drawn last
    quantity        numeric(14,3) NOT NULL CHECK (quantity >= 0),
    received_at     timestamptz NOT NULL DEFAULT now(),
    expiry_notified_at timestamptz,               -- INV-13 once per batch
    UNIQUE (tenant_id, id),
    FOREIGN KEY (tenant_id, variant_id) REFERENCES tenant.product_variants(tenant_id, id)
);
CREATE INDEX ON tenant.stock_batches (tenant_id, variant_id, expires_on NULLS LAST, received_at)
    WHERE quantity > 0;                           -- FEFO pick order

CREATE TYPE tenant.serial_status AS ENUM ('in_stock', 'reserved', 'sold', 'returned', 'written_off');

CREATE TABLE tenant.serial_numbers (                -- INV-14 (built in Slice 3b)
    id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id       uuid NOT NULL,
    variant_id      uuid NOT NULL,
    serial          varchar(64) NOT NULL,          -- normalised: an IMEI's digits, else upper-case
    status          tenant.serial_status NOT NULL DEFAULT 'in_stock',
    received_movement_id bigint,                   -- null for a serial added later
    left_movement_id bigint,                       -- the write-off, or (Phase 4) the sale
    sold_order_id   uuid,
    created_at      timestamptz NOT NULL DEFAULT now(),
    updated_at      timestamptz NOT NULL DEFAULT now(),
    FOREIGN KEY (tenant_id, variant_id) REFERENCES tenant.product_variants(tenant_id, id) ON DELETE CASCADE
);
CREATE UNIQUE INDEX ON tenant.serial_numbers (tenant_id, serial) WHERE status IN ('in_stock', 'reserved');

CREATE TYPE tenant.reservation_status AS ENUM ('active', 'consumed', 'released');

CREATE TABLE tenant.stock_reservations (            -- INV-15, INV-16 (built in Slice 5a)
    id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id       uuid NOT NULL,
    order_id        uuid NOT NULL,                -- FK to tenant.orders, ON DELETE CASCADE (Phase 4, 0083)
    order_line_id   uuid NOT NULL,                -- FK to tenant.order_lines, likewise
    product_id      uuid NOT NULL,                -- held by value, like movements
    variant_id      uuid NOT NULL,                -- the variant holding the stock (a shared stock's holder)
    sold_variant_id uuid NOT NULL,                -- the variant ordered
    ordered         numeric(14,3) NOT NULL CHECK (ordered > 0),   -- units, or packs of a shared stock
    pack_amount     numeric(14,3) CHECK (pack_amount > 0),        -- INV-24, null unless shared
    quantity        numeric(14,3) NOT NULL CHECK (quantity > 0),  -- held, in the stock's unit
    status          tenant.reservation_status NOT NULL DEFAULT 'active',
    expires_at      timestamptz,                  -- set only while awaiting online payment
    created_at      timestamptz NOT NULL DEFAULT now(),
    resolved_at     timestamptz,
    UNIQUE (tenant_id, id),
    CHECK ((status = 'active') = (resolved_at IS NULL))
);
CREATE UNIQUE INDEX ON tenant.stock_reservations (tenant_id, order_line_id, sold_variant_id) WHERE status = 'active';
CREATE INDEX ON tenant.stock_reservations (tenant_id, variant_id) WHERE status = 'active';
CREATE INDEX ON tenant.stock_reservations (tenant_id, expires_at) WHERE status = 'active' AND expires_at IS NOT NULL;
CREATE INDEX ON tenant.stock_reservations (tenant_id, order_id);
-- INV-05: stock_levels.reserved = SUM(quantity) of this variant's active reservations, kept by the trigger.

CREATE TABLE tenant.stock_checks (                  -- INV-07: groups one stock check's recount movements
    id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id       uuid NOT NULL,
    actor_user_id   uuid,
    note            varchar(200),
    created_at      timestamptz NOT NULL DEFAULT now(),
    UNIQUE (tenant_id, id)
);

CREATE TABLE tenant.stock_check_lines (             -- INV-07: one counted variant (built in Slice 2b)
    tenant_id       uuid NOT NULL,
    check_id        uuid NOT NULL,
    product_id      uuid NOT NULL,                -- by value, like a movement's
    variant_id      uuid NOT NULL,
    expected        numeric(14,3) NOT NULL CHECK (expected >= 0),  -- held when counted, under the level's lock
    counted         numeric(14,3) NOT NULL CHECK (counted >= 0),
    unit_cost       numeric(12,4),                -- the average cost at that moment; null = unknown
    movement_id     bigint,                       -- the recount movement; null when the count matched
    PRIMARY KEY (tenant_id, check_id, variant_id),
    FOREIGN KEY (tenant_id, check_id) REFERENCES tenant.stock_checks(tenant_id, id) ON DELETE CASCADE
);
```

#### Purchasing (PUR)

**Built in Phase 3 Slice 4a (migration 0060, 2026-10-20):** `suppliers`, `purchase_counters`, `purchase_status`,
`purchase_orders` and `purchase_order_lines` (PUR-01 to PUR-03, PUR-05). Receipts follow in Slice 4b. Against the
design below:
- **A draft has no number.** `number` is null exactly while the purchase is a draft (a check), so a draft can be
  deleted without leaving a gap; placing it takes the next number from the shop's counter row, which the statement
  taking it holds locked to the end of its transaction. A trigger keeps a number once given, never lets a placed
  purchase go back to draft, and deletes only a draft (and LIF-19's day-60 deletion).
- **Lines hold the product and variant by value**, like a movement's, so a purchase outlives a product deleted for good
  (PRD-13); each line has a `position`, and one line per variant per purchase. A trigger checks a new line names one
  of the product's own variants, never a size drawing on a shared stock (INV-24), in whole numbers unless measured
  (UOM-03); a line keeps its variant and purchase, and one with stock received on it is kept. A product moves to a
  whole-number unit only while no unfinished purchase buys a fraction of it (`keep_whole_stock`, extended).
- **Suppliers:** `address` is `varchar(500)`, `phone` `varchar(30)` as the shop's contact phone; the name is unique
  among live suppliers ignoring case (a partial unique index on `lower(name)`). Archived, never deleted, except at
  day 60.
- `close_reason` (PUR-06) is added with receiving and closing short, in Slice 4b.

**Built in Phase 3 Slice 4b (migration 0061, 2026-10-20):** `purchase_receipts`, `purchase_receipt_lines` and
`purchase_orders.close_reason` (PUR-04, PUR-06, PUR-08), with these decisions against the design below:
- **The received quantity is kept by the database.** A receipt line's insert locks its item, refuses one not on the
  receipt's purchase, refuses accepted plus rejected beyond what is still to come, refuses a fraction of a whole-unit
  product, and adds the accepted units to the item's `quantity_received`, which nothing else may move (a new item has
  received nothing). A check keeps it at or under what was ordered. Rejected units stay outstanding.
- **Receipts never change** (PUR-08): an update is refused on both tables, and a delete except by LIF-19's day-60
  deletion. A receipt is taken only against a placed, open purchase (`ordered`, `partially_received`).
- **The average cost is kept by the movement trigger** (INV-10): a `purchase_receipt` movement carries its unit cost,
  and when it has one, the variant's `avg_cost` becomes (held x average + received x cost) / (held + received), to four
  decimals, half up, under the level's lock; with nothing held, or no average yet, it is the receipt's cost. A receipt
  with no cost leaves it. A `purchase_receipt` movement must bring stock in and name its receipt
  (`reference_type = 'purchase_receipt'`). Typing the average by hand ends at the first receipt carrying a cost.
- A receipt line has no `id`: one line per item per receipt (the primary key). Its `batch_id` and `movement_id` are
  held by value; `movement_id` is set exactly when units were accepted, and a reason exactly when units were rejected.

```sql
CREATE TABLE tenant.suppliers (                     -- PUR-01 (built in Slice 4a)
    id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id       uuid NOT NULL,
    name            varchar(200) NOT NULL,
    phone           varchar(30),
    email           varchar(254),
    address         varchar(500),
    notes           varchar(1000),
    archived_at     timestamptz,
    created_at      timestamptz NOT NULL DEFAULT now(),
    updated_at      timestamptz NOT NULL DEFAULT now(),
    UNIQUE (tenant_id, id)
);
CREATE UNIQUE INDEX ON tenant.suppliers (tenant_id, lower(name)) WHERE archived_at IS NULL;

CREATE TABLE tenant.purchase_counters (             -- PUR-03, a locked row per shop, as invoice_counters
    tenant_id       uuid PRIMARY KEY,
    last_number     integer NOT NULL DEFAULT 0
);

CREATE TYPE tenant.purchase_status AS ENUM
    ('draft', 'ordered', 'partially_received', 'received', 'closed_short', 'cancelled');

CREATE TABLE tenant.purchase_orders (               -- PUR-02 (built in Slice 4a)
    id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id       uuid NOT NULL,
    number          integer CHECK (number > 0),   -- null while a draft; given when placed
    supplier_id     uuid,
    status          tenant.purchase_status NOT NULL DEFAULT 'draft',
    expected_on     date,
    notes           varchar(1000),
    created_at      timestamptz NOT NULL DEFAULT now(),
    updated_at      timestamptz NOT NULL DEFAULT now(),
    ordered_at      timestamptz,                  -- null while a draft
    UNIQUE (tenant_id, number),
    UNIQUE (tenant_id, id),
    CHECK ((status = 'draft') = (number IS NULL) AND (number IS NULL) = (ordered_at IS NULL)),
    FOREIGN KEY (tenant_id, supplier_id) REFERENCES tenant.suppliers(tenant_id, id)
);

CREATE TABLE tenant.purchase_order_lines (          -- PUR-02, PUR-05 (built in Slice 4a)
    id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id         uuid NOT NULL,
    purchase_order_id uuid NOT NULL,
    product_id        uuid NOT NULL,              -- held by value, checked by a trigger
    variant_id        uuid NOT NULL,              -- held by value; a shared stock's holder, never one of its sizes
    position          integer NOT NULL,
    quantity_ordered  numeric(14,3) NOT NULL CHECK (quantity_ordered > 0),
    quantity_received numeric(14,3) NOT NULL DEFAULT 0 CHECK (quantity_received >= 0),
    unit_cost         numeric(12,4) CHECK (unit_cost >= 0),
    UNIQUE (tenant_id, id),
    UNIQUE (purchase_order_id, variant_id),
    FOREIGN KEY (tenant_id, purchase_order_id) REFERENCES tenant.purchase_orders(tenant_id, id) ON DELETE CASCADE
);
-- PUR-05 incoming = SUM(greatest(quantity_ordered - quantity_received, 0)) over lines of 'ordered' /
-- 'partially_received' orders; never part of stock_levels.

CREATE TABLE tenant.purchase_receipts (             -- PUR-04, immutable (PUR-08) (built in Slice 4b)
    id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id         uuid NOT NULL,
    purchase_order_id uuid NOT NULL,
    received_at       timestamptz NOT NULL DEFAULT now(),
    actor_user_id     uuid,
    note              varchar(200),
    UNIQUE (tenant_id, id),
    FOREIGN KEY (tenant_id, purchase_order_id) REFERENCES tenant.purchase_orders(tenant_id, id)
);

CREATE TABLE tenant.purchase_receipt_lines (
    tenant_id          uuid NOT NULL,
    receipt_id         uuid NOT NULL,
    purchase_line_id   uuid NOT NULL,
    quantity_accepted  numeric(14,3) NOT NULL CHECK (quantity_accepted >= 0),
    quantity_rejected  numeric(14,3) NOT NULL DEFAULT 0 CHECK (quantity_rejected >= 0),
    reject_reason      varchar(200),              -- exactly when units were rejected
    unit_cost          numeric(12,4) CHECK (unit_cost >= 0),
    batch_id           uuid,                      -- created by this receipt when batch-tracked
    movement_id        bigint,                    -- the purchase_receipt stock movement it wrote; null when none accepted
    PRIMARY KEY (tenant_id, receipt_id, purchase_line_id),
    FOREIGN KEY (tenant_id, receipt_id) REFERENCES tenant.purchase_receipts(tenant_id, id),
    FOREIGN KEY (tenant_id, purchase_line_id) REFERENCES tenant.purchase_order_lines(tenant_id, id)
);
-- PUR-07 "Add stock" writes a purchase_orders row already 'received' plus one receipt, in one transaction.
```

#### Product landing pages (LND)

```sql
CREATE TABLE tenant.product_slug_redirects (       -- LND-04: an old slug keeps resolving after a change
    tenant_id       uuid NOT NULL,
    old_slug        text NOT NULL,
    product_id      uuid NOT NULL,
    created_at      timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (tenant_id, old_slug),
    FOREIGN KEY (tenant_id, product_id) REFERENCES tenant.products(tenant_id, id)
);
-- A slug is set at creation and never follows a rename; a deliberate slug change inserts the old one
-- here, and a new product may not take a slug still held here. Public lookup: products.slug first,
-- then this table (answering with the current slug, which the storefront redirects to with a 308, LND-04).

CREATE TABLE tenant.ad_tracking_settings (          -- LND-15 to LND-17, one row per tenant (built in 9b, 0069)
    tenant_id             uuid PRIMARY KEY,
    meta_pixel_id         text,                      -- public; rendered into landing pages, on GET /v1/shop
    meta_capi_token_enc   bytea,                     -- Conversions API token, sealed (SEC-10), never returned
    updated_at            timestamptz NOT NULL DEFAULT now()
);
-- Sealed by the server's secret box: AES-256-GCM with a fresh nonce, the key's fingerprint, and the shop and the
-- purpose bound in, so a value copied to another shop's row does not open (DATA_ENCRYPTION_KEY, RUNBOOKS §2).
```

Orders created from a landing page carry `source = 'landing_page'` on `tenant.orders` (Phase 4, LND-09);
the same column distinguishes storefront, dashboard and API orders (SFT-06).

#### Delivery zones, size charts, option sets and the catalog feed (DLV, PRD-17, ATR-16, FED)

```sql
CREATE TABLE tenant.delivery_zones (                -- DLV-01; built in Slice 1c (0053)
    id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id       uuid NOT NULL,
    name            varchar(60),                    -- null = follows the home area ("Inside Dhaka city")
    charge          numeric(10,2) NOT NULL CHECK (charge >= 0),
    is_home         boolean NOT NULL DEFAULT false, -- DLV-01: "Inside <home area>", exactly one, never deleted
    is_fallback     boolean NOT NULL DEFAULT false, -- DLV-02: "Outside <home area>", exactly one, never deleted
    no_delivery     boolean NOT NULL DEFAULT false, -- DLV-06: public orders to this zone are refused
    created_at      timestamptz NOT NULL DEFAULT now(),
    updated_at      timestamptz NOT NULL DEFAULT now(),
    UNIQUE (tenant_id, id),
    CHECK (NOT (is_home AND is_fallback)),
    CHECK (name IS NOT NULL OR is_home OR is_fallback)  -- only those two follow the home area's name
);
CREATE UNIQUE INDEX delivery_zones_one_fallback_idx ON tenant.delivery_zones (tenant_id) WHERE is_fallback;
CREATE UNIQUE INDEX delivery_zones_one_home_idx ON tenant.delivery_zones (tenant_id) WHERE is_home;
-- Decided in Slice 1c: an automatic name is not stored. The API builds "Inside/Outside <home area>" in English and
-- Bangla from the home zone's areas ("ঢাকা সিটির ভেতরে"), so it reads right in either language and follows a new
-- home area with nothing to rewrite; a name the tenant sets is kept as typed.

CREATE TABLE tenant.delivery_zone_areas (           -- DLV-01, DLV-02: CUS-08 areas at three levels
    tenant_id       uuid NOT NULL,
    zone_id         uuid NOT NULL,
    zilla_id        smallint,                       -- exactly one of these three is set: a whole district,
    city_code       text,                           -- a whole city area (control.cities),
    location_id     integer,                        -- or one thana (control.locations.id), each by value
    CHECK (num_nonnulls(zilla_id, city_code, location_id) = 1),
    FOREIGN KEY (tenant_id, zone_id) REFERENCES tenant.delivery_zones(tenant_id, id) ON DELETE CASCADE
);
CREATE UNIQUE INDEX ON tenant.delivery_zone_areas (tenant_id, zilla_id) WHERE zilla_id IS NOT NULL;
CREATE UNIQUE INDEX ON tenant.delivery_zone_areas (tenant_id, city_code) WHERE city_code IS NOT NULL;
CREATE UNIQUE INDEX ON tenant.delivery_zone_areas (tenant_id, location_id) WHERE location_id IS NOT NULL;
-- Resolution (DLV-02): the zone naming the thana, else its city, else its zilla, else the fallback zone. Cities and
-- districts are stored as groups, never expanded, so platform changes flow through. The home zone's areas are the
-- home area: one city, one zilla, or the tenant's own thanas (DLV-01); the fallback has none.
-- The two default zones are made the first time anything reads or writes a shop's zones (the home zone covering
-- city 'dhaka' at 70, the fallback at 130), by inserts that do nothing when the row exists, so shop creation does
-- not depend on the delivery module and no backfill was needed.
-- The order line stores its computed delivery_charge (ORD-46), so editing a zone never changes old orders.

CREATE TABLE tenant.product_delivery_zones (        -- DLV-07: no rows = the product goes wherever the shop delivers
    tenant_id       uuid NOT NULL,
    product_id      uuid NOT NULL,
    zone_id         uuid NOT NULL,
    PRIMARY KEY (product_id, zone_id),
    FOREIGN KEY (tenant_id, product_id) REFERENCES tenant.products(tenant_id, id) ON DELETE CASCADE,
    FOREIGN KEY (tenant_id, zone_id) REFERENCES tenant.delivery_zones(tenant_id, id)  -- no cascade: DLV-07
);
-- Built in Slice 1c with PRIMARY KEY (tenant_id, product_id, zone_id), the shop's own key first like every other
-- composite key in §3.2.

CREATE TABLE tenant.size_charts (                   -- PRD-17: one per product or per category
    id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id       uuid NOT NULL,
    product_id      uuid,
    category_id     uuid,
    image_id        uuid,                           -- an image chart (MED-03) ...
    table_rows      jsonb,                          -- ... or a table: up to 15 rows x 10 cells of short text
    CHECK ((product_id IS NULL) <> (category_id IS NULL)),
    CHECK ((image_id IS NULL) <> (table_rows IS NULL))
);
CREATE UNIQUE INDEX size_charts_product ON tenant.size_charts (tenant_id, product_id) WHERE product_id IS NOT NULL;
CREATE UNIQUE INDEX size_charts_category ON tenant.size_charts (tenant_id, category_id) WHERE category_id IS NOT NULL;
-- Built in Slice 1b (0052) as a table only; Slice 6a (0065) made table_rows nullable and added image_id with the
-- image-or-table check above. An image chart is nothing without its image, so it goes with it (ON DELETE CASCADE).
-- Composite (tenant_id, product_id) and (tenant_id, category_id) keys cascade with their owner. A product without its own chart shows the one on its primary category or the
-- nearest category above it (PRD-17), resolved when the product is read.

CREATE TABLE tenant.option_sets (                   -- ATR-16; tenant_id NULL = platform set (same scope rule as attributes)
    id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id       uuid,
    name            varchar(60) NOT NULL,           -- 'S–XXL', 'Shoe 38–44', 'Common colors'
    preset_key      text,                           -- platform sets offered first for this shop type (PST)
    options         text[] NOT NULL CHECK (cardinality(options) BETWEEN 1 AND 50),
    sort_order      integer NOT NULL DEFAULT 0,
    CHECK (tenant_id IS NULL OR preset_key IS NULL)  -- only a platform set is offered by shop type
);
-- Built in Slice 1b (0052), with the attribute library's two-scope policies and unique lower(name) per scope.
-- The values are plain text, matched to or added as options of whichever attribute they are inserted into
-- (POST attributes/:id/options/batch), so a set is never tied to one attribute. Seeded: "S–XXL" (clothing),
-- "Shoe 38–44" (shoes_bags) and "Common colors", whose values are the platform Color options seeded with
-- their swatches (ATR-18).

CREATE TABLE control.catalog_feeds (                -- FED-01, FED-05: one row per tenant (built in 9b, 0069)
    tenant_id       uuid PRIMARY KEY REFERENCES control.tenants(id),
    token_hash      bytea NOT NULL UNIQUE,          -- SHA-256 of the 256-bit URL token, for lookup
    token_enc       bytea NOT NULL,                 -- sealed (SEC-10) so the dashboard can show the URL (FED-06)
    rotated_at      timestamptz NOT NULL DEFAULT now()
);
-- In control, not tenant (decided in Slice 9b): a feed request names only its token, so the row is found by its
-- hash before the shop is known, as API keys are. The feed is rendered from the public catalogue and cached by
-- catalogue version (FED-04); it has no table of its own beyond the token.
```

#### Combo packs (CMB) — Phase 4

```sql
CREATE TABLE tenant.combo_parts (                   -- CMB-01: a combo product's parts
    id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id        uuid NOT NULL,
    combo_product_id uuid NOT NULL,
    position         smallint NOT NULL CHECK (position BETWEEN 1 AND 10),          -- CMB-10
    quantity         numeric(14,3) NOT NULL CHECK (quantity > 0 AND quantity <= 20), -- per combo (UOM-03)
    UNIQUE (tenant_id, id),
    UNIQUE (combo_product_id, position),
    FOREIGN KEY (tenant_id, combo_product_id) REFERENCES tenant.products(tenant_id, id) ON DELETE CASCADE
);

CREATE TABLE tenant.combo_part_variants (           -- CMB-01: allowed variants; exactly one = a fixed part
    tenant_id        uuid NOT NULL,
    part_id          uuid NOT NULL,
    variant_id       uuid NOT NULL,
    position         smallint NOT NULL CHECK (position BETWEEN 1 AND 100),  -- the order the shop listed them
    PRIMARY KEY (part_id, variant_id),
    UNIQUE (part_id, position),
    FOREIGN KEY (tenant_id, part_id) REFERENCES tenant.combo_parts(tenant_id, id) ON DELETE CASCADE,
    FOREIGN KEY (tenant_id, variant_id) REFERENCES tenant.product_variants(tenant_id, id)  -- no cascade: CMB-08
);
CREATE INDEX ON tenant.combo_part_variants (tenant_id, variant_id);  -- CMB-02: combos to recompute on a stock change
-- A trigger refuses an allowed variant whose product is itself a combo (CMB-01, no nesting) or a shared stock's
-- hidden holder, a part of a product that is not a combo, and more than 100 allowed variants per part (CMB-10). A combo has one product_variants row (combination_key '') and no
-- stock_levels row; its products.stock_state is recomputed from its parts inside InventoryLedger.apply().

CREATE TABLE tenant.order_line_components (         -- CMB-03, CMB-04: a combo line's component variants
    id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id        uuid NOT NULL,
    order_line_id    uuid NOT NULL,
    position         integer NOT NULL CHECK (position > 0),  -- the parts in order, a choice's as first picked
    part_position    integer NOT NULL,
    product_id       uuid,                          -- advisory only, like order_lines.product_id (ORD-46)
    variant_id       uuid,                          -- advisory only, like order_lines.variant_id (ORD-46)
    -- snapshot, copied at order time:
    product_name     varchar(200) NOT NULL,
    attribute_values jsonb NOT NULL DEFAULT '[]',   -- as order_lines.attribute_values
    quantity         numeric(14,3) NOT NULL CHECK (quantity > 0),  -- units of this variant in one combo
    UNIQUE (order_line_id, position),
    FOREIGN KEY (tenant_id, order_line_id) REFERENCES tenant.order_lines(tenant_id, id) ON DELETE CASCADE
);
CREATE INDEX ON tenant.order_line_components (tenant_id, order_line_id);
CREATE INDEX ON tenant.order_line_components (tenant_id, variant_id);
-- A choice part picked as M-Red, M-Red, L-Black gives two rows: M-Red 2 and L-Black 1. A line of N combos is N
-- alike (combos picked differently are separate lines), so a combo comes back whole. Reservations and stock
-- movements for a combo line are ordinary per-variant rows on the combo's line (CMB-03, CMB-05); a movement's
-- stock-history label reaches its order and line through its reservation, naming the combo when the line has
-- components (built in Slice 4.5, 0091).
```

#### Modifiers (MNU) — Phase 4

```sql
-- Built in Phase 4 Slice 4.6b (MNU-01, agreed 2026-10-30, 0093): a product's modifier groups, shared by its variants,
-- replaced whole when the product is saved; never on a combo (the server refuses). RLS like every tenant table.
CREATE TABLE tenant.modifier_groups (
    id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id        uuid NOT NULL,
    product_id       uuid NOT NULL,
    name             varchar(60) NOT NULL,           -- "Spice level"
    min_select       smallint NOT NULL,
    max_select       smallint NOT NULL,
    position         smallint NOT NULL,              -- the product's order, from 0
    UNIQUE (tenant_id, id),
    CHECK (min_select >= 0 AND max_select >= 1 AND min_select <= max_select),
    FOREIGN KEY (tenant_id, product_id) REFERENCES tenant.products(tenant_id, id) ON DELETE CASCADE
);
CREATE INDEX ON tenant.modifier_groups (tenant_id, product_id, position);

CREATE TABLE tenant.modifier_options (
    id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id        uuid NOT NULL,
    group_id         uuid NOT NULL,
    name             varchar(60) NOT NULL,           -- "Extra cheese"
    price_change     numeric(10,2) NOT NULL DEFAULT 0,  -- either sign; a line's unit price never below 0 (MNU-02)
    is_default       boolean NOT NULL DEFAULT false, -- taken when a line names nothing for its group (MNU-03), never on the storefront
    position         smallint NOT NULL,
    FOREIGN KEY (tenant_id, group_id) REFERENCES tenant.modifier_groups(tenant_id, id) ON DELETE CASCADE
);
CREATE INDEX ON tenant.modifier_options (tenant_id, group_id, position);
-- Up to 10 groups a product and 20 options a group (validators). An order line copies its choices into
-- order_lines.modifiers, so a group changed or removed later leaves its orders as they were.
```

#### Shop-type presets (PST) — `control` schema, platform-wide

```sql
CREATE TABLE control.business_type_presets (        -- PST-01, PST-04
    key                 text PRIMARY KEY,          -- 'clothing', 'cosmetics', 'grocery', ...
    label_bn            text NOT NULL,
    label_en            text NOT NULL,
    default_stock_unit  text NOT NULL DEFAULT 'piece',
    default_batch       boolean NOT NULL DEFAULT false,
    default_serial      boolean NOT NULL DEFAULT false,
    default_not_tracked boolean NOT NULL DEFAULT false,
    default_low_stock   numeric(14,3) NOT NULL DEFAULT 5,
    suggested_attribute_ids uuid[] NOT NULL DEFAULT '{}',
    suggested_categories    jsonb NOT NULL DEFAULT '[]',
    up_front_fields         text[] NOT NULL DEFAULT '{}'  -- PST-05 (Slice 1b): ProductFormField names shown
                                                          -- before "More settings"
);
-- The operator edits rows through PATCH operator/presets/:key (PST-04; the application role holds UPDATE on this
-- table from 0052). The key never changes: shops and categories hold it by value.
-- control.tenants gains business_type text REFERENCES control.business_type_presets(key), nullable.
-- ONBOARDING-FLOW-DESIGN §7.2 (migration 0162): control.tenants gains sample_products text, nullable, CHECK in
-- ('shown','removed'): shown from a new shop's creation until its seller removes the samples; null for older shops.
```

### 3.3 Orders

**Built in Phase 4 Slice 4.1 (migration 0083, 2026-10-29),** to `PHASE-4-PLAN.md` §4: orders, their items, their
history and calls, the daily counters that number them, and customers, every table behind `tenant_isolation`. Money is
`numeric(12,2)` (DAT-05), quantities `numeric(14,3)` (UOM-03). The visible status is never stored: it is worked out
from the two axes, the confirming call and a manual override by one lookup (`visibleOrderStatus`, ORD-41), which the
list's filter is built from too. Decisions held by the database:
- **Numbers.** `YYMMDD-NNNN`, the day in Asia/Dhaka and that day's sequence from a counter row per shop and day, locked
  by the statement that takes it (ORD-04, D4-4); a rollback gives the number back, a deleted order's is never given
  again. An order takes its number last in its own transaction, so the counter is held briefly (KNOWN-GAPS §98): the
  column is empty only until then, and a deferred check (`orders_numbered`) refuses an order committed without one.
  The tracking ID is unique across the platform (ORD-05). An order keeps its number once given, its tracking ID,
  source and making time (`guard_order`).
- **Deletion.** An order is deleted only before it ships (`unfulfilled`, `processing`) and while no payment on it is
  verified (`unverified`, `pending_verification`, `payment_failed`), apart from LIF-19 (ORD-12, agreed 2026-10-29);
  its items, history and calls go with it, and so do its stock holds once released (the service releases them first).
- **History and calls are records.** Never updated; deleted only with their order or by LIF-19.
- **Customers are erased, not deleted** (CUS-09, Slice 4.4), apart from LIF-19. Their figures are worked out again
  from their orders whenever one changes (CUS-01, agreed 2026-10-29).
- **Order types** (MNU-04, amended 2026-10-29): a delivery has its customer, thana and address; a takeaway its
  customer and no address; a dine-in its table, name and phone optional. Only a delivery has a zone or a charge.

```sql
CREATE TYPE tenant.payment_status AS ENUM
    ('unverified', 'pending_verification', 'partially_paid', 'paid', 'payment_failed', 'refunded');
CREATE TYPE tenant.fulfillment_status AS ENUM
    ('unfulfilled', 'processing', 'partially_shipped', 'shipped', 'partially_delivered', 'delivered', 'returned');
CREATE TYPE tenant.status_override AS ENUM ('hold', 'cancelled', 'in_review');
CREATE TYPE tenant.fulfilment_type AS ENUM ('delivery', 'takeaway', 'dine_in');
CREATE TYPE tenant.order_source AS ENUM ('dashboard', 'api', 'storefront', 'landing_page');
CREATE TYPE tenant.call_outcome AS ENUM ('confirmed', 'no_answer', 'call_back_later', 'cancelled');
CREATE TYPE tenant.cancel_reason AS ENUM
    ('customer_cancelled', 'fake_order', 'unreachable', 'out_of_stock', 'duplicate', 'advance_not_paid', 'other');
    -- advance_not_paid: Phase 5 Slice 5.2 (D5-4, 0095), given by the server when an advance is not paid in time
CREATE TYPE tenant.order_history_field AS ENUM
    ('created', 'confirmed', 'status_override', 'payment_status', 'fulfillment_status', 'unit_price', 'delivery_charge');

CREATE TABLE tenant.order_counters (               -- ORD-04 (D4-4): one row per shop and day
    tenant_id       uuid NOT NULL,
    day             date NOT NULL,                  -- Asia/Dhaka
    last_number     integer NOT NULL DEFAULT 0,
    PRIMARY KEY (tenant_id, day)
);

CREATE TABLE tenant.customers (                    -- CUS-01: one per phone, kept by its orders
    id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id       uuid NOT NULL,
    phone           varchar(15),                    -- 01XXXXXXXXX; null once erased (CUS-09)
    name            varchar(100),                   -- the latest order's
    order_count     integer NOT NULL DEFAULT 0,     -- orders not cancelled
    total_spent     numeric(12,2) NOT NULL DEFAULT 0, -- grand totals of delivered orders
    last_order_at   timestamptz,
    erased_at       timestamptz,                    -- CUS-09 (Slice 4.4a): name and phone null from then on, for good
    created_at      timestamptz NOT NULL DEFAULT now(),
    updated_at      timestamptz NOT NULL DEFAULT now(),
    UNIQUE (tenant_id, id)
);
CREATE UNIQUE INDEX ON tenant.customers (tenant_id, phone) WHERE phone IS NOT NULL;
CREATE INDEX ON tenant.customers USING gin (name gin_trgm_ops);    -- DAT-13, CUS-02
CREATE INDEX ON tenant.customers USING gin (phone gin_trgm_ops);
CREATE INDEX ON tenant.customers (tenant_id, last_order_at DESC, id DESC);

-- Built in Phase 4 Slice 4.4b (CUS-03 to CUS-06, D4-14): a shop's shoppers, each one phone in one shop, made with a code
-- sent once to the phone (paid from the shop's balance) and signed in with a password after. RLS like every tenant
-- table; the app role reads and writes all four. The privacy delete (CUS-09) and LIF-19 remove them.
CREATE TABLE tenant.shoppers (
    id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id       uuid NOT NULL,
    phone           varchar(15) NOT NULL,           -- 01XXXXXXXXX, proved by the sign-up code
    name            varchar(100) NOT NULL,
    password_hash   text NOT NULL,                  -- bcrypt (D2)
    failed_signins  integer NOT NULL DEFAULT 0,     -- AUTH-14's rule: five within fifteen minutes lock it
    failing_since   timestamptz,
    created_at      timestamptz NOT NULL DEFAULT now(),
    updated_at      timestamptz NOT NULL DEFAULT now(),
    UNIQUE (tenant_id, id),
    UNIQUE (tenant_id, phone)
);
CREATE TABLE tenant.shopper_sessions (               -- a sign-in, as the token's hash; 30 days
    id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id       uuid NOT NULL,
    shopper_id      uuid NOT NULL,                  -- (tenant_id, shopper_id) -> tenant.shoppers, ON DELETE CASCADE
    token_hash      text NOT NULL UNIQUE,
    expires_at      timestamptz NOT NULL,
    created_at      timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE tenant.shopper_codes (                  -- CUS-04: a sign-up code's keyed hash (AUTH-05)
    id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id       uuid NOT NULL,
    phone           varchar(15) NOT NULL,
    code_hash       text NOT NULL,
    wrong_attempts  integer NOT NULL DEFAULT 0,     -- five, then a new code is needed
    expires_at      timestamptz NOT NULL,           -- five minutes
    used_at         timestamptz,
    created_at      timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ON tenant.shopper_codes (tenant_id, phone, created_at);  -- a phone's minute and hour (SMS-11)
CREATE INDEX ON tenant.shopper_codes (tenant_id, created_at);         -- the shop's 30 an hour
CREATE TABLE tenant.shopper_addresses (              -- CUS-06: up to 10, one the default
    id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id       uuid NOT NULL,
    shopper_id      uuid NOT NULL,                  -- (tenant_id, shopper_id) -> tenant.shoppers, ON DELETE CASCADE
    label           varchar(30) NOT NULL,           -- "Home"
    location_id     integer NOT NULL,               -- CUS-08: the thana, by value (control.locations)
    delivery_address varchar(500) NOT NULL,
    is_default      boolean NOT NULL DEFAULT false,
    created_at      timestamptz NOT NULL DEFAULT now(),
    updated_at      timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX ON tenant.shopper_addresses (tenant_id, shopper_id) WHERE is_default;

CREATE TABLE tenant.orders (
    id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id       uuid NOT NULL,
    order_number    varchar(16),                    -- YYMMDD-NNNN (ORD-04); set last, never null once committed
    tracking_id     varchar(8) NOT NULL UNIQUE,     -- no 0, O, 1, I; unique platform-wide (ORD-05)
    source          tenant.order_source NOT NULL DEFAULT 'dashboard',
    fulfilment_type tenant.fulfilment_type NOT NULL DEFAULT 'delivery',   -- MNU-04
    customer_id     uuid,                           -- FK (tenant_id, customer_id) to customers
    customer_name   varchar(100),
    customer_phone  varchar(15),
    location_id     integer,                        -- the thana (CUS-08), by value
    delivery_address varchar(500),
    table_ref       varchar(30),                    -- a dine-in's table
    delivery_zone_id uuid,                          -- DLV-02: the zone, by value, as held when ordered
    delivery_zone_name jsonb,                       -- { en, bn }
    zone_charge     numeric(12,2),
    extra_charge_per_kg numeric(12,2) NOT NULL DEFAULT 0,  -- RAT-14, as held
    payment_status  tenant.payment_status NOT NULL DEFAULT 'unverified',
    fulfillment_status tenant.fulfillment_status NOT NULL DEFAULT 'unfulfilled',
    status_override tenant.status_override,         -- ORD-41
    hold_until      timestamptz,                    -- ORD-51: a call back later's time
    confirmed_at    timestamptz,                    -- ORD-51: a confirming call
    confirmed_by    uuid,
    cancel_reason   tenant.cancel_reason,           -- ORD-52
    cancel_note     varchar(500),
    cancelled_at    timestamptz,
    subtotal        numeric(12,2) NOT NULL,
    delivery_charge numeric(12,2) NOT NULL,         -- ORD-06a, or set by hand
    delivery_charge_by_hand boolean NOT NULL DEFAULT false,
    discount        numeric(12,2) NOT NULL DEFAULT 0,
    grand_total     numeric(12,2) NOT NULL,
    advance_due     numeric(12,2) NOT NULL DEFAULT 0,   -- PRD-08
    cod_amount      numeric(12,2) NOT NULL,             -- ORD-16: grand total less the advance
    due             numeric(12,2) NOT NULL,
    courier_name    varchar(80),                    -- D4-7, entered when marked shipped (Slice 4.3)
    tracking_code   varchar(100),
    tracking_link   varchar(500),
    shipped_at      timestamptz,
    delivered_at    timestamptz,
    -- QTA-01/05/07: the ONLY column the handling counters read; order creation never touches it.
    handled_at      timestamptz,
    notes           varchar(1000),
    -- LND-07 (Slice 4.2): what the shopper wrote for the shop as they ordered; set once, never edited by staff.
    shopper_note    varchar(500),
    -- CUS-09 (Slice 4.4a): its customer was deleted at a privacy request; name, phone, address and shopper's note are
    -- null from then on, the totals, items and thana kept; a trigger keeps the erasure (migration 0089).
    customer_erased_at timestamptz,
    created_by      uuid,                               -- ORD-01: the staff member; null for a shopper's order
    created_at      timestamptz NOT NULL DEFAULT now(),
    updated_at      timestamptz NOT NULL DEFAULT now(),
    UNIQUE (tenant_id, id),
    UNIQUE (tenant_id, order_number),
    -- plus checks: the fulfilment type's fields (MNU-04; the customer's details only until erased); erased details
    -- blank; no zone or charge but on a delivery; a cancel reason exactly
    -- when cancelled; a hold time only on hold; money never negative and advance + COD = grand total.
);
CREATE INDEX ON tenant.orders (tenant_id, created_at DESC, id DESC);
CREATE INDEX ON tenant.orders (tenant_id, handled_at) WHERE handled_at IS NOT NULL; -- QTA-01/05 counters
CREATE INDEX ON tenant.orders (tenant_id, customer_id);
CREATE INDEX ON tenant.orders USING gin (customer_name gin_trgm_ops);   -- DAT-13, ORD-13
CREATE INDEX ON tenant.orders USING gin (customer_phone gin_trgm_ops);
CREATE INDEX ON tenant.orders USING gin (order_number gin_trgm_ops);

CREATE TABLE tenant.order_lines (                  -- ORD-46: a self-sufficient snapshot
    id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id       uuid NOT NULL,
    order_id        uuid NOT NULL,                  -- FK, ON DELETE CASCADE
    position        integer NOT NULL,
    -- advisory only, never required to render the line (PRD-13):
    product_id      uuid,
    variant_id      uuid,
    -- everything below is copied at order time, never read live:
    product_name    varchar(200) NOT NULL,
    sku             varchar(64),
    attribute_values jsonb NOT NULL DEFAULT '[]',   -- ATR-09, ATL-06: [{ name, value, dataType, unitKind, variantDefining,
                                                    --   design? }]; design: true marks a photo design's name (ATR-20)
    captured_values jsonb NOT NULL DEFAULT '[]',    -- ATR-08: [{ attributeId, name, value }]
    modifiers       jsonb NOT NULL DEFAULT '[]',    -- MNU-02 (4.6b): [{ groupId, groupName, optionId, optionName, priceChange }]
    thumbnail_media_id uuid,                        -- MED-09's count; best effort (ORD-47); a design's cover (PD-7),
                                                    -- kept while any order shows it (PD-8)
    thumbnail_url   text,
    stock_unit      tenant.stock_unit NOT NULL,
    list_price      numeric(12,2) NOT NULL,         -- the variant's price when ordered
    unit_price      numeric(12,2) NOT NULL,         -- with its modifiers' price changes (MNU-02), or set by hand (ORD-06)
    quantity        numeric(14,3) NOT NULL CHECK (quantity > 0),
    returned_quantity numeric(14,3) NOT NULL DEFAULT 0, -- ORD-10, INV-17 (Slice 4.3): came back, sellable or damaged; <= quantity
    pack_amount     numeric(14,3) CHECK (pack_amount > 0),   -- INV-24
    item_discount   numeric(12,2) NOT NULL DEFAULT 0,
    item_total      numeric(12,2) NOT NULL,
    weight_kg       numeric(10,3),                  -- ATR-13, effective per unit
    own_delivery_charge numeric(12,2),              -- DLV-03; null: a zone line
    delivery_mode   tenant.delivery_mode NOT NULL,
    delivery_charge numeric(12,2) NOT NULL,         -- what this line adds (ORD-06a)
    payment_policy  tenant.payment_policy NOT NULL, -- PRD-08
    policy_advance  numeric(12,2),
    advance         numeric(12,2) NOT NULL DEFAULT 0,
    UNIQUE (tenant_id, id),
    -- UOM-04, INV-24: a fraction only of a measured unit, and only whole packs of a shared stock.
    CHECK (quantity = trunc(quantity) OR (pack_amount IS NULL AND stock_unit IN ('kg', 'g', 'liter', 'ml')))
);
CREATE INDEX ON tenant.order_lines (tenant_id, order_id, position);
CREATE INDEX ON tenant.order_lines (tenant_id, product_id);          -- ATR-15
CREATE INDEX ON tenant.order_lines (tenant_id, thumbnail_media_id) WHERE thumbnail_media_id IS NOT NULL;

CREATE TABLE tenant.order_status_history (         -- ORD-08, ORD-14
    id              bigserial PRIMARY KEY,
    tenant_id       uuid NOT NULL,
    order_id        uuid NOT NULL,                  -- FK, ON DELETE CASCADE
    field           tenant.order_history_field NOT NULL,
    old_value       text,
    new_value       text,
    note            varchar(500),
    changed_by      uuid,
    changed_at      timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ON tenant.order_status_history (tenant_id, order_id, changed_at, id);
-- SCL-05: first candidate for monthly partitioning once a tenant's history grows large.

CREATE TABLE tenant.order_calls (                  -- ORD-51
    id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id       uuid NOT NULL,
    order_id        uuid NOT NULL,                  -- FK, ON DELETE CASCADE
    outcome         tenant.call_outcome NOT NULL,
    call_back_at    timestamptz,                    -- exactly when the outcome is call_back_later
    note            varchar(500),
    called_by       uuid,
    called_at       timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ON tenant.order_calls (tenant_id, order_id, called_at);
```

The stock held for an order (`stock_reservations.order_id`, `order_line_id`) and the serials sold to one
(`serial_numbers.sold_order_id`) are foreign keys to these tables since 0083. An order's courier is on its parcel
(`tenant.courier_parcels`, Phase 6 Slice 6.1), with its area (D6-5); `courier_name`, `tracking_code` and `tracking_link` here are
filled on booking too.

### 3.4 Payments, wallets, couriers, balance

```sql
-- Built in Phase 5 Slice 5.1 (WAL-01 to WAL-17, agreed 2026-10-31, 0094): the accounts a shop takes money into, keyed
-- by the order payments' methods (bkash, nagad, rocket, upay, bank). Only the owner changes them (WAL-07). A method's
-- accounts are saved as one list, an account kept by its id. RLS like every tenant table.
CREATE TYPE tenant.wallet_account_type AS ENUM ('personal', 'agent', 'merchant');   -- WAL-01, PAY-05's steps

CREATE TABLE tenant.wallet_accounts (
    id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id       uuid NOT NULL,
    method          tenant.payment_method NOT NULL CHECK (method NOT IN ('cash', 'cash_on_delivery')),
    account_name    varchar(100) NOT NULL,
    number          varchar(12),                      -- a wallet's, local form; Rocket's may be 12 digits
    account_type    tenant.wallet_account_type,       -- a wallet's
    note            varchar(500),
    bank_name       varchar(100),                     -- a bank's (WAL-14), with the next five
    account_number  varchar(100),
    branch          varchar(100),
    routing_number  varchar(100),
    swift_code      varchar(100),
    instructions    varchar(500),
    active          boolean NOT NULL DEFAULT false,   -- the one shoppers see (WAL-03, WAL-06)
    position        smallint NOT NULL,                -- the shop's order, from 0
    created_at      timestamptz NOT NULL DEFAULT now(),
    updated_at      timestamptz NOT NULL DEFAULT now(),
    UNIQUE (tenant_id, id),
    -- a bank has its name and account number and no wallet fields; a wallet its number and type and no bank fields
    CHECK (CASE WHEN method = 'bank' THEN bank_name IS NOT NULL AND account_number IS NOT NULL AND number IS NULL
                  AND account_type IS NULL
                ELSE number IS NOT NULL AND account_type IS NOT NULL AND bank_name IS NULL AND account_number IS NULL
                  AND branch IS NULL AND routing_number IS NULL AND swift_code IS NULL AND instructions IS NULL END)
);
CREATE UNIQUE INDEX ON tenant.wallet_accounts (tenant_id, method) WHERE active;                    -- WAL-03
CREATE UNIQUE INDEX ON tenant.wallet_accounts (tenant_id, method, number) WHERE number IS NOT NULL;  -- WAL-02
CREATE UNIQUE INDEX ON tenant.wallet_accounts (tenant_id, method, lower(account_number))
    WHERE account_number IS NOT NULL;
-- Gateway credentials and the account selected for automated payments (WAL-09, WAL-10) arrive with Slice 5.7.

CREATE TABLE tenant.payment_methods_on (           -- WAL-05 (amended 2026-11-04, 0104): a row means the owner turned it on
    tenant_id       uuid NOT NULL,
    method          tenant.payment_method NOT NULL,
    created_at      timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (tenant_id, method)
);

-- Built in Phase 5 Slice 5.2 (PAY-01 to PAY-08, agreed 2026-10-31, 0095): one attempt to pay an order on the payment
-- page, always for a Lytro order, its amount set by the server. Made awaiting payment for the stock hold's lifetime
-- (PAY-03); a transaction ID typed in time moves it to checking, where it waits for verification and no longer runs out
-- (D5-5); one nobody paid expires, a checkout's order cancelled with it ("advance not paid", D5-4). RLS like every
-- tenant table. (No `created` state: a session is made awaiting payment.)
CREATE TYPE tenant.payment_session_state AS ENUM ('awaiting_payment', 'checking', 'verified', 'needs_review', 'failed',
    'expired', 'cancelled');
CREATE TYPE tenant.payment_session_source AS ENUM ('checkout', 'staff_link');
CREATE TABLE tenant.payment_sessions (
    id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id       uuid NOT NULL,
    ref             varchar(32) NOT NULL UNIQUE,      -- the page's address: 128 random bits, 22 characters (PAY-23)
    order_id        uuid NOT NULL,                    -- FK (tenant_id, order_id), ON DELETE CASCADE
    source          tenant.payment_session_source NOT NULL,
    amount          numeric(12,2) NOT NULL CHECK (amount > 0),   -- the advance at checkout
    method          tenant.payment_method,            -- chosen at checkout, then the one paid by
    return_url      varchar(500),                     -- on the key's websites (PAY-04)
    cancel_url      varchar(500),
    state           tenant.payment_session_state NOT NULL DEFAULT 'awaiting_payment',
    expires_at      timestamptz NOT NULL,
    transaction_id  varchar(20),                      -- PAY-07: what the shopper typed, in capitals
    sender_number   varchar(11),
    paid_to         jsonb,                            -- { accountId, accountName, number, bankName, accountNumber } as it stood
    submitted_at    timestamptz,
    -- VER-01, PAY-14 (Slice 5.3, migration 0097): who verified or rejected it and when; a rejection's reason
    -- (no_payment_found, transaction_id_used, other) and note, shown to the shopper.
    decided_by      uuid,
    decided_at      timestamptz,
    reject_reason   tenant.payment_reject_reason,
    reject_note     varchar(500),
    created_at      timestamptz NOT NULL DEFAULT now(),
    updated_at      timestamptz NOT NULL DEFAULT now(),
    UNIQUE (tenant_id, id),
    CHECK ((transaction_id IS NULL) = (submitted_at IS NULL) AND (state <> 'checking' OR transaction_id IS NOT NULL))
);
-- One open session an order; the minute pass reads those awaiting payment by when they run out.
CREATE UNIQUE INDEX ON tenant.payment_sessions (tenant_id, order_id)
    WHERE state IN ('awaiting_payment', 'checking', 'needs_review');
CREATE INDEX ON tenant.payment_sessions (tenant_id, expires_at) WHERE state = 'awaiting_payment';

-- TEN-29 (Slice 5.2): the shop a page's reference belongs to, found before the shop is known, as a catalog feed's.
CREATE TABLE control.payment_session_refs (
    ref             varchar(32) PRIMARY KEY,
    tenant_id       uuid NOT NULL REFERENCES control.tenants(id),
    created_at      timestamptz NOT NULL DEFAULT now()
);

-- TVR-02, ADM-12 (Slice 5.2b, migration 0096): shoppers' "Report this page" reports, in control as the operator reads
-- every shop's; counted per IP for the hourly limit; deleted with the shop's sessions at day 60 (LIF-19).
CREATE TYPE control.payment_page_report_reason AS ENUM ('asked_for_pin', 'wrong_shop', 'wrong_amount', 'other');
CREATE TYPE control.payment_page_report_status AS ENUM ('open', 'dismissed', 'actioned');
CREATE TABLE control.payment_page_reports (
    id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id       uuid NOT NULL REFERENCES control.tenants(id),
    ref             varchar(32) NOT NULL,                 -- the reported page's session reference
    reason          control.payment_page_report_reason NOT NULL,
    note            varchar(500),                         -- needed with 'other'
    ip              inet,
    status          control.payment_page_report_status NOT NULL DEFAULT 'open',
    handled_by      uuid,                                 -- the operator who dismissed it or suspended the page
    handled_at      timestamptz,
    created_at      timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ON control.payment_page_reports (status, created_at);
CREATE INDEX ON control.payment_page_reports (tenant_id, status);
CREATE INDEX ON control.payment_page_reports (ip, created_at);   -- the hourly limit per visitor

-- Built in Phase 4 Slice 4.3a (ORD-15, ORD-22, ORD-43, D4-6): money recorded verified for an order -- the cash on
-- delivery collected when it is delivered or handed over (agreed 2026-10-30), and (Slice 4.3b) payments staff record.
-- It changes only by being voided, once (Slice 4.3b: the app may update only the three void columns, and a trigger
-- refuses changing a voided row); it goes with its order. Phase 5 adds session_id, verification_level and status for
-- payment sessions, and refunds (ORD-44, PAY-20).
CREATE TYPE tenant.payment_method AS ENUM ('cash_on_delivery', 'cash', 'bkash', 'nagad', 'rocket', 'upay', 'bank');
CREATE TABLE tenant.payments (
    id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id       uuid NOT NULL,
    order_id        uuid NOT NULL,                     -- (tenant_id, order_id) -> tenant.orders, ON DELETE CASCADE
    method          tenant.payment_method NOT NULL,
    amount          numeric(12,2) NOT NULL CHECK (amount > 0),
    sender_number   varchar(15),
    transaction_id  text,                              -- null exactly for cash on delivery and cash; platform-unique (4.3b)
    verified_by     uuid,
    verified_at     timestamptz NOT NULL DEFAULT now(),
    voided_at       timestamptz,                       -- Slice 4.3b: recorded by mistake; no longer counts toward paid
    voided_by       uuid,
    void_reason     varchar(500),                      -- set exactly when voided_at is (payments_void_check)
    -- VER-01, VER-12, PAY-20 (Slice 5.3, migration 0097): the session it was verified from, how it was verified, and
    -- a refund -- a record only; refunded, it no longer counts toward paid, and stays refunded (payments_guard).
    session_id      uuid,                              -- one payment per session (payments_session_key)
    verification_level tenant.verification_level NOT NULL DEFAULT 'manual',  -- manual, listener, gateway
    refunded_at     timestamptz,
    refunded_by     uuid,
    refund_note     varchar(500)                       -- set exactly when refunded_at is (payments_refund_check)
);
-- ORD-15 (Slice 4.3b): within a shop, one live payment per transaction ID; across shops, control.used_transaction_ids.
CREATE UNIQUE INDEX payments_live_transaction_key ON tenant.payments (tenant_id, transaction_id)
    WHERE transaction_id IS NOT NULL AND voided_at IS NULL;
CREATE UNIQUE INDEX payments_session_key ON tenant.payments (tenant_id, session_id) WHERE session_id IS NOT NULL;
-- The application role may update only the void and (Slice 5.3) refund columns; a voided payment stays void and a
-- refunded one refunded (tenant.guard_payment), but for its sender number, which a privacy delete empties (CUS-09).

-- Decided 2026-10-02: a plain unique index on tenant.payments/payment_sessions.transaction_id
-- only enforces platform-wide uniqueness while those rows exist. Once a tenant is hard-deleted
-- (LIF-19, day 60), its payment rows are gone and the transaction ID would silently become
-- reusable -- undermining DAT-09's intent for exactly the tenants most likely deleted for cause
-- (fraud). This table is append-only and never touched by tenant deletion (DAT-15 excludes it
-- explicitly), so a transaction ID, once used anywhere on the platform, is unusable forever.
CREATE TABLE control.used_transaction_ids (
    transaction_id  text PRIMARY KEY,
    first_used_at   timestamptz NOT NULL DEFAULT now(),
    tenant_id       uuid NOT NULL             -- the tenant that first used it, kept for audit even after that tenant is deleted; not a foreign key for that reason
);
-- VER-02 (Slice 5.3, migration 0097): every ID is kept in capitals, so the registry matches IDs ignoring case; a wallet
-- ID is 6 to 20 letters and digits wherever it is typed. Claimed when a payment is recorded or verified.

-- Phase 6 Slice 6.1 (migration 0107) and 6.2 (0108). RLS forced on all four tenant tables. Slice 6.5 adds a parcel's payout.
CREATE TABLE tenant.courier_connections (
    id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id       uuid NOT NULL,
    courier_key     text NOT NULL,
    credentials     bytea NOT NULL,                    -- sealed (SEC-08); never returned (CRR-03). Pathao: its tokens and chosen store, never the password
    is_default      boolean NOT NULL DEFAULT false,    -- CRR-05: unique per shop where true
    state           tenant.courier_connection_state NOT NULL DEFAULT 'active',  -- active, login_refused
    message_secrets bytea,                             -- sealed: its address's token and the signing token (CRR-03)
    last_message_at timestamptz,                       -- CRR-02: null shows "no messages yet"
    unsigned_at     timestamptz,                       -- when a message last failed verification; "token missing" while it's later than last_message_at (close-out)
    paste_warned_at timestamptz,                       -- CRR-15: the owner is told of a broken paste at most once a day
    account_fingerprint text,                          -- Phase 6 close-out: SHA-256 of the credential naming the courier account, never the credential; one account, one shop
    payout_page     smallint NOT NULL DEFAULT 1,       -- CRR-17 (Slice 6.5): the payout page the night run starts on
    payout_page_size smallint,                         -- how many a full payout page holds, once seen; null until then
    created_at      timestamptz NOT NULL DEFAULT now(),
    updated_at      timestamptz NOT NULL DEFAULT now(),
    UNIQUE (tenant_id, courier_key)
);
-- Phase 6 close-out (agreed 2026-11-07): across every shop, so a second shop connecting the same account is refused.
CREATE UNIQUE INDEX courier_connections_account_key ON tenant.courier_connections (courier_key, account_fingerprint)
    WHERE account_fingerprint IS NOT NULL;

CREATE TABLE tenant.courier_parcels (
    id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id       uuid NOT NULL,
    order_id        uuid NOT NULL,                     -- (tenant_id, order_id) to orders, on delete cascade
    courier_key     text NOT NULL,
    connection_id   uuid,                              -- by value: disconnecting leaves its parcels (CRR-20)
    state           tenant.parcel_state NOT NULL DEFAULT 'booking',  -- booking, booked, unknown, refused, cancelled
    invoice         varchar(100) NOT NULL,             -- the order's number; suffixed once a booking of it was cancelled
    consignment_id  varchar(100),
    tracking_code   varchar(100),
    courier_status  varchar(100),
    cod             numeric(12,2) NOT NULL,            -- what the order said was due
    note            varchar(500),
    weight_kg       numeric(10,3),
    area_code       text,                              -- D6-5: on the parcel, not the order
    delivery_charge numeric(12,2),
    fee_held        numeric(12,2) NOT NULL DEFAULT 0,  -- set aside until it settles; counts in the balance's held figure
    fee_rates       jsonb,                             -- PYG-14: the rates it was held at
    took_place      boolean NOT NULL DEFAULT false,    -- QTA-01: it took the order's place, so a refusal gives it back
    serials         jsonb NOT NULL DEFAULT '[]',       -- INV-14: named at booking
    serial_numbers  text[] NOT NULL DEFAULT '{}',      -- the same numbers alone, so two bookings can't name one
    refusal         varchar(200),                      -- CRR-07: its courier's own short words
    settled_at      timestamptz,                       -- when the order took it: moved, charged, stock out
    settle_problem  text,                              -- the message key of a stock problem for staff to clear
    look_ups        smallint NOT NULL DEFAULT 0,       -- D6-11: asked by our own number, how many times
    not_found       smallint NOT NULL DEFAULT 0,
    next_look_up_at timestamptz,
    booked_by       uuid,
    reading         text,                              -- CRR-29: what its courier's status means here (ParcelReading)
    last_news_at    timestamptz,                       -- the courier's own time; older news changes nothing
    last_change_at  timestamptz,                       -- D6-4: when its status last changed
    last_message_at timestamptz,                       -- D6-4: when a message last told of it
    last_check_at   timestamptz,                       -- CRR-14: when Lytro last asked
    checks_stopped_at timestamptz,                     -- D6-4: 30 days with no change; shows "no news", and Sync or news restarts it
    checks_restarted_at timestamptz,                   -- Phase 6 close-out: the last Sync, which starts the 30 days again as a change does
    cash_collected  numeric(12,2),                     -- ORD-43: what its courier reports
    cod_at_courier  numeric(12,2),                     -- a COD changed in the courier's panel
    attention       text,                              -- what staff should look at (ParcelAttention)
    paid_at         timestamptz,                       -- CRR-17 (Slice 6.5): when its courier says it paid the shop for it
    payout_id       varchar(64),                       -- the payout or invoice that did, where the courier names one
    created_at      timestamptz NOT NULL DEFAULT now(),
    updated_at      timestamptz NOT NULL DEFAULT now()
);
-- D6-4: the night check's pick, oldest first.
CREATE INDEX ON tenant.courier_parcels (tenant_id, created_at)
    WHERE state = 'booked' AND settled_at IS NOT NULL AND checks_stopped_at IS NULL
      AND (reading IS NULL OR reading NOT IN ('delivered', 'partly_delivered', 'returning'));
CREATE INDEX ON tenant.courier_parcels (tenant_id, courier_key, invoice);
-- CRR-08: two bookings at once make one parcel.
CREATE UNIQUE INDEX courier_parcels_live_key ON tenant.courier_parcels (tenant_id, order_id)
    WHERE state IN ('booking', 'booked', 'unknown');
CREATE INDEX ON tenant.courier_parcels (tenant_id, order_id, created_at);
CREATE INDEX ON tenant.courier_parcels (tenant_id)
    WHERE fee_held > 0 AND settled_at IS NULL AND state IN ('booking', 'booked', 'unknown');
CREATE INDEX ON tenant.courier_parcels (tenant_id, created_at)
    WHERE settled_at IS NULL AND state IN ('booking', 'booked', 'unknown');
CREATE INDEX ON tenant.courier_parcels (tenant_id, courier_key, consignment_id);
-- CRR-17: a payout's parcels.
CREATE INDEX ON tenant.courier_parcels (tenant_id, courier_key, payout_id);

-- CRR-17, D6-9 (Slice 6.5, read agreed 2026-11-06): a payout a courier made the shop, its figures as the courier gives them,
-- shown and never checked against the cash recorded. No courier gives an amount for one parcel, so the parcels carry its ID.
-- Read once: the unique key keeps a second night from reading it again. RLS forced; cleared with the shop at day 60 (LIF-19).
CREATE TABLE tenant.courier_payouts (
    id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id       uuid NOT NULL,
    courier_key     text NOT NULL,
    payout_id       varchar(64) NOT NULL,              -- the courier's own, e.g. Steadfast's payment_id
    amount          numeric(12,2) NOT NULL,
    charges         numeric(12,2),
    total           numeric(12,2),
    method          varchar(40),                       -- e.g. Bank
    paid_at         timestamptz NOT NULL,
    made_at         timestamptz,                       -- when the courier made it up
    parcels         integer NOT NULL DEFAULT 0,        -- how many parcels it settled
    ours            integer NOT NULL DEFAULT 0,        -- how many of those Lytro booked
    read_at         timestamptz NOT NULL DEFAULT now(),
    UNIQUE (tenant_id, courier_key, payout_id)
);
CREATE INDEX ON tenant.courier_payouts (tenant_id, paid_at);

-- CRR-12, CRR-13: a parcel's news, whichever way it came; a message is stored first, and applied after the courier has its answer.
CREATE TABLE tenant.courier_events (
    id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id       uuid NOT NULL,
    parcel_id       uuid REFERENCES tenant.courier_parcels (id) ON DELETE CASCADE,  -- none for a parcel Lytro didn't book
    courier_key     text NOT NULL,
    source          text NOT NULL,                     -- message, check, sync
    dedupe_key      text NOT NULL,                     -- its courier's own key where it sends one, else worked out
    raw_status      varchar(100),
    reading         text,
    message_en      varchar(500),
    message_bn      varchar(500),
    happened_at     timestamptz,
    news            jsonb NOT NULL,                    -- what the adapter read: IDs, cash, charge, COD; never the raw body
    received_at     timestamptz NOT NULL DEFAULT now(),
    applied_at      timestamptz,
    problem         text,
    UNIQUE (tenant_id, courier_key, dedupe_key)
);
CREATE INDEX ON tenant.courier_events (parcel_id, received_at);
CREATE INDEX ON tenant.courier_events (tenant_id, received_at) WHERE applied_at IS NULL;

-- DAT-51, D9-16 (Phase 9 Slice 9.5, migration 0132): each verified courier message as it arrived, kept in its own
-- transaction before it is read or answered; one that can't be read stays `unread` for the reconciliation. Only the
-- headers it is read by (content-type, idempotency-key); an unverified message keeps no body. Removed at [90] days
-- (RAW_MESSAGE_KEPT_DAYS) and with the shop's courier data. RLS like courier_events.
CREATE TABLE tenant.courier_raw_messages (
    id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id    uuid NOT NULL,
    courier_key  text NOT NULL,
    body         text NOT NULL,                                -- as received, up to 64 KB
    headers      jsonb NOT NULL DEFAULT '{}',
    outcome      text NOT NULL DEFAULT 'received',             -- received | read | unread
    event_id     uuid,                                         -- the courier_events row it gave, once read
    received_at  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ON tenant.courier_raw_messages (tenant_id, received_at);
CREATE INDEX ON tenant.courier_raw_messages (tenant_id, received_at) WHERE outcome <> 'read';

-- CRR-11, CRR-20: finds a message's shop before any tenant data is read; goes when the courier is disconnected or the address replaced.
CREATE TABLE control.courier_message_routes (
    token_hash      text PRIMARY KEY,                  -- SHA-256 of the address's token
    tenant_id       uuid NOT NULL,
    courier_key     text NOT NULL,
    connection_id   uuid NOT NULL UNIQUE,
    created_at      timestamptz NOT NULL DEFAULT now()
);

-- CUS-10, CUS-12 (Slice 6.4, migration 0109): a courier's own areas, one platform-wide list, read weekly with Lytro's own
-- token. Retired, never deleted, so an old parcel's area keeps its name.
CREATE TABLE control.courier_areas (
    id                 uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    courier_key        text NOT NULL,
    area_code          text NOT NULL,                  -- the courier's own id for it
    name               text NOT NULL,
    district_name      text NOT NULL,                  -- as the courier writes it
    post_code          text,
    zilla_id           smallint,                       -- matched from district_name; where staff search for it
    thana_id           integer,                        -- where it counts: named after its thana, or placed by the operator
    suggested_thana_id integer,                        -- a match the operator hasn't confirmed
    match              text NOT NULL,                  -- own_name, operator, suggested, none
    retired_at         timestamptz,
    refreshed_at       timestamptz NOT NULL,
    created_at         timestamptz NOT NULL DEFAULT now(),
    updated_at         timestamptz NOT NULL DEFAULT now(),
    UNIQUE (courier_key, area_code)
);

-- CRR-23 to CRR-25 (Slice 6.6, migration 0112): each courier's platform-wide state; no row is active. A booking's claim reads
-- it FOR SHARE and removal holds it FOR UPDATE, so removal waits for a claim in flight and no claim starts once removed.
CREATE TABLE control.courier_adapters (
    courier_key     text PRIMARY KEY,
    state           text NOT NULL DEFAULT 'active',  -- active, retiring, removed
    suggested_key   text,                            -- the courier shops are told to use instead
    retiring_since  timestamptz,
    removed_at      timestamptz,
    updated_at      timestamptz NOT NULL DEFAULT now()
);

-- SEC-11: every outbound call with a shop's courier credentials, never the credentials.
CREATE TABLE tenant.courier_credential_uses (
    id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id       uuid NOT NULL,
    courier_key     text NOT NULL,
    action          text NOT NULL,                     -- test, book, look_up, cancel, track, renew, payouts
    connection_id   uuid,                              -- none for a test of credentials not yet saved
    order_id        uuid,
    succeeded       boolean NOT NULL,
    at              timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ON tenant.courier_credential_uses (tenant_id, at);

CREATE TYPE tenant.ledger_entry_type AS ENUM ('top_up', 'sms', 'ai', 'extraction', 'fraud_check',
    'order_fee', 'product_fee', 'plan_payment', 'adjustment', 'reversal',
    'carry_over',                                       -- carry_over: LIF-21, a deleted shop's balance moved to the new one
    'addon');                                           -- addon: PLN-14, an add-on paid from the balance

CREATE TABLE tenant.balance_ledger (
    id              bigserial PRIMARY KEY,
    tenant_id       uuid NOT NULL,
    type            tenant.ledger_entry_type NOT NULL,
    amount          numeric(10,2) NOT NULL CHECK (amount <> 0),  -- signed, never zero
    units           numeric(10,2),
    rate_used       numeric(12,4),
    reference       jsonb,
    balance_after   numeric(12,2) NOT NULL DEFAULT 0,   -- filled by the insert trigger, never by the writer
    created_at      timestamptz NOT NULL DEFAULT now()
);
-- BAL-02, BAL-11 (migration 0055, 2026-10-20): the database keeps the balance from this table, the way
-- stock_levels is kept from stock_movements. A BEFORE INSERT trigger locks the tenant's control.tenants row
-- (so one tenant's entries apply in turn), fills balance_after and moves balance_amount to it; a trigger on
-- control.tenants refuses any other change to balance_amount (pg_trigger_depth() > 1 lets only the entry
-- trigger through). The application still locks the same row first, to check the frozen flag and the
-- overdraft floor (BAL-07, BAL-08, BAL-10) against the balance the entry then moves.
-- DAT-10: append-only. UPDATE and DELETE are refused for every role (tenant.reject_mutation(), 0026), and so is
-- TRUNCATE (0055), which row triggers never see; the application role holds only SELECT and INSERT.
-- The amount check covers entries written from 0055 on (NOT VALID); an earlier entry is never changed.
```

**Note on `transaction_id` uniqueness (PAY-16, BIL-07):** the SRS states this must be unique *platform-wide*, but `tenant.payment_sessions`/`payments` live in per-tenant, RLS-protected tables, so a plain unique index only covers one tenant. At launch (single cell, one schema) a lightweight `control.used_transaction_ids (transaction_id text primary key, first_used_at timestamptz, tenant_id uuid)` table (defined in full in section 2.4), written in the same transaction as the payment/session insert, gives the real platform-wide guarantee without weakening tenant RLS. This is exactly the kind of platform-wide uniqueness registry SCL-06 already anticipates living in the control schema once cells exist.

### 3.5 Keys, audit, misc

**Built in Phase 3 Slice 8 (migration 0064, 2026-10-20):** `control.api_keys`, `control.api_key_type` and
`control.api_usage` (API-01 to API-05, API-08, API-23, RTE-03), with these decisions against the design below:
- **In the control schema, not the tenant's.** The public API finds a key from its hash before it knows the shop, so
  the table needs no tenant context; every dashboard query still names the shop.
- **Only the key's SHA-256 hash is kept**, with a short prefix to recognise it by (`lytro_pk_` and four characters).
  The key is 32 random letters and digits, so a slow hash adds nothing. A revoked key stays, as history; keys go only
  with LIF-19's day-60 deletion.
- **Public keys only for now** (D3-1); scopes and IP allow-lists arrive with secret keys in Phase 8.
- **Website addresses** are exact origins, normalised when stored; a GIN index over the live keys' addresses answers
  a preflight, which carries no key (API-23).
- **`control.api_usage`** holds each shop's requests per billing cycle, flushed from the server's own counts every
  minute (D3-2, RED-04's pattern), and the highest quota warning sent for the cycle (RTE-03). Since migration 0070
  it also holds the requests the per-visitor limit refused and how many visitors they came from (RTE-06).
- The plan limit `requests_monthly` is seeded on every plan from 2.1 and filled into each shop's snapshot from its
  plan. `requests_per_minute_public` was too, until migration 0070 removed it from every plan, snapshot and
  override (KNOWN-GAPS §82); a plan's earlier versions and past invoices keep it as the record of what was sold.
- **The storefront's key** (Phase 3 Slice 12a, migration 0084): the shared storefront calls the public API like any
  website, with a public key of the shop's own, so its pages are counted and limited as the shop's (SFT-11, SFT-15).
  That key is made the first time the storefront serves the shop, named "Lytro storefront", its website the shop's
  own address. Unlike a shop's keys, its value is kept, sealed with the data key (SEC-10), because the storefront's
  server must present it on every page; it is never shown to anyone. One live one a shop (a partial unique index),
  not counted in the [20], and never changed or revoked from the dashboard.

```sql
CREATE TYPE control.api_key_type AS ENUM ('public');      -- 'secret' arrives in Phase 8

CREATE TABLE control.api_keys (                           -- API-01 to API-05, API-08 (built in Slice 8)
    id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id       uuid NOT NULL REFERENCES control.tenants(id),
    type            control.api_key_type NOT NULL DEFAULT 'public',
    name            varchar(80) NOT NULL,
    prefix          varchar(24) NOT NULL,                 -- 'lytro_pk_' and four characters, shown in the list
    key_hash        char(64) NOT NULL UNIQUE,             -- SHA-256 of the key; the key itself is shown once
    websites        text[] NOT NULL,                      -- exact origins a public key works from
    expires_at      timestamptz,
    created_by      uuid,
    created_at      timestamptz NOT NULL DEFAULT now(),
    last_used_at    timestamptz,                          -- written at most once a minute
    revoked_at      timestamptz,
    revoked_by      uuid,
    purpose         text,                                 -- 0084: 'storefront' for the key Lytro keeps for the storefront
    sealed_value    bytea,                                -- 0084: that key's value, sealed (SEC-10), so the storefront can use it
    CONSTRAINT api_keys_purpose_check CHECK ((purpose IS NULL OR purpose IN ('storefront'))
        AND (purpose IS NULL) = (sealed_value IS NULL))
);
CREATE INDEX ON control.api_keys (tenant_id, created_at);
CREATE INDEX ON control.api_keys USING gin (websites) WHERE revoked_at IS NULL;   -- API-23 preflight
CREATE UNIQUE INDEX api_keys_storefront_idx ON control.api_keys (tenant_id)
    WHERE purpose = 'storefront' AND revoked_at IS NULL;                         -- one live storefront key a shop

CREATE TABLE control.api_usage (                          -- RTE-03 (built in Slice 8)
    tenant_id       uuid NOT NULL REFERENCES control.tenants(id),
    cycle_start     timestamptz NOT NULL,                 -- the billing cycle's start (UPG-10, PYG-19)
    requests        bigint NOT NULL DEFAULT 0,
    warned_percent  integer NOT NULL DEFAULT 0,           -- 0, 50, 80 or 95: the highest warning sent
    updated_at      timestamptz NOT NULL DEFAULT now(),
    refused_requests bigint NOT NULL DEFAULT 0,           -- RTE-06: refused by the per-visitor limit
    refused_visitors integer NOT NULL DEFAULT 0,          -- RTE-06: the visitors those came from, each once a cycle
    refused_orders  integer NOT NULL DEFAULT 0,           -- RTE-08 (Slice 4.2): refused by the shop's order window
    refused_sessions integer NOT NULL DEFAULT 0,          -- RTE-08 (Slice 5.2b): refused by the shop's session window
    fast_spend_alerted_at timestamptz,                    -- RTE-12: the cycle's last fast-spend alert, at most daily
    -- RTE-11, PLN-15 (migration 0076): what packs mean to this cycle -- as media_bandwidth's
    pack_used       bigint NOT NULL DEFAULT 0,            -- taken from the shop's packs: past its own limit and pack_free
    pack_free       bigint NOT NULL DEFAULT 0,            -- the grace used before a pack was bought, never taken from it
    auto_packs      integer NOT NULL DEFAULT 0,           -- packs auto-buy bought this cycle, at most [3]
    auto_buy_state  text CHECK (auto_buy_state IN ('requested', 'failed')),  -- null, asked for one, or the balance was short
    PRIMARY KEY (tenant_id, cycle_start)
);

CREATE TABLE control.api_usage_daily (                    -- BND-08's twin for requests (Slice 11.5a.2, migration 0081)
    tenant_id       uuid NOT NULL REFERENCES control.tenants(id),
    cycle_start     timestamptz NOT NULL,                 -- the cycle the day belongs to, as api_usage's
    day             date NOT NULL,                        -- the Asia/Dhaka day the minute's flush added them on
    requests        bigint NOT NULL DEFAULT 0 CHECK (requests >= 0),
    PRIMARY KEY (tenant_id, cycle_start, day)             -- a cycle's days total its api_usage row
);

CREATE TABLE control.usage_warnings (                     -- LIM-01 (built in Slice 10, migration 0071)
    tenant_id       uuid NOT NULL REFERENCES control.tenants(id),
    metric          text NOT NULL,                        -- products, seats, storage, essential_sms_*
    cycle_start     timestamptz NOT NULL,
    warned_percent  integer NOT NULL DEFAULT 0,           -- the highest share sent this cycle
    updated_at      timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (tenant_id, metric, cycle_start)
);
-- Bandwidth and API requests keep their warned share beside their counts (media_bandwidth, api_usage), where it now
-- also reaches 100 and the stop past the grace (100 + usage_grace_percent).

```

**Built in Phase 3 Slice 6a (migration 0065, 2026-10-21):** tenant media (MED-01, MED-03, MED-04, STO-01), with these
decisions:
- **One `tenant.media` row per uploaded item, from the moment its upload link is given out.** It moves only forward
  -- `uploading`, `processing`, then `ready` or `failed` -- and what it is never changes once it ends (a trigger,
  `media_moves_forward`). A refused item keeps why, and stores and counts nothing.
- **One `tenant.media_objects` row per stored file**, with its exact size; a shop's storage use is their live sum
  (STO-01), compared with R2 every night (MED-04, below). Files are written only while the item is processing
  (`media_objects_while_processing`), and every key is under `tenants/<tenant_id>/`.
- **Public names carry the content's fingerprint** (MED-08): `tenants/<tenant>/<media id>/<hash>.webp` and
  `.thumb.webp` for an image, `<hash>.mp4` and `.poster.webp` for a video (Slice 6b). The uploaded original is not
  kept, except a video already small enough (STO-09), whose own streams are stored re-wrapped.
- **What is attached anywhere is a ready image of the shop's** -- a product's photo, a category's banner, a swatch, a
  size chart, the logo. One trigger function, `tenant.check_attached_image()`, checks each (`media_ready_image`).
- **Deleting an item removes it from everywhere at once**: product photos go (cascade), an image size chart goes
  (cascade), and the category banner, the swatch and the logo are cleared (`SET NULL` of that column only). Its
  files go in the deletion job.

```sql
CREATE TYPE tenant.media_kind        AS ENUM ('image', 'video');
CREATE TYPE tenant.media_status      AS ENUM ('uploading', 'processing', 'ready', 'failed');
CREATE TYPE tenant.media_purpose     AS ENUM ('product_image', 'product_video', 'category_image', 'swatch_image',
                                              'size_chart_image', 'shop_logo');
CREATE TYPE tenant.media_object_role AS ENUM ('main', 'thumbnail', 'poster');

CREATE TABLE tenant.media (                                -- MED-03, STO-01 (built in Slice 6a)
    id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id       uuid NOT NULL,
    kind            tenant.media_kind NOT NULL,
    status          tenant.media_status NOT NULL DEFAULT 'uploading',
    purpose         tenant.media_purpose NOT NULL,          -- what it was uploaded for; attachable anywhere once ready
    target_id       uuid,                                   -- the product, category or option it was uploaded for
    upload_key      text,                                   -- the temporary upload's key, until processed
    content_type    varchar(100) NOT NULL,                  -- what the browser said; the content is what counts
    declared_bytes  bigint NOT NULL CHECK (declared_bytes > 0),
    width           integer,
    height          integer,
    duration_ms     integer,                                -- videos (Slice 6b)
    hash            varchar(64),                            -- MED-08: in the public name
    failure         text,                                   -- not_supported | too_large | unreadable | not_uploaded | storage_full
    created_by      uuid,
    created_at      timestamptz NOT NULL DEFAULT now(),
    ready_at        timestamptz,
    UNIQUE (tenant_id, id),
    CHECK ((status = 'ready') = (ready_at IS NOT NULL AND hash IS NOT NULL))
);
CREATE INDEX ON tenant.media (tenant_id, created_at DESC, id DESC);
CREATE INDEX ON tenant.media (tenant_id, status);

CREATE TABLE tenant.media_objects (                        -- MED-01, MED-04, STO-01 (built in Slice 6a)
    id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id       uuid NOT NULL,
    media_id        uuid NOT NULL,
    role            tenant.media_object_role NOT NULL,
    key             text NOT NULL UNIQUE CHECK (key LIKE 'tenants/' || tenant_id::text || '/%'),
    bytes           bigint NOT NULL CHECK (bytes >= 0),
    content_type    varchar(100) NOT NULL,
    created_at      timestamptz NOT NULL DEFAULT now(),
    UNIQUE (tenant_id, media_id, role),
    FOREIGN KEY (tenant_id, media_id) REFERENCES tenant.media(tenant_id, id) ON DELETE CASCADE
);
-- The app may insert and delete these rows, never change one (a file's size is what it was stored at).

CREATE TABLE control.media_reconciliations (               -- MED-04 (built in Slice 6b, migration 0066)
    id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id        uuid NOT NULL REFERENCES control.tenants(id),
    recorded_bytes   bigint NOT NULL,                       -- what the shop's media_objects rows record
    stored_bytes     bigint NOT NULL,                       -- what R2 holds under its prefix, written over an hour ago
    missing_files    integer NOT NULL,                      -- recorded, not in R2: reported only
    stray_files      integer NOT NULL,                      -- in R2, recorded nowhere
    strays_deleted   integer NOT NULL,                      -- of those, over a day old: sent to the deletion job
    mismatch_percent numeric(9,3) NOT NULL,                 -- above 0.5 is an operator alert
    created_at       timestamptz NOT NULL DEFAULT now(),
    CHECK (strays_deleted BETWEEN 0 AND stray_files)
);
CREATE INDEX ON control.media_reconciliations (tenant_id, created_at DESC);

-- DAT-51, D9-16 (Phase 9 Slice 9.5, migration 0132): a wallet gateway sends no message of its own, so its answer to each
-- execute and query is kept as it came, before the caller acts on it. tenant_id null for Lytro's own account (session_id
-- is then the plan payment). Removed at [90] days, and a shop's with its payment methods.
CREATE TABLE control.gateway_answers (
    id                 uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id          uuid,
    method             text NOT NULL,
    action             text NOT NULL,                          -- execute | query
    session_id         uuid,                                   -- a shop's payment session, or Lytro's plan payment
    payment_id         varchar(100) NOT NULL,                  -- the gateway's own reference
    answer             text NOT NULL,                          -- as received
    received_at        timestamptz NOT NULL DEFAULT now(),
    transaction_status varchar(40)                             -- the answer's own word: 'Completed' or not
);
CREATE INDEX ON control.gateway_answers (received_at);
CREATE INDEX ON control.gateway_answers (session_id, received_at);
CREATE INDEX ON control.gateway_answers (tenant_id);

-- DAT-52, D9-16, OD-44 (Phase 9 Slice 9.5, migration 0132): the daily reconciliation at 06:00 Asia/Dhaka over yesterday --
-- each day run once, and each difference kept once per day, kind and subject, with the operator's word on it.
CREATE TABLE control.reconciliation_runs (
    day     date PRIMARY KEY,
    ran_at  timestamptz NOT NULL DEFAULT now(),
    found   integer NOT NULL DEFAULT 0,
    counts  jsonb NOT NULL DEFAULT '{}'                        -- differences found by kind
);
CREATE TABLE control.reconciliation_differences (
    id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    day         date NOT NULL,                                 -- the Asia/Dhaka day compared
    kind        text NOT NULL,                                 -- ReconciliationDifferenceKind
    subject     text NOT NULL,                                 -- the payment, message, order or shop it is about
    tenant_id   uuid,
    expected    numeric(14,2),                                 -- where an amount differs
    found       numeric(14,2),
    details     jsonb NOT NULL DEFAULT '{}',                   -- ids and counts only, never a secret
    state       text NOT NULL DEFAULT 'open',                  -- open | resolved
    note        text,                                          -- the operator's word, on resolving
    resolved_by uuid,
    resolved_at timestamptz,
    created_at  timestamptz NOT NULL DEFAULT now(),
    UNIQUE (day, kind, subject)                                -- a re-run adds nothing
);
CREATE INDEX ON control.reconciliation_differences (state, day);
-- One row per shop per night, only for a shop where the two differ. The same run deletes uploads started over a day
-- ago and never finished, and refuses items still processing an hour after they started (failure
-- `processing_failed`), telling the shop. Day 60 deletes a lapsed shop's rows with its media.
```

**Retired by D9-31 (2026-11-17):** nothing writes these tables any more; public media is served from Cloudflare's cache
and is not counted per shop. Since migration 0140 (the small fixes of 2026-11-17) neither the code nor the Drizzle schema
names them, with `control.media_usage_pull` and `control.tenants.auto_buy_bandwidth`; the release after drops them as
the contract of 0140.

**Built in Phase 3 Slice 7b (migration 0067, 2026-10-21):** media bandwidth (BND-01, BND-02, BND-05, BND-06, BND-08),
with these decisions:
- **The media Worker records; the server totals.** The Worker writes one Analytics Engine data point per response
  (Slice 7a); every minute the server reads the minutes not yet totalled, a minute after each ends, and adds them here.
  `control.media_usage_pull` is how far it has read, locked while a minute is added, so no minute is added twice.
- **One row per shop per billing cycle**, as `control.api_usage` is, with the highest warning sent; a new cycle (a new
  period, an upgrade) starts a new row at 0 (BND-06).
- **One row per Asia/Dhaka day of each cycle** for the dashboard's chart; a day belongs to its cycle, so a cycle that
  starts part-way through a day still has days that total exactly its row (BND-08).
- Who is blocked is not stored: it is worked out each minute from these rows, the shop's state and its limit, and
  written to the Worker's KV store (MED-10). Day 60 deletes a lapsed shop's rows with its media.

```sql
CREATE TABLE control.media_bandwidth (                     -- BND-01, BND-05, BND-06 (built in Slice 7b)
    tenant_id       uuid NOT NULL REFERENCES control.tenants(id),
    cycle_start     timestamptz NOT NULL,                  -- the billing cycle's start (UPG-10, PYG-19)
    bytes           bigint NOT NULL DEFAULT 0,             -- what the response bodies sent, ranges by their bytes
    requests        bigint NOT NULL DEFAULT 0,
    warned_percent  integer NOT NULL DEFAULT 0,            -- 0, 50, 80 or 95: the highest warning sent
    updated_at      timestamptz NOT NULL DEFAULT now(),
    -- BND-04, PLN-15 (migration 0076): what packs mean to this cycle, in bytes
    pack_used       bigint NOT NULL DEFAULT 0,             -- taken from the shop's packs: past its own limit and pack_free
    pack_free       bigint NOT NULL DEFAULT 0,             -- the grace used before a pack was bought, never taken from it
    auto_packs      integer NOT NULL DEFAULT 0,            -- packs auto-buy bought this cycle, at most [3]
    auto_buy_state  text CHECK (auto_buy_state IN ('requested', 'failed')),  -- null, asked for one, or the balance was short
    PRIMARY KEY (tenant_id, cycle_start),
    CHECK (bytes >= 0 AND requests >= 0)
);

CREATE TABLE control.media_bandwidth_daily (               -- BND-08 (built in Slice 7b)
    tenant_id       uuid NOT NULL REFERENCES control.tenants(id),
    cycle_start     timestamptz NOT NULL,
    day             date NOT NULL,                         -- the Asia/Dhaka calendar day
    bytes           bigint NOT NULL DEFAULT 0,
    requests        bigint NOT NULL DEFAULT 0,
    PRIMARY KEY (tenant_id, cycle_start, day),
    CHECK (bytes >= 0 AND requests >= 0)
);

CREATE TABLE control.media_usage_pull (                    -- BND-02 (built in Slice 7b)
    id              smallint PRIMARY KEY DEFAULT 1 CHECK (id = 1),
    pulled_until    timestamptz NOT NULL                   -- the Worker's usage is totalled up to here
);
-- One row, seeded when the migration runs, so usage is totalled from then on.

CREATE TABLE tenant.activity_log (
    id              bigserial PRIMARY KEY,
    tenant_id       uuid NOT NULL,
    actor_type      text NOT NULL,                      -- user | api_key | system | platform_support
    actor_id        uuid,
    action          text NOT NULL,
    target_type     text,
    target_id       uuid,
    result          text NOT NULL,
    summary         jsonb,
    created_at      timestamptz NOT NULL DEFAULT now()
);
-- AUD-01..08: insert-only at the role level; SCL-05 partitioning candidate.
```

Database roles: `app_write` (no RLS bypass, used for the write pool), `app_read` (SELECT-only, read-only transactions by default, used for the read pool — DAT-41/DAT-45). Both have the audit/ledger/activity tables as INSERT-only, no UPDATE/DELETE grant at all (DAT-10, BAL-02, AUD-03).

**Retention purge (AUD-06), decided 2026-10-07 (D24).** `tenant.activity_log`'s insert-only trigger rejects UPDATE and DELETE from every role unconditionally — the app never holds a credential that could remove a row, full stop. Deleting entries past a plan's retention therefore cannot run through the app at all. It runs as its own privileged pipeline step, `packages/db/src/purge-activity-log.ts` (`pnpm --filter @lytronix/db purge:activity-log`), using the same schema-owner connection as migrations, never the app's. Inside one transaction it disables the trigger, deletes the expired rows across every shop (joining each shop's plan for its `activity_retention_days`, 30 by default; for a deleted shop, LIF-19, every row except its billing and deletion events, which stay 24 months), and re-enables the trigger before committing — so a crash mid-run rolls back the disable too, and the guarantee holds for every connection except this one deliberate, auditable step. Run it on a schedule (cron, a systemd timer, or the ops platform's own scheduler), same category as a migration, never bundled into the server's own startup or request handling.

---

## 4. Plans depth: add-ons, pay-as-you-go, not-for-sale

```sql
-- D2-3 (added 2026-10-13): a frozen copy of the control.plans row, inserted immediately before
-- every update (PLN-02) -- not reconstructed from platform_audit_log's free-form summary field,
-- since the plan editor needs to actually render a past version, not just diff two JSON blobs.
CREATE TABLE control.plan_versions (
    id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    plan_id         uuid NOT NULL REFERENCES control.plans(id),
    version         integer NOT NULL,              -- the version number this snapshot WAS, before the edit
    name            text NOT NULL,
    description     text,
    rank            integer NOT NULL,
    for_sale        boolean NOT NULL,
    limits          jsonb NOT NULL,
    features        jsonb NOT NULL,
    recorded_at     timestamptz NOT NULL DEFAULT now(),
    UNIQUE (plan_id, version)
);

-- PLN-11: a per-tenant override of one limit key, with a required reason. Applied over the
-- tenant's plan_snapshot when the app reads a limit; removing the row restores the snapshot value.
CREATE TABLE control.plan_limit_overrides (
    id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id       uuid NOT NULL REFERENCES control.tenants(id),
    limit_key       text NOT NULL,                 -- a key from the plan's `limits` jsonb, e.g. 'free_essential_sms'
    value           jsonb NOT NULL,
    reason          text NOT NULL,
    set_by          uuid NOT NULL,                 -- operator account id
    set_at          timestamptz NOT NULL DEFAULT now(),
    UNIQUE (tenant_id, limit_key)
);

-- D2-1 (added 2026-10-13): a plan purchase, renewal, upgrade or balance top-up's confirmation
-- row. Deliberately control-schema, not the tenant-schema `tenant.payment_sessions`/`payments`
-- (section 3.4) -- those are Phase 5's *shopper* order-payment mechanism, built against
-- tenant.orders, which doesn't exist yet and can't be depended on by this phase. A plan payment
-- is the tenant itself paying the platform, conceptually closer to control.invoices than to a
-- shopper's checkout. Today's `verified`/`rejected` transition is an operator action (API-CONTRACT.md
-- §9's /operator/payment-queue) standing in for Phase 5's real hosted-page/gateway verification;
-- only the confirmation trigger changes once Phase 5 ships, not this table's shape.
CREATE TABLE control.plan_payments (
    id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id       uuid NOT NULL REFERENCES control.tenants(id),
    kind            text NOT NULL,                  -- purchase | renewal | upgrade | top_up | addon (PLN-14)
    plan_id         uuid REFERENCES control.plans(id),       -- null for a top_up or an add-on
    billing_term_id uuid REFERENCES control.billing_terms(id), -- null for a top_up
    amount          numeric(10,2) NOT NULL,         -- the amount due/quoted (BIL-09's 30-minute hold window)
    credit_amount   numeric(10,2) NOT NULL DEFAULT 0, -- UPG-03, for kind = 'upgrade'
    quoted_at       timestamptz NOT NULL DEFAULT now(),
    status          text NOT NULL DEFAULT 'pending', -- pending | needs_review | verified | rejected | expired | cancelled
    sender_number   text,
    transaction_id  text,
    verified_by     uuid,                           -- operator account id
    verified_at     timestamptz,                    -- when it was decided: approved, paid from the balance, or rejected
    submitted_at    timestamptz,                    -- BIL-19: when the shop submitted its transaction ID
    note            text,                           -- ADM-06, BIL-19: the operator's note on a rejection
    recorded_by_platform boolean NOT NULL DEFAULT false,  -- ADM-14: the operator's manual entry
    evidence_id     uuid REFERENCES control.payment_evidence(id),  -- D8-15: a seller's screenshot, if any
    cancel_reason   text,                           -- BIL-19, on a cancelled row: seller | replaced (a newer request of its kind)
    created_at      timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ON control.plan_payments (tenant_id, quoted_at); -- BIL-19: a shop's payments, newest first
-- BIL-07/PAY-16: the transaction_id uniqueness guarantee is platform-wide via
-- control.used_transaction_ids (section 2.4/3.4), the same registry tenant.payments shares,
-- so a plan payment and a shopper payment can never collide on the same transaction ID either.
-- BIL-07 (amended 2026-10-23): a rejected payment lets go of its transaction ID, so it may be submitted again; an
-- approval locks it for good in used_transaction_ids.
CREATE UNIQUE INDEX ON control.plan_payments (transaction_id) WHERE transaction_id IS NOT NULL AND status <> 'rejected';
-- UPG-08: one open upgrade per shop, held by the database however many requests arrive at once.
CREATE UNIQUE INDEX ON control.plan_payments (tenant_id)
    WHERE kind = 'upgrade' AND status IN ('pending', 'needs_review');

-- PLN-10/17/18: not-for-sale plans are ordinary rows in control.plans with for_sale = false,
-- filtered server-side in every tenant-facing query; this table just records why/how one was assigned.
CREATE TABLE control.plan_assignments (
    id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id       uuid NOT NULL REFERENCES control.tenants(id),
    plan_id         uuid NOT NULL REFERENCES control.plans(id),
    expiry          timestamptz,                  -- null = no expiry (PLN-18)
    reason          text NOT NULL,
    assigned_by     uuid NOT NULL,                -- operator account id
    assigned_at     timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE control.addons (                      -- PLN-13, migration 0073
    id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    key             text NOT NULL UNIQUE,           -- seeded: extra_products | extra_seat | extra_storage | brand_identity | bandwidth_pack (retired by 0137) | request_pack | address_reads_200 (0113)
    kind            text NOT NULL CHECK (kind IN ('limit', 'pack', 'feature', 'allowance')),  -- PLN-13, amended 2026-10-18; allowance: PLN-20
    limit_key       text,                           -- the plan limit a limit add-on or a pack raises (products, staff, storage_mb, ...); the service an allowance covers (address_reads, PLN-20); null for a feature
    unit_size       integer,                        -- how much one adds, in that limit's own unit, or an allowance's uses; null for a feature
    price           numeric(10,2) NOT NULL,         -- whole taka: a month of a limit, feature or allowance add-on, or one pack
    label_en        text NOT NULL,
    label_bn        text NOT NULL,
    retired_at      timestamptz,                    -- no longer for sale; what was bought runs to its end
    created_at      timestamptz NOT NULL DEFAULT now()
);
-- A feature add-on's key names the plan feature it switches on (brand_identity: BRN-05), so a plan may include it too.

CREATE TABLE control.addon_purchases (
    id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id       uuid NOT NULL REFERENCES control.tenants(id),
    addon_id        uuid NOT NULL REFERENCES control.addons(id),
    kind            text NOT NULL,                  -- copied from the catalogue when bought, with limit_key and
    limit_key       text,                           -- unit_size, so a later catalogue edit never changes what
    unit_size       integer,                        -- was bought (PLN-13); an allowance's is one unit's uses
                                                    -- for this purchase: the monthly uses for each month
                                                    -- paid for, prorated as its price (D7-64)
    quantity        integer NOT NULL DEFAULT 1 CHECK (quantity > 0),  -- up to [10] a purchase; a feature is one
    price           numeric(10,2) NOT NULL,         -- what it cost, prorated to the period's end (PLN-14)
    status          text NOT NULL DEFAULT 'pending'
                    CHECK (status IN ('pending', 'active', 'lapsed', 'cancelled')),  -- cancelled (0074): its payment never activated it
    paid_from       text NOT NULL CHECK (paid_from IN ('balance', 'wallet')),  -- PLN-14: the balance (BIL-08), or a wallet (BIL-02)
    plan_payment_id uuid REFERENCES control.plan_payments(id),  -- the payment it was bought by: its own (kind addon), or the
                                                     -- renewal or upgrade that carried it into a new period
    renews          boolean NOT NULL DEFAULT true,   -- PLN-14: renews with the plan unless switched off
    purchased_at    timestamptz NOT NULL DEFAULT now(),  -- when first bought; a renewal or extension keeps it, so oldest first holds
    starts_at       timestamptz,                     -- set when it takes effect; an upgrade's extension starts where the add-on it extends ends
    expires_at      timestamptz NOT NULL,           -- PLN-14: end of the plan period, or its own [30] days on pay-as-you-go
                                                     -- and no-expiry plans
    continues_id    uuid REFERENCES control.addon_purchases(id)  -- 0075: the add-on this row continues into a new period
                                                     -- (renewed, extended, or another 30 days); what tells renewed from ended
    -- uses_left integer (PLN-20): an allowance's uses left this period, added with the allowances
);
CREATE INDEX ON control.addon_purchases (tenant_id, status, expires_at);
CREATE INDEX ON control.addon_purchases (status, expires_at);   -- the lifecycle tick's scans across shops
CREATE INDEX ON control.addon_purchases (continues_id);
-- Limits are the plan snapshot + operator overrides (PLN-11) + active limit add-ons, in one function
-- (`shopLimitsOf`); an add-on counts only while active, from starts_at until expires_at, whatever any job has done --
-- and, when it ends with its shop's period, on while the shop is active or in grace (LIF-05). The lifecycle tick
-- renews an add-on with its own period from the balance, marks one that ended with nothing continuing it `lapsed`,
-- cancels the pending ones of expired or rejected quotes (a late-approved quote still activates them), and warns 7
-- and 1 days before an add-on ends that will not renew.
-- A renewal (PLN-14) or an upgrade (UPG-14) carries each add-on set to renew into the new period as a new row on its
-- own payment, so every row is one period of one add-on; paid from the balance, the payment is two ledger entries,
-- `plan_payment` and `addon`.
-- A pack is consumed rather than expiring (PLN-13): its row is active from its purchase with expires_at 9999-12-31,
-- and is bought from the balance at once, with no quote. What is left of a shop's packs for a metric is what it bought
-- less what every cycle took (pack_used on media_bandwidth and api_usage), so it carries over with no job to settle it.
-- A cycle's allowance is the shop's own limit, its pack_free and what is left; a pack bought past the allowance moves
-- the grace already used into pack_free. The tenant's auto-buy switches (PLN-15) are on the tenant; at the allowance
-- the counting pass sets auto_buy_state 'requested' and queues one pack for the pack_auto_buy job.
-- An allowance (PLN-20) is used before the balance: each fake-order check or order read takes one from
-- uses_left in the same transaction as the check or read; at 0, or after expires_at, it is charged from
-- the balance again. A renewal sets uses_left back to the full number.

-- DWN/UPG/LIF (downgrade, upgrade, lifecycle) need no new tables: they're operations that
-- read/write control.tenants.state, .plan_snapshot, .period_start/end and write a
-- control.platform_audit_log row (LIF-25, DWN-17). A scheduled downgrade is one extra row:
CREATE TABLE control.scheduled_plan_changes (
    id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id       uuid NOT NULL UNIQUE REFERENCES control.tenants(id), -- one pending change at a time (UPG-08 pattern)
    kind            text NOT NULL,                  -- downgrade | pay_as_you_go_switch (PYG-10)
    target_plan_id  uuid REFERENCES control.plans(id), -- null for pay_as_you_go_switch
    effective_at    timestamptz NOT NULL,
    created_at      timestamptz NOT NULL DEFAULT now()
);
```

**Pay-as-you-go (PYG):** no new tables. A pay-as-you-go tenant is `control.tenants` with `plan_id` set to the seeded, not-for-sale "Pay-as-you-go" plan, `state = 'pay_as_you_go'`, `period_end NULL` and `period_start` set to the moment it switched (the idle clock's start, PYG-21). Its order fee and product fee are ordinary `tenant.balance_ledger` rows (`type = 'order_fee' | 'product_fee'`), charged at the moment `tenant.orders.handled_at` is set (PYG-02) or at product creation (PYG-16) — the same ledger every other charge uses.

## 5. SMS, push and notifications

```sql
-- NTF-06, D7-38 (built in Phase 7 Slice 7.3, migration 0116): the addresses Lytro no longer emails, lowercased.
-- Resend's signed webhook says an email bounced for good or was marked as spam; the row goes when a code its owner
-- asked for reaches the address. The outbox sends a code to it still, and marks anything else `suppressed`.
CREATE TABLE control.mail_suppressions (
    email       text PRIMARY KEY,
    reason      text NOT NULL CHECK (reason IN ('bounced', 'complained')),
    detail      text,                              -- what Resend said, for support; never shown to the shop
    created_at  timestamptz NOT NULL DEFAULT now()
);
-- control.mail_outbox (0116) gains `provider_message_id`, the ID Resend gave an email it accepted, and the status
-- `suppressed`. Each email is sent with the key `lytro-mail-<id>`, so a retry is never a second email (D7-3).

-- NTF-01, NTF-03 (built in Phase 7 Slice 7.3, migration 0116): one row for each person a notice reached, its words in
-- both languages, so the bell shows each reader theirs and push uses the language they chose. Kept 30 days (D7-39,
-- the setting `notification_retention_days`), then the nightly clean-up deletes it. Goes with the person's row.
CREATE TABLE tenant.notifications (
    id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id   uuid NOT NULL,
    user_id     uuid NOT NULL,                     -- the person: tenant.users (the owner's row for the owner)
    kind        text NOT NULL,                     -- NotificationKind
    words       jsonb NOT NULL,                    -- {"bn": {"title", "body"}, "en": {"title", "body"}}
    link        text,                              -- a dashboard path within the shop, such as /orders/<id>
    image_url   text,                              -- SA-31 (Slice SA.1): the photo its push shows; null for none
    read_at     timestamptz,
    created_at  timestamptz NOT NULL DEFAULT now(),
    FOREIGN KEY (tenant_id, user_id) REFERENCES tenant.users(tenant_id, id) ON DELETE CASCADE
);
-- Indexed by (tenant_id, user_id, created_at), the unread by (tenant_id, user_id) WHERE read_at IS NULL, and
-- (tenant_id, created_at) for the clean-up.

-- NTF-04, D7-40: the kinds a person switched off, one row each; only kinds that may be switched off are kept.
CREATE TABLE tenant.notification_preferences (
    tenant_id   uuid NOT NULL,
    user_id     uuid NOT NULL,
    kind        text NOT NULL,
    created_at  timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (tenant_id, user_id, kind),
    FOREIGN KEY (tenant_id, user_id) REFERENCES tenant.users(tenant_id, id) ON DELETE CASCADE
);

-- NTF-02: each browser a person subscribed to push, on one of the push services only (fcm.googleapis.com, Mozilla's,
-- Apple's, Microsoft's). Deleted when its service says it is gone (404, 410) or after 10 failed pushes in a row.
CREATE TABLE tenant.push_subscriptions (
    id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id       uuid NOT NULL,
    user_id         uuid NOT NULL,
    endpoint        text NOT NULL,
    p256dh          text NOT NULL,                 -- the browser's public key, base64url
    auth            text NOT NULL,                 -- the browser's auth secret, base64url
    user_agent      text,
    failures        integer NOT NULL DEFAULT 0,
    last_pushed_at  timestamptz,
    created_at      timestamptz NOT NULL DEFAULT now(),
    UNIQUE (tenant_id, user_id, endpoint),
    FOREIGN KEY (tenant_id, user_id) REFERENCES tenant.users(tenant_id, id) ON DELETE CASCADE
);
-- All three: row-level security to the shop's own rows, as every tenant table.

-- SELLER-APP-PLAN SA-8 (Slice SA.1): the seller app's push token on each phone, which Firebase Cloud Messaging gave it.
-- Lytro's own row, not a shop's: the token rides on the session that signed the app in, so the phone hears every shop
-- that person belongs to (the owner's row for the shop's owner, the staff member's own account for theirs), each under
-- that shop's switches, and only while the session is live. Every way a session ends (sign-out, signed out everywhere,
-- a password change, a staff member removed) deletes its tokens; a revoked session is never pushed to meanwhile.
-- Sending the same token from another session moves it there. Deleted when Firebase says it is gone, or after 10
-- failed pushes in a row, as a browser is.
CREATE TABLE control.phone_push_tokens (
    id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    token           text NOT NULL UNIQUE,
    session_id      uuid NOT NULL REFERENCES control.sessions(id) ON DELETE CASCADE,
    platform        text NOT NULL DEFAULT 'android' CHECK (platform IN ('android')),
    app_version     text,                          -- as 1.2.3, when the app said
    failures        integer NOT NULL DEFAULT 0,
    last_pushed_at  timestamptz,
    created_at      timestamptz NOT NULL DEFAULT now()
);
-- Indexed by session_id.

-- SMS-02, SMS-10, SMS-13, SMS-16, SMS-19 (built in Phase 7 Slice 7.2): a row once the owner changes anything. Only
-- what the owner changed is kept: every other switch and template follows the platform's default (SMS-03), so "reset"
-- takes a template out. A per-shop sender ID (SMS-16) is not built: BulkSMSBD's account has one.
CREATE TABLE tenant.sms_settings (
    tenant_id       uuid PRIMARY KEY,
    events          jsonb NOT NULL DEFAULT '{}',    -- the switches changed: {"order_delivered": true, ...} (SMS-02)
    templates       jsonb NOT NULL DEFAULT '{}',    -- the templates edited: {"order_placed": "অর্ডার {order_number} ..."}
    sms_name        varchar(60),                    -- SMS-16: what every SMS starts with; null for the shop's name
    monthly_spend_cap numeric(10,2),                -- SMS-13: null for none
    updated_at      timestamptz NOT NULL DEFAULT now()
);
-- Row-level security to the shop's own row; the server reads, inserts and updates it.

-- SMS-07, SMS-17 (built in Phase 7 Slices 7.1 and 7.2): one row for each SMS a shop's use sent, failed to send or was
-- refused: its codes, and its order events with the order and the words sent (a code's words are never kept).
CREATE TABLE tenant.sms_log (
    id              bigserial PRIMARY KEY,
    tenant_id       uuid NOT NULL,
    kind            text NOT NULL,                  -- signin_code | staff_reset_code | shopper_code, or an SMS event (SMS-01)
    order_id        uuid,                           -- an SMS event's order; no foreign key, the log outlives it
    body            text,                           -- an SMS event's words
    to_phone        varchar(15) NOT NULL,
    units           integer NOT NULL CHECK (units > 0),          -- SMS-09: ceil(length / unit_size)
    cost            numeric(10,2) NOT NULL CHECK (cost >= 0),     -- what the balance paid; 0 within the allowance
    is_essential    boolean NOT NULL,
    status          text NOT NULL,                  -- sent | failed | blocked (D7-15: no delivery reports)
    blocked_reason  text,                           -- set exactly when blocked: insufficient_balance | balance_frozen | spend_cap
    provider_message_id text,
    created_at      timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ON tenant.sms_log (tenant_id, created_at);
CREATE INDEX ON tenant.sms_log (tenant_id, order_id);
-- Row-level security to the shop's own rows; the server inserts and reads, never changes a row.
-- SCL-05 partitioning candidate, same as order_status_history.

CREATE TABLE tenant.push_subscriptions (
    id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id       uuid NOT NULL,
    user_id         uuid NOT NULL,
    endpoint        text NOT NULL,
    keys            jsonb NOT NULL,                  -- Web Push p256dh/auth
    created_at      timestamptz NOT NULL DEFAULT now(),
    UNIQUE (user_id, endpoint)
);

CREATE TABLE tenant.notifications (
    id              bigserial PRIMARY KEY,
    tenant_id       uuid NOT NULL,
    user_id         uuid,                            -- null = visible to anyone with the matching permission
    type            text NOT NULL,                    -- new_order | payment_to_verify | low_balance | limit_warning | ...
    payload         jsonb NOT NULL DEFAULT '{}',
    read_at         timestamptz,
    created_at      timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ON tenant.notifications (tenant_id, user_id, read_at);
```

## 6. Chat and AI

```sql
CREATE TABLE tenant.chat_threads (
    id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id       uuid NOT NULL,
    shopper_id      uuid,                            -- nullable: anonymous visitor
    visitor_id      text,                             -- CHT-01: public-key + visitor id for anonymous chat
    channel         text NOT NULL DEFAULT 'web',       -- web | messenger
    status          text NOT NULL DEFAULT 'open',       -- open | needs_human | closed
    ai_paused_until timestamptz,                        -- AI-06: staff reply pauses AI for 30 min
    created_at      timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ON tenant.chat_threads (tenant_id, created_at DESC);

CREATE TABLE tenant.chat_messages (
    id              bigserial PRIMARY KEY,
    tenant_id       uuid NOT NULL,
    thread_id       uuid NOT NULL REFERENCES tenant.chat_threads(id),
    sender_type     text NOT NULL,                     -- shopper | staff | ai
    sender_id       uuid,
    body            varchar(2000),
    media_url       text,
    read_at         timestamptz,
    created_at      timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ON tenant.chat_messages (tenant_id, thread_id, created_at);
-- CHT-05: a scheduled job trims messages/media past the plan's retention, keeping each
-- thread's first message; no schema change needed for that, just a WHERE on created_at.

CREATE TABLE tenant.ai_settings (
    tenant_id       uuid PRIMARY KEY,
    enabled         boolean NOT NULL DEFAULT false,
    instructions    varchar(2000),
    shop_info       text,
    monthly_spend_cap numeric(10,2)
);
```

## 7. Fraud checking

```sql
-- FRD-01 to FRD-04, FRD-11 (migration 0115, Phase 7 Slice 7.5): one row per check of a phone, by staff or on a new
-- cash-on-delivery order. Figures only, no level (D7-48): Steadfast's percentages, the size of its record and merchants'
-- reports, and the shop's own counts; never Steadfast's raw answer. A Steadfast answer is reused for three days from when it
-- was given, and a check that reused one names it. RLS like every tenant table; the app may only read and insert.
CREATE TABLE tenant.fraud_checks (
    id                            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id                     uuid NOT NULL,
    phone                         varchar(11) NOT NULL CHECK (phone ~ '^01[3-9][0-9]{8}$'),  -- the local form
    trigger                       text NOT NULL CHECK (trigger IN ('staff', 'order')),
    order_id                      uuid REFERENCES tenant.orders(id) ON DELETE SET NULL,  -- FRD-05; null for staff's
    user_id                       uuid,                -- the staff member; null for the owner's session and an order's
    steadfast_state               text NOT NULL CHECK (steadfast_state IN ('answered', 'not_connected', 'failed')),
    steadfast_from                uuid,                -- FRD-04: the check whose answer this one reused
    steadfast_delivered_percent   smallint,            -- D7-52: whole percentages; null where it has no record
    steadfast_cancelled_percent   smallint,
    steadfast_returned_percent    smallint,
    steadfast_volume_band         varchar(20),         -- none | low | medium | ..., as Steadfast names it
    steadfast_volume_range        varchar(20),         -- the figure it gives with the band, as given
    steadfast_reports             integer,             -- merchants' fraud reports; set exactly when it answered
    steadfast_doubtful            boolean,
    steadfast_categories          jsonb,               -- string[]
    own_delivered                 integer NOT NULL,    -- D7-49: the shop's own finished orders with the phone
    own_returned                  integer NOT NULL,
    own_cancelled                 integer NOT NULL,    -- only for the customer's own reasons
    cost                          numeric(10,2) NOT NULL,  -- FRD-03, D7-7: at the fraud-check rate, zero at launch
    created_at                    timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ON tenant.fraud_checks (tenant_id, phone, created_at);
CREATE INDEX ON tenant.fraud_checks (order_id);

-- ORD-30 to ORD-34, PLN-20 (migration 0113, Phase 7 Slice 7.6): one row per charged read of a customer's delivery
-- details. A read that found nothing is free and leaves none. The pasted message is never kept (D7-18). An address-read
-- allowance's uses are its rows. RLS like every tenant table; the app may only read and insert.
CREATE TABLE tenant.order_extractions (
    id                bigserial PRIMARY KEY,
    tenant_id         uuid NOT NULL,
    user_id           uuid,                          -- the staff member; null for the owner's own session (AUD-02)
    input_chars       integer NOT NULL CHECK (input_chars BETWEEN 1 AND 4000),  -- ORD-33
    confidence        numeric(4,3) NOT NULL,
    paid_from         text NOT NULL,                 -- 'balance' | 'allowance'
    cost              numeric(10,2) NOT NULL CHECK (cost >= 0),  -- what the balance paid; 0 when an allowance did
    addon_purchase_id uuid REFERENCES control.addon_purchases(id),
    created_at        timestamptz NOT NULL DEFAULT now(),
    CHECK (paid_from IN ('balance', 'allowance') AND (paid_from = 'allowance') = (addon_purchase_id IS NOT NULL))
);
CREATE INDEX ON tenant.order_extractions (tenant_id, created_at);
CREATE INDEX ON tenant.order_extractions (addon_purchase_id);

-- FRD-05, D7-50 (migration 0115, Slice 7.5): a shop's automatic check, a row once the owner changes it. Without one,
-- every new cash-on-delivery delivery is checked, whatever its amount. FRD-10's sharing switch comes with the shared
-- counts in the next release (D7-8). The app may read, insert and update.
CREATE TABLE tenant.fraud_rules (
    tenant_id       uuid PRIMARY KEY,
    cod_orders      boolean NOT NULL,
    min_amount      numeric(12,2) CHECK (min_amount IS NULL OR min_amount >= 0),  -- null for every amount
    updated_at      timestamptz NOT NULL DEFAULT now()
);

-- Platform-wide, salted, never rotated (FRD-09). Confirmed 2026-10-02 to live in `control`
-- alongside every other platform-wide table; flagged for whenever cells (SCL-10) are adopted
-- (likely years out, measurement-triggered per OD-51, not a launch concern): this specific
-- table must remain one genuinely global table or service reachable by every cell, never
-- partitioned or replicated per-cell, since the shared fraud signal only works if every
-- cell can see every other cell's contributions. control.notices carries no such constraint.
CREATE TABLE control.fraud_hashes (
    phone_hash      text PRIMARY KEY,
    delivered_count integer NOT NULL DEFAULT 0,
    cancelled_count integer NOT NULL DEFAULT 0,
    returned_count  integer NOT NULL DEFAULT 0,
    contributing_tenants integer NOT NULL DEFAULT 0,    -- FRD-13: signal hidden below 5
    updated_at      timestamptz NOT NULL DEFAULT now()
);

-- FRD-05 (migration 0120): written when the order's check job ran, so the order's page says why as it was.
CREATE TABLE tenant.fraud_check_skips (
    tenant_id       uuid NOT NULL,
    order_id        uuid NOT NULL REFERENCES tenant.orders(id) ON DELETE CASCADE,
    reason          text NOT NULL,          -- rule_off | below_minimum | refused | minute_limit
    min_amount      numeric(12,2),          -- the rule's smallest amount then, for below_minimum
    message_key     text,                   -- a refusal's message key, worded when read
    created_at      timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (tenant_id, order_id)
);
-- Row-level security as on every tenant table.
```

## 8. SMS listener app

```sql
-- Built in Phase 5 Slice 5.4a (migration 0098): codes and phones live in control, as API keys do, because the app is
-- found by its code or token before its shop is known; every query names the shop. Purged daily (LSN-05): codes a day
-- after they are spent, voided or run out, phones 30 days after revocation; all of a shop's go at day 60 (LSN-23).
CREATE TABLE control.listener_pairing_codes (
    id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id       uuid NOT NULL REFERENCES control.tenants(id),
    code_hash       char(64) NOT NULL UNIQUE,            -- LSN-09: SHA-256 of the 8-letter code, never the code
    created_by      uuid,
    created_at      timestamptz NOT NULL DEFAULT now(),
    expires_at      timestamptz NOT NULL,                -- LSN-01: 10 minutes
    used_at         timestamptz,                         -- paired with
    voided_at       timestamptz,                         -- LSN-10: refused 10 times
    tries           integer NOT NULL DEFAULT 0
);
CREATE INDEX ON control.listener_pairing_codes (tenant_id, created_at);

CREATE TYPE control.listener_revoke_reason AS ENUM ('owner', 'operator', 'flags', 'installation_blocked');
CREATE TABLE control.listener_devices (
    id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id       uuid NOT NULL REFERENCES control.tenants(id),
    name            varchar(60) NOT NULL,
    model           varchar(100),
    app_version     varchar(20) NOT NULL,
    installation_id varchar(100) NOT NULL,               -- LSN-11: the token works from this installation only
    token_hash      char(64) NOT NULL UNIQUE,            -- LSN-11: SHA-256 of 32 random bytes, never the token
    paired_by       uuid,
    paired_at       timestamptz NOT NULL DEFAULT now(),
    last_seen_at    timestamptz,                         -- LSN-03: online within 30 minutes
    flags           integer NOT NULL DEFAULT 0,          -- LSN-12: calls from another installation; 3 revoke
    revoked_at      timestamptz,
    revoked_by      uuid,
    revoke_reason   control.listener_revoke_reason
);
CREATE INDEX ON control.listener_devices (tenant_id, paired_at);
CREATE INDEX ON control.listener_devices (installation_id);
CREATE INDEX ON control.listener_devices (revoked_at) WHERE revoked_at IS NOT NULL;

-- LSN-21: an installation Lytro blocked across the platform.
CREATE TABLE control.listener_blocked_installations (
    installation_id varchar(100) PRIMARY KEY,
    reason          text NOT NULL,
    blocked_by      uuid,
    blocked_at      timestamptz NOT NULL DEFAULT now()
);

-- Built in Slice 5.4b (receipts). One row holds a transaction ID for the shop; another phone's copy is a duplicate. The phone
-- may be purged before its messages (LSN-05), so no foreign key across schemas. RLS like every tenant table.
CREATE TABLE tenant.listener_messages (
    id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id       uuid NOT NULL,
    device_id       uuid NOT NULL,
    sender          varchar(30) NOT NULL,
    method          tenant.payment_method,
    transaction_id  varchar(20),
    amount          numeric(12,2),
    sender_number   varchar(11),
    raw_text        text,                                -- receipts only; redacted at 90 days (LSN-17)
    status          tenant.listener_message_status NOT NULL,   -- matched | unmatched | needs_review | duplicate | ignored
    ignored_reason  tenant.listener_ignored_reason,
    review_reason   tenant.payment_review_reason,
    session_id      uuid,
    payment_id      uuid,
    received_at     timestamptz NOT NULL,
    created_at      timestamptz NOT NULL DEFAULT now(),
    updated_at      timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX ON tenant.listener_messages (tenant_id, transaction_id)
    WHERE status IN ('matched', 'unmatched', 'needs_review');
CREATE UNIQUE INDEX ON tenant.listener_messages (tenant_id, device_id, transaction_id) WHERE status <> 'ignored';
CREATE INDEX ON tenant.listener_messages (tenant_id, device_id, received_at);
CREATE INDEX ON tenant.listener_messages (tenant_id, status, received_at);
CREATE INDEX ON tenant.listener_messages (tenant_id, session_id) WHERE session_id IS NOT NULL;
CREATE INDEX ON tenant.listener_messages (tenant_id, payment_id) WHERE payment_id IS NOT NULL;
CREATE INDEX ON tenant.listener_messages (tenant_id, received_at) WHERE raw_text IS NOT NULL;

-- VER-06 (amended 2026-11-02): the wording of what a wallet's sender sent that could not be read, naming no shop.
CREATE TABLE control.listener_unread_shapes (
    day         date NOT NULL,
    shape_hash  char(64) NOT NULL,
    shape       varchar(300) NOT NULL,
    count       integer NOT NULL DEFAULT 0,
    PRIMARY KEY (day, shape_hash)
);

-- PAY-21 (Slice 5.6): what Lytro's own phones forwarded -- sellers' money for plans, add-ons and top-ups. As
-- tenant.listener_messages, in control, with plan_payment_id in place of session_id and payment_id. Its phone's row in
-- control.listener_devices, and its code's in control.listener_pairing_codes, have no tenant_id. control.plan_payments gains
-- amount_sent, amount_arrived and review_reason.
CREATE TABLE control.lytro_listener_messages (
    id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    device_id       uuid NOT NULL,
    sender          varchar(30) NOT NULL,
    method          text,
    transaction_id  varchar(20),
    amount          numeric(12,2),
    sender_number   varchar(11),
    raw_text        text,                                -- receipts only; redacted at 90 days (LSN-17)
    status          text NOT NULL,                       -- matched | unmatched | needs_review | duplicate | ignored
    ignored_reason  text,
    review_reason   text,
    plan_payment_id uuid,
    received_at     timestamptz NOT NULL,
    created_at      timestamptz NOT NULL DEFAULT now(),
    updated_at      timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX ON control.lytro_listener_messages (transaction_id)
    WHERE status IN ('matched', 'unmatched', 'needs_review');
CREATE UNIQUE INDEX ON control.lytro_listener_messages (device_id, transaction_id) WHERE status <> 'ignored';
CREATE INDEX ON control.lytro_listener_messages (device_id, received_at);
CREATE INDEX ON control.lytro_listener_messages (status, received_at);
CREATE INDEX ON control.lytro_listener_messages (received_at) WHERE raw_text IS NOT NULL;

-- Slice 5.4b adds to control.listener_devices: test_mode_until, uploads_day, uploads_today, volume_flagged_at; and to
-- tenant.payment_sessions: review_reason, id_changes, staff_told_at, with an index on (tenant_id, transaction_id) and one on
-- (tenant_id, submitted_at) WHERE state = 'checking' AND staff_told_at IS NULL.

-- Slice 5.7 (migration 0101): how a shop takes a wallet's money (PAY-06); no row means its starting way. Row-level security as every tenant table.
CREATE TABLE tenant.payment_method_ways (
    tenant_id   uuid NOT NULL,
    method      tenant.payment_method NOT NULL,
    way         text NOT NULL CHECK (way IN ('automated', 'listener', 'manual')),
    PRIMARY KEY (tenant_id, method)
);

-- SEC-11: every outbound call made with a shop's stored credentials, without them; goes with the shop at day 60. The token calls
-- in the last hour, counted from here, keep bKash's limit of two across a restart.
CREATE TABLE tenant.gateway_credential_uses (
    id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id   uuid NOT NULL,
    method      text NOT NULL,
    action      text NOT NULL,                       -- token, create, execute, query
    account_id  uuid NOT NULL,
    session_id  uuid,                                -- null for a test of the connection
    succeeded   boolean NOT NULL,
    at          timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ON tenant.gateway_credential_uses (tenant_id, at);

-- Slice 5.7 adds to tenant.wallet_accounts: gateway_credentials (sealed, WAL-09), gateway_sandbox, automated, with a unique index on
-- (tenant_id, method) WHERE automated (WAL-10) and a check that an automated account holds credentials. To tenant.payment_sessions:
-- gateway_account_id (WAL-11), gateway_payment_id, gateway_url, gateway_result (VER-09), fee_held (WAL-21), test (VER-11), with an
-- index on (tenant_id, expires_at) for the checkouts to ask after, and one on (tenant_id) for what is held. To tenant.payments: test.
-- control.rates gains gateway_verification_pct, starting at 1.00 (RAT-15).
```

## 9. Tenant-configured outbound webhooks

```sql
CREATE TABLE tenant.webhook_endpoints (
    id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id       uuid NOT NULL,
    url             text NOT NULL,
    events          text[] NOT NULL,                     -- order.created, payment.verified, ...
    secret          text NOT NULL,
    consecutive_failures integer NOT NULL DEFAULT 0,
    disabled_at     timestamptz,
    created_at      timestamptz NOT NULL DEFAULT now()
);
CHECK (array_length((SELECT array_agg(id) FROM tenant.webhook_endpoints w2 WHERE w2.tenant_id = tenant.webhook_endpoints.tenant_id), 1) <= 5); -- API-12, enforced in application code in practice

CREATE TABLE tenant.webhook_deliveries (
    id              bigserial PRIMARY KEY,
    tenant_id       uuid NOT NULL,
    endpoint_id     uuid NOT NULL REFERENCES tenant.webhook_endpoints(id),
    event_type      text NOT NULL,
    payload         jsonb NOT NULL,
    attempt         integer NOT NULL DEFAULT 1,
    status_code     integer,
    response_snippet text,
    delivered_at    timestamptz
);
CREATE INDEX ON tenant.webhook_deliveries (tenant_id, endpoint_id, delivered_at DESC);
```

## 9a. What shops pay Lytro by (platform-wide, control schema)

`OPERATOR-CONSOLE-DESIGN.md` §10, `PAYMENT-PAGE-DESIGN.md` §8, ADM-10 (2026-11-09).

```sql
-- No row is the starting choice: on, by the way the method starts on.
CREATE TABLE control.platform_payment_methods (method text PRIMARY KEY, enabled boolean NOT NULL, way text NOT NULL, updated_at timestamptz NOT NULL DEFAULT now());
-- WAL-14's fields.
CREATE TABLE control.platform_bank_accounts (id uuid PRIMARY KEY, bank_name text NOT NULL, account_name text NOT NULL, account_number text NOT NULL, branch text, routing_number text, swift_code text, instructions text, enabled boolean NOT NULL DEFAULT true, display_order integer NOT NULL DEFAULT 0, created_at timestamptz NOT NULL DEFAULT now());
-- Sealed keys, never returned.
CREATE TABLE control.platform_gateway_accounts (method text PRIMARY KEY, number varchar(20) NOT NULL, credentials bytea NOT NULL, sandbox boolean NOT NULL, updated_at timestamptz NOT NULL DEFAULT now());
-- SEC-11, and bKash's two token calls an hour, which a restart must not forget.
CREATE TABLE control.platform_gateway_uses (id bigserial PRIMARY KEY, method text NOT NULL, action text NOT NULL, payment_id uuid, succeeded boolean NOT NULL, at timestamptz NOT NULL);
```

`control.plan_payments` gains `page_ref` (unique where set), `page_expires_at`, `page_from`, `pay_method`, `id_changes`, `gateway_payment_id`, `gateway_url`, `gateway_result` and `test`: paying on the page, and bKash's own checkout.

## 10. Notice board (platform-wide, control schema)

Built in Phase 7 Slice 7.4 (migration 0119, D7-53 to D7-59). The reads, acknowledgments and deliveries are each shop's own
(NTC-18) but sit in `control` beside the notices, since the operator counts and lists them across every shop (NTC-05,
NTC-09), as `control.api_keys` and `control.addon_purchases` are; every shop route names its shop and person.

```sql
CREATE TABLE control.notices (
    id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    -- NTC-01, D7-57: a title and a body in each language; at least one language whole.
    title_bn        varchar(120),
    title_en        varchar(120),
    body_bn         varchar(5000),                        -- D7-53's Markdown, kept as typed
    body_en         varchar(5000),
    category        text NOT NULL,                        -- rate_change | maintenance | new_feature | policy | security | general
    severity        text NOT NULL,                        -- info | important | urgent
    audience        jsonb NOT NULL,                       -- {"kind":"all"} | {"kind":"plans","planIds":[...]} | {"kind":"states","states":[...]} | {"kind":"tenant","tenantId":"..."}
    publish_at      timestamptz,                          -- null = a draft
    ends_at         timestamptz,
    pinned          boolean NOT NULL DEFAULT false,
    requires_ack    boolean NOT NULL DEFAULT false,       -- NTC-05
    window_starts_at timestamptz,                         -- NTC-14: a maintenance window, both or neither
    window_ends_at  timestamptz,
    rate_change_id  bigint REFERENCES control.rate_history(id),   -- NTC-13
    created_by      uuid NOT NULL,                        -- operator account id
    created_at      timestamptz NOT NULL DEFAULT now(),
    edited_at       timestamptz,                          -- NTC-08: an edit once it was live; the board says "updated"
    withdrawn_at    timestamptz,
    withdrawn_by    uuid,
    sent_at         timestamptz,                          -- NTC-06: every shop in its audience had been told
    CHECK (category IN (...)), CHECK (severity IN (...)), CHECK (audience->>'kind' IN (...)),
    CHECK ((title_bn IS NOT NULL AND body_bn IS NOT NULL) OR (title_en IS NOT NULL AND body_en IS NOT NULL)),
    CHECK (ends_at IS NULL OR publish_at IS NULL OR ends_at > publish_at),
    CHECK ((window_starts_at IS NULL) = (window_ends_at IS NULL) AND (window_ends_at IS NULL OR window_ends_at > window_starts_at))
);
CREATE INDEX ON control.notices (publish_at);
CREATE INDEX ON control.notices (publish_at) WHERE sent_at IS NULL AND withdrawn_at IS NULL;   -- the minute pass

-- NTC-08: each earlier version of a live notice, written by the edit that replaced it.
CREATE TABLE control.notice_versions (
    id              bigserial PRIMARY KEY,
    notice_id       uuid NOT NULL REFERENCES control.notices(id),
    snapshot        jsonb NOT NULL,
    edited_by       uuid NOT NULL,                        -- the operator whose edit replaced it
    created_at      timestamptz NOT NULL DEFAULT now()
);

-- NTC-03, NTC-04, NTC-09: what each person did with a notice: opened it, or closed its banner or prompt.
CREATE TABLE control.notice_reads (
    notice_id       uuid NOT NULL REFERENCES control.notices(id),
    tenant_id       uuid NOT NULL,
    user_id         uuid NOT NULL,
    read_at         timestamptz,
    dismissed_at    timestamptz,
    PRIMARY KEY (notice_id, tenant_id, user_id),
    FOREIGN KEY (tenant_id, user_id) REFERENCES tenant.users(tenant_id, id) ON DELETE CASCADE,
    CHECK (read_at IS NOT NULL OR dismissed_at IS NOT NULL)
);

-- NTC-05: one "I understand" per shop, by its owner.
CREATE TABLE control.notice_acknowledgments (
    notice_id       uuid NOT NULL REFERENCES control.notices(id),
    tenant_id       uuid NOT NULL REFERENCES control.tenants(id),
    user_id         uuid NOT NULL,
    acknowledged_at timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (notice_id, tenant_id)
);

-- NTC-06, NTC-09: each shop a notice was sent to, written with its bell rows, so a pass cut short carries on.
CREATE TABLE control.notice_deliveries (
    notice_id       uuid NOT NULL REFERENCES control.notices(id),
    tenant_id       uuid NOT NULL REFERENCES control.tenants(id),
    people          integer NOT NULL,                     -- how many people its bell row reached there
    emailed         boolean NOT NULL,
    delivered_at    timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (notice_id, tenant_id)
);
```

## 11. Operator console and support

```sql
CREATE TABLE control.operator_accounts (
    id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    email           text NOT NULL UNIQUE,
    password_hash   text NOT NULL,
    two_factor_secret text,                       -- set at enrollment; NULL until the QR/secret is issued
    two_factor_confirmed_at timestamptz,           -- ADM-01: NULL means enrollment incomplete and the
                                                    -- account cannot sign in past that step, mandatory,
                                                    -- not a togglable "enabled" flag
    created_at      timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE control.operator_backup_codes (        -- ADM-01, ADM-18
    id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    operator_id     uuid NOT NULL REFERENCES control.operator_accounts(id),
    code_hash       text NOT NULL,                  -- hashed, same discipline as password_hash
    used_at         timestamptz,                    -- NULL = still valid; set once on use, never reused
    created_at      timestamptz NOT NULL DEFAULT now()
);

-- Added 2026-10-09 (D30): mirrors control.sessions' shape, kept as its own table rather than reusing it —
-- sessions.subscriber_id is NOT NULL, tied to tenant sign-in, so an operator session can never share that
-- table (ADM-01's own "separate account space", applied to sessions too, not only accounts).
CREATE TABLE control.operator_sessions (
    id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    token_hash      text NOT NULL UNIQUE,            -- SHA-256 of the cookie value, never the value (SEC-07)
    csrf_hash       text NOT NULL,                   -- SHA-256 of the per-session CSRF token (SEC-14)
    operator_id     uuid NOT NULL REFERENCES control.operator_accounts(id),
    created_at      timestamptz NOT NULL DEFAULT now(),
    last_seen_at    timestamptz NOT NULL DEFAULT now(),
    expires_at      timestamptz NOT NULL,            -- D30: 12 hours, deliberately shorter than sessions' 7 days
    revoked_at      timestamptz,
    user_agent      text,
    ip              inet
);

-- ADM-09, D8-9, D8-40 to D8-46 (Phase 8 Slice 8.4, built in migration 0122): each tenant's day, recorded each night, so
-- reports read figures across tenants without crossing row-level security. One row a tenant a Dhaka day.
CREATE TABLE control.shop_days (
    tenant_id       uuid NOT NULL REFERENCES control.tenants(id) ON DELETE CASCADE,
    day             date NOT NULL,                  -- Asia/Dhaka
    state           text NOT NULL,                  -- where the tenant stood when recorded
    plan_id         uuid,
    storage_bytes   bigint NOT NULL DEFAULT 0,
    sms_units       integer NOT NULL DEFAULT 0,     -- the tenant's own SMS sent that day
    spend           jsonb NOT NULL DEFAULT '{}',    -- balance charges that day by ledger type, in taka
    given_back      numeric(12,2) NOT NULL DEFAULT 0,  -- reversals that day
    recorded_at     timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (tenant_id, day)
);
CREATE INDEX shop_days_day_idx ON control.shop_days (day);

-- MED-12, D8-57 to D8-63 (Phase 8 Slice 8.6, built in migration 0126): R2's own figures from Cloudflare's analytics, a
-- UTC day a bucket, every bucket on the account; a day read again replaces its rows. And the budget's alert, once a period.
CREATE TABLE control.media_cost_days (
    day             date NOT NULL,                  -- UTC, as Cloudflare's analytics count it
    bucket          text NOT NULL,                  -- empty for operations on the account (ListBuckets)
    class_a         bigint NOT NULL DEFAULT 0,      -- writes and lists, and any operation Cloudflare doesn't list
    class_b         bigint NOT NULL DEFAULT 0,      -- reads
    free_ops        bigint NOT NULL DEFAULT 0,      -- deletes
    peak_bytes      bigint NOT NULL DEFAULT 0,      -- the day's peak storage, objects and metadata
    objects         bigint NOT NULL DEFAULT 0,
    updated_at      timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (day, bucket)
);

CREATE TABLE control.media_cost_alerts (
    period_start    date PRIMARY KEY,               -- the billing period's first UTC day
    sent_to         text NOT NULL,                  -- the address setting then (D8-61)
    estimate        numeric(12,2) NOT NULL,         -- US dollars, when sent
    budget          numeric(12,2) NOT NULL,
    sent_at         timestamptz NOT NULL DEFAULT now()
);

-- WAL-18, D8-18, D8-65 to D8-67 (Phase 8 Slice 8.7, migration 0127): each payment method type ever retired, in the couriers'
-- states (control.courier_adapters); a type with no row is active. Held exclusively while removal checks, and read shared by
-- every switch-on, a shop's or Lytro's own. The types themselves stay in the code (PAYMENT_METHOD_TYPES). No RLS; never deleted.
CREATE TABLE control.payment_method_types (
    method          text PRIMARY KEY,                -- bkash, nagad, rocket, upay, bank
    state           text NOT NULL DEFAULT 'active',  -- active, retiring, removed
    retiring_since  timestamptz,
    removed_at      timestamptz,
    updated_at      timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE control.payment_evidence (                  -- ADM-14, ADM-17, D8-47: a payment screenshot's record
    id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id       uuid NOT NULL REFERENCES control.tenants(id),
    object_key      text NOT NULL UNIQUE,                   -- in the private bucket (MEDIA_EVIDENCE_BUCKET)
    content_type    text NOT NULL,
    bytes           integer NOT NULL,
    created_at      timestamptz NOT NULL DEFAULT now(),
    removed_at      timestamptz                             -- D8-47: when the file went, after two years
);

CREATE TABLE control.manual_payment_entries (             -- ADM-14/15: append-only (the app role has SELECT, INSERT)
    id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id       uuid NOT NULL REFERENCES control.tenants(id),
    plan_payment_id uuid NOT NULL REFERENCES control.plan_payments(id),
    kind            text NOT NULL,                          -- purchase | renewal | upgrade | top_up
    amount          numeric(10,2) NOT NULL,
    wallet_id       uuid REFERENCES control.platform_wallets(id),  -- this and the five below are null on a reversal
    bank_account_id uuid REFERENCES control.platform_bank_accounts(id),  -- D8-75 (0128): or one of Lytro's bank accounts
    transaction_id  text,                                   -- once only, held by plan_payments and used_transaction_ids; a bank's reference
    sender_number   text,                                   -- a number's sender; none for a bank account
    paid_at         timestamptz,
    evidence_id     uuid REFERENCES control.payment_evidence(id),
    evidence_line   text,                                   -- a screenshot, a statement line, or both
    reason          text NOT NULL,
    entered_by      uuid NOT NULL,
    before          jsonb,                                  -- D8-48: the shop's plan as it stood; null on a top-up
    after           jsonb,                                  -- D8-48: the plan and period the entry left it on
    reverses_entry_id uuid REFERENCES control.manual_payment_entries(id),  -- a reversal points at what it reverses
    created_at      timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX ON control.manual_payment_entries (reverses_entry_id) WHERE reverses_entry_id IS NOT NULL;

CREATE TABLE control.payment_report_queue (                -- ADM-06/ADM-17: "I have paid" claims + review queue
    id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id       uuid NOT NULL,
    kind            text NOT NULL,                           -- plan_payment | top_up | tenant_claim
    payload         jsonb NOT NULL,
    status          text NOT NULL DEFAULT 'pending',           -- pending | approved | rejected
    reviewed_by     uuid,
    reviewed_at     timestamptz
);

CREATE TABLE control.page_reports (                         -- TVR-02/ADM-12: "Report this page"
    id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id       uuid NOT NULL,
    session_id      uuid,
    reason          text,
    reporter_ip     inet,
    status          text NOT NULL DEFAULT 'open',              -- open | suspended | dismissed
    created_at      timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE control.support_tickets (
    id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id       uuid NOT NULL,
    subject         text NOT NULL,
    status          text NOT NULL DEFAULT 'open',
    context         jsonb,                                     -- plan, state, recent errors, attached automatically
    created_at      timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE control.support_ticket_messages (
    id              bigserial PRIMARY KEY,
    ticket_id       uuid NOT NULL REFERENCES control.support_tickets(id),
    sender_type     text NOT NULL,                             -- tenant | operator
    body            text NOT NULL,
    image_urls      text[],
    created_at      timestamptz NOT NULL DEFAULT now()
);
```

## 12. Observability (mostly external; the one table that matters here)

```sql
CREATE TABLE control.job_heartbeats (                        -- MON-04/OBS-02
    job_name        text PRIMARY KEY,
    last_run_at     timestamptz,
    last_status     text,
    server_id       text
);

-- API-27, D8-3, D8-21 to D8-23 (Phase 8 Slice 8.1, built in migration 0118): each server fault a shop's request
-- hit, for the operator's shop page (ADM-03). Server faults only, kept 7 days and cleared nightly. Never a
-- message, a body, a phone or a token: those stay in the server log under the same request ID.
CREATE TABLE control.request_errors (
    id              bigserial PRIMARY KEY,
    tenant_id       uuid NOT NULL REFERENCES control.tenants(id) ON DELETE CASCADE,
    request_id      varchar(9) NOT NULL
                    CHECK (request_id ~ '^[2-9A-HJKMNP-Z]{4}-[2-9A-HJKMNP-Z]{4}$'),  -- like K7MQ-4XR2
    method          varchar(10) NOT NULL,
    route           varchar(200),               -- the route's pattern; NULL before a route matched
    status          smallint NOT NULL CHECK (status IN (500, 503)),
    kind            varchar(120) NOT NULL,      -- the fault's class (with its SQLSTATE), or a 503's message key
    created_at      timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX request_errors_tenant_idx ON control.request_errors (tenant_id, created_at);
CREATE INDEX request_errors_created_idx ON control.request_errors (created_at);

-- ADM-03, D8-30 (Phase 8 Slice 8.2, migration 0121): Lytro's own SMS outbox records the shop a message is for -- shop
-- ready, a lifecycle notice, a shopper's code -- so the shop page can count the ones that failed for good. An owner's or
-- staff member's sign-in code names a person, not a shop, and stays NULL; the page finds those by its team's phones.
ALTER TABLE control.sms_outbox
    ADD COLUMN tenant_id uuid REFERENCES control.tenants(id) ON DELETE CASCADE;
CREATE INDEX sms_outbox_tenant_idx ON control.sms_outbox (tenant_id, created_at);

-- LIF-19, ADM-13, D8-39 (Phase 8 Slice 8.3): tenant.sms_log, sms_settings, fraud_checks, fraud_rules and order_extractions
-- go with the rest of a deleted shop's data. The app role gains DELETE on them, and tenant.guard_erasing_only(), a
-- BEFORE DELETE trigger on each, lets a row go only while the transaction names its shop in app.erasing_tenant and that
-- shop is archived or deleted, the stock ledger's rule since 0054.
```

Metrics, error tracking, log shipping and uptime checks (MON/OBS sections) are external services (Sentry, Grafana Cloud, UptimeRobot per OD-43), not schema — nothing else to design here.

## 13. What's still an application concern, not a schema one

- Cell-aware connection routing (SCL-07's column exists now; the routing logic that reads it is code).
- Rate-limit enforcement and the catalogue micro-cache (RED/CCH) — in-process/Redis, not tables.
- The job queue itself (SCL-08: one PostgreSQL-backed interface), **decided 2026-10-07 (D25): pg-boss**, not a hand-rolled `control.jobs` table. pg-boss manages its own schema and tables; this codebase reaches it only through its own queue interface (per SCL-08), never pg-boss's API directly from a caller, so the library stays swappable. Not spelled out further here since it doesn't affect any other table's design. Replaces the hand-rolled `SmsOutbox` table and `SmsWorker` (`packages/db`/`apps/server`, messaging; not otherwise documented in this file); email's outbox is built on the same library from the start. One table this codebase does own: `control.job_outbox`, the enqueue step's own atomicity boundary (a row commits in the same transaction as the business write that caused it; a relay hands it to pg-boss afterwards) — its columns, including the per-job `expire_in_seconds`/`retry_limit`/`retry_delay` a caller can set (D27), are an implementation detail of the queue interface, not a business table, so they stay undocumented here beyond this note.

## 14. Open questions — resolved 2026-10-02

1. **Weight precision**: confirmed — `numeric(10,3)` stays as is; its range comfortably covers anything heavier than small electronics with room to spare.
2. **Partitioning timing**: decided — `order_status_history`, `sms_log`, `activity_log`, `platform_audit_log` and `webhook_deliveries` stay plain tables at launch; partitioning is added when SCL's measurement-based triggers call for it (OD-51), not preemptively.
3. **`control.used_transaction_ids`**: adopted — see the table definition in section 2.4, and `DAT-09`/`DAT-15` for why it must outlive tenant deletion.
4. **`control.fraud_hashes` / `control.notices` placement**: confirmed — both stay in `control`; `fraud_hashes` is now flagged inline (section 7) to remain one genuinely global table whenever cells are eventually adopted.

## 15. Tenant identity verification (KYC, SRS 19.5)

Lives in `control` so it can be queried by subscriber and by operator, but it is tenant data for deletion purposes: the day-60 job (LIF-19, DAT-15) deletes every row where `tenant_id` matches, and deletes the R2 objects at `front_object_key` and `back_object_key`. The subscriber keeps no KYC record after deletion (KYC-10). Images are stored outside Postgres in a dedicated private R2 bucket, separate from tenant media (KYC-05). Only the object key is kept here. Serving is by signed URL to the owner and to operators with `kyc:review` (KYC-06), and is not metered (KYC-13): the bucket is not under any tenant prefix, so it is excluded from the per-object storage rows and reconciliation (MED-04) and from the tenant media Worker's bandwidth counts (BND-01).

```sql
CREATE TABLE control.identity_verifications (
    id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    subscriber_id       uuid NOT NULL REFERENCES control.subscribers(id),
    tenant_id           uuid NOT NULL REFERENCES control.tenants(id),
    status              text NOT NULL,              -- requested | submitted | pending_review | verified | rejected (KYC-08)
    trigger             text NOT NULL,              -- operator | handled_orders | balance_top_up (KYC-01)
    requested_by        uuid,                       -- operator account id; null when automatic
    requested_at        timestamptz NOT NULL DEFAULT now(),
    nid_number_enc      bytea,                      -- KYC-05: encrypted, key outside the database
    nid_number_last4    text,                       -- for masked display (KYC-09)
    dob_enc             bytea,                      -- KYC-05
    front_object_key    text,                       -- private R2 key, never a public URL
    back_object_key     text,
    photo_object_key    text,                       -- owner's face photo (KYC-03), same bucket and rules as the NID images
    consent_version     text NOT NULL,              -- KYC-03
    consent_at          timestamptz NOT NULL,
    reviewed_by         uuid,                       -- KYC-07
    reviewed_at         timestamptz,
    rejection_reason    text,
    submitted_at        timestamptz
);

-- one open request at a time per tenant (KYC-01); past attempts remain as history (KYC-08)
CREATE UNIQUE INDEX identity_verifications_one_open
    ON control.identity_verifications (tenant_id)
    WHERE status IN ('requested', 'submitted', 'pending_review');
```

**Notes**

- `control.subscribers` and `control.tenants` are the existing tables from section 2; the foreign keys assume those names.
- `nid_number_last4` exists so lists and the dashboard never need to decrypt (KYC-09).
- Reveals of the full number and image views write to `control.platform_audit_log`, not to this table (KYC-12). The audit log keeps that a reveal happened, never the values (KYC-11), so it survives deletion as DAT-15 requires.
- Deletion order: delete the R2 image objects first, then the row. If the row is deleted first and an object delete fails, the object is orphaned with no row left to find it. If the job stops after the objects are gone, a retry finds the objects already missing and simply removes the row. The job is idempotent and retries until both are gone.
- Upload path (KYC-15): the owner uploads each image to a temporary prefix in the KYC bucket through a signed URL. On a validated submission the object moves to its permanent key, which is what `front_object_key` and `back_object_key` record. Failed or abandoned temporary objects are deleted by a job after [24] hours.
- No backup of the KYC bucket (KYC-14). A lost or unreadable image is recovered by an operator requesting a re-upload, which starts a new submission row, so earlier submissions stay in history.

## Migration index (slices 5 to 7)

Migrations are named by number and purpose. Drizzle tracks what has run by content hash and timestamp, so a rename never changes what has been applied. Keep the number order.

| File | Slice | Purpose |
| --- | --- | --- |
| `0005_signin_foundation` | 5 | Renames the challenge purpose to kind; makes the session tenant nullable; adds must_set_password and the lockout columns |
| `0006_session_sign_in_method` | 5 | Records how each session was opened |
| `0007_sign_in_failures` | 5 | Adds the failed sign-in table for the sliding-window lock; drops the per-account lock columns |
| `0008_identity_kind_google` | 6 | Adds the google identity kind |
| `0009_challenge_destination` | 6 | Renames the challenge phone to destination |
| `0010_challenge_channel` | 6 | Adds the sms or email channel to challenges |
| `0011_staff_owner_email` | 6 | Owner staff row: phone becomes nullable; adds email, unique per shop |
| `0012_oauth_states` | 6 | Adds the Google and Facebook sign-in state table |
| `0013_oauth_state_attach` | 6 | Lets a state attach a provider to a signed-in account |
| `0014_starter_staff_seats` | 7 | Sets Starter's `staff` plan limit to 2, counting the owner (D21) |
| `0015_staff_subscriber_link` | 7 | Adds `tenant.users.subscriber_id`, unique platform-wide (STF-06, D22) |
| `0016_identity_pending_verification` | 7 | Makes `subscriber_identities.verified_at` optional, for a staff phone pending its first code sign-in |
| `0017_staff_must_set_password` | 7 | Adds `tenant.users.must_set_password`, forcing a change after an owner reset (STF-13) |

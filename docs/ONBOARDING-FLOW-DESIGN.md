# Tenant onboarding: flow and first-run dashboard design

> **Screens superseded 2026-10-20.** The flow, routing rules and decisions below still hold. The screens themselves are now drawn in `TENANT-DASHBOARD-DESIGN.md` §6 and `docs/brand/lytro-dashboard.html` (the one prototype for the whole journey); `lytro-onboarding.html` is kept for history.

Status: v1 design, 2026-10-18, written against `SRS-detailed.md` as of commit 3da3e56 (AUTH-28 amended with the terms line, chosen plan and staff page; AUTH-29, AUTH-30, AUTH-31 added; TEN-15 one shop per person; TEN-31 one dashboard address) and `DEPLOYMENT.md` as of the same commit (`/api` only on the two app hosts). A working prototype of every screen is `docs/brand/lytro-onboarding.html` (open in a browser; needs internet for Google Fonts). Brand rules are in `BRAND-IDENTITY.md`; the landing page is in `LANDING-PAGE-DESIGN.md`.

Scope: from the landing page to the first order being shipped. The full orders, products and settings screens are Phase 3 Slice 11 and Phase 4 work and are not designed here beyond their first-run states.

---

## 1. Where each step lives

| Host | Serves | Reaches the backend | Steps here |
| --- | --- | --- | --- |
| `lytro.app` | marketing site (`apps/website`) | server-side only, no `/api` on this host | claim box, pricing page's plan pick |
| `app.lytro.app` | the dashboard app (`apps/dashboard`), static, one SPA | same-origin `/api/v1/...` through Caddy, host-only session cookie (TEN-29) | sign-in, code, OAuth callback, create-shop, checkout, set-password, set-up, staff sign-in, shop picker, every dashboard at `/<shop slug>/...`, renewal and unavailable screens |
| `<slug>.lytro.app` | the shop's public pages (`apps/storefront`) | server-side; shopper browser code uses `api.lytro.app` with a public key | the storefront link the owner shares; never the dashboard |
| `pay.lytro.app` | hosted payment page (Phase 5) | | the checkout's manual payment step |
| `admin.lytro.app` | operator console (`apps/operator`) | | not part of onboarding |

The claim box posts to `app.lytro.app/sign-in?shop=<slug>`. A plan picked on the pricing page adds `&plan=<id>&term=<id>`. Both survive every identity path, Google and Facebook included (AUTH-28, AUTH-29). The site's "Log in" link opens the same page on the password form (`?mode=password`, decided 2026-10-30), because a code to an existing shop uses the shop's free SMS (AUTH-21); "Use a code instead" stays on it for a seller with no password.

---

## 2. The flow, step by step

```
lytro.app                     app.lytro.app                                              result
─────────                     ─────────────                                              ──────
claim box ──?shop=megh──►  1  /sign-in  phone | Google | Facebook          (AUTH-01, 12, 28, LEG-01 line, AUTH-31 link)
pricing pick ─&plan=&term=►    │
                               ├─ phone ──► 1b /verify-code  6 digits, 5 min, resend 60 s   (AUTH-05..07, 13, 14)
                               └─ Google/Facebook ──► provider ──► /auth/oauth/:p/callback  (AUTH-24)
                               │    └─ 1c /verify-phone  a phone and its code, no skip, Lytro pays   (AUTH-28 amended 2026-10-31, TVR-01)
                               │
                        server answers `next`:
                               ├─ create-shop ──► 2  /create-shop  name, link (live check), owner, address   (AUTH-10, 11, 28; TEN-26)
                               │                    ├─ refused: limit per identity or connection ──► plain message, keep text (AUTH-09, 30)
                               │                    └─ created ──► shop-ready SMS with the storefront URL (SMS-18, platform cost)
                               │                         ├─ plan was picked ──► 2b /checkout  plan+term, price, saving, no refund, pay or continue without paying (AUTH-29, BIL-01, 18)
                               │                         └─────────────────► 3  /set-password  optional, skip; Facebook-only accounts told their recovery path (AUTH-20, 27)
                               │                                               └──► 4  /set-up  shop type (PST-01) · home area (DLV-01), both skippable
                               │                                                     └──► /megh  dashboard home, trial started, checklist (AUTH-10, SUP-01, TRL-08)
                               ├─ dashboard ──► /megh (one shop) · /shops picker when the person belongs to several (TEN-31)
                               ├─ set-password (must) ──► /set-password, blocks everything else (AUTH-19)
                               ├─ renewal ──► /megh/renew  owner of a locked or archived shop (AUTH-22, LIF-11, 12)
                               ├─ create-shop after deletion ──► 2 again, new empty shop, old invoices and balance follow (LIF-21, AUTH-23)
                               └─ unavailable ──► /unavailable  suspended shop, support button, no reason (LIF-24)

staff ──► /staff-sign-in  phone + owner-set password ──► new password required ──► /megh   (AUTH-31, 19; STF-13)
```

### Step 1, identity (`/sign-in`)
- Phone field with a fixed +880 prefix; Continue with Google; Continue with Facebook. One door for new and returning people (AUTH-12).
- Under the buttons, in this order: the terms line ("By continuing you accept the Terms and the Privacy policy", both linked; the versions and time are recorded on the account, LEG-01); the staff link ("Staff? Sign in here", AUTH-31).
- If the visitor came from the claim box, a chip shows the claimed address ("Your link: megh.lytro.app"; nothing holds it until the shop is created, so the chip promises nothing, decided 2026-10-23); if from pricing, a second chip shows the plan and term. Both are display only here and carried to steps 2 and 2b.
- Signing in by code to an existing shop uses that shop's free SMS; the screen says so and offers password sign-in as the free alternative (AUTH-21). A new sign-up's code is platform cost and the line is not shown.

### Step 1b, code (`/verify-code`)
- Six boxes, auto-advance, backspace, paste of a full code; "valid for 5 minutes"; resend disabled for 60 seconds then at most 5 per hour (AUTH-05..07); wrong-code message with tries left and the 15-minute lock after five (AUTH-06, 14); "use a password instead" for accounts that have one.

### Step 1c, a phone for every owner (`/verify-phone`)
Added 2026-11-04 for Slice 5.8's part 1 (`TENANT-DASHBOARD-DESIGN.md` §7.35): someone verified by Google, Facebook or email gives a phone before Create shop, with no skip, so their shop can take payments (TVR-01). The code is Lytro's cost and the page says so. The phone joins the account as a further identity (AUTH-26). A number on another account is refused, offering another number or to sign in with that one. A claimed address and a picked plan are kept. A phone sign-up never sees this step.

### Step 2, create shop (`/create-shop`)
- Shop name (required, up to 60 characters, any script). Shop link pre-filled from the claimed address, else from the name, its Bangla written in English letters (`apps/dashboard/src/lib/bangla-latin.ts`; the owner, 2026-11-28: a Bangla name had left the link empty, and sellers typed an email or gave up), else empty for the owner to type (AUTH-11). The suffix shows `.lytro.app`, and under the field two previews: the customer address `<slug>.lytro.app` and the owner's dashboard address `app.lytro.app/<slug>` (TEN-31).
- Availability is checked live as the slug is typed, limited per IP (RTE-06): checking, available, taken with the next free suggestion offered as a one-tap chip (`megh-2`), reserved (`admin`, `lytro`, the dashboard host's top-level paths, TEN-26) with the same suggestion. The exact address is shown once more above the button, because it is set once and never changes (TEN-19).
- Owner name (required) and address (optional). No logo, contact details or anything else (TEN-30 stays in settings).
- Refusal (AUTH-30): when the per-identity or per-connection limit blocks a new shop, the step shows one plain message, "A shop was already opened from this account or internet connection recently", keeps everything typed, creates nothing and offers no other way to open a shop. Sign-in is never limited.
- Success creates the owner user, the trial tenant and the subdomain in one unit of work and sends the shop-ready SMS with the storefront URL (AUTH-10, SMS-18).

### Step 2b, checkout, only when a plan was picked (`/checkout`)
- The plan and term are pre-filled and changeable; price, effective monthly price and saving against the shortest term (TRM-12, BIL-01); the line that a started period is not refunded (BIL-18).
- Payment: the platform's payment page for bKash, Nagad or bank, or a wallet's own checkout; the new shop's balance is empty so it is not offered (BIL-02, 03).
- "Continue without paying" keeps the shop on its trial and steps 3 and 4 follow. A verified payment activates the plan with the trial's data kept (TRL-06, BIL-05); the owner is told in-app, by email where set, and by an SMS that is platform cost. A failed or expired payment changes nothing and the checkout stays reachable from the dashboard home (BIL-15).

### Step 3, password (`/set-password`)
- Optional, shown once; three live rules (8 to 20 characters, has a number, not the phone number); Skip for now; Save. Google- and Facebook-created accounts see the recovery note: a Facebook-only account with no email is told that Facebook sign-in is its only way back in (AUTH-27).
- The same screen, without Skip, is the must-set-password gate for staff first sign-in and password reset (AUTH-19).

### Step 4, set up your shop (`/set-up`)
- Two questions on one screen, each skippable and changeable later. What the shop mainly sells: the PST-01 list as chips (clothing, shoes and bags, cosmetics, electronics, mobiles and gadgets, grocery, food and bakery, books and stationery, pharmacy, home and décor, other). Where it delivers from: a city, a district or its own thanas, defaulting to Dhaka city; the two default zones preview as the owner picks ("Inside Dhaka city 70 TK · Outside Dhaka city 130 TK", DLV-01), so the shop sells with no further setup.
- Skipping keeps the default shop type and Dhaka city.

### Landing in the dashboard (`/<slug>`)
- The trial starts at create-shop, not at sign-up. The home screen shows the trial countdown and what happens at day 30 (pay-as-you-go, nothing lost, TRL-07, TRL-08), the setup checklist, and the empty states below.

---

## 3. The first-run dashboard

### Shell (every screen under `/<slug>`)
- Header: the shop's monogram (first letter on a neutral tile) or uploaded logo, the shop name, the language toggle (per device, I18N-02), the notification bell. The browser tab reads "<shop name> · Lytro" (TEN-16).
- Navigation: a sidebar from 900 px, bottom tabs on phones: Orders, Products, Customers, Balance, More (settings, staff, notices, activity, usage). The notice badge sits on More.
- A persistent "Powered by Lytro" mark in the sidebar foot and in the More sheet (TEN-18). Nothing anywhere offers "create another shop" (TEN-15).
- The address bar reads `app.lytro.app/<slug>`; a PWA install from here scopes to `/<slug>/` with the shop's own name and icon (TEN-17).

### Home, day one
1. **Trial banner**: "30 days left in your trial. At day 30 you continue on pay-as-you-go, nothing is lost." with "See plans". A shop that paid at checkout and is awaiting confirmation shows "Starter · payment being checked" instead; a confirmed plan shows the plan and renewal date.
2. **Setup checklist** (SUP-01), two groups, each item detected automatically, a progress bar, each item a link:
   - Get your shop ready: shop created (done); delivery charges (done, showing the two values from the home area); add the first product; upload your logo; add a wallet number for payments; share the shop link (done once a shop or product link is copied or shared).
   - Later, when you need them: connect a courier; choose SMS events; pair a listener phone; create an API key.
   - The checklist folds away once the first group is complete and reopens from settings. Help text per item is operator-editable (SUP-02).
3. **Shop link card**: `<slug>.lytro.app` with Copy, Share on Facebook, Share on WhatsApp (ticks the checklist item).
4. **Today**: orders, sales and to-confirm figures, all zero, with the empty state "Your first order will appear here" and two actions: share the link, or enter an order by hand (ORD-01).
5. **Notices**: an urgent notice shows as a banner above everything until dismissed; an important one prompts once at sign-in (NTC-04).

### Empty states and guided screens
- **Products, empty**: "No products yet" with "Add your first product". The form follows the shop type: for mobiles and gadgets, name, price, photo and stock up front, the "Track each unit's IMEI or serial" switch and "Condition" visible, everything else under "More settings" (PST-05); for clothing, the size chart is up front instead. Saving a product makes its landing page live at once and shows the product link with Copy, Facebook and WhatsApp (LND-01, LND-06).
- **Payments, no wallet**: "Customers cannot pay online until you add a number" with the add-wallet form: provider (bKash, Nagad, Rocket, bank), number, account name, type (personal, agent, merchant), note. Nothing activates by itself; the owner activates one account per provider (WAL-01..04). Only a verified phone enables the payment page (TVR-01).
- **Listener, not paired**: why it exists in one line, "Pair a phone" producing a single-use code valid 10 minutes with a QR, the device list with name, last seen, uploads today, revoke (LSN-01, 02, 20). The trial allows one device (LSN-08).
- **Couriers, none connected**: Steadfast and Pathao cards with the credential fields each needs, a test call before saving, and "default courier" after the first connection (CRR-01, 02, 05). Entering a tracking link by hand is always possible without a courier (CRR-16).
- **Customers, empty**: appears after the first order; the empty state says so and links to the shop link card.
- **Balance, 0**: top up is available on the trial for SMS, order extraction and payment verification fees (TRL-04, BAL-06); the current-rates link (RAT-06).

### Shop picker (`/shops`)
Shown only to a person who belongs to more than one shop, for example a staff member who also owns a shop (TEN-31). A list of shops with role and address; tapping opens `app.lytro.app/<slug>`. An owner never sees a "new shop" button here (TEN-15).

### Lifecycle exits
- **Locked or archived, owner** (`/<slug>/renew`): the renewal screen with the plan picker, pay-as-you-go as the no-payment choice (LIF-15), export, and the deletion date for an archived shop (LIF-18). Staff are refused with `tenant_offline`.
- **Suspended** (`/unavailable`): "Your shop is not available right now. Contact support for help." with a support button and no reason; the owner can still see the balance and top up (LIF-24).
- **Deleted**: sign-in lands on create-shop for a new, empty shop; the old invoices and the remaining balance follow it (LIF-21, AUTH-23).

### After the first order
Home switches to a working state: the three figures, the order list preview with the Confirm and Book courier actions, the fake-order chip where a number has history, and the checklist folded to one line with its remaining "later" items. The first shopper-placed order also arrives as a push and in-app notification (ORD-20).

---

## 4. Copy rules on these screens
Bangla first, English by toggle (I18N-01); the dashboard's existing vernacular (`apps/dashboard/src/i18n/locales/bn.json`: লিট্রোতে স্বাগতম, এগিয়ে যান, ভেরিফাই করুন, স্টাফ? এখানে লগইন করুন); one sentence per message; never blame the seller; the AUTH-30 refusal, the AUTH-27 recovery note and the AUTH-21 free-SMS line are the three places where a second sentence explains what to do.

---

## 4a. Responsive rules

Every screen is written phone-first: the base styles target a 360 px viewport, and two breakpoints add layout rather than take it away. At 640 px forms gain a second column and action rows sit side by side; at 900 px the dashboard gains its sidebar and loses the bottom tabs, and the flow map spreads into three lanes. Rules that hold at every width: tap targets at least 44 px; body text never under 16 px; buttons wrap long Bangla labels instead of overflowing; URLs and order lines break anywhere rather than widen the page; nothing has a fixed width wider than the screen; the page never scrolls sideways. The prototype was checked at 360, 640 and 900 px.

---

## 5. Mapping onto `apps/dashboard`

Built 2026-10-19 as a fresh Vite + React app (the old `apps/admin`, which also carried the operator console, was removed; `apps/operator` is still to be built, D3-12). Every screen lives under `src/views/`, one folder each; routes under `src/routes/` are thin; the API layer is `src/api/` (TanStack Query hooks over one `ApiClient`); copy is `src/i18n/locales/{bn,en}.json`.

| Screen | Route | Built as | Notes |
| --- | --- | --- | --- |
| Sign-in | `/sign-in` | `views/sign-in` | `?shop=`, `?planId=`, `?termId=` captured once into `session/sign-up-intent.ts` and kept through every identity path; terms line; staff link; held-address and picked-plan chips; the AUTH-21 free-SMS line under the code form. |
| Code | `/verify-code` | `views/verify-code` | Six boxes (`components/ui/otp-input.tsx`), five-minute validity, resend after the server's window, the server's own wrong-code message, "use a password instead". |
| OAuth return | `/auth/oauth/:provider/callback` | `views/oauth-callback` | Routes on `next` like sign-in; the AUTH-27 `facebook-only` note is kept for the password step. |
| Create shop | `/create-shop` | `views/create-shop`, `lib/slug.ts` | Link pre-filled from the claimed address or the name's Latin letters; the server's live verdict as the owner pauses (`GET /shops/address-check`, Slice 11.1a), with its next free one as a chip, and again at submit; both addresses previewed; the AUTH-30 refusal keeps everything typed. |
| Checkout | `/checkout` | `views/checkout` (+ `plan-picker.tsx`, `payment-form.tsx`), `lib/pricing-table.ts` | `billing/quote` on every choice, `billing/purchase` with a wallet transaction (the Phase 2 stand-in for the hosted page), the no-refund line, "continue without paying". Opens only when a plan was picked. |
| Set password | `/set-password` | `views/set-password` | Optional with Skip, or required (`?required=true`) after a reset; live rules; the Facebook-only recovery note. |
| Set up | `/set-up` | `views/set-up` | PST-01 chips (`GET /presets`) and the DLV-01 home-area chips with a search (`GET /locations`) and the two-zone preview. Save sends `PUT /business-type` and `PUT /delivery-zones/home-area`, only what differs from the shop's start (KNOWN-GAPS §91). |
| Shop landing | `/shops` | `views/shops` | Reads /me and opens the person's shop, or create-shop without one. The multi-shop picker waits for a memberships field on /me. |
| Dashboard home | `/$shop/` | `views/home` | TENANT-DASHBOARD-DESIGN §7.1 from `GET /home` (Slice 11.4b): the queue, Right now's tiles, the server-ticked set-up checklist (open on day one, folded once its first group is done) and the shop link card, whose Copy, Facebook and WhatsApp record the link as shared. The trial banner is the shell's. |
| Shell | `/$shop` layout | `components/layout/shop-shell.tsx` | The one session guard; slug checked against /me with the same not-found for a stranger's shop; sidebar from 1024 px, five bottom tabs below; lifecycle banner; locked, archived, suspended and `tenant_offline` exits. |
| Sections | `/$shop/orders`, `products`, `customers` | `views/sections/section-empty.tsx` | Honest first-run states until each Phase 3 module ships. |
| More | `/$shop/more` | `views/more` | Plans, invoices, staff, roles, activity, shop settings, account (each shown only with its permission), support, language, sign out, Powered by Lytro. No "create another shop" (TEN-15). |
| Plans and billing | `/$shop/plan`, `/$shop/invoices` | `views/plan`, `views/invoices` | TRL-08's plan page and the lifecycle renewal screen: purchase, renew, upgrade (quote then pay from balance or a wallet), downgrade preview and scheduling, cancel and undo, auto-renew, pay-as-you-go, closing a pay-as-you-go shop; invoices with the plan snapshot. |
| Balance | `/$shop/balance` | `views/balance` | Balance and frozen state, top-up (quote then wallet), the free-SMS allowance, current rates, the statement with filters and CSV export. |
| Team | `/$shop/team`, `/$shop/team/roles`, `/$shop/activity` | `views/team`, `views/team/roles.tsx`, `views/activity` | Staff accounts against the seat limit, roles over the Phase 2 permission list, the activity log with its filters. |
| Settings and account | `/$shop/settings`, `/$shop/account` | `views/settings`, `views/account` | TEN-30 contact details and the per-kg delivery charge; AUTH-26 sign-in methods (add a phone or email by code, attach Google or Facebook, remove). |
| Staff sign-in | `/staff-sign-in`, `/staff-set-password` | `views/staff-sign-in`, `views/staff-set-password` | On the app host; the must-set-password gate. |
| Forgot password | `/forgot-password`, `/forgot-password/verify` | `views/forgot-password` | Opens a must-set-password session. |
| Unavailable | `/unavailable` | `views/unavailable` | LIF-24 wording with the support button; the balance carve-out links to the balance section. |

## 6. Open items
- The hosted payment page in the checkout is Phase 5; until then the checkout's wallet step is the Phase 2 operator-confirmed stand-in (AUTH-29 partial).
- Google and Facebook buttons must follow each provider's sign-in branding rules in the build.
- The home-area picker's city and district list comes from CUS-08; the prototype shows a short sample.
- The checklist's "choose SMS events" and "create an API key" items depend on Phase 3 Slice 8 and the SMS module; they appear when those ship (SUP-01 partial).

## 7. Onboarding ease (sketch 2026-11-30)

The owner, after a week in which sellers set up on day one and never came back (one real order in seven days): make the
first minutes easier, show the seller a real-looking shop at once, and push the app so orders reach them. Sketches:
`docs/brand/lytro-dashboard.html` group "Onboarding ease (sketch 2026-11-30)" (`oe-*`);
`docs/brand/lytro-storefront-builder.html` editor buttons (`#oe-clothing`, `#oe-cosmetics` for the sample preview;
`#oe-pp`, `#oe-pp-in`, `#oe-pp-l` for the product page as built); `docs/brand/lytro-storefront.html`
group "Onboarding ease" (`oe-checkout`, `oe-search`); `docs/brand/lytro-operator.html` group "Onboarding ease"
(`oe-shop-contact`). Sample photos: `docs/brand/sample-photos/onboarding-samples/` (borrowed from bonikai.shop, the
owner's call; `SOURCES.md` names each photo's page so any can be swapped). Revised the same day after the owner's review
of the first 18 screens (sign-in approved as drawn).

### 7.1 The flow

1. **Sign-in, code** (`oe-signin`). The note "পুরনো শপে কোড দিয়ে লগইন করলে শপের ফ্রি SMS থেকে একটা খরচ হয়…" goes.
   The charge itself stays (the owner: "keep charging, hide the note").
2. **Create shop** (`oe-create`): **শপের নাম and আপনার নাম, as built; the link field goes.** Under the shop's name a
   quiet line shows the link the name makes ("আপনার শপের লিংক হবে megh-fashion.lytro.app"), live as they type.
3. **Password** (`oe-password`): optional, a full-width **পরে করব** under Save.
4. **Shop type** (`ob-setup`, unchanged): optional as now.
5. **First landing: the product form** (`oe-first`), not Home. At its top, the link card: the shop's link in bold,
   **কপি** and **শপটা দেখুন**, and **right after শপটা দেখুন, inside the card, the install row**.
6. **The product form is today's**, with two changes: the stock count moves into **আরও সেটিংস** (`oe-more`; empty, the
   product sells without a count), and the **অর্ডার পেলে বানাই** switch leaves the form.
7. **After the first product is saved** (`oe-saved`): the saved sheet carries the install push first ("অর্ডার এলে সাথে
   সাথে জানতে অ্যাপ ইনস্টল করুন"), then today's share links.
8. **Home** (`oe-home`): the link card (with the install row right after শপটা দেখুন), the card **আপনার শপ আপনার মতো
   সাজান** (logo, Facebook page link, ডিজাইন বদলান, শপটা দেখুন), the samples card, then today's set-up checklist.
9. **শপটা দেখুন** opens the shop itself with **স্যাম্পল প্রোডাক্ট for the shop's type** (`#oe-clothing`,
   `#oe-cosmetics`), seen only by the seller; **স্যাম্পল প্রোডাক্ট সরান** (`oe-samples-remove`) takes them away.
10. **The shop's order form** (`#oe-pp`, `#oe-pp-in`, `#oe-pp-l`, `oe-checkout`): one **ডেলিভারি ঠিকানা** box and
    **ডেলিভারি কোথায়** (inside or outside, outside by default); the total follows the choice. The search box says
    **প্রোডাক্ট খুঁজুন** (`oe-search`).

### 7.2 Every case, and the reading

**Sign-in and the code charge**
- The note goes wherever it shows today (the code sign-in screen). The charge rules do not change: a code sign-in to an
  existing shop uses one of the shop's free SMS, then ৳0.55; a sign-up code costs the shop nothing, as today.
- More sellers will now sign in by code (the password can wait), so more of them meet the charge without being told.
  The owner's choice; noted so the support answers know it.

**Create shop**
- **Two fields as built: শপের নাম, then আপনার নাম** (owner, 2026-11-30: kept). The link field goes; the link is made from
  the shop's name by #458's rule (English letters as typed, Bangla written in English letters, a word list for shop
  words). The preview line under the shop's name updates as they type.
- **The name gives no usable link** (only symbols, or one or two letters): the server makes `shop-` and four digits, or
  adds `-shop` to a short one. The line shows that link.
- **The link is taken**, also between the preview and the tap: the server takes the next free one (`megh-fashion-2`)
  and says nothing; the seller sees the final link on the next screen. No error stops them.
- **Reserved words** (admin, api, …): treated as taken.
- A returning owner (a deleted shop's balance carried over) and a refused sign-up (AUTH-30) keep today's notices.
- The link still cannot be changed after the shop is made (changing it is a separate, open item).

**Password**
- **পরে করব** goes on to the shop type. Nothing nags later beyond today's Settings entry; signing in is by code until
  a password is set.
- An account opened with Facebook only (no phone) keeps today's warning ("শুধু Facebook দিয়ে খোলা…"); পরে করব still
  works for it.

**Shop type**
- Optional as now. Skipped, the shop is "other": the Bold theme (`startingTheme(null)`) and the mixed sample set.

**First landing and the link card**
- The seller lands on `/<slug>/products/new` (quick add), with today's first-landing banner replaced by the link card.
  Home is one tap away on the tab bar.
- The link card: the full address in bold (wraps on a narrow phone, never cut), **কপি** (toast "কপি হয়েছে"),
  **শপটা দেখুন** (opens the shop in a new tab, see Samples), then the install row inside the card.
- The same card heads Home and replaces Home's old "আপনার শপের লিংক" card (no second link card).

**Installing the app: three pushes**
- The install row inside the link card, right after শপটা দেখুন, on the first landing and on Home (owner,
  2026-11-30), and once in the sheet after the first product is saved. The row picks its words as today: one tap in
  Chrome; "Chrome-এ খুলুন" inside Facebook's browser; Share → Add to Home Screen on an iPhone; hidden when the app is
  already installed (standalone).
- Closing a row hides the rows as today (one closed state). **The after-first-product push shows once even if a row
  was closed**: that is the moment the reason (orders) makes sense.

**Stock in আরও সেটিংস, and অর্ডার পেলে বানাই**
- The card loses the stock box; আরও সেটিংস' own স্টক group starts with **কত পিস আছে (ঐচ্ছিক)**, then today's
  কীসে গোনেন and কম স্টকে জানান. The collapsed summary starts "স্টক, …".
- **Empty = no count**: the product never shows out of stock, never goes "short", never sorts last for stock, and gets
  no low-stock warning. A number starts the count from that number; clearing it stops the count.
- **Designs and sizes**: the split by design or design × size lives in the same group; all empty = no count.
- **Products made before this keep their counts** (nothing is migrated to "no count").
- **অর্ডার পেলে বানাই leaves the product form, add and edit** (owner, 2026-11-30): **the UI only**. The data and its
  behaviour stay, and products that already have it keep it; the form just no longer shows the switch (empty stock
  says the same thing for new products).
- PAYG's new-product fee and every other control are unchanged.

**স্যাম্পল প্রোডাক্ট (seller-only preview)**
- **A set per shop type**: clothing, shoes and bags, cosmetics, electronics, mobiles and gadgets, grocery, food and
  bakery, books and stationery, pharmacy, home and décor; a skipped type or "other" gets a mixed set. Each set shows in
  the theme that type starts on (`STARTING_THEME`): clothing in Studio, cosmetics in Soft, and so on.
- **How they exist** (owner, 2026-11-30: agreed): the samples are **not rows in the shop**. They are one platform
  catalogue per type, drawn into the shop's preview while the shop has not removed them. So they are never in the
  product list, the plan's product limit, the Facebook catalogue feed, Google, the sitemap, Pixel events, reports or
  media usage, and nothing has to be copied or cleaned.
- **Who sees them**: only the seller, through শপটা দেখুন (a signed preview link from the dashboard that marks that browser
  as the shop's preview for a day). A shopper, a search engine and the page cache see the public shop: the empty
  "শিগগিরই আবার আসুন" until a real product exists, then only real products. Preview requests bypass the page cache and
  Cloudflare's cache (a cookie rule like the shopper cookie's).
- **No tag and no banner** in the preview: it looks like the real shop. The dashboard says once, in the samples card,
  that they are samples and only the seller sees them.
- **Changing the shop type** while the samples are there swaps the preview to the new type's set (and theme only if the
  seller never chose a theme). Once removed, they stay removed whatever the type becomes; the confirm sheet does not say
  so (owner, 2026-11-30: not needed).
- **The seller's own products show with the samples**, newest first (theirs come first); a category of theirs with the
  same name as a sample category hides the sample one.
- **Everything in the preview works, ordering included** (owner, 2026-11-30: "we don't need to say that it's a sample,
  don't take order"): a sample product ordered in the seller's preview goes through exactly like a real order and ends on
  the normal order-placed screen (`oe-placed`), with **no message that it was a sample**. **Nothing is saved**: no order
  row, no SMS, no fraud check, no Pixel or CAPI event, no stock change, nothing in the dashboard (no order, no bell, no
  count). **A cart mixing samples and the seller's real products**: the real lines become a real order as today (the
  seller's own test order); the sample lines are dropped silently, and the order-placed screen shows the real order.
- **The seller's logo, name, theme and design apply to the preview at once**: that is the point of "make it yours".
- **স্যাম্পল প্রোডাক্ট সরান**: on Home's samples card and on the product list; a confirm sheet (`oe-samples-remove`); after
  it, both cards go and the preview shows only the seller's products or the empty shop.
- **The samples card stays on Home until the seller removes the samples** (owner, 2026-11-30), however many products they
  add.
- **New shops only** (owner, 2026-11-30): shops made before this get no samples.
- **Photos per type** come from bonikai.shop with no watermark, logo, shop name or price on them; names, prices and
  descriptions are ours. Clothing has enough; cosmetics had only about four clean photos (most are posters with phone
  numbers and logos), so its set leans on accessories; books and stationery has no bonikai category; pharmacy would come
  from health and grocery. **The owner will collect photos for the thin types later** (2026-11-30); until then each set
  uses what there is, and the gap stays noted here.
  **Every type filled (the owner, 2026-12-02: "ADD THOSE MISSING SETS. MUST BE LOOKED LIKE A REAL FULL SHOP.")**:
  bonikai.shop first where its photo is clean (clothing, two bags, one cooker, the jewellery), Pexels (free licence)
  for the rest; no brand mark on a product, no prescription medicine or drug name, no real book cover, no face. Each
  set's photos keep one look and its theme's card shape (portrait for Studio, square for the others), as WebP.

**Home: আপনার শপ আপনার মতো সাজান**
- **Logo**: the tile uploads in place (same rules as Settings › logo: square crop, the shop's app icon follows). Once
  set, the tile shows the logo with "বদলান".
- **Facebook page link**: typed in place with **সেভ**. Accepts a page or profile link (facebook.com/…, m.facebook.com/…,
  fb.me/…, profile.php?id=…, with or without https://); anything else says "ফেসবুক পেজের লিংক দিন". Saved as the shop's
  Facebook page, so the shop shows its Facebook and Messenger buttons. Empty is allowed.
- **ডিজাইন বদলান** opens the design editor (`/design`); **on a phone it opens the theme list first** (switch theme), and
  the editor from there (owner, 2026-11-30).
- **শপটা দেখুন**: the preview, as above.
- **When logo and Facebook link are both set** the card shrinks to one row ("শপ সাজানো হয়েছে · ডিজাইন বদলান"). The
  set-up checklist's "লোগো আপলোড করুন" ticks from the card.

**The order form on the shop** (the product page as built, which `/p/` and `/l/` links both open since 2026-11-24, and
checkout)
- জেলা and থানা go. **ডেলিভারি কোথায়**: two choices, the shop's inside and outside zones by their own names and
  charges ("ঢাকা শহর ৳70" / "ঢাকার বাইরে ৳130" on a new shop), **outside by default**. The summary's delivery line, the
  total and the button's "পণ্য হাতে পেয়ে দেবেন ৳…" follow the choice (`#oe-pp`, `#oe-pp-in`).
  **ডেলিভারি ঠিকানা**: one required box ("বাসা/রোড, এলাকা, থানা, জেলা").
- **A shop with more than two zones** (one owner made a "ঢাকা" zone by district): **only inside and outside on the
  form** (owner, 2026-11-30); the extra zones do not show there.
- **A product that only goes inside** (DLV-07): outside is shown off with "এই প্রোডাক্ট শুধু ঢাকা শহরে যায়" and inside
  is chosen.
- **The extra charge per kg** and any free-delivery offer apply on top of the chosen zone, as today.
- **A shopper who picks inside but writes a Chattogram address**: the order shows both; the seller corrects the charge
  before confirming (today's edit).
- **Saved addresses** of signed-in shoppers keep their text; old ones with a district and thana read as one line.
- **Courier booking**: Steadfast takes the address as text, as now. **Pathao and RedX**: the seller picks city, zone and
  area while booking (`oe-book`), with the shopper's address shown above the pickers; the pick is remembered for the
  same customer's next order.

**The search box**: "প্রোডাক্ট খুঁজুন" (English "Search products") in the header box and the search panel; nothing else
changes (`#oe-pp`, `oe-search`).

**The console** (`oe-shop-contact`): see OPERATOR-CONSOLE-DESIGN.md §10i.

### 7.3 The owner's answers (2026-11-30)

1. **আপনার নাম on create shop: kept** (create shop = শপের নাম + আপনার নাম, no link field).
2. **অর্ডার পেলে বানাই: removed from the product form only** (add and edit); data and behaviour stay; products that have
   it keep it.
3. **Samples as a platform catalogue drawn into the seller's preview**, not rows in the shop: agreed.
4. **The samples card stays on Home until the seller removes the samples.**
5. **Existing shops get no samples**: new shops only.
6. **Thin photo types** (cosmetics, books and stationery, pharmacy): the owner collects photos later; use what there is
   now, the gap noted.
7. **ডিজাইন বদলান on a phone**: the theme list first, the editor from there.
8. **A shop with more than two zones**: only inside and outside on the order form.
Also from the review: the install row goes right after শপটা দেখুন inside the link card; "নমুনা" is "স্যাম্পল" everywhere;
the confirm sheet's "won't come back" line is dropped; a sample ordered in the preview says nothing about being a
sample: the normal order-placed screen, nothing saved.

### 7.3a The samples as built (PR B, 2026-12-01)

- **Data:** one platform catalogue: the shapes and IDs in `packages/validators/src/common/sample-products.ts`, a set per
  shop type in `sample-sets/` (2026-12-02: every type its own, 18 to 20 products in six categories, three or more in
  each; sizes, colours, packs or storage as variants; some on sale, a few low, one or two out of stock and listed
  last). A skipped type and "other" show the mixed set, a general store drawn from six of the others. Photos are
  served from the storefront's own files (`apps/storefront/public/samples/<set>/`, WebP), so a release carries them
  with no upload step; `docs/brand/sample-photos/onboarding-samples/SOURCES.md` lists each one's source and licence.
- **Who gets them:** `control.tenants.sample_products` (migration 0162): `shown` for every shop made from this release
  on (sign-up and the console's created shops), `removed` after স্যাম্পল প্রোডাক্ট সরান, null for every older shop.
- **The preview:** শপটা দেখুন asks the server for a link good for 10 minutes, tied to the dashboard session; the shop's
  own host trades it for an http-only cookie (`preview-lytro-shopper`, a day), and the server checks on every request
  that the token is that shop's, its session still signed in and its person still one of the shop's. Preview answers
  are `Cache-Control: private, no-store` and noindex, skip the storefront's page cache and Cloudflare's edge (the
  cookie rides the edge's `lytro-shopper=` rule), are never kept by the service worker, and load no Meta Pixel.
- **The seller's own products come first**, then the samples; a sample category with the same name as one of theirs is
  hidden, and its samples stay in the general lists. Search in the preview finds samples too. A sample's link outside
  the preview is a missing product.
- **Ordering:** the server prices samples by the order's own rules; an order of samples alone answers like a real one
  and saves nothing, and the browser keeps it an hour (an http-only cookie) for its order-placed and tracking pages.
  The same per-minute order limits apply first.
- **Meta hears nothing of the samples** (with MORE-ORDERS-PLAN's shop Pixel on every page, #464):
  - A preview page loads no shop Pixel and tells it nothing: no PageView, ViewContent, AddToCart or any other event,
    and the storefront passes no cart event on from it.
  - The server copies no cart event that comes with a preview token or names a sample.
  - An order of samples alone queues no Purchase and keeps no buyer match, and nothing is saved for later news. A mixed
    cart's real order names only the shop's own lines in its Purchase and its news.
  - Lytro's own `ShopReady` counts only the shop's own products, never the samples.

### 7.4 Product edit and the product page (owner, 2026-11-30)

Add and edit both open the short form; edit is the same card filled, with what the card cannot hold in আরও সেটিংস
(TENANT-DASHBOARD-DESIGN.md §7.50a). The read-only product page is laid out mobile-first (§7.50b).

### 7.5 Screens (PNGs in Desktop/Lytro screenshots/onboarding-ease/, in flow order)

01 sign-in · 02 create shop · 03 password · 03a–03e shop first, then the logo (§7.6, approved and built) · 04 first landing · 05 stock in আরও সেটিংস · 06 first product saved ·
07 Home · 08 remove the samples · 09 products · 10–13 the product page on a phone, top to bottom · 14 the product page
on a computer · 15 edit, the short form filled · 16 আরও সেটিংস on edit · 17 booking Pathao · 18 preview, clothing ·
19 preview, cosmetics · 20–22 the shop's product page top to bottom (the form in 21) · 23 its form with inside picked ·
24–26 the `/l/` landing link (the same page, Royal theme) · 27 checkout · 28 a sample ordered: the normal order-placed screen · 29 search ·
30 console.

### 7.6 Shop first, then the logo, then add (the owner, 2026-12-02; approved and built in PR B)

The owner, 2026-12-02: "shop first, then add". A new shop sees its own shop before anything else, puts its logo on it
and sees the difference, then adds its first product. The owner narrowed the middle step the same day: "only logo
upload only for now, the others exist in settings". WhatsApp, Messenger and the contact phone stay in Settings as they
are.

- **Sketch:** `docs/brand/lytro-storefront-builder.html`, editor buttons `#oe-first-shop`, `#oe-first-logo`,
  `#oe-first-logo-set`, `#oe-first-shop-2`, `#oe-first-shop-mixed` and `#oe-first-shop-wait`, each on phone and desktop.
- **PNGs:** 03a to 03e in Desktop/Lytro screenshots/onboarding-ease/.
- **Built from the screens as they are:** today set-up's **সেভ করে ড্যাশবোর্ডে যান** (or its skip) sends a shop with no
  products to `/<slug>/products/new?first=1`. That is the short form under the bold link card (কপি, শপটা দেখুন, the
  install row). A shop that already has products goes to Home.

**The flow.** Each step is full screen inside the dashboard, with no app bar or tab bar and a bar fixed at the bottom.

1. **The shop, with the samples** (03a): the seller's own shop as `/preview/shop` draws it for them, with its name, its
   type's starting theme and the sample products.
   - The bar's line: **আপনার শপ এমন দেখাবে।** স্যাম্পল প্রোডাক্টগুলো শুধু আপনি দেখছেন, কাস্টমার দেখেন না।
   - The bar's button: **লোগো দিন →**.
2. **The logo** (03b), uploaded in place.
   - The screen: the shop's name, **আপনার শপের লোগো দিন**, "শপের উপরে আর ফোনের অ্যাপ আইকনে দেখাবে", the dashed tile (as
     on Home's card), and "JPEG, PNG বা WebP ছবি, 5 MB পর্যন্ত".
   - The bar: **লোগো বেছে নিন** (it opens the picker, as the tile does) and **পরে করব**.
   - After an upload: the tile shows the logo with **বদলান**, and the bar's one button is **দেখুন কেমন লাগছে →**.
3. **The shop again, with the logo** (03c): the same shop with its logo at the top and in the footer.
   - The bar's line: **লোগোসহ আপনার শপ।** এবার আপনার নিজের প্রোডাক্ট দিন।
   - The bar's button: **প্রোডাক্ট যোগ করুন →**.
4. **The product form**, as built (`?first=1`, the short form).

**Every case, and my reading**

- **Who sees it:** only the owner of a shop that shows samples (`sampleProducts`) and has no products yet, right after
  set-up, where today's first landing is. Set-up is the owner's step (create shop, password, type), so staff never see
  it; a staff member who opens a tour address goes Home. A shop whose own domain already serves goes to the product
  form (it can't happen on day one).
- **No change** for a shop with no samples (made before them, or samples removed) and for a handed-over #459 shop. The
  #459 seller's first sign-in opens Home with the handover welcome and never passes set-up. All of these keep today's
  landing.
- **The bar in step 1:** the line and one button only. There is no link, কপি or install row here. The product form's
  link card keeps all three, as built, two taps later. The line is the only place the tour says the products are
  samples; the shop itself has no tag or banner (§7.2).
- **The logo is optional.** **পরে করব** goes straight to the product form, because with no logo step 3 would look like
  step 1. After an upload there is no skip: the one button shows step 3.
- **The logo's rules:** the same as Settings and Home, one definition.
  - JPEG, PNG or WebP, up to 5 MB (the operator's image limit); its long side is cut to 1,600 px.
  - Saved as the shop's logo at once (`PUT /shop-settings/logo`). The shop's app icon follows the logo while the shop
    has no icon of its own (SB-5).
  - There is no crop, as built: the shop shows the logo whole, in its square.
  - A wrong file says "JPEG, PNG বা WebP ছবি দিন।". A failed one says "ছবিটা নেওয়া যায়নি। অন্য একটা ছবি দিয়ে আবার
    ট্রাই করুন।" (today's words), and the tile stays as it was.
  - While it uploads, the tile shows a spinner and the bar's button waits.
- **Home's আপনার শপ আপনার মতো সাজান card** (PR A) stays as it is. A logo set here shows on its logo tile with বদলান, and
  the card shrinks to one row once the Facebook link is set too.
- **Inside the shop every button works** (the owner's rule): products, categories, search, cart and checkout. An order
  of samples alone ends on the normal order-placed screen inside the frame and saves nothing (§7.3a). The bar stays
  below.
- **A skipped type, or "other"** (03d): the mixed set, in Bold, the theme such a shop starts on.
- **A way back:** none on screen; the tour only goes forward. The phone's or browser's Back goes back one step: product
  form to step 3, step 3 to step 2, step 2 to step 1. From step 1 it leaves the tour for Home, never set-up again.
- **Shown once:** set-up sends a shop there once, as it sends it to the product form today. A reload shows the same
  step again. Leaving half way (closing the tab) is fine: the next visit opens Home, as for any shop, with the samples
  card and শপটা দেখুন there.
- **Desktop** (the 03a, 03b and 03c desktop PNGs): the shop inside a phone frame, since most shoppers are on phones
  (the owner's answer 3). The bar runs along the bottom, the line on the left and the button on the right. The logo step
  is a centred card.
- **Slow or failed** (03e): the bar shows and works at once, and the frame shows the shop's name and "আপনার শপ খুলছে…"
  until the shop draws. If the preview link can't be made, or the shop hasn't drawn within 10 seconds, the seller goes
  on to the product form (today's landing) and nothing is said. "Drawn" is the preview's own word: each page of a
  preview tells the page framing it that it has drawn (`SAMPLE_PREVIEW_SHOWN`), and the tour listens to the shop's
  own address and its own frame alone. A frame's load proves nothing, since an error page loads too; a page that
  opened without the preview never says it.
- **No technical words** anywhere on these screens.

**What the build needs, technically (after approval)**

- **The frame:** the shop is an iframe of the signed preview (`/preview/shop?t=…`, §7.3a) on the shop's **Lytro
  address** (`<slug>.lytro.app`). That is the same site as `app.lytro.app`, so the preview cookie is first-party in the
  frame. A shop whose own domain already serves skips the tour; that can't happen on day one.
- **Framing, kept narrow:**
  - Today Caddy's `security_headers_shop` lets only `/preview` be framed, and only by the dashboard
    (`frame-ancestors https://app.<domain>`). Every other shop page sends `X-Frame-Options: DENY`.
  - The tour widens that to `/preview/shop` and to requests carrying the seller's `preview-lytro-shopper` cookie, still
    only for the dashboard's origin.
  - Shoppers never hold that cookie, so every page they get keeps `DENY`. A shop's own domain is unchanged.
  - The dashboard's own CSP already allows framing shop addresses (`frame-src https://*.<domain>`).
- **The new logo at once in step 3:** the storefront keeps a shop's details for a minute in each process. A preview
  request reads them afresh, and never keeps that read, so the logo shows the moment the frame reloads.
- **Routes:** `/<slug>/welcome` (step 1), `/<slug>/welcome/logo` (step 2) and `/<slug>/welcome/done` (step 3), each
  full screen with no app bar or tab bar. Set-up's finish sends a shop with samples and no products to the first,
  instead of the product form, with Home under it in the history.
- **Tests:** `apps/dashboard/e2e/welcome.spec.ts` (the three steps, পরে করব, Back, a slow, failed or refused shop, no
  samples, an own domain, staff, set-up, a #459 hand-over, and the PNGs' screens beside the sketch);
  `apps/server/test/caddy-edge.e2e.spec.ts` (a shopper's page keeps `DENY`, with or without Lytro's own shopper
  cookie; the preview's door and pages framed by the dashboard alone; own domains never framed).

**The owner's answers (2026-12-02)**

1. Step 1's bar: the line with the button, as drawn.
2. পরে করব on the logo step: straight to the product form, as drawn.
3. Desktop: the shop inside a phone frame. The sketch's desktop screens now draw it so, and the PNGs were drawn again.
4. No floating WhatsApp button: the `oe-first-*` screens hide the sketch's, and none is built.
5. A type without photos of its own shows the mixed set (§7.3a), as built.
6. No hero text of each set's own: the starting page's words stay.
7. The dependency audit's ws advisory was fixed on main (#466); this branch has it.

Everything else is built as the readings above say: the owner alone; no samples or a #459 shop keeps today's landing;
the logo by Settings' rules; Back one step at a time; set-up sends a shop there once; a load that fails, or takes more
than 10 seconds, goes to the product form.

### 7.7 The app on the phone, then the product form (the owner, 2026-12-02; approved and built)

The owner, 2026-12-02: "after uploading logo and seeing his site preview with logo the seller is asked to install the
app then he lands to add product page". The tour gains one step on a phone, between the shop with its logo (§7.6 step 3)
and the product form: the shop's own app put on the phone, then its order notifications turned on.

**Why.** Sellers don't come back, and when an order comes they don't hear of it. On production (2026-12-02), every
seller was sent one SMS after the sign-in code. No seller has push on: there are 0 subscriptions. Nayvella's ৳870 order
sat 6 days, its notice never read. An app on the home screen brings them back in one tap, and its notifications tell them
of each order.

**What "the app" is.** The shop's dashboard, installed from the browser: named "<shop> Admin", with the shop's logo (or
letter) and a gear as its icon (TEN-17). The phone shows the name cut short, e.g. "মেঘ Admin". The native Lytro app
(Expo) isn't released; when it is, this step points to the store instead.

This replaces the owner's 2026-11-26 choice of a box only. The install row (TENANT-DASHBOARD-DESIGN §7.1a) stays on Home
and in the sheet after the first product. The first landing no longer has it at all (§7.9).

- **Sketch:** `docs/brand/lytro-storefront-builder.html`, editor buttons `#oe-app-done` and `#oe-app-*`.
- **PNGs:** 01 to 13 in Desktop/Lytro screenshots/welcome-app/, at 390×844 in Bangla. 13 is a computer at 1280×800.
  §7.8 adds 14 to 17, and redrew 05, 06, 07 and 13 (their last button now leads to the support step).

**The flow on a phone**

1. **The shop with its logo** (§7.6 step 3, PNG 01). Only its bar changes, where the install step will show:
   - **The line:** **লোগোসহ আপনার শপ।** এবার শপের অ্যাপটা ফোনে নিন।
   - **The button:** **অ্যাপ ইনস্টল করুন →**
   - **Where the step won't show,** the bar leads to the support step (§7.8): **লোগোসহ আপনার শপ।** আর একটা ছোট
     ধাপ, তারপর প্রোডাক্ট। **এগিয়ে যান →** (PNG 13). Without a support number it stays as built (**প্রোডাক্ট যোগ করুন →**).
     That is: a computer, an iPhone
     inside Facebook's browser, or the app already open from its icon.
2. **The install step** (`/<slug>/welcome/app`, PNGs 02–12). Full screen like the logo step: the shop's name, a title, one
   line, a picture, and the bar with the action and **পরে করব**. How it installs follows the browser (cases A–E).
3. **Order notifications** (case K, PNGs 04–06), right after the app is on the phone.
4. **Lytro's support number** (§7.8), then **the product form,** as built (`?first=1`).

**Every case, and my reading**

| Case | Where | What the seller sees | PNG |
|---|---|---|---|
| **A** | Android Chrome, Chrome offers to install | **আপনার শপের অ্যাপ ইনস্টল করুন** · "ফোনের হোম স্ক্রিন থেকে এক ট্যাপে শপ খুলবেন, অর্ডার দেখবেন।" · a home screen with the shop's icon · "Play Store লাগবে না, ফোনে জায়গাও প্রায় লাগে না।" · **ইনস্টল করুন** / **পরে করব**. ইনস্টল করুন opens Chrome's own question (Install app, in Chrome's English). **Install** → K. **Cancel** → the same screen as B, since Chrome's offer is spent. | 02, 03 |
| **B** | Android, no offer yet (Chrome before its offer, or after Cancel), or another Android browser | The same title, then "দুই ধাপে হয়ে যাবে:" with two pictured steps: "১. উপরে ডানে ⋮ চাপুন" and "২. Install app চাপুন, তারপর Install" (small: "কোনো ফোনে লেখা থাকে Add to Home screen") · **করেছি →** / **পরে করব**. If Chrome's offer arrives while it shows, the screen becomes A. করেছি → K. | 08 |
| **C** | iPhone, Safari | The same title, two pictured steps: "১. নিচে Share চাপুন" (small: "নতুন iPhone-এ আগে ⋯ চাপুন, তারপর Share") and "২. Add to Home Screen চাপুন, তারপর Add" · a note: "অ্যাপটা প্রথমবার খুললে আপনার ফোন নম্বর দিয়ে একবার সাইন ইন করবেন। পাসওয়ার্ড না থাকলেও SMS কোডে হবে।" · **করেছি →** / **পরে করব** → the product form. An iPhone's home-screen app keeps its own sign-in, apart from Safari's, so it asks once. Its notifications come there (K on iPhone). | 09 |
| **D** | Android, inside Facebook's, Messenger's or Instagram's browser (15 of 26 real sign-ups) | **অ্যাপ ইনস্টল করতে Chrome-এ খুলুন** · "Facebook-এর ভেতর থেকে অ্যাপ ইনস্টল হয় না।" · Facebook → Chrome picture · note: "Chrome-এ আপনি সাইন ইন করাই থাকবেন, নম্বর বা পাসওয়ার্ড আবার লাগবে না।" · **Chrome-এ খুলুন** / **পরে করব**. Chrome-এ খুলুন carries a one-time signed-in hand-off (below) and opens Chrome on this same step, signed in. That screen shows Chrome's address bar and the line "Chrome-এ খুলেছে ✓ আপনি সাইন ইন করা আছেন". Chrome offers to install a new site only after a tap and some time, so it starts as B and becomes A when the offer comes. পরে করব → the product form, still in Facebook's browser. **A failed hand-off** (used, too old, or refused): Chrome opens the normal sign-in, and after it the seller lands on this step. Without Chrome, the phone's own browser opens the same link (the intent's fallback) and the hand-off works there too. | 11, 12 |
| **E** | iPhone, inside Facebook's browser | **Skipped.** An iPhone page can't open Safari for the seller, and Safari would start signed out. Step 3's bar stays **প্রোডাক্ট যোগ করুন →**. Home's install row keeps its "⋯ → Safari-তে খুলুন" words. | — |
| **F** | A computer, an iPad that says it is a computer, or any browser that isn't a phone | **Skipped** (the owner's answer 3). Step 3's bar stays as built. | 13 |
| **G** | Already installed and opened from its icon | **Skipped.** | — |
| **H** | **পরে করব** on the logo step | Goes to the install step where it shows, else the product form, which is today's target. With no logo, the icon is the shop's letter with the gear. | — |
| **I** | The shop preview fails or takes over 10 seconds (§7.6) | Goes to the install step where it shows, else the product form. | — |
| **J** | The product form reached from the install step | **Moot since §7.9:** the first landing has no link card and no install row, wherever it is reached from. Home's row and the after-first-product sheet stay as built, until installed or closed. | — |
| **K** | Right after the app is on the phone: A's Install, or B's or D's করেছি | **অ্যাপ ইনস্টল হয়েছে ✓** · **অর্ডার এলেই ফোনে জানুন** · "নতুন অর্ডার এলে ফোনে নোটিফিকেশন আসবে, অ্যাপ বন্ধ থাকলেও।" · a sample notification, worded as the server words it today (**নতুন অর্ডার 261203-0001** · রুমানা আক্তার · ৳1,850 · স্টোরফ্রন্ট) · "পরের ধাপে ফোন জানতে চাইবে, Allow চাপবেন।" · **চালু করুন** / **পরে করব**. চালু করুন asks the browser and subscribes this device (lib/push.ts, NTF-02). The answer leads to K-on or K-blocked. পরে করব → the product form. | 04 |
| **K-on** | Allowed | **নোটিফিকেশন চালু হয়েছে ✓** · **অর্ডার এলেই ফোনে জানবেন** · "নতুন অর্ডার এলে ফোনে এমন খবর আসবে, অ্যাপ বন্ধ থাকলেও।" · the sample · bar: **সব রেডি।** আর একটা ছোট ধাপ, তারপর প্রোডাক্ট। **এগিয়ে যান →** (to §7.8; without a support number: এবার আপনার নিজের প্রোডাক্ট দিন। **প্রোডাক্ট যোগ করুন →**) | 05 |
| **K-blocked** | Blocked or "Don't allow", now or before | **নোটিফিকেশন বন্ধ রইল** · **অর্ডার দেখতে অ্যাপ খুলবেন** · "নতুন অর্ডার ফোনে জানানো যাবে না। অ্যাপ খুললে অর্ডার দেখবেন।" · note: "পরে চালু করতে: মেনু → সেটিংস → নোটিফিকেশন" (that page already explains the browser's own setting) · **এগিয়ে যান →** (without a support number: **প্রোডাক্ট যোগ করুন →**) | 06 |
| **K-none** | Notifications can't work there: the browser can't take them, or the server has no push key | No question. **ইনস্টল হয়েছে ✓** · **অ্যাপ আপনার ফোনে** · "এখন থেকে হোম স্ক্রিনের আইকন থেকে খুলবেন।" · the home screen with the icon ringed · bar: **অ্যাপ রেডি।** আর একটা ছোট ধাপ, তারপর প্রোডাক্ট। **এগিয়ে যান →** (without a support number: এবার আপনার নিজের প্রোডাক্ট দিন। **প্রোডাক্ট যোগ করুন →**) | 07 |
| **K on iPhone** | The home-screen app's first opening, after its one sign-in | iPhones show notifications only in a home-screen app. Once per device, a full-screen K with the line **হোম স্ক্রিনের অ্যাপ থেকে খুলেছেন ✓**. চালু করুন or পরে করব → the shop's Home. It is not shown again once answered. | 10 |
| **Already on** | This device is already subscribed | K is skipped; the step goes on to the product form. | — |

**Further readings**

- **Who:** the owner of a new shop with samples, in the tour, as §7.6. Staff never see it. #459 hand-overs and shops
  without samples keep today's landing.
- **Back:** from the product form to the install step, and from it to the shop with its logo. K is a state of the
  install step: Back leaves it for the step before. A reload shows the install step again, as the browser now allows.
- **Shown once,** as the tour is. Leaving half way is fine: Home's install row stays until installed or closed.
- **Nothing is counted or shown to shoppers,** and there are no technical words on screen. Chrome's own question and
  the phone's Allow prompt are the phone's, in its own words.

**The signed-in hand-off to Chrome (case D)**

Today **Chrome-এ খুলুন** opens Chrome signed out: Facebook's browser keeps its own sign-in. Many sellers skipped the
password (PR A), so they would be stuck. The hand-off carries the sign-in across, once. My reading of its rules:

- **Issued** only to a signed-in seller, for their own shop, by a session request. The page asks for it only in an
  in-app browser, but the server doesn't trust that: any session may ask, under the same rules.
- **Single use,** and it **expires in 2 minutes**.
- **Bound** to that user and that shop. It lands on that shop's install step, never another path.
- **Kept hashed,** like a session token; the link holds the only copy.
- **Creates a fresh session in Chrome.** The in-app browser's session stays, and both show in the seller's signed-in
  devices. The new session's sign-in method is "hand-off".
- **Redeemed by a POST from the dashboard's own page,** never by the link's GET. A link checker or preview that fetches
  the address can't spend it.
- **Rate-limited:** 5 an hour per user, and the API's usual limits per address.
- **Logged** in the shop's activity log as a sign-in, by hand-off, with the address.
- **Never accepted on a custom domain:** the dashboard lives on `app.<domain>` only. A redeem from any other origin is
  refused.
- **Isolation (SEC-02):** another shop's token, a used one, an expired one or a made-up one all get the same answer: no
  session, and the normal sign-in page. Never a 200 with a session, and never a word on which one it was. The issuing
  route is tenant-scoped like every other: another shop's slug is a 404, and it goes in the isolation registry.
- **Home's install row** uses the same hand-off for its Chrome-এ খুলুন, landing on Home signed in. The owner said yes on
  2026-12-07 ("yes to 3 and 4"). Wherever the row shows (Home, and the sheet after the first product), the tap asks
  for a link with `to: home` and opens Chrome on the hand-off page. A link that can't be had (a limit, no network)
  opens Chrome at the plain address, as before, saying nothing. Nothing on the row changes.

**As built (the build notes, approved 2026-12-03)**

- **Dashboard:**
  - the route `/$shop/welcome/app` and its view, using `installWayOf` and the `appinstalled` event;
  - K by `lib/push.ts` (its states: `unset`/`unsupported` → K-none, `blocked` → K-blocked, `on` → skip);
  - step 3's bar and the logo step's পরে করব choose the next step by the same rule;
  - the first landing as §7.9 has it (no link card, no install row);
  - the iPhone's one-time K in the home-screen app;
  - the hand-off page (`/auth/hand-off`, under the dashboard's reserved `auth`), which POSTs the token, then opens the step.
- **Server:**
  - the grants in the shared Redis, under the token's SHA-256, set to expire with the link and taken with GETDEL, so
    one token is good once across the API's processes; this process's memory where REDIS_URL isn't set (development,
    the tests). No table and no migration: the two minutes clean up after themselves, and a grant Redis lost is a link
    that falls back to the normal sign-in;
  - `POST /hand-off` (session and CSRF, the named shop's membership, never in a Lytro setup session, five links an hour
    per account) and `POST /auth/hand-off` (public; the dashboard's origin on the platform's host only, thirty trades
    per address in ten minutes; the asking session must still be live and the person still in the shop);
  - the sign-in method `hand_off` on the new session, and a sign-in in the shop's activity log;
  - no migration.
- **Tests:**
  - `welcome.spec.ts`: every case above, and the PNGs' screens beside the sketch;
  - a server e2e for the hand-off: single use, expiry, another shop, made-up, rate limit, the wrong origin, the GET
    that can't spend it;
  - the isolation registry and foreign-ids;
  - the push states;
  - the boot check of `dist/main.js`.

**The owner's answers (2026-12-02: "follow your recommendation")**

1. Facebook's, Messenger's and Instagram's browsers on Android: **Chrome-এ খুলুন with the signed-in hand-off** (D), not a
   skip.
2. Order notifications: **yes**, right after the install (K), and on an iPhone in the home-screen app's first opening.
3. A computer: **skip** (F). No QR card.

### 7.8 Lytro's support number, then the product form (the owner, 2026-12-03; approved and built)

The owner, 2026-12-03: "i want my seller save my whatsapp number to reach me". The seller saves Lytro's support
WhatsApp, so they can reach Lytro and Lytro's WhatsApp messages reach them. It is a small step at the very end of the
tour, after the install step (§7.7) and before the product form, on every path that ends at the product form.

- **Sketch:** `docs/brand/lytro-storefront-builder.html`, editor buttons `#oe-support`, `#oe-support-said` and
  `#oe-support-fb`, on phone and desktop.
- **PNGs:** 14 to 17 in Desktop/Lytro screenshots/welcome-app/. 17 is a computer at 1280×800.
- **The number:** Lytro's help line WhatsApp, set in the console. It is the same number the Menu's Help and the error
  ID's Send on WhatsApp use (`GET /help-line`, D8-67). The dashboard's `VITE_SUPPORT_WHATSAPP` is gone since Slice 8.8.
  **No WhatsApp set** (or the help line can't be read): the step never shows, and every bar before it keeps its
  approved words (**প্রোডাক্ট যোগ করুন →**). The sketch's 01711223344 stands in for it.

**The screen** (PNG 14)

- The shop's name, then the title **লিট্রো সাপোর্ট নম্বর সেভ করুন**.
- The line: "কোনো সমস্যা হলে এই নম্বরে WhatsApp করবেন, আমরা সাহায্য করব।"
- **The number card:** a green chat mark, "Lytro সাপোর্ট · WhatsApp", and the number in large type with its digits
  together (01711223344). It is shown as a Bangladeshi number, as the help line keeps it.
- **কন্টাক্ট সেভ করুন** (outline): a contact card (`.vcf`) made in the browser:
  - `FN:Lytro সাপোর্ট`, `ORG:Lytro`, `TEL;TYPE=CELL:+8801711223344`, `URL:https://lytro.app`;
  - the phone opens its own add-contact screen: Android through the downloaded card, iPhone at once.
  - **The name:** "Lytro সাপোর্ট". It is found by typing "Lytro" in the phone's contacts, and reads as ours in Bangla. My
    reading: keep it; "Lytro Support" would be no easier to find.
- **What hello sends:** "হ্যালো বললে WhatsApp-এ এই লেখাটা যাবে:" over a bubble with the words. The words are "হ্যালো, আমি
  <shop name> থেকে। আমার শপ: <shop address>", the address as the dashboard shows it (`megh.lytro.app`, or the shop's
  own domain once it serves).
- **The bar:** **WhatsApp-এ হ্যালো বলুন** (the main button, WhatsApp green) and **পরে করব**. The hello opens
  `wa.me/8801711223344?text=…` in WhatsApp.
- **After hello or the contact** (PNG 15): the one tapped shows ✓ (**WhatsApp-এ হ্যালো বলেছেন ✓** above the contact
  button, or **কন্টাক্ট সেভ করুন ✓**), and the bar's one button is **প্রোডাক্ট যোগ করুন →**. The other stays usable.
  We can't know whether WhatsApp sent the message or the contact was saved: the ✓ says the seller took the step.
- **পরে করব** → the product form.

**Every case, and my reading**

| Case | What happens | PNG |
|---|---|---|
| A phone, any browser but Facebook's | As above. | 14, 15 |
| Inside Facebook's, Messenger's or Instagram's browser | No কন্টাক্ট সেভ করুন: those browsers don't open downloaded files reliably. Hello stays; `wa.me` opens the WhatsApp app from there too. | 16 |
| A computer | The number and the hello, which opens WhatsApp Web; no contact card. The bar: **যেকোনো দরকারে আমরা আছি।** হ্যালো বললে WhatsApp Web খুলবে। with **পরে করব** and **WhatsApp-এ হ্যালো বলুন**. After hello: **আমরা আছি।** এবার আপনার নিজের প্রোডাক্ট দিন। **প্রোডাক্ট যোগ করুন →** | 17 |
| Reached from the install step's last state | Installed, notifications on, blocked, ⋮ or iPhone **করেছি**, or **পরে করব**. Those bars now say **এগিয়ে যান →** (§7.7: PNGs 05, 06, 07 redrawn). | — |
| A computer, the logo's পরে করব, a failed or slow preview | The support step, then the product form. A computer's bar on the shop with its logo is **এগিয়ে যান →** (PNG 13). | 13 |
| No support WhatsApp set | The step never shows; the bars keep **প্রোডাক্ট যোগ করুন →**. | — |
| Back | From the product form to this step, and from it to the step before. | — |
| Shown | Once, as the rest of the tour. The Menu's Help keeps the same number for later. | — |

**What the build needs, technically (after approval)**

- **The route:** `/$shop/welcome/support`, full screen like the tour's other steps. It uses the help line query
  (`useHelpLine`), the shop's address (`useShopAddress`) and `bangladeshiPhone` for the `wa.me` and `TEL` forms.
- **The next step, worked out once:** every bar before the product form asks one rule, "support step if a WhatsApp is
  set, else the product form".
- **The contact card:** a `Blob` of `text/vcard;charset=utf-8`, opened as a download named `Lytro-support.vcf`.
- **Tests:** `welcome.spec.ts` for each case above, and its compare pairs beside the sketch. No server change.

### 7.9 The first landing: the add-product tutorial, not the link (the owner, 2026-12-03; approved and built)

The owner, 2026-12-03: "in product add screen the shop link and app install is redundant, remove instead give the
tutorial". After the tour the seller has already seen the shop, its link and the app, so the first landing repeats them.

- **Sketch:** `docs/brand/lytro-dashboard.html`, screen `oe-first`, redrawn from the built form.
- **PNG:** 18-first-landing.png in Desktop/Lytro screenshots/welcome-app/, at the sketch's own phone frame (374×784),
  in Bangla.
- **Removed:** the shop's link card on the first landing (`products/new?first=1`), that is the address, কপি,
  শপটা দেখুন and the install row inside it.
- **In its place:** right under the title, part 3's tutorial row: "ভিডিও দেখুন: কীভাবে প্রোডাক্ট যোগ করবেন · পর্ব ৩ ·
  ৩:১২ · আর দেখাবেন না". It is the same row every new product shows (§7.49). Production has 03-add-product published,
  192 seconds.

**Every case, and my reading**

- **Every first landing,** tour or not: after the tour, a shop without samples, an operator-created shop's landing. The
  first landing is now the add form as any visit shows it.
- **No tutorial published,** or the seller chose আর দেখাবেন না: the form sits right under the title.
- **Home is unchanged:** its link card, কপি, শপটা দেখুন and install row stay. So does the install push in the sheet
  after the first product (`oe-saved`).
- **Case J of §7.7 is moot:** there is no install row on the first landing to hide. The `?first=2` idea is dropped.
  `?first=1` is still accepted and still drops from the address, so older links keep working.

### 7.10 Opening the add form removes the sample products (the owner, 2026-12-03; approved and built)

The owner, 2026-12-03: "When anyone land on product add screen all samples are deleted automatically". Today the
samples stay until someone taps **স্যাম্পল প্রোডাক্ট সরান** on Home's or Products' samples card. That card calls
`DELETE /samples`: `SamplePreviews.remove`, and the shop's samples go from Shown to Removed.

Nothing on the form changes, so there is no new screen.

**Every case, and my reading**

- **When:** whenever `products/new` opens, on the first landing or any later visit, for someone who may manage products
  (`products:manage`), while the shop still shows its samples (`sampleProducts` true). It calls the same
  `DELETE /samples` once, silently, with no question sheet. Removing takes them for good, as the card does today.
- **Never in the way:** the form opens at once and never waits for the call. A call that fails is not retried on that
  visit; the next visit to the form tries again. Nothing is said to the seller either way.
- **Not in setup mode:** an operator building a shop in the console's setup mode (#459) never removes them. The seller
  gets the shop with its samples at hand-over.
- **Not for a viewer without `products:manage`:** the server would refuse, so the dashboard doesn't call.
- **After removal:**
  - the seller's own shop preview shows no samples; it stays empty until the first product, as expected;
  - Home's and Products' samples card goes, since `/me` says the samples are removed;
  - **Back from the form into the tour:** the tour's steps belong to a shop that still shows samples. My reading: once
    removed, any tour step sends its owner **Home**. Today the gate sends to the product form, which would bounce Back
    straight forward again; Home is the clean way out. Set-up sends only a shop that shows samples into the tour, so
    this changes nothing else.
- **The samples card stays** for shops that haven't opened the add form yet, unchanged.
- **Tests (dashboard):**
  - landing on the add form with samples shown calls `DELETE /samples` once, and Home's card is then gone;
  - no call in setup mode;
  - no call for a viewer without `products:manage`;
  - no call when the samples are already removed;
  - Back into a tour step after removal lands Home.
  The server route is already covered (`sample-products.e2e.spec.ts`).

### 7.11 Where new sellers stop in the tour (the owner, 2026-12-07; data only, no screen)

The owner, 2026-12-07: "yes to 3 and 4". Point 4: record which steps of the tour each new shop's owner reached and what
they chose, so we can see where new sellers stop. The shop's activity log records saves only (a logo, a product), so a
skipped step or a stop left no trace.

**What is recorded:** one row per shop, person, step and choice, the first time only, in `tenant.tour_steps` (its own
table, held to its shop by row-level security). It is never written to the activity log, so the seller's Activity feed
stays as it is. The vocabulary is one list, `TOUR_STEP_CHOICES` in the validators:

| Step | Choices |
|---|---|
| `shop` | `shown` (the shop with its samples drew), `preview_failed` (it couldn't be shown in time) |
| `logo` | `shown`, `saved`, `later` |
| `done` | `shown` (the shop wearing its logo drew) |
| `install` | the way shown: `offer` (A), `menu` (B), `iphone` (C), `facebook` (D); or why it was skipped: `skipped_computer`, `skipped_installed`, `skipped_iphone_in_app` |
| `install_result` | `installed` (Chrome says so), `chrome_cancel`, `done_tapped` (B's or C's করেছি), `later`, `handoff_opened` (D's Chrome-এ খুলুন) |
| `notify` | `asked`, `allowed`, `blocked`, `later`, `unsupported`, `already_on` |
| `support` | `shown`, `hello`, `contact`, `later`, `skipped_no_number` |
| `first_landing` | `reached` |

The first product saved is already in the activity log (`product_created`).

**Every case, and my reading**

- **The owner's steps only.** A staff member's mark and a Lytro setup session's mark (the console's setup mode) are taken
  and recorded nothing: the tour is the owner's.
- **Never in the tour's way.** The dashboard sends a mark and goes on; nothing waits for it, and a failed mark is
  dropped. Each mark is sent once per page load, and the server keeps only the first anyway.
- **Rate-limited:** a shop's marks past 60 a minute are taken and dropped, quietly.
- **Isolation (SEC-02):** `POST /tour/steps` is tenant-scoped like every dashboard route; another shop's slug is a 404.
- **No personal data:** a step's name and a choice's, the person's row in their own shop and the time. Nothing about
  shoppers.
- **Retention:** rows are a dozen per new shop and go with the shop. A purge after 180 days is a follow-up, not built.
- **No screen yet.** The numbers are read with the query below; a console view can come later if the owner wants one.

**The query** (read-only, on production):

```sql
-- Per step: how many shops created between the two dates reached each step and choice.
SELECT s.step, s.choice, count(DISTINCT s.tenant_id) AS shops
FROM tenant.tour_steps s
JOIN control.tenants t ON t.id = s.tenant_id
WHERE t.created_at >= '2026-12-08 00:00+06' AND t.created_at < '2026-12-15 00:00+06'
GROUP BY 1, 2
ORDER BY min(s.created_at - t.created_at), 1, 2;

-- Per shop: the last step its owner reached, and when.
SELECT DISTINCT ON (t.id) t.slug, (t.created_at AT TIME ZONE 'Asia/Dhaka')::date AS made,
       s.step, s.choice, (s.created_at AT TIME ZONE 'Asia/Dhaka')::timestamp(0) AS at
FROM control.tenants t
JOIN tenant.tour_steps s ON s.tenant_id = t.id
WHERE t.created_at >= '2026-12-08 00:00+06'
ORDER BY t.id, s.created_at DESC;
```

**What the shopper funnel can reuse (অসম্পূর্ণ অর্ডার, later):** the pattern of one step/choice vocabulary in the
validators and a small fire-and-forget mark from the page. Not this table: shoppers are anonymous and many, so their steps
will likely be counted per shop and day in Redis, as the visit counter does.

# Known gaps — found during Phase 2 UI (slice 8) and its doc audit, 2026-10-16

Tracked here per this project's own convention ("anything else noticed along the way goes on a list,"
`PHASE-2-PLAN.md` §9) rather than fixed opportunistically mid-slice. Not yet actioned — fix together as one
pass.

## 1. `BillingController`/`BalanceController` missing `lapsed: true` — breaks LIF-11/LIF-12/BIL-13 for a lapsed owner

Neither controller sets `@Dashboard({ lapsed: true })` anywhere (confirmed by reading both files directly —
only `readOnlyWrite: true` appears, on `purchase`/`upgrade/confirm`). `DashboardGuard` throws
`tenant_offline` for a `locked`/`archived`/`deleted` tenant on every route unless that route explicitly opts
in with `lapsed: true` *and* the caller is the owner. `/me` itself does opt in (`@Dashboard({ lapsed: true,
withoutShop: true })`), which is why `/me` still works for a lapsed owner — but every route an owner would
actually need once lapsed does not:

- `billing/quote`, `billing/purchase` — LIF-12 ("the dashboard shall be off for everyone except a purchase
  screen" while `archived`) is not actually honored; the purchase screen itself 403s.
- `billing/upgrade/quote`, `billing/upgrade/confirm`, `billing/downgrade/*`, `billing/cancel(/undo)` — same
  gap, lower stakes (upgrade/downgrade/cancel aren't meaningful while lapsed anyway, but cancel/undo
  arguably should still work in `grace`).
- `billing/invoices`, `billing/invoices/:id` — BIL-13 ("available in every lifecycle state, including after
  deletion") is not honored either.
- `balance/top-up/quote`, `balance/top-up/confirm` — LIF-11 ("locked... only to renew or export") implies an
  owner can top up to afford that renewal; currently can't.

**Fix shape:** add `@Dashboard({ lapsed: true })` (combined with `readOnlyWrite: true` where already present)
to the routes above that genuinely need to work for a lapsed owner — probably not blanket class-level, since
upgrade/downgrade genuinely shouldn't work while lapsed (`UpgradeService`/`DowngradeService` already refuse
unless `active`, so the guard change is purely about *reaching* the service, not bypassing its own check).

**Fixed 2026-10-16 (PR #87).** Added `lapsed: true` to exactly `billing/quote`, `billing/purchase`,
`billing/invoices`, `billing/invoices/:id`, and `balance` (current balance, for `BAL-18`'s "frozen balance
shown to the subscriber" in every state). Scoped narrower than this write-up's own suggestion in one place,
deliberately: `balance/top-up/quote`/`balance/top-up/confirm` were left untouched, since no named requirement
(`BIL-13`/`LIF-11`/`LIF-12`/`BAL-18`) actually requires topping up while lapsed, only renewing from the
balance that already exists — if a lapsed owner needs to top up before renewing, that's a new requirement to
raise explicitly, not something to fold into this bug fix. Upgrade/downgrade/cancel routes were left
untouched for the reason already given above. Covered by four new e2e tests in `dashboard.e2e.spec.ts`
(locked/archived/deleted owner reading invoices and balance; suspended owner still fully refused).

## 2. No read endpoint for "is a cancellation currently scheduled" (LIF-01) — found and fixed 2026-10-16

`billing/cancel` and `billing/cancel/undo` were write-only — nothing exposed `control.tenants.cancelled_at`
(or an equivalent) to the client. The UI (`apps/admin/src/views/billing/index.tsx`) showed both actions as
fire-and-forget with a one-line success message instead of a persisted toggle, because there was nothing to
read back after a page refresh.

**Fixed:** a small dedicated read, `GET /billing/cancellation` → `{ cancelledAt: Date | null }`
(`LifecycleService.getCancellation`, reading the same `BillingInfoRow.cancelledAt` `BIL-17` already added),
`Permission.PaymentsRead`. Not added to `/me`'s tenant summary -- kept as its own small route, the same shape
as `GET /billing/downgrade`'s own banner-data read, rather than growing the summary's scope. Proven by a new
case in `apps/server/test/lifecycle.e2e.spec.ts`. The admin UI wiring (replacing the fire-and-forget banner
with a real persisted read) is separate frontend work, not done in this pass.

## 3. Mobile bottom nav built assuming 4 items, now has 6

`apps/admin/src/components/layout/bottom-nav.tsx`'s own comment says "Lytro has only four, all fit; the
reference dashboard's own bar only overflows into a sheet past its own, much larger item count." Slice 8
added Billing and Invoices, bringing it to 6 real destinations + the Account tab = 7 rendered items in a
fixed-height bar with no overflow handling.

**Fix shape:** needs its own small design pass — likely fold Balance/Billing/Invoices under one "Account" or
"Billing" group entry that opens a sheet, mirroring how `AccountSheet` already handles account actions, or
adopt the reference dashboard's own overflow-sheet pattern the comment already describes but never needed
until now.

## 4. Operator console: no tenant detail screen, no "view as"

`GET /operator/tenants` (list/search) and suspend/restore exist (built for LIF-24). `GET
/operator/tenants/:id` (full detail, ADM-03) and `operator/tenants/:id/view-as` (ADM-05) do not — still
genuinely Phase 8 work, not a regression, just noting the boundary stayed where D2-9 drew it.

## 5. Lifecycle banner can't show an exact day-count for read-only/locked/archived

`LifecycleBanner` shows an exact "N days left" countdown for `trial`/`grace` (computable from `/me`'s own
`periodEnd`), but `read_only`/`locked`/`archived` stay qualitative — the grace/read-only/locked *stage
lengths* (`LifecycleService.stageLengths()`) are operator-configurable `platform_settings` with no route
exposing them to the tenant client.

**Fix shape:** either a tiny public read of the stage-length settings (mirroring `/plans`'/`/billing-terms`'
own no-auth reasoning, since these are platform-wide, not tenant data) or compute the boundary server-side
and add it to `/me`.

## 6. Near-limit upsell prompt only covers staff seats

D2-12(b) itself names products/orders/storage as the example metrics; none of those exist yet (Phase 3/4
haven't shipped `tenant.products`/`tenant.orders`, and storage usage isn't tracked anywhere). Staff seats
(`GET /staff`'s own `SeatUsage`) is the only metric checkable today. Not a bug — just incomplete until that
data exists; `apps/admin/src/views/billing/upsell-banner.tsx` already has a comment noting this.

## 7. No real browser verification anywhere in slice 8 or its D2-12 follow-up

No browser-automation tool is available in this environment. Every screen built in PRs #82/#83 was verified
via real HTTP round trips (curl) and Vite module-transform checks (confirms the code compiles and the
module graph loads), never an actual browser click-through. Flagged on both PR descriptions; re-flagging
here since it covers the whole slice, not one PR.

## 8. Docs audit — complete as of 2026-10-16

All 15 docs checked and fixed inline (dated 2026-10-16 throughout): `API-CONTRACT.md`, `PHASE-2-PLAN.md`,
`DATABASE-SCHEMA.md`, `PHASE-2-TEST-PLAN.md`, `PHASE-1-2-HTTP-PATH-TEST-PLAN.md`, `SRS-detailed.md`,
`SRS.md`, `TEST-PLAN.md`, `PHASE-1-PLAN.md`, `PHASE-1-TEST-PLAN.md` (no drift found), `ENGINEERING-STANDARDS.md`,
`CODING-CONVENTIONS.md`, `DEPLOYMENT.md`/`MARKETING-PLAN.md`/`IMPLEMENTATION-PLAN.md` (no drift found in
any of these three). New findings beyond the 8 items above are #16-20 below.

## 9. LIF-24: suspension severity — decided and fixed 2026-10-16

`DashboardGuard` checked `suspendedAt` unconditionally, *before* the lapsed-owner carve-out that even
`archived`/`locked` get — so a suspended tenant was fully offline for everyone including the owner, stricter
than `archived` (LIF-12's own purchase-screen exception) and not the `read_only` the requirement claimed.

**Decided:** neither "fully offline" nor plain `read_only` — a third, narrower tier. The public side and
staff stay exactly as strict as before (fully offline, refused entirely); the owner gets *less* than
`read_only`'s full view/export set, limited to the routes that resolve the suspension: view balance, top up,
quote/confirm a renewal or purchase. Reading/exporting data and invoices stay refused.

**Fixed:** added a `suspendedOwner` option to `DashboardOptions`/`DashboardGuard`, independent of `lapsed`
(suspension is a separate axis from lifecycle state — a tenant can be suspended in any state). Applied to
`billing/quote`, `billing/purchase`, `balance` (current), `balance/top-up/quote`, `balance/top-up/confirm`,
and `/me` (so the owner can even see they're suspended). `/me` now also returns `tenant.suspended: boolean`.
`DashboardShell` renders a dedicated narrow `Suspended` view (`apps/admin/src/views/suspended/index.tsx`,
reusing the existing `TopUpForm`) instead of the old dead-end card. **Not built in this pass:** a renewal UI
for the suspended owner — `billing/quote`/`billing/purchase` are reachable, but there's no plan/term picker
wired up for this specific screen yet (the existing one lives in the full billing view, itself not
suspended-owner-safe since it also calls invoices/downgrade/etc.). Top-up is the one complete, self-contained
action shipped today. Covered by e2e tests in `dashboard.e2e.spec.ts` (owner reaches `/me`/balance/quote
while suspended, not ledger/current-rates) and `staff.e2e.spec.ts` (staff still fully refused).

## 10. TRL-01/TRL-07/DWN-06: three services built correctly, none ever scheduled — fixed 2026-10-16

`TrialLifecycleService.convertExpiredTrials()` and `DowngradeService.apply()` (an already-due scheduled
downgrade) were each logically correct but had no production caller at all — only their own direct e2e
tests invoked them. `DowngradeService.apply()`'s gap was undiscovered until traced while explaining this
exact scheduling architecture in conversation; it's the same bug as `TRL-01/07`'s, not a separate one.
There was also no repository query yet for "which scheduled downgrades are due"
(`ScheduledPlanChangesRepository` had `upsert`/`findByTenant`/`delete`, no `findDue`).

**Fixed:** no new worker needed — `LifecycleTickWorker` already runs every 5 minutes (`D2-6`) for exactly
this purpose. Added `ScheduledPlanChangesRepository.findDue`/the matching port method (`WHERE effective_at
<= now`, the same shape `findLapsingCandidates`/`findExpiredTrialIds` already use), a new
`DowngradeService.applyDueChanges(now)` that calls it and applies each due `Downgrade`-kind row (skipping
`PayAsYouGoSwitch`, which nothing scheduled yet — `PYG-10` was built later, see #55), and wired both
`trials.convertExpiredTrials()` and `downgrade.applyDueChanges(now)` into the tick alongside the existing
`lifecycle.runTick(now)` call. Covered by a new `test/lifecycle-tick-worker.spec.ts` (proves the worker
itself calls all three on every fire, with a fake pg-boss client — the exact layer whose absence let this
bug exist) and a new e2e case in `plan-downgrade.e2e.spec.ts` (two tenants, one past due one not, only the
due one changes plan).

## 11. PYG order-fee/product-fee charging (PYG-02/03/04/14/16/17/18) is correct but entirely unreachable

`PayAsYouGoBillingService.chargeOrderFee`/`chargeProductCreationFee` are logically right, but there is no
`orders` or `products` module anywhere in the codebase to call them — expected, since `PHASE-2-PLAN.md`
itself defers the real wiring to Phase 3/4; noted inline on the SRS rows since they're otherwise tagged as
independently `API`-testable today, which they aren't yet.

## 12. Add-on catalogue (PLN-13/14/15, UPG-14) had zero implementation — partly built 2026-10-22

No store, service, controller, DTO or test references an add-on concept anywhere. Already deferred past
Phase 2's exit criteria by `PHASE-2-PLAN.md` D2-4 — this is just making that explicit on the SRS requirement
rows themselves, which are tagged with concrete `API`/`E2E` verification types as if checkable now.

**Scheduled 2026-10-18:** Phase 3, Slice 10a (`PHASE-3-PLAN.md`), with PLN-13 and PLN-14 raised to Must
because the brand identity add-on (BRN-05) depends on them.

**Partly built 2026-10-22:** Slice 10a.1 built the catalogue, with its operator routes; limit and feature add-ons
bought from the balance into the running paid period, each with its invoice; the limits every reader holds a shop
to; and the add-ons the usage suggestions offer. Paying by wallet, renewal, the lapse and its warnings, pay-as-you-go
and no-expiry periods, and the upgrade extension (UPG-14) are Slice 10a.2; packs and auto-buy (PLN-15) are 10a.3.

## 13. Data export (LIF-16/LIF-17) — built 2026-10-16

Was zero implementation; closed the same day it was planned. `POST /exports` inserts a `pending` row
(`tenant.data_exports`, migration `0033_data_exports`) and enqueues a job (`QueueName.DataExport`) in the
same transaction; `DataExportWorker` (registered alongside `LifecycleTickWorker`'s other siblings) builds a
zip of payments (invoices) and the activity log — CSV and JSON per category — and stores it directly in
Postgres (no object storage exists in this codebase yet, that's `MED-*`'s Phase 3 scope, so building one
early for this alone was rejected). `GET /exports`/`GET /exports/:id/download` are owner-only throughout
(`LIF-16`'s own wording names the owner, not a staff permission); the download route writes raw bytes
directly via Express's response object (`@Res()`), the first route in this codebase to bypass the JSON
envelope, since a zip isn't JSON. Phase 4 Slice 4.1 (2026-10-29) added orders (`orders.csv`, `order-items.csv`,
`orders.json`) and customers (`customers.csv`, `customers.json`), proven in `orders.e2e.spec.ts`. The Phase 4
close-out added products (`products.csv`, `product-variants.csv`, `products.json`). Available in every non-offline state including `archived` (an explicit widening beyond
`LIF-16`'s own literal `read_only`/`locked` wording — see that row), never while suspended. Proven by
`apps/server/test/data-export.e2e.spec.ts` (4 tests: generation producing a real zip, 24-hour expiry,
owner-only gating, cross-tenant isolation) plus the isolation registry entries CI checks.

## 14. Per-category monthly spend caps (BAL-15) not implemented

The only `quota_exceeded` in the codebase is a single whole-balance overdraft-floor check, not a per-category
(SMS, chat AI) monthly cap with its own 80% warning. Depends on SMS/chat-AI modules that aren't built either.

## 15. P2-E42 (`PHASE-2-TEST-PLAN.md`) claimed 403 where the real code gives 401 — already fixed inline

A tenant credential against `OperatorRatesController` actually gets 401 `unauthenticated` (rejected by
`OperatorSessionGuard` before any permission check runs), not 403 `forbidden` as the test plan said. Fixed
directly in `PHASE-2-TEST-PLAN.md`; noted here only so it isn't re-discovered as "new."

## 16. No HTTP-request-id header, no idempotency on Phase 1 endpoints

`PHASE-1-PLAN.md` claimed both as standing Phase 1 shared rules. Neither is real: `X-Request-Id` has no
middleware/interceptor anywhere; `IdempotencyInterceptor` exists but is only wired on Phase 2 routes
(`balance.controller.ts`, `billing.controller.ts`) — `POST /shops`, `POST /staff`, `POST /roles` have none.

## 17. `ADM-6` (notice board) and `ADM-8` (operator manual payment entry) have zero implementation

Both described in `SRS.md` as current, decided behavior. No controller/service/store/DTO for either concept
exists anywhere. `ADM-5`'s approve/reject payment-queue is the only thing that actually exists in that area.

## 18. SMS event system, templates, and essential-SMS allowance metering don't exist beyond transactional OTP/reset

`SRS.md` §10 describes a built, enforced system (per-event toggles, Bangla/English templates, a free
monthly essential-SMS allowance per plan, spend caps). Only transactional OTP/password-reset SMS exists.
Order-triggered events need the still-missing orders module; the essential-allowance counter isn't wired up
even independent of that.

## 19. `SRS.md` has an internal self-contradiction on payment-session monthly limits (PAY-3 vs. §6's table) — decided 2026-10-31

**Decided 2026-10-31** (Phase 5 Slice 5.2's read): payment sessions have no per-period limit at all, so neither figure
stands -- one per-minute flood guard per shop for every plan, a platform setting, as order creation's (RTE-08 amended,
RTE-09 withdrawn, `SRS-detailed.md` §2.1's rows amended).

Not code drift (no session-limit enforcement exists yet to check either way) — PAY-3 says "2× the plan's
order limit," §6's own table says a flat number "independent of the order-handling limit." Needs
reconciling to one source of truth before this is ever implemented.

## 20. New requirements added 2026-10-16 — not yet planned into any phase

User-requested, specified as formal SRS rows the same day, not yet scoped into a phase plan:

- **`STA-01` to `STA-04`** (new §15.3): tenant-facing order/revenue stats, hot-selling products, and
  per-product selling trends, bucketed weekly/monthly/quarterly/yearly. Blocked on the same missing
  orders/products modules as gap #11 — genuinely unbuildable until Phase 3/4 ships, not just unplanned.
- **`ADM-03` amended**: the operator's tenant-detail view now also specifies a business summary (the same
  figures `STA-01` gives the tenant) and summarized order stats. Same orders-module dependency.
- **`ADM-09` amended**: operator SaaS-level reporting now explicitly means weekly/monthly/quarterly/yearly
  buckets and per-plan tenant counts including pay-as-you-go as its own designation. The subscription/top-up
  revenue half of this is buildable today (the ledger already has it); the automated-gateway-commission half
  waits on `WAL-20`.
- **`WAL-20`/`WAL-21`** (new): a configurable percentage commission on automated-gateway (level 3,
  bKash/Nagad API) verified orders, charged to the tenant's balance, applying to every tenant regardless of
  plan; insufficient balance falls back to listener/manual verification rather than blocking the order.
  Confirmed via `AskUserQuestion` 2026-10-16: pure percentage (no flat floor, unlike `PYG-02`'s order fee),
  applies broadly, fallback not refusal. Blocked on `WAL-19`'s own gateway plugins, which aren't built
  either — this is new scope on top of unbuilt scope.
- **Amended 2026-10-18:** the fee is charged on each verified payment's amount rather than the order's total, the listener now carries its own fee (`RAT-16`, [0.10]%), and the gateway fee is reserved before the shopper is sent to the wallet's checkout (`WAL-20`, `WAL-21`).
- **`RAT-15`** (new): the commission rate itself, following the existing `RAT-*` rate-settings pattern.
  **Decided 2026-10-16 (`D2-13`, `PHASE-2-PLAN.md`):** deferred to Phase 5, alongside `WAL-20`/`WAL-21`, its
  only real consumer — no longer unplanned.
- **`PLN-19`** (new): the operator shall be able to set any individual plan limit to **unlimited** instead
  of a number, independently per limit (a plan can be unlimited on storage while still capped on seats).
  Generalizes two special cases already hard-coded unconditionally today (order *creation*, `QTA-07`, and
  courier connections) into an operator-configurable property of any limit on any plan. **Shipped 2026-10-16
  (`PHASE-2-PLAN.md` Slice 9, branch `feat/plan-unlimited-limits`):** `.nullable()` added to every usage-cap
  field in `packages/validators/src/db/plans/plan-limits.ts` (not `activity_retention_days`, a retention
  period rather than a usage cap) — `null` = unlimited, `undefined` = not set (existing fallback-to-default
  behavior), a number = capped. Every consumption site that read a limit with a `?? DEFAULT` fallback got an
  explicit `null`-means-no-cap branch (`StaffService.seatsOf`/`requireSeat`/`enforceSeatLimit`,
  `DowngradeService.preview`/`apply`, the seat upsell banner, the plan comparison grid's rendering, and the
  per-tenant limit-override schema for `PLN-11`). Proven by a real e2e test in `staff.e2e.spec.ts` that adds
  staff past a Starter-sized cap on an unlimited-seats plan. Consumers that don't exist yet (order/product/
  storage/bandwidth enforcement) still get their own `null` branch only when Phase 3/4 actually builds them.

Confirmed already-specified, not new: automated verification via the SMS listener (level 2) staying free
regardless of plan or trial state was already `LSN-07`/`PYG-15` — nothing changed there.

## 21. Dev-seed gap: no "Pro" plan in the local dev database

`MARKETING-PLAN.md`/`SRS.md`/`SRS-detailed.md` all describe three plans (Starter/Growth/Pro). The live local
dev DB's `GET /plans` only returns Starter and Growth — looks like incomplete local seed data, not a
deliberate drop of the tier (no seed script was found under `packages/db` to check directly). Worth a look
before relying on "Pro" being purchasable in any further live testing against this same dev DB.

## 22. `TEN-30`/`SFT-21` (added 2026-10-16) — tenant contact details and storefront footer/contact-us

New requirement, not a drift: a tenant had no way to set a support phone, support email or shop address
(no field for any of the three existed on `control.tenants` or in the dashboard settings screens built so
far — only shop name and logo, `TEN-16`), and the storefront has no footer or contact-us section at all
(`SFT-13` covers branding only). `TEN-30` adds the three settings fields; `SFT-21` adds the storefront
section that reads them.

**`TEN-30` shipped 2026-10-16** (`PHASE-1-PLAN.md` Slice 12, `D35`, branch `feat/ten-30-shop-contact-details`):
three new nullable columns on `control.tenants` (migration `0032_shop_contact_details`), `GET`/`PATCH
/shop-settings` behind the previously-unused `settings:manage` permission, and a dashboard settings screen.
It fell in Phase 1's own requirement range even though Phase 1 had already shipped — built immediately
rather than left as a standing exit-criteria gap, since (unlike `PLN-19`) nothing else needed to exist first.
Proven by `apps/server/test/shop-settings.e2e.spec.ts` (7 tests).

**`SFT-21` still not built** — lands normally in Phase 3 alongside the rest of `SFT-*`, which hasn't shipped
yet; no change here.

**Naming collision to watch when this is built:** `POST /shops` already takes a field called `address`
(`createShopSchema`, AUTH-11) — that one is a desired subdomain-slug candidate, capped to slug length,
consumed once at onboarding and never shown to a shopper. `TEN-30`'s "shop/business address" is a different,
free-text street address set later from dashboard settings and shown on the storefront. Don't name the new
column/field `address` on whatever settings DTO this becomes — `businessAddress` or `shopAddress` avoids the
collision; `control.tenants` likewise has no existing `address`-named column this would clash with today, so
there's no migration conflict, only a naming one to avoid going forward.

## 23. `AUD-02`: activity log had no source-IP column — found and fixed 2026-10-16

Found during a full Phase 1/Phase 2 SRS-vs-code audit, not previously tracked. `tenant.activity_log` had no
`ip` column, and `AuditEntry` had no `ip` field, despite every sign-in call site (`signin.service.ts`,
`password-signin.service.ts`, `email-signin.service.ts`, `oauth.service.ts`, `forgot-password.service.ts`,
`password.service.ts`, `session.service.ts`) already having the client IP in hand — used right next to the
audit call for rate-limiting/lockout, just never passed to `SignInAudit.log`.

**Fixed:** added a nullable `ip` text column (migration `0034_activity_log_ip`), added `ip` to `AuditEntry`
and threaded it through every `SignInAudit.log` call site (sign-in, sign-in-failed, sign-out, password
change, password reset) via `SessionContext.ip`/`SessionRecord.ip`, both of which already existed and were
already being read for other purposes. Exposed on `GET /activity`'s response (`ActivityEntryView`,
`activityPageSchema`). Proven by a new assertion in `apps/server/test/activity.e2e.spec.ts` ("logs exactly
one entry for a sign-in...") checking the sign-in entry's own `ip` is populated.

**Not done in this pass:** staff/role CRUD, billing/balance and every other audit writer still don't thread
a request-scoped IP through — each of those controllers would need its own `ClientIp`-to-service-call wiring
added. That's separate, larger work affecting many more files; this pass only closed the specific,
already-discovered "the IP was sitting right there, unused" gap at the sign-in layer.

**Follow-up, 2026-10-17 — the deferred retrofit, done:** a fresh SRS re-audit re-checked this row against
the current code rather than trusting the "fixed" note above, and correctly downgraded it back to PARTIAL
(staff/role writes had no `ip` field at all, not even `null`). Fixed properly this time, across every
HTTP-triggered writer in the codebase: `staff.service.ts` (create/update/resetPassword/changePassword),
`role.service.ts` (create/update/remove), `shop-settings.service.ts` (TEN-30), `downgrade.service.ts`
(schedule/cancel), `lifecycle.service.ts` (cancelSubscription/undoCancellation/setAutoRenew, and
suspend/restore which already had an explicit `ip: null` — now the operator's real one),
`payment-queue.service.ts` (approve/reject, same `ip: null` → real fix), `plan-assignment.service.ts`
(assign, same fix), `purchase.service.ts`/`upgrade.service.ts` (`activate`, called from either the owner's
own `confirmFromBalance` or an operator's payment-queue approval — threaded from whichever actually called
it), `data-export.service.ts` (request/download), and `staff-signin.service.ts` (sign-in/sign-in-failed,
which already had `context.ip` sitting unused in hand — the exact "IP was sitting right there" pattern this
gap is named for, just at a second call site nobody had re-checked). Every controller in `TeamModule`
already had `ClientIp` available (team.module.ts's own provider list), so no module wiring was needed, only
constructor injection and threading through each method's own call chain. Jobs/ticks with no real request
(lifecycle's own scheduled transitions, trial conversion, a downgrade's own due-date `apply`) correctly keep
`ip: null` — there is no caller to attribute. A genuine, unrelated bug surfaced while editing
`staff.service.ts`'s own `changePassword`: dead code after an early `return` meant a staff member's own
password change was never audited at all; fixed in the same pass (now reachable, now also carries `ip`).
Proven by: `activity.e2e.spec.ts`'s existing "writes exactly one entry for every auditable action" test,
extended to assert `ip` is populated on every one of the 8 HTTP-triggered actions it already exercises;
`staff.e2e.spec.ts`'s existing self-password-change test, extended to query the activity log directly and
confirm the entry now exists at all (not just that the password itself changed) and carries a real `ip`;
`lifecycle.e2e.spec.ts`'s existing cancel/undo and suspend/restore tests, each extended to pass a literal IP
through the service call and assert it round-trips into the audit row.

## 24. `AUD-07`: no money-entry retention floor on the purge job — found and fixed 2026-10-16

Also found during the same audit. `ActivityLogPurger`'s delete query had one unconditional
`WHERE created_at < plan_retention`, with no exception whatsoever for money-related entries (payment,
wallet, credential, plan, balance) that should survive 24 months regardless of plan. No category tagging of
entries existed to even support the exception.

**Fixed:** added `MONEY_RELATED_AUDIT_ACTIONS` (`packages/validators/src/db/enums.ts`) — a deliberately
named list (`PasswordChanged`, `PasswordReset`, `PlanAssigned`, `PlanPurchased`, `PlanRenewed`,
`PlanUpgraded`, `BalanceToppedUp`, `DowngradeScheduled`, `DowngradeCancelled`, `DowngradeApplied`,
`SubscriptionCancelled`, `SubscriptionCancellationUndone`) covering AUD-07's named categories —
and widened the purge SQL to keep any entry in that list until it's itself past 24 months, independent of
the plan's own shorter retention. Proven by a new test in `apps/server/test/activity.e2e.spec.ts`: a
money-related entry past plan retention but under 24 months survives a purge run; an ordinary entry the
same age is purged as before; a money-related entry past 24 months is purged too (the floor isn't infinite).

**Scope correction, 2026-10-17:** a fresh re-audit flagged the line above as overclaiming — it says "four
named categories" (payment, wallet, credential, plan, balance) but `MONEY_RELATED_AUDIT_ACTIONS` only has
entries for two of them. Re-checked directly: every `AuditAction` value that represents an actual money
movement today (plan purchase/renewal/upgrade/assignment, balance top-up, downgrade schedule/cancel/apply,
subscription cancel/undo) is already in the list — nothing is missing from what exists. `wallet` and
`credential` simply have no corresponding `AuditAction` values at all, because that module (`WAL-*`,
gateway/wallet integration) is Phase 5 scope and isn't built yet — there is nothing to tag, not an
oversight. Not a gap to fix now; revisit when `WAL-*` lands and gains its own audit actions.

## 25. `BIL-17`: "renew automatically from balance" had zero implementation — found and fixed 2026-10-16

Found during the same full Phase 1/Phase 2 SRS-vs-code audit. No column, no toggle route, and no renewal
attempt anywhere in `LifecycleService.runTick` — a lapsing tenant always went straight down the Grace ladder,
even one that had a working balance and would have wanted this option.

**Fixed:** `control.tenants` gained `auto_renew_enabled` (boolean, default `false`) and `billing_term_id`
(nullable uuid, not a Drizzle `.references()` to avoid a circular import with `billing-terms.ts`) — the
latter written by `PurchaseService.activate`/`UpgradeService.activate` whenever a plan assignment carries a
real term, and deliberately left untouched by `DowngradeService.apply` (a downgrade doesn't change the term).
`POST /billing/auto-renew` (owner-only, `PaymentsManage`) toggles the flag via
`LifecycleService.setAutoRenew`, audited as `AutoRenewToggled`. `LifecycleService.runTick` now calls a new
private `tryAutoRenew` for any lapsing candidate still in the `active` state (the one tick where the period
just ended but no lapse transition has happened yet) — it reuses `PurchaseService.quote`/
`confirmFromBalance` rather than duplicating the pricing/extend logic, so a successful renewal is
indistinguishable from a manual one (same `PlanRenewed` audit entry, same invoice). Falls through to the
normal lapse ladder on insufficient balance, a plan pulled from sale, a removed price (any `ApiError`), or
when LIF-01's own `cancelled_at` is set — the owner's explicit non-renewal intent always wins over the
toggle. Proven by five new cases in `apps/server/test/lifecycle.e2e.spec.ts` (`BIL-17: renew automatically
from balance`): toggle + audit entries, successful renewal with sufficient balance, insufficient-balance
fallthrough, toggle-off no-charge, and the LIF-01 cancellation override.

## 26. `DWN-11`: a downgrade's shorter retention applied immediately, with no notice — found and fixed 2026-10-16

Found during the same audit, then investigated and settled as a real, total gap (not `LIF-21`/`LIF-22`'s
kind of ambiguity). `ActivityLogPurger` computed a tenant's retention straight from its *current* plan, live,
on every run — the first purge after a downgrade applied its new, shorter window immediately, with no 14-day
delay and no notice of what would be trimmed.

**Fixed:** `control.tenants` gained `retention_floor_days`/`retention_floor_until` (both nullable) —
written by `DowngradeService.apply` whenever the new plan's `activity_retention_days` is shorter than what
the tenant is currently owed (the live plan's own, or an already-active floor's, whichever is longer), set to
that longer value for 14 days (`RETENTION_NOTICE_DAYS`). The purge job's SQL now takes
`GREATEST(floor_days, plan_days)` while the floor hasn't expired, `plan_days` after. The notice (SMS + email,
audited as `AuditAction.RetentionShortenedNoticeSent`) names a real count of what will be trimmed, via a new
`ActivityLogRepository.countInRange`/`AuditService.countInRange` (entries strictly between the old and new
retention windows, excluding money-related actions — `AUD-07`'s own floor already protects those
independently, so counting them would overstate what this notice is actually about). A second downgrade
during an already-active floor extends it to the longer of the two, resetting the 14-day clock, rather than
ever shortening a promise already made. Proven by three new cases in `apps/server/test/plan-downgrade.e2e.spec.ts`
(`DWN-11: shorter retention is delayed 14 days, with a notice`) and one in `apps/server/test/activity.e2e.spec.ts`
(the floor actually protecting, then releasing, an entry through a real purge run).

**Not done in this pass:** the notice is a one-time count snapshot at downgrade time, not live-updating
(matches `LIF-18`'s deletion-warning precedent); scope is `activity_retention_days`/`tenant.activity_log`
only, the one retention-governed data category that exists today (orders/products have no module yet, same
boundary `LIF-16` hit).

## 27. `BAL-14`: the statement's CSV-export half had zero implementation — found and fixed 2026-10-16

Found during the same full Phase 1/Phase 2 SRS-vs-code audit. `GET /balance/ledger` was JSON-only,
keyset-paginated; no export route or CSV-generation code existed anywhere in the codebase for the ledger
(`LIF-16`'s data-export module has its own, separate CSV generation for payments/activity, not reusable
as-is for the balance statement).

**Fixed:** `GET /balance/ledger/export` (same `type`/`dateFrom`/`dateTo` filters as `ledger`, minus
`cursor`/`limit` -- a CSV covers the whole filtered range, not one page), returning `text/csv` via a raw
`@Res()` response, the same shape `data-export.controller.ts`'s own download route already uses.
`BalanceService.statementAll` reuses the existing `BalanceLedgerStore.list` read with no cursor and a
10,000-row cap, rather than adding a new unpaginated repository method. `toCsv`/`csvEscape` (previously
private to `data-export.service.ts`) extracted into a shared `apps/server/src/common/csv.ts`, one
definition now used by both exports instead of two copies. Proven by a new case in
`apps/server/test/balance-ledger.e2e.spec.ts`: the CSV's header and rows match a credited entry, and a
different shop's export is empty (same RLS scoping every other route already gets).

## 28. `LIF-21`: the old subdomain was reserved permanently, not for 30 days — found and fixed 2026-10-16

Found during the same full Phase 1/Phase 2 SRS-vs-code audit, then confirmed a real (if safe-direction) gap
during the `DWN-11`/`LIF-21`/`LIF-22` investigation. `LIF-19`'s day-60 job deletes a tenant's business data
but deliberately keeps the `control.tenants` row (`LIF-20` requires it, for plan/payment history/balance to
keep surviving) — including its `slug`, which is unique-constrained and, discovered only while building this
fix, protected by a hard database trigger (`tenants_slug_immutable`, migration `0002`, `TEN-19`'s own
guarantee) that unconditionally rejects any update to it, for every role. Nothing ever released it, so the
subdomain was blocked forever, not for 30 days as the row's own pass criterion implies.

**Fixed, after confirming the approach first (the trigger is a previously-absolute guarantee, not something
to loosen unilaterally):** migration `0037` narrows the trigger's `WHEN` clause to still block 100% of slug
changes for any live tenant (`deleted_at IS NULL` — `TEN-19` stays exactly as absolute as it is today for
every existing shop) and only permits a change once `deleted_at` is 30+ days old. `LifecycleService` gained a
new independent pass, `releaseExpiredSlugs` (called from `runTick`, alongside the day-60 `deleteIfDue` scan),
which finds those candidates (`TenantRepository.findRevocationCandidates`) and calls the broader
`revokeExpiredTenant`: the slug is mangled (deterministic from the tenant's own id, truncated to fit
`SLUG_MAX_LENGTH`, carrying a `-revoked-` marker that is itself the idempotency check — the repository's own
candidate query excludes it), and, per an explicit decision on scope, `shop_name`, `contact_phone`,
`contact_email`, `business_address`, `suspended_reason` and `kyc_status` are cleared too — the old shop's
identity is no longer meaningful this long after deletion, and none of it is in `LIF-20`'s own survivor list
(`plan_id`, `plan_snapshot`, `balance_amount`, period dates, `subscriber_id`), which stays untouched. Proven
by two new cases in `apps/server/test/lifecycle.e2e.spec.ts` (`LIF-21: the old shop identity is revoked 30
days after deletion`): the full revocation plus a genuine re-insert of a new tenant with the freed slug
string (which would fail at the database if the fix didn't actually work), and idempotency across two ticks.

## 29. `TRM-09`: `addMonths` neither clamped end-of-month nor accounted for Asia/Dhaka — found and fixed 2026-10-17

Found during the full Phase 1/Phase 2 SRS-vs-code re-audit. `addMonths` (`apps/server/src/common/time.ts`,
the shared helper every billing-term period calculation uses — `PurchaseService.activate`,
`UpgradeService.activate`) called `Date.setUTCMonth` with no clamp at all: 31 Jan + 1 month landed on 3 Mar
(JS's own date-overflow rollover), not 28 Feb as the requirement's own example demands. Separately, the
requirement says "in Asia/Dhaka," which the implementation ignored entirely — UTC and Dhaka (a fixed UTC+6,
no DST) disagree on which calendar day an instant falls on for the last 6 hours of every UTC day, so a
purely UTC-based calculation is wrong for any purchase/renewal/upgrade confirmed in that window, not just
an end-of-month edge case. Zero test coverage existed for either half.

**Fixed:** rewrote `addMonths` to shift the instant forward by a fixed 6 hours to read the Dhaka wall-clock
day (the same trick a real fixed-offset zone lookup would do, without needing one — Bangladesh has run no
DST since a one-off 2009-2010 experiment, so hardcoding the offset is safe), add the month delta on that
day, clamp to the last day of the target month, then shift back. Proven by seven new cases in
`apps/server/test/time.spec.ts`: both of the SRS's own literal examples, a leap-year Feb-29 case, the exact
previously-broken overflow-into-March case, a case specifically chosen where the UTC day and the Dhaka day
disagree (showing the old UTC-only-clamped answer would still have been three days wrong), and two
sanity checks that a non-clamped, non-boundary addition is unaffected.

## 30. `PLN-03`: a plan's price schema accepted fractional taka — found and fixed 2026-10-17

Found during the full Phase 1/Phase 2 SRS-vs-code re-audit. The limits half of this requirement was already
correct (`unlimitedInt()` in `packages/validators/src/db/plans/plan-limits.ts` already required `.int()`),
but `setPlanPriceSchema` (`packages/validators/src/api/billing/plan-price-set.ts`) was only
`z.coerce.number().positive()` — a price of `449.50` passed validation, violating "prices are positive
whole taka." Zero test coverage existed for either the fractional case or the already-working zero/negative
rejection.

**Fixed:** added `.int()` to `setPlanPriceSchema`. Proven by a new case in
`apps/server/test/plan-catalogue.e2e.spec.ts` (`PLN-03: a plan price must be a positive whole number of
taka`): a fractional price, a zero price and a negative price are each refused with `validation_error`, a
whole-number price is accepted.

## 31. `TEN-27`: the host-to-tenant cache was never invalidated — found and fixed 2026-10-17

Found during the full Phase 1/Phase 2 SRS-vs-code re-audit. `TenantCache.invalidateTenant()`
(`apps/server/src/modules/tenancy/services/tenant-cache.ts`) was real, correct code — but dead code: grepping
the whole server tree turned up zero call sites. `TenantResolver`'s 60-second in-process cache means a
tenant's host kept resolving against whatever `state`/`suspendedAt` it had cached at the moment of suspend,
restore or entering `archived`, for up to that full 60s, not the required 5s.

**Fixed:** exported `TenantCache` from `TenancyModule` (previously internal, used only by `TenantResolver`
itself) and injected it into `LifecycleService`, calling `invalidateTenant(tenantId)` at exactly the three
events the requirement names: `suspend()`, `restore()`, and a tenant reaching `archived` — both the normal
lapse ladder's own `transition()` and PYG-21's separate inactivity-archival pass, which doesn't go through
`transition()` and needed its own call. The requirement's fourth named trigger, custom-domain
add/verify/remove, is correctly left unwired — no custom-domain module exists yet (`TEN-09–14`, deferred to
a later phase) — there is nothing to invalidate for.

Proven by three new cases in `apps/server/test/lifecycle.e2e.spec.ts` (`TEN-27: the host-to-tenant cache is
invalidated, not left to its own 60s TTL`): each resolves a host once to warm the cache, makes the state
change, then resolves the same host again immediately (well inside the 60s TTL) and asserts the outcome
already reflects the new state. Verified these would actually fail without the fix — temporarily disabled
all four `invalidateTenant` call sites, confirmed all three tests failed with the exact stale-cache symptom
(`expected 'tenant' to be 'closed'`), then restored the fix and confirmed green again before committing.

(Code: PR #103.)

## 32. `TRM-04`/`TRM-16`: a billing term's retirement was unreachable and unenforced, and no term change was audited — found and fixed 2026-10-17

Found while scoping a fix for these two requirements directly (not from the full re-audit). Two independent
gaps in the same area:

**`TRM-04`** ("retiring stops new purchases and renewals, changes nothing for subscriptions already on
it") was effectively 0% built, even though the pieces looked present. `BillingTermsService.retire()`
existed, set `retiredAt` correctly, and even carried a doc comment claiming TRM-04 compliance — but no
controller route called it (`OperatorBillingTermsController` had only `GET`/`POST`/`PATCH`/`DELETE`), so it
was dead code. Worse, even if it had been reachable, nothing read `retiredAt` back: `listVisibleFor` (the
list `GET /billing-terms` actually serves, the one a tenant picks a term from) filtered only on `visible`,
and `PurchaseService.quote`/`UpgradeService.quote` called `BillingTermsService.findById` only to confirm
the term existed, never inspecting whether it was retired. A retired term, had it ever been reachable,
would have stayed fully purchasable and renewable forever. The "changes nothing for subscriptions already
on it" half was already correct, not by any retiredAt-aware guard, but because a subscription's
`planSnapshot`/`periodStart`/`periodEnd` are written once at purchase/activation time
(`PurchaseService.activate`) and never re-read from the term row afterward; the price paid is likewise
captured once in `invoices.amount`, with no live re-read either.

**`TRM-16`** ("every term change is audited... shows old and new values") had zero implementation across
all three writes (create, update, retire) — `PlatformAuditAction.BillingTermCreated`/`BillingTermUpdated`/
`BillingTermRetired` were declared, explicitly commented `// TRM-16: every billing-term change`, and never
referenced anywhere. The "within [1] minute" clause was never at risk — billing terms have no cache in
front of them (unlike `RateCache`/`PlatformSettingsCache`), so a write is visible on the very next read
today, with nothing to invalidate.

**Fixed:**
- `POST /operator/billing-terms/:id/retire` — a new, dedicated route (mirroring the operator
  suspend/restore shape, not folded into the general `PATCH`, since `retiredAt` is a timestamp set once,
  not a toggle), returning the updated term.
- `billing_terms.repository.ts`'s `listVisibleFor` now excludes `retiredAt IS NOT NULL` — the stale comment
  claiming it "includes retired for the operator view" was simply wrong; the operator's own view is
  `listAll`, a different method entirely.
- `PurchaseService.quote` and `UpgradeService.quote` both now refuse a retired term with `not_found`,
  covering a new purchase, a manual renewal, and an upgrade's own term choice alike. `activate()` (the
  confirm-time path, for both the balance and wallet flows) deliberately keeps no such check, the same way
  it already doesn't re-check a plan's `forSale` — an already-quoted or already-queued payment must still
  activate even if the term is retired in the interim.
- `tryAutoRenew` needed no change at all: it already treats any `ApiError` from `quote()` as an expected
  renewal failure and falls through to the normal lapse ladder, so a tenant whose own term gets retired
  simply stops auto-renewing (the same outcome as insufficient balance) instead of erroring.
- `BillingTermsService.create`/`update`/`retire` each now call `PlatformAuditService.record`, with the
  operator id and real client IP threaded from the controller (`ClientIp`, the same AUD-02 retrofit
  pattern); `update`'s summary holds `oldValue`/`newValue` for only the fields actually changed (Zod fills
  every untouched optional field in as an explicit `undefined`, which would otherwise read as "changed").

Proven by new/extended cases across four files: `plan-catalogue.e2e.spec.ts` (retiring removes a term from
the public list but not the operator's own list; create/update/retire each write an audit row with the
right old/new values), `plan-purchase.e2e.spec.ts` (a retired term refuses a new quote; an existing
subscriber's snapshot/dates/invoice amount survive a later retirement untouched),
`plan-upgrade.e2e.spec.ts` (a retired term is refused as an upgrade target too), and
`lifecycle.e2e.spec.ts` (auto-renew falls through to the normal lapse when the tenant's own term is
retired, same as insufficient balance). Verified these would actually fail without the fix — temporarily
disabled all three guard/filter points plus all three audit calls, confirmed exactly five tests failed with
the expected symptom (`promise resolved instead of rejecting`, the retired term still listed, zero audit
rows) and nothing else broke, then restored and confirmed all 60 relevant tests green again before
committing.

## 33. `ADM-01`: regenerating backup codes had no implementation at all — found and fixed 2026-10-17

The requirement's own last clause ("regenerating codes invalidates the old set") had nothing behind it.
`OperatorBackupCodeRepository.deleteAllForOperator` and `OperatorAccountRepository.findById` already
existed at the repository layer — `deleteAllForOperator`'s own doc comment even anticipated this
("Regenerating or break-glass recovery invalidates the whole old set at once") — but nothing above that
layer used them for regeneration. The only place backup codes were ever created was `enroll()`, which runs
once at first confirmation and explicitly refuses to run again (`TwoFactorAlreadyEnrolled`). No service
method, no controller route, no DTO.

**Fixed:** `POST /auth/operator/backup-codes/regenerate` (session-guarded, mirroring `signout`'s guard
shape) re-asserts the password and a second factor — TOTP or a still-valid backup code — as a step-up
check before destroying anything, since the signed-in session cookie alone must not be enough to wipe the
account's own recovery codes. On success it deletes the whole old set and inserts ten fresh ones in the
same transaction, returns them once (same as enrollment), and writes one `control.platform_audit_log` row
(`backup_codes_regenerated`). Two small additions needed at the gateway layer to reach the already-existing
repository methods: `OperatorGateway.findById` and `OperatorGateway.invalidateBackupCodes`.

Proven by new cases in both `apps/server/test/operator-auth.spec.ts` (unit, fake gateway: regenerating
invalidates an old code while a fresh one works, accepts either a TOTP or a backup code as the second
factor, refuses a wrong password or wrong second factor leaving the old set intact, and asserts exactly one
audit row) and `apps/server/test/operator-auth.e2e.spec.ts` (HTTP + real database: the full round trip, plus
a wrong-password case and a missing-CSRF-token case).

## 34. `ADM-18`: the break-glass script was correct, but the documented procedure it names didn't exist — found and fixed 2026-10-17

The pass criteria names "the documented break-glass procedure" explicitly. The script itself
(`packages/db/src/reset-operator-2fa.ts`) was real, correct, and already logged to
`control.platform_audit_log` — but no document anywhere under `docs/` told anyone how to actually run it,
who's allowed to, or what happens afterward. An operator genuinely locked out had a working script and no
way to discover it.

**Fixed:** `docs/RUNBOOKS.md` (new file) §1 — the trigger condition, who can run it (schema-owner DB access,
never the app's own restricted role), the exact command, what it does in one transaction, how to verify it
worked, the full re-enrollment flow the locked-out operator goes through afterward, and the standing
limitation that the second half of `ADM-18` (a second operator's approval) isn't built yet since `OD-32`
keeps the platform solo-operator for now. Also cross-references `ADM-01`'s new self-service **regenerate**
as the lighter-weight path when the operator still holds one working factor — break-glass is only for both
factors being gone at once.

Docs-only; no code change.

## 35. `DWN-05`: the renewal screen quoted the current plan's price even once a downgrade was scheduled — found and fixed 2026-10-17

`PlanGrid`'s current-plan card always offered "renew" at the tenant's own current (higher) plan's price,
even after a downgrade had been scheduled for that exact period boundary — the screen never checked for a
pending `scheduled_plan_changes` row at all. Worse, `PurchaseService.quote`/`activate` only ever recognized
a renewal as "the tenant's own plan" (`info.planId === payment.planId`); paying for a *different* plan while
still `active` fell into the restart branch (`periodStart = now`), which would have cut the tenant's
already-paid-for remaining days short had anyone worked around the UI gap by quoting the lower plan
directly.

**Fixed:**
- `PurchaseService.quote`/`activate` now also treat the tenant's currently-scheduled downgrade target
  (`DowngradeService.getScheduled`) as "the tenant's own plan" for renewal/period-extension purposes —
  paying for it extends the current period from its real `periodEnd`, not from today, and
  `cancelIfScheduled` (already called at the end of `activate`) then clears the now-redundant scheduled row.
  An unrelated plan with no downgrade scheduled is untouched: still a plain restart, exactly as before.
- `apps/admin`'s `PlanGrid`: once a downgrade is scheduled, "renew" moves to the scheduled target plan's own
  card (its own price, and the backend now treats it as a renewal) instead of staying on the soon-to-be-
  former current plan; that plan's card shows nothing actionable rather than a now-redundant "downgrade"
  offer onto the plan already scheduled.

Proven by two new cases in `apps/server/test/plan-downgrade.e2e.spec.ts`: quoting and paying the scheduled
target extends the period from the real `periodEnd` (not today) and clears the scheduled row; a control
case confirms an unrelated plan with no downgrade scheduled still restarts as a plain purchase, guarding
against the fix accidentally widening past its own scope. Verified the extension behavior would actually
fail without the fix — temporarily disabled the scheduled-target recognition in both `quote` and `activate`,
confirmed the period-extension test failed with the exact symptom (period restarted from today instead of
extending), nothing else broke, then restored and confirmed all 60 relevant tests green again.

The admin-UI change has no automated test — no browser-automation tool exists in this environment
(`KNOWN-GAPS.md` #7) — verified by reading the diff only, consistent with how other frontend-only pieces
of work this session have been handled.

## 36. `BIL-14`/`BIL-15`: no renewal reminders, and a stale wallet quote never expired — found and fixed 2026-10-17

Neither half had any implementation. `BIL-14` (a renewal reminder 7/3/1 days before period end, then daily
during grace) had no candidate query at all — `LifecycleService`'s own lapse-ladder loop only ever iterates
tenants whose period has *already* ended (`findLapsingCandidates`), so a still-`active` tenant approaching
its period end was never looked at. `BIL-15` (an unsubmitted wallet-payment quote expires 24h after it was
quoted) had the `PlanPaymentStatus.Expired` enum value sitting unused in the schema with nothing ever
setting it — a tenant could leave a quoted-but-never-submitted `plan_payments` row `pending` forever.

**Fixed:**
- New `TenantRepository.findUpcomingRenewalCandidates` (still-`active`, `periodEnd` within the next 7 days)
  feeds a new `LifecycleService.runRenewalReminderPass`, called once per tick alongside the existing
  lapse-ladder loop. It sends at most one reminder per threshold (7, then 3, then 1 day out), the same
  audit-log existence check (`summary.day`, a `Set` of already-sent values) `sendDeletionWarningIfDue`
  already uses just counting down instead of up. The "daily during grace" half reuses the lapse-ladder
  loop's own candidates (already iterating `Grace`) via `sendDailyGraceReminderIfDue`, which only checks
  whether the single latest `RenewalReminderSent` entry falls on today's Asia/Dhaka calendar day.
- Email only, never SMS — `sendRenewalReminderNotice` is a new helper, deliberately not the existing
  `sendNotice` every other lifecycle notice uses (which sends both), since `BIL-14` is explicit that this
  reminder is never billed to the tenant as SMS. Push and the in-app banner have no backend state to add
  (banner is computed client-side from `/me`'s own `periodEnd`, same as the existing lapse-state banner) —
  push has no provider anywhere in this codebase yet, the same already-acknowledged gap as `PYG-21`'s own
  day-23 warning; deferred, not silently dropped. The banner's own frontend logic is deferred to a later,
  UI-focused pass, consistent with how this session treats backend/frontend as separate slices.
- `PlanPaymentsRepository.expireStalePending`/`PlanPaymentsService.expireStalePending` flip a `pending` row
  to `expired` once `PENDING_PURCHASE_EXPIRY_MS` (24h) has passed since `quotedAt` — but only when
  `transactionId IS NULL`. A row the tenant already submitted on time is never touched, no matter how long
  the operator takes to review it afterward: the clock is about the tenant's own window to act on a quote,
  not the operator's review speed. Wired into `LifecycleTickWorker`'s existing 5-minute cron as a 4th call,
  after trial conversion, due downgrades and the lifecycle tick.
- `PlanPaymentsService.recordSubmission` now accepts a submission arriving after the sweep already expired
  the row (a late submission), but always routes it to `needs_review`, regardless of amount match — never
  the normal `pending` bucket a timely submission would land in.

Proven by new cases in `apps/server/test/lifecycle.e2e.spec.ts` (BIL-14: each of the 7/3/1 thresholds fires
exactly once with a matching `control.mail_outbox` row and zero `control.sms_outbox` rows, idempotent
against a repeated tick; a `Grace`-state tenant gets exactly one reminder per calendar day, not per tick)
and `apps/server/test/plan-purchase.e2e.spec.ts` (BIL-15: an unsubmitted quote past 24h expires while a
timely submission on the same age is left alone; a late submission after expiry lands in `needs_review`
even with a matching amount; a quote still inside its window is untouched). Verified both would actually
fail without the fix — temporarily disabled `sendPreRenewalReminderIfDue`/`sendDailyGraceReminderIfDue` and
separately the `transactionId IS NULL` guard in `expireStalePending`'s query, confirmed each sabotage
produced the exact expected failing assertion, then restored and confirmed all tests green again.

## 37. `AUTH-21`: no essential-SMS allowance metering existed at all — found and fixed 2026-10-17

Scoped and fixed directly, not from the full audit. `PlanLimits.essential_sms_total`/`essential_sms_monthly`
already existed — schema, admin plan editor, operator overrides — but nothing read or incremented them;
there was no metering mechanism anywhere, confirming `KNOWN-GAPS.md` #18's own note. The requirement itself
was also revised during this fix (see `SRS-detailed.md` `AUTH-21`, amended 2026-10-17): a sign-up code and
the shop-ready SMS (SMS-18) are now both platform cost (excluded); a sign-in code to an *already-existing*
shop counts toward that shop's essential allowance, since the owner could have used their password instead.

**Fixed:**
- New `control.essential_sms_usage` table (migration `0039`), one row per counted SMS, read live via
  `SUM(parts)` rather than a denormalised running counter — no monthly-reset job needed, and SMS volume per
  tenant is small at this platform's declared scale.
- New `countSmsParts` utility (`apps/server/src/modules/shared/messaging/sms-parts.ts`): a reasonable-effort
  GSM-7/UCS-2 segment counter (160/153 chars per part for plain text, 70/67 for Bangla), since the
  requirement names "parts," not a flat per-message count.
- `SigninService.requestCode` now looks up whether the phone already owns a tenant and threads that through
  `OneTimeCodeService.issue`, which records the usage (keyed to that tenant) only for an SMS-channel,
  already-existing-shop sign-in — never for sign-up, a reset code (no password alternative exists), an
  identity-add code, or the email channel (no SMS cost to meter there).
- **Caught and fixed a real regression before it shipped**: the first version put a `suggestPassword` flag
  on the *request*-code response (`POST /auth/phone/code`), which would have broken `AUTH-13`/P1-E10's
  existing guarantee that this response is identical for a known and an unknown phone (a phone-number
  enumeration leak). Moved the flag to the *verify* response instead (`POST /auth/phone/verify`) — safe,
  since by then the caller has already proved they hold the phone, the same reasoning
  `SignedInSession.open()`'s own `next` step already uses to reveal account state.
- New `GET /balance/essential-sms` (on `BalanceController`), returning monthly/lifetime usage against the
  plan's own limits (`null` = unlimited, PLN-19's convention).
- Enforcement (refusing/charging once the allowance is exceeded) is explicitly out of scope — the
  requirement's own pass criteria only tests that the counter moves correctly, and that remains
  `KNOWN-GAPS.md` #14/#18's separate, still-unbuilt territory. The admin-dashboard UI nudge ("use your
  password instead") is also deferred — the backend contract (`suggestPassword`) is ready, no UI consumes
  it yet.

Proven by `apps/server/test/sms-parts.spec.ts` (the segment-counting math in isolation), a new
`AUTH-21: essential-SMS allowance usage for a sign-in code` block in `apps/server/test/one-time-code.spec.ts`
(white-box: counts only with a tenant id, never for Reset or the email channel, and — critically — asserts
the request-code response is byte-identical whether or not a tenant id is passed), and
`apps/server/test/essential-sms-usage.e2e.spec.ts` (full HTTP: sign-up and shop-ready don't count, a
sign-in code to an existing shop does and the verify response carries the suggestion, usage never leaks
across tenants). Verified the core recording logic would actually fail without the fix — temporarily
disabled the existing-tenant lookup and the `suggestPassword` computation, confirmed exactly the two tests
depending on them failed with the expected symptom, nothing else broke, restored, confirmed all 83 relevant
tests green.

## 38. `STF-11`: the Staff and Roles screens showed Add/Edit/Delete to a `staff:read`-only viewer — found and fixed 2026-10-17

`STF-11`'s own pass criteria has two halves: "a user without a permission receives 403 by API" (already true
— every write route on both screens is `@RequirePermission(Permission.StaffManage)`) "and does not see the
control in the UI" (not true until this fix). Both screens' nav entries are gated on `Permission.StaffRead`
alone (`nav-items.ts`'s own comment: "Staff and Roles both gate on StaffRead"), but nothing on the frontend
checked `StaffManage` — a `staff:read`-only staff member could open either screen and see fully clickable
Add/Edit/Delete controls that would 403 the instant they were used.

**Fixed:**
- New `apps/admin/src/permissions/has-permission.ts` — the one place "does this viewer hold permission X" is
  decided (owner implicitly holds everything, per D32; a staff member needs it in their own `permissions`
  list; defaults to `false` while `/me` hasn't resolved yet). `nav-items.ts`'s `visibleNavItems` refactored to
  call through it instead of duplicating the same owner-or-permission-list check a third time (one definition
  per concept) — behavior-preserving, confirmed against every existing case in `nav-items.test.ts`.
- `views/staff/index.tsx`/`staff-list.tsx` and `views/roles/index.tsx`/`role-list.tsx`: each container computes
  `canManage = hasPermission(useMe().data, Permission.StaffManage)`, hides its own "Add" button when false,
  and passes `canManage` down to the list component, which now hides Edit (Staff) and Edit+Delete (Roles) per
  row — both the mobile-card and desktop-table JSX blocks in each list file had the same unconditional button,
  so both needed the fix, not just one. Hidden by default while `/me` is still loading (same safer-default
  `visibleNavItems` already uses), which is a real, reachable case here too — `dashboard-shell.tsx` renders
  the route view unconditionally even before `/me` resolves, so a hard refresh landing directly on
  `/dashboard/staff` or `/dashboard/roles` genuinely hits this path.
- Audited every other screen for the same `*Read`-gates-nav/`*Manage`-gates-writes split. Found two more with
  the identical gap — **not fixed here, deliberately out of scope**: Balance (`TopUpForm` in
  `balance/index.tsx` is 100% mutation UI behind `BalanceManage`) and Billing (`PaymentsManage` guards every
  purchase/upgrade/downgrade/cancel action across several files: `index.tsx`, `PaymentPanel`, `DowngradePanel`,
  `PlanGrid`, `ScheduledDowngradeBanner`). Both would reuse the same `hasPermission` helper; flagged as their
  own follow-up rather than tripling this fix's diff. Shop-settings (one permission gates both read and
  write) and Activity (`AuditRead` has no `Manage` counterpart at all) have no instance of this bug.

Proven by a new `apps/admin/src/permissions/has-permission.test.ts` (the one genuinely pure-function piece of
this fix: owner bypass, grants when held, denies when absent, denies by default before `/me` resolves) and
the existing `nav-items.test.ts` staying green after the refactor. The JSX conditionals themselves have no
automated coverage — no React-component-test infrastructure exists anywhere in `apps/admin` (zero `.test.tsx`
files, no browser-automation tool in this environment) — verified by reading the diff only, consistent with
how every other admin-UI-only change this session has been handled.

## 39. `AUTH-18`: the reset-code screen's resend button used the entry form's 2-minute cooldown, not AUTH-07's 60-second one — found and fixed 2026-10-17

`AUTH-18` sets two different cooldowns on purpose: the forgot-password entry form itself is limited to one
request per 2 minutes per account (a silent no-op on a repeat, to blunt blind SMS-bombing of a form reachable
by anyone who knows a phone number), but the *resend button* on the already-displayed reset-code screen is
supposed to follow AUTH-07's faster, standard 60-second/5-per-hour limits instead — the same limits the
sign-in flow's own resend already uses. Only one backend route (`POST /auth/forgot-password`) and one
frontend hook (`useRequestPasswordReset`) existed, used for both actions, so the resend button was bound to
the entry form's own 2-minute cooldown the whole time: clicking it between 60 and 120 seconds after the last
code returned 200 but silently sent nothing, with the UI's own countdown reset as if it had.

**Fixed:**
- `ForgotPasswordService` gained `resend(phone)`, calling the same `requestFor` helper `request(phone)` uses
  but with `RESEND_COOLDOWN_MS` (60s) instead of the default `RESET_COOLDOWN_MS` (120s) — `requestFor` itself
  now takes the cooldown as a parameter rather than hardcoding it, and its own reply's `resendAfterSeconds`
  reflects whichever cooldown was actually applied. Still enumeration-safe (AUTH-17): the same silent-swallow
  and the same generic reply regardless of account existence, for either route.
- New `POST /auth/forgot-password/resend` route, and a new `useResendPasswordReset` hook in `apps/admin`,
  wired to the reset-code screen's own "Resend" button in place of the old, reused `useRequestPasswordReset`.
  The entry screen (`views/forgot-password/index.tsx`) is untouched — it still calls the original route with
  the original 2-minute cooldown.

Proven by two new cases in `apps/server/test/password.e2e.spec.ts`: a resend 70 seconds after the last code
(inside the entry form's own 2-minute window, but past AUTH-07's 60-second one) sends a real second SMS and
reports `resendAfterSeconds: 60`; the resend route still enforces its own 60-second cooldown when called too
soon, with the same AUTH-17-identical silent reply for a known and an unknown phone. Verified the fix would
actually fail without it — temporarily pointed `resend()` back at `RESET_COOLDOWN_MS`, confirmed the
70-second case failed with the exact expected symptom (no second SMS sent), then restored and confirmed all
15 relevant tests green again.

## 40. `UPG-13`: an upgrade cancelling a scheduled downgrade left no audit trail, and left a pending cancellation untouched — found and fixed 2026-10-17

`UPG-13` requires "a scheduled downgrade or cancellation shall be cancelled by an upgrade," with the pass
criteria "the banner disappears; audit shows the cancellation." The downgrade half was half-built:
`DowngradeService.cancelIfScheduled` (called from both `UpgradeService.activate` and `PurchaseService`'s own
DWN-05 renewal-onto-the-scheduled-target path) deleted the row but wrote no audit entry at all — unlike the
owner's own manual `cancel()` button, which does. The "or cancellation" half had no implementation
whatsoever: a pending `cancelledAt` (the owner's own "don't renew" intent, `LIF-01`) was never cleared by an
upgrade, which is a real functional bug beyond the missing audit trail — `LifecycleService`'s own
auto-renewal check (`BIL-17`) refuses to renew a tenant with `cancelledAt` set regardless of the auto-renew
toggle, so an upgraded tenant would silently fail to auto-renew at the *new* period's end over a stale flag
from before they paid to continue.

**Fixed:**
- `cancelIfScheduled` now looks up the existing row before deleting it (so it's a true no-op, no spurious
  entry, when nothing was scheduled) and records `AuditAction.DowngradeCancelled` in the caller's own
  transaction — the same action the manual button uses, since it's the same event from the log's
  perspective.
- `UpgradeService.activate` now also clears `cancelledAt` when one is pending, recording
  `AuditAction.SubscriptionCancellationUndone` in the same transaction as the plan assignment.
- Frontend cache invalidation: `useConfirmUpgrade` only invalidated `/me`'s own cache, never the scheduled-
  downgrade banner's (`SCHEDULED_DOWNGRADE_QUERY_KEY`) — so the banner kept showing the now-cancelled
  schedule until something else happened to refetch it. Fixed there, and in `useConfirmPurchase` too, since
  a plain renewal onto the scheduled target (`DWN-05`) clears the same row through the same shared method
  and had the identical stale-banner gap.
- The "or cancellation" half has no frontend banner to invalidate — no cancellation-status UI exists in
  `apps/admin` at all (`useCancelSubscription`/`useUndoCancellation` are fire-and-forget success-toasts,
  per that file's own note that no read route existed; `GET /billing/cancellation` does exist server-side,
  just unconsumed). Out of scope here: building that UI is a separate, standalone piece of work, not an
  upgrade-specific gap.

Proven by new cases in `apps/server/test/plan-downgrade.e2e.spec.ts`'s existing `UPG-13` block: the
downgrade-cancel case now also asserts the audit entry; a new case asserts an upgrade clears a pending
`cancelledAt` and audits it; a new no-op case asserts neither audit action appears when nothing was
scheduled or cancelled. Verified both fixes would actually fail without them — temporarily disabled the
audit write in `cancelIfScheduled` and the cancellation-clearing block in `activate`, confirmed each
sabotage produced the exact expected failing assertion, then restored and confirmed all 45 relevant tests
green again. The frontend cache-invalidation fix has no automated coverage (no browser-automation tool in
this environment); verified by reading the diff only.

## 41. `PYG-21`: the day-23 inactivity warning's dedup wasn't scoped to the current idle period — found and fixed 2026-10-17

`PYG-21` requires the day-23 warning to be sent "exactly once per idle period," and its own pass criteria is
explicit that a qualifying activity "restarts the clock." The dedup check in `runPaygInactivityPass`
(`lifecycle.service.ts`) asked only "has a `payg_inactivity` warning ever been sent for this tenant" — with
no lower bound on *when*. Unlike the subscription lapse ladder (where renewing moves the tenant out of
`active`/`grace`/etc. entirely, so a stale warning check never resurfaces), a pay-as-you-go tenant stays in
`pay_as_you_go` the whole time; a qualifying activity only moves `last_activity_at` forward. So a tenant
warned once, then reset by a top-up, then idle again long enough to cross day 23 a *second* time, would
never get the second warning — the first one, from the previous idle period, permanently suppressed every
later one.

**Fixed:** the dedup now also requires the matching audit entry's own `createdAt` to be no older than the
current idle streak's start (`lastActivityAt`, the same field the idle-day count itself is measured from) —
a warning from before the last reset no longer counts.

Proven by a new case in `apps/server/test/lifecycle.e2e.spec.ts`'s `PYG-21` block: a tenant warned once,
then reset by a (simulated) qualifying activity, then idle again past day 23 a second time, gets a second,
independent warning rather than being silently suppressed by the first. Verified the fix would actually
fail without it — temporarily dropped the new `createdAt` bound, confirmed the new case failed with the
exact expected symptom (the second warning never sent), then restored and confirmed all 23 relevant tests
green again.

## 42. `PLN-11`: a per-tenant limit override existed only in the operator's own CRUD screen, never read by anything that enforces or displays a limit — found and fixed 2026-10-17

`PLN-11` requires "the override applies over the snapshot" — but `control.plan_limit_overrides` (schema,
`PlanLimitOverridesService.set`/`listForTenant`/`remove`, the operator's own `/operator/tenants/:id/limit-
overrides` CRUD route) had exactly one consumer anywhere in the codebase: that same CRUD controller. An
operator could set, list and remove an override, each step correctly audited — but no enforcement path
(seats) or display path (the essential-SMS allowance, `PLN-11`'s own named example) ever read it. Setting
"free essential SMS" for a tenant did nothing beyond the operator's own screen; a seat-limit override had no
effect on whether `POST /staff` actually refused the next hire.

**Fixed:** new `PlanLimitOverridesService.effectiveLimits(tenantId, snapshot)` merges a tenant's overrides
over a given plan-limits snapshot (override wins per key; everything else passes through unchanged). Wired
into the two real consumers that exist today:
- `StaffController`'s own `shopOf()` helper (used by every route on that controller, so `POST /staff`'s seat
  check and `GET /staff`'s own seats-used/total display both pick it up for free).
- `BalanceController.essentialSms()` (`GET /balance/essential-sms`), so the displayed `totalLimit`/
  `monthlyLimit` reflect an override instead of the raw plan snapshot.

Not wired into `DowngradeService`'s own seat-overage preview/apply (which reads a *different* plan's raw
`limits`, not the tenant's current snapshot, for a hypothetical "what if" check) or into
`activity_retention_days` (a retention period, not read through any per-request guard the way seats/SMS
are) — left as-is, deliberately out of scope rather than guessed at. Every other limit key
(`products`, `orders_*`, `storage_mb`, `bandwidth_gb`, `paired_devices`) has no enforcement consumer at all
yet (Phase 3/4 territory), so there is nothing today for an override on those keys to actually affect either.

Proven by two new cases: `apps/server/test/staff.e2e.spec.ts` (an override raises the Trial plan's own
1-seat cap to 3, and the override's own ceiling is still enforced past that) and
`apps/server/test/essential-sms-usage.e2e.spec.ts` (an override sets `essential_sms_total` to a number and
`essential_sms_monthly` to unlimited, both reflected exactly in the `GET /balance/essential-sms` response).
Verified both would actually fail without the fix — temporarily made `effectiveLimits` a no-op passthrough,
confirmed each new case failed with the exact expected symptom (the plan's own default value, not the
override, winning), then restored and confirmed all 56 relevant tests green again.

## 43. `LIF-26`: a stage-length setting change retroactively moved an already-lapsed tenant — found and fixed 2026-10-17

`LIF-26` requires that "a change shall apply only to subscription periods that end after the change, and a
tenant already lapsed shall keep the schedule it started with." `LifecycleService.runTick` read the grace/
read-only/locked/archived stage lengths once per tick from the live `platform_settings` and applied that
same set to every lapsing tenant, with no per-tenant record of what schedule a tenant's own lapse actually
started under. An operator widening or shortening a stage length retroactively re-evaluated every tenant
already partway through the lapse ladder against the new numbers — the exact scenario `LIF-26`'s own pass
criteria names (grace changing from 3 to 5 days on 25 Sep must not move a tenant whose period ended 23 Sep).

**Fixed:** new `control.tenants.lapse_schedule_snapshot` (jsonb), frozen the first tick a tenant is found
lapsing (the same tick its deletion-day check and state derivation also switch from the live settings to
this per-tenant copy) and cleared back to `null` whenever the tenant returns to `active` (`applyPlanAssignment`),
so its *next* lapse snapshots whatever is current at that later moment instead of reusing a stale copy.

Proven by two new cases in `apps/server/test/lifecycle.e2e.spec.ts`'s new `LIF-26` block: widening grace
from 3 to 10 days mid-lapse still moves an already-lapsed tenant into `read_only` on schedule, while a
different tenant lapsing for the first time *after* the change correctly gets the new, wider grace; and a
tenant that's restored and later lapses again picks up whatever setting is current at that second lapse,
not the one frozen during its first. Verified both would actually fail without the fix — temporarily made
the per-tenant schedule fall through to the live settings unconditionally, and separately removed the
clear-on-restore write, confirmed each sabotage produced the exact expected failing assertion, then
restored and confirmed all 72 relevant tests green again.

## 44. `PLN-05`: the purchase snapshot omitted the plan's version and feature switches — found and fixed 2026-10-17

`PLN-05` requires "every purchase shall store a snapshot: plan ID and version, all limits and features,
price paid, billing period, start and end dates." Price paid, billing period and start/end dates were
already correctly recorded (`control.invoices`, `tenants.period_start`/`period_end`), but the plan's own
half of that snapshot — `control.tenants.plan_snapshot` — only ever carried `limits`. The plan's `version`
and `features` (`control.plans.version`/`features`, both already columns on the live plan row) were never
frozen anywhere. A tenant's own historical record of "what I actually bought" would silently drift if the
operator later edited the plan's version or feature switches, since nothing captured them at purchase time
in the first place.

**Fixed:** two new columns, `control.tenants.plan_version_snapshot`/`feature_snapshot`, written by
`applyPlanAssignment` alongside the existing `plan_snapshot` — at every one of its five call sites
(`PurchaseService.activate`, `UpgradeService.activate`, `DowngradeService.apply`,
`PlanAssignmentService.assign`, `TrialLifecycleService.convertExpiredTrials`), each of which already had
the full plan row in scope. `TenantStore.findPayAsYouGoPlan` widened to also return `version`/`features`
(it previously selected only `id`/`limits`) so the trial-conversion call site has them to pass through.
Deliberately not touched: the initial trial sign-up (`insertTenant`) — `PLN-05` says "every *purchase*,"
and starting a free trial isn't one.

Proven by a new case in `apps/server/test/plan-purchase.e2e.spec.ts`: a purchase freezes the plan's then-
current version and features onto the tenant row, and editing the live plan afterward (a new version, a
feature switched on) leaves that already-recorded snapshot untouched. Verified the fix would actually fail
without it — temporarily removed the two new field writes from `applyPlanAssignment`, confirmed the new
case failed with the exact expected symptom (both fields staying `null`), then restored and confirmed all
64 relevant tests green again.

## 45. `RAT-14`: the tenant's own extra-delivery-charge-per-kg rate had no API endpoint at all — found and fixed 2026-10-17

`RAT-14` is the one rate (of RAT-01 to RAT-14) that's per-tenant rather than platform-wide — the shop's own
owner sets it, not an operator. `tenant.shop_settings.extra_delivery_charge_per_kg` and its full
repository/store/adapter stack already existed (`ShopSettingsStore`, registered in `BalanceModule` under
`SHOP_SETTINGS_STORE`), but nothing ever injected that token — no service method, no controller route. The
operator's own rate editor (`OperatorRatesController`) already carried a comment flagging the gap
explicitly: "RAT-01 to RAT-14 (except RAT-14 itself, which is per-tenant)."

**Fixed:** a new `ShopDeliveryRateService` (in the `balance` module, exported alongside `RateService`)
wraps the existing store with `get`/`set`. Folded into the existing `/shop-settings` `GET`/`PATCH` routes
(`TEN-30`'s own contact-details endpoint) rather than a new controller — one combined "shop settings" shape
over two different tables, the service layer hiding the split. Validation (non-negative, at most two
decimals) extracted into a new shared `nonNegativeMoneyField` in `@lytronix/validators`'s common module,
reused by the platform rate-update schema too rather than duplicating the same zod chain a second time.

Proven by new cases in `apps/server/test/shop-settings.e2e.spec.ts`: defaults to `0.00` for a tenant that's
never set it; a `PATCH` sets it (formatted to two decimals) without disturbing the contact fields; omitting
it leaves the stored value untouched; a negative value or one with more than two decimals is refused with
the stored value unchanged; one shop's rate never leaks into another's. Verified the fix would actually
fail without it — temporarily removed the actual write from `ShopDeliveryRateService.set`, confirmed the
three dependent cases failed with the exact expected symptom (the value never actually changing), then
restored and confirmed all 25 relevant tests green again.

## 46. `BIL-02`/`BAL-03`: no "platform wallet number" concept existed anywhere — found and fixed 2026-10-17

Both requirements name the same missing concept from two call sites: `BIL-02` ("payment methods for a plan
shall be the platform's active wallet numbers that the operator has enabled, and the tenant's balance") and
`BAL-03` ("a top-up shall be paid to the platform's wallet number through the hosted payment page"). Neither
existed. The practical symptom: the admin's own top-up form and purchase/upgrade payment panel both already
asked the tenant for a transaction ID and sender number, but never told them *where* to actually send the
money first — `payment-panel.tsx` even carried its own long-standing comment naming `BIL-02/08/16` without
the gap ever being closed. Not `WAL-*` (Phase 5): that is a tenant's own wallet accounts for receiving
payments *from* its shoppers (money flows shopper → tenant); this is the platform's own wallet number(s) a
*tenant* pays *into* (money flows tenant → platform) — zero overlap, zero dependency on gateways or orders.

**Fixed:** a new `control.platform_wallets` table (platform-wide, independent rows, no "one active per
provider" rule — that's `WAL-03`'s own nuance, not named here), a `PlatformWalletsService` in the `balance`
module (each mutation platform-audited via new `PlatformAuditAction.PlatformWallet{Added,Updated,Removed}`
entries), an `OperatorPlatformWalletsController` for CRUD, and a new tenant-facing `GET /platform-wallets`
(enabled-only). That last route deliberately carries no `PermissionGuard`/`RequirePermission` — gating it
behind either `BalanceManage` or `PaymentsManage` specifically would block a staff member who legitimately
holds only the other one from seeing where to send money for their own allowed action, so it matches the
`GET /me`-style precedent (`IdentitiesController`, `DataExportController`): a signed-in dashboard session is
enough. It also carries `suspendedOwner: true` (`LIF-24`), the same carve-out `balance.controller.ts`'s own
top-up/quote and top-up/confirm routes already have, since this is exactly the data those routes need to be
useful while suspended. On the frontend, a new shared `PlatformWalletList` component renders the enabled
numbers just above the transaction-id/sender-number fields in both `TopUpForm` and `PaymentPanel`.

Proven by new cases in `apps/server/test/platform-wallets.e2e.spec.ts`: an operator can add/update/remove a
wallet, each step audited; updating an unknown id answers `not_found`; the operator routes refuse an
unauthenticated caller; the tenant-facing route is reachable by a staff member holding zero permissions and
returns only enabled wallets, a disabled one never appearing. Verified the fix would actually fail without
it — temporarily made `PlatformWalletsRepository.list` ignore its own `enabledOnly` argument, confirmed the
"only enabled wallets" case failed with the exact expected symptom (the disabled wallet leaking through),
then restored and confirmed all five cases green again.

## 47. `AUTH-09`: free-trial creation had no device, IP or identity limit at all — found and fixed 2026-10-17

`AUTH-09` ("free trials shall be limited to [N] per verified identity and per device or IP within [M]
days") had zero implementation anywhere in the codebase, found via a dedicated audit of every M-priority
requirement across Phase 1 and Phase 2: nothing in `ShopCreationService.createShop` (the single call site
for trial-shop creation) checked trial count, device, or IP; zero test referenced it; `PHASE-1-PLAN.md`'s
own slice 4 claimed it delivered, with no deferral anywhere. The practical symptom: a subscriber could
create a trial shop, let it lapse or get deleted, and immediately create another on the same identity or
the same network, indefinitely.

Two design decisions, made explicitly this session, change the SRS's own bracketed values: the per-identity
and per-IP caps are now `[1]` (not `[2]`), the window is `[90]` days (not `[30]`), and "device" is IP only —
there is no device-fingerprinting mechanism anywhere in this codebase (confirmed against the only existing
precedent, `SUP-08`'s `SignupRateLimiter`, which is IP-only too). Choosing a per-IP cap of 1 is a deliberate
tightening of `OD-53`'s "up to three tenants per person, one per channel" allowance — in practice it now
requires each tenant's trial to come from a different IP within the window, since the per-IP check can't
distinguish a second legitimate channel from abuse. `SRS-detailed.md`'s `AUTH-09` and `OD-53` entries were
both updated to describe this consequence explicitly, not just the fix.

**Fixed:** a new `control.trial_creations` table (one row per trial actually created, by verified identity
and client IP) backs a new `TrialLimiter` service, hooked into `ShopCreationService.createShop` inside its
existing transaction — tx-joined, unlike the sibling `SignupRateLimiter`, so a rolled-back attempt (e.g. an
address-slug collision) never consumes a quota slot. The three values are environment-variable-configurable
with a `NODE_ENV`-aware default (strict in production, permissive elsewhere) — the exact `SUP-08` pattern —
chosen specifically because nearly every existing e2e spec calls `POST /shops` more than once from the same
loopback IP; this avoided touching any of those existing test files.

Proven by a new `apps/server/test/trial-limit.e2e.spec.ts`: an identity with a seeded prior trial is refused
even though it owns no tenant yet (the exact delete-and-retry loophole this closes); two different fresh
identities each succeed once; a third fresh identity is refused once the shared IP reaches its own cap; a
refused attempt never records (the blocked identity's own count stays at 1, not 2). Verified the fix would
actually fail without it — temporarily short-circuited `TrialLimiter.refuseIfTooMany` to a no-op, confirmed
the identity-cap case failed with the exact expected symptom (201 instead of 429), then restored and
reconfirmed green. Confirmed the full existing e2e suite stays green with zero other file changes needed.

## 48. `BAL-13`: the low-balance notice had zero test coverage — found and fixed 2026-10-17

Found via this session's own follow-up audit of every M-priority requirement across Phase 1 and Phase 2.
Unlike most entries in this list, `BAL-13` was never missing an implementation — `BalanceService`'s private
`checkLowBalanceCrossing` (called from the one place every balance change happens, `applyDelta`) and the
`ConsoleLowBalanceNotifier` stub (the same D6 stub-provider precedent as SMS/mail before a real provider
existed) were both already correctly built. Nothing anywhere tested the "once per crossing" threshold logic
at 50 TK and at 0, so a regression here could have shipped silently.

**Fixed:** no code change — a new `LowBalanceCapture` test double (`apps/server/test/support/`, same shape
as the existing `SmsCapture`/`MailCapture`) overrides `LOW_BALANCE_NOTIFIER` in `balance-ledger.e2e.spec.ts`,
and a new case there drives a tenant's balance down through both thresholds in sequence (60 → 45 → 5 → -5 →
-10 TK), asserting a notice fires exactly once at each crossing, never again while already past it, and
never through the SMS provider.

Verified the fix would actually fail without it — temporarily short-circuited `checkLowBalanceCrossing`'s
loop condition to `false`, confirmed the new case failed with the exact expected symptom (an empty notice
list), then restored and reconfirmed all 14 tests in the file green again.

**Superseded 2026-10-18 (#60):** the stub never reached the owner, and reaching exactly 0 never counted.

## 49. `PLN-04`: "operator-only plan edits" had zero test coverage — found and fixed 2026-10-17

Found via this session's own follow-up audit of every M-priority requirement across Phase 1 and Phase 2.
Like `BAL-13`, this was never a missing implementation — `OperatorSessionGuard` resolves a cookie named
specifically `lytronix_operator_session`; a tenant/owner session cookie (a structurally different name) can
never satisfy it, so a tenant credential genuinely cannot reach any `/operator/plans/*` route. But nothing
tested that rejection: every existing case in `plan-catalogue.e2e.spec.ts` only ever used a freshly-enrolled
operator session, and `OperatorSessionGuard` wasn't referenced from any test file at all.

**Fixed:** no code change — a new case in `plan-catalogue.e2e.spec.ts` (with a new `ownerHeaders()` helper,
the first tenant sign-up this file needed) sends a signed-in tenant owner's session to `POST`, `PATCH` and
`DELETE /operator/plans`, asserting each is refused and the plan itself is untouched. One note worth
recording: the refusal is `unauthenticated` (401), not literally `forbidden` (403) as the SRS's pass
criteria colloquially puts it — the operator guard has no visibility into a tenant session at all, the same
shape as the `not_found`-for-invisible-vs-`forbidden`-for-visible-but-disallowed distinction this codebase
already draws elsewhere (Phase 1 slice 3). The requirement itself ("only operators shall edit plans") holds
exactly as stated; only the pass criteria's literal word choice differs from the HTTP status code.

Verified the fix would actually fail without it — temporarily made `OperatorSessionGuard` skip its own
missing-session check, confirmed the new case failed with the exact expected symptom (a 500 instead of a
401, since the guard then crashed further down trying to CSRF-check a session that doesn't exist), then
restored and reconfirmed all 13 tests in the file green again.

## 50. `PHASE-2-PLAN` exit criterion 3: `balance_amount`'s re-derivability was never independently proven — found and fixed 2026-10-17

Found while checking all six of Phase 2's own exit criteria directly, not just criterion 1 — after `BAL-13`
and `PLN-04` closed the only two open M-requirement gaps, the user asked whether Phase 2 could be closed.
Criterion 3 reads: "...`control.tenants.balance_amount` is always re-derivable as the sum of its own
tenant's ledger rows." The append-only trigger was already tested (`BAL-02, DAT-10`), but every existing
test only ever spot-checked the stored amount after one specific operation — never the general invariant
that the two independently computed totals (the stored column, and a fresh `SUM()` of the ledger) can
never drift apart.

**Fixed:** no code change — a new case in `balance-ledger.e2e.spec.ts` drives a tenant through a credit,
two charges (one of them overdrafting) and another credit, asserting after every single step that
`BalanceService.current()`'s stored amount equals an independently queried `SUM(amount)` over
`tenant.balance_ledger`, not just at the end.

Verified the fix would actually fail without it — temporarily made `applyDelta` write a value 1 paisa off
from the ledger's own recorded amount, confirmed the new case failed with the exact expected symptom (a
one-paisa mismatch), then restored and reconfirmed all 15 tests in the file green again.

## 51. `PHASE-2-PLAN` exit criterion 5: the single combined lifecycle-cycle test didn't exist — found and fixed 2026-10-17

Found the same way as #50. Criterion 5 (test id `P2-E32` in `PHASE-2-TEST-PLAN.md`) names a specific,
literal bar: "the full cycle... passes end to end against a test clock: `BIL-11` (purchase after lapse) →
`UPG-09` (upgrade) → `LIF-02` (non-renewal → grace) → `LIF-19` (day-60 deletion) — one tenant, one test, no
manual steps." Each of the four pieces was already individually tested and passing — `BIL-11` in
`plan-purchase.e2e.spec.ts`, `UPG-09` in `plan-upgrade.e2e.spec.ts`, `LIF-02`/`LIF-19` in
`lifecycle.e2e.spec.ts` — but always separately, different files, different tenants. The one test this
criterion explicitly asks for, proving the four transitions also compose correctly in sequence for the
same tenant, never existed.

**Fixed:** a new `apps/server/test/lifecycle-cycle.e2e.spec.ts`, white-box (direct service calls, the same
pattern the three source files already use), walking one tenant through all four transitions by
backdating `control.tenants.period_end` and calling `LifecycleService.runTick`/`PurchaseService`/
`UpgradeService` directly — no real waiting, no manual step at any point, including the final no-op tick
confirming the deletion doesn't need one either.

Verified the fix would actually fail without it — temporarily disabled `LifecycleService`'s own
day-60-deletion guard, confirmed the new test failed with the exact expected symptom (the tenant stuck at
`archived` instead of reaching `deleted`), then restored and reconfirmed green, along with re-running
`lifecycle.e2e.spec.ts`, `plan-purchase.e2e.spec.ts` and `plan-upgrade.e2e.spec.ts` individually (57 tests
across the three) to confirm the shared `LifecycleService` edit left nothing else broken.

## 52. `PYG-21`: the idle clock counted from the shop's creation, so a trial was archived the moment it ended — found and fixed 2026-10-18

Found while walking through what a returning owner sees. `LifecycleService.runPaygInactivityPass` measured
idleness from `last_activity_at ?? created_at`. A trial that ended with no qualifying activity became
pay-as-you-go (`TRL-07`) already 30 days "idle" -- counted from the shop's creation -- and was archived on
the next tick, with no day-23 warning. `PYG-21` says the clock starts when the tenant became pay-as-you-go.

**Fixed:** the clock now runs from the later of `last_activity_at` and `period_start`, which the trial
conversion sets to the moment of conversion; `created_at` is only the fallback for a row with neither. An
activity during the trial (a top-up) no longer counts against the pay-as-you-go clock either.

## 53. `LIF-18`: an idle pay-as-you-go shop was deleted without the day-45 and day-57 warnings — found and fixed 2026-10-18

Found in the same walk-through. The deletion warnings only ran in the lapse ladder, which reads
`period_end`; a pay-as-you-go shop archived for inactivity has none, so its archived pass deleted it at day
60 without either warning, and no SMS or email ever said so.

**Fixed:** the archived pay-as-you-go pass now sends the same warnings 45 and 57 days after the archival,
counting only warnings sent since that archival, and deletes at 60.

## 54. `LIF-21`: buying a plan after deletion revived the deleted shop instead of opening a new one — found and fixed 2026-10-18

Found in the same walk-through. Sign-in sent an owner of a deleted shop to `next: purchase`; create-shop
refused them (`ShopAlreadyExists`, since `findOwnedTenant` counted the deleted shop); and a purchase set the
deleted row back to `active` with `deleted_at` still set -- so the lifecycle jobs skipped it, and the
address-release job could later rename the live shop to "Deleted shop …". `LIF-21` promised a new empty
shop. Decided 2026-10-18 (option a): the owner goes back through create-shop.

**Fixed:**
- `findOwnedTenant` ignores deleted shops, so sign-in answers `create-shop` and create-shop proceeds; the
  `purchase` next step is gone, server and dashboard alike.
- `control.tenants.owner_identity_id` is unique among live tenants only (migration `0044`, a partial unique
  index), so the new shop can use the same identity.
- Creating the shop moves each deleted shop's remaining balance into it, with a new `carry_over` ledger entry
  on each side (`BalanceService.carryOverFromDeletedShops`, in the create-shop transaction).
- The owner's invoice list and invoice view include the deleted shops' invoices, marked `earlierShop: true`;
  staff see only the current shop's.

Verified with `returning-owner.e2e.spec.ts` (new) and two new cases in `lifecycle.e2e.spec.ts`, and the
updated deleted-owner case in `dashboard.e2e.spec.ts`. Undoing each fix in turn made exactly its own tests
fail, and the server booted for real (`node dist/main.js`) with the new module wiring.

## 55. `PYG-01`, `PYG-10`, `LIF-15`: a shop on a plan could never choose pay-as-you-go — found and fixed 2026-10-18

Found in the 2026-10-18 audit of Phases 0-2 against `SRS-detailed.md`. The only way onto pay-as-you-go was a
trial running out. A shop on a plan had no way to switch at period end (`PYG-10`), and a lapsed shop could
only be restored by buying a plan, though `LIF-15` also allows choosing pay-as-you-go. The
`pay_as_you_go_switch` kind existed in `scheduled_plan_changes`, but nothing wrote or applied it.

**Fixed:**
- `POST /api/v1/billing/pay-as-you-go` (`DowngradeService.choosePayAsYouGo`). An `active` shop with a running
  period gets the switch scheduled for the period end, replacing any scheduled downgrade
  (`pay_as_you_go_scheduled`). A `grace`, `read_only`, `locked` or `archived` shop, or an `active` one with
  no running period, switches at once: no period, balance unfrozen, cancellation cleared, public side back
  online (`pay_as_you_go_applied`). A trial, a shop already on pay-as-you-go and a deleted shop get
  `409 conflict`.
- The tick's `applyDueChanges` applies a due switch before `runTick`, so neither renewal nor lapse fires
  first. Seats over pay-as-you-go's one are deactivated, and a shorter retention gets its 14-day floor
  and notice, as for a downgrade (`DWN-08`, `DWN-11`).
- `downgrade/cancel` cancels a scheduled switch too (`pay_as_you_go_cancelled`). A purchase, renewal or
  upgrade supersedes it. No renewal reminder (`BIL-14`) goes out while a switch is scheduled.

The dashboard buttons wait for the consolidated UI pass. Verified with new cases in
`plan-downgrade.e2e.spec.ts` and `lifecycle.e2e.spec.ts`.

## 56. `BIL-12`, `BIL-05`: invoices left out most of what they must state, and the owner was never told — found and fixed 2026-10-18

Found in the same audit. An invoice held only its number, amount, credit, term label and limits. Shop and
owner name, plan name and version, period dates, discount and payment reference were all missing. Activation
did not notify the owner (`BIL-05`).

**Fixed:**
- `control.invoices` gains `shop_name`, `owner_name`, `plan_name`, `plan_version`, `period_start`,
  `period_end`, `discount_amount`, `payment_method` and `payment_reference` (migration `0045`), copied when
  the invoice is issued. Invoices from before this migration keep them empty (discount `0`).
- The discount is the saving against the shortest visible priced term at its monthly rate, the figure
  `TRM-12` shows (`BillingTermsService.savingFor`; Starter for 12 months at 4,741 against 449 a month saves
  647.00). For an upgrade it is measured on the full term price, before the credit line.
- `payment_method` is `balance` or `wallet`. For a wallet payment, `payment_reference` is the transaction
  ID the operator verified.
- Purchase, renewal and upgrade share one `PlanInvoicingService`, which issues the invoice and queues an
  SMS and an email to the owner ("Your Starter plan is active until 2027-10-18. Invoice #12, 4741.00 TK.").
  Both go through the platform's lifecycle-notice outbox, never billed to the shop, and both join the
  activation's transaction.
- The invoice response and the data export carry the new fields.

Tax lines still wait for a tax configuration, which does not exist yet. Verified with new cases in
`plan-purchase.e2e.spec.ts`.

## 57. `TEN-26`: "lytro" was not reserved — found and fixed 2026-10-18

Found in the same audit. The reserved list had `lytronix` but not `lytro`, the platform's public name since
the 2026-10-18 rename, so a shop could take `lytro.lytro.app`. Migration `0046` adds it, and `TEN-26` now
names both. Verified in `tenancy.integration.spec.ts`: both are refused with a `-2` suggestion.

## 58. `AUD-08`, `ADM-04`: operator corrections never reached the shop's activity log — found and fixed 2026-10-18

Found in the same audit. A balance adjustment, a limit override and a rejected plan payment were written
only to the platform audit log, so the shop never saw them. Suspension and restore did reach the shop's log,
but with the operator's own id as the actor. The Activity page then showed a blank actor name and exposed
an internal id, against `AUD-08`'s "Platform support", no personal details.

**Fixed:**
- `BalanceService.adjustStandalone`, `PlanLimitOverridesService.set`/`remove` and
  `PaymentQueueService.reject` also write a tenant activity entry (`balance_adjusted`,
  `plan_limit_override_set`, `plan_limit_override_removed`, `plan_payment_rejected`) as `platform_support`.
  Each entry carries the reason or note and is written in the same transaction as the change. All four
  are money-related, so they are kept 24 months (`AUD-07`).
- Every `platform_support` entry is written with no actor id; the platform audit log keeps which operator
  acted. The Activity page always shows a `platform_support` or `system` entry under its fixed name with no
  id, which also covers suspension entries written before this fix.

The `ADM-04` actions not built yet (extending a plan by days, resetting an owner's sign-in, suspending only
the payment page) stay with the operator console in Phase 8. Verified with new cases in
`balance-ledger.e2e.spec.ts` and `plan-purchase.e2e.spec.ts`. Undoing the list change, with an operator
id written again, made the activity case fail.

## 59. `PYG-09`: a pay-as-you-go shop could not be closed, and a suspension never archived one — found and fixed 2026-10-18

Found in the 2026-10-18 audit of Phases 0-2. There was no way for an owner to close a pay-as-you-go shop, and
an operator suspension of one only suspended it, though `PYG-09` says either archives it at once and starts
its 60-day deletion clock. The clock itself could not have counted from a closure anyway: an archived
pay-as-you-go shop's archival date was worked out from its idle clock (`PYG-21`), the only way one could be
archived until now.

**Fixed:**
- `control.tenants.archived_at` (migration `0047`) records when a tenant entered `archived`, and any plan
  or pay-as-you-go assignment clears it. An archived pay-as-you-go shop's day-45 and day-57 warnings and its
  day-60 deletion count from it. A shop archived before the column existed falls back to the idle clock,
  which is how it was archived.
- `POST /api/v1/billing/close` (`LifecycleService.closePayAsYouGo`), owner only: a pay-as-you-go shop is
  archived at once, its balance frozen, `shop_closed` logged, and the owner sent an SMS and an email naming
  the deletion date. Any other state answers `409 conflict`. Choosing pay-as-you-go or buying a plan
  reopens it (`LIF-15`).
- An operator suspension of a pay-as-you-go shop also archives it, at the suspension's own moment. Restoring
  returns it to pay-as-you-go with a fresh idle clock. A shop already archived before the suspension, for
  inactivity or by its owner, stays archived.
- The deletion warning now says the shop can also be kept by choosing pay-as-you-go.

Verified with `shop-close.e2e.spec.ts` (new).

## 60. `BAL-13`: the low-balance notice never reached anyone, and "at 0" never fired — found and fixed 2026-10-18

Found in the same audit. The notifier was still the console stub from #48, so the owner never heard. Separately,
a crossing needed the balance to go below the threshold, and since `BAL-10` stops an ordinary charge at 0,
the "at 0" notice could fire only on an overdraft SMS charge.

**Fixed:**
- `MailLowBalanceNotifier` emails the owner ("Your balance is low" / "Your balance has run out") in the
  transaction of the charge that crossed the threshold, so a charge that fails sends nothing. Never SMS.
- Reaching a threshold from above now counts as crossing it.
- The owner lookup it uses joins the caller's transaction (`StaffService.ownerContactIn`), so a charge holding
  the balance row lock never waits for a second database connection. The plan-active notice (#56) uses it
  too.

**Still open:** the in-app notice is the dashboard's balance banner, built in the UI pass, and push has no
provider yet, as for `BIL-14` and `PYG-21`. An owner with no email on file gets only the banner. Verified
with new cases in `plan-purchase.e2e.spec.ts`; the existing `balance-ledger` cases still pass.

## 61. `LIF-10`, `SMS-04`: an owner's sign-in code to a lapsed shop used up its free SMS — found and fixed 2026-10-18

Found in the same audit. A sign-in code to an existing shop counts toward its free allowance (`AUTH-21`), in
every state. `LIF-10` and `SMS-04` say that in a lapsed shop it is the platform helping the owner back in, and
must not count.

**Fixed:** `SigninService.requestCode` counts the code only when the shop is not in grace, read-only, locked
or archived. Those four states are now one shared list, `LAPSED_TENANT_STATES` in `@lytronix/validators`,
which the pay-as-you-go choice (`LIF-15`) uses too. Verified in `essential-sms-usage.e2e.spec.ts`.

## 62. `UPG-10`, `PYG-19`: the free-SMS month was the calendar month for every shop — found and fixed 2026-10-18

Found in the same audit. The monthly free-SMS count reset on the 1st of each calendar month. It should restart
with each paid period, so an upgrade resets it (`UPG-10`), and for pay-as-you-go it should run in months from
the shop's creation date (`PYG-19`).

**Fixed:** `EssentialSmsUsageService` counts the month from the period's start, or from the creation date for
pay-as-you-go, using a new `monthlyCycleStart` (`common/time.ts`, unit-tested). It counts back correctly from a
period start still in the future, as after an early renewal. Orders, bandwidth, requests and payment sessions
(the rest of `UPG-10`) are not metered yet; they should use the same cycle when they are. Verified in
`time.spec.ts` and `essential-sms-usage.e2e.spec.ts`.

## 63. 2.1, `OD-48`: the pay-as-you-go product fee was 0 TK — found and fixed 2026-10-18

Found in the same audit. Migration `0026` seeded `payg_product_fee` at 0 as a placeholder, while 2.1 and
`OD-48` set it at 10 TK. Migration `0048` sets it to 10 and writes a `rate_history` row. It does this only
while the rate is still the untouched placeholder, never over an operator's edit. No fee is charged yet
(#11). Verified in `trial-lifecycle.e2e.spec.ts`.

## 64. `API-16`, `API-26`, §2.6: validation errors named fields but not what was wrong, and framework errors leaked raw text — found and fixed 2026-10-18

Found in the 2026-10-18 check of validation errors:
- The validation pipe returned only field names, so "Password must be at least 8 characters." never reached a client. Service checks used a second shape (`{ field }`).
- A body that wasn't valid JSON answered the parser's own English text ("Unterminated string in JSON at position 14").
- An unknown route answered "Cannot GET /api/v1/…".
- A body over 100 KB crashed to 500, although `API-26` sets 1 MB and 413.
- The operator payment queue's `kind` filter wasn't validated.

**Fixed:**
- Every refusal about fields is now a `FieldsError`, worded per request by `ApiErrorFilter` into `details.fields: [{ field, problem, message, ... }]`.
  - Format problems are worded by the shared catalogue from #139 (`@lytronix/validators`).
  - Checks only the server can make (address taken, wrong current password, code expired or used, role not in this shop, amount out of range) keep their own message with a stable problem code from `ServerFieldProblemCode`.
  - The 35 service checks that named a field use this shape. Five server messages the shared wording replaces were removed: `ReasonRequired`, `EmailInvalid`, `PhoneInvalid`, `CurrentPasswordRequired` and `AddressFormatInvalid`.
- Some messages now say more:
  - A taken address names the next free one.
  - A wrong code says how many tries are left.
  - An amount out of range gives the range.
- The framework's and the body parser's rejections are worded from the status (400, 404, 413, 415, 429), never from their own text.
- `HttpSetup` (the `/api/v1` prefix and a 1 MB body limit) is shared by `main.ts` and the e2e bootstrap.
- The payment queue's `kind` is validated.
- The server's Bangla now says দোকান for "shop", as the dashboard and Lytronix do, not শপ. (Reversed 2026-10-29 by
  §100: the owner's style guide says শপ.)

**Not done:**
- No 415 for an unsupported content type. The parser ignores such a body, so the request is answered as missing its fields, which is still plain.
- The dashboard does not use the new shape yet. It will be redesigned, and the redesign uses `details.fields` and the shared check.

Verified with `error-messages.e2e.spec.ts` (new) and the updated assertions in `password`, `plan-catalogue`, `response-envelope`, `signup` and `staff`.

## 65. `app.lytro.app` has no Content Security Policy of its own yet — found 2026-10-19, fixed 2026-10-28

`DEPLOYMENT.md` §2 gives each static app its own policy. Slice 0b set the console's (`operator_csp` in
`deploy/Caddyfile`); the dashboard's host still sends none. It waits for Slices 6 and 7, which decide where
shop images load from and where uploads go, so the policy is written once against real origins rather than
loosened later. Planned with Slice 11. The console's policy, and the harness that checked it, are the model:
every screen loaded under the policy with no violation, plus a check that an injected script, a foreign fetch
and framing are refused.

**Fixed (Slice 11.13a, 2026-10-28):**
- **The policy.** `(dashboard_csp)` in `deploy/Caddyfile`, imported by `app.lytro.app`. Everything comes from the
  dashboard's own origin, with these exceptions:
  - a shop's images and video from `MEDIA_PUBLIC_BASE_URL`;
  - uploads to `MEDIA_STORAGE_ENDPOINT` (path-style);
  - Google Fonts, for brand fonts;
  - `blob:` video, for the barcode reader's fallback.
- **Nothing inline.** No inline script or style, no plugin, no framing.
- **A Permissions-Policy** keeps the camera for the dashboard's own pages and turns off the microphone,
  geolocation and payment.
- **The addresses** are the server's own settings, so Caddy reads the same values.
- **The check is committed.** `apps/dashboard/e2e/csp.spec.ts` reads the block from the Caddyfile and sends it
  with every page. It walks every path of the route tree with nothing refused, so new screens join it.
- **It proves the refusals** of an injected script, a foreign fetch, a foreign image and framing. A control shows
  the framing test fails without the policy.
- **Break checks:** ten breaks of the block were each caught.
- **Validated:** `caddy adapt` accepts the file.

## 66. `CCH-02`: an operator's edit to the platform library moves no shop's catalogue version — found 2026-10-19, fixed 2026-10-21

Slice 1b lets the operator rename, re-colour or retire a platform attribute or value (PST-04, ATL-01, ATR-18), and
every shop using it shows the change. `CCH-02` keys each shop's caches on that shop's own
`tenant.catalogue_state.version`, and the operator's write cannot move every shop's version (row-level security
scopes `catalogue_state` to one shop, and one platform edit could touch thousands of shops). Nothing reads the
public catalogue yet, so nothing serves a stale page today. Slice 9, which builds the public catalogue and its
cache keys, must add a platform library version to the key (one row the operator's writes bump), so a platform
edit is visible within `PRD-10`'s window. A shop's own edits already move its version, swatches included.

Fixed in Slice 9a (migration 0068): `control.platform_catalogue_state` holds the platform library's version, bumped in
the same transaction as the operator's rename, re-colour or retirement of a platform attribute or value, and every
public cache key and ETag names it beside the shop's own version. A test edits a platform attribute and sees two
shops' versions change.

## 67. `LIF-19`: the day-60 deletion left Phase 3's catalogue and delivery data in place — found and fixed 2026-10-19

`LifecycleService.deleteIfDue` deleted a lapsed shop's staff and data exports and marked it deleted, as Phases 1
and 2 built it. Phase 3 has since added business data `LIF-19` names: products and their variants, attributes,
categories, size charts, option sets and delivery zones, and the shop's settings row (`tenant.shop_settings`,
holding `RAT-14`'s rate since Phase 2 and `PRD-08`'s default policy since Slice 1c). None of it was deleted at day
60, so a deleted shop's catalogue survived in the database (unreadable to any other shop, behind row-level
security, but present). Found while reading the lifecycle code for Slice 1c.

**Fixed:** `deleteIfDue` now also calls `CatalogueEraser.deleteAllForTenant` (products first, which take their
variants, values, attributes, category links, old slugs, size charts and delivery limits with them; then
categories, the shop's own attribute values and attributes, option sets, the catalogue version, and the settings
row, in one transaction) and then `DeliveryZoneService.deleteAllForTenant` (zones and their areas, after the
products whose limits named them). Platform rows are never touched. Each step is safe to repeat if a tick stops
between them. Proven by a case in `apps/server/test/lifecycle.e2e.spec.ts` that seeds one of everything Phase 3
stores and then checks every tenant-schema table: after day 60 none holds a row of the shop except the balance
ledger (`LIF-20` keeps it) and the activity log (§68). Any table a later slice adds fails that check until its
data is deleted too. Media files (`MED-09`) join the deletion in Slice 6.

## 68. `LIF-19`: a deleted shop's activity log is kept whole — found 2026-10-19, fixed 2026-10-20

`LIF-19` deletes the tenant's activity log "except billing and deletion events". Nothing does that yet: the
day-60 job leaves every entry. The live application cannot do it, since `tenant.activity_log` is insert-only for
every role (migration 0001, `AUD-03`, `DAT-10`); the only deletion is `ActivityLogPurger`
(`packages/db/src/purge-activity-log.ts`), the privileged pipeline step for plan retention (`AUD-06`, `AUD-07`).
Found while fixing §67. The fix belongs in that purger: for a tenant whose `deleted_at` is set, delete every entry
except the billing and deletion events, under the same switched-off trigger and transaction it already uses.

**Fixed 2026-10-20**, as above. The user settled what is kept: the billing events are AUD-07's money-related entries,
and the deletion events (`DELETION_AUDIT_ACTIONS`) are the shop's lifecycle changes, the day-45 and day-57 warnings,
the deletion, the owner closing the shop and the owner's data export. Each stays 24 months from its own date, as a
money entry does; a live shop's retention is unchanged. A deleted shop's log is cleared on the purge job's next run
after day 60, since only that job may delete from the table. LIF-19 carries an "Amended" note. Verified in
`activity.e2e.spec.ts`: a deleted shop and a live one with the same entries, each keeping what it should.

## 69. `BAL-02`, `BAL-11`, `BAL-16`, `ADM-08`: the balance ledger's guarantees rested on application code — found and fixed 2026-10-20

An ACID audit of the balance ledger, made after the stock ledger (Slice 2a) was built with its invariants in the
database. Atomicity and isolation already held: every change locked the tenant row, checked it, wrote the entry
and the new balance in the caller's transaction, and the `BAL-11` test proved concurrent charges apply in turn.
What it found:
- **The balance was not tied to the ledger in the database.** The application role may update every column of
  `control.tenants`, so any code or query could change `balance_amount` without an entry, and nothing checked
  `balance_after`. Only the code path proved "balance = sum of entries".
- **An operator's adjustment wrote its platform audit entry after its transaction committed**, and the payment
  approval and rejection wrote theirs on a separate connection before theirs did. A crash, or a commit that failed,
  could leave an adjustment with no `ADM-08` entry, or an entry for an approval that never happened.
- **An entry's type was free text, and a charge of nothing was accepted** as an empty entry; a negative charge
  failed only as a 500.
- **Units × rate (`BAL-16`) truncated instead of rounding**, and refused a rate as stored (`0.5500`, four decimals);
  the pay-as-you-go fees rounded rates with floating point (`DAT-05`).
- **`TRUNCATE` passed the append-only triggers**, which are row triggers, on the balance ledger, the activity log and
  stock movements (the schema owner only; the application role holds no `TRUNCATE`).
- **Reading the balance took the charge lock** (`SELECT … FOR UPDATE`), so a balance page waited behind charges.
- `BalanceLedgerRepository.sumFor`, meant as the `BAL-02` check, summed with floats and had no caller.

**Fixed** (migration 0055): an entry's insert now locks the tenant row, fills `balance_after` and moves
`balance_amount`, and a trigger refuses any other change to the balance for every role, so `BalanceService` no
longer writes it. The type is the `tenant.ledger_entry_type` enum; a zero amount is refused by a check, and a
charge of nothing or less by `BalanceService.charge`. A pay-as-you-go fee whose rate is 0 writes no entry; the
`ai_reply` and `fraud_check` rates are seeded at 0, so their charges must skip a 0 rate the same way when they are
built. Platform audit entries for adjustments, approvals and rejections join their transaction
(`PlatformAuditService.recordWithin`). Money helpers round half up on exact integers for units × rate, flat rates
and percentages. The three append-only tables refuse `TRUNCATE`. `current()` reads without a lock. `sumFor` is
gone. Proven in `balance-ledger.e2e.spec.ts`, `plan-purchase.e2e.spec.ts`, `trial-lifecycle.e2e.spec.ts` and
`money.spec.ts`, each case broken on purpose and caught. Tests that seeded a balance with `UPDATE` now write an
entry (`seedBalance` in `test/support/database.ts`).

## 70. `ADM-08`: most platform audit entries are written after their action commits — found and fixed 2026-10-20

§69 moved the balance adjustment and the payment approval and rejection into their own transactions. The other
`PlatformAuditService.record` callers still write after the action's transaction has committed: billing terms,
rates, platform wallets, plan assignment, plan-limit overrides, the lifecycle job, the platform library, platform
settings and operator sign-in. A crash between the two leaves the action done with no `ADM-08` entry. None of them
moves money. The fix is the same: open the action's transaction around both and call `recordWithin`. Not
scheduled yet.

**Fixed 2026-10-20.** All sixteen callers now write their entry with `recordWithin` inside the action's transaction
(the operator-sign-in entry above is the backup-code regeneration, the only one that service writes). The rate,
setting and platform-wallet stores gained a `run` and take the transaction on their writes; the preset update joins
the platform library's transaction. Two writes that were never atomic are now: a rate change and its history row,
and a plan assignment, which ran as three transactions (the assignment, the shop's new plan, the shop's activity
entry) before its platform entry. A setting's and a rate's cached value is cleared after the commit, so nothing can
read the old value back into the cache in between. Verified in `platform-audit.e2e.spec.ts`: each action, with its
platform entry refused the way a crash would lose it, leaves nothing behind; with `recordWithin` made to write
outside the action, all nine cases fail.

## 71. `LIF-24`: the operator's shop search read a typed `%` or `_` as a wildcard — found and fixed 2026-10-20

Found while building Phase 3 Slice 4a. The search put the operator's text straight into an `ILIKE` pattern, so
`%` matched every shop and `_` any one character. Nothing leaked (the query is parameterised and operator-only), but
the results were wrong. The search now escapes the text with the shared `escapeLike`, as the product and supplier
searches do, and the category slug lookup does the same for consistency (a slug never holds either character
today). Verified in `lifecycle.e2e.spec.ts`: `0% C` finds only "100% Cotton", and `a_b` only "A_B Traders".

## 72. `PUR-07`: two arrivals typing one new supplier name at once could refuse the second — found and fixed 2026-10-20

Found while building Phase 3 Slice 4b. "Add stock" with a typed supplier name looks for a live supplier of that name,
and adds one if there is none. Two arrivals for different products, typing the same new name at the same moment,
both found none; the second insert then hit the live-name unique index and the arrival was refused, though PUR-07
says a typed name means one supplier. The insert now does nothing on that conflict (the index is the only unique rule
a new supplier can meet), having waited for the first writer, and the second arrival reads back the supplier the
first added. Verified in `purchasing.e2e.spec.ts`: five rounds of two arrivals at once each end with one supplier.

## 73. `ADM-08`: plans, a billing term deleted and plan prices wrote no platform audit entry at all — found and fixed 2026-10-20

Found while fixing §70. Creating, editing and deleting a plan (the `plan_created` and `plan_updated` actions were
defined but never written), deleting a billing term, and setting or removing a plan's price for a term changed the
platform with no record of which operator did it. The operator routes now pass the operator (and their IP) through,
and each change writes its entry in its own transaction: `plan_created`, `plan_updated` (the fields set and the new
version), `plan_deleted`, `billing_term_deleted` (what the term was), `plan_price_set` and `plan_price_removed` (the
price before and after). Verified in `platform-audit.e2e.spec.ts`.

## 74. `INV-16`: the reservation expiry pass opens a transaction for every live shop, every minute — open, found 2026-10-20

Built this way in Phase 3 Slice 5a. Row-level security keeps the application role from reading every shop's
reservations in one query, so the minute pass (`ReservationExpiryService`) lists the shops not deleted and, for each,
opens a transaction that looks for reservations whose time ran out (an index on `expires_at` keeps each look cheap).
That is right at today's scale, but the work grows with the number of shops, not the number of unpaid orders. With a
few thousand shops, keep a small control-schema list of the shops holding an unpaid order (written with the
reservation, cleared when its last one resolves) and visit only those.

## 75. `INV-01`, `INV-05`: two stock writers on one product could deadlock — found and fixed 2026-10-20

Found by Phase 3 Slice 5a's concurrency test. Every stock change share-locks its product row in the movement trigger,
then waits for the variant's level, and the first writer then updates the same product row (its public stock state,
CCH-08). Two writers on one product could each hold the share lock the other's update needed, and Postgres aborted one
of them (`deadlock detected`, a 500). Two orders for the last unit hit it every time; two stock edits on different sizes
of one product could too, whenever both changed the product's state. Every stock writer now locks in one order: its
products first (`FOR NO KEY UPDATE`, in id order: in the ledger, the reservations, stock checks, the daily expiry pass,
and in `lockLevel` itself), then levels in variant order, then reservations, batches and serials. Verified in
`reservations.e2e.spec.ts`: two orders for the last unit give one hold and one conflict, five rounds over; ten orders
for five units give five of each; two orders on different sizes of one product both hold, five rounds over.

## 76. `PLN-19`, `PLN-11`: an operator could not override a limit to unlimited — found and fixed 2026-10-20

Found while building Phase 3 Slice 8. PLN-19 lets any limit be unlimited, written as `null`, and the operator's
override route accepts `null` as the value. The repository passed that `null` straight to the `jsonb` value column,
which stored SQL NULL instead of the JSON value `null`; the column refuses NULL, so the override failed with a server
error and no shop could be given an unlimited limit. The repository now stores the JSON value `null`, which reads back
as `null`, so the override applies as unlimited. Verified in `plan-catalogue.e2e.spec.ts` (an unlimited override set
and listed through the operator route) and `api-keys.e2e.spec.ts` (an unlimited monthly request limit is never
refused).

## 77. `BIL-10`: a renewal test failed in the first hours of a Dhaka day that fell on a month's 31st — found and fixed 2026-10-21

Found while running the full suite for Phase 3 Slice 8, just after midnight in Dhaka. The test renews a period ending
in ten days and expects the new end one month later, but worked that month out in UTC, while the server counts it on
the Asia/Dhaka calendar (TRM-09). Ten days from 00:02 on 21 October, Dhaka time, is 31 October in Dhaka but still
30 October in UTC, so the server's month (to 30 November, the 31st clamped) and the test's (to 30 November in UTC) were
a day apart. The server was right; the test now uses the server's own `addMonths`. It could fail only in the first
six hours of a Dhaka day whose date ten days on is the 31st.

## 78. `MED-07`: R2 cannot stop the processing key deleting media — accepted 2026-10-21, confirmed 2026-10-28

Found while designing Phase 3 Slice 6b. MED-07 wants only the deletion job's key able to delete media. R2's tokens
come only as read, or read and write, per bucket, and Cloudflare does not say that read and write leaves deleting out,
so the processing key, which must write media, can likely delete it too. The code keeps the split: only `MediaDeleter`
deletes, and the processor sends its own leftovers to it. `scripts/media-key-check.ts` shows what each real key may
do; run it once the R2 keys exist and record the answer in RUNBOOKS §2.

Accepted as a risk on 2026-10-21, when Slice 7 was designed: a Worker's R2 binding allows deleting too, so moving the
writes to a Worker would not help. The media Worker itself reads through a read-only token and cannot write. If the key
check shows R2 refuses the processor's delete, this closes; otherwise it stands next to the media-loss entry in the
risk register (SRS.md §17).

**Confirmed 2026-10-28** on the development keys: the processor's key deleted the check's test object. It stays an
accepted risk. The first run also showed the check itself was wrong: it asked R2 whether the deleted object was still
there with a request that answers 404 for a missing object, and stopped on that 404 as a failure instead of reading it
as "gone", at exactly the step that answers this question. It now reads 404 as gone, and tests the deleter every time
rather than only when the processor is refused. Results in RUNBOOKS §2.

## 79. `BND-01`, `BND-02`: how soon Cloudflare's usage data can be read is not measured — open, found 2026-10-21

Found while building Phase 3 Slice 7b. The media Worker writes one Analytics Engine data point per response, and the
server totals each minute a minute after it ends (`SETTLE_MS` in `MediaBandwidth`). Cloudflare publishes no figure for
how soon a point can be queried. A point that arrives later than that is never counted, so a shop is charged a little
less than it sent; nothing is ever counted twice. Measure it on the real account: send requests through the Worker,
then poll the SQL API until they appear. If points ever take longer than about 30 seconds, raise `SETTLE_MS`; each
extra minute there adds a minute to how long an over-limit shop takes to be blocked (BND-02's "about 2 minutes").

## 80. `RED-04`, `RTE-03`: the request counts not yet stored are lost when the server stops — found and fixed 2026-10-21

Found while building Phase 3 Slice 9a. `RequestQuota` stores its counts every minute and once more on shutdown, so
"what is counted here is not lost when the server stops" (RED-04). But that last flush runs in
`onApplicationShutdown`, and `DatabaseService` closes its pool earlier, in `onModuleDestroy`: the flush fails with
"Cannot use a pool after calling end on the pool" and up to a minute of each shop's requests goes uncounted at every
restart or deploy. The fix is ordering alone -- flush before the pool closes (for example, the flush in
`beforeApplicationShutdown` and the pool closed in `onApplicationShutdown`) -- with a test that stops the application
and reads the stored count. Separately, `api-keys.e2e.spec.ts`'s "answers a registered website" test reads a key's
`lastUsedAt` straight after the request, while the write is deliberately not awaited (API-01); under a loaded full run
it can read before the write lands. It passes alone; the test should wait for the write.

Fixed: `DatabaseService` closes its pool in `onApplicationShutdown`, the last step of shutting down, and
`RequestQuota`'s last flush runs in `beforeApplicationShutdown`, after every module has stopped taking work and before
the pool closes. `request-quota-shutdown.e2e.spec.ts` counts requests, stops the application and finds them stored.
The `lastUsedAt` check now waits for the write (`expect.poll`).

## 81. `SEC-10`: no secrets manager is chosen, and nothing seals every stored value again after a rotation — found 2026-10-21, closed 2026-11-14

Found while building Phase 3 Slice 9b, the first stored credentials (a shop's Conversions API token, its catalog feed
link). The server reads its sealing key from `DATA_ENCRYPTION_KEY` and refuses to start in production without it,
but SEC-10 asks for more than the code can give: the key held in a secrets manager, read only by the application's
runtime identity, a human retrieval a logged break-glass action. Which manager (and its cost) is a deployment
decision not yet made. Separately, a rotation keeps the old key as `DATA_ENCRYPTION_PREVIOUS_KEY` until every value
is sealed again, and today that means each shop regenerating its feed link and re-entering its token (RUNBOOKS §3).
A job that re-seals every value with the current key should come with courier and gateway credentials (Phases 5-6),
when there are more of them.

**Closed by Phase 9 Slice 9.7.** D9-8 settled the manager: the key is a root-only file on the server
(`$LYTRO_HOME/env/data-encryption.key`, mode 600), handed to the API and worker as a compose secret and read by the
image's entrypoint as root before the server runs as `node`; reading it by hand is a dated entry in RUNBOOKS §3's
break-glass record. `node dist/reseal.js` seals every stored value in its seven columns again with the current key, shop
by shop, and names what it couldn't open (RUNBOOKS §3).

## 82. `RTE-01`, `SFT-11`, `SFT-15`: a plan's per-minute key limit caps a whole storefront — decided 2026-10-21, built 2026-10-29

Found while working out what a very busy shop costs (Phase 3 Slice 10's read). RTE-01 counts every request against
its key's per-minute limit, and a shop's storefront -- the platform's own (Slice 12) or the shop's own website --
sends every shopper's requests with the shop's one public key (SFT-11, SFT-15). So the plan's
`requests_per_minute_public` caps the whole shop, not one visitor: 60 a minute on Trial, pay-as-you-go and Starter
(one a second), 180 on Growth, 600 on Pro. At about four API calls a page, Starter serves about 15 page views a
minute across all of its shoppers. A popular shop's busy evening, or a celebrity's live post, would answer shoppers
429 within seconds while its monthly quota is far from used. One abusive visitor is already held back by the
per-visitor limit (RTE-06, 120 a minute per IP).

To decide before Slice 12 builds the storefront, since either way RTE-01's wording changes: raise the per-key
limits well above a shop's real peak, or apply the per-minute limit per visitor for public keys and leave the plan's
own lever to the monthly quota (RTE-03), which grows with the plan's price. Money is not the reason: a shop serving
900 GB of media and 3.6 million API calls a month costs about 650 TK at most in Cloudflare charges, since Cloudflare
bills requests, not bytes.

**Decided:** no shop-wide per-minute limit for public keys. A shop-wide count cannot tell a busy hour from an attack,
and it refused real shoppers in the common cases: a busy evening (40 shoppers is about 640 calls a minute), and even
one scraper, whose 120 calls the per-visitor limit allows fill Starter's 60 on their own. The one thing only it did --
slowing how fast a flood from many IPs spends the shop's month -- is left to a person: such an attack is rare and is
undone with an operator override (PLN-11) at almost no cost, while a refused busy hour cannot be undone. So:
- RTE-01 applies to secret keys only; `requests_per_minute_public` leaves the plans and every shop's snapshot.
- RTE-02's rate headers on a public-key answer describe the visitor's own minute (RTE-06).
- RTE-06's [120] a minute becomes an operator platform setting, and the visitors it refuses are counted, to show
  whether many real shoppers behind one carrier or office IP meet it.
- A fast-spend alert, which refuses nothing: a shop spending more than [5]% of its monthly requests in an hour tells
  its owner and the operator.
- The storefront's server (Slice 12) passes each shopper's IP in a way the API can trust; otherwise every shopper is
  one visitor, and 120 a minute caps the whole storefront.

Kept as they are: the per-visitor limit, the monthly quota and its warnings (RTE-03), and the per-minute order and
payment-session limits (RTE-08).

**Built 2026-10-21:** the first three points. A public key has no per-minute limit; `requests_per_minute_public` left
every plan, snapshot and override (migration 0070); the rate headers describe the visitor's minute; the 120 is the
platform setting `public_requests_per_visitor_per_minute`; and `control.api_usage` counts the refused requests and
their visitors (RUNBOOKS §4). The fast-spend alert was built with Slice 10's usage warnings (RTE-12, RUNBOOKS §5).
**Built 2026-10-29 (Slice 12a):** the storefront's server calls the API inside the deployment with the trusted-edge
secret and passes the edge's client-address header on as it arrived. The API trusts that header only from a caller
holding the secret (D14) and picks the shopper from it by its own rule, as for a request the edge sent it directly, so
the per-visitor limit sees each shopper.

## 83. `PLN-05`, `PLN-06`, `PLN-11`: product and seat limits came from the live plan, not the shop's snapshot — found and fixed 2026-10-21

Found while reading for Phase 3 Slice 10a. The dashboard's shop summary joined the live plan and carried its limits
(`plans.limits`), and every dashboard check read them from there: the product limit, the seat limit, the
permission checks and the free-SMS figures. So an operator's edit to a plan changed every shop on it at once, in the
middle of a period already paid for -- PLN-06's own example, the other way round. The media and API limits already
read the shop's snapshot. The activity-log purge had the same fault, and ignored the shop's overrides too.

**Fixed:** the summary now carries the shop's own limits -- its snapshot with its overrides laid over it, read in
the same query -- so the three places that laid overrides over the live plan themselves no longer need to. The purge
reads the override, then the snapshot. One table (`LIMIT_WHEN_UNSET` with `limitOf`, next to `withOverrides`) says
what a limit means when a shop's limits do not set it, replacing each check's own fallback. Proven by
`usage.e2e.spec.ts`: with Trial's live limits changed to 1 product and 5 seats, an existing trial shop still makes
a second product and is still refused a second seat, while a shop opened afterwards gets the new figures. A purge
case in `activity.e2e.spec.ts` keeps a 10-day-old entry under the snapshot's 30 days while the live plan says 7, and
purges it under an override of 7. Both cases failed before the fix.

## 84. `UPG-03`: an upgrade's credit was the newest invoice of any kind, net of an earlier credit, in floating point — found and fixed 2026-10-22

Found while reading for Phase 3 Slice 10a. The upgrade quote took "the price paid" from the shop's newest invoice,
whatever it was for, and prorated it over the current period's days in floating point. Three faults. Once add-ons
exist, an add-on's invoice is often the newest, and its price would have become the plan's. An earlier upgrade's
invoice states its amount after its own credit, so a second upgrade credited less than the period cost. And the sum
was a float, against DAT-05.

**Fixed:** the credit is the unused value of the plan time the shop holds now -- from its newest purchase or upgrade
(an upgrade already took the time before it as its credit) through every renewal after it. Each period counts at
what it cost, an upgrade's own credit added back, for the whole days left in it, and a period renewed early counts
in full. It is worked in paisa and rounded half up to whole taka, and an add-on's invoice is never part of it.
Proven by five cases in `addons.spec.ts`, two upgrades in a row and an early renewal among them, and by
`addons.e2e.spec.ts`, where a shop that bought an add-on is still credited 449 x 20/30 = 299 TK. The SRS's Examples
A and B in `plan-upgrade.e2e.spec.ts` are unchanged. Both new cases failed with the old reading.

## 85. `DWN-08`: a downgrade cut seats to the bare plan's limit, not the shop's own — found and fixed 2026-10-22

Found while reading for Phase 3 Slice 10a.1. When a downgrade or a switch to pay-as-you-go took effect, staff beyond
the new plan's seats were switched off by the plan's own figure, while every other reader of a shop's seats -- the
staff page, the seat check, the checklist -- lays the shop's overrides over it (PLN-11). A shop that support had
given four seats, downgraded to a plan of two, lost two staff it was still entitled to.

**Fixed:** the seat cut, the checklist and the record of what a downgrade left over all read the shop's own limits:
the new plan with the shop's overrides and its add-ons, through the one `shopLimitsOf`. Proven by
`addons.e2e.spec.ts`: a shop with four seats and an override of 4 keeps all four after a downgrade to a plan of
two, where before the fix it kept two; and a checklist item is ticked off once an add-on brings the shop within the
limit.

## 86. `BIL-14`: renewal reminders went out only for a shop's first period — found and fixed 2026-10-22

Found while reading for Phase 3 Slice 10a.2. The 7-, 3- and 1-day reminders before a period ends were sent once per
threshold, judged by whether the shop's activity log already held a reminder for that day -- from any period. So
after a shop's first period, its next period's reminders were skipped for as long as the earlier ones stayed in the
log, which is longer than a period on any plan that keeps its log for more than a month.

**Fixed:** each reminder names the period end it was for, and only this period's count. A reminder written before
they named one counts only when recent enough to have been for this period, so none goes twice at the change. The
add-on warnings use the same rule, keyed by the add-on period itself. Proven by `addon-lifecycle.e2e.spec.ts`: a
shop whose log holds last period's 7-day reminders gets this period's, and one with a reminder from an hour before
the change gets no second one. The first case failed before the fix.

## 87. `BND-03`, `RTE-03`, `PLN-11`: bandwidth and API requests were held to the plan without its add-ons — found and fixed 2026-10-22

Found while reading for Phase 3 Slice 10a.3. The usage page reads a shop's limits with its overrides and its limit
add-ons, but the two places that stop service did not: the minute bandwidth pass that fills the media Worker's
blocked list, and the API key check that hands the request quota its limit, both laid only the overrides over the
plan. The catalogue lets an operator make a limit add-on for bandwidth or requests, so a shop could buy one, see the
larger limit on its usage page, and still be stopped at the plan's.

**Fixed:** both read the shop's limits through the one `shopLimitsOf`, with its limit add-ons, as the page does;
packs come on top of that limit (PLN-15). Proven by `addon-packs.e2e.spec.ts`: a shop with a 1 GB plan and a 1 GB
add-on is served at 2.15 GB, and one with 10 requests and an add-on of 10 is served 22 requests; before the fix both
were stopped at the plan's grace.

## 88. `TEN-17`: the dashboard installs as "Lytro", not as the shop's own app — found 2026-10-22, fixed 2026-10-23

Found while reading for Phase 3 Slice 11. Slice 0 lists TEN-17 as completed, but the dashboard ships one
fixed manifest, named "Lytro" with Lytro's icons and starting at `/`, so every shop installs as the same app and
none is scoped to its own `/<shop>/` path. TEN-17 asks for the shop's name and logo (or its brand icon, BRN-02)
and the shop's path, so that two shops installed on one phone are two apps.

Planned with Slice 11's backend reads: a manifest per shop, with icons made from the logo or the monogram, served
for `app.lytro.app/<shop>/`, and the dashboard pointing at it (`TENANT-DASHBOARD-DESIGN.md` §7.18, §10). It is
proven when two shops installed from their paths show two names and two icons.

**Server part fixed (Slice 11.1b):** `GET /api/v1/shops/<shop>/manifest.webmanifest` answers each shop's own
manifest, without a session, for any shop not deleted. It carries the shop's name, a home-screen name of up to 12
characters cut at a word, and `/<shop>/` as its id, start and scope. Its icons are 192 and 512 px and a maskable
512; a 180 px icon for iPhones is at `icons/apple-180.png`. An icon is the shop's logo, on the logo's own
background colour (white when it is see-through), or its monogram, drawn by the server from its own fonts, Bangla
included. The icon links carry a version made from the name and the logo, so a new logo or name gives new links at
once. Proven by `shop-app.e2e.spec.ts`: two shops answer two names, two paths and two sets of icons; a solid logo
sits on its own colour and a see-through one on white; a Bangla name draws its Bangla letter; a deleted shop has
no app. Before the fix no such route existed.

**Dashboard part fixed (Slice 11.3):** the dashboard no longer ships a manifest of its own. Each shop's pages link
that shop's manifest and iPhone icon (`useShopManifest` in the shell), and pages outside a shop link none, so there
is nothing to install but a shop. The service worker still keeps the app's files. The brand identity's square icon
takes the logo's place while it shows (BRN-02, Slice 11.2). Proven by the dashboard's `e2e/shell.spec.ts`, on a
phone and a desktop: a shop's page links `/api/v1/shops/<shop>/manifest.webmanifest` and its `apple-180.png`.
Before the fix the page linked the one "Lytro" manifest.

## 89. `AUTH-31`: a new staff member's first sign-in did not ask for their own password — found and fixed 2026-10-22

Found while reading for Phase 3 Slice 11. AUTH-31 asks that a staff member's first sign-in, and the first after the
owner resets their password, require a new password before the dashboard opens. Only the reset did: a new staff
member was created with nothing pending, so they could keep the password the owner chose and typed for them for as
long as they liked, and the team list had nothing to say who had not yet chosen their own.

**Fixed:** a new staff member starts with their own password to choose, so the first sign-in answers
`next: 'set-password'` and every route but the password change is refused until they do; `GET /staff` says
`mustSetPassword` for each member, and Home counts them for the owner. Proven by `staff.e2e.spec.ts`: a new member's
first sign-in asks for a password, `/me` is refused until one is chosen, the owner's list says so until then, and
the next sign-in opens the dashboard. Before the fix the first sign-in went straight to the dashboard.

## 90. API calls on the dashboard and operator hosts were answered with the app's page, not by the server — found and fixed 2026-10-22

Found while building Phase 3 Slice 11.1b. On `app.lytro.app` and `admin.lytro.app`, `deploy/Caddyfile` checks
`/api/*` first in a `handle` block and sends it to the server (DEPLOYMENT §5). Beside it, at the top level, sat the
app's files and their fallback to `index.html`. Caddy runs `try_files`, a rewrite, before any `handle`. So every
request with no file of its own, every API call among them, was first rewritten to `/index.html`, and `/api/*` never
matched: the dashboard and the console would have got their own page back for every call. It has not been seen
because no server runs this file yet (the deploy workflow is still a placeholder). In development each app's Vite
server forwards `/api` itself.

**Fixed:** each app's files sit in their own catch-all `handle` block. Caddy tries `handle` blocks most specific
first and runs only one, so only what `/api/*` did not take reaches `try_files`. Checked with `caddy adapt`: on both
hosts the `/api/*` route comes first, and the app's rewrite is inside the catch-all route.

## 91. `AUTH-28`, `PST-01`, `DLV-01`: the set-up step's answers never reached the server — found and fixed 2026-10-23

Found while building Phase 3 Slice 11.4a. The dashboard's set-up step (what the shop mainly sells, where it delivers
from) kept both answers in the browser's storage, "until the Phase 3 endpoints exist". The endpoints came with Phase 3
(`PUT /business-type`, Slice 1; `PUT /delivery-zones/home-area`, Slice 1c), but the step was never pointed at them. So
a new shop's product form never took its type's defaults, and its two zones stayed on Dhaka city whatever the owner
picked; the first build's Settings showed the answers from the same browser storage, so nothing looked wrong on the
device that answered.

**Fixed:** set-up sends the type and the home area to the server, only what differs from the shop's start (no type,
Dhaka city), and Skip sends nothing. Its choices are the server's own: the shop types from `GET /presets` (PST-04), the
cities and districts from `GET /locations`. The browser store is no longer written; the first build's Settings reads
the type from `GET /product-defaults` and the charges from `GET /delivery-zones`.

## 92. `TEN-15`, `TEN-31`: a person with several shops always landed on one — found and fixed 2026-10-23

Found while building Phase 3 Slice 11.4a. `/shops`, the landing after every sign-in, opened the shop `/me` named and
never showed a picker, waiting for "the memberships field on `/me`". `/me` has listed every shop the person may open
since TEN-31, but the dashboard's type for `/me` never carried it, so the picker was never built. An owner who is also
staff at another shop could only reach the second by typing its address.

**Fixed:** `/shops` reads `/me`'s shops: one opens at once, several show the picker (each shop's address and the
person's role there, and no "new shop", TEN-15), none goes to create-shop.

## 93. `BIL-19`: a shop could not see the payments it made to Lytro, nor what became of them — found 2026-10-23

Found by the owner while reviewing the Money hub. A shop pays Lytro through `control.plan_payments` (a plan at
checkout, a renewal, an upgrade, an add-on or pack, a top-up), and the only traces a seller could reach were: the
invoice, created only once a payment is confirmed (BIL-12); the balance statement, which shows a top-up only once it
is credited; Home's "being checked" counts; and, for a rejection, one Activity entry ("Platform support rejected a
plan payment", AUD-08). No route listed a shop's own payments, nothing showed a rejection or its note where the
payment was made, and an expired request (BIL-15) left no trace a seller could see. The dashboard's "being checked"
notices lived in the browser (sessionStorage on Home, component state on Balance), so they vanished on a reload or
a second phone. No requirement asked for the list: BIL-04, BIL-13, BIL-15 and ADM-06 describe the states and the
operator's queue, and PAY-19's payments list is the shop's incoming payments, not its own.

**Decided 2026-10-23:** BIL-19 added to `SRS-detailed.md`. The Money hub's Invoices section becomes Billing
(`TENANT-DASHBOARD-DESIGN.md` v2.4 §7.13, prototype Part 8): every payment with its state, the invoice as a paid
one's receipt, a rejected payment on Home and as a banner on Plan and Balance. **To build, backend first:**
`GET /billing/payments`, one route (each payment with its plan, term, add-ons, method, note and invoice; open in
lapsed states like the invoices; the owner's earlier shops' rows marked; no one-payment route, the list carries it
all), the rejection note and the submission time kept on `control.plan_payments`, the invoice's
`plan_payment_id`, and the payment needing the seller on `GET /home`; then the screen, in Slice 11.5 (the Money hub).
**Built:** the backend in #213; the invoice's link kept as a plain id, not a foreign key (decided 2026-10-23), in §94's
pull request.

## 94. `BIL-09`, `BIL-15`, `UPG-07`, `UPG-08`, `BIL-07`: payment requests made to show a price, and rules that refused each other — found and fixed 2026-10-23

Found while reading Slice 11.5 against BIL-19. Every price a screen showed was a payment request: checkout quoted on
each plan or term chip, the plan sheets when they opened, top-up before the wallet step. Each left a `pending` row
that lapsed silently 24 hours later (BIL-15) -- invisible until BIL-19 listed every request, when browsing three plans
would leave three "expired" rows and a warning on Home. Behind it, four contradictions:

- UPG-07 says an upgrade quote is "recomputed at payment; if the amount changed the owner shall reconfirm". Paying from
  the balance refused a quote over 15 minutes old without a new one, and a wallet submission never checked its age.
- UPG-07 against UPG-08: an unsubmitted upgrade quote past its 15 minutes could not be paid from the balance, yet still
  counted as "the one pending upgrade" until the sweep closed it at 24 hours. Closing the sheet, a phone call or a
  reload left the owner able neither to pay it nor to ask for a new one, for up to a day. The check ran in one
  transaction and the insert in another, so two taps at once could also open two upgrades.
- One quote held its price for 30 minutes paid from the balance (BIL-09) and for 24 hours paid by wallet, then went to
  review after that (BIL-15), so how long a price held depended on how it was paid.
- `TENANT-DASHBOARD-DESIGN.md` §7.13 (#211) said a rejected payment's transaction ID may be submitted again, but BIL-07
  and the unique index locked an ID at submission, rejected or not.

**Decided 2026-10-23 and fixed:** a payment request is made only when the seller commits (BIL-09, amended): from the
balance on that tap, by a wallet when the wallet step opens; every price shown before then comes from
`GET /billing/prices`, which makes none, from the same calculation the request uses. Each request carries the amount
the seller saw and is refused (`AmountChanged`, with the new amount) when it differs -- UPG-07's rule for every payment.
A new request closes the open one of its kind nothing was submitted for (`cancelled`, `replaced`), the database holds
one open upgrade per shop, and only a submitted upgrade refuses a new one (UPG-08, amended). The shop may cancel a
request itself (BIL-19, amended; #211's open question 6). A transaction ID goes only on an open request; one sent for a
closed request is refused with the way on -- start again, or add the money with Top up, or ask support, who can credit
the balance (BIL-15, amended). A rejected payment lets go of its ID (BIL-07, amended). Left as it is, decided the same
day: a wallet upgrade's credit is fixed at the quote while its period starts at approval, which can credit the seller
one day more; it only ever favours the seller. The dashboard's screens move to the new reads in Slice 11.5b.

## 95. Migrations 0009 and 0010 never replaced `verification_challenges`' indexes — found 2026-10-23

Found while writing migration 0080. drizzle-kit writes `DROP INDEX IF EXISTS "<name>"` without the schema, and every
table here is in `control`, so such a drop finds nothing and the `CREATE INDEX IF NOT EXISTS` after it, meeting the old
index's name, adds nothing either. 0009 meant to drop `verification_challenges_phone_idx`, and 0010 to rebuild
`verification_challenges_destination_idx` with `channel`: a database migrated from scratch still has the old phone
index, a duplicate of `(destination, created_at)`, and the destination index without `channel`. Sign-in codes work --
a lookup by destination still finds its rows -- so the cost is one redundant index and a less exact one. 0080 names
the schema in its own drop. **Open:** a migration that drops the two by their schema and builds the index 0010
intended; and a look at any drizzle-kit `DROP INDEX` before it is committed.

## 96. `TEN-31`, `AUTH-20`, `AUTH-26`: a staff sign-in could change the person's own account — found and fixed 2026-10-27

Found while reading Slice 11.6 (the Account screen). A staff sign-in, made on the staff page with the password the
shop's owner set (STF-01, STF-13, AUTH-31), opens only that shop, because the owner knows that password (TEN-31). But
the session belongs to the person's own account, and three routes acting on that account never asked how it was
signed in: `POST /auth/password`, the `/me/identities` routes, and `POST /shops`. An owner could reset a staff
member's password, sign in on the staff page with it, and -- the session needing a new password, so no current one
was asked (AUTH-20) -- set the person's own account password, then sign in as them and open the shop they own. The same
session could add the owner's email or Google to the person's account, remove their sign-in methods, or open a shop in
their name, using up their trial (AUTH-09).

**Fixed:** those routes refuse a staff sign-in with `forbidden` (`OwnAccountNeedsOwnSignIn`); a staff member's
password stays on `POST /auth/staff/password`. The person's own sign-in is unchanged, also on an employer's page.

## 97. `MED-09`, `BRN-02`: a media item's uses leave out the brand identity's images — found 2026-10-29, fixed 2026-10-29

Found while building Slice 11.12a. MED-09's uses of a media item (`MediaRepository.usesOf`) count product photos,
videos, categories, swatches, size charts and the shop logo, but not the brand identity's logo for dark backgrounds or
its square icon (`brand_identities.dark_logo_media_id`, `icon_media_id`). Whatever deletes an item that nothing shows
can therefore delete one the brand still shows. The product editor's clean-up (`UnusedMedia.forget`) is one: a brand
image picked into a product's photos and later let go of there is deleted. The brand then loses it (the reference is
cleared on delete): its storefront and dashboard fall back to the monogram, and the installed app to the shop logo.

**Not fixed in 11.12a,** which was agreed without server changes; the editor itself deletes only pictures it uploaded
and never saved. The fix is small: `usesOf` counts `brand_identities` too, `MediaUses` gains `brand`, and the
dashboard's `inUse` reads it.

**Fixed** in Slice 11.12b (agreed in its read, 2026-10-29): `GET /media/:id`'s `uses` carries `brand`, true while the
identity shows the item as its dark logo or square icon, whether or not it is switched on. The dashboard's clean-up keeps
such an item. Deleting one on purpose still clears it from the identity, as before. The catalogue version is not bumped
for it, since the identity's own version moves with what it shows (BRN-07).

## 98. `ORD-04`: 50 orders at once in one shop timed out — found and fixed 2026-10-29

Found by Phase 4 Slice 4.1's concurrency test, building to `PHASE-4-PLAN.md` §3.6's lock order, which took the day's
order number first. The counter row then stayed locked for the whole creation transaction -- pricing, the stock held,
the history and the reply -- so a shop's orders on one day were made strictly one after another, and on a busy machine
the last of 50 made at once waited past the 10-second statement timeout (a 500). An order now takes its number last
in its own transaction, after its customer, items, stock and history: the counter is held only while the order is
numbered and its reply stored, and a rollback still gives the number back. `order_number` may be empty only inside
that transaction; a deferred check (migration 0083, `orders_numbered`) refuses an order committed without one, and a
number once given never changes. The customer's row was locked the same way, from the start of the transaction, which
queued orders from one phone just as badly: finding or adding a customer now takes no lock, and working out its figures
locks it at the end (`FOR NO KEY UPDATE`, which an order's key share on it never blocks -- `FOR UPDATE` deadlocked
against it). Every order locks in one order -- products, levels and reservations, then customers (in id order), then
the counter -- and edits, calls and cancellations never take the counter. Verified in `orders.e2e.spec.ts`: 50 orders
from one phone made at once get `0001` to `0050`, with a test pool of 20 connections so all 50 can wait their turn.

## 99. `INV-22`: a seller met inventory jargon and batch words a shop type does not use — found and fixed 2026-10-29

Found by Slice 11.13b's walkthrough: clothing, cosmetics and grocery shops signing up and making a product, adding
stock, counting it and buying more, against the real server, with every screen read for jargon and its fields checked
against the shop type. All three journeys worked; what a seller met on the way did not always fit INV-22:
- a product with variants showed an SKU column in its variant table, a field per variant, to every seller (drawn so in
  11.7b and 11.7c);
- a clothing shop, which keeps no batches, met batch words: the count's pick sheet said batch-kept products are counted
  batch by batch, and the Stock page showed an Expiring figure reading "this shop has no batches";
- the arrival sheet's note ended with a requirement id, "(PUR-04)", and the supplier sheet's archive help with "(PUR-01)".

**Fixed** as agreed in the slice's second read (prototype Part 26, design v3.15): a variant's SKU is set in its sheet
only, the table's column gone, and an SKU another variant has marks the variant's name and is said under the sheet's
field; a shop that keeps no batches sees neither the note nor the figure (`mayKeepBatches`, one rule for both); both
notes drop their ids. The walkthrough now runs in CI on every pull request, refusing SKU and any requirement id on
screen. Left as they are, by the same read: the Add stock button's wording before a quantity is typed, "নোট (ঐচ্ছিক)"
beside "(অপশনাল)" on the arrival sheet, and the library's English attribute names in a Bangla shop.

## 100. The dashboard's and the server's Bangla said one thing two ways — found 2026-10-26, fixed 2026-10-29

Found by setting the owner's Bangla style guide (2026-10-26: familiar English words for terms and labels, natural
sentences for explanations, one spelling per term) beside what the dashboard and the server already said. One thing
often had two words, sometimes on one screen:
- "shop" was দোকান in about 50 dashboard lines and 33 server messages (§64 had chosen it), and শপ in 32 others,
  among them the owner's own Money lines;
- cancel was বাতিল in 24 lines and ক্যানসেল in 11; a key was "API কী" on screen and "API কি" in the server's messages;
- "Try again" was both আবার চেষ্টা করুন and আবার ট্রাই করুন; search, delete, usage, verify, limit, discount, refund and
  customer each had a second word beside the glossary's (খুঁজুন, মুছুন, ইউসেজ, যাচাই, সীমা, ছাড়, ফেরত, ক্রেতা), and
  "Awaiting payment" said পেমেন্ট বাকি where the guide says পেন্ডিং;
- the server answered a rejected payment with the cancelled payment's words.

**Fixed** as agreed in its read (2026-10-29): the glossary's word in the dashboard, its prototype and the server's
messages and field labels, each line checked against its English rather than replaced wholesale. Short labels say
এক্সপায়ার্ড and এক্সপায়ার হচ্ছে for plans and batches alike, while sentences keep মেয়াদ and "at period end" stays মেয়াদ
শেষে; revoking an API key is ক্যানসেল like any other cancel; a rejected payment is রিজেক্ট. Left as they are: চালু and
বন্ধ for on and off, বাকি for "left", ফেরত for goods sent back, বেছে নিন for choose, the server's formal sentences (a
later pass), and the shopper's payment page and storefront.

## Not a bug, just noting it so it isn't mistaken for one later

The local dev DB's one real billing term has `labelBn` showing as `"? ???"` (mojibake) — bad seed/test data
from an earlier session, not a code encoding bug. Shows up in the live-verified pricing page's output too
(`/ ? ???`); re-seed or fix that one row directly rather than chasing a non-existent bug.

## 101. `MED-12`: the operator cannot see media costs per shop — found 2026-10-30, moved to Phase 8 on 2026-11-04, built 2026-11-10

Found by Phase 3's close-out check (PHASE-3-PLAN §11). §3.1 counts MED-10 to 13 as completed, but nothing shows the
operator a month's R2 operations, Worker requests or the top consuming shops, and there is no alert at 80% of the budget;
RUNBOOKS.md only says to set Cloudflare's own billing alert. The figures exist (Analytics Engine per shop, the
`media_bandwidth` rows), so it is an operator read and a page. Decided 2026-11-04: it moves to Phase 8 with the operator console. With no live shops
there is nothing to watch yet; until then, Cloudflare's own billing alert protects against a surprise bill.

Built in Phase 8 Slice 8.6 (D8-57 to D8-64): the server reads R2's own figures from Cloudflare each hour, works out
the billing period's estimate with the media Worker's requests, ranks the shops by those requests and emails the
alert address once a period at 80% of the budget (`GET /operator/media-costs`). The page itself comes with Slice
8.8's screens. What stays open is §138.

## 102. `LEG-01`: the accepted terms and privacy versions are not recorded — found 2026-10-30, fixed 2026-11-04

Found by Phase 3's close-out check. The entry screen shows the terms line (Slice 0), but `control.subscribers` has no
`terms_version` or `privacy_version` column, though DATABASE-SCHEMA.md §2.1 lists both, and sign-up records neither nor
the time. Migration 0103 adds both and `terms_accepted_at`. The versions in force are two platform settings, changed when new
text is published with no deploy, and every sign-up (phone, email, Google, Facebook) records them; a sign-up fails rather than
record nothing. Staff an owner adds record nothing until they open a shop of their own. Accounts from before stay empty until then
too. Re-accepting new terms isn't built: an account keeps what it accepted.

## 103. `SFT-17`: the plan cards do not say the storefront is included — found 2026-10-30, fixed 2026-11-04

Found by Phase 3's close-out check. The storefront is on every plan (no plan check guards it), but the website's
pricing names it only on the pay-as-you-go card; Starter, Growth and Pro list their limits and feature flags, so the
acceptance ("the plan sheet lists it as included on Starter, Growth and Pro alike") did not hold. Each paid card now opens with
"Your own storefront included", in the drawn pricing and on the site.

## 104. `CCH-12`: catalogue search has little room under its 300 ms target — found 2026-10-30, accepted 2026-11-04

Found by Phase 3's close-out check, rerunning the 50,000-product test (`CATALOGUE_SLOW_TESTS=1`), which CI never runs.
Three runs: 329, 277 and 249 ms at the 95th percentile, one over the target; Slice 9 measured 226 ms before Slice 12b
added the cards' swatches and the added date to the list. Pages stay at 43 to 48 ms. Open: find what the search's
query now spends its time on and tune it, or accept the margin until production data says otherwise (CCH-12 allows
tuning before another engine). Decided 2026-11-04: accepted until real data says otherwise, since few early shops will hold
50,000 products and a real server behaves differently from this test machine. Rerun it on staging or production-sized data.

## 105. The storefront's pages have no browser test — found 2026-10-30, closed 2026-11-03

Closed by Slice 4.8e's first PR: `apps/storefront/e2e` runs every item below and the ordering pages in a real browser, on
a phone and a desktop, against a mocked server, and CI runs it (the "Storefront browser tests" step). `frame.spec.ts`
holds this list.


Found by Phase 3's close-out check. The storefront is proven through the API's tests and its own unit tests, and by
each slice's real run, but no test opens a rendered page: two shops served by one app (SFT-01), the shop's root
(SFT-02), the New badge and In-stock chip (SFT-03), the header and footer (SFT-13, SFT-21), a landing page's minimal
frame (LND-01, LND-02), Bangla first (LND-14) and the "Powered by Lytro" mark (TEN-18). Open: a Playwright suite for
the storefront against its mocked API, as the dashboard's runs.

## 106. `API-11`, `CUS-09`: stored order replies keep a customer's details after their 24 hours — found 2026-10-30, fixed 2026-10-30

Found while building Slice 4.4a's privacy delete. An idempotency key's stored reply (`control.idempotency_keys`,
D4-8) is deleted only when the same key arrives again after its 24 hours (`IdempotencyKeysRepository.deleteExpired`);
nothing else ever removes it. A staff order's reply is the whole order view -- the customer's name, phone and
address -- so those stay in the control schema indefinitely, and a shop's deletion (LIF-19) leaves them too. Slice
4.4a's erasure now blanks those fields in the replies of the erased customer's orders, so CUS-09 holds; the rest of
the stored replies are untouched.

**Fixed** (2026-10-30, the user's pick after Slice 4.4): a daily job (`idempotency_purge_tick`, 03:30 Asia/Dhaka)
deletes every key past `expires_at` with its reply -- the 24 hours are API-11's whole promise, so nothing a retry
needs goes -- and LIF-19's day-60 deletion removes the shop's keys with the rest of its data. No index was added:
purged daily, the table holds about a day of keys.

## 107. `WAL-09`, `D5-7`: bKash's production address and token limit across servers — found 2026-11-03, open

Slice 5.7 was built from bKash's documents and a fake, with one test against the real sandbox that runs only by hand
(`apps/server/test/bkash-sandbox.live.spec.ts`). Three things remain before a shop takes real money through it:

- **The production address.** `BKASH_PRODUCTION_URL` defaults to `https://tokenized.pay.bka.sh/v2`, from a snippet of bKash's
  documents and not from bKash. Confirm it with bKash when the merchant account comes; it is an environment setting, so no code changes.
- **A real completed payment.** Taking one needs a sandbox wallet and its PIN on bKash's page, by hand. The live test covers the
  token, starting a payment and asking after it, and not a real execute.
- **Several servers.** bKash's limit of two token calls an hour is counted from the use log, which survives a restart, and
  one server's shoppers share one call. Two servers asking at the same moment could still make a third call and get the app
  blocked for an hour, while the shopper pays on the page. It costs nothing while there is one server; when there are more, the call needs
  a lock per account.

## 108. `CUS-09`: a privacy delete left the customer's number on their payments — found 2026-11-04, fixed 2026-11-04

The Phase 4 close-out check found that deleting a customer cleared the number from their payment sessions and receipts but
not from `tenant.payments.sender_number`, and the order page still returned it. The app's database role could not update the
column, and `tenant.guard_payment()` refused any change to a voided or refunded payment. Migration 0102 lets the app empty the
number, and only empty it; a delete now does so on the customer's orders and on any payment or session from their number,
keeping each transaction ID and amount. A customer deleted before the fix keeps the number on their payments unless it is
cleaned by hand; their orders carry `customer_erased_at`, which finds them.

## 109. `DWN-14`: a shop owner with no email gets the final warning in the app only — found 2026-11-04, open

`DWN-14` asks for the warning after the 30 days in the app, by push and by email. `sendFinalWarnings` sends the email only when the
owner has one, push waits for Phase 7, and nothing goes by SMS. An owner who signed up by phone alone sees it only by opening the
dashboard. Push should close it; if it doesn't reach them, this wants an SMS. Found by the Phase 4 close-out.

## 110. `ORD-14`: the order page has no section for the order's activity — found 2026-11-04, open

`ORD-14` lists "the activity for that order" beside the timeline. The page shows the calls and a timeline of status moves with who made
them, and the Activity page has the rest, with no way to see one order's. No sketch draws such a section. The choice is to draw and
build one, or amend `ORD-14` to say the timeline is it, which looks enough. Found by the Phase 4 close-out.

## 111. `ATR-15`: a product with orders can start splitting by a new attribute — found 2026-11-04, open

The guard refuses moving an attribute already on a product between describing and splitting once it has orders, as `ATR-15` says of "an
existing informational attribute". An attribute not yet on the product isn't checked, though the code's comment says one "neither
starts nor stops" splitting (`product.service.ts`). Past orders keep their text (`ATL-06`), so nothing breaks; it needs a decision
whether a seller may add sizes to a product that has sold. Found by the Phase 4 close-out.

## 112. `CRR-21`: what Steadfast's adapter assumes, untried on a real account — found 2026-11-04, open until checkpoint 6A

Steadfast has no sandbox, so Slice 6.1 runs against a fake built from its panel's guide, and every booking on a real key would be a real
parcel. Slice 6.2's real parcel (exit criterion 9) has to confirm: its tracking page, `steadfast.com.bd/t/<code>`, which isn't in
that guide; what `/status_by_invoice` answers for an invoice it doesn't know, read as a 404 here, since a lost answer closes on two of
those; the shape of a refused booking, read from `message` or the first of `errors`; and that a success names `consignment_id`
and `tracking_code` as the guide's sample does. If the unknown-invoice answer turns out to be something else, the look-ups keep
reporting no answer and the booking waits for staff, so nothing is released wrongly.

Slice 6.2 adds to that list: that `pending` comes once Steadfast has the parcel, since an order then shows shipped and can no longer be
cancelled; that a message names its event in `notification_type`, with `event` and `type` also read in case; how it writes a
status, read case-blind with spaces as underscores; that `cod_amount` on a delivered message is the cash collected, which is what the
order records; that `updated_at` with no zone is Dhaka's time, since news older than a parcel holds changes nothing; that
`/status_by_cid` answers `delivery_status` as `/status_by_invoice` does; and how a parcel found by invoice, which brings no IDs, gets
its consignment number, which today takes a message or staff. A wrong field name shows as an event that moves nothing, and the
night check still brings the status, so none of these can move an order wrongly except `pending` and `cod_amount`.

## 113. A direct download can answer for another of the owner's shops — found 2026-11-05, fixed 2026-11-06

The server tells which shop a dashboard call is for from the `x-lytro-shop` header, and answers for the shop the session started on when
it's missing. A plain link can't send a header, so the Balance statement's CSV (`ledgerExportUrl`) and the export file's download
(`exportDownloadUrl`) open the wrong shop's data for an owner who has more than one and is on another: that owner's own data, never
someone else's. A Balance CSV would come from the wrong shop without saying so; an export would answer not found. Payments' CSV
(Slice 5.8, part 3) fetches through `ApiClient.file` and saves the result, which names the shop as every other call does. The two old
links can do the same. Nothing is live yet, so nobody has hit this. Left for the owner's word rather than changed in that PR.

**Fixed** (2026-11-06, the user's pick at the Phase 5 close-out): both now fetch through the client, as Payments' CSV does, so they name
the shop the owner is on; browser tests check the header and the file's name.

## 114. `TRM-05`: a term could be deleted while something still used it — found 2026-11-05, fixed 2026-11-05

The check only asked whether a price named the term. A shop's current period names it with no foreign key, so deleting a term with no
prices left that shop pointing at nothing, and a payment naming it made the delete fail as a server error rather than a refusal. The
console's Delete made it reachable. A term is now in use while a price, a payment or a shop's current period names it, and the operator's
list says so before Delete is tried.

## 115. `LSN-16`: the sender list could not be changed — found 2026-11-05, fixed 2026-11-05

The setting only holds a list, and the route's validator only took a number, words or a yes/no, so no change could ever reach it. Nothing
had tried, since the old Settings page drew every value as one field. The route takes a list of strings now; the setting's own check
still refuses anything else, and every other setting still refuses a list.

## 116. `ATL-01`: how many shops use a platform attribute isn't shown — found 2026-11-05, open

The sketch drew "Used by 412 shops" on the attribute library. A shop's product attributes sit behind row security, which only a superuser
or a role with BYPASSRLS can see across, so the operator's connection would count nothing. No requirement asks for the figure. Showing it
needs a way to read across shops, such as a function that returns only the count, and that widens what crosses the tenant boundary, so it
was left out of the screen and the sketch. It needs a decision whether the figure is worth that.

## 117. `CRR-21`: what Pathao's adapter assumes, tried only in its sandbox — found 2026-11-05, open until its real parcel

Pathao's adapter runs against a fake made from what its sandbox answered on 2026-11-05. The sandbox can't send messages, and it may not behave as a live account does. A real account has to confirm: that its test of an address arrives as `{ "event": "webhook_integration" }`, and whether the value it asks for on the answer is the same for every account, since it's one server setting here, `PATHAO_WEBHOOK_INTEGRATION_SECRET`; how its messages write their events, read here as `order.at-the-sorting-hub` or `At_the_Sorting_HUB` alike; that `order.picked` comes once it really has the parcel, since an order then shows shipped and can no longer be cancelled; that `collected_amount` is the cash collected, and comes on delivered and partly delivered messages; how long a live token and refresh token last, the sandbox saying 90 days where the document says 5; that a live account reads addresses as the sandbox did, which shows only in the rate; and that a live account refuses weights outside 0.5 to 10 kg, which the sandbox took. A wrong event name shows as an event that moves nothing, and the night check still brings the status, so of these only `order.picked` and `collected_amount` can move an order wrongly.

A shop that books nothing for longer than its refresh token lasts is asked to log in again the next time it books, since nothing renews a login that isn't being used.

## 118. `SMS-09`, `SMS-04`: SMS are charged in one unit and counted against the allowance in another — found 2026-11-06, fixed 2026-11-06

SMS-09 counts an SMS, for billing and for the free allowance alike, in units of the unit size (75 characters by default),
whatever the language. The shopper sign-up code is charged that way, but the essential allowance counts the phone
network's own parts (`countSmsParts`), which differ for Bangla and for long messages. The allowance is also only counted
and warned about, never enforced. Nothing is wrong on a bill yet, since only the sign-up code is charged, but the two
would disagree once order SMS are. Found while planning Phase 7; Slice 7.1 moves both to SMS-09's units (D7-13).

Fixed in Slice 7.1: one count, `SmsUnits`, prices every code for the allowance and the balance alike, at the new
67-character unit (D7-25), and the network's parts are no longer counted anywhere. The allowance is enforced: a shop's
own code past it is charged from the balance, and refused when the balance can't pay (D7-23).

## 119. `VER-09`, `WAL-21`: what holds on one server only — found 2026-11-06, open

Two rules hold within one server process. Two starts of one checkout at once, as a second tap sends, share one bKash payment through a
map in that server's memory (added at the Phase 5 close-out), and the once-a-day notice that a shop's balance can't hold a fee is
remembered in memory, so a restart sends it again the same day. §107's token calls are the same kind. With one server they hold. A second
server needs each in the database: a lock per session for the first, a row per shop and day for the notice.

## 120. `VER-01`, `VER-09`: a gateway review keeps no amount bKash reported, and one race is open — found 2026-11-06, open

A gateway payment sent to staff records why, but not the amount bKash says it took: the session has no column for it, and Payments words a
receipt's amount as what the SMS says. Staff are told the amount in the notice, and Approve starts from the amount asked. bKash executes
the amount Lytro created the payment for, so the two differ only if bKash reports otherwise. Keeping it needs a migration and Payments'
words for a gateway's report.

Separately, a bKash execute that times out leaves its session for the minute pass to ask after (VER-09). If staff record the advance
another way before that pass, the page closes and the pass no longer asks, so money bKash took would wait unrecorded until staff find it
in bKash's panel. Asking after every closed session with an unsettled bKash payment would close it.

## 121. `CRR-21`: what RedX's adapter assumes, its sandbox being a canned mock — found 2026-11-06, open until its real parcel

RedX's sandbox answers every booking with the same tracking ID and can't give parcel details, so its adapter runs against a fake made from its OpenAPI document and the live area list. A real account has to confirm: what `/parcel/info` answers, read here as `status`, `delivery_type` and `charge` under `parcel` or at the top; that `ready-for-delivery` comes once it has the parcel, since an order then shows shipped and can no longer be cancelled; that a part delivery arrives as `delivered` with `delivery_type` `partial-delivery`; how its messages write their fields and times; that a repeated `merchant_invoice_id` makes a second parcel, as no refusal is documented; and that a real cancel answers 2xx with `success` true. Its document gives no lengths or weight range, so Lytro's own are used. Of these, `ready-for-delivery` and the part delivery's reading can move an order wrongly.

Its messages carry no signature, so the address's token is their only proof. Lytro never logs it, but a proxy or host in front of the server must not log the full path of `/v1/webhooks/couriers/` on the API host either. Until `REDX_AREAS_TOKEN` is set, the area list can't be read and RedX can't book. Of its 2,866 live areas, 1,078 suggestions and 929 unmatched ones wait for the operator; until then staff still find them by searching the district.

## 122. `SMS-08`: a code that fails, then goes out on its retry, costs the shop nothing — found 2026-11-06, open

When a code's first send fails, the shop gets back what it took (SMS-08) and a bounded background retry gets a second
chance at delivering it (D27). If the retry succeeds, the code went out free: the retry job doesn't know whose use the
code was. The leak is small, at most one SMS within the code's five minutes, and only while BulkSMSBD is failing. Closing
it means the job carries the shop and charges, or counts, on a successful retry.

## 123. `CRR-17`: courier money rests on payout answers read once and messages never seen — found 2026-11-06, open until each courier's first real payout

Steadfast's payouts were read once from the owner's live account: 8 payouts on one page, oldest first, with no page count and no amount for any parcel. Lytro reads them that way. How many a full page holds is unknown, so a page with fewer than 8 counts as the last until the night run sees a full page followed by another; a list that turned out newest first would leave new payouts unread past the first page. A payout is read only once its label says `paid` with a paid date; any other label is listed again each night. Its `payment_request` message is kept as news that moves nothing, and only the names of its fields are logged, so the first real one shows whether it reports payouts and can replace the night's read (Slice 6.5's read). Pathao's `order.paid` is read from second-hand notes as naming its payment invoice in `invoice_id`; its `payment_invoice` event, and RedX's `paid`, haven't been seen live either. A paid message for a parcel Lytro didn't book changes nothing.

The live payout read also showed that Steadfast's tracking links are `steadfast.com.bd/tl/` with a token of its own, not `/t/` with the tracking code as Lytro builds them (§112): the first real parcel should check the link a shopper is given.

## 124. `SMS-08`, `SMS-01`: what a crash or two quick changes can do to an order SMS — found 2026-11-06, open

An order SMS is charged, sent and logged as three steps of its job (Slice 7.2). If the server stops after the charge and
before the send's outcome is known, the job runs again: the shop is charged a second time and the first charge is never
given back, at most one SMS's price (0.55 to 1.10 TK) each time it happens. Closing it means writing the job's progress
with the charge, so a second run finds the first charge and sends against it.

The jobs are also taken in no fixed order, so an order cancelled within seconds of being placed may send "cancelled"
before "placed". Both are true and both are charged; only their order is off.

## 125. `ORD-30`, `D7-37`: reading delivery details has read only made-up messages — found 2026-11-06, open until real messages are read on a key with billing on

Slice 7.6 chose Gemini 3.5 Flash-Lite on 21 made-up messages written for its read (104 of 105 fields right), and three of them went through the built adapter. The Gemini key given for the read is on Google's free tier, where Google may use what it is sent and people may read it, so no real customer's message has gone to Gemini (D7-18). Before launch the owner turns billing on for the key's project, and a set of real messages, names and numbers changed, is read: the slice's done-when, and the check that 0.10 TK a read (D7-36) still covers what a real message costs. The free tier also held reads to a few a minute, so how fast a read is on the paid tier is unmeasured too. A shop's reads a minute and Gemini's circuit are kept in memory, exact while there is one server, as §119 says of the others.

## 126. `CRR-23` to `CRR-25`, `D6-11`: what Slice 6.7's screens can't yet say — found 2026-11-07, open

The screens for Phase 6 are built to the sketch, apart from these:

- **Retiring's numbers.** The console's Retire panel can't preview how shops' defaults would split between the suggested courier and the oldest other one; the server only counts the shops it is the default for, so the panel says how many and the rule, not the split. Undo can't say how many defaults had moved, which stay moved. Both need the server to count before and after.
- **The paste steps' menu words** are the sketch's, written from the couriers' documents. Nobody has walked them in a live Steadfast, Pathao or RedX panel; the first real connection of each should.
- **Track on the courier's site** shows only where the adapter gives a link, which today is Steadfast alone, and §123 found Steadfast's own link differs from the one Lytro builds.
- **Sync's "the saved answer"** is inferred on the dashboard from no newer news arriving; the answer doesn't say whether it came from the courier or from the last ask.
- **The bell's notice** (`c36-notice`) isn't built. Slice 7.3 sends the courier notices; Slice 7.7 draws the bell.

## 127. `NTF-06`, `I18N-03`, `D7-41`: what Lytro's email can't yet do — found 2026-11-07, open

Slice 7.3 writes every email to an owner in the language they chose. The same notices also go to the owner by SMS
(plan active, an add-on payment moved to the balance, retention shortening, shop closed, deletion warnings, a usage
limit that stops shoppers), and those keep their English words. Lytro pays for those SMS, and a Bangla SMS takes more
parts. Closing it means choosing, per notice, whether its SMS is worth Bangla's price.

Resend's free plan sends at most 100 emails a UTC day. Past that, Resend answers 429, which the outbox tries five times
over about 81 minutes and then gives up, so on a busy day some notices would never arrive. Moving to Resend's Pro plan
($20 a month, no daily cap) before the daily count nears 100 closes it.

A bounce Resend calls temporary is never recorded, so an address that bounces temporarily every time is never stopped.

A push that fails is never tried again, since the bell already has the notice and a retry could push it twice to the browsers that took it. A browser whose push service is down for a while misses those pushes; after 10 failures in a row it is forgotten and must subscribe again. NTF-02's "the test arrives" can only be seen once Slice 7.7 adds the dashboard's service worker that shows a push, and on an iPhone only once the dashboard is on the Home Screen.

## 128. `FRD-01`, `D7-52`: Steadfast's fraud check is read from one try of three phones — found 2026-11-07, open until a month of real checks

Slice 7.5 built the check to the answer Steadfast gave a live key on 2026-11-07, for three phones and a malformed number.

- **Its own score is switched off.** It sends `scoring_disabled: true` and its counts are null; only whole percentages, a
  size band and a figure come back. If Steadfast switches its score on or starts giving counts, Lytro ignores them until
  the adapter reads them.
- **The figure isn't documented.** It came as `8` with the band `medium` and `1` with `low`. It's shown as Steadfast gives
  it, without saying what it counts.
- **A malformed number got an answer.** `0171` came back with someone's figures, not a refusal. Lytro checks a number's
  form before asking, so none reaches Steadfast; a well-formed number that belongs to no one may still get figures.
- **The fraud categories were empty for all three phones,** so their shape is guessed: text, or an object with a name or
  a label.
- **Only Steadfast has a check.** A shop that uses only Pathao or RedX sees its own orders alone (D7-45, D7-46).

Closing it: after launch, read a sample of real answers (a phone with reports, its categories, a larger band) and adjust
the adapter to them.

## 129. `NTC-14`, `NTC-19`, `NTC-20`, `D7-55`: what the notice board can't yet do — found 2026-11-07, open

Slice 7.4 built the notice board's server side. What it leaves:

- **The status page (NTC-14).** The dashboard's countdown to a maintenance window is built (D7-55); the public status
  page that would also list the window waits for launch.
- **The screens (NTC-19).** The console's editor and the dashboard's board, banner, prompt and countdown are Slice 7.7's,
  so "renders without horizontal scrolling at 360 px" can only be checked then.
- **Secret keys (NTC-20).** Reading notices with a shop's secret key comes with Phase 8's shop API.
- **What was sent stays as sent.** An edit to a live notice changes the board, not the bell rows, pushes and emails
  already sent. A withdrawn notice's bell row stays until its 30 days pass (D7-39); opening it finds the notice gone.
- **Sent once, to the audience at publishing.** A shop that joins the audience later sees the notice on its board but
  isn't sent it by bell, push or email.
- **One shop at a time.** The minute pass tells each shop in its own transaction. A notice to every shop at 10,000 shops
  would take minutes to send; it carries on across passes, so nothing is lost.
- **The rates' names are written twice.** The rate-change template reads them from `RATE_NAMES` in the validators; the
  operator console still has its own copy in its locale files until Slice 7.7 points it at them.
- **`control.rate_history.notice_id` isn't a foreign key.** Values written before notices existed were never checked.

## 130. Phase 6: what its close-out left open — found 2026-11-07, open

The close-out (PHASE-6-PLAN §11) fixed what it found that could be fixed in the code. These stay:

- **The 80% warning, one order early (`QTA-02`).** A booking takes the order's place under the limits before the courier is called, and the
  usage warning is checked there. When the courier refuses, the place is given back but the warning isn't, so the owner hears of 80% one
  order early and not again when the shop really reaches it. Checking the warning when the booking settles instead needs the shop's
  limits on every path that settles one, the minute pass's too.
- **An opened circuit tells no one but the log (`PRF-05`).** Each courier account's circuit opens after five failures and the server
  logs it; the operator's alert waits for Phase 7's notifications (plan §3.2).
- **Sealed values after a key rotation (`SEC-10`, §81): closed by Slice 9.7,** whose re-seal job (`node dist/reseal.js`, RUNBOOKS §3)
  seals the courier and gateway credentials again with the current key, with every other stored secret.
- **The retiring banner's last case (`CRR-25`).** A retiring courier still a shop's default, after the shop has connected the suggested
  one, still shows "Connect {courier}"; no words are drawn for it.
- **Suspected, needing a live courier to confirm:**
  - news is matched by consignment or invoice, so if RedX makes a second parcel on a repeated invoice (§121), the stray parcel's
    messages would move the order;
  - a RedX parcel that turns `paid` after its `delivered` message was lost stays shipped with its cash due;
  - Steadfast's booking and look-up keep its status as written, so a difference in case could count as news on the first check;
  - a stored message that fails for a reason other than the courier's (an ID longer than its column) is tried again every minute with
    no end, and enough of them would crowd the minute pass;
  - a RedX area refresh never matches again an area it placed by itself, so one renamed or moved stays where it was;
  - retiring can't be resumed: a server stopping midway leaves shops untold, and the only re-run is undo, then retire;
  - dropping numbers places "Mirpur 11", "Mirpur 12" or "Mirpur 14" in Mirpur thana, within the rule agreed in Slice 6.4.
- **Built, with no test of its own:** an order waiting on its advance or under review sent to booking (`CRR-09`); one courier's open
  circuit leaving the same shop's other courier working (`CRR-26`); the answer-time limits for messages (`CRR-27`); the limits'
  `block` and `allow_with_prompt` modes reached through booking (`QTA-02`, `QTA-03`), which share their code with Mark shipped, where they
  are tested; a booking on another courier after cancelling one (`QTA-01`, `CRR-30`); a variant's weight and a combo's parts in one booking
  (`ATR-13`, `CMB-07`); the log line for a message to a closed shop (`LIF-13`); the day-60 job run on a shop with couriers (`LIF-19`); the
  staff timeline's choice of language (`CRR-12`).
- **The milestone (exit criterion 9):** a real booking through to a real message for each courier, recorded, waits for the owner's
  accounts (§117, §121, §123).

## 131. `PLN-20`, `D7-17`, `D7-36`: the reads allowance doesn't renew, and a longer term charges more for the same reads — found 2026-11-07, closed 2026-11-08

Slice 7.7's sketch found both while drawing the allowance in the add-on shop and the console's catalogue.

- **An allowance never renews.** `renewalBar` (`addon-renewal.service.ts`) has no case for an allowance. It asks
  whether the plan leaves a usage limit to raise, finds none, and answers "unlimited". Every renewal path then skips
  the allowance: on its own, with the plan, and in the outlook the shop sees. PLN-20 says an allowance renews with the
  plan.
- **A longer term charges per month for one batch of reads.** An allowance's uses are its quantity times its unit size
  (200 reads) for the whole purchase, while its price, at purchase and on renewal, is the monthly price times the
  term's months. On a 6-month term a shop would pay ৳120 for 200 reads, against "200 reads, 20 tk a month" (D7-36).

Nothing is live, so no shop has paid either way. The sketch makes no renewal promise and draws a one-month price until
this is settled.

Closing it: the owner chooses whether an allowance's uses scale with the term's months or its price stays one month's,
and `renewalBar` gains an allowance case that renews it with the plan; both with tests.

**Closed 2026-11-08 (D7-64, the owner's answers):** the reads grow with the months paid for, prorated exactly as the
price, in one pool. A purchase keeps its reads as its unit size (`allowanceUnitUses`); a renewal counts the new
period's from the catalogue's monthly reads. `renewalBar` renews an allowance with the plan, and it never runs on into
a period of its own. Proven by `allowance-term.spec.ts` and `allowance-term.e2e.spec.ts`. GET /addons' offer gives the reads each
quantity buys (`uses`), and the dashboard's buy sheet shows them, not the catalogue's 200.

## 132. `D7-60` to `D7-63`, `NTF-02`, `NTC-12`: where Phase 7's screens differ from their sketch, and what only a real device shows — found 2026-11-08, open

Slice 7.7 built the dashboard's and the console's Phase 7 screens to the sketch (#326). What differs, and what waits:

- **Push needs the owner's keys and a phone.** NTF-02's "the test arrives" can only be seen with Lytro's VAPID keys set and a
  real browser subscribed. On an iPhone, push works only once the dashboard is added to the Home Screen.
- **The new version taking over by itself** (NTF-07 as amended 2026-11-25; the prompt is gone) needs two deployments to
  see. Unit tests cover the page-change and fresh-start rules; no browser test covers a real update, and the worker
  registers itself only in a built app.
- **An SMS's words are edited as text.** The sketch draws each variable as a pill; the editor writes them as `[Order
  number]` in a plain box. The same rules refuse a template without the order number before it saves.
- **Paisa aren't drawn smaller.** The sketch writes ৳29.15 with the paisa small. Amounts inside sentences use one size, so
  they translate.
- **A rate change from before 2026-11-08 isn't offered** in the console's rate-change template. Only changes saved since
  then carry their id; the operator types an older one's rate and values. The console also finds a change by searching
  the rates' histories, since no route returns one change by its id.
- **A refused field loses its help line.** The shared text field shows the error in its place, where the console's sketch
  shows both.
- **A check that never came reads as failed after 15 minutes.** An order's automatic check with no result and no reason
  recorded is shown as being checked for 15 minutes, then as failed. A check still running past that would show failed
  until it lands.
- **Who sees what on the rule page.** The cost card shows only to people who can read the balance. Steadfast's
  "Connected" tag shows only to people who can read the shop's couriers.

## 133. `ADM-02`, `ADM-03`, `D8-24` to `D8-31`: what the operator's shop list and shop page leave open — found 2026-11-08, open

Phase 8 Slice 8.2 built the list's search, filters and sorts and the page's figures (PHASE-8-PLAN, Slice 8.2). These stay:

- **A courier call its open circuit stopped isn't counted (`D8-26`).** After five failures a courier account's circuit
  opens and Lytro stops calling for a while. Those calls are never made, so the key log has no line for them and the
  page's failed calls stop rising while the seller is still being refused. The circuit's opening is only in the server
  log until its alert comes (§130, `PRF-05`).
- **Lytro's messages from before this slice name no shop (`D8-30`).** Shop ready, lifecycle notices and shoppers' codes
  sent before migration 0121 aren't linked, so the page doesn't count them; only the sign-in codes among them are found,
  by phone.
- **Sign-in codes are found by today's team.** A code is matched to the shop by the phones of its owner and active
  staff. A code sent to a phone since changed, or to a staff member since removed, isn't found; one sent to a person who
  is staff in one shop and owns another counts in both.
- **The failed SMS lists aren't bounded by the week.** The counts cover 7 days; each list goes back as far as its log,
  newest first, a page at a time, so the two can disagree once older failures are listed.
- **The searches read every shop.** A name or address search, the owner's-phone ending and the name and period-end
  sorts have no index of their own, so each reads the whole shop list. That is fine for the shops Lytro has at launch;
  a trigram index on names and one on the reversed phone would be needed past tens of thousands.
- **Still the next release's (`D8-1`):** ADM-03's failed webhooks and open tickets, which need the shop API and support
  tickets.

## 135. `ADM-04`, `ADM-13`, `D8-32` to `D8-39`: what acting on a shop leaves open — found 2026-11-09, open

Phase 8 Slice 8.3 built extending a plan, resetting an owner's sign-in and deleting a shop's data on request (PHASE-8-PLAN,
Slice 8.3). These stay:

- **A reset code that doesn't go.** The new phone and the sign-out are saved first, and the code goes after. If the SMS
  fails or the phone was sent a code too recently, the operator sees the error while the owner is already signed out.
  Doing it again sends the code and changes nothing else.
- **Nobody is told but by the log.** Extending a plan and deleting data on request reach the shop's activity log and no
  one's phone or bell. The reset's only message is the code, and the old phone gets no warning that it was replaced.
- **A deletion job that keeps failing.** Corrected by the Phase 8 close-out, which found this read wrong: the lifecycle
  tick could move such a shop back to grace and online, and the job then left it alone. Now, before its job begins, the
  shop stays archived and offline (the tick never moves a shop back, D8-89), with the day-60 clock from its period end
  behind it. Once the job has begun, the next tick finishes it (D8-88). Only the server log says why one failed.
- **Add-ons already lapsed stay lapsed.** Extending a lapsed shop moves only the add-ons still active. One the lapse
  already ended stays ended, and the shop buys it again.
- **Two actions at once.** Corrected by the close-out: the deletion job, a payment's activation and the lifecycle tick
  took no row lock, so an extension could be lost or undone. Each now takes the shop's row lock, as an extension does,
  and `test/phase-8-closeout.e2e.spec.ts` runs an extension against each.

## 136. Phase 7: what its close-out left open — found 2026-11-09, open

The close-out (PHASE-7-PLAN §11) fixed what its three reviews found, apart from these.

- **A crash can still charge for an SMS twice or for one that never went (§124).** An order SMS is charged, sent and logged as three steps. A one-time code has the same window: the charge commits, then the send happens outside the transaction, so a server that stops during the send leaves the charge or the used allowance behind and nothing gives it back. Each is at most one SMS's price, and needs a server to stop at that moment. A provider that merely fails is safe: each event is now its own job, so a retry can't send again one that already went. Closing it means writing the job's progress with the charge.
- **A code that fails, then goes out on its retry, is free and logged as failed (§122).** The shop isn't overcharged; Lytro bears it.
- **The monthly spend cap with more than one server.** `SmsEventSender` reads what's been spent from the log, which is written after the send. One server sends one job at a time; with two, jobs running together can each pass the check and overrun the cap by what was in flight.
- **SMS-11's two missing limits.** Owner and staff codes have a limit per phone and per address, but none per shop. Shopper codes have one per phone and per shop (30 an hour), but none per address.
- **An archived shop doesn't show an urgent notice its owner closed before the shop was archived.** The renew page reads the same banners as the dashboard, which leave out a closed one.
- **Stop on one shop ends push on this browser for every shop.** Each shop's card now says correctly whether it's on there, but turning it off unsubscribes the browser itself, so another shop's push stops at its next try.
- **A session that ends without signing out** keeps its browser subscribed until someone turns it off or the browser refuses a push. Sign-out removes it.
- **The day-60 deletion** leaving `sms_log`, `sms_settings`, `fraud_checks`, `fraud_rules` and `order_extractions` behind is fixed by Slice 8.3.
- **What only the real world shows** is criterion 9, in PHASE-7-PLAN §11's checklists: a real SMS, email, push and Gemini read, and the update prompt across two deployments (NTF-07, whose asking is tested but whose prompt isn't driven in a browser).

## 137. `D5-3`, `ADM-10`: what paying Lytro on the payment page leaves open — found 2026-11-09

- **The old way in still answers.** `/balance/top-up/confirm`, and the wallet branch of `/billing/purchase`, `/billing/upgrade/confirm` and `/addons/purchase`, still take a typed ID. Nothing in the dashboard calls them now. They stay for a tab left open across the deploy, and the phone or the operator still has to confirm what they take; remove them once no such tab can be left.
- **One account per method.** The page shows one account for a method, so with several numbers shown a shop sees the first in the operator's order.
- **A real automatic payment is unseen.** It needs Lytro's own bKash merchant account. The sandbox and CI's fake bKash prove the rest (§107 for shops).
- **Nagad, Rocket and Upay are manual only** until real SMS samples arrive; only bKash has a checkout.
- **The thanks on return is plain.** Back from the page, paid, the dashboard says the payment went through; the sketch's toast also names the amount or the new end date. The screens below it read the truth.
- **WhatsApp and call need the help line's numbers** (`help_whatsapp`, `help_phone`, D8-69; they replaced
  `LYTRO_SUPPORT_PHONE` in Slice 8.7). With neither set, the page shows neither button.

## 138. `MED-12`, `D8-57` to `D8-64`: what the media costs estimate leaves open — found 2026-11-10, open

Found while building Phase 8 Slice 8.6. Each is a choice made to ship the estimate now, or something only the real account
can settle.

- **Not yet run against the real account.** The GraphQL calls follow Cloudflare's documented R2 datasets and are proven
  against a stand-in. That the token's Account Analytics: Read is enough, and that the daily filters and fields answer as
  documented, is first seen on the first hour after deploy (the server logs a failed read; nothing is recorded from it).
- **MED-12's 5% match against an invoice is unchecked.** It needs a real month and its invoice. Until then the figure is
  an estimate, and Cloudflare's own billing notification stays on (RUNBOOKS).
- **Left out of the estimate:** Workers' CPU time, KV and Analytics Engine, and any other Worker on the account. Only the
  media Worker's requests are counted, from the server's own per-shop counts.
- **Erring high on purpose:** an operation not on Cloudflare's price lists counts as Class A (`DeleteObjects`, the bulk
  delete the media deleter uses, is one), failed operations are counted, and a GB is taken as 10^9 bytes.
- **Two clocks.** R2's days are UTC, as Cloudflare counts them; the Worker's requests come from the shops' Dhaka days, so
  each end of a period is up to six hours out for the Workers line and the top shops.
- **A long outage loses days.** Each hour reads the period so far and the last three days again. If the server is down
  past a period's end and beyond the three days, the end of that period is never read, and Cloudflare forgets it after
  about 31 days.

## 139. `WAL-18`, `D8-4`, `SMS-18`, `D8-65` to `D8-70`: what wallet types, the help line and the shop-ready SMS leave open — found 2026-11-10, open

Found while building Phase 8 Slice 8.7. Each is a choice made to ship it now, or something only the real world shows.

- **The pages wait for Slice 8.8.** No console page lists or retires a type yet, and the console's settings page doesn't
  list the help line's four settings; until then they're the operator routes and `PATCH /operator/settings/:key`. The
  dashboard's help row still opens `VITE_SUPPORT_WHATSAPP` and says "9 am to 10 pm", and the website's contact page still
  reads `SUPPORT_WHATSAPP` and `SUPPORT_PHONE` and says "Saturday to Thursday": they move onto `GET /help-line` in 8.8.
- **Removal takes each shop's accounts after it commits,** one shop at a time. A failure for one shop is logged and the
  others go on; asking to remove again finishes it. A type's code stays in `PAYMENT_METHOD_TYPES` until a later change
  deletes it.
- **A retiring type's notice is the owner's only,** and can't be switched off. Removal itself sends none.
- **No type is retired yet,** so the notice's words are proven in tests, not on a real shop's phone.
- **The shop-ready SMS is two units for a long name.** Past about 14 letters on a lytro.app address it costs ৳1.10, Lytro's
  cost. It is proven through the real path to a stand-in provider; a real phone receiving it is criterion 9's.
- **The help line's hours are every day.** A closed day, such as Friday, would need a setting of its own.

## 140. `ADM-11`, `ADM-17`, `MED-12`, `D8-4`: what Slice 8.8's sketch found the merged server slices leave out — found 2026-11-10, fixed

Found while drawing Phase 8 Slice 8.8's screens. Each is built with 8.8's console or dashboard PR.

- **Slices 8.6 and 8.7 seeded no rows for their nine settings.** `GET /operator/settings` lists only stored rows, so the
  console's settings page can't show the help line's four or media costs' five until each is changed once. Setting one
  works: `PATCH /operator/settings/:key` writes the row if it's missing. Earlier slices seeded theirs in their migrations;
  a migration seeds these. **Fixed by Slice 8.8's console build:** migration 0128 seeds the nine, a number or address not set
  yet stored empty.
- **No screen can send a payment's screenshot (`ADM-17`).** Slice 8.5 took it on the dashboard's own "I have paid" routes
  (top-up, plan, add-on), which no screen has called since shops pay Lytro on the payment page (#337), and that page's
  submit takes none. The operator's queue can show one, but none arrives. **Fixed by Slice 8.8's dashboard build:** Billing
  sends a screenshot for a payment Lytro is still checking (`POST /billing/payments/:id/evidence`, and for a top-up
  `POST /balance/top-up/:id/evidence`), one a payment, and each row says when it was sent (`evidenceSentAt`).
- **`GET /auth/operator/me` gives no operator id,** which the audit log's "only mine" and the manual entries' own filter need.
  **Fixed by Slice 8.8's console build.**

## 141. `API-14`, `CRR-11`, `NTF-06`, `LSN-01`: every outside call through the API host's edge — found 2026-11-10, fixed

Found while checking the setup for going live. `deploy/Caddyfile` rewrote `api.lytro.app/v1/...` to `/api/v1/...`, but the
server serves its public routes on that host at `/v1/...` itself (`PublicApiHost`) and refuses `/api/v1/...` there, so the
public API, a wallet's return, the listener app and a catalog feed's link would each have answered 404 once the domain was
live. Couriers' message addresses were `api.lytro.app/api/v1/webhooks/couriers/<token>`, which Caddy answered 404 itself,
and which the server refused on that host as well. Every spec called the server directly with a `localhost` host, so none
saw it.

Fixed the same day, with the user's two answers:

- **Every call from another service is on the API host under `/v1/`.** Couriers' messages moved to
  `/v1/webhooks/couriers/<token>` and Resend's to `/v1/webhooks/email/resend`: public routes with no key, each with its own
  proof as before. Caddy forwards the API host as it came, with the edge secret, so what answers there is decided in the
  server alone.
- **A test through real Caddy.** `apps/server/test/caddy-edge.e2e.spec.ts` runs `deploy/Caddyfile` in Caddy in a container
  in front of the server, which requires the edge's secret, and sends each kind of outside call through it over HTTPS;
  each answer is checked to be the server's own, from the route meant. CI runs it; a run without Docker there fails. The
  courier and email specs now post as a courier or Resend does, to the address's own path with the API host's name.
- **Every host in the Caddyfile is named from `PLATFORM_DOMAIN`,** `lytro.app` when unset, so the test can run it under
  `localhost`.

Still open:

- **Resend's dashboard.** If its webhook was already pointed at `.../api/v1/webhooks/email/resend`, it must be changed to
  `https://api.lytro.app/v1/webhooks/email/resend`. No shop has pasted a courier address yet, so none needs changing.
- **The image.** The test runs the stock `caddy:2`; production runs a Caddy built with a DNS plugin (DEPLOYMENT.md §3),
  not chosen yet. The routing is the same file, but the wildcard certificate and the on-demand ones aren't exercised here.
- **What the test doesn't serve.** The marketing site, the storefront, a shop's own domain and the two apps' files sit
  behind the same file but aren't started in the test; only the server's own hosts are called.

## 142. `ADM-08`, `ADM-14`, `ADM-17`, `D8-75`, `D8-78`: what Slice 8.8's console build found — found 2026-11-10, four fixed, the rest open

- **The console's policy refused payment screenshots.** `(operator_csp)` allowed fetches and images from the console's own
  origin only, so a manual entry's screenshot could not go up to its signed link and a seller's could not show from its
  five-minute link. **Fixed:** both directives allow `MEDIA_STORAGE_ENDPOINT`, as the dashboard's policy does; the
  console's policy test proves an upload and a picture under it.

- **Removing one of Lytro's numbers that a manual entry names answered 500.** Since Slice 8.5 an entry points at the wallet the
  money reached, so deleting that wallet broke the foreign key. **Fixed:** it is refused (`PlatformWalletInUse`, 409) with the
  sentence D8-75's bank accounts use, turn it off instead.
- **A bank entry's invoice says it was paid by wallet.** An invoice's `paymentMethod` is `wallet` whenever its payment has a
  transaction ID, so a transfer recorded to Lytro's bank account (D8-75) reads as a wallet payment, and the dashboard shows its
  reference as "TrxID BRAC-FT-…". The money and the reference are right; only the method's word is. For the owner: add
  `bank` to the invoice's methods, or leave it. **Fixed (the owner, 2026-11-11: name the bank):** an invoice and Billing's
  `method` say `bank` when the payment went by the bank method, a manual entry to a bank account or the payment page's bank
  transfer (`paidByOf`), and the dashboard reads "Bank transfer · Reference …", and "Reference …" in a payment's steps and
  the balance statement. A shop's request still asks only `balance` or `wallet`.
- **The retiring courier's notice still says "বন্ধ হয়ে যাচ্ছে".** D8-78 made "রিটায়ার হচ্ছে" the word for a retiring payment
  method, and the dashboard's courier chip already says it, but Slice 6.6's courier notice (`courierRetiringText`) keeps the
  old words. For the owner: the same word for couriers, or leave it. **Fixed (the owner, 2026-11-11: the same word):**
  "{courier} রিটায়ার হচ্ছে", and "Lytro {courier} রিটায়ার করছে।" in its body, in the server, the dashboard's test notice
  and the prototype.
- **Some audit lines show less than the sketch draws.** An approved payment's summary (`plan_payment_verified`) holds no
  TrxID, an acknowledged notice's (`notice_acknowledged`) only the shop, so the audit log and a shop's latest actions show
  the amount without the TrxID and the acknowledgement without the notice's title.
- **The media alert keeps no percentage.** The "alert sent" banner says the setting's percent (80) where the sketch says
  the one the spend had reached when the alert went (81).
- **A manual entry's row names its plan but not the billing term,** so the list reads "Renewal · Growth" where the sketch
  reads "Growth · 6 months".
- **Undoing a wallet type's retiring can't say how many shops were told;** the console showed the larger of the shops on
  the type and the shops with accounts for it, which counts a shop with the method on and no account once too few. Fixed
  by the Phase 8 close-out: the server counts every shop that set the type up (`shopsSetUp`), and the console shows it.
- **An entry's row doesn't say whether its screenshot is still kept;** the console says it was removed after two years from
  the entry's date, or when the link answers 404.

## 143. `ADM-17`, `D8-72`, `API-27`: what Slice 8.8's dashboard build found — found 2026-11-11, open

- **Sending a screenshot is not audited.** Cancelling a payment writes an activity entry; attaching a screenshot to one
  (`POST /billing/payments/:id/evidence`, `POST /balance/top-up/:id/evidence`) writes none, so neither log says who sent it.
- **The prototype's older categories screens still draw ⋯ on a computer.** `categories` and `sh-category-edit` predate
  Part 39, which draws grips and no ⋯; their picture pairs now differ from the build, without failing. The prototype's
  older screens should draw what Part 39 does.
- **A list that didn't load waits about seven seconds.** The dashboard retries a failed read three times before Products'
  "didn't load" card shows (D8-81).
- **Two sets of Bangla words for the part of the day.** The dashboard and the website share `banglaPartOfDay` from the
  validators; the server's own (`common/i18n/dates.ts`, which has ভোর and সন্ধ্যা) is a second definition.
- **A category held mid-drag fails the automated contrast check.** It is drawn at 45% opacity, as the sketch draws it, so
  the accessibility check runs before a category is picked up.

## 144. Phase 8: what its close-out left open — found 2026-11-11, open

The close-out (PHASE-8-PLAN §11) fixed what its three reviews found, apart from these.

- **A trial brought back from a request to delete its data comes back on the paid ladder.** The request archives the shop
  whatever it was, and an extension before the job begins brings it back as active: a trial comes back active on the
  Trial plan and lapses as a paid shop does, though D8-33 says a trial stays a trial. A pay-as-you-go shop can't be brought
  back by extending at all (`NoPeriodToExtend`), though D8-37 says an extension can.
- **Money bKash takes for a payment already closed is only logged.** A manual entry no longer closes a checkout in flight,
  but one that completes after its payment ran out or was closed another way writes "bKash took money for a closed
  payment" to the server log, and reaches neither the queue nor the balance.
- **A plan payment approved for a shop whose deletion has begun is kept as its balance** (D8-88), which moves on with the
  owner's account (LIF-20). Nobody is told; the operator sees the payment's kind turn to a top-up.
- **Uploads never sent, or refused, wait on Cloudflare's lifecycle rule** (RUNBOOKS §9). No job of Lytro's removes them,
  so a payment screenshot can outlive D8-47's two years in the uploads bucket until the rule is set.
- **An add-on bought on its own during a reversed plan's period runs on to that period's end.** D8-48 restores the plan
  and period; an add-on paid for separately (PLN-14) is the shop's own purchase and is left alone.
- **A manual entry shows twice in the shop's Activity.** Its own row says Lytro support, and the activation's usual
  `plan_purchased`, `plan_renewed` or `balance_topped_up` row reads as done by the shop's own user. The queue's approvals
  have done the same since Phase 5.
- **The listener app's faults aren't kept for the shop page.** No guard on its routes names the shop, so a 500 there is
  only in the server log, under its ID.
- **The media budget's alert waits for Cloudflare's read** (D8-63). An hour whose read fails checks nothing, even if the
  Workers line alone passes the budget.
- **A sandbox top-up spent later counts as earned.** The revenue report skips test payments to Lytro's wallets, but
  spending comes from the shop's ledger, which doesn't record that its money came from a sandbox.
- **Meta's catalogue feed and spreadsheet formulas: closed by Slice 9.7.** A cell that starts like a formula gets a
  leading space there, not the apostrophe the other CSVs use, which would show on Facebook.
- **The audit log's shop filter reads each entry's summary** for the shop a payment, notice or listener entry names, with
  no index, so it slows as the log grows. An index needs a migration.
- **A lost phone that was the shop's listener stays paired** until the owner unpairs it (D8-87).
- **Every operator route walked as a seller: closed by Slice 9.7** (`operator-routes.e2e.spec.ts`, found in the running
  application).
- **Next release:** the shop page's failed webhooks and open tickets (ADM-03, D8-1).
- **What only the real world shows:** MED-12's match with a real Cloudflare invoice (§138), a real payment through Lytro's
  own bKash merchant account (§137), and API-28's redirect, a manual check in Phase 9.

## 145. `ATR-19`, `ATR-20`: what photo designs' server leaves open — found 2026-11-12, open

- **Closed by the screens PR (2026-11-12):** the dashboard saves photos with their designs and the storefront offers them
  by photo; the photos sheet says a photo orders show is kept for them (PD-8), no longer that past orders lose it; the
  3×3 label names a design line's design, size and SKU (PD-9).
- **A combo line keeps no photo of the design chosen inside it.** The line keeps the combo's own cover and each part
  its design's name, so the seller's order page names that design, and the shopper's tracking shows the part's product
  and size only. The public combo offers its designs by photo (PD-4); the order line does not yet keep that photo.
- **A filled SKU is not refilled when a design is renamed.** PD-10 fills a SKU only when it is empty, by the design's
  number, which never changes, so it never goes stale; a SKU the seller typed is left alone.
- **The photos sheet doesn't say which designs orders name.** Part 40's sketch draws "অর্ডারে আছে" beside a design in the
  sheet's list; the server says whether the product has orders (`hasOrders`), not which designs they name, so the list
  shows each design's photo count only.
- **A product with stock and no designs makes a design without asking first.** Its new photos arrive plain (PD-11), and
  a photo's step warns that making it a design remakes the variants and stops the old ones selling; it doesn't ask first
  as removing an option holding stock does (`sh-remove-option`).

## 146. `DAT-27`, `DAT-29`, `DAT-40`, `DAT-57`, `BKP-01`: what Slice 9.3's backups leave open — found 2026-11-13, open

Slice 9.3 built the backups and every restore, proven in CI against a test S3 store (`backups` job). What waits:

1. **The first real backups and drills on staging** run after this slice merges: the database image is built only
   by main's Deploy run, and the first deploy with backup settings restarts PostgreSQL once with archiving on. The
   first drill records (`docs/drills/`) follow then; DAT-40 and DAT-54's restore onto a fresh server is drilled before
   launch.
2. **The alerts** (DAT-27: a base backup or dump older than 26 hours, archiving more than 5 minutes behind) are Slice
   9.6's. They watch the backup service's `status/*.json` and `pg_stat_archiver` (`docs/RUNBOOKS.md` §10.1). Until
   then, a failing night shows only in the backup service's log.
3. **No write-only key.** R2 has none, so the server's dump key can list and read the dumps bucket (each dump is
   encrypted to the owner's key, which no server holds), and the archive key can read the archive (WAL-G reads the
   week's full backup to take a differential). Neither can delete or replace anything inside its bucket's lock (BKP-01
   and DAT-28 as amended).
4. **No standby yet** (D9-23): the servers have no replication role or `pg_hba.conf` line for one. They're made when a
   second server arrives (`docs/RUNBOOKS.md` §10.7). Failover and adding a replica are proven in CI only.
5. **A restored shop's media:** media has no backup (MED-06). A deleted shop's files are gone from R2, so its restored
   media rows point at nothing.
6. **A column added since the backup with no default** would make a one-shop restore fail as a whole, rolled back with
   nothing kept. A column with a default takes it.

## 147. `D9-15`, `RED-04`, `RTE-12`, `DAT-44`: what Slice 9.4's limits leave open — found 2026-11-13, open

Slice 9.4 counts every rate limit once across API processes and servers, the exact ones in PostgreSQL. It moves the
one-server state (§107's token, §119's starts and fee notice, §136's cap) into leases, and runs every scheduled pass
once at a time. What it leaves:

1. **The read-your-writes marker** (DAT-44 to DAT-47): with one database server there's no replica to read stale data
   from, so the marker waits for the second database server (the owner's answer, 2026-11-13). Until then, dashboard
   lists stay on the write pool (Slice 9.2's read).
2. **The public API's per-process figures** (RTE-06, RTE-12): `RequestQuota` remembers the visitors it refused per
   process, so with two API processes one visitor may be counted twice (at most double, a figure only). Each process
   also keeps its own hourly count, so the fast-spend alert sees one process's share and may fire late. The monthly
   totals and the limits themselves are exact (RED-04's flush).
3. **Sign-in and sign-up counts take no lock** (AUTH-14, SUP-08, TRL): `SignInLockout`, `SignupRateLimiter` and
   `TrialLimiter` count rows in PostgreSQL, shared by every process, but without a lock, so a burst of requests at once
   may pass a few over the limit. This was so before Slice 9.4. The codes they guard are locked (one-time codes,
   shopper codes).
4. **Circuit breakers are per process** (D9-17): each process opens its own. Slice 9.5 takes them on.
5. **Redis down tells the operators by email only**: phone alerts come with Slice 9.6's monitoring (D9-3).

## 148. `SEC-03`, `SEC-15`, `D9-4`, `DAT-04`: what Slice 9.7's security pass leaves open — found 2026-11-14, open

The pass is recorded in `SECURITY-PASS.md`. What it leaves:

1. **Nothing on the dated allow-list** (`.github/audit-allowlist.json` is empty since 2026-11-17): Drizzle ORM before
   0.45.2 (GHSA-gpj5-g38j-94v9) and Zod below 4.6.6 (GHSA-mrhx-c7xc-m3w5) were on it until 2026-12-15, and each was
   upgraded in its own pull request (the owner's answer, 2026-11-14): Drizzle ORM 0.45.4 with drizzle-kit 0.31.11, then
   Zod 4.6.7. CI fails on any high or critical advisory.
2. **The ZAP scan is passive** (my call at the read): it reads headers, cookies and pages and sends no attacks, so SEC-03's
   "automated scan" is this plus `sql-injection.e2e.spec.ts`. Its first run is against staging after this slice's
   deploy; its findings are fixed or added here then.
3. **SEC-15 waits for tenant webhooks** (API-12), with the next release.
4. **The previous-release check reads the dashboard only.** The storefront's and the console's reads aren't walked, and
   a new value inside a JSON column or a text column with no check list has no record in the schema to find. The four
   lines every migration's pull request states (ENGINEERING-STANDARDS §5: readers before writers) cover those by hand.
5. **The migration check reads SQL by its shape, not a parser.** An `UPDATE` inside a `WITH`, or SQL a function builds
   when it runs, passes unseen.
6. **Migrations 0001 to 0134 are trusted as they ran.** Four were edited after running in development (0021, 0029,
   0062, 0067) and 0039 to 0043 carry early times, so the runner checks order and unchanged text from 0135 on.

## 149. `D9-31`, `MED-02`, `MED-10`: what public media without the Worker leaves open — found 2026-11-17, open

Public media is served from the media bucket's own address behind Cloudflare's cache, and media bandwidth is no longer a
limit (the owner, 2026-11-17). What it leaves:

1. **Cloudflare's side is the owner's to switch** (DEPLOYMENT §8, "The media address's setup"): the bucket's custom
   domain in place of the Worker's, its CORS policy, the cache and header rules, Smart Tiered Cache, the token's Cache
   Purge permission with `CLOUDFLARE_ZONE_ID`, then the Worker, its KV namespace and dataset deleted, and the Workers
   Paid plan cancelled if nothing else uses it. Staging first. Until the switch, the Worker keeps serving and counting,
   and nothing reads what it counts.
2. **The old bandwidth tables stay** (`control.media_bandwidth`, `control.media_bandwidth_daily`,
   `control.media_usage_pull`, `control.tenants.auto_buy_bandwidth`). Since the small fixes of 2026-11-17 (migration
   0140) no code or schema names them, and a lapsed shop's rows stay with them; the release after drops them as the
   contract of 0140.
3. **A single file a seller deletes stays in Cloudflare's cache** until it expires: only a lapsed shop's whole folder is
   purged (MED-10). The Worker's cache kept such files too; a seller's own file is reached only by its exact address.
4. **A suspended or closed shop's files stay reachable** by their direct links (the owner's answer). Taking a shop's
   media down for abuse means deleting it, which purges the folder.
5. **The purge has no batching**: Cloudflare's free plan allows 5 purge requests a minute, and one lapsed shop is one
   request, retried by its job when refused. The edge cache of shop pages (9.10's next read) needs a queue that
   batches tags; this purge can join it.
6. ~~**A pack's size in Bangla**~~ Fixed by the small fixes of 2026-11-17: the usage page and its auto-buy switch
   write 1,00,000 in Bangla, as the add-ons sheet does (`formatCount`).

## 150. `D9-32`, `SFT-11`, `SFT-15`: what shop pages at Cloudflare's edge leave open — found 2026-11-17, open

A shop's pages are kept at Cloudflare's edge for every shopper who isn't signed in and reads Bangla, purged by tag when
what they show changes, and browsing a shop's storefront is no longer counted (the owner, 2026-11-14 and 2026-11-16).
What it leaves:

1. **Cloudflare's side is the owner's to switch** in production (DEPLOYMENT §9f): the wildcard record proxied, Full
   (strict), Always Online off, the two cache rules. Whether the Free plan takes the rule's cookie conditions is
   confirmed there; without them a kept Bangla page could reach an English or signed-in shopper, so nothing is switched
   on until it does.
2. **Staging can't show the edge**: its shop hosts are two levels down, which Cloudflare's free certificate doesn't
   cover. The production run's viral and flash-sale scenarios are the first real test (9.10's second pull request).
3. **Shops' own domains are rendered for every visit** (the owner's answer): a viral shop on its own domain reaches the
   server for each page. Cloudflare for SaaS would put them behind the edge. Since D9-33 the storefront answers them
   from its own copies (§151), so each page is drawn once while it's fresh, though every visit still reaches the server.
4. **"Load more" and the cart aren't kept**: a shopper scrolling past a list's first page asks the server for each next
   page (`/api/products`), as before.
5. **A `?v=` link and the remembered area come after the first paint** on a kept page: the page opens on the product's
   first choice and photo and the shop's highest charge, then the browser applies the link's design and size and the
   area's exact charge, within a second or two on a slow phone. A page rendered for one shopper still opens on them.
6. **A suggestion rail can be up to 5 minutes late with a new product**: listing pages are purged when a product is
   added, hidden or shown, product pages (whose "You may also like" lists a category's products) only for products they
   already show.
7. **While orders can't be saved (D9-14)**, a shop's pages show that line and so are kept nowhere: every visit renders
   at the server until the pause ends.
8. **Purges share 5 calls a minute** with a lapsed shop's media purge, 100 tags each. Past about 500 tags a minute
   they wait their turn, and a page then lasts at most its 5 minutes.
9. **The server still answers callers who skip the edge** by its address; the per-visitor limits apply to them as
   before. Accepting shop hosts only from Cloudflare's addresses would close that.
10. **A new shop name or Meta pixel can reach a kept page a minute late**: the purge goes out about 5 seconds after the
    change, while another API process may still hold the old name (the public key's shop cache) or pixel for up to a
    minute, and a page built in that minute is kept up to its 5 minutes.
11. **Tax classes and the shop's payment methods queue no purge**: shown prices already include tax, a product's
    delivery charge with its tax lines lasts at most 5 minutes, and payment methods show only at checkout, which is
    never kept.

## 151. `D9-33`, `RED-01`: what the storefront's own page copies leave open — found 2026-11-18, open

The storefront keeps each page every shopper of its shop sees alike in a Redis of its own, cleared by the edge's tags
(the owner, 2026-11-18). What it leaves:

1. **RED-01 says one Redis.** The page cache is a second instance, so a full cache can never evict a limit; the limits'
   instance is unchanged. The SRS isn't edited (D9-33 records the amendment).
2. **Nothing watches the page cache's Redis.** The monitor (Slice 9.6) reads the limits' Redis only. A page cache that
   stops answering costs speed, not sales: every page is drawn as before, and each storefront process says so once a
   minute (`page cache: … without Redis`). Add it to the monitor if the figures ever matter.
3. **A server set up before this release runs make-env.sh again** to turn it on (deploy/README.md "Redis"); until then
   deploy.sh leaves it off and says so. Staging needs that once.
4. **A clearing that fails is logged, not retried**, so Cloudflare's purge isn't held up by it: a copy it missed lasts
   at most its lifetime, and Cloudflare may fetch it back once with what is left of that time.
5. **§150's items 6, 10 and 11 apply to the copies too**: a suggestion rail late with a new product, a shop name or
   pixel up to a minute late in a page drawn then, and a tax class's change unpurged, each for at most a page's lifetime.
6. **English pages and shops' own domains open as the edge's do** (§150 item 5): on the product's first choice and the
   highest charge, then the `?v=` link and the area in the browser.
7. **The API processes open a connection they never use**: they share `server.env` with the worker, which alone purges.

## 152. `SUP-04` to `SUP-06`: live chat instead of tickets — found 2026-11-27, open

The owner chose live chat between a shop and Lytro over the ticket inbox the SRS describes ("i prefer live chat for
now", 2026-11-27). `docs/LIVE-CHAT-PLAN.md` holds the decisions (LC-1 to LC-21). What it changes or leaves:

1. **SUP-04's tickets become one chat per shop**: a message, up to 3 photos, the person's name and role; no subject.
   The context SUP-04 attaches (the shop, its plan and state, recent errors) shows beside the chat in the console.
2. **SUP-05's inbox** becomes the console's chat inbox; canned replies are still to be decided (LC-10). No overdue flag
   against a response target.
3. **SUP-06's response targets per plan are not built.** The chat is a feature per plan and per shop instead (LC-2).
4. **History is kept 7 days** (LC-11), far shorter than a ticket's; a later dispute can't lean on an old chat.
5. **The AI answer path is not decided** (LC-21). The SRS has no requirement for it; it joins the SRS only if the owner
   wants it there.
6. **The privacy policy** needs a line that shop support messages may be processed by an AI provider, once the AI is on.

## 153. `TENANT-DASHBOARD-DESIGN §7.49`, `OPERATOR-CONSOLE-DESIGN §10h`: what the in-app tutorial videos leave open — found 2026-11-27, open

The tutorial videos were built in one PR on the owner's approval ("all point agreed", 2026-11-27). What they leave:

1. **A publish answers once the file is stored.** The console's request waits while the server reads the upload from
   the temporary bucket, re-wraps it and writes it to the public bucket. An 80 MB file over a slow link to R2 could pass
   Cloudflare's 100-second limit on a proxied request: the console then shows an error although the server finishes and
   the next read of the page shows the part live. A job with a "processing" state would remove the wait.
2. **The cover is the first frame.** A video that opens on black gets a black cover; the owner's exports open on their
   title frame. A cover chosen in the console is not built.
3. **The wallet step's bKash and Nagad chips** (§7.49a) wait for those videos and a drawing of two chips on one step.
4. **A removed or replaced file stays in Cloudflare's cache** after its 7 days, until Cloudflare drops it: nothing links
   to its name any more, so no one is served it.
5. **Watched marks and hidden screens are not in the shop's data export**: they are each person's own viewing marks,
   not the shop's records.

## 154. `ONBOARDING-FLOW-DESIGN §7.2`: what the seller-only sample products leave open — found 2026-12-01, open

The sample products were built as one platform catalogue drawn into the seller's preview (PR B, §7.3a). What they
leave:

1. ~~**Only clothing and cosmetics have sets of their own.**~~ **Closed 2026-12-02** (the owner: "must be looked like a
   real full shop"): every shop type has its own set of 18 to 20 products in six categories, with sizes, colours,
   packs or storage where natural, some on sale, a few low and one or two out of stock; a skipped type and "other"
   show a mixed general store drawn from six of them.
2. **The photos are borrowed from bonikai.shop** (clothing mostly, two bags, one cooker and the jewellery), by the
   owner's choice, **and from Pexels** (free licence) where bonikai has no clean photo, which is most types: bonikai's
   food, grocery, beauty and gadget photos are posters with text or branded copies. `docs/brand/sample-photos/onboarding-samples/
   SOURCES.md` names each photo's page and licence so any can be swapped. A few are stand-ins where no clean photo of
   the planned product exists (a stethoscope for a nebulizer, bandage strips for a first-aid box, a weighing scale for
   a hot-water bag, jhalmuri for chanachur, singara for nimki); the products are named for what the photo shows.
3. **The preview's hero and banners** are the shop's own starting design filled by the samples (an on-sale sample's
   name and price, the theme's offer lines), not the sketch's invented lines ("উৎসবের নতুন পোশাক").
4. **A sample order's pages last an hour** in the browser that placed it; after that its tracking link says the order
   is not found, as nothing was ever saved.
5. **The preview ends when its dashboard session does** (sign-out, expiry) or after a day; শপটা দেখুন starts a new one.

## 155. `MNU-01`, the product form v2 (PF-08, `pfw-addons`): an add-on's photo — found 2026-12-14, closed 2026-12-15

The owner's decision 9 gives an add-on a name, an extra price and an optional photo. Add-ons are built on the product's
modifier groups (MNU-01), and `tenant.modifier_options` had no column for a picture.

**Closed 2026-12-15 by the product form v2's pull request** (the owner approved the migration: "Include it in this PR"):
migration 0171 adds `modifier_options.image_id`, nullable, keyed to the shop's own media (deleting the image clears it)
and held to a ready image by 0065's trigger. The app's PF-08 and the web's add-ons card take a picture from the product's
photos or a new one; the product, its copy and the public product read it with its links; the storefront shows it small
and round beside the add-on. The order and the parcel label still name each add-on by its name only.

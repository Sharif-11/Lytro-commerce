# Orders past the plan's quota: masked, then unlocked or upgraded

Sketch for the owner's approval, 2026-12-16. No code yet. Screens: `oq-*` in `docs/brand/lytro-dashboard.html` (group
"Orders past the plan's quota") and `OQ-01`..`OQ-08` in `docs/brand/lytro-seller-app-v2.html`. Shots:
`Desktop/Lytro screenshots/over-quota/{web/phone,web/desktop,app}/`.

## 1. The owner's words (2026-12-16)

- "for trial, seller needs to upgrade to a plan, for basic and others we need to mask the orders exceeding quota and
  suggest upgrade or deduce per order credit"
- The button: "x credit diye order unlock korun" with an icon, then "thala not key": a padlock, not a key.

## 2. Today (production, before this change)

- Limits count an order when it is **handled** (shipped or handed over), never when it arrives
  (`apps/server/src/modules/orders/services/handling-quota.ts`).
- Trial: `orders_total` 5, a hard refusal on the 6th shipment.
- Per day: Basic 10, Starter 30, a hard refusal ("কাল আবার পাঠানো যাবে").
- Per month: Basic 100, Starter 300, allowed with a prompt (`order_limit_mode` = `allow_with_prompt`).
- No add-on raises orders. Pay-as-you-go already has a built order lock (`tenant.orders.access`, migration
  0152_payg_fair_use; `order-access-steps.ts`, `order-mask.ts`, `fair-use-rules.ts`; the dashboard's
  `order-access.tsx`, `order-locked-line.tsx`). PAYG's switch is off on production and no shop is on PAYG.

## 3. My reading, point by point (for approval)

| # | Reading | Why |
|---|---|---|
| OQ-1 | **What counts is orders received**, from the storefront, landing pages and the public API, in the shop's usage cycle (the plan month; a trial's whole life). Orders the seller types in New order are never masked and never counted: they typed the customer in. | Masking happens when an order arrives, so the count must be of arrivals, not of shipments. |
| OQ-2 | **Paid plans (Basic, Starter, Growth, Pro): an order past the month's quota arrives locked.** Shown: items (photos, chips, prices), totals, delivery zone and charge, payment kind, the district, the order number and time. Masked: the name (first letter, `র•••`) and the phone (`017•••••567`). Hidden: the full address and the shopper's note. Locked: call, WhatsApp, fraud check, courier booking, print label, confirm, record a payment, the tracking share by WhatsApp. Cancel stays free. | The same split as PAYG's PF-21: the seller can judge the order and see it's real, but can't reach the customer for free. |
| OQ-3 | **Two ways out on every locked order:** "{X} ক্রেডিট দিয়ে অর্ডার আনলক করুন" (open padlock) and "আপগ্রেড করুন". One unlock opens everything at once (name, phone, address, note, every action): no two steps as in PAYG. | The owner: "suggest upgrade or deduce per order credit". |
| OQ-4 | **The price of one unlock: ৳10 = 1,000 credits**, a platform rate the operator sets in the console (`quota_unlock`). | PAYG's whole order cost (৳7 + ৳3); a Basic shop's 5,000 monthly credits unlock 5 orders. **Question 3.** |
| OQ-5 | **Trial: past its 5 orders, an order arrives locked with only "প্ল্যান নিন"**; no credit unlock. Choosing a plan unlocks them within the new plan's quota. | The owner: "for trial, seller needs to upgrade to a plan". |
| OQ-6 | **The per-day hard stop goes for paid plans.** The month's quota with masking replaces it. A trial keeps its total. | A daily wall stops a seller on their best day; masking already protects the quota. |
| OQ-7 | **Upgrading mid-month unlocks the locked orders that fit the new quota, oldest first, free.** Starter's 300 opens the 3 locked at 103/100 at once. | The plan covers them, as PF-33 did for PAYG. |
| OQ-8 | **An optional switch on the Usage page: "কোটা শেষ হলে নিজে থেকে ক্রেডিট দিয়ে অর্ডার আনলক করুন"**, OFF by default. On: each new order past the quota is unlocked as it arrives while credits last; with too few credits it stays locked. It changes only orders arriving after it's turned on. | A busy seller doesn't tap each one. **Question 1.** |
| OQ-9 | **A new month: locked orders from last month stay locked** (credits or upgrade); the new month's quota counts only new orders. | No order changes its rule after it arrives. **Question 2.** |
| OQ-10 | **The shopper sees nothing different.** Their order is placed, their tracking page and their SMS work as today. | The limit is between Lytro and the seller. |
| OQ-11 | **The seller's alerts:** the new-order push, SMS and email for a locked order say it's over the quota and carry no name or phone ("নতুন অর্ডার · লক করা, এই মাসের কোটা শেষ"). | PF-7: masked everywhere until unlocked. |
| OQ-12 | **Home shows one card** once anything is locked: "এই মাসের 100টা অর্ডার শেষ · Nটা অর্ডার লক করা", with "{N×1,000} ক্রেডিট দিয়ে সব অর্ডার আনলক করুন" and "আপগ্রেড করুন". | The owner sees it the moment they open the app. |
| OQ-13 | **The order list:** a locked row shows a closed padlock and the masked phone where the name goes, the district, the item and amount, a "লক করা" status; a line on top says how many are locked with "সব আনলক"; a "লক করা" filter chip. Search finds a locked order by its number only. | PF-25, PF-26. |
| OQ-14 | **Usage shows orders received this month against the plan** ("103 / 100 · 3টা লক করা"), with the upgrade and the unlock links; no "today's orders" row on a paid plan. | LIM-02, now counting arrivals. |
| OQ-15 | **Who may unlock:** whoever may manage billing (the owner, and staff given billing). Other staff see the lock and "আনলক বা আপগ্রেড শপের মালিক করতে পারবেন। মালিককে বলুন।" | Unlocking spends the shop's credits. |
| OQ-16 | **Icons (the owner: "thala not key"):** a CLOSED padlock marks a locked row, the order's status chip and the masked customer; an OPEN padlock leads every unlock button. | Locked vs. the way to unlock, at a glance. |

## 4. Every other case, with my reading

| Case | Reading |
|---|---|
| Warnings before the quota | At 80% and 100% of the month's orders, in the app, push and email, as LIM-01 does today. |
| Not enough credits | The order stays locked, never lost. The card says how many it needs and how many there are, with "ক্রেডিট টপ-আপ" and "আপগ্রেড করুন" (`oq-low`, `OQ-06`). |
| Two staff tap unlock at once, or a double tap | One charge, under the order's row lock, as PAYG's steps do. |
| A shopper cancels a locked order (tracking page) | Cancelled as today; nothing charged. |
| The seller cancels a locked order | Free, no unlock needed. |
| A locked order later cancelled or returned after unlocking | The unlock is not refunded (PF-6). The confirm says so. |
| A verified advance payment on a locked order (trust-first) | The order unlocks free: the shopper has paid, the seller must handle it. Its sender number stays masked until then. |
| Public-key API orders | Count and lock like storefront orders. A secret-key read of a locked order returns the masked fields. |
| A combo | One order, one unlock, however many items. |
| Fraud check | Locked with the order (it needs the phone). After unlocking it runs as today. |
| Duplicates (the same phone twice) | Each order counts and unlocks on its own; nothing says it's the same customer while locked. |
| A shop downgrading mid-month | Takes effect at the next period, as today; this month's quota stays. |
| A shop moving to a bigger plan by trust-first activation | Unlocks within the new quota at activation (OQ-7). |
| Read-only / grace | As today: orders keep arriving; masking still applies past the quota. |
| The ledger | One line per unlock, "অর্ডার আনলক", with the order number; "সব আনলক" writes one line per order. |
| Rounding | Whole credits; no partial unlock. |
| The operator console | The order shows "লক করা (কোটার বাইরে)"; the shop page shows locked orders this month and unlocks spent. |
| CSV export, print, labels, invoices | Masked values; labels and invoices hidden until unlocked (PF-29). |
| The Play build (status only) | The card shows "আপগ্রেড করুন" → status/support (no buying in Play); the credit unlock stays (credits are already owned, nothing is bought). To confirm at build. |

## 5. What changes underneath

- **Counting:** a new count of orders received per usage cycle (storefront, landing, API; not dashboard-typed), beside
  today's handled count. The monthly quota and the trial total use it; the per-day refusal is removed for paid plans.
- **Locking on arrival:** `accessForNewOrder` gains the quota rule: a received order past the period's quota (or a
  trial's total) arrives `locked`. Reuses `tenant.orders.access` (no new column). A new reason for the lock is needed so
  the right card shows (`quota` vs PAYG): **one migration, kind add** — `tenant.orders.lock_reason` text null
  (`payg` | `quota`), expand-only, readers first.
- **Unlocking:** a single step for quota locks (`open` at once), charged from credits through the balance ledger with a
  new `LedgerEntryType.QuotaUnlock` and a new rate `quota_unlock` (৳10). Plan activation unlocks within the new quota.
- **Settings:** shop setting `auto_unlock_over_quota` (default false); platform rate `quota_unlock`; the per-day limit
  ignored for paid plans.
- **Masking:** the existing `OrderMask` applies to `locked` orders whatever the reason.
- **Screens:** dashboard order page, list, Home, Usage; seller app order, list, sheet, Home; console order and shop.

## 6. Screens

**Dashboard (`docs/brand/lytro-dashboard.html`):**
- `oq-orders`: the list with two locked rows (closed padlock, `017•••••567`, district), the typed takeaway open, the line
  on top, the "লক করা" chip; the locked order beside it on a computer.
- `oq-order`: the locked order: the card with both buttons, the masked customer, items as chips, totals.
- `oq-unlock`: the confirm dialog: 1,000 credits, what is left, no refund.
- `oq-unlocked`: the order as any other, toast "অর্ডার আনলক হয়েছে · 1,000 ক্রেডিট কাটা হয়েছে".
- `oq-low`: not enough credits: top up or upgrade.
- `oq-staff`: a staff member without billing: ask the owner.
- `oq-trial`: a trial past its 5 orders: "প্ল্যান নিন" only.
- `oq-home`: Home's card: unlock all with credits, or upgrade.
- `oq-unlock-all`: unlock all three (dialog).
- `oq-usage`: orders received 103 / 100, no day's limit, the switch off.
- `oq-auto`: the switch on.

**Seller app (`docs/brand/lytro-seller-app-v2.html`):**
- `OQ-01` orders, two locked; `OQ-08` the same on a trial.
- `OQ-02` the locked order; `OQ-03` the unlock sheet; `OQ-07` unlocked (snackbar).
- `OQ-04` Home's card; `OQ-05` trial; `OQ-06` not enough credits.

**Words (all new screens):** "অর্ডারটি লক করা"; "এই মাসের 100টা অর্ডার শেষ, তাই কাস্টমারের নাম, নম্বর আর ঠিকানা ঢাকা।
প্রোডাক্ট, দাম আর জেলা দেখা যাচ্ছে।"; "1,000 ক্রেডিট দিয়ে অর্ডার আনলক করুন"; "3,000 ক্রেডিট দিয়ে সব অর্ডার আনলক করুন";
"আপগ্রেড করুন"; "প্ল্যান নিন"; "ক্রেডিট টপ-আপ"; "অর্ডারটি আনলক করবেন?"; "পরে ক্যানসেল বা রিটার্ন হলেও ক্রেডিট ফেরত
হবে না।"; "অর্ডার আনলক হয়েছে · 1,000 ক্রেডিট কাটা হয়েছে"; "পুরো ঠিকানা আর কাস্টমারের নোট অর্ডার আনলক করলে দেখা যাবে।";
"কোটা শেষ হলে নিজে থেকে ক্রেডিট দিয়ে অর্ডার আনলক করুন"; "আনলক বা আপগ্রেড শপের মালিক করতে পারবেন। মালিককে বলুন।";
"ট্রায়ালের 5টা অর্ডার শেষ, তাই কাস্টমারের নাম, নম্বর আর ঠিকানা ঢাকা। একটা প্ল্যান নিলে লক করা অর্ডারগুলো খুলে যাবে।"

## 7. Questions for the owner

1. **The auto-unlock switch (OQ-8):** add it, off by default? (Mine: yes.)
2. **A new month (OQ-9):** last month's locked orders stay locked until unlocked or upgraded? (Mine: yes.)
3. **The unlock price (OQ-4):** ৳10 = 1,000 credits per order? (Mine: yes; the console can change it.)
4. **The per-day limit (OQ-6):** drop it on paid plans? (Mine: yes.)
5. **A verified advance payment on a locked order:** unlock it free? (Mine: yes.)

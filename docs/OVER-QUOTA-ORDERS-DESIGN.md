# Past a plan's limits: orders masked, products and storage for credits, downgrades that fit

Sketch for the owner's approval, 2026-12-16. No code yet. Screens: `oq-*` in `docs/brand/lytro-dashboard.html` (group
"Orders past the plan's quota") and `OQ-01`..`OQ-08`, `OQ-P1`..`OQ-P4`, `OQ-S1`..`OQ-S2`, `OQ-D1`..`OQ-D2` in `docs/brand/lytro-seller-app-v2.html`. Shots:
`Desktop/Lytro screenshots/over-quota/{web/phone,web/desktop,app}/`.

## 1. The owner's words (2026-12-16)

- "for trial, seller needs to upgrade to a plan, for basic and others we need to mask the orders exceeding quota and
  suggest upgrade or deduce per order credit"
- The button: "x credit diye order unlock korun" with an icon, then "thala not key": a padlock, not a key.
- "here i want every plan can deduce credit for products, orders exceeding quota. after exceeding quota we suggest
  upgrade or use or top up credit."
- "yes, if there is add on then we suggest it also if applicable"
- "here for storage there is a credit deduction rule also, for example per mb 10 credit, rounded up always"
- "if a product added then we deduct for both product and storage"
- "vhora => full, here storage add on unit is mb please not gb": the words say ফুল, never ভরা; storage is always in MB.
- "during downgrade we need to consider storage and product count carefully … he can't downgrade because he needs to
  erase products or delete photo or video to satisfy the plans limit"
- "you don't need to say i will round up, 2.4 to 3, just say the final one 3mb" and "the seller does not bother about in
  detail technical specification"
- The locked card: "ei masher x ta order shesh, thai customer er naam, phone number, thikana lock kore" → "এই মাসের
  100টা অর্ডার শেষ, তাই কাস্টমারের নাম, ফোন নম্বর, ঠিকানা লক করা হয়েছে।" (never "ঢাকা" for hidden: it reads as Dhaka).

**The seller's words follow one rule:** what is full, the final cost, the buttons. Rounding, how storage is measured,
what counts and "per upload" are rules for the build (below), never words on a screen: storage shows the final MB
only ("ছবি · 3 MB: 30 ক্রেডিট").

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
| OQ-4 | **The price of one unlock: ৳10 = 1,000 credits**, a platform rate the operator sets in the console (`quota_unlock`). | PAYG's whole order cost (৳7 + ৳3); a Basic shop's 5,000 monthly credits unlock 5 orders. **Question 5.** |
| OQ-5 | **Trial: past its 5 orders, an order arrives locked with only "প্ল্যান নিন"**; no credit unlock. Choosing a plan unlocks them within the new plan's quota. | The owner: "for trial, seller needs to upgrade to a plan". |
| OQ-6 | **The per-day hard stop goes for paid plans.** The month's quota with masking replaces it. A trial keeps its total. | A daily wall stops a seller on their best day; masking already protects the quota. |
| OQ-7 | **Upgrading mid-month unlocks the locked orders that fit the new quota, oldest first, free.** Starter's 300 opens the 3 locked at 103/100 at once. | The plan covers them, as PF-33 did for PAYG. |
| OQ-8 | **An optional switch on the Usage page: "কোটা শেষ হলে নিজে থেকে ক্রেডিট দিয়ে অর্ডার আনলক করুন"**, OFF by default. On: each new order past the quota is unlocked as it arrives while credits last; with too few credits it stays locked. It changes only orders arriving after it's turned on. | A busy seller doesn't tap each one. **Question 3.** |
| OQ-9 | **A new month: locked orders from last month stay locked** (credits or upgrade); the new month's quota counts only new orders. | No order changes its rule after it arrives. **Question 4.** |
| OQ-10 | **The shopper sees nothing different.** Their order is placed, their tracking page and their SMS work as today. | The limit is between Lytro and the seller. |
| OQ-11 | **The seller's alerts:** the new-order push, SMS and email for a locked order say it's over the quota and carry no name or phone ("নতুন অর্ডার · লক করা, এই মাসের কোটা শেষ"). | PF-7: masked everywhere until unlocked. |
| OQ-12 | **Home shows one card** once anything is locked: "এই মাসের 100টা অর্ডার শেষ · Nটা অর্ডার লক করা", with "{N×1,000} ক্রেডিট দিয়ে সব অর্ডার আনলক করুন" and "আপগ্রেড করুন". | The owner sees it the moment they open the app. |
| OQ-13 | **The order list:** a locked row shows a closed padlock and the masked phone where the name goes, the district, the item and amount, a "লক করা" status; a line on top says how many are locked with "সব আনলক"; a "লক করা" filter chip. Search finds a locked order by its number only. | PF-25, PF-26. |
| OQ-14 | **Usage shows orders received this month against the plan** ("103 / 100 · 3টা লক করা"), with the upgrade and the unlock links; no "today's orders" row on a paid plan. | LIM-02, now counting arrivals. |
| OQ-15 | **Who may unlock:** whoever may manage billing (the owner, and staff given billing). Other staff see the lock and "আনলক বা আপগ্রেড শপের মালিক করতে পারবেন। মালিককে বলুন।" | Unlocking spends the shop's credits. |
| OQ-16 | **Icons (the owner: "thala not key"):** a CLOSED padlock marks a locked row, the order's status chip and the masked customer; an OPEN padlock leads every unlock button. | Locked vs. the way to unlock, at a glance. |

## 3a. The rule for every limit (the owner: upgrade, use credits, top up, and the add-on if there is one)

Every prompt where a plan's limit is reached offers the same ways, in the same order and words:
1. **use credits**, where the limit has a per-use credit charge ("{X} ক্রেডিট দিয়ে …", open padlock);
2. **"আপগ্রেড করুন"**;
3. **"ক্রেডিট টপ-আপ"**; when credits are short it leads, and the credits button stays, greyed;
4. **the matching add-on**, when one exists for that limit, bought from credits.

A trial is the exception: "প্ল্যান নিন" only.

| Limit | Per-use credits | Add-on (production) | The prompt offers |
|---|---|---|---|
| Orders a month | 1,000 a locked order (OQ-4) | none today | unlock with credits, upgrade, top up (an extra-orders add-on: question 8) |
| Products | 1,000 a product, once (OQ-P1); with its photos past storage, one total (OQ-P8) | এক্সট্রা প্রোডাক্ট +500, ৳149 | add with credits, upgrade, top up, the +500 add-on (and the storage add-on when photos are past it) |
| Storage | 10 a MB past the limit, rounded up, once per upload (OQ-S) | এক্সট্রা স্টোরেজ +1,024 MB, ৳29 | continue with credits, upgrade, top up, the +1,024 MB add-on (`oq-storage`, `oq-s-*`) |
| Staff seats | none | এক্সট্রা সিট +1, ৳49 | the seat add-on, upgrade, top up |
| API requests | none | API রিকোয়েস্ট প্যাক +100,000, ৳20 | the pack, upgrade, top up |
| Address reads from a message | per read, as today | মেসেজ থেকে ঠিকানা পড়া 200, ৳20 | the reads add-on, top up |
| Brand identity | n/a, a feature | ৳149 feature | unchanged: buy the feature or upgrade |
| Trial (orders 5, and the rest) | none | none | "প্ল্যান নিন" only |

## 3b. Products past the plan's products (OQ-P)

| # | Reading | Why |
|---|---|---|
| OQ-P1 | **Saving a product past the plan's products is not refused.** A sheet says "আপনার প্ল্যানের 10টা প্রোডাক্ট ফুল।" with the three ways: "1,000 ক্রেডিট দিয়ে প্রোডাক্ট যোগ করুন" (open padlock), "আপগ্রেড করুন", "ক্রেডিট টপ-আপ", and under them "অনেক প্রোডাক্ট? +500 প্রোডাক্ট অ্যাড-অন · ৳149". What was typed stays on the form. | The owner: "every plan can deduce credit for products". |
| OQ-P2 | **A one-time charge per product past the limit, at creation:** ৳10 = 1,000 credits, the existing rate `payg_product_fee` (a console rate). Nothing monthly. | Reuses the built product fee (`PayAsYouGoBillingService.chargeProductCreationFee`), now for any plan past its limit. **Question 1.** |
| OQ-P3 | **Every way of adding reaches the same sheet:** the full form, quick add, the app's form and camera add, duplicating a product, the Facebook import and a bulk add (each product past the limit is charged; a bulk add shows the total first). | One rule, wherever a product is made. |
| OQ-P4 | **Deleting a product frees a slot** for the next one; no refund of a charge already taken. | Simple and fair; the charge was for adding. |
| OQ-P5 | **The ৳149 / +500 add-on stays** as the cheaper way for many products, offered in the same sheet. | 500 products for ৳149 beats ৳10 each past 15. **Question 2.** |
| OQ-P6 | **Staff without billing** see "নতুন প্রোডাক্ট যোগ করতে শপের মালিককে বলুন। আপনার লেখা প্রোডাক্টটা এই ফর্মে থাকবে।" | Adding past the limit spends credits. |
| OQ-P8 | **The product and its storage are charged together, once, at Save** (the owner: "we deduct for both product and storage"). The sheet lists the lines that apply: "প্রোডাক্ট: 1,000 ক্রেডিট", "ছবি · 3 MB: 30 ক্রেডিট", "মোট 1,030 ক্রেডিট", one button "1,030 ক্রেডিট দিয়ে প্রোডাক্ট যোগ করুন", the add-ons that apply (+500 products ৳149; +1,024 MB storage ৳29), upgrade, and top up. Only one limit reached: only its line. Photo uploads inside the product form pop no sheet of their own. | One decision for one product. |
| OQ-P9 | **Editing a product and adding photos past storage:** at Save, the storage line alone ("স্টোরেজ ফুল (50 MB)", 30 ক্রেডিট, "30 ক্রেডিট দিয়ে সেভ করুন"). | Nothing new about the product itself is charged. |
| OQ-P10 | **A product never saved charges nothing**: its uploads expire with the uploads bucket's 7 days. | Credits go only on Save. |
| OQ-P7 | **Usage shows "প্রোডাক্ট 10 / 10 · এরপর প্রতি প্রোডাক্ট 1,000 ক্রেডিট"** with upgrade, the add-on and top up. | LIM-02. |

## 3c. Storage past the plan (OQ-S)

| # | Reading | Why |
|---|---|---|
| OQ-S1 | **An upload past the plan's storage (Basic 50 MB) is not refused; it costs credits: 10 credits a MB, rounded UP, once at upload,** on the part past the limit only. 49.5 of 50 MB used + a 2 MB photo = 1.5 MB over → 2 MB → 20 credits; a 0.3 MB photo wholly over → 1 MB → 10 credits. A console rate `storage_per_mb` (৳0.10). | The owner: "per mb 10 credit, rounded up always". |
| OQ-S2 | **The size counted is what storage already counts**: every stored object of the upload after the media worker's processing (the picture, its thumbnail, a video's poster), the same sum `media_objects.bytes` the usage page shows. | One number for the limit and the charge. |
| OQ-S3 | **Deleting files frees space; no refund.** | The charge was for storing it then. |
| OQ-S4 | **Outside the product form, the first upload past the limit shows a sheet**: "স্টোরেজ ফুল (50 MB)", "20 ক্রেডিট দিয়ে চালিয়ে যান" (open padlock), "আপগ্রেড করুন", "ক্রেডিট টপ-আপ" (leading when short), "বেশি ছবি? এক্সট্রা স্টোরেজ · +1,024 MB · ৳29", and a switch "স্টোরেজ ফুল থাকলে প্রতিবার না জিজ্ঞেস করে ক্রেডিট কাটুন" (off). Inside the product form: no sheet per upload; the Save charges once (OQ-P8). | **Question 9** (the switch). |
| OQ-S5 | **Several files at once: one sheet with the total.** | One decision. |
| OQ-S6 | **Videos and posters count the same.** | Bytes are bytes. |
| OQ-S7 | **The Play build:** no top-up, add-on or upgrade (status only, PL-14: "জায়গা করতে পুরোনো ছবি ডিলিট করুন।"). Spending credits the seller already has is not buying, so "চালিয়ে যান" with credits stays (`OQ-S2`). | Google Play's payments policy covers buying, not spending. **Question 10.** |
| OQ-S8 | **What counts toward storage (from the code):** product photos and videos (`product_image`, `product_video`, with thumbnails and posters), category pictures, swatch pictures, size-chart pictures, the shop's logo — every `media_objects` row of the shop. **Not counted:** live-chat photos (`control.chat_photos`, a private bucket, deleted sooner), payment evidence (the evidence bucket), uploads never saved (the uploads bucket, deleted after 7 days). Storefront banners use the shop's own pictures, so they count as those pictures. | MED-03's purposes and the storage sum in `media.repository.ts`. |
| OQ-S9 | **Usage shows "স্টোরেজ 50 / 50 MB · এরপর প্রতি MB 10 ক্রেডিট"** with the +1,024 MB add-on, upgrade and top up. | LIM-02, in MB. |

## 3d. A move to a lower plan (the owner: "he can't downgrade because he needs to erase products or delete photo or video to satisfy the plans limit")

**Today (from the code):** a downgrade is never blocked. It is scheduled for the period's end (DWN-01, DWN-02); the
plan page lists the limits the lower plan would leave the shop over (DWN-03, `DowngradeService.preview`); after the
switch the shop gets 30 days and a checklist to fix them, then a final warning (DWN-12, DWN-14). The products count is
every product not deleted, **archived included** (`countLiveProducts`). There is no "biggest files" list today; Usage
shows only the total.

| # | Reading | Why |
|---|---|---|
| OQ-D1 | **A move to a plan with lower limits is allowed only when what the shop holds fits it:** products, storage in MB and staff seats (paired Listener phones too, where the plan limits them). Orders don't block: they start again each month. The add-ons the shop has and keeps renewing count toward the lower plan's limits (as DWN-03 does). No credits can buy past it: the seller deletes. | The owner's rule. Replaces the 30-day checklist (DWN-12) for new downgrades. |
| OQ-D2 | **The plan page shows the lower plan with its button off and what to do, in numbers:** "বেসিকে যেতে আগে এগুলো কমান:" then "40টা প্রোডাক্ট ডিলিট করুন (আছে 50, বেসিকে 10) · প্রোডাক্ট দেখুন ›", "200 MB ছবি-ভিডিও মুছুন (আছে 250 MB, বেসিকে 50 MB) · বড় ফাইলগুলো দেখুন ›", "1 জন স্টাফ সরান (আছে 2, বেসিকে 1) · টিম দেখুন ›". Each line turns green as it fits; when all fit, the button turns on: "মেয়াদ শেষে বেসিকে যান" ("9 Nov-এ বেসিকে যাবে।"). | The seller sees exactly what to delete and where. |
| OQ-D3 | **"বড় ফাইলগুলো" is new:** on Usage, the shop's files biggest first (each with where it's used, its MB, and Delete), so a few videos free the most. | No such list exists today. |
| OQ-D4 | **Checked again at the switch.** The move happens at the period's end; if the shop has grown past the lower plan by then, the move doesn't happen, the shop stays on its plan for the next period (renewing as it was set), and the seller is told why in the app, by push and by SMS/email. | Usage can grow after choosing. |
| OQ-D5 | **Not a downgrade:** a renewal into a newer version of the SAME plan whose limits the operator lowered (e.g. Basic with 10 products). Existing products and storage stay; only new ones cost credits (OQ-P, OQ-S). | **Question 11.** |
| OQ-D6 | **The first plan after a trial** (a trial's products are unlimited): my reading, the same fit rule — e.g. 15 products can't pick Basic's 10; the plan page says which plan fits ("আপনার শপের সাথে মেলে: Starter") and what to delete for Basic. The other way: let them in and charge credits for the extra products. | **Question 12.** |
| OQ-D7 | **Archived products:** my reading, they stop counting toward the products limit (today they count), so archiving also helps a shop fit. | **Question 13.** |
| OQ-D8 | **The Play build:** the plan page is status only (no move between plans), so this shows only on the web and the download app. | PLAY-RELEASE-PLAN §2. |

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
| Products: a plan change lowers the limit below the current count | Existing products stay as they are; only new ones charge. |
| Products: credits run out while adding | That product's sheet shows top up leading; the products already added stay. |
| Products: archived products | Don't count toward the limit. Restoring an archived product while the plan is full charges like adding one. |
| Products: a combo | Counts as one product, like any other. |
| Products: the shop's sample products (new shops) | Don't count; they are removed when the seller adds their own. |
| Products: a duplicate | Counts as adding; past the limit it shows the sheet. |
| Products: a bulk add or the Facebook import past the limit | One sheet with the total ("5টা প্রোডাক্ট · 5,000 ক্রেডিট"), then each product charged as it's made; a product that can't be paid for stays a draft. |
| Storage: a plan change lowers the storage below what is stored | Nothing is deleted or charged; only new uploads past the new limit charge. |
| Storage: credits run out during an upload | The sheet shows top up leading; the file isn't kept until it's paid for or space is freed. |
| Storage: the auto switch on and credits run out | The next upload past the limit shows the sheet again. |
| Storage: the Facebook import past the limit | Counted like a product's photos, in the import's one total. |
| Downgrade: the shop deletes enough, then adds again before the switch | Checked again at the switch (OQ-D4): it doesn't move, and says why. |
| Downgrade: cancelling a scheduled move | As today (DWN-04). |
| Downgrade: an upgrade while a move is scheduled | The upgrade wins and the move is cancelled, as today (UPG-13). |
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
- **Products past the limit:** the products limit stops refusing; a product made past it is charged at creation through
  the existing `chargeProductCreationFee` (`payg_product_fee`, ৳10), now for any plan past its limit, in the same
  transaction as the product (a failed save takes its charge with it). Archived products leave the count.
- **Storage past the limit:** the upload check (STO-03, under the storage lock) stops refusing past the limit; the part
  past it is charged in whole MBs at the new rate `storage_per_mb` (৳0.10), a new `LedgerEntryType.StorageOver`. Uploads
  inside the product form are held and charged with the product's Save, in one total. Shop setting
  `auto_pay_storage` (default false).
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
- `oq-p-quick`: quick add, the product alone past the products: 1,000 credits, upgrade, top up, the ৳149 add-on.
- `oq-p-both`, `oq-p-form`: quick add and the full form, the product AND its photos past storage: one sheet, 1,030.
- `oq-p-edit`: editing a product, new photos past storage: the storage line alone, 30 credits.
- `oq-p-low`: credits short: top up leads; `oq-p-staff`: ask the owner; `oq-p-added`: added (toast).
- `oq-s-upload`, `oq-s-low`: storage past the plan outside a product (a category's picture): 2 MB counted, 20 credits.
- `oq-storage`: the same rule on Usage's storage card: the +1,024 MB add-on, upgrade, top up.
- `oq-down`, `oq-down-half`, `oq-down-ok`: the plan page, Basic blocked with what to delete and links; part done; fits.
- `oq-files`: the biggest files first (new), delete to free MB.
- `oq-usage` also shows "প্রোডাক্ট 10 / 10 · এরপর প্রতি প্রোডাক্ট 1,000 ক্রেডিট" and "স্টোরেজ 50 / 50 MB · এরপর প্রতি MB 10 ক্রেডিট".

**Seller app (`docs/brand/lytro-seller-app-v2.html`):**
- `OQ-01` orders, two locked; `OQ-08` the same on a trial.
- `OQ-02` the locked order; `OQ-03` the unlock sheet; `OQ-07` unlocked (snackbar).
- `OQ-04` Home's card; `OQ-05` trial; `OQ-06` not enough credits.
- `OQ-P1` the product and its photos past the limits: one sheet, 1,030; `OQ-P2` short; `OQ-P3` staff; `OQ-P4` editing, storage alone.
- `OQ-D1` the plans screen, Basic blocked with what to delete; `OQ-D2` it fits, the button on.
- `OQ-S1` storage past the plan outside a product (a category's picture); `OQ-S2` the Play build.

**Words (all new screens):** "অর্ডারটি লক করা"; "এই মাসের 100টা অর্ডার শেষ, তাই কাস্টমারের নাম, ফোন নম্বর, ঠিকানা লক
করা হয়েছে।"; "ট্রায়ালের 5টা অর্ডার শেষ, তাই কাস্টমারের নাম, ফোন নম্বর, ঠিকানা লক করা হয়েছে।"; "1,000 ক্রেডিট দিয়ে অর্ডার আনলক
করুন"; "3,000 ক্রেডিট দিয়ে সব অর্ডার আনলক করুন"; "আপগ্রেড করুন"; "ক্রেডিট টপ-আপ"; "প্ল্যান নিন"; "অর্ডারটি আনলক
করবেন?"; "1,000 ক্রেডিট কাটা হবে, থাকবে 3,350 ক্রেডিট। ক্রেডিট ফেরত হবে না।"; "অর্ডার আনলক হয়েছে · 1,000 ক্রেডিট কাটা
হয়েছে"; "আনলক করলে পুরো ঠিকানা দেখা যাবে।"; "আনলক করতে মালিককে বলুন।"; "ফেক মনে হলে আনলক না করে ক্যানসেল করুন।";
"আপনার প্ল্যানের 10টা প্রোডাক্ট ফুল।"; "প্রোডাক্ট: 1,000 ক্রেডিট"; "ছবি · 3 MB: 30 ক্রেডিট"; "মোট 1,030 ক্রেডিট"; "1,030
ক্রেডিট দিয়ে প্রোডাক্ট যোগ করুন"; "30 ক্রেডিট দিয়ে সেভ করুন"; "স্টোরেজ ফুল (50 MB)"; "20 ক্রেডিট দিয়ে চালিয়ে যান";
"অনেক প্রোডাক্ট? +500 প্রোডাক্ট অ্যাড-অন · ৳149"; "বেশি ছবি? এক্সট্রা স্টোরেজ · +1,024 MB · ৳29"; "স্টোরেজ ফুল থাকলে
প্রতিবার না জিজ্ঞেস করে ক্রেডিট কাটুন"; "নতুন প্রোডাক্ট যোগ করতে মালিককে বলুন।"; "বেসিকে যেতে আগে এগুলো কমান:"; "40টা
প্রোডাক্ট ডিলিট করুন (আছে 50, বেসিকে 10)"; "200 MB ছবি-ভিডিও মুছুন (আছে 250 MB, বেসিকে 50 MB)"; "1 জন স্টাফ সরান
(আছে 2, বেসিকে 1)"; "মেয়াদ শেষে বেসিকে যান"; "9 Nov-এ বেসিকে যাবে।"; "বড় ফাইলগুলো"; "বেসিকে যেতে আর 120 MB মুছুন।"

## 7. Questions for the owner

1. **Products:** ৳10 = 1,000 credits per product past the limit, once at creation? (Mine: yes.)
2. **Products:** keep the ৳149 / +500 add-on beside it? (Mine: yes.)
3. **Orders:** the auto-unlock switch, off by default? (Mine: yes.)
4. **Orders:** last month's locked orders stay locked until unlocked or upgraded? (Mine: yes.)
5. **Orders:** ৳10 = 1,000 credits per order unlock? (Mine: yes.)
6. **Orders:** drop the per-day order limit on paid plans? (Mine: yes.)
7. **Orders:** a verified advance payment unlocks its order free? (Mine: yes.)
8. **Orders:** an extra-orders add-on (e.g. +100 orders for ৳99)? None exists today, so none is drawn.
9. **Storage:** the switch "স্টোরেজ ফুল থাকলে প্রতিবার না জিজ্ঞেস করে ক্রেডিট কাটুন", off by default? (Mine: yes.)
10. **Play build:** spending credits the seller already has (unlock, add, continue) stays, with no top-up, add-on or upgrade? (Mine: yes; Google's rule is about buying.)
11. **Downgrade, the same plan made smaller** (e.g. Basic now 10 products): not a downgrade, so existing products and
    storage stay and only new ones cost credits? (Mine: yes.)
12. **Downgrade, the first plan after a trial:** the fit rule (15 products can't pick Basic's 10 until 5 are deleted, the
    page names the plan that fits), or let them in and charge credits for the extra? (Mine: the fit rule.)
13. **Archived products:** stop counting toward the products limit (they count today)? (Mine: yes.)

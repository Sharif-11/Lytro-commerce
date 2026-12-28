# Past a plan's limits: orders masked, products and storage for credits, smaller plans for a fee

Sketch for the owner's approval: drawn 2026-12-16, redrawn 2026-12-22 with the owner's answers of 2026-12-21 and 2026-12-22
(section 7).
No code yet. Screens: `oq-*` in `docs/brand/lytro-dashboard.html` (group "Orders past the plan's quota") and `OQ-01`..`OQ-08`,
`OQ-P1`..`OQ-P4`, `OQ-S1`..`OQ-S3`, `OQ-D1`..`OQ-D3`, `OQ-R1`..`OQ-R2`, `OQ-T1`, `OQ-ST1`..`OQ-ST2`, `OQ-PL1`..`OQ-PL9` in
`docs/brand/lytro-seller-app-v2.html`, which here is the download APK app (decision 21: no Play Store app for now; the
`OQ-PL*` screens wait for it). Shots: `Desktop/Lytro screenshots/over-quota/{web/phone,web/desktop,app}/`.

## 1. The owner's words

2026-12-16:

- "for trial, seller needs to upgrade to a plan, for basic and others we need to mask the orders exceeding quota and
  suggest upgrade or deduce per order credit"
- The button: "x credit diye order unlock korun" with an icon, then "thala not key": a padlock, not a key.
- "here i want every plan can deduce credit for products, orders exceeding quota. after exceeding quota we suggest
  upgrade or use or top up credit."
- "yes, if there is add on then we suggest it also if applicable"
- "here for storage there is a credit deduction rule also, for example per mb 10 credit, rounded up always" (the rate
  is 50 since 2026-12-21; the rounding stays)
- "if a product added then we deduct for both product and storage"
- "vhora => full, here storage add on unit is mb please not gb": the words say ফুল, never ভরা; storage is always in MB.
- "you don't need to say i will round up, 2.4 to 3, just say the final one 3mb" and "the seller does not bother about in
  detail technical specification"
- The locked card: "ei masher x ta order shesh, thai customer er naam, phone number, thikana lock kore" → "এই মাসের
  5টা অর্ডার শেষ, তাই কাস্টমারের নাম, ফোন নম্বর, ঠিকানা লক করা হয়েছে।" (never "ঢাকা" for hidden: it reads as Dhaka).

2026-12-21: the 13 answers (section 7). A smaller plan is no longer "delete first": the shop picks it and pays the plan's
price plus a fee for what stays extra, at the switch and at every renewal, because storage costs Lytro Cloudflare bills
every month. The Play build may spend credits but never sells.

2026-12-22: the renewal fee is "A": every shop over its plan's limits at renewal pays it each renewal, whether it moved
down or paid per item on its own plan; a per-item charge covers only the period it is made in. Every product and
storage credits sheet says so: "যতদিন বাড়তি থাকবে, প্রতি রিনিউতেও কাটা হবে।" The Basic plan screens say the current Basic:
10 products, 50 MB, then 250 credits a product. Then: "treat every plans same way, a number of orders and products
included": Basic charges no fee per order or per product; it includes 5 orders a month, 10 products and 50 MB, and
past them the same rules as every plan. And: "there is no free credit in the plan other than basic, and basic support 5
orders and 10 products, not 100 orders". And: "we deduct credit to unlock order only, it is same for every order and
independent of order value"; "payment verification fee is applicable for automated bkash checkout, not for listener";
"remove extra pricing completely from plan card, seller can see it in dashboard".

**The seller's words follow one rule:** what is full, the final cost, the buttons. Rounding, how storage is measured,
what counts, "per upload" and how a payment is split are rules for the build (below), never words on a screen: storage
shows the final MB only ("ছবি · 3 MB: 150 ক্রেডিট"), a fee shows its final credits or taka only ("বাড়তির জন্য ৳28").

## 2. Today (production, before this change)

- Limits count an order when it is **handled** (shipped or handed over), never when it arrives
  (`apps/server/src/modules/orders/services/handling-quota.ts`).
- Trial: `orders_total` 5, a hard refusal on the 6th shipment.
- Per day: Basic 10, Starter 30, a hard refusal ("কাল আবার পাঠানো যাবে").
- Per month: Basic 100, Starter 300, allowed with a prompt (`order_limit_mode` = `allow_with_prompt`).
- No add-on raises orders. Pay-as-you-go already has a built order lock (`tenant.orders.access`, migration
  0152_payg_fair_use; `order-access-steps.ts`, `order-mask.ts`, `fair-use-rules.ts`; the dashboard's
  `order-access.tsx`, `order-locked-line.tsx`). PAYG's switch is off on production and no shop is on PAYG.

## 3. Orders past the month's quota (decided)

| # | Decision | Why |
|---|---|---|
| OQ-1 | **What counts is orders received**, from the storefront, landing pages and the public API, in the shop's usage cycle (the plan month; a trial's whole life). Orders the seller types in New order are never masked and never counted: they typed the customer in. | Masking happens when an order arrives, so the count must be of arrivals, not of shipments. |
| OQ-2 | **Paid plans (Basic, Starter, Growth, Pro): an order past the month's quota arrives locked.** Shown: items (photos, chips, prices), totals, delivery zone and charge, payment kind, the district, the order number and time. Masked: the name (first letter, `র•••`) and the phone (`017•••••567`). Hidden: the full address and the shopper's note. Locked: call, WhatsApp, fraud check, courier booking, print label, confirm, record a payment, the tracking share by WhatsApp. Cancel stays free. | The same split as PAYG's PF-21: the seller can judge the order and see it's real, but can't reach the customer for free. |
| OQ-3 | **Two ways out on every locked order:** "{X} ক্রেডিট দিয়ে অর্ডার আনলক করুন" (open padlock) and "আপগ্রেড করুন". One unlock opens everything at once (name, phone, address, note, every action): no two steps as in PAYG. | The owner: "suggest upgrade or deduce per order credit". |
| OQ-4 | **The price of one unlock: ৳10 = 1,000 credits**, a platform rate the operator sets in the console (`quota_unlock`). | Answer 5. A Basic shop's 5,000 monthly credits unlock 5 orders. |
| OQ-5 | **Trial: past its 5 orders, an order arrives locked with only "প্ল্যান নিন"**; no credit unlock. Choosing a plan unlocks them within the new plan's quota. | The owner: "for trial, seller needs to upgrade to a plan". |
| OQ-6 | **The per-day hard stop goes for paid plans.** The month's quota with masking replaces it. A trial keeps its total. | Answer 6. |
| OQ-7 | **Upgrading mid-month unlocks the locked orders that fit the new quota, oldest first, free.** On Basic (5 a month), Starter's 300 opens the 2 locked at 7/5 at once. | The plan covers them, as PF-33 did for PAYG. |
| OQ-8 | **An optional switch on the Usage page: "কোটা শেষ হলে নিজে থেকে ক্রেডিট দিয়ে অর্ডার আনলক করুন"**, OFF by default. On: each new order past the quota is unlocked as it arrives while credits last; with too few credits it stays locked. It changes only orders arriving after it's turned on. | Answer 3. |
| OQ-9 | **A new month: locked orders from last month stay locked** (credits or upgrade); the new month's quota counts only new orders. | Answer 4. |
| OQ-10 | **The shopper sees nothing different.** Their order is placed, their tracking page and their SMS work as today. | The limit is between Lytro and the seller. |
| OQ-11 | **The seller's alerts:** the new-order push, SMS and email for a locked order say it's over the quota and carry no name or phone ("নতুন অর্ডার · লক করা, এই মাসের কোটা শেষ"). | PF-7: masked everywhere until unlocked. |
| OQ-12 | **Home shows one card** once anything is locked: "এই মাসের 5টা অর্ডার শেষ · Nটা অর্ডার লক করা", with "{N×1,000} ক্রেডিট দিয়ে সব অর্ডার আনলক করুন" and "আপগ্রেড করুন". | The owner sees it the moment they open the app. |
| OQ-13 | **The order list:** a locked row shows a closed padlock and the masked phone where the name goes, the district, the item and amount, a "লক করা" status; a line on top says how many are locked with "সব আনলক"; a "লক করা" filter chip. Search finds a locked order by its number only. | PF-25, PF-26. |
| OQ-14 | **Usage shows orders received this month against the plan** (Basic: "7 / 5 · 2টা লক করা"), with the upgrade and the unlock links; no "today's orders" row on a paid plan. | LIM-02, now counting arrivals. |
| OQ-15 | **Who may unlock:** whoever may manage billing (the owner, and staff given billing). Other staff see the lock and "আনলক বা আপগ্রেড শপের মালিক করতে পারবেন। মালিককে বলুন।" | Unlocking spends the shop's credits. |
| OQ-16 | **Icons (the owner: "thala not key"):** a CLOSED padlock marks a locked row, the order's status chip and the masked customer; an OPEN padlock leads every unlock button. | Locked vs. the way to unlock, at a glance. |
| OQ-17 | **A verified advance payment unlocks its order free** (trust-first): the shopper has paid, the seller must handle it. Its sender number stays masked until then. | Answer 7. |
| OQ-18 | **No extra-orders add-on.** Past the quota: unlock with credits, upgrade, or top up. | Answer 8. |

## 3a. The rule for every limit (the owner: upgrade, use credits, top up, and the add-on if there is one)

Every prompt where a plan's limit is reached offers the same ways, in the same order and words:
1. **use credits**, where the limit has a per-use credit charge ("{X} ক্রেডিট দিয়ে …", open padlock);
2. **"আপগ্রেড করুন"**;
3. **"ক্রেডিট টপ-আপ"**; when credits are short it leads, and the credits button stays, greyed;
4. **the matching add-on**, when one exists for that limit, bought from credits.

A trial is the exception: "প্ল্যান নিন" only (the owner confirmed 2026-12-25 for products, storage and seats too): a sheet
with the trial's words and one button, `oq-p-trial`, `oq-s-trial`, `oq-st-trial` (web) and `OQ-P5`, `OQ-S4`, `OQ-ST3` (app). The
Play build keeps only 1 (section 3f).

| Limit | Per-use credits | Add-on (production) | The prompt offers |
|---|---|---|---|
| Orders a month | 1,000 a locked order (OQ-4) | none, and none planned (answer 8) | unlock with credits, upgrade, top up |
| Products | 250 a product past the plan, at creation (OQ-P2); with its photos past storage, one total (OQ-P8) | এক্সট্রা প্রোডাক্ট +500, ৳149 | add with credits, upgrade, top up, the +500 add-on (and the storage add-on when photos are past it) |
| Storage | 50 a MB past the limit, rounded up, once per upload (OQ-S1) | এক্সট্রা স্টোরেজ +1,024 MB, ৳29 | continue with credits, upgrade, top up, the +1,024 MB add-on (`oq-storage`, `oq-s-*`) |
| Staff seats | 4,900 a seat past the plan's seats, when the staff member is added, and each renewal while it stays extra (decision 22) | এক্সট্রা সিট +1, ৳49: not offered in these sheets (the same price; one way) | add with credits, upgrade, top up (`oq-st-*`, `OQ-ST1`..`OQ-ST2`) |
| API requests | none | API রিকোয়েস্ট প্যাক +100,000, ৳20 | the pack, upgrade, top up |
| Address reads from a message | per read, as today | মেসেজ থেকে ঠিকানা পড়া 200, ৳20 | the reads add-on, top up |
| Brand identity | n/a, a feature | ৳149 feature | unchanged: buy the feature or upgrade |
| Trial (orders 5, and the rest) | none | none | "প্ল্যান নিন" only |
| Products and storage at a renewal or a move to a smaller plan | 250 a product + 50 a MB past the plan, each renewal (section 3e) | the same two add-ons raise the limit first | from credits, or in the plan's one payment (no prompt of its own) |

## 3b. Products past the plan's products (OQ-P)

| # | Decision | Why |
|---|---|---|
| OQ-P1 | **Saving a product past the plan's products is not refused.** A sheet says "আপনার প্ল্যানের 10টা প্রোডাক্ট ফুল।" with the three ways: "250 ক্রেডিট দিয়ে প্রোডাক্ট যোগ করুন" (open padlock), "আপগ্রেড করুন", "ক্রেডিট টপ-আপ", and under them "অনেক প্রোডাক্ট? +500 প্রোডাক্ট অ্যাড-অন · ৳149". Under the lines, before the buttons: "যতদিন বাড়তি থাকবে, প্রতি রিনিউতেও কাটা হবে।" What was typed stays on the form. | The owner: "every plan can deduce credit for products"; the line: decision 14. |
| OQ-P2 | **250 credits per product past the limit, at creation** (৳2.50), a console rate the operator sets: a new platform rate `over_limit_product` (250), apart from PAYG's `payg_product_fee` (৳10), which stays PAYG's. The charge covers the period it is made in; from the next renewal the product is in the renewal fee while it stays extra (section 3e). | Answer 1; decision 14. |
| OQ-P3 | **Every way of adding reaches the same sheet:** the full form, quick add, the app's form and camera add, duplicating a product, the Facebook import and a bulk add (each product past the limit is charged; a bulk add shows the total first). | One rule, wherever a product is made. |
| OQ-P4 | **Deleting a product frees a slot** for the next one; no refund of a charge already taken. | The charge was for adding. |
| OQ-P5 | **The ৳149 / +500 add-on stays** as the way for many products, offered in the same sheet. | Answer 2. |
| OQ-P6 | **Staff without billing** see "নতুন প্রোডাক্ট যোগ করতে শপের মালিককে বলুন। আপনার লেখা প্রোডাক্টটা এই ফর্মে থাকবে।" | Adding past the limit spends credits. |
| OQ-P7 | **Usage shows "প্রোডাক্ট 10 / 10 · এরপর প্রতি প্রোডাক্ট 250 ক্রেডিট"** with upgrade, the add-on and top up. | LIM-02. |
| OQ-P8 | **The product and its storage are charged together, once, at Save** (the owner: "we deduct for both product and storage"). The sheet lists the lines that apply: "প্রোডাক্ট: 250 ক্রেডিট", "ছবি · 3 MB: 150 ক্রেডিট", "মোট 400 ক্রেডিট", the line "যতদিন বাড়তি থাকবে, প্রতি রিনিউতেও কাটা হবে।", one button "400 ক্রেডিট দিয়ে প্রোডাক্ট যোগ করুন", the add-ons that apply (+500 products ৳149; +1,024 MB storage ৳29), upgrade, and top up. Only one limit reached: only its line. Photo uploads inside the product form pop no sheet of their own. | One decision for one product. |
| OQ-P9 | **Editing a product and adding photos past storage:** at Save, the storage line alone ("স্টোরেজ ফুল (50 MB)", 150 ক্রেডিট, the repeat line, "150 ক্রেডিট দিয়ে সেভ করুন"). | Nothing new about the product itself is charged. |
| OQ-P10 | **A product never saved charges nothing**: its uploads expire with the uploads bucket's 7 days. | Credits go only on Save. |
| OQ-P11 | **Archived products keep counting** toward the products limit (owner confirmed 2026-12-25; the old code did not count them, PRD-13). Archiving frees no slot; restoring one charges nothing (it never left the count). | Answer 13. |

## 3c. Storage past the plan (OQ-S)

| # | Decision | Why |
|---|---|---|
| OQ-S1 | **An upload past the plan's storage (Basic 50 MB) is not refused; it costs credits: 50 credits a MB, rounded UP, once at upload,** on the part past the limit only. 49.5 of 50 MB used + a 2 MB photo = 1.5 MB over → 2 MB → 100 credits; a 0.3 MB photo wholly over → 1 MB → 50 credits. A console rate `storage_per_mb` (50 credits = ৳0.50). | Answer 9 (the rate). |
| OQ-S2 | **The size counted is what storage already counts**: every stored object of the upload after the media worker's processing (the picture, its thumbnail, a video's poster), the same sum `media_objects.bytes` the usage page shows. | One number for the limit and the charge. |
| OQ-S3 | **Deleting files frees space; no refund.** The upload's charge covers the period it is made in; from the next renewal its MB past the plan are in the renewal fee while they stay (section 3e). | Decision 14. |
| OQ-S4 | **Outside the product form, the first upload past the limit shows a sheet**: "স্টোরেজ ফুল (50 MB)", "ছবি · 2 MB: 100 ক্রেডিট", "যতদিন বাড়তি থাকবে, প্রতি রিনিউতেও কাটা হবে।", "100 ক্রেডিট দিয়ে চালিয়ে যান" (open padlock), "আপগ্রেড করুন", "ক্রেডিট টপ-আপ" (leading when short), "বেশি ছবি? এক্সট্রা স্টোরেজ · +1,024 MB · ৳29", and a switch "স্টোরেজ ফুল থাকলে প্রতিবার না জিজ্ঞেস করে ক্রেডিট কাটুন", OFF by default. Inside the product form: no sheet per upload; the Save charges once (OQ-P8). | Answer 9 (the switch). |
| OQ-S5 | **Several files at once: one sheet with the total.** | One decision. |
| OQ-S6 | **Videos and posters count the same.** | Bytes are bytes. |
| OQ-S7 | **The Play build** spends credits the seller has ("100 ক্রেডিট দিয়ে চালিয়ে যান", with the repeat line, `OQ-S2`) and offers no top-up, add-on or upgrade; "জায়গা করতে পুরোনো ছবি ডিলিট করুন।" stays. Short of credits: plain words and the support button (`OQ-S3`, decision 20). | Answer 10; section 3f. |
| OQ-S8 | **What counts toward storage (from the code):** product photos and videos (`product_image`, `product_video`, with thumbnails and posters), category pictures, swatch pictures, size-chart pictures, the shop's logo: every `media_objects` row of the shop. **Not counted:** live-chat photos (`control.chat_photos`, a private bucket, deleted sooner), payment evidence (the evidence bucket), uploads never saved (the uploads bucket, deleted after 7 days). Storefront banners use the shop's own pictures, so they count as those pictures. | MED-03's purposes and the storage sum in `media.repository.ts`. |
| OQ-S9 | **Usage shows "স্টোরেজ 50 / 50 MB · এরপর প্রতি MB 50 ক্রেডিট"** with the +1,024 MB add-on, upgrade and top up. | LIM-02, in MB. |

## 3d. A move to a smaller plan: the plan's price plus a fee (replaces "delete first")

The owner, 2026-12-21: a shop may pick any plan, even one whose limits are below what it holds, and is shown the plan's
price plus an over-limit fee. This **replaces** the earlier sketch's rule (the smaller plan's button off until the shop
deleted products and photos to fit). The same applies to the first plan after a trial.

**Today (from the code):** a downgrade is never blocked. It is scheduled for the period's end (DWN-01, DWN-02); the
plan page lists the limits the lower plan would leave the shop over (DWN-03, `DowngradeService.preview`); after the
switch the shop gets 30 days and a checklist to fix them, then a final warning (DWN-12, DWN-14). The products count is
every product not deleted, **archived included** (`countLiveProducts`). There is no "biggest files" list today; Usage
shows only the total.

| # | Decision | Why |
|---|---|---|
| OQ-D1 | **Any plan can be picked**, including one whose products or storage are below what the shop holds. Nothing blocks the move and nothing must be deleted first. For products and storage this replaces DWN-12's 30-day checklist. | Answer 12. |
| OQ-D2 | **The fee: extra products × 250 + extra MB × 50 + extra staff seats × 4,900 credits, counted at that moment.** Extra seats = the seats in use (the owner counts) minus the plan's seats (plus a seat add-on kept). Extra products = the products the shop holds (archived included) minus the plan's products (plus a products add-on the shop keeps renewing). Extra MB = the storage held minus the plan's storage (plus a storage add-on kept), rounded up to a whole MB. A limit that is unlimited on that plan has no fee. | Answer 12; the rates of OQ-P2 and OQ-S1. |
| OQ-D3 | **On the plan page the smaller plan's button is on** ("মেয়াদ শেষে বেসিকে যান", "9 ডিসেম্বর বেসিকে যাবে।"). Under it, in one box, a line per extra with the way to lower it: "বাড়তি 5টা প্রোডাক্ট: 1,250 ক্রেডিট · প্রোডাক্ট দেখুন ›", "বাড়তি 30 MB: 1,500 ক্রেডিট · বড় ফাইলগুলো দেখুন ›", then "যতদিন বাড়তি থাকবে, প্রতি মাসে 2,750 ক্রেডিট।" and how it is paid (OQ-D4). A line that fits shows green ("প্রোডাক্ট ঠিক আছে: 10টা, বেসিকে 10টা", `oq-down-half`); nothing extra, no box (`oq-down-ok`, `OQ-D2`). | The owner's lines, final figures only. |
| OQ-D4 | **How it is paid.** The shop's credits cover the fee: they are taken and the seller pays the plan's price alone ("আপনার ক্রেডিট থেকে কাটা হবে (আছে 4,350)। বেসিকের পেমেন্ট ৳149।"). They don't: ONE payment of the plan's price + the whole fee; Lytro splits it into the plan and credits, and the fee is taken from those credits at once; the credits the shop already has stay untouched ("আপনার ক্রেডিট কম (আছে 1,240), তাই বেসিকের পেমেন্ট হবে ৳177; আপনার ক্রেডিট যেমন আছে থাকবে।"). | Answer 12. |
| OQ-D5 | **Rounding:** the one payment is rounded UP to a whole taka; what the rounding adds stays as credits. The owner's example: 2,750 credits = ৳27.50; ৳149 + ৳27.50 = ৳176.50 → **৳177**; the ৳28 buys 2,800 credits, 2,750 pay the fee, 50 stay. The seller sees ৳28 and ৳177 only. | Answer 12. |
| OQ-D6 | **Due at the switch AND at every renewal** while anything stays extra, counted again each time: deleting lowers the next renewal's fee; fitting ends it (section 3e). | The owner: storage costs Lytro every month. |
| OQ-D7 | **3- and 6-month terms: the fee × months**, counted once at the term's start, shown as final figures only (3 months: "বাড়তি 5টা প্রোডাক্ট 3,750 ক্রেডিট", "বাড়তি 30 MB 4,500 ক্রেডিট"; short of credits ৳420 + ৳82.50 → **৳503**, `oq-renew-3m`). Not counted again inside the term. | Answer 12. |
| OQ-D8 | **The move stays at the period's end** (DWN-01). The switch is the payment for the smaller plan, so its renewal page (section 3e) shows the fee as counted then; if the shop added or deleted since choosing, the figure follows, and nothing blocks. Choosing shows today's figure. | The old "checked again at the switch, doesn't move" goes. |
| OQ-D9 | **"বড় ফাইলগুলো" (new)**: on Usage, the shop's files biggest first, each with where it's used, its MB and Delete, so a few videos lower the MB line most. The banner says what the extra costs: "বেসিকে বাড়তি 30 MB: প্রতি মাসে 1,500 ক্রেডিট। ফাইল মুছলে কমবে।" | No such list exists today. |
| OQ-D10 | **The first plan after a trial** (a trial's products are unlimited): the same rule. A trial shop with 15 products and 80 MB picking Basic sees "বেসিক নিন · ৳177" with the two lines (`oq-trial-pay`, `OQ-T1`), or ৳149 with "আপনার ক্রেডিট থেকে কাটা হবে" when its credits cover it. | Answer 12. |
| OQ-D11 | **The operator lowers a plan's limits** (a newer version of the same plan): not a move. Shops keep what they already hold; only items added after cost. My reading: each shop on that plan keeps an allowance = the larger of the new limit and what it held when the lower limit reached it; per-item charges and the renewal fee count only past that allowance. The allowance never grows; deleting lowers it, down to the new limit (deleting and adding again costs). | Answer 11. |
| OQ-D12 | **Staff seats are in the fee** (decision 22): a line "বাড়তি 1 জন স্টাফ: 4,900 ক্রেডিট" beside the product and MB lines when the smaller plan seats fewer than are in use. The example shop has 1 staff, which Basic's 1 seat holds, so no seat line is drawn. **Paired Listener phones** are unchanged: as built today (DWN-03 lists them; DWN-12 after the switch). | Decision 22. |
| OQ-D13 | **The Play build:** the plan page is status only (no move between plans); the renewal's fee shows as status (section 3f). | PLAY-RELEASE-PLAN §2. |

## 3e. The renewal fee (new)

| # | Decision | Why |
|---|---|---|
| RF-1 | **Who pays it: every shop past its plan's limits** (products, storage, staff seats) at the moment of a renewal, on any plan, whether it moved down or paid per item on its own plan. A per-item charge (OQ-P2, OQ-S1) covers only the period it is made in. Example: a Basic shop adds 5 products past its 10 (1,250 credits as they are added); at every renewal after, it pays 1,250 for them, as a shop that moved down from Starter with 15 products does. | Decision 14 (the owner, 2026-12-22: "A"). |
| RF-2 | **The renewal page** (the web's Basic sheet from "৳149 দিয়ে রিনিউ করুন"; the app's sheet from Home's "৳149-এ রিনিউ") lists "বেসিক · ১ মাস ৳149", "বাড়তি 5টা প্রোডাক্ট 1,250 ক্রেডিট", "বাড়তি 30 MB 1,500 ক্রেডিট", then covered: "আপনার ক্রেডিট থেকে কাটা হবে 2,750 ক্রেডিট", "এখন দিতে হবে ৳149", "আপনার আছে 4,350 ক্রেডিট।" (`oq-renew`, `OQ-R1`); short: "বাড়তির জন্য ৳28", "এখন দিতে হবে ৳177", "আপনার ক্রেডিট কম (আছে 1,240), তাই বাড়তিটা এই পেমেন্টে যোগ হলো। আপনার ক্রেডিট যেমন আছে থাকবে।" (`oq-renew-pay`, `OQ-R2`). The payment ways and "বেসিকের দাম ক্রেডিট দিয়ে দেওয়া যায় না।" stay as built. | Answer 12, one payment. |
| RF-3 | **Every place that names the renewal's amount says the real one**: the plan page's "পরের পেমেন্ট" and its renew button, Home's renew card, and the 3-day reminders (push, SMS, email) say ৳177 when credits are short, ৳149 when they cover the fee. | One amount everywhere. |
| RF-4 | **Which credits cover it:** any credits the shop has, the plan's and the topped-up alike, as for every other credit charge. The fee is not a plan's price, so "বেসিকের দাম ক্রেডিট দিয়ে দেওয়া যায় না" doesn't touch it. Credits that cover only part of it: not split; the whole fee goes into the one payment and the credits stay. | Answer 12: "credits stay untouched". |
| RF-5 | **When it is taken:** when the renewal turns on (trust-first: at the TrxID). A rejected payment puts the plan back as it was (TF) and gives back any credits the fee took. | The fee belongs to the renewal. |
| RF-6 | **The ledger:** "বাড়তি প্রোডাক্ট · রিনিউ" −1,250 and "বাড়তি স্টোরেজ · রিনিউ" −1,500 with the counts; a split payment adds "রিনিউয়ের পেমেন্ট থেকে" +2,800 before them. The invoice for the one payment has two lines: the plan ৳149 and credits ৳28. | Every credit has its line. |
| RF-7 | **The Home renewal card and the reminders don't explain the fee**; the sheet does, with final figures. | Seller words: final figures and buttons. |

## 3f. The Play build (answer 10)

> **Later, not in this build (decision 21):** there is no Play Store app for now; this section waits for it.

The Play build of the app (status-only billing; the app is free to download) may **spend** credits the seller already
has, and shows **no** top-up, add-on, upgrade, "প্ল্যান নিন" or other buy button and no link to buying. Where credits are
short it says so in plain words: "আপনার ক্রেডিট কম: লাগবে 1,000 ক্রেডিট, আছে 400 ক্রেডিট।", with one button, the Play
build's own "লিট্রো সাপোর্টে যোগাযোগ করুন" (the live chat with Lytro, PLAY-RELEASE-PLAN §2.2), and Lytro sends the owner
one SMS with the link to pay on lytro.app (decision 20). The web dashboard and the download APK keep every button.

| Kind | Play build | Screens |
|---|---|---|
| A locked order | "1,000 ক্রেডিট দিয়ে অর্ডার আনলক করুন" only, on the card and the bar | `OQ-PL1` |
| A locked order, credits short | the plain words and "লিট্রো সাপোর্টে যোগাযোগ করুন" on the card; no bar; the SMS | `OQ-PL2`, `OQ-PL8` |
| Home's card | "2,000 ক্রেডিট দিয়ে সব অর্ডার আনলক করুন" only | not drawn (as `OQ-PL1`) |
| A trial past its 5 orders | the card's words and "লিট্রো সাপোর্টে যোগাযোগ করুন"; the SMS links to choosing a plan | `OQ-PL7`, `OQ-PL9` |
| The auto-unlock switch | stays (it spends credits) | not drawn |
| A product past the plan | the repeat line and "400 ক্রেডিট দিয়ে প্রোডাক্ট যোগ করুন" only; no add-on lines | `OQ-PL3` |
| A product, credits short | the plain words, "আপনার লেখা প্রোডাক্টটা এই ফর্মে থাকবে।" and the support button; the SMS | `OQ-PL4` |
| Storage past the plan | the repeat line, "100 ক্রেডিট দিয়ে চালিয়ে যান" and "জায়গা করতে পুরোনো ছবি ডিলিট করুন।" | `OQ-S2` |
| Storage, credits short | the plain words, "জায়গা করতে পুরোনো ছবি ডিলিট করুন।" and the support button; the SMS | `OQ-S3` |
| The plan (status, PL-02) | usage meters past the limit, "রিনিউতে বাড়তি" with its lines and total, "রিনিউর সময় আপনার ক্রেডিট থেকে কাটা হবে।" | `OQ-PL5` |
| The plan, credits short | "আপনার ক্রেডিট কম: রিনিউতে লাগবে 2,750 ক্রেডিট, আছে 1,240 ক্রেডিট।" and the support button; the SMS links to the renewal | `OQ-PL6` |
| A move to a smaller plan | not in Play (status only) | none |
| Usage | the figures ("এরপর প্রতি প্রোডাক্ট 250 ক্রেডিট"), no "বাড়াতে" links | not drawn |

## 4. Every other case, with my reading

| Case | Reading |
|---|---|
| Warnings before the quota | At 80% and 100% of the month's orders, in the app, push and email, as LIM-01 does today. |
| Not enough credits to unlock | The order stays locked, never lost. The card says how many it needs and how many there are, with "ক্রেডিট টপ-আপ" and "আপগ্রেড করুন" (`oq-low`, `OQ-06`). |
| Two staff tap unlock at once, or a double tap | One charge, under the order's row lock, as PAYG's steps do. |
| A shopper cancels a locked order (tracking page) | Cancelled as today; nothing charged. |
| The seller cancels a locked order | Free, no unlock needed. |
| A locked order later cancelled or returned after unlocking | The unlock is not refunded (PF-6). The confirm says so. |
| A verified advance payment on a locked order (trust-first) | The order unlocks free (OQ-17). |
| Public-key API orders | Count and lock like storefront orders. A secret-key read of a locked order returns the masked fields. |
| A combo | One order, one unlock, however many items. |
| Fraud check | Locked with the order (it needs the phone). After unlocking it runs as today. |
| Duplicates (the same phone twice) | Each order counts and unlocks on its own; nothing says it's the same customer while locked. |
| A shop moving to a smaller plan mid-month | Takes effect at the next period, as today; this month's quota stays. |
| A shop moving to a bigger plan by trust-first activation | Unlocks within the new quota at activation (OQ-7). |
| Read-only / grace | As today: orders keep arriving; masking still applies past the quota. |
| The ledger (orders) | One line per unlock, "অর্ডার আনলক", with the order number; "সব আনলক" writes one line per order. |
| Rounding (orders) | Whole credits; no partial unlock. |
| The operator console | The order shows "লক করা (কোটার বাইরে)"; the shop page shows locked orders this month, unlocks spent, and the extra products and MB with this period's fee. |
| CSV export, print, labels, invoices | Masked values; labels and invoices hidden until unlocked (PF-29). |
| Products: the operator lowers the plan's products below the shop's count | The shop keeps its allowance (OQ-D11); only products past it charge. |
| Products: credits run out while adding | That product's sheet shows top up leading; the products already added stay. |
| Products: archived products | Count toward the limit (OQ-P11); restoring charges nothing. |
| Products: a combo | Counts as one product, like any other. |
| Products: the shop's sample products (new shops) | Don't count; they are removed when the seller adds their own. |
| Products: a duplicate | Counts as adding; past the limit it shows the sheet. |
| Products: a bulk add or the Facebook import past the limit | One sheet with the total ("5টা প্রোডাক্ট · 1,250 ক্রেডিট"), then each product charged as it's made; a product that can't be paid for stays a draft. |
| Storage: the operator lowers the plan's storage below what is stored | Nothing is deleted or charged; the shop keeps its allowance (OQ-D11); only new uploads past it charge. |
| Storage: credits run out during an upload | The sheet shows top up leading; the file isn't kept until it's paid for or space is freed. |
| Storage: the auto switch on and credits run out | The next upload past the limit shows the sheet again. |
| Storage: the Facebook import past the limit | Counted like a product's photos, in the import's one total. |
| Fee: credits cover it exactly | Taken; the balance goes to 0; the plan's price is paid as usual. |
| Fee: credits cover part of it | Not split: the whole fee goes into the one payment; the credits stay (RF-4). |
| Fee: credits change between choosing the smaller plan and the switch | Counted at the switch: the renewal page shows covered or one payment as it is then. |
| Fee: the products or MB change between choosing and the switch | Counted at the switch (OQ-D8). |
| Fee: the plan's price + fee is already a whole taka | No rounding, nothing left over. |
| Fee: the shop deletes products or files after the renewal | No refund for the period paid; the next renewal counts less. |
| Fee: products added past the limit during a period | 250 each when added (OQ-P2), and in every renewal's fee after while they stay extra (RF-1). |
| Fee: the shop buys the +500 products or +1,024 MB add-on | The add-on raises the limit first; the fee counts only past plan + add-ons kept. |
| Fee: a move to a bigger plan inside the period | As today (UPG-13, proration); no refund of the fee paid; the next renewal counts against the bigger plan, so usually nothing. |
| Fee: a scheduled move to a smaller plan, then cancelled | As today (DWN-04); no fee. |
| Fee: a missed renewal, grace or read-only | The fee is counted when the shop renews, the same way. |
| Fee: the operator changes the rates (250, 50) | Charges from then on use the new rate; a renewal uses the rate at the renewal. |
| Fee: a plan with unlimited products (Pro) | No products line. |
| Fee: a 3- or 6-month term | × months, counted once at the term's start (OQ-D7). |
| Fee: the payment is rejected (trust-first) | The plan goes back as it was; credits the fee took come back (RF-5). |
| Fee: staff seats past the smaller plan | In the fee, 4,900 a seat (OQ-D12, decision 22). |
| Seats: a staff member added past the plan's seats | The sheet at the add-staff form's Save: "আপনার প্ল্যানের সব সিট ফুল।", "স্টাফ সিট 4,900 ক্রেডিট", "আপনার আছে …", the repeat line, "4,900 ক্রেডিট দিয়ে স্টাফ যোগ করুন" (open padlock), "আপগ্রেড করুন", "ক্রেডিট টপ-আপ" (leading when short); what was typed stays (`oq-st-add`, `oq-st-low`, `OQ-ST1`, `OQ-ST2`). |
| Seats: a staff member removed or deactivated | The seat is free for the next one at once; no refund; it stops counting from the next renewal. |
| Seats: a deactivated staff member reactivated past the seats | Charged like adding one (the same sheet). |
| Seats: staff without billing try to add staff | They see "নতুন স্টাফ যোগ করতে শপের মালিককে বলুন।"; the owner is asked (as OQ-P6). |
| Seats: the owner | Always counts as one seat (the plan's seats include the owner). |
| Seats: the older seats-full prompts (`team-full-add`, `F-06`, a seat add-on offer) | Superseded in this build by the seat sheet; the ৳49 seat add-on stays sold elsewhere (Add-ons) for a shop that wants it. |
| Seats: the words | Final figures only, as every fee ("4,900 ক্রেডিট"), never a formula. |
| Fee: a shop on a trial | A trial pays no fee; its first plan does (OQ-D10). |
| The Play build | Section 3f: spend only; short means plain words, the support button, and Lytro's SMS (decision 20). |

## 5. What changes underneath

- **Counting:** a new count of orders received per usage cycle (storefront, landing, API; not dashboard-typed), beside
  today's handled count. The monthly quota and the trial total use it; the per-day refusal is removed for paid plans.
- **Locking on arrival:** `accessForNewOrder` gains the quota rule: a received order past the period's quota (or a
  trial's total) arrives `locked`. Reuses `tenant.orders.access` (no new column). A new reason for the lock is needed so
  the right card shows (`quota` vs PAYG): **one migration, kind add**: `tenant.orders.lock_reason` text null
  (`payg` | `quota`), expand-only, readers first.
- **Unlocking:** a single step for quota locks (`open` at once), charged from credits through the balance ledger with a
  new `LedgerEntryType.QuotaUnlock` and a new rate `quota_unlock` (৳10). Plan activation unlocks within the new quota.
- **Settings:** shop setting `auto_unlock_over_quota` (default false); platform rates `quota_unlock` (1,000 credits),
  `over_limit_product` (250), `storage_per_mb` (50); the per-day limit ignored for paid plans.
- **Masking:** the existing `OrderMask` applies to `locked` orders whatever the reason.
- **Products past the limit:** the products limit stops refusing; a product made past it is charged at creation through
  the existing `chargeProductCreationFee` path at the `over_limit_product` rate, in the same transaction as the product
  (a failed save takes its charge with it). Archived products stay in the count.
- **Storage past the limit:** the upload check (STO-03, under the storage lock) stops refusing past the limit; the part
  past it is charged in whole MBs at `storage_per_mb`, a new `LedgerEntryType.StorageOver`. Uploads inside the product
  form are held and charged with the product's Save, in one total. Shop setting `auto_pay_storage` (default false).
- **Smaller plans and renewals:** `DowngradeService.preview` returns the extra products and MB and the fee instead of
  a block; a plan's activation (renewal, switch, first plan) counts the fee at that moment, × months, takes it from the
  balance when it covers it, or adds it to the payment's amount (rounded up to a taka) and credits that part before
  taking the fee, under the balance lock; new `LedgerEntryType.PlanOverLimit` lines (products, storage, seats). DWN-12's
  checklist keeps only Listener phones. A seat past the plan is charged when the staff member is added (a new
  `LedgerEntryType.SeatOver`, rate `over_limit_seat` 4,900 credits).
- **Lowered limits:** a per-shop allowance (products, MB) stored when a plan version with lower limits first applies
  to the shop (OQ-D11); the checks count past the larger of it and the limit. Built in the follow-up (migration 0176):
  `control.tenants.kept_products`, `kept_storage_mb`, `kept_seats` -- what the shop keeps past each limit, set when the
  same plan's newer version reaches it (its renewal, or the operator giving it the plan again), lowered at every add to
  what it holds then (so deleting and adding again costs), 0 on any other plan; seats too, by decision 22's "the same rule
  as products and storage".
- **The Play build:** the app's Play flag hides the buying buttons in these sheets and cards, as the PL screens do.
- **Screens:** dashboard order page, list, Home, Usage, plan page, team, the Basic sheet; the download APK app's order,
  list, sheet, Home, team,
  plans, the renewal sheet; console order and shop.

## 6. Screens

**Dashboard (`docs/brand/lytro-dashboard.html`):**
- `oq-orders`: a Basic shop (5 a month), the list with two locked rows (`#261031-0006`, `-0007`) (closed padlock, `017•••••567`, district), the typed takeaway open, the line
  on top, the "লক করা" chip; the locked order beside it on a computer.
- `oq-order`: the locked order: the card with both buttons, the masked customer, items as chips, totals.
- `oq-unlock`: the confirm dialog: 1,000 credits, what is left, no refund.
- `oq-unlocked`: the order as any other, toast "অর্ডার আনলক হয়েছে · 1,000 ক্রেডিট কাটা হয়েছে".
- `oq-low`: not enough credits: top up or upgrade.
- `oq-staff`: a staff member without billing: ask the owner.
- `oq-trial`: a trial past its 5 orders: "প্ল্যান নিন" only.
- `oq-home`: Home's card (5 used, 2 locked): unlock both for 2,000 credits, or upgrade; today's 7 orders, a month's ৳4,850.
- `oq-unlock-all`: unlock both (dialog): 2,000 credits, 2,350 left.
- `oq-usage`: orders received 7 / 5 (2 locked), no day's limit, the switch off; "প্রোডাক্ট 10 / 10 · এরপর প্রতি প্রোডাক্ট 250
  ক্রেডিট" and "স্টোরেজ 50 / 50 MB · এরপর প্রতি MB 50 ক্রেডিট". `oq-auto`: the switch on.
- `oq-p-quick`: quick add, the product alone past the products: 250 credits, upgrade, top up, the ৳149 add-on.
- `oq-p-both`, `oq-p-form`: quick add and the full form, the product AND its photos past storage: one sheet, 400.
- `oq-p-edit`: editing a product, new photos past storage: the storage line alone, 150 credits.
- `oq-p-low`: credits short (100 of 400): top up leads; `oq-p-staff`: ask the owner; `oq-p-added`: added (toast, 250).
- `oq-s-upload`, `oq-s-low`: storage past the plan outside a product (a category's picture): 2 MB, 100 credits.
- `oq-st-add`, `oq-st-low`: a staff member past the plan's seats: 4,900 credits, upgrade, top up (leading when short).
- `oq-storage`: the same rule on Usage's storage card: the +1,024 MB add-on, upgrade, top up.
- `oq-down`: the plan page, Starter → Basic with 5 products and 30 MB extra, 2,750 a month from credits.
- `oq-down-pay`: the same, credits short: Basic's payment ৳177.
- `oq-down-half`: after deleting the 5 extra products: products fit (green), 30 MB extra, 1,500 a month.
- `oq-down-ok`: it fits: nothing extra (unchanged).
- `oq-files`: the biggest files first (new): the extra MB and what it costs a month.
- `oq-renew`: a Basic shop's renewal past its limits: 2,750 from credits, pay ৳149.
- `oq-renew-pay`: credits short: one payment ৳177. `oq-renew-3m`: 3 months, credits short: ৳503.
- `oq-trial-pay`: the first plan after a trial, with 15 products and 80 MB: "বেসিক নিন · ৳177".
- `oq-import`, `oq-import-low` (drawn 2026-12-28 for the follow-up, OQ-P3): the Facebook import past Basic's 10
  products, Start's one sheet with the total first: "5টা প্রোডাক্ট" 1,250, "ছবি · 30 MB" 1,500, "মোট 2,750", the repeat
  line, "প্রতিটা প্রোডাক্ট আসার সময় কাটা হবে। ক্রেডিট না থাকলে প্রোডাক্টটা খসড়ায় থাকবে।", "2,750 ক্রেডিট দিয়ে শুরু করুন",
  upgrade, top up and the add-ons; short of credits, top up leads.

**The download APK app (`docs/brand/lytro-seller-app-v2.html`; the `OQ-PL*` Play screens wait, decision 21):**
- `OQ-01` orders, two locked; `OQ-08` the same on a trial.
- `OQ-02` the locked order; `OQ-03` the unlock sheet; `OQ-07` unlocked (snackbar).
- `OQ-04` Home's card; `OQ-05` trial; `OQ-06` not enough credits.
- `OQ-P1` the product and its photos past the limits: one sheet, 400; `OQ-P2` short; `OQ-P3` staff; `OQ-P4` editing,
  storage alone, 150.
- `OQ-S1` storage past the plan outside a product (a category's picture), 100; `OQ-S2` the Play build; `OQ-S3` the Play
  build, credits short.
- `OQ-D1` the plans screen, Basic with 5 products and 30 MB extra from credits; `OQ-D2` it fits (unchanged); `OQ-D3`
  credits short, ৳177.
- `OQ-R1` the renewal from Home: from credits, ৳149; `OQ-R2` credits short, ৳177.
- `OQ-ST1`, `OQ-ST2` a staff member past the plan's seats: 4,900 credits; short, top up leads.
- `OQ-T1` the first plan after a trial: "বেসিক নিন · ৳177".
- `OQ-U1`, `OQ-U2` (drawn 2026-12-28 for the follow-up): Usage (G-12) with the auto-unlock switch under the orders
  meter, off ("বন্ধ") and on ("প্রতি অর্ডারে 1,000 ক্রেডিট।") (OQ-8).
- `OQ-F1`, `OQ-F2` (drawn 2026-12-28): "বড় ফাইলগুলো", the biggest files first with what each shows on ("কটন পাঞ্জাবি ·
  ভিডিও", "চিকনকারি কুর্তি · ছবি 1", "শপের লোগো"), its MB and মুছুন, the banner with the extra's monthly cost; deleting asks
  first (OQ-D9). Opened from the plans screen's "বড় ফাইলগুলো দেখুন" (OQ-D1).
- `OQ-PL1`..`OQ-PL7` the Play build: unlock, unlock short, product, product short, the plan with the renewal's extra,
  the same short, a trial past its 5 orders; the short ones and the trial carry "লিট্রো সাপোর্টে যোগাযোগ করুন".
- `OQ-PL8`, `OQ-PL9` Lytro's SMS to a Play-build seller, on the lock screen: credits short (a top-up link); the trial
  over (a link to choosing a plan).

**The operator console (`docs/brand/lytro-operator.html`, drawn 2026-12-28 for the follow-up):** `oq-shop`, the shop
page: the orders card's line "লক করা (কোটার বাইরে)" with every order locked past the quota, and a card "প্ল্যানের লিমিটের বাইরে":
orders locked this cycle, this cycle's unlocks (count · taka), each extra (products, MB, seats · taka) and "এই মেয়াদের ফি".

**The repeat line** "যতদিন বাড়তি থাকবে, প্রতি রিনিউতেও কাটা হবে।" sits under the lines of every product and storage credits
sheet: `oq-p-quick`, `oq-p-both`, `oq-p-form`, `oq-p-edit`, `oq-p-low`, `oq-s-upload`, `oq-s-low`; `OQ-P1`, `OQ-P2`,
`OQ-P4`, `OQ-S1`, `OQ-S2`, `OQ-PL3`.

**The Basic plan screens (the owner, 2026-12-22; decisions 15, 16):** Basic is ৳149 a month with its 5,000 credits and
includes 5 orders a month, 10 products, 1 seat and 50 MB; no fee per shipped order and none per new product.
- The web's Basic card (`pp99-*` plan pages), the app's (`G-05`) and the website's pricing card
  (`docs/brand/lytro-landing-v2-pp99.html`): what the plan includes only, no fee line and no extra price (decision 19); the Basic sheet's note and the upgrade sheet's note lose their fee words.
- The credits page's rates (`pp99-credit`) and the app's usage (`G-12`): no order fee, no percentage note and no
  Listener verification fee (decision 18); an order unlock past the month's 5 (1,000), an extra product (250), an extra
  MB (50). These rates, Usage and the limit sheets are where a seller sees the extra prices.
- The app's Basic card (`G-05`, and behind `G-06`, `G-08`, `OQ-T1`); usage meters on `G-12` and `PL-02` read orders
  "4 / 5", not unlimited; the over-quota screens' Basic shop has 7 / 5 with 2 locked (Home, list, usage, order).
- The credits history (web `pp99-credit*`, app `G-01`..`G-03`, `PL-03`, `PL-04`): the order-fee and product-fee rows
  become three unlocks of November's locked orders (`#261130-0007`, `#261130-0006`, `#261128-0004`) for the same
  credits (1,000 each), so 11,795 stays.
- Gone, as their fee is gone: booking a courier with Lytro's fee (web `pp99-fee-book`, `pp99-fee-low`; app `G-14`,
  `G-15` and the Play copy `PL-09`).

**Words (all new screens):** "অর্ডারটি লক করা"; "এই মাসের 5টা অর্ডার শেষ, তাই কাস্টমারের নাম, ফোন নম্বর, ঠিকানা লক
করা হয়েছে।"; "ট্রায়ালের 5টা অর্ডার শেষ, তাই কাস্টমারের নাম, ফোন নম্বর, ঠিকানা লক করা হয়েছে।"; "1,000 ক্রেডিট দিয়ে অর্ডার আনলক
করুন"; "2,000 ক্রেডিট দিয়ে সব অর্ডার আনলক করুন"; "আপগ্রেড করুন"; "ক্রেডিট টপ-আপ"; "প্ল্যান নিন"; "অর্ডারটি আনলক
করবেন?"; "1,000 ক্রেডিট কাটা হবে, থাকবে 3,350 ক্রেডিট। ক্রেডিট ফেরত হবে না।"; "অর্ডার আনলক হয়েছে · 1,000 ক্রেডিট কাটা
হয়েছে"; "আনলক করলে পুরো ঠিকানা দেখা যাবে।"; "আনলক করতে মালিককে বলুন।"; "ফেক মনে হলে আনলক না করে ক্যানসেল করুন।";
"আপনার প্ল্যানের 10টা প্রোডাক্ট ফুল।"; "প্রোডাক্ট: 250 ক্রেডিট"; "ছবি · 3 MB: 150 ক্রেডিট"; "মোট 400 ক্রেডিট"; "400
ক্রেডিট দিয়ে প্রোডাক্ট যোগ করুন"; "150 ক্রেডিট দিয়ে সেভ করুন"; "স্টোরেজ ফুল (50 MB)"; "100 ক্রেডিট দিয়ে চালিয়ে যান";
"অনেক প্রোডাক্ট? +500 প্রোডাক্ট অ্যাড-অন · ৳149"; "বেশি ছবি? এক্সট্রা স্টোরেজ · +1,024 MB · ৳29"; "স্টোরেজ ফুল থাকলে
প্রতিবার না জিজ্ঞেস করে ক্রেডিট কাটুন"; "নতুন প্রোডাক্ট যোগ করতে মালিককে বলুন।"; "মেয়াদ শেষে বেসিকে যান"; "9 Nov-এ
বেসিকে যাবে।"; "বাড়তি 5টা প্রোডাক্ট: 1,250 ক্রেডিট"; "বাড়তি 30 MB: 1,500 ক্রেডিট"; "যতদিন বাড়তি থাকবে, প্রতি মাসে
2,750 ক্রেডিট।"; "আপনার ক্রেডিট থেকে কাটা হবে (আছে 4,350)। বেসিকের পেমেন্ট ৳149।"; "আপনার ক্রেডিট কম (আছে 1,240), তাই
বেসিকের পেমেন্ট হবে ৳177; আপনার ক্রেডিট যেমন আছে থাকবে।"; "প্রোডাক্ট ঠিক আছে: 10টা, বেসিকে 10টা"; "বড় ফাইলগুলো";
"বেসিকে বাড়তি 30 MB: প্রতি মাসে 1,500 ক্রেডিট। ফাইল মুছলে কমবে।"; "বেসিক রিনিউ · ৳149"; "বেসিক নিন · ৳177"; "আপনার
ক্রেডিট থেকে কাটা হবে"; "বাড়তির জন্য ৳28"; "এখন দিতে হবে" (the app: "দিতে হবে"); "আপনার ক্রেডিট কম (আছে 1,240), তাই
বাড়তিটা এই পেমেন্টে যোগ হলো। আপনার ক্রেডিট যেমন আছে থাকবে।"; "আপনার ক্রেডিট নেই, তাই বাড়তিটা এই পেমেন্টে যোগ হলো।";
"আপনার ক্রেডিট কম: লাগবে 1,000 ক্রেডিট, আছে 400 ক্রেডিট।"; "আপনার লেখা প্রোডাক্টটা এই ফর্মে থাকবে।"; "রিনিউতে
বাড়তি"; "রিনিউর সময় আপনার ক্রেডিট থেকে কাটা হবে।"; "আপনার ক্রেডিট কম: রিনিউতে লাগবে 2,750 ক্রেডিট, আছে 1,240 ক্রেডিট।"; "যতদিন বাড়তি থাকবে, প্রতি রিনিউতেও কাটা হবে।"; "এরপর
প্রতি প্রোডাক্ট 250 ক্রেডিট"; "বাড়তি প্রোডাক্ট (10টার পরে)"; "বাড়তি স্টোরেজ, প্রতি MB (50 MB-র পরে)"

## 7. The owner's answers (2026-12-21, 2026-12-22), all settled

The questions as this doc numbered them, with the answers.

1. **Products past the limit:** 250 credits a product, once when it is added (not 1,000); an operator rate (OQ-P2).
2. **The ৳149 / +500 products add-on:** stays, beside it (OQ-P5).
3. **The auto-unlock switch:** yes, off by default (OQ-8).
4. **Last month's locked orders:** stay locked until unlocked or upgraded (OQ-9).
5. **One order unlock:** 1,000 credits, as drawn (OQ-4).
6. **The per-day order limit on paid plans:** dropped (OQ-6).
7. **A verified advance payment:** unlocks its order free (OQ-17).
8. **An extra-orders add-on:** none (OQ-18).
9. **Storage past the limit:** 50 credits a MB (not 10), rounded up, an operator rate; the switch "স্টোরেজ ফুল থাকলে
   প্রতিবার না জিজ্ঞেস করে ক্রেডিট কাটুন", off by default (OQ-S1, OQ-S4).
10. **The Play build:** may spend credits the seller has; no top-up, add-on, upgrade, buy button or link to buying;
    short of credits, plain words (the support button and the SMS came with decision 20). The web and the download APK
    keep every button (section 3f).
11. **The operator lowers a plan's limit:** shops keep what they already have; only new items cost (OQ-D11).
12. **A move to a smaller plan, and the first plan after a trial:** replaces "delete first". Any plan can be picked; it
    costs the plan's price + extra products × 250 + extra MB × 50 credits, counted at that moment, due at the switch and
    at every renewal. Credits cover it: taken, the plan's price paid alone. They don't: one payment of price + the whole
    fee, split by Lytro into the plan and credits; existing credits untouched; rounded up to a whole taka, the leftover
    kept as credits; 3- and 6-month terms × months. Example: 2,750 credits a renewal; short of credits ৳149 + ৳27.50 →
    ৳177 (sections 3d, 3e).
13. **Archived products:** archived products count (owner confirmed 2026-12-25; the old code did not count them, PRD-13) (OQ-P11).
14. **Who pays the renewal fee (2026-12-22):** every shop over its plan's limits at renewal, each renewal, whether it
    moved down or paid per item on its own plan; a per-item charge covers only the current period. Every product and
    storage credits sheet says "যতদিন বাড়তি থাকবে, প্রতি রিনিউতেও কাটা হবে।" (RF-1).
15. **The Basic plan screens (2026-12-22):** the current Basic everywhere: 10 products, 50 MB, extra products 250 credits
    each (the card's "then 250 a product" line later went: decision 19).
16. **Basic like every plan (2026-12-22):** "treat every plans same way, a number of orders and products included".
    Basic drops both per-use fees (1.5% of a shipped order, at least 2,000 credits; 1,000 credits a new product). It is
    ৳149 a month with its 5,000 credits and includes 5 orders a month (the owner, the same day: "5 orders … not 100"),
    10 products and 50 MB; past them, the same rules as every plan: an order unlock 1,000, an extra product 250, an
    extra MB 50, the renewal fee (decision 14). A trial's 5 orders are a separate limit, for its whole life.
17. **Credits only in Basic (2026-12-22):** "there is no free credit in the plan other than basic". Basic includes 5,000
    credits a month; Starter, Growth and Pro include none: they start at zero and top up. No other plan's card says
    "প্রতি মাসে … ক্রেডিট পাবেন".
18. **Credits on orders and payments (2026-12-22):** "we deduct credit to unlock order only, it is same for every order
    and independent of order value": the flat unlock (1,000) past the month's orders is the only credit charge on an
    order; nothing per shipped or booked order, whatever its value. "payment verification fee is applicable for
    automated bkash checkout, not for listener": a payment the Listener matches is free; a verification fee may apply
    only to automated bKash checkout (the payment gateway). No rates list, credits page, history row or note shows a
    Listener fee.
19. **Plan cards show only what a plan includes (2026-12-22):** "remove extra pricing completely from plan card, seller
    can see it in dashboard". Every plan card (the dashboard's and the app's plan pages, the website's pricing) lists
    the plan's price, credits (Basic only), orders, products, seats, storage and features; no "এরপর প্রতি প্রোডাক্ট 250
    ক্রেডিট", no unlock or MB price, no note of extra prices under the cards. The extra prices stay inside the
    dashboard and the app: the credits page's rates, Usage, and the sheets a seller sees on reaching a limit. The
    smaller-plan box (OQ-D3) stays: it is the shop's own figure for a move, not a price list.
20. **The Play build's dead ends (2026-12-22, "button + sms"):** the five screens that leave a Play-build seller no way
    forward (`OQ-PL2` unlock short, `OQ-PL4` product short, `OQ-S3` storage short, `OQ-PL6` renewal short, `OQ-PL7`
    trial over) each carry the Play build's support button, "লিট্রো সাপোর্টে যোগাযোগ করুন" (the live chat with Lytro, one
    line, as PLAY-RELEASE-PLAN §2.2 draws it); no buy, top-up, upgrade or "pay elsewhere" words, and the screen never
    mentions the SMS. Outside the app, Lytro sends the shop owner's phone one SMS with the link to pay on lytro.app
    (the server knows the Play build by its `LytroPlay` user-agent mark): at most once a day per shop, paid by Lytro,
    never from the seller's credits. The cases:
    - unlock short: "লিট্রো: অর্ডার খুলতে 1,000 ক্রেডিট দরকার, আছে 400। টপ-আপ: lytro.app/topup" (`OQ-PL8`);
    - product short: "লিট্রো: প্রোডাক্ট যোগ করতে 400 ক্রেডিট দরকার, আছে 100। টপ-আপ: lytro.app/topup";
    - storage short: "লিট্রো: ছবি রাখতে 100 ক্রেডিট দরকার, আছে 60। টপ-আপ: lytro.app/topup";
    - renewal short: "লিট্রো: রিনিউতে বাড়তির জন্য 2,750 ক্রেডিট দরকার, আছে 1,240। রিনিউ: lytro.app/renew";
    - trial over: "লিট্রো: ট্রায়ালের 5টা অর্ডার শেষ, নতুন অর্ডার লক থাকছে। প্ল্যান নিন: lytro.app/plan" (`OQ-PL9`).
    A second shortfall the same day (any kind): no second SMS; the next day's first shortfall sends again. A shop owner
    with no phone: no SMS (the screen's button stays). A staff member who hits it: the SMS still goes to the owner, once.
    The link opens the web dashboard's page (sign-in first if needed). The web dashboard and the download APK keep
    their buttons and send no such SMS. The figures are those of the moment the shortfall happened.

21. **No Play Store app for now (2026-12-22):** "i don't need google play to accept payments, i don't need google play
    store app now also only apk app and web browser app please, but we can consider play store app later and it is easy
    since most of the screen share same ui/ux of apk app". Sellers use the web dashboard (the browser app) and the
    download APK, both with every button. Google Play Billing is not used. The Play build's screens and rules here
    (section 3f, decision 20, `OQ-S2`, `OQ-S3`, `OQ-PL1` to `OQ-PL9`) are kept, drawn, for when the Play Store app comes
    back, and are **not part of this build**: no Play-only screens, no support-button dead ends and no shortfall SMS now.
22. **Staff seats (2026-12-22):** "staff seats cost 4900 credit extra". My reading, drawn: a staff seat past the plan's
    seats costs 4,900 credits, the same rule as products and storage: charged when the staff member is added, and at
    every renewal while the seat stays extra (decision 14); a move to a smaller plan counts extra seats in its fee
    ("বাড়তি 1 জন স্টাফ: 4,900 ক্রেডিট"). The credits charge replaces offering the ৳49 seat add-on in these sheets (the same
    price, one way). The credits page's rates list "বাড়তি স্টাফ সিট 4,900". Plan cards stay plain (decision 19). Paired
    Listener phones: unchanged. A seat freed by removing staff stops counting from the next renewal; staff who can't
    pay see that the owner is asked; the fee shows final figures only.

23. **Which credits pay what (2026-12-23, settled):** "here we can't consider the free allowance credit provided with plan to
    meet extra fee"; "free credit with plan can pay within the same plan beyonds plan limit, but when seller want to go
    down they can't use free credit to cover the extra credit, they need top up"; "renewal can't use the free credit".
    - **A renewal's fee** (the shop's own plan, still over its limits) **and a move to a smaller plan's fee** (at the
      switch and at that plan's renewals): paid ONLY from top-up credits (the top-up pot). Short of them, the one
      payment of plan + the whole fee, as before; the credits the shop has stay untouched. The plan's own included credits
      (Basic's 5,000) never count toward it. This amends RF-4 and OQ-D4.
    - **Charges between renewals** while the shop stays on its plan (an order unlock 1,000, a product 250, an MB 50, a
      staff seat 4,900): any credits pay them, the plan's first, as every credit charge.
    - The sheets compare with the top-up credits, in final figures: "আপনার টপ-আপ করা ক্রেডিট থেকে কাটা হবে (আছে 4,350)।
      বেসিকের পেমেন্ট ৳149।", "আপনার টপ-আপ করা ক্রেডিট কম (আছে 1,240), তাই বেসিকের পেমেন্ট হবে ৳177; আপনার ক্রেডিট
      যেমন আছে থাকবে।", and on the renewal sheet "টপ-আপ করা ক্রেডিট আছে …". The rule lives in one place in the
      server (`PLAN_FEE_POTS`, `over-limit-charges.ts`).

## 8. Build and deploy notes

- **Not in this build (decision 21):** the Play build's screens, its support-button dead ends and the shortfall SMS (decision 20) wait for the Play Store app.
- **The website's words (decisions 16, 18):** the closing headline "অর্ডার পাঠালে তবেই ফি" becomes "অর্ডারে কোনো কমিশন নেই"
  (`apps/website/src/components/landing/final-cta.tsx`, "Open your shop today. No commission on orders."); the
  payments block's "service charge … when Lytro verifies payments automatically" becomes "সার্ভিস চার্জ শুধু অটোমেটিক বিকাশ
  চেকআউটে" (`apps/website/src/components/landing/why-lytro.tsx`). Drawn in `lytro-landing-v2-pp99.html`.
- **Basic's fees in the live code (decision 16):** the website's pricing card still lists them
  (`apps/website/src/components/landing/pricing.tsx`, `usageFees`, lines ~50-51); the app's Basic line
  (`apps/seller-app/src/billing/rules.ts`, G-05's line, ~450); the dashboard's fee lines
  (`apps/dashboard/src/views/plan/payg-fees.ts`); the server charges them where a shop has `usageFees`
  (`apps/server/src/modules/catalogue/services/product.service.ts`, and the order fee). The build takes Basic's
  fees out of every screen.
- **Production:** the Basic plan's `usage_fees` feature must be switched off at release. It is a production setting
  and the owner's word.
- **The Listener's fee (decision 18):** production's rate `listener_verification_pct` must be 0 (migration 0099
  seeded 0.10); `VerificationFees.chargeListener` (`apps/server/src/modules/balance/services/verification-fees.ts`)
  charges nothing when the rate is 0. Check and set it at release, with the owner's word.
- **Basic's order limit (decision 16):** before release, check in the console that production Basic's order limit
  (`plan_limits`) is 5 a month. Section 2 shows what the code had (100 a month, 10 a day).
- **The Play build's SMS (decision 20):** a server-side shortfall hook for requests carrying the `LytroPlay` mark, a
  once-a-day-per-shop guard, Lytro-paid SMS (not the seller's credits), and the short links on lytro.app (top-up,
  renewal, choosing a plan).
- **Play policy, tutorials:** the Play build's tutorial row hides the payment and top-up tutorial videos.
- **The app's screen comparison** (`apps/seller-app/compare`): `G-05`, `G-06`, `G-01` (its fee rows) and `PL-02` change
  in the sketch and `PL-09` leaves it; the build redraws the references (`node compare/compare.ts sketch`) and drops
  PL-09's entry with the app's booking-fee screen.

Nothing is open: decision 22 settled the staff seats.

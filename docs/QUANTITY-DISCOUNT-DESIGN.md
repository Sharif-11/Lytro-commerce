# Quantity rule and offer dates -- design (sketch)

**Status:** sketch for the owner's approval. First drawn 2026-12-11; **redrawn 2026-12-15 on product form v2** (#497,
main `fec13b0a`); **updated 2026-12-15 (v3)** with the owner's answers (§8), the product's unit in the rule's words and
the tag on product cards. Nothing is built until it is approved; then one PR on this branch (`docs/quantity-discount`): server,
web dashboard, storefront and the seller app together.

**Sketch** (new screens only; every approved screen is unchanged):
- Seller app: `docs/brand/lytro-seller-app-v2.html`, the screens `QD-01`...`QD-16` (after PF-13).
- Web dashboard: `docs/brand/lytro-dashboard.html`, group "Quantity rule + offer dates (sketch 2026-12-15, on form
  v2)", the `qd-*` screens.
- Storefront product page, home and offer pages: `docs/brand/lytro-storefront-builder.html`, the `qd-pp*`, `qd-home-tag`
  and `qd-o-*` screens. They sit there because the product page as built (one page for /p/ and /l/, `oe-pp`) is drawn in that file.
- Storefront cart, checkout and a category: `docs/brand/lytro-storefront.html`, group "Quantity rule (sketch
  2026-12-15)", `qd-cart`, `qd-checkout` and `qd-category`.
- Pictures: `Desktop/Lytro screenshots/quantity-discount/v3/` (`app/`, `web/`, `storefront/`): every screen the v3 update
  changed or added. `v2/` keeps the earlier pictures.

## 1. The owner's words (2026-12-10)

**Offers:**
- Offers with start and end dates and free delivery: **"yes"**.
- The storefront's অফার chip switch is included, as the app sketch's D-27 draws it.

**The quantity rule:**
- "seller may offer free delivery for more than x quantity or may offer a discount fix amount or percentage. for
  example, 3 ta nile delivery charge free, 4 ta nile 500tk discount, 5 ta nile 8% discount. it is not only for offers
  only".
- "here it is for an specific product only".
- "you got me wrong there is no ladder, i give examples of three rules, not a tiered one".
- "there is one rule, if you buy x unit you get either free delivery or y tk discount or z% discount".
- The input, on every product: "___ nile [3 option] 1. delivery charge free 2. ___tk discount, 3. ___% discount".
- "x unit or more".

**2026-12-15**, looking at the rule's sheet (`[3] নিলে [ডেলিভারি চার্জ ফ্রি ▾]`): **"it should be x unit nile, not x
nile"**. The product's unit goes between the number and নিলে. The same day the owner answered the ten questions (§8).

## 2. What it is

**Two features in one PR:**
1. **Offer dates and free delivery.** An offer can start and end by itself on dates the seller sets. A new kind of
   offer, ফ্রি ডেলিভারি, makes delivery free for orders with its products. A switch decides whether the offer's products
   are listed under the shop's অফার link.
2. **The quantity rule (বেশি নিলে ছাড়).** One optional rule on each product: buy x or more of it and get ONE benefit,
   either free delivery, or ৳y off, or z% off. It has nothing to do with offers and works with or without one.

**The product form's line, exactly as the owner wrote it:**

`[ 3 ] পিস নিলে [ ডেলিভারি চার্জ ফ্রি ▾ ]`

The word after the box is the product's own stock unit (স্টকের একক): পিস unless the product is counted in কেজি,
গ্রাম, লিটার, মিলি, ডজন, প্যাক or বক্স (the built `su_*` words). A cake sold by weight reads `[ 2 ] কেজি নিলে [ ৳100 ]
[ টাকা ছাড় ▾ ]`. Every sentence about the rule uses the same unit (QD-26).

The picker's three options:
1. ডেলিভারি চার্জ ফ্রি
2. `[ 500 ]` টাকা ছাড়
3. `[ 8 ]`% ছাড়

Options 2 and 3 show their own amount box beside the picker. An empty quantity box means the product has no rule.

**Where it sits on product form v2** (the owner's order for form v2: photos, name, price, description, the options,
category, payment policy, more settings; sections continuous with small gaps, no dividers):
- **App:** its own row, **বেশি নিলে ছাড়**, in the same row style as ক্যাটাগরি and পেমেন্ট পলিসি, directly under
  পেমেন্ট পলিসি and above আরও সেটিংস. Unset it says "সেট করা নেই · যেমন 3 পিস নিলে ডেলিভারি ফ্রি"; set, it says the
  rule in words ("3 পিস বা বেশি নিলে ডেলিভারি চার্জ ফ্রি"). A tap opens a bottom sheet with the owner's line, the picker
  opening as a dropdown under it, a worked example under the line, নিয়ম সরান once a rule is set, and ঠিক আছে.
- **Web:** the line itself, as a field at the end of the main card, right under the payment policy field; আরও সেটিংস
  stays in the right column as built. The web has the room to show the line in place, so there is no sheet. On a narrow
  screen the picker moves under the boxes when a ৳ or % box is showing, so its words never shorten to "টা…".

## 3. The rule, point by point (my reading, for approval)

Each point is how I read the owner's words. Please correct any that is wrong.

| # | Point | My reading |
| --- | --- | --- |
| QD-1 | How many rules | **One optional rule per product.** No tiers, no ladder. A product has no rule, or exactly one. |
| QD-2 | Independent of offers | The rule is set on the product and works whether or not the product is in an offer. |
| QD-3 | What counts towards x | **The pieces of THAT product in one order**, all its designs and sizes added together. A kurti bought as 2 blue M + 1 red L counts as 3. Other products never count. |
| QD-4 | "x or more" | Settled by the owner: x or more qualifies. 8 pieces of a "4 পিস নিলে" product qualify. |
| QD-5 | ৳y off | **Taken ONCE off that product's line, not per piece**, whenever the count is x or more (the owner, 2026-12-15: "for equal or greater amount discount only once"). 4 sarees get ৳500 off; 8 sarees still get ৳500 off, not ৳1,000. |
| QD-6 | z% off | Off that product's line total (all its designs and sizes), rounded down to whole taka, as offers round (OF-11). 5 panjabis at ৳1,450 = ৳7,250, 8% = ৳580 off. |
| QD-7 | Free delivery | **The whole order's delivery charge becomes ৳0 for the shopper.** The seller still pays the courier. The order total and the COD amount drop by the delivery charge. |
| QD-8 | Several products with rules in one cart | **Each applies on its own.** A kurti's free delivery and a saree's ৳500 both apply. Two free-delivery rules met still make delivery ৳0 once (QD-20). |
| QD-9 | With an offer on the same product | **The offer price first, then the rule on top.** A saree at ৳3,200 in a 10% offer sells at ৳2,880; 4 of them = ৳11,520, less the rule's ৳500 = ৳11,020. |
| QD-10 | The storefront | The product page shows its rule under the price, in words ("3 পিস বা বেশি নিলে ডেলিভারি চার্জ ফ্রি"). The product page's order summary (that page is the product's own checkout) nudges, always while the chosen quantity is short, one line per product ("আর 2 পিস নিলে ডেলিভারি চার্জ ফ্রি") and, once met, shows the cut or the free delivery as its own line, the total and the button following. The cart nudges per line while short; a met line says so ("4 পিস নিয়েছেন: ৳500 ছাড় পেয়েছেন"). Cart and checkout show the cut and the free delivery as their own lines. Product cards in lists carry a short tag (QD-40). |
| QD-11 | Orders the seller makes by hand | Web New order and app New order **apply the rule by themselves**, and show it with a remove control (সরান) for that order only. Removed, it can be put back (ফিরিয়ে দিন). |
| QD-12 | Placed orders | **Keep their price** when the rule changes or is removed later. The order keeps a copy of the rule it was priced with. |

## 4. Every other case, with my reading

| # | Case | My reading |
| --- | --- | --- |
| QD-13 | Designs or sizes at different prices | The % applies to the product's whole line total, each design and size at its own price. Blue M ৳1,200 x2 + red XL ৳1,300 x1 = ৳3,700; 10% = ৳370. The ৳ cut is shared across the product's lines in proportion to their totals (the last line takes the remainder), so each line's total stays right for tax, returns and exports. |
| QD-14 | An order edited after it was placed | **The rule re-applies on save, from the copy kept on the order** (QD-12), not from the product's rule today. Quantities going up or down can make it apply or stop applying. A product newly added during the edit brings its rule as it stands now. A rule the seller removed on this order stays removed. A booked order's items can't be edited today (c36), so this never moves a booked parcel's COD. |
| QD-15 | A return takes the count below x | **No automatic change**, as returns work today: a return records the pieces back and never re-prices the order. The order page shows a note on the rule's line: "রিটার্নের পরে 2 পিস রইল, নিয়ম ছিল 4 পিস বা বেশি। ছাড় আগের মতোই আছে।" (the owner, 2026-12-15: no take-back) The seller settles any difference by hand. |
| QD-16 | Courier COD | The COD amount is the order's grand total less any advance, as today, so a rule's cut or free delivery is already in it. Booking sends that amount. The seller's courier charge does not change. |
| QD-17 | The shopper's SMS and the order-placed page | The SMS keeps its one total (after the cut), with no extra line, to stay one SMS long. The order-placed page and the tracking page show the cut line and "ডেলিভারি · ফ্রি", like checkout. |
| QD-18 | The shop's invoice and the label | The label prints the COD only (unchanged). The order page, the shopper's tracking page and the data export carry the cut as its own line (`ruleDiscount` per item, `deliveryWaived` on the order). |
| QD-19 | Delivery set by hand | A delivery charge the seller types by hand (New order's হাতে দিন) **wins over the rule's free delivery**, as hand-set prices always win (the owner, 2026-12-15: yes). The rule's line then says "হাতে দেওয়া চার্জ". |
| QD-20 | An offer's free delivery and the rule's free delivery together | No double count: delivery is ৳0 once. The checkout line names the first that applied (the offer's, then the rule's). |
| QD-21 | A delivery zone already charging ৳0 | Nothing to waive. The rule still shows "ডেলিভারি ফ্রি" on the product page, but no cut line appears in the cart or on the order. |
| QD-22 | Pickup or dine-in (no delivery) | Free delivery has nothing to waive; ৳ and % rules apply as normal. |
| QD-23 | The smallest x | **2.** A rule at 1 is just a lower price, which the price box already does. The form refuses 1 and 0: "কমপক্ষে 2 পিস হতে হবে।" (in the product's unit). Largest 999. |
| QD-24 | % bounds | **1 to 90**, the same bounds as offers (OF-18): "1 থেকে 90-এর মধ্যে হতে হবে।" |
| QD-25 | ৳ bounds | A whole number from ৳1. **Capped at the product's line total, never below ৳0.** A ৳500 rule on 3 pieces of ৳120 takes ৳360, not ৳500. The form warns when ৳y is more than x pieces cost at today's price ("3 পিসের দাম ৳360, ছাড় এর চেয়ে বেশি হতে পারে না।"), and refuses to save it. |
| QD-26 | The unit in the words | **The product's own stock unit stands after the number everywhere the rule is said** (the owner, 2026-12-15: "x unit nile, not x nile"): the form's line, its sentence, the product page, the nudge, the cart and checkout notes, the order's chip and note, the card tag. পিস by default; কেজি, গ্রাম, লিটার, মিলি, ডজন, প্যাক, বক্স as the product is set; English "pcs", "kg" and so on. The quantity counts in that unit: a ডজন product counts dozens. If the seller changes the unit later, the words follow; placed orders keep theirs (QD-12). |
| QD-26a | Measured units (কেজি, গ্রাম, লিটার, মিলি) | **My reading: x is a whole number for every unit**, so the rule stays simple to say and to read ("2 কেজি নিলে", never "1.5 কেজি নিলে"). A shopper's quantity can still have decimals there (UOM-03): 2.5 কেজি meets a 2 কেজি rule. |
| QD-27 | Combos | A combo is its own product and can have its own rule. A piece inside a combo does not count towards the single product's rule. |
| QD-28 | Add-ons | The % comes off the line as charged, add-ons included (gift wrap rides with the line). |
| QD-29 | Advance payment products | The cut lowers the line total; the advance stays the product's advance, never more than the line (PRD-08). Free delivery makes the "delivery first" part ৳0. |
| QD-30 | Tax | Prices include tax: each line's included tax is worked out after the cut, as with today's discounts (TAX-03). No total changes because of tax. |
| QD-31 | The seller's own order discount | Still there in New order (অর্ডারে ছাড়). It comes after the rule and can't take the total below ৳0. |
| QD-32 | Stock short ("orders beyond stock") | The rule counts what is ordered, short or not. |
| QD-33 | The rule changes while a shopper's cart is open | The cart and checkout ask the server again (they already do for prices); checkout shows "দাম বদলেছে" as for any price change, and the order is priced by the rule at the moment it is placed. |
| QD-34 | Meta events and the catalogue feed | Product events and the Facebook catalogue keep the base price (the offer price while in an offer). The rule is a promotion and is not a price. Purchase sends the order's grand total, as today, so the cut is in it. |
| QD-35 | The public API | `GET /v1/catalogue/products/:id` gains `quantityRule: { minQuantity, kind, amount } \| null`. The order quote (`/v1/delivery-estimate`) and the placed order return each rule's cut and whether delivery was made free. |
| QD-36 | Copying a product (PRD-18) | The copy takes the rule too. |
| QD-37 | A product in the অফার list | The rule alone does not put a product under the shop's অফার link. Only offers do (see OD-6). The owner, 2026-12-15: "no". |
| QD-38 | Staff | Whoever can edit products can set the rule; whoever can make orders can remove it on an order. |
| QD-39 | Activity | Setting, changing and removing a rule go in the shop's Activity, and so does removing it on an order. |
| QD-40 | The tag on product cards | **Yes** (the owner, 2026-12-15). Every card of a product with a rule, in the shopper's lists (home rows, a category, search, অফার and an offer's own page), shows a small tag under the price: the tag icon and short words in the product's unit, "3 পিস নিলে ডেলিভারি ফ্রি", "4 পিস নিলে ৳500 ছাড়", "5 পিস নিলে 8% ছাড়". It may wrap to two lines on a narrow card. It sits in the card's text, not on the photo, where the sale, new and best seller tags stack. Each design's card of the product carries it (a product shown as 3 design cards shows it 3 times). A card in an offer shows the offer price and the tag together (QD-9). The seller app's and the dashboard's own product lists don't show it. |

## 5. Offer dates, free delivery and the chip

| # | Point | My reading |
| --- | --- | --- |
| OD-1 | Dates | An offer can have a start and an end, each a date and a time (Bangladesh time; the owner, 2026-12-15: date and time). The time defaults to 12:00 am for a start and 11:59 pm for an end. Both are optional. No start = it starts when the seller taps Start (today's way). No end = it runs until the seller ends it. |
| OD-2 | Starting and ending by itself | A job checks every minute. At the start time the offer starts exactly as Start does today; at the end time it ends exactly as End does (old prices back). The seller gets a notification each time. |
| OD-3 | A start date in the past | Saving starts it at once. |
| OD-4 | End before start, or end in the past | Refused, naming the field: "শেষের সময় শুরুর পরে দিন।" |
| OD-5 | Something changed before an offer starts by itself | A product whose price fell below a ৳ cut, or that was deleted, is left out when it starts; the offer starts with the rest. The notification and the offer's page name each product left out. (A product in another offer can't happen: OF-16 already holds products for not-started offers.) |
| OD-6 | The chip switch: "শপের অফার পেজে দেখান" | On (the default): the offer's products are listed under the shop's অফার link (/offers), as today. Off: they still sell at the offer price and the offer keeps its own link (/offers/<name>, e.g. for a Facebook live), but they are not listed under অফার and don't make the অফার link appear, in the header or the footer, when no other offer is listed. |
| OD-7 | Free delivery offer | A third kind beside % and ৳. It changes no price. Any order with at least one of its products has delivery ৳0 for the shopper. |
| OD-8 | Free delivery's minimum order (optional) | Kept (the owner, 2026-12-15: "ok"). An optional "কমপক্ষে কত টাকার অর্ডারে" box (D-26 already drew "ফ্রি ডেলিভারি ৳2,000+"). Empty = any order with its products. The minimum is checked against the order's goods after every cut, before delivery. |
| OD-9 | Free delivery for the whole shop | The picker's "সব প্রোডাক্ট" choice, which also covers products added later. |
| OD-10 | A product in a price offer and a free delivery offer | Allowed: one price offer and one free delivery offer at a time per design. Two free delivery offers on the same product are refused, naming the other, as OF-16 does. |
| OD-11 | Offer page and product page for a free delivery offer | The offer's own page lists its products with "ফ্রি ডেলিভারি" in the head. The product page shows "ফ্রি ডেলিভারি" under the price while it runs. |
| OD-12 | Changing dates while running | Allowed (OF-15 live edits): a new end time; a start time can't be moved once started. |
| OD-13 | The offers list | Three groups, as today: চলছে (with "… পর্যন্ত" when it has an end), শুরু হয়নি (with its start date when it has one: "15 ডিসেম্বর, সকাল 10:00 থেকে"), শেষ হয়েছে. |
| OD-14 | Placed orders | Keep their free delivery after the offer ends (OF-20). |

## 6. Screens

**Seller app** (`lytro-seller-app-v2.html`, `QD-01`...`QD-16`; built on form v2's PF-01/PF-02, the offers D-26/D-27, the
order C-13 and New order C-19):
- `QD-01`: form v2 (PF-01) scrolled to the new row under পেমেন্ট পলিসি, unset.
- `QD-02`: the row's sheet: `[3] পিস নিলে [সিলেক্ট করুন ▾]`, the three choices open.
- `QD-03`: 3 pcs or more: free delivery.
- `QD-04`: 4 pcs or more: ৳500 off, once, with the worked example (৳3,400 becomes ৳2,900).
- `QD-05`: 5 pcs or more: 8% off (৳4,250 becomes ৳3,910).
- `QD-06`: errors: x = 1 and 95%.
- `QD-07`: form v2 filled (PF-02) with the rule set: the row says it in words.
- `QD-08`: the offers list: an end time, no end, an offer kept off the shop's অফার page, a scheduled start, ended.
- `QD-09`: a new % offer with start and end (date and time) and the অফার page switch.
- `QD-10`: the end's date and time sheet (with শেষের সময় সরান).
- `QD-11`: a free delivery offer: the optional minimum order, every product or some, the times, the switch.
- `QD-12`: an order: each item's rule as a chip; the cut and the free delivery as their own lines in হিসাব.
- `QD-13`: the same order after a return took the count below x: the cut stays, with the note.
- `QD-14`: New order, review: the rules applied by themselves, each with সরান.
- `QD-15`: one removed on this order: "ছাড় সরানো হয়েছে" with ফিরিয়ে দিন; delivery ৳70 back.
- `QD-16`: a product counted in কেজি (a strawberry cake, ৳900 a kg): `[2] কেজি নিলে [৳100] [টাকা ছাড় ▾]`, "প্রতি কেজিতে
  না", ৳1,800 becomes ৳1,700.

**Web dashboard** (`lytro-dashboard.html`; built on pfw-short for the form, and the shipped `of-*`, `op-order`,
`order-new`):
- `qd-form-empty`, `qd-form-picker`, `qd-form-free`, `qd-form-taka`, `qd-form-percent`, `qd-form-errors`,
  `qd-form-errors-taka`: the line under the payment policy, in each state.
- `qd-form-kg`: the same line for a product counted in কেজি (স্টকের একক কেজি in আরও সেটিংস); on a phone the picker sits
  under the boxes.
- `qd-offers`: running (with its end; a free delivery offer; one kept off the অফার page), not started (with its start),
  ended.
- `qd-offer-dates`, `qd-offer-free`, `qd-offer-bad-dates`: the offer form's new cards (the discount kinds, কবে চলবে,
  the অফার page switch; for free delivery the minimum and every product).
- `qd-order`, `qd-order-returned`: the order with the cut and free delivery lines; after a return below x.
- `qd-order-new`, `qd-order-new-removed`: New order with the rules applied and সরান; one removed with ফিরিয়ে দিন.

**Storefront:**
- `lytro-storefront-builder.html` (the product page as built, `oe-pp`, and the offer pages `o-page`):
  - `qd-pp`: the rule under the price; the summary nudges "আর 2 পিস নিলে ডেলিভারি চার্জ ফ্রি".
  - `qd-pp-met`: 3 pcs chosen: delivery ৳130 struck, ফ্রি; total and button follow.
  - `qd-pp-taka`: 4 pcs chosen with "4 পিস বা বেশি নিলে ৳500 ছাড়": the cut line.
  - `qd-home-tag` (phone and computer): the home's cards with the tag (QD-40): the kurti 3 pcs free delivery, the
    saree 4 pcs ৳500 off (beside its sale tag), the panjabi 5 pcs 8% off.
  - `qd-o-tag`: an offer's page: offer prices with the tag on the cards that have a rule (both kurti designs).
  - `qd-o-dates`: an offer's page with its end ("৩১ ডিসেম্বর, রাত ১১:৫৯ পর্যন্ত").
  - `qd-o-free`: a free delivery offer's page.
  - `qd-o-hidden`: an offer kept off the অফার page: its own link works; no অফার link in the header or footer.
- `lytro-storefront.html` (the cart and checkout as built):
  - `qd-cart`: one rule met (৳500 off), one a piece short (the nudge).
  - `qd-checkout`: both met: the cut and the free delivery as their own lines.
  - `qd-category`: the category page as built, three cards with the tag.

## 7. What changes underneath

### 7.1 Storage (one migration, kind: add)

- `tenant.products`:
  - `qty_rule_min` integer, null = no rule;
  - `qty_rule_kind` text (`free_delivery`, `taka`, `percent`), null with no rule;
  - `qty_rule_amount` integer (taka or percent), null for free delivery;
  - a check that the three agree (no rule, or min 2-999 with a kind, an amount for taka 1+ and percent 1-90).
- `tenant.offers`:
  - `cut_kind` gains `free_delivery`;
  - `cut_amount` becomes nullable (free delivery has none);
  - `min_order` money, nullable (OD-8);
  - `starts_at`, `ends_at` timestamps, nullable (OD-1);
  - `in_sale_list` boolean, default true (OD-6);
  - `whole_shop` boolean, default false (OD-9).
  - The OF-16 hold becomes per kind: price offers and free delivery offers are checked apart.
- `tenant.order_items`: `rule_discount` money, default 0. The item total becomes quantity x price - item discount -
  rule discount.
- `tenant.orders`:
  - `delivery_waived` money, default 0 (what the shopper would have paid);
  - `delivery_free_by` text, null / `rule` / `offer`;
  - `quantity_rules` jsonb: the copy of each rule applied: product, name, min, kind, amount, pieces, cut, removed.
- The previous release ignores every new column, so a rollback is safe; old orders read as "no rule".

### 7.2 The pricing engine

- `priceOrder` (orders/services/order-pricing.ts) is the one place an order is priced: order create, New order's quote,
  the order editor and the storefront's estimate. It gains:
  - the rules of the products on the order;
  - the running free delivery offers.
- For each product with a rule:
  - add up its lines' quantities;
  - when the sum reaches x and the rule isn't removed on this order:
    - ৳: the cut, capped at the product's lines, shared across them;
    - %: the cut of each line, rounded down to whole taka;
    - free delivery: marks the order.
- A free delivery from the rule or an offer makes the worked-out delivery charge 0 and records what was waived, unless
  the charge was set by hand (QD-19).
- Then come the order discount, tax, the advance and COD, as today.
- The ledger, courier booking, SMS, exports and the Meta event read the totals as today, so they need no change beyond
  the export's new columns.

### 7.3 Offers

- `OfferService` start and end become callable by a scheduled job (every minute, heartbeat-checked like the billing
  sweep) for offers whose `starts_at` or `ends_at` has passed.
- Each automatic start or end:
  - clears the shop's pages from the edge, as a manual one does;
  - writes the Activity entry (by "Lytro, on schedule");
  - sends a notification.
- The public `onSale` list leaves out products whose only sale is an offer with `in_sale_list` off.

### 7.4 Routes

- **Dashboard:**
  - product create and update take `quantityRule`;
  - the product read returns it;
  - offers take `kind: free_delivery`, `minOrder`, `startsAt`, `endsAt`, `inSaleList` and `wholeShop`;
  - New order's quote returns each rule's cut;
  - order create and edit take `removedRules: productId[]`.
- **Public:**
  - the product detail's `quantityRule` and the product's `stockUnit` (for the words);
  - each product card in the lists (home rows, category, search, offers) gains `quantityRule` and `stockUnit`, for the
    tag (QD-40);
  - the estimate and the placed order's cut lines and `deliveryFree`;
  - an offer's `kind` and `minOrder`.
- **The seller app** uses the same routes.

### 7.5 Checks

- Server specs:
  - every QD and OD case above, including the cap, rounding, the offer-then-rule order, two products' rules together,
    hand-set delivery, a zone at ৳0, edits from the kept copy, and returns leaving the total alone;
  - the scheduler: a start in the past, a product left out, an end;
  - another shop's product refused;
  - the route inventory, field labels in both languages, and a real boot of the built server.
- Browser tests for each screen beside the sketch, in the dashboard, the storefront and the app's compare.
- Every package's checks, Prettier, and the migration rules check.

## 8. The owner's answers (2026-12-15)

The ten questions went to the owner with my recommendation on each. The answers:

1. **৳y off:** "your suggestion, for equal or greater amount discount only once". Once per product line whenever the
   count is x or more (QD-5).
2. **The row's name:** "keep it": বেশি নিলে ছাড়.
3. **The product page's nudge:** "yes" (QD-10).
4. **When the nudge shows:** "your suggestion": always while short, one line per product (QD-10).
5. **A tag on product cards in lists:** "yes, a small rule tag". Drawn as QD-40 (`qd-home-tag`, `qd-o-tag`,
   `qd-category`). This was not my recommendation; it is in this PR.
6. **Free delivery's optional minimum order:** "ok" (OD-8).
7. **A return below x:** "ok": no take-back; the order says so and the seller settles by hand (QD-15).
8. **A product with a rule under অফার:** "no" (QD-37).
9. **Offer times:** "your suggestion": date and time, defaulting to 12:00 am and 11:59 pm (OD-1).
10. **Hand-set delivery beats the rule's free delivery:** "yes" (QD-19).

Also on 2026-12-15, about the rule's sheet: "it should be x unit nile, not x nile". The product's unit now stands after
the number everywhere (§2, QD-26).

**Left for the owner:** approve this sketch (v3), and say if QD-26a's reading (a whole-number x, even for কেজি) is wrong.

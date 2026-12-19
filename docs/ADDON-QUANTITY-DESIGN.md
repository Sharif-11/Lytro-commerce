# Add-on quantity: the add-on counts with the pieces

Sketch only, for the owner's approval (2026-12-19). Nothing here is built.

## 1. The owner's words (2026-12-19)

- "here there is a problem in add on screen. for example, customer tick the add on and make the quantity 2, now you
  calculate total amount correctly but the add on says single quantity only, if customer tick add on and raise quantity it
  will raise add on quantity also and the seller clearly see this, but customer can select some quantity with add on and
  some without add on, for example 2 cloth with add on also and 3 cloth without add on, customer see accordingly. sketch
  only"
- "here make it simpler, raising quantity raise add on"
- "here the customer can add the same products twice with or without add on to the cart, so thts cover the both case"

## 2. The rule

1. A ticked add-on covers every piece of its line. Raising the quantity raises the add-on with it; lowering lowers it.
   There is no separate count to set.
2. Every place that shows the add-on says its count and its money, as final figures:
   - the product page's add-on row: "গিফট র‍্যাপ · × 2 · ৳100" once the quantity is 2 or more (at 1 it keeps "+৳50");
   - the summary under the piece: "+ গিফট র‍্যাপ × 2";
   - the cart, checkout, the placed-order sheet and the tracking page: "+ গিফট র‍্যাপ × 2 · ৳100";
   - the seller's order (web and app): the add-on chip "গিফট র‍্যাপ × 2 +৳100", the box head "+৳100".
3. Some pieces with the add-on and some without: the customer adds the product to the cart twice, once with the add-on
   ticked and once without. The cart already keeps different picks of one product as separate lines, so the cart,
   checkout and the seller's order show two lines: "× 2 + গিফট র‍্যাপ × 2" and "× 3".

## 3. Cases, with my reading

| Case | Reading |
|---|---|
| Quantity 1, add-on ticked | The row shows "+৳50" as today; the summary "+ গিফট র‍্যাপ × 1". |
| Two add-ons ticked | Each shows its own "× 2 · ৳…"; both follow the quantity. |
| A ৳0 add-on | "× 2 · ফ্রি". |
| A required add-on | Unchanged (the built "একটি সিলেক্ট করুন"); it also follows the quantity. |
| A combo line | The add-on counts per combo: "× 2" for 2 combos. |
| The same product, same picks, added again | One line, its quantity grows (as built). |
| The same product, different picks | Two lines (as built). |
| The one-page product page's second line ("আরেকটা সাইজ বা ডিজাইন যোগ করুন") | Unchanged: it carries no add-ons; a mix of with/without goes through the cart. |
| The seller edits the order's quantity | The add-on count follows the new quantity; the line's money as today. |
| Some pieces of a wrapped line returned | Each returned piece takes its add-on with it (the line's piece price already includes it), as today. |
| Courier label | Unchanged: it already prints "+ গিফট র‍্যাপ" on the line with the line's "×2". |
| Seller's New order (web, app) | The line with a ticked add-on shows the same "× 2 · ৳100"; no new control. |
| A product sold by weight (কেজি, লিটার) | Today the add-on is charged per kg like a piece (1.5 কেজি → × 1.5). Question 1. |

## 4. What changes underneath

Display only. The server already stores add-ons per order line and prices them per piece (the line's piece price
includes its add-ons), and different picks are already separate lines. No migration, no new route.

- Storefront: the add-on row (pickers.tsx) shows the count and money once the quantity is 2 or more; the product-page
  summary, the cart line, checkout, the placed sheet (#503) and the tracking page show "× count · money" on the add-on.
- Dashboard: item-chips.tsx's add-on chip carries "× count" and the line's add-on money.
- Seller app: the order chips' add-on box (#502) the same; New order's line the same.

## 5. Screens

| Id | File | What |
|---|---|---|
| aq-pp-all | lytro-storefront-builder.html | Gift wrap ticked, 2 pieces: "× 2 · ৳100"; summary "+ গিফট র‍্যাপ × 2" |
| aq-pp-five | lytro-storefront-builder.html | Raised to 5: "× 5 · ৳250"; the summary and total follow |
| aq-sheet | lytro-storefront-builder.html | The placed sheet: "+ গিফট র‍্যাপ × 2" |
| aq-cart | lytro-storefront.html | The cart: one product twice, 2 with gift wrap, 3 without |
| aq-checkout | lytro-storefront.html | Checkout's summary: the same two lines |
| aqw-order | lytro-dashboard.html | The seller's order on the web: two lines, the add-on chip with its count |
| AQ-01 | lytro-seller-app-v2.html | The seller's order in the app: two lines, the add-on box "+৳100" |

Shots: Desktop/Lytro screenshots/addon-quantity/{storefront,web,app}/.

## 6. Questions for the owner

1. For a product sold by weight or volume (কেজি, লিটার), keep the add-on charged per kg (1.5 কেজি → × 1.5), or charge it
   once per line? My reading: once per line for those units.

# The shopper's product page: the sticky bar and what comes after ordering

Sketch for the owner's approval, 2026-12-16. One small PR on `fix/storefront-sticky-order`. The screens are in
`docs/brand/lytro-storefront-builder.html`, block "Storefront order flow" (`of-*`). Shots are in
`Desktop/Lytro screenshots/storefront-order-flow/`.

## 1. The owner's words (2026-12-16)

1. "here in customer storefront when customer click the sticky order button it scrolls to input box even when every
   input is ok"
2. "the sticky order button amount and order confirm button amount differs by delivery charge", then "the sticky order
   button should not render the amount instead give add cart button here", then "add to cart button with icon and order
   button in same line"
3. "After customer order please scroll to the tracking code portion automatically in larger screen and a bottom sheet in
   mobile screen"

## 2. The sticky bar (phone and tablet, under 1024 px, where the bar shows today)

- **One row, two buttons, no amount and no payment line.** On the left "কার্টে রাখুন" with the cart icon (outlined); on
  the right "অর্ডার করুন" (filled). Both are the built words (`add`, `order_now` in copy.ts). The total stays where it
  is right: on the form's own button ("পণ্য হাতে পেয়ে দেবেন ৳…"), which counts the delivery.
- **Widths:** at 320, 360, 390 and 412 px both labels fit in full, icon included (`of-bar-widths`). Nothing is
  shortened.
- **A /l/ link with the storefront off** has no cart today, so the bar is "অর্ডার করুন" alone, full width
  (`of-bar-landing`).
- **Sold out, or orders paused:** no bar, as now.
- **On a computer (1024 px and up):** no sticky bar, as now; the page's own buttons stay.

### What each button does

| Case | কার্টে রাখুন | অর্ডার করুন |
|---|---|---|
| Design not chosen yet | The design nudge (the photos to choose from), nothing added | The design nudge |
| A required add-on left empty | The page goes to it, "একটি সিলেক্ট করুন" under it | The same |
| Everything chosen, form not touched | Adds to the cart, "কার্টে রাখা হয়েছে" with কার্ট দেখুন (as the page's button) | Goes to the form, nothing red |
| Some boxes typed, one missing or wrong | Adds to the cart | Goes to the first box still wrong and puts the cursor in it |
| Every box right, cash on delivery | Adds to the cart | Places the order, exactly as the form's button |
| Every box right, an advance to pay | Adds to the cart | Places it and goes straight to the payment page, as now |
| Every box right but a wallet still to pick, or the place can't be delivered | Adds to the cart | Goes to the form's button and what it waits on |
| Tapped twice fast | One line added per tap, as now | One order: the same guard and key as the form's button |

"Some boxes typed" means name, phone or address typed. Inside or outside Dhaka can come chosen from an earlier visit, so
it alone doesn't count as started.

## 3. After the order is placed

### Phone (under 1024 px): a bottom sheet (`of-sheet`)

- The product page stays. A sheet rises from the bottom over it, the page dimmed behind.
- **First in view:** ✓ "ধন্যবাদ! অর্ডার হয়েছে", the order number and the shop's call line, then the **tracking ID card**
  with its Copy button, then "অর্ডার ট্র্যাক করুন". The items and "এরপর কী" follow, scrolling inside the sheet. These
  are PlacedView's own parts and words, in its own order.
- **Behind the sheet** the form is cleared (name, phone, address, note), ready for another order. The picks (design,
  size, quantity) stay.
- **Closing:** ✕, a tap on the dimmed page, or the phone's Back button closes the sheet (Back never leaves the page
  while the sheet is open).
- **After closing (`of-sheet-closed`):** a slim green line stays just above the bar: "✓ অর্ডার হয়েছে · K7F2M9QX" and
  "ট্র্যাক করুন ›" (opens the tracking page). Tapping the line itself opens the sheet again. It stays until the shopper
  leaves the page. "ট্র্যাক করুন" is the one new word in this sketch (the built "অর্ডার ট্র্যাক করুন" is too long for
  the line).
- **Reload after ordering:** the page opens fresh with no sheet. My reading: the green line comes back in the same tab,
  from the tracking ID the page already keeps for the phone line (sessionStorage), so the code isn't lost.

### Computer (1024 px and up): brought to the tracking ID (`of-desk`)

- The placed page replaces the product page, as built today.
- New: the page scrolls itself so the tracking ID card is in view, and the card glows softly for 2 seconds. Today it
  could open scrolled down, near "এরপর কী", because the shopper ordered from lower on the page.

### Unchanged

- **An advance to pay:** straight to the payment page, as now; no sheet.
- **The cart's checkout page:** it already opens the order's own page (`/order/<tracking ID>`) at its top, where the
  tracking ID is in the first view on a phone. My reading: leave it as it is.
- The shop's pixel gets the purchase once, as now.

## 4. Build notes

- With the page kept after an order, the order form needs a fresh order key once an order is placed, or a second
  order from the same page would come back as the first one (SFT-06).
- The bar's old amount code goes; the totals live only on the form's button and the summary.
- The sheet and the green line follow the theme's colours; the line's green is the built success green.

## 5. Screens

| Id | Device | What |
|---|---|---|
| `of-bar` | phone | The bar on the page: কার্টে রাখুন + অর্ডার করুন, one row |
| `of-bar-form` | phone | The same bar down by the form |
| `of-bar-landing` | phone | /l/ with the storefront off: অর্ডার করুন alone |
| `of-bar-widths` | computer frame | The bar at 320, 360, 390, 412 px, and the cart-less bar at 320 px |
| `of-sheet` | phone | After ordering: the sheet, tracking ID first |
| `of-sheet-closed` | phone | The sheet closed: the green line above the bar, the form empty |
| `of-desk` | computer | After ordering: the placed page at the tracking ID, glowing |

## 6. Questions for the owner

1. The button's word: the built "কার্টে রাখুন", or "কার্টে যোগ করুন"? (Drawn: the built one, used everywhere else on the
   shop.)
2. After closing the sheet, keep the green "অর্ডার হয়েছে · ট্র্যাক করুন" line above the bar until the shopper leaves the
   page? (Drawn: yes.)
3. The cart's checkout page already opens the order at its top; leave it, or give it the sheet too? (Drawn: leave it.)

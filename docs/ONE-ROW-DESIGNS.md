# One row of photos: picking a design on the product page

Approved by the owner 2026-12-20: "option A, but don't give any title such as design". Screens: `docs/brand/lytro-storefront-builder.html`, ids `od-*`. Shots:
`Desktop/Lytro screenshots/one-row-designs/`. Built in feat/one-row-designs.

## 1. The owner's words

> "there is two lines of image one of them is for selecting design one for scrolling image but its confusing o select a
> design from product detail or landing page"

> "we should inform customer to select a design if they do not select one before pressing button like a validation
> input error"

## 2. Today (as built)

The one product page (`/p/` and `/l/` share `one-page-view.tsx`; the landing page is the same component) shows:

- the gallery: the big photo, its count ("1 / 4") and a thumbnail strip under it, for looking through the photos;
- lower, in the buying column, the design cards (`PhotoCards`): every design photo again, as cards; a tap picks that
  photo's design.

So the shopper sees two rows of nearly the same photos and can't tell which one picks the design (`od-before`). Ordering
before picking a design only shakes the cards; nothing says what is missing.

## 3. A (chosen): one row, the row picks the design

- The thumbnails under the big photo **are** the design picker: one cell per design (its first photo), its name under
  it when the seller named it. A tap picks the design: the cell is ringed and ticked; the big photo shows that design
  (`od-a`, `od-a-picked`). **No title over the row** (the owner: no "ডিজাইন" or "ডিজাইন: নীল"); the pick shows by
  its ring and tick alone, and each cell keeps the design's own name under it only when the seller named it.
- **Rotating ‹ › on the big photo** (the owner, 2026-12-20: "if there are multiple image there are left and right
  scroll button to see every image without selecting. this is rotating"): whenever the product has more than one
  image, ‹ › and a swipe step through EVERY image — each design's photos in row order, then the video — without
  picking anything. › on the last goes to the first, ‹ on the first goes to the last. The count reads "n / total"
  (`od-a-picked` 5 / 8, `od-a-browse` 7 / 8). On a computer ←/→ do the same when the photo has focus.
- Browsing never changes the pick: the picked design keeps its ring and tick; the cell whose photo is on show (when it
  isn't the picked one) gets a light grey outline only (`od-a-browse`). Tapping a cell picks that design and brings
  its first photo to the big photo.
- The video is one image in the sequence: its poster with ▶, played by a tap; the arrows skip nothing.
- The video's cell is last in the row; a tap plays it and never picks a design.
- The separate design-card row is gone. The add-ons (under the designs since #502) now come first in the buying column,
  after the price chips, before the size: the same place they already take when a product has no design photos.
- A product **without designs** keeps plain photo thumbnails: a tap shows that photo, no tick, no names, and the same
  rotating ‹ › over its photos (`od-a-plain`).
- On a computer the row stands at the big photo's left, top to bottom, as the strip does today; no title anywhere; when
  a design is missing, its error line sits in the buying column (`od-a-desk`, `od-a-desk-error`).

## 4. B (to compare): no strip, the cards moved up and bigger

The gallery has no thumbnail strip (count and swipe only). Right under the big photo: "ডিজাইন" and the design cards,
bigger, four to a row, with names; the video stays in the big photo's swipe (`od-b`). On a computer the cards sit under
the big photo.

A keeps one familiar strip that also works for products without designs; B makes the design choice look like the size
choice. I recommend A.

## 5. "Select a design" as an input error (both A and B)

- The page opens with nothing picked (§9), so these are the first thing a shopper in a hurry meets.
- Tapping অর্ডার করুন or কার্টে রাখুন (the sticky bar's or the form's) with no design picked brings the page to the
  design row, rings it red and says under it **"একটি ডিজাইন সিলেক্ট করুন"**, in the same red and size as the form's field
  errors ("নাম লিখুন") (`od-a-error`, `od-b-error`, `od-a-desk-error`, `od-b-desk-error`).
- The same rule for every required choice: a size not picked → **"সাইজ সিলেক্ট করুন"** under the sizes; a colour →
  **"রং সিলেক্ট করুন"**; a must-pick add-on → the built **"একটি সিলেক্ট করুন"**.
- Several missing at once: all show red together; the page goes to the first one, top to bottom
  (`od-a-error-all`: the design, a must-pick add-on and the size).
- Each error clears the moment that choice is made; the others stay until theirs are made.
- The order form's own field errors keep working as built; the choice errors come first because they sit higher.

## 6. Cases (my reading)

| Case | What happens |
|---|---|
| A design out of stock | Shown and orderable, as today (orders beyond stock, OB rules); no stock words for shoppers. |
| A design the seller switched off | Not shown, as today. |
| Many designs | The row scrolls sideways (A); B wraps to more rows of four. |
| A design with one photo | No dots; the count reads "1 / 1" and is hidden. |
| A shared link with a design (`?d=`) or a variant (`?v=`) | Shows that design's photo first, its cell lightly outlined; nothing is picked (§9, `od-a-link`). |
| The cart, checkout, placed sheet | The line's photo is the picked design's (as built). |
| The seller's order | The design chip with its photo dot, as built. |
| "আরেকটা সাইজ বা ডিজাইন যোগ করুন" | The extra line keeps its own small design picker, as built; it opens empty, with the same errors (§9). |
| Landing page `/l/` | The same component, so the same row and errors. |
| A product with designs but no names | The row has no names under the cells; the label reads "ডিজাইন" alone. |
| Combo products | Their parts are picked as built, but open empty, each piece with its own error (§9). |

## 7. Screens

| Id | What |
|---|---|
| `od-before` | Today: the strip and the design cards, two rows |
| `od-a` | A as the page opens: no design, no size, the summary with the price alone |
| `od-a-link` | A opened by Blue's link: its photo first, a light outline, nothing ticked |
| `od-a-picked` | A, Blue picked, its photo 2 of 3, the size still to pick |
| `od-a-browse` | A, Blue and size M picked, browsing on Purple's photo |
| `od-a-error` | A, size M picked, Order with no design: red ring + "একটি ডিজাইন সিলেক্ট করুন" |
| `od-a-error-all` | A, Order with nothing picked: the design, the must-pick add-on and the size all red |
| `od-a-plain` | A, a product without designs (unchanged) |
| `od-a-desk-open` | A on a computer as the page opens, nothing picked |
| `od-a-desk` | A on a computer, Blue and size M picked |
| `od-a-desk-error` | A on a computer, Order with nothing picked |
| `od-b` | B, Green picked |
| `od-b-error` | B, design missing |
| `od-b-desk-error` | B on a computer, design missing |

## 8. Questions for the owner

1. A (one strip that picks the design) or B (bigger cards under the photo, no strip)? I recommend A.
2. The error words: "একটি ডিজাইন সিলেক্ট করুন", "সাইজ সিলেক্ট করুন", "রং সিলেক্ট করুন". OK?

## 9. Nothing is picked when the page opens (2026-12-21)

> "here initially all variants and design and add on is unselected, customer needs to choose each one explicitly so that
> he knows what he orders" (the owner)

Built in fix/nothing-preselected; the same look, so no approval round. Until then only the design waited for a tap: a
size and a colour opened on the first that could be bought, and an add-on the seller marked as a default opened ticked.

1. **Nothing is chosen on opening**: no design, size, colour or other option, on `/p/` and `/l/` alike.
2. **A link naming a design or a variant** (`?d=`, `?v=`) shows that design's photo first, with the light outline of the
   photo on show, and ticks nothing.
3. **A single value counts as chosen** and shows so: one size, or one design left on sale. A product with one design keeps
   its plain photo thumbnails, with no design to pick and no word about one.
4. **Every add-on starts unticked**, the seller's defaults included, and a must-pick group waits for the shopper. The
   page names every group, so its order and its estimate leave an unticked one empty. A group the page never showed (one
   the seller added after the page opened or the cart was filled) is left empty by the server too, for an order from the
   storefront. The seller's own New order screens and a shop's own API key still take the defaults.
5. **Every choice left out says so at once** (§5), from the sticky bar, the form's button and Add to cart alike.
6. **A further size or design and a combo's choices** open empty, with the same errors ("একটি সিলেক্ট করুন" for each
   piece of a combo). A line added after a try starts with nothing red.
7. **Before everything is chosen**: the one price, or the lowest with "থেকে", × the quantity and with the ticked add-ons;
   the delivery and the total follow inside and outside at once; the summary names nothing the shopper didn't choose. The
   quantity (1) and the delivery zone stay as they were.
8. **A value that can't be had with the one just tapped** (a design with no XXL) is left to pick again. It used to move to
   another value by itself, which named a size nobody chose.

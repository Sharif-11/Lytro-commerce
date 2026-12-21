# Shopper storefront: design

Status: v1.9, 2026-11-06 (Phase 6 Slice 6.7's sketch, §7e: tracking shows the courier's own latest words; checkout asks no courier area). v1.8 of 2026-11-05 (built, §8a). v1.7 of 2026-11-04 (Slice 5.8's part 2 sketch, §8a: the wallets at checkout, straight to the payment page, and the return). v1.6 of 2026-11-04 (the Phase 4 close-out, §7d: a measured product takes a part of its unit; the landing page says
where a limited product goes, and a refusal names it). v1.5 of 2026-11-03 (Slice 4.8e's build, part 2, §7c: the account pages' refusals and empty states, an address
edited or deleted, ten saved, the profile saved, a shopper's sign-in kept out of a browser's scripts). v1.4 of 2026-11-03
(Slice 4.8e's build, part 1, §7b: what a product asks when ordering, on the product page and
kept on the line and the order; a required add-on left empty; a cart line whose add-ons no longer fit; nothing to check
out, an item sold out when the page checks, an order that did not go through; tracking with no ID, one not found,
delivered and returned; the landing page's add-ons, questions and refusals). v1.3 of 2026-10-31 (ordering as Phase 4
built it, Slice 4.8e, the prototype's group "Phase 4 · ordering":
an account icon in the header, sign-in with phone and password and a code once at sign-up, my orders by phone, saved
addresses, a one-page guest checkout with cash on delivery and the tax inside the total, the confirmation with no SMS
promised, tracking with Confirmed and the courier line, a size for each unit of a combo, add-ons, the landing page's
form taking the order; v1.2 of 2026-10-30: Slice 12c's read: the storefront installs as the shop's own app under its plain name and
icon, the dashboard's app marked "Admin" instead; the install card waits for a first order (Phase 4); network first,
with the app and the last pages viewed kept for when the phone is offline, and "You're offline" for a page it never
saved; a shop's identity drawn from its tokens by the dashboard's rules, with the dashboard's two example shops; the
app's icons and the tab's icon from the brand's square icon). v1.1 of 2026-10-29 (Slice 12b's read: the home hero and trust strip from the shop's own data, Bestsellers and
the wallet marks drawn for later phases; product counts, "In stock only" and the Featured order on a category; the New
arrivals page; search on submit; swatches and a [14]-day "New" tag on cards; "You may also like" from the same
category; the cart re-checked against the shop each time it opens, and Checkout off until Phase 4). v1 of 2026-10-21:
the shared storefront every shop gets at its subdomain or custom domain
(`apps/storefront`, SFT-01, TEN-08), and the product landing pages at `/l/<slug>` (LND-01). Designed from
`SRS-detailed.md` §4 (TEN, BRN), §14.2 (SFT), §14.3 (CCH), §14.12 (LND), §14.13 (DLV), §14.15 (CMB), §15
(ORD), §16 (CUS), §19.2 (PAY), §22 (CHT) and the Phase 3 plan's Slice 12, against the public catalogue the
API serves today (Slice 9: shop, categories, product lists, product detail, catalogue version). The
interactive sketch is `docs/brand/lytro-storefront.html`: every screen on phone, tablet and desktop, Bangla
with the English toggle, on Lytro's default identity and on a shop's own brand identity, with the flows of
later phases (checkout, the payment hand-over to the hosted page or the wallet's checkout and its return,
tracking, account, combos, chat) drawn in full under their own groups so the whole journey can be walked today.

**Who and where.** A shopper on a phone, arriving from a Facebook post, a Messenger reply or a shared
WhatsApp link, usually to one product, often for the first time, paying cash on delivery. They decide in a
minute: is this the thing, what does it cost delivered, can I trust the shop. The desktop view exists for
the seller checking their own shop and for the minority of shoppers on a laptop.

**Thesis: one product, one price, one tap.** Every page answers the three questions in the first screen:
what it is (the photo and the name), what it costs delivered (the price with the delivery line under it)
and how to pay (cash on delivery, or the advance the product needs). Everything else is one tap down.

**Rules**

1. **Phone first, thumb first.** The buy bar stays at the bottom of the product page; sheets rise from the
   bottom; the cart is a drawer. Nothing a shopper needs sits above the fold out of reach.
2. **The delivery charge is never a surprise.** The product page shows the range before an area is known
   and the exact charge once it is, computed by the same function order creation uses (SFT-20, ORD-06a).
   The cart repeats it; the checkout only confirms it.
3. **Stock is honest and coarse.** In stock, few left, sold out (CCH-08). A sold-out combination stays
   visible in the picker, struck through, and cannot be added (ATR-07).
4. **One layout, the shop's identity.** Every shop shares this layout (SFT-01). On Lytro's defaults the shop
   brings its name and logo or monogram (TEN-16); with the brand identity add-on it brings its colours,
   fonts, corner shape and spacing as tokens only (BRN-02, BRN-07). "Powered by Lytro" stays in the footer
   (TEN-18).
5. **No checkout UI that is not the real one.** Orders go through the public order-creation endpoint with
   an idempotency key (SFT-06); payments go to the hosted page or the wallet's checkout (SFT-07). The
   storefront never collects a payment itself.
6. **Bangla by default, English one tap away** (I18N-01), in the commerce vernacular shoppers already use:
   কার্ট, ডেলিভারি চার্জ, ক্যাশ অন ডেলিভারি, স্টকে আছে.
7. **Offline is a page, not an error.** A lapsed or suspended shop shows "Back soon" with its own name
   (SFT-12); a switched-off storefront is not-found (SFT-16); a gone product is a branded 404 (LND-03).
8. **Installable, and worth installing.** The storefront is a PWA under the shop's plain name and icon (its
   dashboard's app is the one marked "Admin", TEN-17), offered on its home after a first order rather than on arrival,
   once, whatever the shopper answers (SFT-14, CCH-10); before then only the browser's own Install or Add to Home Screen
   offers it.

**Look.** Lytro's default identity: white, ink text, teal-700 for the one accent, Inter and Noto Sans
Bengali for text, Plus Jakarta Sans for prices and headings, 8 and 12 px corners. A shop's own identity changes
only what the dashboard's does (Slice 11.12b): the page takes its background; its main colour gives the accent, the
accent's hover (a fifth darker), its soft tint (6% of it on white) and its words (the nearest shade of it that reads
at 4.5:1 on the page, the tint and white); headings take its heading pair and everything else its body pair; corners
are Square 2/4/8, Soft 8/12/18 (Lytro's) or Round 12/18/24 (controls, cards, sheet tops; Square's pills 6), a round
identity's logo a circle; Compact and Airy put a quarter less or more space between sections and between cards. Cards,
sheets and fields stay white, and the neutrals stay Lytro's. Its second colour is not drawn on the storefront. The
sketch's toolbar shows the dashboard prototype's two example shops: maroon on cream with serif headings, round and
airy; indigo with coral, square and compact. Status colours never change (BRN-04). Product photos are the design:
cards at 4:5, the product page gallery edge to edge on phones, no decoration that competes with them.

---

## 1. Shell

**Phone.** A 60 px header: the shop's logo or monogram and name, the search icon, the cart with its count.
Inner pages replace the left side with a back arrow and the page title. Category chips scroll under the
title where they apply. The buy bar is pinned to the bottom of the product page; the cart opens as a full
height drawer; sheets rise from the bottom. There is no bottom tab bar: a storefront has three places,
home, product and cart, and the header reaches all of them.

**Desktop (1024 px and up).** The same header grows: the shop at the left, the first six categories as
text links, the search box in the middle, the cart at the right. Content is at most 1200 px wide. The
product page splits into a sticky gallery with thumbnails and a buy column; the cart is a right-hand
drawer; checkout, the landing page and tracking split into form and summary.

**Landing pages** use a minimal header, the logo and name centred with the language pill, and no
navigation at all (LND-01).

**Footer** (SFT-21): the shop's name and logo, whichever of its contact phone, email and address are set
(TEN-30), links to categories, tracking, the account and the language, and "Powered by Lytro". Since UI/UX batch 2
the contact block also lists whichever of the shop's WhatsApp ("01711 223 344"), Messenger ("m.me/<username>")
and Facebook page ("facebook.com/<page>") are set, each with its icon, opening in a new tab.

## 2. Home (`/`)

A greeting band in the accent colour built from the shop's data only: "Welcome", the shop's name as the heading, a
line naming its first three categories ("Panjabi, Sarees, Three-piece and more"; just the names when it has three or
fewer, no line when it has none) and the "New arrivals" button. A seasonal line the shop writes in settings replaces
the categories line later. The trust strip says only what is true now: cash on delivery, and the delivery charges as a
range across the zones that deliver ("Delivery ৳70–৳130", one figure when they agree). "Shop by category" shows every
top-level category as a tile with its image or its initial; "New arrivals" is a grid of four with "See all" to the New
arrivals page. The install prompt (`home-pwa`) is a card at the bottom with the shop's icon and name. Bestsellers and
the bKash, Nagad and courier marks join when their phases make them true (`home-later`).

## 3. Category and search

**Category** (`/c/<slug>`): the name and its number of products (its subcategories' included, as its list
includes them), the chips (its subcategories with "All" first, or, when it has none, its sibling categories with
itself on), a sort chip opening a sheet (Featured, the shop's own order, then newest, price low to high, high to
low) and "In stock only" (`category-instock`), the grid, and "Show more" on the keyset cursor (CCH-11), without a
count of what is left. **New arrivals** (`/new`, `new-arrivals`): every product, newest first, with "In stock only".
**Search** opens as an overlay: recent searches, kept on the device, then the categories with their counts as a way
in. It searches when the shopper submits, never while they type, since each search is counted against the shop's
requests; results are the same grid under "Results for" at `/search?q=`, so Back and a shared link work; the empty
state offers categories (CCH-12).

**Cards** show the first photo at 4:5, the name, the price or "from" the lowest, the colour swatches of the variants
on sale, and one tag: sold out, few left, or "New" for a product added in the last [14] days.

## 4. Product (`/p/<slug>`)

The gallery with dots, a video chip when the product has one (STO-09), the heart. Then the category eyebrow,
the name, the price or the range, the stock chip, and a condition chip for used or refurbished goods
(FED-02). Options as rows: sizes as buttons with the size-chart link beside the label (PRD-17, the sheet
shows the table), colours as swatches (ATR-18); a sold-out combination shows struck and a sentence explains
it (`product-unavailable`). Quantity. Three lines with icons: delivery (the range, or the exact charge
after "Set your area", a sheet with district and thana from the canonical list, CUS-08, SFT-20), payment
("Cash on delivery · Pay when it arrives", or "৳200 advance, the rest on delivery" when the product's policy
needs one, PRD-08), and "Delivers to Dhaka city only" when a product is limited (DLV-07). Add to cart and
Buy now. Under them (UI/UX batch 2, SFT-21) the ask row: "প্রশ্ন আছে? শপকে সরাসরি মেসেজ দিন" with a WhatsApp and a
Messenger button, whichever the shop set, each opening that app's chat with the shop in a new tab; neither set, no
row. Description exactly as typed, details from the informational attributes (ATR-09), care and
returns from the shop's text. Share: copy, WhatsApp, Facebook. "You may also like": up to eight products from the
same main category, in the shop's order, the product itself left out; none for a product with no category, and
never on a landing page (LND-01).

Variants drawn: a product with one variant and a video (`product-saree`), one with an advance
(`product-advance`), one sold out (`product-out`), one limited to a zone (`product-limited`).

## 5. Cart

A drawer: each line with its thumbnail, name, variant, the advance note when its product needs one, a
quantity stepper, the line total and Remove. Each time the cart opens, its lines are checked against the shop in
the one delivery estimate it asks anyway: a price that changed since the line was added shows the new total with
"Price changed, was ৳1,150"; a line sold out, or no longer sold, stays visible, greyed, saying it is not in the
total, with Remove (`cart-changed`). The summary shows items, delivery as "Set your area" with the
range beneath until an area is set and the exact charge after, and the total as a range or a figure. The
sentence under it says the charge is the one the order will carry (SFT-20). Nothing is reserved until
checkout (SFT-05). "No delivery to Bandarban" blocks checkout with the shop's phone number (DLV-06). Empty
state with "Keep shopping". `cart-soon` drew Checkout switched off until Phase 4; since Slice 4.8e it leads to the
checkout (§7a, §7b).

## 6. Landing page (`/l/<slug>`)

The product, exactly as on the product page, then the order form in the same scroll: name, phone,
district, thana, the courier's area when the shop's default courier books by areas (CUS-13), address,
comments (LND-07), and the summary with item total, delivery as a range until the thana is chosen, the
grand total and the payment line, then "Confirm order" with "Tapping twice never creates two orders"
(LND-09). Since Slice 4.8e the form takes the order (§7a, §7b). A `?v=` link opens on that variant's design's photo, choosing nothing (LND-06, amended 2026-12-21). A gone product is a branded 404 (LND-03). On
phones a pinned bar carries the product's price and "Order now", which scrolls to the form, so a shopper
arriving from an ad never has to hunt for it; on desktop the form sits beside the product and the bar is
not shown. The landing footer keeps the shop's contact, one small "Browse the whole shop" link to the
storefront's home, the tracking link, the language and "Powered by Lytro"; there is no category
navigation on the page itself (LND-01), only that one way out at the bottom.

## 7. Offline, switched off, not found

"Back soon" with the shop's monogram and name (SFT-12, LIF-07); "Nothing here" when the storefront is off
or the host is unknown (SFT-16); the landing 404 above. All three carry "Powered by Lytro" only.

**The phone offline** (CCH-10, Slice 12c): every page asks the network first, so it is counted and current; when the
network is down, a page this phone has viewed opens as it was last seen, and one it never saved shows "You're
offline" in the shop's colours with "Try again" (`offline-unsaved`). The app itself is kept by version, with the last
twenty or so pages and their photos; the cart lives on the phone, and its check, the delivery estimate and search
need the network.

## 7a. Ordering, as Phase 4 built it (Slice 4.8e)

From 4.8e's read (2026-10-31), drawn in the prototype's group **Phase 4 · ordering (Slice 4.8e)**. The Phase 4 parts
of §8's drawings are changed here to what Slices 4.1 to 4.7 built; the payment path (§8a) stays Phase 5's.

- **The header** (agreed): a person icon beside the cart. Signed out it opens **Sign in**; signed in, **My account**
  (`e48-header`).
- **Sign in** (`account-signin`, CUS-03): phone and password -- "Sign in with your phone number and password" -- with
  **Forgot your password?** and **No account? Sign up**. A wrong password says the two don't match without saying
  which (`e48-signin-wrong`); five wrong tries lock it for 15 minutes (`e48-signin-locked`, AUTH-14). Forgetting it
  asks the shop, who sets a new one (`e48-forgot`, CUS-14): **Call the shop** or WhatsApp.
- **Sign up** (`e48-signup`): the phone and **Send the code** -- "We send a code once, to check this phone is yours.
  After that you sign in with phone and password." -- then the code (`account-otp`), then the name and a password, 8
  to 20 characters (`e48-signup-details`). An account is made here only, never at checkout (CUS-07).
- **My account** (`account-orders`): hello and the phone, with Sign out; tabs My orders · Saved addresses · Profile.
  My orders is every order with this phone, wherever it was placed, each its number, date, status and total, opening
  its tracking (ORD-18). **Saved addresses** (`account-addresses`): each its label, thana and address, the default
  marked, Edit, and **Add an address** up to 10 (`e48-address-new`: label, district, thana, address, make it the
  default; CUS-06). **Profile** (`e48-profile`): the name, the phone which can't change (it is the account), and
  Change password.
- **Checkout** (`checkout`, agreed: one page, guest): **Contact** -- name and phone, "The shop calls this number to
  confirm", and **Sign in to fill this in**; **Delivery address** -- district and thana with the zone and its charge
  under it, the address, and a note for the shop (up to 500 characters); **Payment** -- cash on delivery, with paying
  first by bKash or Nagad greyed as Phase 5. The summary lists each item with its options, a combo's choices and its
  add-ons; then the items, the delivery charge, the grand total and **Includes VAT 5%** (TAX-03); **Place order ·
  cash on delivery**. Signed in, the saved addresses sit above the fields as chips (`e48-checkout-signedin`). Refused:
  field errors (`checkout-errors`); no delivery to the thana (`checkout-nodelivery`, DLV-06); a product that needs an
  advance waits for online payment, with Remove it or Call the shop (`e48-checkout-advance`, D4-2); an item sold out
  as the order was placed, nothing placed (`e48-checkout-short`).
- **Order placed** (`confirm-cod`): the order number and "The shop will call 01711 223344 to confirm it" -- no SMS is
  promised (SMS comes in Phase 7); the tracking ID with Copy and **Track the order**; what happens next -- placed, the
  shop calls to confirm, once it ships the courier and tracking code show on the tracking page, pay the total on
  delivery; and **Make an account to see all your orders in one place**.
- **Tracking** (`tracking`, ORD-17): the ID search; the order with its status, the steps Placed, Confirmed, Shipped,
  Delivered with their times, "Waiting for the shop to call" while new (`e48-tracking-new`), and once shipped the
  courier line with the tracking code and **Courier's page**; cancelled by the shop, "Call the shop to ask why"
  (`e48-tracking-cancelled`); the items and totals beside.
- **A combo** (`combo`, CMB-09): the price with what it saves, **What's inside** -- for a choice part a size for each
  unit, a sold-out size struck through; a fixed part "Comes with" -- then the quantity and Add to cart. A combo takes
  no add-ons.
- **Add-ons** (`e48-addons`, MNU-01): on a product, each group with its rule ("Optional · at most 1") and its options
  with their price; the total in the bar follows.
- **The cart** (`e48-cart`): a combo's choices and an item's add-ons on its line, and Includes VAT under the total.
- **The landing page** (`landing`, LND-07 to LND-12): the form takes the order now, cash on delivery, and the thank-you
  is the same confirmation (`e48-landing-placed`). The Meta Pixel fires ViewContent when it opens, InitiateCheckout at
  the first field and Purchase once placed, with the event id the server's Conversions API sends too (LND-15, LND-16).
  Only the landing page loads the Pixel, not the storefront's other pages.

## 7b. What building ordering needed (Slice 4.8e, part 1)

Drawn in the same group, on 2026-11-03, before the build:

- **What a product asks when ordering** (`e48-asked`, ATR-08, agreed 2026-11-03): each thing the seller marked asked when
  ordering, above Add to cart, "(optional)" in its label. A number asked must be a number once anything is typed. The
  answer stays on the cart line, the checkout's summary, the order and its tracking page.
- **A required add-on left empty** (`e48-addons-required`): Add to cart says "Pick one" under the group.
- **The cart** (`e48-cart`, replacing the first drawing, which reused the summary's lines): each line keeps its stepper and
  Remove, with the choices, add-ons and answers on it, the total and Includes VAT under them. Two lines of one variant with
  different choices stay two lines. A line whose add-ons no longer fit (an option since removed, a required group now
  empty) stays visible, out of the total, saying so, with Remove (`e48-cart-refit`).
- **Checkout**: nothing to check out shows the empty cart's words (`e48-checkout-empty`). A line already sold out or no
  longer sold when the page checks is named in a banner and left out of the total, and Place order waits for its Remove
  (`e48-checkout-out`). An order that did not go through keeps everything typed and says to tap again, the same key making
  one order however many tries (`e48-checkout-failed`); too many tries says to wait a minute (`e48-checkout-busy`, RTE-06).
- **Order placed, opened later**: the shopper's number comes from the phone that placed it and is never read from the
  server (ORD-17), so opened elsewhere it says "The shop will call you" (`e48-placed-later`).
- **Tracking**: `/track` with no ID asks for one (`e48-tracking-start`); an ID that finds nothing says so
  (`e48-tracking-none`); delivered (`e48-tracking-delivered`) and returned (`e48-tracking-returned`) read as drawn. It works
  while the storefront is switched off, with the landing page's frame, because the landing page's confirmation leads there
  (LND-02, LND-11).
- **The landing page**: the product's add-ons and questions sit above its description (`e48-landing-picks`); the form's
  refusals are its field errors (`e48-landing-errors`), no delivery to the thana (`e48-landing-nodelivery`), a product that
  needs an advance waiting for online payment (`e48-landing-advance`) and sold out (`e48-landing-out`).

Built screens leave out what is drawn as Later: paying first with bKash or Nagad shows in the sketch only, until Phase 5,
as on the dashboard.

## 7c. What building the account needed (Slice 4.8e, part 2)

Drawn in the same group, on 2026-11-03, before the build:

- **Sign in**: a phone that isn't one is the field's own error (`e48-signin-badphone`). Opened from Sign in to fill this in,
  it leads back to the checkout, the cart unchanged.
- **Sign up**: a phone with an account already leads to Sign in (`e48-signup-taken`); a shop whose balance can't pay for the
  code says so with Call the shop (`e48-signup-nosend`, SMS-11, CUS-04); a text that failed says to try in a minute
  (`e48-signup-failed`). The code step counts down to Resend (`account-otp`). The server checks the code only when the
  account is made, so a wrong code is found on the last step, which leads back here with what was typed kept
  (`e48-otp-wrong`); one run out, or too many wrong tries, asks for a new one (`e48-otp-old`). No name, or a password
  outside 8 to 20, are the fields' own errors (`e48-signup-details-errors`).
- **My orders**: none yet (`e48-orders-empty`), and Show more past a page of 20 (`e48-orders-more`).
- **Saved addresses**: none yet (`e48-addresses-empty`); Edit opens the same sheet with Delete beside Save (`e48-address-edit`);
  its fields' errors (`e48-address-errors`); ten saved holds Add an address (`e48-address-full`, CUS-06).
- **Profile**: a toast on saving (`e48-profile-saved`) and on a new password, saying the shopper's other sign-ins ended
  (`e48-password-done`); a wrong current password on its field (`e48-password-wrong`).
- **The confirmation's Make an account** wraps on a phone, and is left out for someone already signed in, as Sign in to fill
  this in and All your orders by phone follow who is signed in.

**The sign-in itself** (not drawn): the server's token is kept in an http-only cookie on the shop's own host, set and cleared
by the storefront's server, so no script in a browser can read it and every call carries it from there (as the shop's key,
SFT-11). It lasts the token's 30 days. A token the server no longer takes leads to Sign in. A switched off storefront has no
account pages (SFT-16).

## 7d. What the Phase 4 close-out added

**A part of a unit (LND-07, UOM-04).** A product measured in kg, g, litres or ml takes a part of its unit, on its page, on its
landing page and in the cart. Its stepper shows the unit, and its number can be typed (`e48-product-kg`, `e48-landing-kg`): + and −
move a kg or a litre by half and g or ml by the hundred, opening at 1 and 100. Anything that isn't a quantity is ignored, and leaving
the box shows what still stands. A shared stock's variants sell whole packs (INV-24), so they keep the plain stepper, and the public
read says which with `sharedStock`. In the bag, 1.5 kg of rice counts as one thing.

**Where a limited product goes (DLV-07).** The landing page shows "Delivers to … only" as the product page does (`e48-landing-limited`).
Where a product can't go to the chosen thana, the banner names it, on the product page, the landing page, the cart and the checkout:
"Frozen fish can't be delivered to this address." It doesn't list the zones it does go to, since a cart may hold several products.

## 7e. The courier, on the shopper's side (Phase 6 Slice 6.7)

Read agreed 2026-11-06; drawn under "Couriers · Phase 6 Slice 6.7".

- **Tracking** (`t67-tracking`): once shipped, the courier line becomes the courier's own latest words about the journey,
  with when it said them, then Track on the courier and the tracking code. Only words a courier sends about the parcel's
  journey show, never a refusal or a change made in its panel (Slice 6.2's read); where the courier sends both
  languages, the shopper's shows (CRR-12, `t67-tracking-redx`). A part delivery and a parcel going back to the shop say
  so plainly above the order (`t67-tracking-partly`, `t67-tracking-back`).
- **Checkout asks no courier area.** Staff choose one at booking, and only for a courier that needs it (D6-5, CUS-12).
  The checkout built in Slice 4.8e already has none; the field comes out of the early Later-phases drawing too.
- **The link to check:** Steadfast's real tracking pages are `steadfast.com.bd/tl/` with a token of its own, not `/t/`
  with the tracking code as Lytro builds them (`KNOWN-GAPS` §112). The first real parcel confirms which works.

## 7f. Photo designs (2026-11-12)

From `PHOTO-DESIGNS-PLAN.md`, whose decisions (PD-1 to PD-27) are the reference. The product page, the landing page and
the cart keep their built design; only these changes are made (PD-27), drawn in the prototype's screens
`product-photos`, `product-photos-chosen`, `product-photos-nudge`, `landing-photos` and `cart`.

- **Photo cards** (`product-photos`, ATR-19, ATR-20, PD-4): a product with more than one design shows its design photos
  as cards in the option row, above the size: every photo that is a design, in the gallery's order, at 4:5 cropped from
  the top so faces stay in view, five filling the row and more scrolling sideways. No label, number or name. A product with one design
  shows none (PD-12); plain photos are in the gallery only.
- **Choosing** (`product-photos-chosen`): nothing is chosen when the page opens. A tap on a card rings and ticks it,
  lightly rings the same design's other photos, and moves the gallery to the tapped photo. A sold-out design is greyed
  with "শেষ" (PD-17). Swiping the gallery never chooses, and the gallery stays circular, as built (PD-5).
- **Buying before choosing** (`product-photos-nudge`): Add to cart, Buy now or Order scrolls to the cards, which shake
  once; the buttons keep their words.
- **The quantity's unit** (UOM-05, PD-19): "1 পিস", "2 ডজন", on the product page, the landing page and its summary, the
  cart, checkout, the confirmation and tracking.
- **The gallery's shape** (PD-28): the gallery takes the shape of the product's first photo, held between 9:16 and
  1:1, so a tall photo shows whole, head to hem; the product's other photos fill the same box.
- **Desktop** (PD-18): the product photo is sized to the window's height, at most 800 px tall, in that shape, so the
  whole photo is seen beside the name, the price and the choices. Phones and tablets keep the full-width photo.
- **The landing page** (`landing-photos`): the same cards and photo; its summary shows the chosen design's cover, the
  size and the quantity with its unit.
- **The cart** (`cart`, PD-21): as built, with the chosen design's cover on the line, the unit on the quantity, and a
  trash button beside the quantity in place of the "সরান" text. Removing a line shows "কার্ট থেকে সরানো হলো" with
  "ফিরিয়ে আনুন" for 5 seconds.
- **The delivery charge before the address is known** (PD-25, PD-26; this replaces the range in §5 and §6): the cart
  and the landing page's summary show the shop's highest charge and one total, with "সঠিক ডেলিভারি চার্জ জানতে আপনার
  অ্যাড্রেস দিন" in the cart and "সঠিক ডেলিভারি চার্জ জানতে থানা সিলেক্ট করুন" on the landing page; the exact charge once it is
  known. The prompts that ask for the address say "অ্যাড্রেস".
- **After ordering** (PD-6): the confirmation and tracking list the items with the chosen design's cover, the size and
  the quantity. No shopper's screen names the design.

## 7g. Orders that can't be placed for a few minutes, and the Privacy link (Phase 9 Slice 9.9)

Prototype: the group "Phase 9 · Slice 9.9" in `docs/brand/lytro-storefront.html` (Part 99), approved by the owner on
2026-11-14. Lytro's limited mode (DAT-38) shows nothing here: orders and payments keep working in it (the owner,
2026-11-13, amending D9-25).

- **The banner** (D9-14; `p99-cant-order`): while the server says orders can't be saved for now (the storefront
  context's `savingPaused`, read with the shop, kept a few seconds), every storefront page shows a warning above its
  content in the owner's words from Slice 9.2's read: "একটা সমস্যার কারণে কয়েক মিনিট এই শপে অর্ডার দেওয়া যাচ্ছে না।
  একটু পরে আবার চেষ্টা করুন।"
- **At checkout** (`p99-cant-order-checkout`): the banner takes the banners' place, and Place order becomes a disabled
  **কিছুক্ষণ অর্ডার দেওয়া যাচ্ছে না** / **Orders paused for a few minutes**, with the clock. The same happens when an
  order is refused because orders can't be saved (503, `savingPaused`): nothing was placed, everything typed stays,
  and after the server's 30 seconds Place order comes back and sends the same key, so it makes one order whenever it
  goes through. Every other 503 stays "it may not have arrived, tap again". A landing page's form shows the same banner
  for that refusal.
- **The Privacy link** (`p99-footer`): **প্রাইভেসি** / **Privacy** under the Powered by Lytro mark in every footer, a
  new tab to `https://lytro.app/privacy`, the policy that also covers the shop's customers (Slice 9.8).

## 7h. A page the shop is too busy to give (Phase 9 Slice 9.10)

Prototype: the group "Phase 9 · Slice 9.10 (sketch)" in `docs/brand/lytro-storefront.html` (Part 910). Staging's load
test (2026-11-14) found a storefront page answering Next's error page whenever the server said "too many requests"
(429, RTE-06) or "busy" (503): 10,184 times in 15 minutes.

- **A whole page** (`p910-busy`): when the server is too busy to give what a page needs (its shop, products, product,
  cart, checkout, tracking or account), the page is drawn the way the offline page is:
  - the shop's mark;
  - **শপটি এই মুহূর্তে খুব ব্যস্ত** / **The shop is very busy right now**;
  - "এক মিনিট পরে আবার চেষ্টা করুন। আপনার কার্টে রাখা জিনিস ঠিক থাকবে।" / "Please try again in a minute. Anything
    in your cart stays there.";
  - **আবার চেষ্টা করুন** / **Try again**, which loads the same page;
  - under it, with a clock, "৩০ সেকেন্ড পরে পেজটি নিজেই আবার খুলবে" / "The page tries again by itself in 30 seconds",
    the wait the server named (Retry-After), 30 seconds when it names none;
  - Powered by Lytro.

  The page tells search engines not to keep it (`noindex`).
- **A figure the page asks for itself** (`p910-busy-delivery`): the delivery charge, refused as too busy, says
  **এখন দেখা যাচ্ছে না** / **can't be shown right now** with **আবার চাপুন** / **Try again** in its place. The rest of the page
  stays. "Load more" in a list does the same under the list. Checkout keeps its own words for a busy server
  (`e48-checkout-busy`), and an order refused because orders can't be saved keeps 7g's.
- **Only "too many" and "busy" are drawn this way.** Any other fault keeps the error page, so a real fault is never
  dressed up as a wait.

## 7i. Pages kept at Cloudflare's edge (Phase 9 Slice 9.10, D9-32)

Nothing new is drawn. A page every shopper sees alike -- the home, a category, a product, a landing page, new arrivals
and a search, for a shopper who isn't signed in and reads Bangla -- is the same page for all of them, so what was one
shopper's moves to after the first paint:

- **A `?v=` link** (LND-06, PD-24, amended 2026-12-21): the page opens on the first photo with nothing chosen, then the
  browser moves the gallery to the cover of the link's design, as on a page rendered for that shopper; it chooses nothing.
- **The remembered area** (SFT-20): the page opens on the shop's highest charge, as for a shopper with no area yet
  (PD-25), then shows the area's exact charge once it is asked.
- **The busy page** (7h) answers 503, so the edge never keeps it and keeps handing out the last good page instead.

A signed-in shopper's pages are still rendered for them, and open on the link and the area as before. Since D9-33 the
storefront keeps its own copy of every page the edge could keep, English pages and shops' own domains included, so an
English-reading shopper's pages open as above too: on the product's first choice and the highest charge, then the link
and the area in the browser.

## 8. Later phases, drawn in full

Phase 4, orders: drawn again in §7a as Phase 4 built it -- checkout, the confirmation, tracking, the account and the
combo. What stays here for later is the payment block's wallets and bank (Phase 5, §8a).

Phase 5, payments: the whole path from the method chooser to the return, in §8a.

Phase 7, chat: the bubble with an unread count and the widget on the product page (CHT-01).

### 8a. Paying: from the method chooser to the return

Redrawn 2026-11-04 (Slice 5.8's part 2 read), screens `pay58-*` and `pay-*`. The storefront never collects a payment (SFT-07). It chooses, hands over and receives the result.

**Choosing.** Only an order owing an advance has a choice (PRD-08). An order owing nothing stays cash on delivery as Phase 4 built it, without the note that paying online comes later
(`pay58-checkout-cod`). With an advance, cash on delivery is not offered. The payment block of the checkout (`pay58-checkout`), and of a landing page whose product needs one
(`pay58-landing`), lists what the shop offers (SFT-10, WAL-05, WAL-15): each wallet with its official mark from `docs/brand/third-party` in its own colours, never recoloured (bKash and
Nagad today; Rocket and Upay as text in their colours until their marks are fetched), then bank transfer. The sentence under each says how it pays, because the shop decides that per wallet
(WAL-10): "Pay on bKash's own page; it is done as soon as the money moves" for a wallet on automated, "Send the money and enter the TrxID; it is matched and confirmed" for the rest. The
summary splits "Advance now" from "Pay on delivery" and the button reads "Place order and pay ৳200" (PRD-08, ORD-16), with "You pay on the next page" under it.

**When it can't be paid.** A shop with no method on can't take the order: a banner says so, offering to remove the item or call the shop, and the button stays off (`pay58-checkout-none`). A new
shop past its day's cap (TVR-04) answers after the button: the order wasn't placed and no money moved (`pay58-checkout-cap`).

**Handing over.** No screen between: placing the order redirects straight to the payment page, opening on the chosen wallet (SFT-07, LND-10). A wallet on automated goes on from there to its own
checkout; the sketch never redraws the wallet's page (PAY-06). The sketch shows the page in a frame only so the hand-over can be walked (`pay-hosted`).

**Returning** (PAY-08, PAY-11, PAY-17). The return address is the order's own page, which reads the order's tracking and never trusts the redirect. Each has the tracking ID. Paid (`pay-paid`):
"Payment received", the advance paid, the rest on delivery, and that the shop will call to confirm, since a prepaid order still gets the usual call (ORD-51, D5-9). Being checked (`pay-checking`):
"Checking your payment", that the page can be closed, the tracking link, and a way to correct the ID. Not paid with time left (`pay-cancelled`): the minutes left, "Try the payment again", and
call or WhatsApp. There is no switch to cash on delivery, which PRD-08 refuses. Time ran out (`pay-expired`): the order was cancelled (ORD-08), what to do if money was sent, "Order again",
and call or WhatsApp.

**Coming back.** Tracking carries the open payment, so someone who closed the page finds it: "৳200 advance still to pay", the minutes left and "Pay now" (`pay58-tracking`), or that it is being
checked (`pay58-tracking-checking`).

**As built.** The storefront's own server adds the return address, `<the shop's address>/order/return`, on the address the storefront's key names (PAY-04); a shop on its own domain is led there from it (Slice 13). The order has no tracking ID yet when that address is given, so the payment page adds `tracking_id` as it returns, and that page goes on to `/order/<tracking ID>`. The order's page reads the order's tracking and never the redirect (PAY-11): only the wording of a rejected payment rests on what the redirect said. While a payment is being checked it looks again every 10 seconds. A product paid for first tells Meta nothing from the browser: the server sends `Purchase` once the payment is verified. The wording says what the payment page says of a rejected payment (`PAYMENT-PAGE-DESIGN.md` §2).

| Where the shopper is | Served |
| --- | --- |
| Method chooser | the shop's methods with each wallet's way (`GET /v1/payment-methods`); the order's advance by the order's own sum, null until known (`POST /v1/delivery-estimate`) |
| Placing, the return, tracking | order creation with a payment session and its address, tracking with the open payment |

---

## 9. What the sketch reads against what the backend serves

| Screen | Served today | Still needed |
| --- | --- | --- |
| Shell, home, category, search, product | `GET /v1/shop` (name, slug, pixel, logo, contact, delivery zones, brand identity), `/v1/catalogue/categories` (with each category's product count, Slice 12b), `/v1/catalogue/products` (category, search, sort, in stock only, cursor; each row's swatches and when it was added, Slice 12b), `/v1/catalogue/products/:slug` (images, video, options, attributes, variants with stock state, size chart, payment policy, advance, delivery zones); the storefront on/off flag (SFT-16); the delivery estimate and the canonical district and thana list (SFT-20, CUS-08; Slice 12a) | |
| Cart | client-side (SFT-05); the delivery estimate, which also answers each line's current price, stock and whether it is still sold (Slice 12b) | |
| Landing page | the product detail; OG tags from it (LND-05); order creation (Slice 4.2) | |
| Offline and not found | the tenant state from the host (TEN-08, LIF-07) | |
| Checkout, confirmation, tracking, combos, add-ons | order creation, tracking (Slice 4.2), combos (Slice 4.5), add-ons (Slice 4.6b); the delivery estimate with add-ons priced and the tax it includes; what a product asks; tracking with a combo's parts and the shopper's answers (Slice 4.8e) | Phase 5's sessions, for a product needing an advance |
| Account | sign-up, sign-in, addresses, my orders (Slice 4.4b) | |
| Chat | nothing | Phase 7 |
| PWA | the storefront's own manifest, its icons drawn by the server from the brand's icon, the logo or the monogram (Slice 12c) | |

## 10. Mapping onto `apps/storefront`

Next.js standalone, one deployment resolving the shop from the host (TEN-07a). Routes: `/` home, `/c/[slug]`
category, `/new` new arrivals, `/search`, `/p/[slug]` product, `/cart` (the drawer, also a page), `/l/[slug]` landing, `/track/[id]`,
`/track`, `/sign-in`, `/account`, `/checkout`, `/order/[id]`. Server components for everything cacheable (home,
category, product, landing, with the catalogue version in the request address, CCH-04), client components
for the cart, the area sheet, the pickers and the forms (CCH-07). Slice 12c adds `/manifest.webmanifest`,
`/icons/<file>`, `/sw.js` (versioned by the build) and `/offline`. Shared pieces: `product-card`, `gallery`,
`variant-picker`, `delivery-line`, `area-sheet`, `cart-drawer`, `sheet`, `shop-header`, `shop-footer`, the
`brand-tokens` style that maps the shop's identity to the CSS variables in §Look. The service worker caches
the shell and recently viewed catalogue responses (CCH-10). Copy lives in one dictionary with Bangla first.

## 11. The prototype

`docs/brand/lytro-storefront.html` is self-contained. Its toolbar picks the screen (Browse, Product, Cart,
Landing page, Later phases), the device (phone 390, tablet 820, desktop 1280), the language and the brand
(Lytro default, or one of two example shops' identities, drawn from their tokens as the app does). Every button that leads somewhere in the design leads there in
the sketch. It renders every screen with no missing strings in either language and no horizontal overflow.

## 12. Onboarding ease: the order form, the sample preview, the search box (sketch 2026-11-30)

The whole change and every case: ONBOARDING-FLOW-DESIGN.md §7. On the shop:
- **The order form** (the product page as built, which `/p/` and `/l/` both open, and checkout):
  জেলা and থানা go; **ডেলিভারি কোথায়** offers the shop's inside and outside zones only (owner, 2026-11-30), by name and
  charge, outside chosen by default, and the delivery line, the total and the button's amount follow; **ডেলিভারি
  ঠিকানা** is one required box (`lytro-storefront-builder.html` #oe-pp, #oe-pp-in, #oe-pp-l; `lytro-storefront.html`
  oe-checkout).
- **The sample preview** (`lytro-storefront-builder.html` #oe-clothing, #oe-cosmetics): a new shop, seen only by its
  owner, in its type's starting theme, filled with that type's sample products; the shop's own name, no logo yet, no
  reviews, no bestseller claims. No tag or banner. New shops only.
- **Ordering a sample in the preview** (owner, 2026-11-30): it goes through like a real order and ends on the normal
  order-placed screen (`oe-placed`), saying nothing about samples; **nothing is saved** (no order row, no SMS, no fraud
  check, no Pixel or CAPI event, no stock change, nothing in the dashboard). A cart mixing samples and real products: the
  real lines become a real order as today, the sample lines are dropped silently.
  Shoppers, search engines and the page cache never see samples.
- **The search box** says "প্রোডাক্ট খুঁজুন", in the header and the search panel (#oe-pp, `oe-search`).

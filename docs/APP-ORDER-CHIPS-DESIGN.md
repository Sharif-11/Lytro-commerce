# Order items as chips, the courier line, and the shopper's add-ons

Sketch, 2026-12-15, for the owner's approval. It goes into the 1.0.3 app release (the fix branch `fix/app-1-0-3`) after
approval. Sketches: `docs/brand/lytro-seller-app-v2.html` (OC-01 to OC-08), `docs/brand/lytro-dashboard.html`
(`cc-no-courier`, `cc-no-courier-staff`), `docs/brand/lytro-storefront-builder.html` (`ao-pp`, `ao-pp-two`,
`ao-pp-nodesign`, `ao-pp-required-nudge`). Shots: `Desktop/Lytro screenshots/order-chips/{app,web,storefront}/`.

## 1. The owner's words (2026-12-15)

1. "YOU NEED TO USE CHIP FOR EACH VARIANT SELECTED BY CUSTOMER IN SELLER APP SO THAT SELLER CAN EASILY SEE WHICH VARIANT TO
   BE DELIVERED AND ADD ON SEPERATELY AND IN DETAIL"
2. The courier line, approved ("YES PLEASE") after the owner asked where automatic courier booking is in the app: with no
   courier connected, the order page offers only "শিপড মার্ক করুন" and nothing says booking exists.
3. "HERE THE ADD ON IN CUSTOMER STOREFRONT MUST BE UNDER THE DESIGN IMAGE WITH NO TITLE OVER THE VARIANT SO CUSTOMER EASILY
   SEE THIS"

## 2. Part 1: the app's order items as chips

Today the app writes an item as one grey line (`lineDetail` in `apps/seller-app/src/hub/rules.ts`: "সাইজ M · ডিজাইন সাদা ·
<add-on> · × 1"). It leaves out the SKU, what the customer typed, a combo's insides and every add-on's price. The web
already shows chips (the owner's 2026-11-19 decision, `oi-items`, built in `apps/dashboard/src/views/orders/item-chips.tsx`).
The app follows the web's order and words, in the app's look.

**Each item (OC-01):**
- Its photo (56dp; tap: large, C-67), the name beside it (two lines at most) and the line's total on the right.
- Under them, one row of chips that wraps, in the web's order:
  1. the design, its photo as a dot: "ডিজাইন **সাদা**" (only the value when it already starts with "ডিজাইন": "**ডিজাইন 2**");
  2. the SKU: "SKU **CK-WH-M**" (monospace);
  3. the quantity in its unit, teal: "**1 পিস** × ৳1,250";
  4. each option by its name: "সাইজ: **M**", "রং: **লাল**";
  5. what the customer typed: "বুকে নাম: **“রাহিম”**".
- **The add-ons, apart (OC-02):** their own amber box under the chips. Its head says "অ্যাড-অন" and, on the right, what
  they add to one piece ("+৳130"); each add-on is its own chip with its name and price ("**গিফট র‍্যাপ** +৳50"). So the
  quantity chip shows the price of one WITHOUT the add-ons, and the line reads as a sum: ৳500 + ৳130 = ৳630.
- A combo (OC-03): a "কম্বো" tag by the name, "**1 কম্বো** × ৳1,500", then "ভেতরে আছে · 2টি আইটেম" with each item's
  photo, name and its own chips.
- Words are the web's (`apps/dashboard/src/i18n/locales/orders/bn.json`): `qty_*` ("{{n}} পিস", "{{n}} কেজি"…), `qtyCombo`,
  `packTotal` ("মোট {{amount}}"), `insideN`, `perCombo`, `addOnLabel` ("অ্যাড-অন"), `backN` ("{{count}}টি ফেরত").

**Every case, with my reading:**

| Case | Reading |
|---|---|
| No add-ons | No amber box (OC-01). |
| Many add-ons | One chip each, wrapping inside the box (OC-04 has three). |
| An add-on at ৳0 | Its chip says "ফ্রি", so the seller still sees it was chosen (OC-02's চিরকুট). The web shows no price for ৳0; the app says ফ্রি. |
| An add-on that lowers the price | "−৳20" in the same place. |
| Quantity above 1 with add-ons | The box head says "অ্যাড-অন · প্রতি পিসে +৳500" (OC-04: 2 × (৳2,450 + ৳500) = ৳5,900). |
| Long typed text | Its chip wraps onto more lines; never cut (OC-04). |
| Long name / long SKU | The name takes two lines beside the photo; the SKU chip is one line and may take the whole row (OC-04). |
| Design without a photo | The design chip has no dot (OC-04). |
| No design, no options | Only SKU (if any) and the quantity chip. |
| Weighed or packed items | The quantity in its own unit: "**1.5 কেজি** × ৳78"; a pack's total after it: "**2 পিস** × ৳850 · মোট 10 লিটার" (OC-06). |
| Combo bought more than once | Each inside item's quantity is for all combos, with "প্রতি কম্বোতে 1" after it, as the web does. |
| A part returned | A red "1টি ফেরত" under the chips (OC-05). |
| Waiting for stock | The built red "1টা কম · অর্ডারে 1, স্টকে 0" stays, under the chips. |
| Older orders with no SKU / no captured text | Those chips are simply absent. |

**Where else the app shows an order's items, and what changes:**
- **Changes:** the order page's items card in every state (C-15, C-18, C-20, C-22; OC-01 to OC-06), and the picture viewer
  C-67, which gets the same chips plus the add-ons (OC-08).
- **Stays one line:** the order list (C-12) and Home's order cards (C-11d), where an order is a row; New order's review
  (C-27) and Edit order (C-35), which are the seller's own input; the return sheet (C-60), which counts units back; the
  printed label (C-23, `courier-label.ts`).

**What the app needs (data):** `OrderItem.modifiers` in `apps/seller-app/src/hub/model.ts` lacks `priceChange` (and
`groupName`); the web's type has them and the server already sends them. Also `stockUnit` and `packAmount` per line,
as the web reads them. `lineDetail` stays for the one-line places above.

## 3. Part 2: the courier line (app and web)

With no courier connected, the next step stays "শিপড মার্ক করুন" (agreed 2026-11-06). Under it, one calm line:

- **App (OC-01):** "কুরিয়ার কানেক্ট করলে এখান থেকেই এক ট্যাপে বুক হবে · **কানেক্ট করুন ›**". The link opens Settings ›
  কুরিয়ার (F-09).
- **Web (`cc-no-courier`):** the same, with "এক ক্লিকে" for a computer; under the button on a phone, before it on a computer.

| Case | Reading |
|---|---|
| Whoever may connect couriers (`couriers:manage`) | The line with the link. |
| A staff member who may not | "কুরিয়ারে বুক করতে মালিককে কুরিয়ার কানেক্ট করতে বলুন", no link (OC-07, `cc-no-courier-staff`). |
| A courier connected | No line; the step is "কুরিয়ার বুক করুন", as built. |
| Only a retiring courier left | Booking is not offered, so the line shows the same. |
| Couriers still loading | No line until they load (no flicker). |
| The order waits for stock (step greyed) | No line; adding stock is the action then. |
| A counter (takeaway) order | No ship step, no line. |
| The Play build | The line shows; it has nothing to do with money. |
| Dismissing it | No close; it is one line and goes away once a courier is connected. |

## 4. Part 3: the shopper's add-ons under the design photos

Today the product page (`apps/storefront/src/components/product/one-page-view.tsx`) goes: photos → design photo cards →
options (size, colour) → combo → limited zones → quantity → add-ons ("অ্যাড-অন · <group>" and a rule line, `pickers.tsx`) →
asked fields. The owner's order: **design photo cards → add-ons → options → …**, and the add-ons have no title.

| Case | Reading |
|---|---|
| (a) The look | No "অ্যাড-অন · group" heading and no rule line ("ঐচ্ছিক · সর্বোচ্চ 2টি"). Each add-on as built: its dot, its small round photo when it has one, its name, its price "+৳50" (`ao-pp`). |
| (b) Several groups | One under another, a 14px gap, no headings (`ao-pp-two`). |
| (c) No design photos | The add-ons sit where the photos would be: under the price chips, before the size or the quantity (`ao-pp-nodesign`). |
| (d) Pick-one group | Behaves as a radio, as built (a tap swaps). |
| (d) A group that must be picked | Unpicked when the shopper taps order: the page comes to it and the built red "একটি সিলেক্ট করুন" shows under it (`ao-pp-required-nudge`). |
| (d) A group with a most (e.g. 2) | A third tap does nothing today (`toggleAddOn`); with the rule line gone, my reading: that tap shows a short line under the group, "সর্বোচ্চ 2টি নেওয়া যায়", until the shopper changes a pick. |
| A default add-on | Shows picked when the page opens, as built. |
| (e) /p/ and /l/ | The same component, so both change. The "another one" boxes (`ExtraLineBox`) have no add-ons today and stay as they are. |
| (f) Cart, checkout, order lines | Unchanged. |
| Sold out | No add-ons, as built. |
| The summary and the total | Follow the picks at once, as built (`ao-pp`: gift wrap picked, the line ৳1,300 and the total ৳1,430). |

## 5. Screens

- App (`docs/brand/lytro-seller-app-v2.html`; PNGs `order-chips/app/OC-0N.png`):
  - OC-01: a confirmed order, no courier: two items as chips; the courier line under শিপড মার্ক করুন.
  - OC-02: typed text and three add-ons apart (one ফ্রি).
  - OC-03: a combo with its insides.
  - OC-04: a long line: long name, design without a photo, long SKU, long typed text, add-ons per piece.
  - OC-05: delivered, one returned.
  - OC-06: কেজি and a pack's total.
  - OC-07: a staff member's courier line, no link.
  - OC-08: the picture viewer (C-67) with the same chips and the add-ons.
- Web (`docs/brand/lytro-dashboard.html`; PNGs `order-chips/web/`): `cc-no-courier` (phone and computer),
  `cc-no-courier-staff` (phone).
- Storefront (`docs/brand/lytro-storefront-builder.html`; PNGs `order-chips/storefront/sb-phone-<id>-{top,full}.png`):
  `ao-pp`, `ao-pp-two`, `ao-pp-nodesign`, `ao-pp-required-nudge`.

## 6. Questions for the owner

1. The app's quantity chip shows the price of one **without** the add-ons, so the add-ons read as a sum (৳500 + ৳130). The
   web shows the price of one **with** them. Should the web change to match the app?
2. With the add-on rule line gone, OK to show "সর্বোচ্চ 2টি নেওয়া যায়" only when a shopper taps past the most?
3. Chips on the return sheet and Edit order too, or keep them one line as drawn?

**The owner's answers (2026-12-15):**

1. Yes: the web's quantity chip also shows the price of one without the add-ons, the add-ons beside it with their own
   prices, as the app does.
2. Yes: "সর্বোচ্চ 2টি নেওয়া যায়" shows only when a shopper taps past a group's most.
3. Not answered yet; as drawn (one line) until the owner says otherwise.

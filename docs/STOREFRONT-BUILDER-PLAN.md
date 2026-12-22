# Storefront builder plan: every shop its own look

Status: designed 2026-11-18 and being built (the owner the same day: "you can start theme building task. phase 9 is too
length don't wait", SB-3). SB-1 to SB-6 were settled with the owner that day, and the sketch was approved ("its ok").
SB-7 to SB-20 follow from them, from existing requirements or from the sketch, and are raised with this plan so the
owner can overrule any of them. SB-21 is the owner's answer during the build; SB-22 to SB-29 are my calls made while
building the server, listed so they can be overruled.

**The sketch is the build target:** `docs/brand/lytro-storefront-builder.html`. It has five themes, each drawn as a sample
shop (`royal`, `fresh`, `bold`, `soft`, `studio`), and the dashboard's editor screens (`e-home`, `e-themes`, `e-brand`,
`e-hero`, `e-slide`, `e-products`, `e-add`, `e-publish`), on a phone and on a desktop, in Bangla and English.
Screens are built pixel-perfect to it, as every surface is.

Reopening a decision in §2 needs an explicit change to its row, not a silent deviation during a slice.

---

## 1. Goal and exit criteria

**Goal.** Every shop's storefront looks like its kind of business, a perfume house unlike a biryani kitchen, and the
seller sets it up from a phone in minutes, with no code. **A new shop looks finished on its first day without the
seller touching anything,** because every section fills itself from the shop's own data.

**What exists today** (`main` at a0f02e18):
- **One fixed layout for every shop** (SFT-01). The brand identity add-on changes colours, fonts, corners and spacing
  only, and never the layout (BRN-02, BRN-04).
- **The home page** (`apps/storefront/src/components/home/home-view.tsx`):
  - a text greeting with the shop's name and no photo;
  - the trust strip;
  - Shop by category;
  - New arrivals;
  - the install card.
- **The logo** is set in Shop details. **The square icon** is part of the paid add-on (BRN-02). **The app's icon** is
  the brand icon if set, otherwise the logo, otherwise the monogram (`apps/storefront/src/lib/app/app-icons.ts`).
- **Shop pages are kept at Cloudflare's edge and purged by tag** (D9-32, Slice 9.10).
- **The competition.** Bonik AI (bonikai.shop, studied 2026-11-18) has no themes either: one layout and one accent colour
  per shop. Its shops still look alive because every block fills itself from the shop's data:
  - a hero built from discounted products;
  - two offer tiles;
  - an offers line;
  - delivery fees;
  - "১২ বার অর্ডার হয়েছে" and "মাত্র ৩টি বাকি" badges.

**Done when all of these hold:**
1. **Every rule in §2 has a passing test.**
2. **The golden path passes as one test:**
   - A new perfume shop opens on the Royal theme, already filled: the offers line, a hero from its discounts, its
     categories, its best sellers, the trust strip.
   - On a phone, its owner switches to Studio, turns testimonials off, moves "On sale" above "Just in", adds two hero
     slides of their own with a focal point, uploads a logo and an icon, and publishes.
   - Within a minute a shopper sees the new home page, and the browser tab and the installed app show the icon.
   - "Back to the previous design" restores the Royal page.
3. **The five themes look as the sketch draws them,** at 390, 820 and 1280 wide, in Bangla and English, with every theme
   colour set passing BRN-03's contrast.
4. **Pages stay as fast as now.**
   - The published design travels with the shop data the storefront already reads, so it adds no extra call.
   - A design the shopper sees is kept at the edge like any other page.
   - The draft is never cached and never public.
5. CI is green, and the pull-request flow is used.

---

## 2. Decisions

**SB-1 to SB-6 agreed 2026-11-18** (the owner's read and review).

| # | Decision | Decided |
|---|---|---|
| SB-1 | **How much a shop can change.** | **Themes + sections**: pick a theme, then show, hide, reorder and fill the home page's sections, with a live preview, a draft and Publish. **No free drag-and-drop and no custom HTML, CSS or code.** |
| SB-2 | **Who gets it.** | **Every plan**, free (the storefront is on every plan, SFT-17). Colours and fonts of the shop's own beyond a theme's colour sets stay the **brand identity add-on** (BRN-05). |
| SB-3 | **When.** | ~~Designed now, built after Phase 9.~~ **Amended 2026-11-18 (the owner: "phase 9 is too length don't wait"): built now,** alongside Phase 9, as its own work like the photo designs. |
| SB-4 | **New features.** | **None in the first version:** only what Lytro already knows (products, categories, sale prices, sales figures, delivery fees, payment methods, the seller's own text and photos). **Amended 2026-11-18:** Lytro had no sale price, so the regular price is added (SB-21). Ratings and reviews, a newsletter, a wishlist and YouTube, TikTok and Instagram links come later, each as its own feature. |
| SB-5 | **Logo and icon** (the owner: "everyone can upload icon for website and app"). | **Every plan uploads its own icon,** one square image for the website (the browser tab) and the installed app (the phone's home screen), next to the logo, each with a live preview. With no icon it is made from the logo; with no logo, from the monogram (today's rule, `app-icons.ts`). |
| SB-6 | **Mobile first** (the owner: "all customer use mobile most of the time"). | **The phone is the design;** wider screens only add room: columns, side-by-side banners, the search bar. |

**SB-7 to SB-20 follow from SB-1 to SB-6 or from the sketch.**

| # | Decision | Decided |
|---|---|---|
| SB-7 | **The themes.** | **Five**, as sketched: **Royal** (perfume, jewellery), **Fresh** (food, grocery), **Bold** (gadgets, general stores), **Soft** (beauty, women's fashion), **Studio** (fashion). A theme is design tokens plus a default variant of each section:<br>• **Tokens:** colours, a heading and a body pair from `BRAND_FONTS`, corners.<br>• **Section variants:** a centred or bar header; an overlay, split or slide-plus-two-tiles hero; square, circle, tall or pill categories; framed, rounded, plain or photo product cards; the section heading's style.<br>Each theme has **three free colour sets**. |
| SB-8 | **The sections** (first version). | **Can be added, removed and repeated:**<br>• an announcement line;<br>• hero slides;<br>• categories;<br>• a product row;<br>• offer banners (one or two);<br>• a wide banner;<br>• a trust strip;<br>• testimonials;<br>• About the shop.<br>**Fixed, never removed:** the header (logo, menu, search, cart) and the footer (contact, social links, Powered by Lytro, TEN-18).<br>**Limits:**<br>• 12 sections;<br>• a hero of up to 3 slides;<br>• a product row of 4 to 12 products;<br>• 1 or 2 offer banners;<br>• up to 6 testimonials;<br>• up to 12 hand-picked products.<br>Every text field has a longest length (SEC-12); a headline is at most 60 characters. |
| SB-9 | **Sections fill themselves** (Bonik AI's lesson). | Until the seller writes their own, each section is filled from the shop's data:<br>• **Announcement:** "N পণ্যে X% পর্যন্ত ছাড়" from the products on sale, and the Dhaka delivery fee.<br>• **Hero:** the three biggest discounts, each with its own photo; a slide leaves when its offer ends.<br>• **Categories:** every top-level category with its picture, or else its first product's photo, and its product count.<br>• **Trust strip:** cash on delivery, the delivery fees from the shop's zones, its payment methods, order tracking.<br>• **Product rows:** **newest** first; **on sale** with the biggest discount first; **best sellers** from the last 30 days of delivered orders (Slice 4.7's figures); one category; or hand-picked. Sold-out products leave a row. **Amended 2026-11-25** (the owner: "here the storefront must be populated even if there is no stock. And just re order the stock out products at last"): sold-out products stay in every row, the hero's slides and the banners' collections, after the ones in stock; every list on the storefront puts them last the same way. Shopper-facing stock wording is left as it is here: the coming "orders beyond stock" change (the owner, 2026-11-25: shoppers may order a product out of stock, with no stock wording shown) settles it together with ordering. |
| SB-10 | **Badges.** | Set by the data, never typed:<br>• the discount (−X%);<br>• **New** for 14 days after a product is added;<br>• **Best seller** for a shop's top sellers;<br>• **Only N left** under the product's low-stock level;<br>• **Ordered N times** from its delivered orders. |
| SB-11 | **Where a shop starts.** | A new shop starts on **its shop type's theme** with every section on auto:<br>• fashion → Studio;<br>• cosmetics → Soft;<br>• food and grocery → Fresh;<br>• gadgets and general stores → Bold;<br>• perfume and jewellery → Royal.<br>**As built** (`STARTING_THEME`, against the shop types Lytro has): clothing and shoes & bags → Studio; cosmetics → Soft; grocery, food & bakery and pharmacy → Fresh; electronics, mobiles & gadgets, books & stationery and other → Bold; home décor → Royal; a shop with no type, or a type added later, → Bold. There is no perfume or jewellery type yet; such a shop picks Royal.<br>So it looks finished with no setup. **Before launch the only shops are tenant #1 (DAT-16) and staging's test shops, so every shop moves to its type's theme the same way;** today's home page is not kept as a sixth theme. This is my call; the owner can overrule it, at the cost of one more theme. |
| SB-12 | **Draft, preview and publish.** | Edits save to a **draft on the server**, so a phone and a desktop see the same draft. This differs from the brand editor's "edits stay on the page until Save" (11.2 point 2), because a home page takes longer than one sitting.<br>• **Preview:** the real storefront drawn from the draft through a short-lived signed link, never cached and never public. On a desktop it sits beside the editor; on a phone it opens full screen.<br>• **Publish:** makes the draft live and purges the shop's pages from the edge by tag (D9-32), so shoppers see it within a minute.<br>• **Back:** the previous published design is kept, and "Back to the previous design" is one tap. |
| SB-13 | **Who may edit.** | `settings:manage`, as the brand editor. Each publish and revert is in the shop's activity log (AUD-01). |
| SB-14 | **Storage.** | **One validated document per shop:** its theme, colour set and sections with their settings.<br>• **Three copies:** draft, published, previous.<br>• **One schema** in `packages/validators`, read by the server, the storefront and the dashboard. The Zod 4 walker guards apply.<br>• **Photos** are referred to by media ID, and media uses count them. **As built:** they are uploaded as the shop's logo images are (the `shop_logo` purpose), not under a purpose of their own: a new value of the media purpose type would break the previous release while two run side by side (Slice 9.7's old-release check), and the purpose decides nothing for them.<br>• **The published copy** goes out with `/v1/shop`. |
| SB-15 | **Photos.** | Uploaded through the existing media pipeline. A banner or slide photo is at least 1200 px wide and stores a **focal point**: a phone keeps a square around it, a desktop a 1280 × 560 band. |
| SB-16 | **Where a button goes.** | To on sale, just in, best sellers, a category or a product, chosen from a list, never typed. A target that is deleted falls back to the home page, and the editor says which section points at it. |
| SB-17 | **Every other page.** | Only the home page has sections in this version. The category, search, product, cart and checkout pages take the theme's **tokens and product card**; their layout is as built. The payment page never changes beyond the shop's name and logo (PAY-05). |
| SB-18 | **The brand identity add-on with a theme.** | With "Use my brand" on, the identity's colours, fonts, corners and spacing replace the theme's tokens. The layout (the sections and their variants) stays the theme's. |
| SB-19 | **Contrast.** | Every theme colour set passes BRN-03 (4.5:1 body text, 3:1 large text); a test checks them all. Text over a photo always sits on the section's shade. |
| SB-20 | **What a theme never changes.** | The fixed status colours, Powered by Lytro and Secured by Lytro (TEN-18), the floating chat button (SFT-21's contacts), cash on delivery's wording, and the order and payment flows. |


**SB-21 agreed 2026-11-18** (the owner chose "Add a regular price (Recommended)" during the build).

| # | Decision | Decided |
|---|---|---|
| SB-21 | **The regular price** ("আগের দাম"). Lytro had no sale price, and SB-9's "on sale" and SB-10's "−X%" need one. | **A product has an optional regular price, and a variant may override it as it overrides the price.** It is at least the price (equal is simply not on sale). A product whose price saves at least 1% against it is **on sale**: the storefront strikes the regular price through, shows the saving as a whole percent rounded down, lists it in "On sale" and the offers line, and the hero fills itself from it. **Orders charge the price, never the regular price.** Raising the price past the regular price ends the sale without an error. |

**SB-22 to SB-29: my calls while building the server (2026-11-18)**, each open to the owner's overrule.

| # | Decision | Decided |
|---|---|---|
| SB-22 | **Best seller badge.** | A shop's **5** most sold products by units over the last 30 days of delivered orders (Slice 4.7's counted orders); a product with no sale is never one. |
| SB-23 | **"Ordered N times".** | The delivered orders that ever held the product (not only 30 days), so a long seller is not undersold. |
| SB-24 | **"Only N left".** | Only while the product is under its low-stock level (its stock state "low"), and only for whole units of stock of its own: never a weighed product's, a shared stock's or a combo's. PRD-09 is amended to allow it. |
| SB-25 | **Going back.** | "Back" swaps the live design and the one before, so a second tap undoes the first. It drops an unpublished draft; the editor warns first. |
| SB-26 | **Preview link.** | Signed by the server, valid **30 minutes**, for that shop only; `/v1/shop?preview=` answers with `Cache-Control: no-store`; an ended or changed link is refused, never quietly shown the live design. |
| SB-27 | **The icon and the brand identity.** | The icon is kept in Shop details for every plan (SB-5). An icon saved through the brand editor before this release still shows until another is set; from now the brand editor and Shop details set the one icon together. |
| SB-28 | **Missing pieces.** | A design's photo or target deleted later is left out where it shows (a slide or banner without its photo is dropped; a button to a deleted category goes home), its pages leave the edge, and the editor lists the sections it touched (`broken`). Saving refuses a photo, category or product the shop doesn't have. |
| SB-29 | **Picked rows and category tiles.** | The public product list takes `productIds` (up to 12, in the seller's order) for a picked row; a category without a picture of its own is covered by its first product's first photo. |

**SB-30: the owner's ask, 2026-11-24** ("add three category automatically by default"; then "First three in the shop's order" and "No, only shops on the default home").

| # | Decision | Decided |
|---|---|---|
| SB-30 | **Category rows on the starting page.** | A shop that has not published its own page starts with a row for each of its **first three categories**: in its own order (top-level first, then each level by its place, then name, as the Categories page lists them), each shown to shoppers (it and every category above it visible) and holding an active product in stock, in it or under it. **Amended 2026-11-25** (the owner: "the storefront must be populated even if there is no stock"): an active product counts whatever its stock; the row lists its sold-out products last. Each is a grid of four titled with the category's name, with See all, placed after the theme's last row of products. Fewer such categories, fewer rows; none, the theme's page as before. A page the shop has published is its own and gets no rows; the editor opens on the starting page with the rows, so a first save keeps them. The rows follow the shop's categories and stock until it publishes. |

**SB-31: the one product page, the owner's ask, 2026-11-24** (Bonik's page compared: "yes, unified", "yes, all of those, if available in our site", WhatsApp only on a paid plan "agreed"; then "the landing page is product detail page. so we should include website header and category here", "sketch is fine"; and "exclude all technical info like these from storefront").

| # | Decision | Decided |
|---|---|---|
| SB-31 | **One product page.** | /p/ and /l/ open one page in the shop's own frame: the product with the landing page's order form under the choices, and Add to cart beside the order button. It also has another size or design in the same order, the saving on the photo and in taka, payment and delivery chips, a trust strip, the description cut short, the photos again, how ordering works, questions from the shop's settings, the product's facts, more from the shop and a pinned price-and-Order bar. Drawn as the builder sketch's `pp-*` screens. Design cards stay unnamed (PD-6); there is no product code (the storefront has none). /l/ orders stay the landing link's; with the storefront off, /l/ shows the product alone. The storefront shows no technical notes. |

**Amended 2026-11-25 (`pp-page`, on a phone; the owner beside Bonik at 320 x 616: "the picture itself occupy full
screen"):** on a phone the photo is capped so the thumbnails and name show at once, whole picture. The frame keeps the
photo's shape but is never taller than square, nor than the screen less the header, the thumbnail row, two lines of the
name and the order bar; a photo the cap shortens shows whole (`object-fit: contain`) on the gallery's soft background.
The computer's grid is unchanged.

**SB-32: every product on the home page. The owner's ask, 2026-11-26** ("the main principal is, we need to populate
products in home page also, both categorized and uncategorized. but how to do this nicely so that the website looks like
a reputed page and busy shop"). **APPROVED 2026-11-26** ("use সব প্রোডাক্ট. point 1: yes, point 2 and 3: yes, 4: not
now, 5: accept, 6: drop it."). It is drawn as the builder sketch's `ha-*` screens:
- `ha-now` is the home as built;
- `ha-mixed`, `ha-more`, `ha-no-categories`, `ha-small` and `ha-desktop` are the design;
- `ha-cat-rotate` is the owner's addition, described below.

**Why it's needed.** Quick add (#446) puts the category in more settings, so most new products arrive without one.
Every row on the home page reads on its own. In a 35-product shop with 23 uncategorised products (`ha-now`):
- the home shows 15 products;
- 18 of the 23 uncategorised products, and 2 categorised ones, appear nowhere on it;
- 5 cards show twice;
- the saree row holds 2 cards, which is half empty on a computer.

| # | Decision | Decided |
|---|---|---|
| SB-32 | **"সব প্রোডাক্ট" on the home page.** | **The new section.** After the page's last row of products (where SB-30 puts its rows), a section "সব প্রোডাক্ট · 35টি" with See all. It holds every active product the rows above did not show, categorised or not, in the shop's own order (§5), with sold-out products last. There's no "অন্যান্য" label or chip: an uncategorised product is just a product. On a phone it is 2 across, on a computer 4, 12 at a time. "আরও Nটি প্রোডাক্ট দেখুন" adds the next 12 in place; the button goes once everything is in.<br>**Nothing shows twice.** The product rows read top to bottom, and each skips what a row above it showed.<br>**No row that cannot fill.** An automatic row (newest, on sale, best sellers, a category) shows only when it can fill itself: a grid needs 4 and a carousel 5, because a computer shows 5 at once. If it can't, its products come in "সব প্রোডাক্ট". A running offer's row always shows, however few of its products are left (the owner, 2026-11-26), and still skips what a row above it showed.<br>**SB-30** takes the first three categories that can still fill a row.<br>**Cards** are unchanged: the built "নতুন" (PRODUCT_NEW_DAYS, 14 days), "সেরা বিক্রি" (SB-22), "N বার অর্ডার হয়েছে" (SB-23) and "মাত্র Nটি বাকি" (SB-24). There are no made-up signals: no invented sold counts and no "someone just ordered" pop-ups. |

**The words.** The owner chose "সব প্রোডাক্ট" ("use সব প্রোডাক্ট", then "yes change spelling"). It is the shopper
storefront's word everywhere "সব পণ্য" was: this section, the header chip, the menu, the footer link and the all-products
page. The dashboard's own words are unchanged. The count uses Latin digits ("35টি"), as the built cards do ("মাত্র 12টি
বাকি"). The heading counts every product the shop shows, which is what See all opens. The grid under it holds only
those not already shown above.

**The owner's answers, 2026-11-26:**
1. **Q1. Homes the seller has designed and published: yes.** "সব প্রোডাক্ট" goes on these too, automatically, after
   their last row of products. With no product row, it goes before the trust strip, or at the end. A seller can't
   remove it, since a home that hides products is what this fixes.
2. **Q2. Which rows the rules cover: yes, automatic rows only.** Newest, on sale, best sellers, a category and a running
   offer skip what an earlier row showed, and all but the offer must fill. **The owner, 2026-11-26 ("follow your
   recommendation"): a running offer's row always shows**, however few of its products are left. A row the seller picked
   by hand (SB-29) always shows as chosen;
   the automatic rows below it skip its products.
3. **Q3. "নতুন": yes, keep 14 days** (PRODUCT_NEW_DAYS, already built); nothing to build.
4. **Q4. A dashboard nudge, "Xটা প্রোডাক্টের ক্যাটাগরি নেই": not now.**
5. **Q5. The cost: accepted.**
   - Each home render makes one more catalogue read ("সব প্রোডাক্ট", 12 plus the cards above, at most 60). Today a
     starting page makes about 5 to 7 (hero, newest, on sale, up to 3 categories, the banners).
   - The rows skip repeats by asking for their count plus what is above, which adds no reads.
   - Choosing the categories that can fill reads at most 6 candidates instead of 3.
   - The home page is page-cached, so these reads happen only when the cache refreshes.
   - Each "আরও দেখুন" tap is one read from the shopper's browser, like paging a category.
   - All of these count toward the shop's request allowance, as category pages do.
6. **Q6. A row that loses cards to the rows above: drop it.** In `ha-mixed`, the panjabis have 4, but one is already in
   On sale. The row drops, its 3 come in "সব প্রোডাক্ট", and its tile stays under "ক্যাটাগরি অনুযায়ী কিনুন".

**The categories rotate when they don't fit.** The owner's addition, 2026-11-26: "category must be rotated
automatically along horizontal axis if applicable. if the category completely fitted then not necessary", and "i am
not talking about category chips, i am talking about category under first banner". **APPROVED 2026-11-26**, with the
picture rule below. The sketch is `ha-cat-rotate` and `ha-cat-noimage`.
- **Where.** The home's categories section under the hero ("ক্যাটাগরি অনুযায়ী কিনুন"), in every tile style. The category
  chips under the header never move.
- **Only when they overflow.** The strip rotates only while its tiles overflow it, measured live, and again after a
  resize or a turn of the phone. When every tile fits (usually on a computer, where the tiles wrap), nothing moves.
- **How it moves.** One tile every 3 seconds, with a smooth ease. After the last tile the first ones follow: copies of
  the first tiles, hidden from screen readers and out of the tab order, rather than a jump back to the start.
- **When it holds.** While the shopper touches, drags, hovers over or focuses a tile, and for 4 idle seconds after.
  Swiping by hand works as before.
- **When it never moves.** Off-screen (IntersectionObserver), in a hidden tab, or with reduced motion.
- **Cost.** No new requests and no layout shifts: transform or scroll only, and no new library.
- **Only categories with a picture** (the owner, 2026-11-26: "if a category has no image then skip it from this section
  and we have category chip after header already"). The section shows a category only when it has its own picture or
  the SB-9 cover, the product photo the server lends. A category that would draw an empty tile is left out of this
  section; the header chips, the menu and its own page keep it. With none left, the section hides. The overflow check
  counts only the tiles shown. The filter is in the storefront's render; the public category list is unchanged.

**`ha-small`, 7 products.** Each product shows once and no row is half empty. "সব প্রোডাক্ট" can end on one card, as a
category page does. That is the end of a list, not an empty row.

**SB-33: the empty states. The owner's ask, 2026-11-26** ("we need to design an empty product ui/ux for showing no
products"). This covers every page where a shopper can land on no products. It is drawn as the builder sketch's `em-*`
screens. `em-home-now` is the home as built; the rest is the proposal. Captures of the built pages are in
`Lytro screenshots/empty-states/live-*.png`.

**What's built today.**
- **The home with no products.** The hero, categories and product rows each draw nothing at 0. What's left is the
  announcement, the header, the trust strip and the footer, with nothing between them, so a shopper can't tell whether
  the shop is open.
- **List pages** (all products, a category, /offers): a title, the "শুধু স্টকে আছে" switch, and one grey line,
  "কিছু পাওয়া যায়নি".
- **Search:** "কিছু পাওয়া যায়নি", a hint, and a "ক্যাটাগরি দেখুন" button.
- **A gone product:** a bare page with the logo, "এই প্রোডাক্টটি আর নেই", and "দোকানে যান".
- **A category with no products** still has its header chip, so shoppers are led to the empty page.

| # | Decision | Proposed |
|---|---|---|
| SB-33 | **No dead ends, no empty headings.** | Every empty page has one calm message with a line icon in the theme's colours, then a next step:<br>- if the shop has other products, 4 of them (in stock first) and "সব প্রোডাক্ট দেখুন";<br>- if it has none, the ways to reach it.<br>Empty sections stay hidden, as built. A footer with no categories has no Categories column, and the empty "কিছু পাওয়া যায়নি" line goes. The words carry nothing technical and no blame: never "the seller hasn't added products". |

**The pages:**
- **`em-home-empty`: the home with no products.**
  - In the hero's place, in the shop's own colours: its mark, "নতুন কালেকশন শিগগিরই আসছে", its name and its
    tagline.
  - Below: a card, "কিছু খুঁজছেন? মেসেজ করুন, কী আছে আর কী আসছে জানিয়ে দেব।", with the shop's contacts.
  - The cart shows no count. The floating WhatsApp button is off on this page, because the card carries WhatsApp.
  - `em-home-empty-desktop` is the same page at 1280 px.
- **`em-list-empty`: "সব প্রোডাক্ট" with no products.**
  - The switch and the grey line go. The home's words and contacts appear instead.
  - When products exist but "শুধু স্টকে আছে" empties the list, it says "স্টকে থাকা কোনো প্রোডাক্ট নেই", with
    "সবগুলো দেখুন" to lift the filter.
- **`em-category-empty`: a category with none, while the shop has others.**
  - "এই ক্যাটাগরিতে নতুন প্রোডাক্ট শিগগিরই আসছে। ততক্ষণ শপের অন্য প্রোডাক্টগুলো দেখুন।"
  - Then "এই শপের আরও প্রোডাক্ট": the newest 4, in stock first.
- **`em-search-none`.**
  - "“লাল জামদানি” পাওয়া যায়নি" and the built hint.
  - The categories that have products appear as chips, in the button's place.
  - Then "জনপ্রিয় প্রোডাক্ট": the 4 most ordered.
  - The search page's white look and its bar stay.
- **`em-offers-none`: /offers with nothing on sale.**
  - "এখন কোনো অফার চলছে না। নতুন অফার এলে এখানেই দেখাবে।", then "নতুন এসেছে", the newest 4.
  - With no offer, "অফার" is gone from the header and the footer (this PR's other half).
  - A named offer's ended page (`o-ended`) is unchanged.
- **`em-product-gone`: a removed or hidden product's link.**
  - The answer stays HTTP 404, but the page has the shop's header, "এই প্রোডাক্টটি এখন আর নেই। শপের অন্য
    প্রোডাক্টগুলো দেখুন।", and the newest 4.
  - With the storefront off (only /l/ is served), it stays today's bare page, worded "শপ".
  - A sold-out product is not this page: its own page shows it sold out (`pp-out`).

**Contact, by plan** (the public API already filters it, PYG-29):
- **A paid plan, or any shop while fair use is off.** The card shows only what the shop set:
  - WhatsApp as the big button;
  - Messenger and call side by side;
  - "ফেসবুক পেজে দেখুন" as a link.

  With Facebook alone, Facebook is the big button.
- **Pay as you go with fair use on** (`em-home-empty-payg`). The server gives no phone, WhatsApp or Messenger, only the
  address and the Facebook page. So the card offers Facebook only, and there's no floating WhatsApp button.
- **No contact at all.** The card says "শিগগিরই আবার আসুন। আমরা শপ সাজাচ্ছি। কিছুদিন পর নতুন প্রোডাক্ট দেখতে
  পাবেন।", with no button.

**The owner's answers, 2026-11-26** ("follow your recommendation"):
1. **Q1. The empty home shows contact buttons, by plan as above: yes.**
2. **Q2. A removed product keeps its HTTP 404: yes.**
3. **Q3. This joins the same PR as the product ID links and SB-32: yes.** It touches the same list and home pages.

4. **Q4. Categories with no products leave the header chips, the menu, the footer and search's suggestions: yes**
   ("follow your recommendation"). The test is the category's product count, which includes its subcategories and
   counts out-of-stock products, so a category with only sold-out products stays, and so does a parent whose
   subcategories hold products. The category's own page stays for old links (`em-category-empty`). A category page's
   own subcategory chips skip the empty ones too.

**APPROVED 2026-11-26** ("sketch is approved"). Built in the same branch as the dashboard's shop-name link. The build
matches the built storefront where the sketch drew sample data:
- the band has no tagline, because a shop has none;
- the trust strip stays the home's own (inner pages go to the footer, as built);
- the built storefront has no floating WhatsApp button, so there is none to hide.

**The banners, full lines and the design editor.** The owner, 2026-11-26, asked "do seller changes this appearance in
theme design section" and "What about banner", then answered "yes to all" to three proposals. They join the same pull
request.

1. **A seller's own slide or banner hides while its link leads where nothing is now** (SB-16 as amended; built). It
   covers the seller's own hero slides, offer banners and the wide banner. The hero's tiles and the automatic banners
   already leave when their collection is empty (BL-12, BL-13).

   | The link leads to | Hidden while |
   |---|---|
   | On sale | nothing is on sale (the shop answer's `sale`, the count the অফার chip and the announcement bar use) |
   | An offer | that offer is not running |
   | A category | the category holds no product, its subcategories' included (the public category list's `productCount`), or shoppers can't reach it |
   | Just in, Best sellers | the shop shows no product at all (`productCount`) |
   | A product | never: a product gone already leads home (SB-16) |

   - **It comes back by itself.** An offer starting or ending, or a product going on or off sale, clears every page of
     the shop. A product made, archived, restored, shown, hidden or moved purges the shop's `listing` pages, the home
     among them, at the edge and in the page cache alike.
   - **The fallbacks stay.** With every own slide hidden, the hero fills itself from its source, as with every photo
     gone. With every own banner hidden, the automatic banners show. A hidden wide banner takes its section with it.
   - **Reads.** The hero's own source, or the banners' collections, are read only when every own slide or banner may be
     hidden: its photo gone, its link a category's (whose count is known only when the page is drawn), or the shop
     answer already showing it leads nowhere. They go in the same call as the rows, so no request is added. This also
     mends an own hero whose every photo had gone: its source was never read, so it drew nothing.
2. **An automatic grid ends on a full line** (built). A grid of newest, on sale, best sellers or one category shows
   whole lines of four: the most it can of 4, 8 or 12. The cards past the last full line come in "সব প্রোডাক্ট".
   - A grid of 8 with 6 products shows 4.
   - A grid saved at 6 shows 4, since 6 is a carousel's count.
   - Rows the seller picked by hand, offer rows and carousels are never cut.
   - Below 4, the fill rule above already leaves the row out.
3. **The design editor says what the home does by itself** (proposal, sketch `de-*`; built after the owner approves).
   - **"সব প্রোডাক্ট" in the section list** (`de-sections`, `de-all-info`). It sits after the last row of products,
     with a lock in place of the switch: "সব সময় শেষে থাকে, বাকি সব প্রোডাক্ট এখানে". It can't be dragged, switched
     off or removed. Tapping it opens a short, read-only explanation.
   - **A row not showing** (`de-list-hidden`, `de-row-hidden`). When the live shop leaves an automatic row out for lack
     of products, the list says "এখন দেখাচ্ছে না" under it. Its sheet opens on "এই সারি এখন দেখাচ্ছে না — ৪টার কম
     প্রোডাক্ট থাকলে এই সারি দেখাবে না; প্রোডাক্টগুলো 'সব প্রোডাক্ট'-এ যাবে।", or "৫টার কম" for a carousel. The
     note shows only then; the switch stays on, since the seller didn't turn it off.
   - **How many** (`de-row-grid`). A grid offers 4, 8 and 12, with the hint "গ্রিড ৪টি করে পুরো লাইনে দেখায়।". A
     carousel keeps 4, 6, 8 and 12. A grid saved at 6 shows as 4.
   - **A banner not showing** (`de-banner-hidden`, `de-wide-empty`). The list says "১টি এখন দেখাচ্ছে না" or "এখন
     দেখাচ্ছে না". The sheet opens on the reason: "অফার শেষ — অফার চালু হলে আবার দেখাবে।" or "এই ক্যাটাগরিতে এখন
     প্রোডাক্ট নেই — প্রোডাক্ট এলে আবার দেখাবে।".
   - **How the editor knows** (the cheapest correct way). The storefront already decides it, in the same code that draws
     the home (`homeLayout`, `linkShows`), repeats and fills included. A small JSON route beside the live preview's
     (`/preview/layout`, signed by the same short-lived preview link) runs the home's reads for the draft and answers
     which rows, slides and banners it leaves out. The editor asks it on opening and after each change it saves, as
     the preview reloads.
     - It is the same two batched calls a home render makes, and nothing more.
     - It works on a phone, where the preview opens only on demand.
     - The dashboard can't guess it itself: a row can also drop for the cards a row above it showed.

---

## 3. Requirement changes (`SRS-detailed.md`)

Amended in the first pull request of the build, dated that day.

| Row | Change |
|---|---|
| SFT-01 | One shared application whose home page is the shop's theme and sections (SB-1, SB-7, SB-8, SB-17), no longer one fixed layout. |
| BRN-04 | The identity still never changes a layout; the theme does (SB-18). |
| BRN-02, BRN-05 | The square icon leaves the add-on: every plan sets it (SB-5). |
| SFT-13, SFT-14 | The tab icon and the installed app's icon are the shop's icon, then its logo, then its monogram (SB-5). |
| BRN-06 | The live preview covers the builder's draft (SB-12). |
| SFT-22 (new) | Themes, colour sets and where a shop starts: SB-7, SB-11. |
| SFT-23 (new) | Sections, their limits and their auto content: SB-8 to SB-10, SB-16. |
| SFT-24 (new) | Draft, preview, publish and going back: SB-12, SB-13. |
| PRD-09 | The public list may order by saving and by best selling, filter to products on sale or named, and give each card its badges' facts, "only N left" among them (SB-9, SB-10, SB-24). |
| PRD-19 (new) | The regular price (SB-21). |

Done in the server's pull request (2026-11-18).

---

## 4. Build

Three pull requests, each from `main`. The server goes first and the screens follow, as every phase does. **Amended
2026-11-18 (the owner chose "Two PRs (Recommended)"): the storefront is two pull requests, so four in all** -- 2a the
home page (themes, the sections filling themselves, the draft's preview), then 2b the rest of the shop (the theme's
header, footer and product card on every page, the badges and the struck regular price on the lists and the product
page, the shop's icon). The server's merged as #388.

1. **The server.**
   - **Migration:** the shop's design document (draft, published, previous), the shop's icon and the regular price (0143; no new media purpose, SB-14).
   - **Schema:** the design document's schema in validators.
   - **API:** read and save the draft, publish (with the edge purge by tag), go back, and the signed preview link.
   - **Public reads:** the published design on `/v1/shop`, and the public catalogue's new orders, "biggest discount" and "best selling" (SB-9).
   - **Icon:** the upload for every plan (SB-5).
   - **Starting theme:** each shop's from its shop type (SB-11).
2. **The storefront.**
   - **Themes:** tokens and section variants.
   - **Sections:** the renderers and their auto content and badges.
   - **Preview:** the draft drawn through its signed link.
   - **Icons:** the tab icon and the app's icon from the shop's icon.
   - **Look:** pixel-perfect to the sketch's theme screens, phone first.

   **2a as built (the home page):**
   - The sketch's shop CSS is ported by script into `apps/storefront/src/app/storefront-design.css`, scoped under
     `.sfb` with every class named `sb-`, so it and the storefront's own rules never meet. The theme's tokens are its
     CSS variables; the shop's identity, while it shows, replaces its colours, fonts and corners (SB-18). Every other
     page's frame takes the theme's main colour and fonts (SB-17), until 2b gives it the theme's header and footer.
   - **The preview is its own address, `/preview?t=<token>`**, not `/?preview=`: Cloudflare's cache key ignores the
     query on `/` (DEPLOYMENT.md), so a cached home would answer it. It is `no-store`, a private edge mark, left by the
     service worker, never read through the storefront's shared one-minute shop read, and not indexed.
   - Buttons to "on sale" and "best sellers" lead to two new list pages, `/offers` and `/best`, kept at the edge as
     New arrivals is.
   - A server that sends no design (an older one, while two run side by side) gets the home as before.

   **2a's named deviations from the sketch:**
   - **Header and footer:** the storefront's own until 2b, in the theme's colour and fonts (2b gives the theme's).
   - **The card's button:** "এখনই কিনুন" (Buy now), opening the product's page: a card can't choose a size or colour,
     so it never adds to the cart itself.
   - **No heart on photo cards:** there is no wishlist in the first version (SB-4).
   - **Delivery** is the range of the shop's own zones' charges, as the home said before, not "in Dhaka": zones carry
     the shop's own names.
   - **Savings round down** (SB-21): Velvet gift box reads −13% where the sketch rounds to −14%.
   - **A hero's words have no emphasised part:** the design document's headline is plain text.
   - **A hero's dots** show only with more than one slide.
   - **One photo per slide or banner, with its focal point** (SB-15); the sketch drew separate phone and wide crops.
   - **Banners' shades** are each theme's two from the sketch (`ban-a`, `ban-b`), a first and a second banner in turn,
     not one per banner: a seller doesn't choose a shade.
   - **The wallets line** names up to two of the shop's wallets as checkout writes them ("bKash, Nagad দিয়ে
     পেমেন্ট").
   - **About the shop** was not drawn: its heading and text in the theme's own style, its photo beside them on a wide
     screen.
   - Test pictures: `e2e/design.spec.ts` shoots each theme beside the sketch, phone and desktop, both languages, into
     `test-results/compare/builder-*`.

   **2b as built (the rest of the shop):**
   - **Every page of a designed shop wears the theme's header and footer** (SB-8): the sketch's markup in the theme's
     style, with the storefront's own search, account, cart and language in their places. An announcement first on the
     home page sits over the header, as the sketch draws it.
   - **Every list draws the theme's card** (SB-17): a category, New arrivals, on sale, best sellers, search and the
     product page's "you may also like".
   - **The product page** strikes the regular price through beside the price, with its saving rounded down (SB-21),
     for the chosen variant or the product's lowest price.
   - **The shop's icon** changes the app's icon links at once (their version takes the icon), and the phone's bar and
     the installed app take the theme's colour where no brand identity shows (SB-5, SB-17).

   **2b's named deviations from the sketch:**
   - **An inner page** shows a way back in the menu's place, and no title in the header on a phone: the page's own
     heading says it.
   - **The menu** leads to the home's categories: there is no menu drawer in the first version.
   - **The cart** keeps the storefront's bag icon and its count.
   - **No line under the shop's name:** a shop has no tagline in Lytro.
   - **The footer's Shop list** has Best sellers in place of Just in (All products already leads to the newest), its
     Contact list the email too, and its base the language switch and Lytro's privacy policy (Part 99) beside the year.
   - **On a phone the footer keeps room under it** for a bar fixed at the bottom (a product's buy bar), as the page
     did.
3. **The dashboard.** Settings > Storefront > Design:
   - the section list;
   - the theme gallery;
   - logo and icon with their previews;
   - the hero, slide, product-row and add-section sheets;
   - the live preview and publish.

   Pixel-perfect to the sketch's `e-*` screens. **Amended 2026-11-18 (the owner chose "Two PRs (Recommended)"): the
   dashboard is two pull requests, so five in all** -- 3a the design page, the theme gallery, logo and icon, the
   preview, Publish and Back; then 3b each section's own sheet (the hero and its slides with their focal points, the
   product rows' pickers, the banners, the testimonials, About and the announcement's words).

   **3a as built:**
   - **The draft is the server's, saved whole on each change** (SB-12): a switch, an arrow, a colour set, an added or
     removed section each save at once, one save at a time and the newest last; a refused one puts the screen back.
     The preview draws the draft again after each save. Leaving while one is on its way asks first.
   - **The live preview frames the real storefront** at the shop's Lytro address, `/preview?t=<token>`, beside the
     editor from 1024 px (phone or desktop width, scaled to fit) and over the whole screen on a phone. **The owner's
     narrow exception to SEC-04 (2026-11-18, "Allow one narrow exception (Recommended)"):** Caddy lets only
     `app.<domain>` frame a shop's `/preview` (`frame-ancestors`, no `X-Frame-Options`), every other page of every host
     still refuses framing (widened 2026-12-02 for the seller's own preview in the first-visit tour alone,
     ONBOARDING-FLOW-DESIGN §7.6), and the dashboard's policy frames nothing but `https://*.<domain>`. A shop on its own domain
     previews at its Lytro address, which the storefront doesn't redirect for `/preview`. The link is asked for again
     before its 30 minutes end.
   - **Trying a theme never touches the draft:** the gallery shows it over the draft through the preview's
     `&theme=<key>`; "Use the … theme" puts it in the draft on its first colour set.
   - **Publish** lists what changes against what shoppers see now (the editor's read gained `live` for it): the theme,
     the colours, each section added, turned on or off, changed or removed, and a new order.
   - **Back to the previous design** and **Discard the draft** are links under the sections, each asked first.
   - **Logo and icon** upload at once and preview at once; nothing changes for shoppers until Save, and a picture
     never saved is deleted (MED-09). The icon is checked square and at least 512 px before it is sent.
   - The theme gallery's pictures are the sketch's own sample shops, captured once into
     `apps/dashboard/public/storefront-themes/<theme>-<language>.jpg`.

   **3a's named deviations from the sketch:**
   - **The dashboard's own parts:** its cards (10 px corners), buttons, switches, sheets and dialogs, and its page
     frame, header and bottom navigation, with the sketch's layout, order and words. Preview and Publish are the page's
     action bar: at the foot on a phone, above the page from 1024 px.
   - **The draft's chip** sits beside the title on a phone and beside the preview's heading from 1024 px, where the
     header carries the title.
   - **Add a section** offers the six kinds that fill themselves (hero, a row of products, categories, offer banners,
     the trust strip, the announcement); the wide banner, testimonials and About, which need the seller's own words or
     photos, come with their sheets in 3b. A new row of products is named by what it lists ("Just in").
   - **A section's sheet** in 3a holds its switch and Remove (asked first); 3b fills it with what the section holds.
     The header's row opens Logo and icon, the footer's Shop details (its contact and social links).
   - **No "In the header: logo only / logo and name" choice:** the server keeps no such setting; the header shows the
     logo where there is one, else the name.
   - **"Publish?" names a section's change generally** ("“Hero slides” changed"), not what changed in it.
   - **The logo's hint** says what Lytro takes (JPEG, PNG or WebP; no SVG).
   - **Product, in Bangla, is প্রোডাক্ট** as everywhere in the dashboard, where the sketch's lines say পণ্য.
   - Test pictures: `e2e/storefront-design.spec.ts` shoots each `e-*` screen beside the sketch, phone and desktop,
     both languages, into `test-results/compare/storefront-*`.

   **3b, sketched 2026-11-18 and approved by the owner the same day ("ok"), as built** (the sketch's `e-cats`, `e-row-cat`, `e-pick`, `e-link`,
   `e-announce`, `e-banners`, `e-banner`, `e-wide`, `e-quotes`, `e-quote` and `e-about`, beside 3a's drawn `e-hero`,
   `e-slide` and `e-products`). Every section opens its own sheet:
   - **Hero:** auto or the seller's slides, its design (photo and words, full photo, slide and two tiles), up to three
     slides moved up and down; a slide's photo with its focal point, kicker, headline, description, button and where
     it leads.
   - **A row of products:** which products (newest, on sale, best sellers, one category, hand-picked), its title,
     grid or carousel, how many. One category adds the category to pick, its name the title until changed;
     hand-picked opens a step to search and tick up to twelve, kept in the order chosen.
   - **Categories:** an optional title (the theme's when empty) and one of four looks, the theme's own marked.
   - **Announcement bar:** auto (what is on sale and the delivery charges) or the seller's own line, up to 120
     characters, shown as shoppers will see it.
   - **Offer banners:** auto (the biggest discount and the newest product) or up to two of the seller's own; a banner
     is a slide's fields with a 40-character headline.
   - **Wide banner** and **About the shop** open their sheet first when added; the section joins the draft once it
     holds what it needs (a photo and a headline; a title and its words), so none is ever empty.
   - **Testimonials:** an optional title and up to six quotes, each a name, an optional place and the words (up to
     240 characters), moved up and down; added the same way, with its first quote.
   - **A button's place:** On sale, Just in, Best sellers, a category or a product, each picked from a list.
   - **The trust strip** keeps 3a's sheet: it fills itself, with nothing to write.
   - A sheet's changes go into the draft with Done, as one save; closing a changed sheet asks first. A photo under
     1200 px wide is turned away before it uploads. "Add a section" gains the wide banner, testimonials and About.
   - Photos upload as the logo does (`shop_logo`, SB-14). The width a photo keeps once stored -- its long edge cut to
     1600 px, so a tall photo loses width -- is checked before it is sent: `storefrontPhotoFits` in validators, beside
     `IMAGE_LONG_EDGE_PX`, now the one definition the server's image processing reads too. A picture uploaded in a sheet
     and never kept (the sheet closed, or the photo replaced before Done) is deleted (MED-09).
   - The pickers read the shop's categories and products, so they need `products:read` beside `settings:manage`;
     the owner has both.

   **3b's named deviations from the sketch:**
   - **The dashboard's own sheet:** a bottom sheet on a phone, a 480 px panel from the right from 640 px, where the
     sketch centres a box on a desktop.
   - **The whole photo shows under its focal point,** not a 150 px band: the dot's place on the picture is then the
     place kept. The dot also moves with the arrow keys.
   - **A hand-picked row has no "How many":** it shows what was chosen.
   - **A row's category is the browser's own list** of the shop's categories with their counts.
   - **Counts are in the dashboard's digits** ("12/60 অক্ষর"), as every count in the dashboard is; the sketch wrote
     them in Bangla digits.
   - **The trust strip keeps 3a's sheet:** its switch, and a note that it fills itself.

**Tests** prove each SB row against its words, with a sabotage pass on SB-12 (a draft is never public or cached) and on
SB-9 (an ended offer leaves the hero). Each PR runs the checks in `ENGINEERING-STANDARDS.md` §7 and a real boot of the
built server.

## 5. Design cards and the product order (sketched 2026-11-18)

The owner, 2026-11-18: "unwrap the product to populate the storefront ... spread each design with their variant in
the storefront", then "the tenants can see the pre built product list in his dashboard, he can reorder product there
which reflect ordering in customer storefront". A product's photo designs (PHOTO-DESIGNS-PLAN) each become their own
card in the shop, and the seller sets the order of the cards. Sketch: `e-cards`, `e-order`, `e-spread` in
`docs/brand/lytro-storefront-builder.html`; the product page opening with a design chosen is lytro-storefront.html's
`product-photos-chosen`.

| ID | Decision |
|----|----------|
| DC-1 | **Everywhere** (the owner): home rows, category pages, All products, New arrivals, On sale, Best sellers and search show one card per design of a product with two or more designs. One design or none: one card, as before. |
| DC-2 | **One switch per shop, on by default** (the owner), in Settings > Storefront > Design ("Each design as its own card"). It goes live at once, not through the draft (as built: see below). |
| DC-3 | **A design card opens the product page with that design chosen** (the owner): the tap on the card is the shopper's deliberate choice (PD rule "no mismatch"), and only the size is left to pick. **Amended 2026-12-21 (the owner): the card shows that design's photo first and chooses nothing; the shopper taps the design on the page.** The link is `/p/<slug>?d=<design>`, applied in the browser as `?v=` is (the edge keeps the page without its query). |
| DC-4 | **No limit per row** (the owner): a product's designs all show, even if one product fills a home row. No random order. |
| DC-5 | **A card is the product's name and the design's photo** -- no design words for the shopper (PD) -- with the design's own lowest price, its own saving and badge, and its own stock: a sold-out design leaves the lists as a sold-out product does. **Amended 2026-11-25** (the owner: "here the storefront must be populated even if there is no stock. And just re order the stock out products at last"): a design sold out in every size stays in the lists, last, as a sold-out product does: every list, the seller's own order (DC-6, DC-7) included, shows the cards in stock in its own order, then the sold-out ones in the same order; only the shopper's "In stock only" leaves them out. **Added 2026-11-25** (the owner: "Yes, in out-of-stock PR"): a card, a product's own or a design's, whose product has a video shows a small round dark play mark (▶) in its photo's top-right corner, clear of the saving and sold-out tags, read as "ভিডিও আছে" / "Has video". No video loads on a card; it stays a link to the product page. The public list says so in each card's `hasVideo`. A category's count stays a count of products. |
| DC-6 | **The seller's order** (the owner): a dashboard screen, Product list, lists every card -- each design apart, hidden and sold-out ones marked but kept in place -- in the shop's order. **Each card moves on its own; one order for the whole shop** (a category page shows it filtered). **Dragging by a handle, on a computer and on a phone; on a phone also arrows and Move to top / Move to bottom** (the owner: "with drag and re ordering also"). Save order makes it live at once and clears the shop's pages from the edge. |
| DC-8 | **The seller picks per product** (the owner, 2026-11-18: "show the compacted one also along with spreaded product"): a product with two or more designs shows its designs as cards (the default), its one compact card, or both -- chosen in the Product list's "⋯" menu. The compact card is placed and dragged like any card. With design cards off, every product shows one card. |
| DC-7 | **Which lists follow it** (the owner): the default lists -- category pages, All products, and a home row of one category. New arrivals (newest), On sale (biggest saving), Best sellers (most sold) and search (best match) keep their own order. A card the seller hasn't placed -- a new product or design -- comes first, newest first, until it is moved. |

**How it is built (one PR):**
- **Storage:** the order is a list of cards kept per shop (product, and design or none, with its place), not
  `products.sort_order`, since a design moves on its own. The switch is a column of the shop's design row, on unless turned off.
- **Public list (PRD-09):** with the switch on, the products list answers one entry per design: its card key, cover,
  price, saving, badges and stock of that design. Featured, the default, follows the seller's order; the other sorts
  are per card. Pages and counts are of cards. The answer format goes up, so a storefront and server out of step stay
  correct.
- **Storefront:** cards link with `?d=`; the product page chooses that design on opening.
- **Dashboard:** the switch card on the design page, and the Product list screen (drag on a computer, arrows on a
  phone, Save order).
- **Requirements:** SFT-03 and PRD-09 are amended for design cards and the seller's order at the build.

**As built (one PR):**
- **The switch and the Product list go live at once**, not through the draft: a key added to the design document
  would make the previous release refuse the whole document (its schema is strict) while two releases run side by
  side, so the switch is a column of the shop's design row instead (`storefront_designs.design_cards`). The design
  page's card says so. This changes my own first call in DC-2.
- **Storage (migration 0144):** `tenant.storefront_card_positions` (a product, and a design or none, with its place;
  one row per card, no design counted as one value) and `tenant.storefront_product_cards` (a product's way, kept only
  when not the default), each with row-level security and keys to the product and the design.
- **The public list** spreads designs only when the storefront asks (`designs=true`), so other websites on the public
  API keep one card per product. A design's figures are worked out from its live variants as a product's are; a
  product's own card in "both" or "one card" shows the product's figures. Every order ends with the design's number;
  Featured puts the cards not placed first, newest first, then the placed ones by their place (a product's own card
  not placed takes its first design's place). Saving the order or the switch moves the catalogue's version and clears
  the shop's pages from the edge.
- **The storefront** asks for design cards in every list (the home's product rows, category pages, All products, New
  arrivals, On sale, Best sellers, search, "You may also like", next pages); the auto hero and auto banners stay a
  product each. A design's card links `?d=`, applied as `?v=` is.
- **The Product list** reads every card that could show, so a product's way changes its cards at once; dragging uses
  the pointer (a handle held on a phone or with a mouse), the page scrolling near an edge, and the arrow keys on the
  handle; a search filters what shows and stops dragging until cleared; leaving unsaved asks first.

**Design cards' named deviations from the sketch:**
- **The dashboard's own parts**, as in 3a: its cards, buttons, switch, search field, status tags and page frame.
- **Four cards a row on a wide computer, three below** (the sketch's five): the dashboard's page is narrower than the
  sketch's pane, and five cut the names short.
- **The menu's tick** is the dashboard's check icon.
- **No "New" tag on a card in the Product list:** the list shows what the seller needs to place a card (its photo,
  name, design, price, sold out or hidden).

## 6. Banner layouts, the bar's pairs, the hero's tiles and dragged sections

The owner, 2026-11-18, pointing at Bonik AI's shop (bonikai.shop/ayesha-dress-corner): "make the storefront design
section draggable to reorder"; the banner area's "three different types of display ... offer collection, new product";
"the seller can add multiple banner but the layout is stacked vertically always"; the announcement bar showing its
contents "pair by pair like carousel"; the bar "hidden after scroll"; "include order track at the header". Sketched in
`docs/brand/lytro-storefront-builder.html`: the shop's `v-top`, `v-scroll` and `v-banners`, and the editor's `e-home`
(handles), `e-drag`, `e-hero`, `e-place`, `e-announce`, `e-banners` and `e-banners-auto`.

**BL-1 to BL-11: the owner's answers (2026-11-18).**

| # | Decision | Decided |
|---|---|---|
| BL-1 | **Reordering sections.** | Each section row gets a **handle, held and dragged** with a mouse or a finger; the arrows stay. Letting go saves the draft. The header and footer never move. (SB-1's "no free drag-and-drop" is about placing things freely on the page; moving a section in the list was always allowed.) |
| BL-2 | **Bonik's banner.** | **"Slide and two tiles" is upgraded, not joined by a fourth design:** its slide now **rotates** (it showed one), and each tile shows what the seller picked. |
| BL-3 | **What the seller picks.** | **Per place.** The auto slides show **Offers** (the biggest savings; the newest with nothing on sale), **Newest** or **Best sellers**. Each tile shows **On sale**, **Just in**, **Best sellers** or **a category**. Defaults: slides Offers; tiles On sale and Just in. |
| BL-4 | **The tiles on a phone.** | **Under the slide, side by side** (as "Slide and two tiles" already draws them), not hidden as Bonik hides them. |
| BL-5 | **The slides' choice and the other designs.** | Offers / Newest / Best sellers works for **every hero design** that fills itself. |
| BL-6 | **Banner layouts.** | Three: **Full width** (one under another, today's phone look), **Side by side**, **Big + two** (Bonik's). **Left alone, the number decides:** one full width, two side by side, three big + two; the seller can change it. |
| BL-7 | **How many banners.** | **Up to three** (was two). |
| BL-8 | **A half-width banner on a phone.** | **A compact tile:** the photo, the kicker and the headline, the whole tile a link; no description or button. |
| BL-9 | **Banners that fill themselves.** | **Per place**, as the tiles: On sale, Just in, Best sellers or a category; a new section starts with On sale, Just in, Best sellers. |
| BL-10 | **The announcement bar.** | **One list, two items at a time**, the next two every few seconds (five items: 1-2, 3-4, 5). Three are automatic: **cash on delivery**, **the delivery charges** in the owner's words ("ঢাকায় ডেলিভারি সর্বোচ্চ ৳৭০ · ঢাকার বাইরে সর্বোচ্চ ৳১৩০"), and **the offers on now** (only while something is on sale); each can be turned off. The seller adds lines of their own; **six items in all**, reorderable. **The bar leaves as the page scrolls; the header stays** (Bonik's). |
| BL-11 | **Order tracking in the header.** | A truck icon leading to `/track`; on a computer with "অর্ডার ট্র্যাক / অর্ডার কোথায় আছে" beside it (Bonik's). |

**BL-12 to BL-20: my calls in the sketch**, each open to the owner's overrule.

| # | Decision | Decided |
|---|---|---|
| BL-12 | **A tile's or an auto banner's words and photo.** | From the shop's data, never typed: On sale "অফার চলছে · X% পর্যন্ত ছাড়" (and "N টি পণ্যে" on a banner); Just in and Best sellers the product's name ("N বার অর্ডার হয়েছে" on a banner); a category its name and count. The photo is the first product of the collection that the slide or an earlier place does not show; with none left, the collection's last. A tap opens the collection's page (`/offers`, `/new`, `/best`, the category). |
| BL-13 | **An empty collection** (an offer that ended, no sales in 30 days). | The place shows the next of On sale, Just in, Best sellers that no other place in the section shows, so a tile or banner never goes blank. |
| BL-14 | **Tiles with the seller's own slides.** | The tiles stay and do not rotate with the slides. |
| BL-15 | **A layout that no longer fits** (Big + two picked, then a banner removed). | The number's own layout until it fits again; the pick is kept. |
| BL-16 | **The bar's timing.** | **Four seconds** a pair, sliding up. Paused while hovered or focused; with reduced motion the pair changes without sliding. Every item is in the page for screen readers; only one pair shows. |
| BL-17 | **The bar's height.** | Every pair sits in one grid cell, so the bar keeps its tallest pair's height and nothing below it jumps; an item's parts never break inside ("ঢাকার বাইরে সর্বোচ্চ ৳১৩০" stays whole), so a long pair wraps between items. |
| BL-18 | **The seller's own line.** | Up to **40 characters** each (the old single line held 120; a pair has to fit a phone). A saved draft's old line becomes the first own item (only staging holds any; how one longer than 40 is kept is settled at the build). |
| BL-19 | **The header on a phone with four icons.** | Search, order tracking, account and cart; a centred logo (Royal, Studio) centres in the room between the menu and the icons, so nothing overlaps. |
| BL-20 | **Fixes the sketch names.** | The auto slide (the tiles' design) takes the tiles' dark shade and white words on every theme (Soft, Fresh and Bold had none, leaving words on a bare photo), its button is the light one, and its discount badge no longer stretches across a computer's slide. |

**The owner's fixes on staging (2026-11-19):**
- **The bar on a phone** (BL-17 changed): below 640 pixels the items turn one at a time, each on one centered line
  ending in "…" if it is still too long; a wider screen keeps the pairs.
- **A banner's words** set its height below the computer layout when they need more room, and its title shrinks with a
  narrow screen, so its button never falls past the bottom edge.
- **The trust strip** sits centered: three items (one turned off) leave no empty place at one end.
- **A list page's "In stock only"** sits on the title's line; Sort, where the page has it, stays below the chips.
- **The footer's contact column** names the shop's WhatsApp and Facebook page, when it has them, beside the round icons.

**Named deviations from the sketch, as built:**
- **The delivery line names the shop's own zones** ("ঢাকা সিটির ভেতরে ডেলিভারি সর্বোচ্চ ৳70 · ঢাকা সিটির বাইরে সর্বোচ্চ
  ৳130"), not "ঢাকায় ... ঢাকার বাইরে": a shop's home area is not always Dhaka, and DLV-01 already names the home and
  fallback zones after it (or the seller renames them). The highest of the other zones is "outside". With a charge per
  kilo (RAT-14), each part says where it starts ("৳70 থেকে"), since "up to" would be wrong. /v1/shop gains each zone's
  `kind` and `extraDeliveryChargePerKg` for it; the sketch now says the same. Taka amounts are in Western digits, as the
  storefront writes every amount.
- **The editor shows each collection by its icon and line** ("On sale · Every discounted product"), and the bar's
  automatic items by their names ("Delivery charges"), where the sketch draws a product's photo and the live words:
  the editor reads none of the shop's product lists for them, and the live preview beside it shows the real thing.
- **The bar's pairs wrap only between items** (`<wbr>` after each dot): the sketch's first pair had no break point and
  ran off a phone's edge.
- **The auto hero's button is the light one**, and its slide and tiles keep their words on a dark shade on every theme
  (BL-20).

**Build:** after the design cards PR merges (it adds the shared handle the section rows reuse; its drag logic becomes one
hook for both screens). One PR from main: validators (hero `slides` source and `tiles`, banners `layout` and auto
places, the announcement's item list with a read-time upgrade of saved drafts), the storefront (the rotating bar that
leaves on scroll, the header's tracking link, the hero's rotating slide and tiles, the banner layouts) and the dashboard
(the handle, the hero, banners and bar sheets, the place picker).

## 7. Phones and wide screens, beside Bonik AI

The owner, 2026-11-19, on staging at 320px beside a Bonik AI shop: "the brand name, and the banner button also. the
first banner is bigger in mobile device ... any one can look at it at a glance. And there is a clear noticable distance
between top category section and banner section. look at the screen when we click hamburger icon"; then, on the hero's
sheet: "when seller choose first two layout ... they take full width in larger device it does not looks good".
Sketched (the phone rules, `v-menu`) and approved the same day.

| # | Decision | Decided |
|---|---|---|
| BL-21 | **The hero on a phone.** | Every design is a compact card: rounded, 16px from the edges and 16px under the category chips, about as tall as it is wide, its words on the photo, a smaller headline and button. A split hero's photo fills the card. |
| BL-22 | **The hero on a computer.** | The photo-and-words and full-photo designs sit inside the page's width (1240px, 32px sides, 16px under the header), rounded, as the slide-and-tiles one does; never edge to edge. |
| BL-23 | **The shop's name on a phone.** | Menu, the mark, the name on one line cut with an ellipsis, then the icons; a logo picture shrinks to fit. A centred header (Royal, Studio) starts after the menu on a phone. |
| BL-24 | **The menu.** | On a phone the menu opens a drawer: the shop's name and ✕; All products, Offers; each category with its count; Track your order, My account, Chat on WhatsApp (when the shop gave a number); the language. Escape or the scrim closes it. It is drawn into the page's frame, since the header is a container that would hold a fixed panel inside its own box. |
| BL-25 | **The bar on a small phone.** | ~~Under 360px one item at a time.~~ **Superseded the same day by the owner's staging fix under BL-17 (#398): below 640px one item at a time, each on one line, a long one ending in "…"; pairs from 640px.** |
| BL-26 | **Checkout, as SB-17 says** (the owner, 2026-11-19: "check why this route is inconsistent with theme. does it keep old ui/ux"). | It did: checkout was still built on the plain shell, with the old header and footer and the brand's colours, not the theme's (2b gave the theme's header and footer to every page through ShopShell, and checkout was missed). Checkout now wears the theme's header (its way back leads to the cart), footer and tokens; it keeps its own "orders paused" notice, so the shell doesn't repeat it. The order's confirmation keeps its short header and takes the theme's colours and fonts. A product's landing page (`/l/...`) stays as built: its own short page for ads. |

**BL-23, finished later** (the owner on staging, 2026-11-19: "YES, YOU SHOULD HANDLE LONG SHOP SUCH WAY"; shipped with
OFFERS-PLAN PR 2): the name's ellipsis never showed. The header's logo link kept its full width, so a long name pushed
the search, account and cart icons off a narrow phone. The link may now shrink, the mark keeps its size, and the name
ends in "…" before the icons on every theme. A design-suite test pins it at 320px.

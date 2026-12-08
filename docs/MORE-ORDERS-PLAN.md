# আরও অর্ডার: help sellers get more orders (cut by the owner, built)

**Purpose.** The owner, 2026-12-01:
- "here i want to help seller brings more order anyway thats my selling point";
- "now our next pr solve this question: bring more orders for sellers by any means".

A seller stays with Lytro when Lytro visibly brings them orders. This plan is ONE PR with five parts:

| # | Part | How it brings orders |
|---|---|---|
| MO-1 | AddToCart event + better matching | Facebook's ads learn from every step and credit more orders to the ads that brought them |
| MO-2 | Real-buyer signals (confirmed, delivered) | Facebook finds people who actually take delivery, not fake orderers (COD) |
| MO-3 | "অ্যাড রেডি?" checklist | The seller knows their ad setup works before spending money |
| MO-4 | Incomplete orders | Shoppers who typed a phone but left become calls, then orders |
| MO-5 | New-order alerts that reach the seller | No order sits unseen. Today the "নতুন অর্ডার" SMS is off and 0 shops have push |
| MO-6 | The funnel, from visit to order (PR 2, 2026-12-07) | The seller sees where shoppers stop: visits, the order form, a phone given, confirm, orders |

**Status:**
- MO-1 to MO-3 were DECIDED by the owner on 2026-12-01 ("yes. all of the three").
- MO-4 and MO-5 are the owner's own asks of the same day. Their details below are my recommendations, awaiting the owner.
- **Dropped the same day:** the order "from an ad" chip, filter and Home card ("i think it is not a value added by lytro for seller"). No order columns are added for it.
- **PR 2 (the owner, 2026-12-07: "start the sketch for PR 2"):** MO-4 comes back, redrawn on today's built screens, with MO-6, the funnel. Sketch on branch docs/incomplete-orders. The owner answered its six questions the same day ("PR 2 decisions" at the end).
- **PR 2 BUILT (2026-12-07), sketch and code in one PR on docs/incomplete-orders; not merged, not deployed.** See "PR 2 as built" at the end: migration `0169_incomplete_orders`, privacy version `2026-12-05`.

### THE CUT THAT WAS BUILT (the owner, 2026-12-01)

The owner: "i need add to cart, real buyer signals, we need the order sms arrival switch on for now. other sms remain off.
we will build app, so there is notification already", then three answers and "yes" to the event list below.

**Built in this PR:**
1. **The shop's Meta Pixel on every page of the shop** (the frame loads it, after the page is idle; never in the design
   preview; nothing loads for a shop with no Pixel ID). Standard events, every item by the variant ID the catalog feed
   lists, every amount in taka:

   | Event | When | Also from the server (same event ID) |
   |---|---|---|
   | PageView | every page, and each page opened within the shop | |
   | ViewContent | a product's page in the shop, or its landing link | |
   | Search | a search, with the products it found (`content_type: product_group`) | |
   | AddToCart | "কার্টে যোগ" (`contents` with each quantity) | yes |
   | CustomizeProduct | a design, colour or size picked, once a page | |
   | InitiateCheckout | the checkout opened, or a product's order form started (`num_items`) | yes |
   | AddPaymentInfo | an order with an advance, on its way to the payment page | |
   | Purchase | an order placed (an advance-paid one once its payment is verified, as before) | yes (already) |
   | Contact | a tap on the shop's phone, WhatsApp or Messenger link | |
   | CompleteRegistration | a shopper's account made | |

   Not sent, nothing in a shop triggers them: AddToWishlist, Lead, Donate, FindLocation, Schedule, SubmitApplication,
   StartTrial, Subscribe.
2. **MO-2 real-buyer signals, with NO switch** (the owner's answer): `OrderConfirmed`, `OrderDelivered` (a whole delivery;
   never for a return or a partial one), `OrderCancelled`, server only, `event_id` `<news>-<trackingId>`, at most once per
   order and news, whenever the shop has a Conversions API token. Only an order a shopper placed while the shop sent
   server events tells of its news; a seller's own order tells nothing. An event held in the queue past Meta's 7 days is
   let go with the reason logged. `action_source: website`.
3. **Matching on every shop server event:** Meta's `_fbp`/`_fbc` cookies, the shopper's address and browser, the page
   (without its query), the shopper's own mark (`lytro-visitor`) hashed as `external_id` (the browser Pixel is given the
   same hash), the country `bd` hashed; plus the hashed phone and district on an order's events. What an order's buyer is
   matched by is kept with the order (`control.meta_order_matches`), 45 days.
4. **Lytro's own events** (the owner's "yes"): a new custom event `ShopReady` -- a shop's first product a shopper can
   order (active, a photo, a price) -- once per shop, never for a shop Lytro made for its seller; and the hashed country
   `bd` on all of Lytro's server events.
5. **MO-5, cut:** the "নতুন অর্ডার" SMS is **on by default** (`SMS_EVENTS`); every other SMS stays off. Shops that never
   touched the setting get it; a shop that switched it off keeps it off. **Paid from the shop's balance, as every SMS**
   (the owner chose this over Lytro paying on Trial/Pilot): a shop at ৳0 gets it blocked, as today, until it tops up.
   "For now": the owner may turn the default back off once the seller app sends notifications.

**Later (kept in this plan and its sketch, not built):** MO-3 the "অ্যাড রেডি?" checklist; MO-4 incomplete orders; MO-5's
push prompt (the seller app brings notifications); orders the seller types in the dashboard sending signals.

**Boundaries "by any means" keeps** (the owner's earlier rule, real signals only):
- no fake reviews, sold counts, stock or urgency;
- no messages to shoppers who didn't agree. The only contact is the seller's own phone call, which the checkout tells the shopper about.

**Sketch:**
- `docs/brand/lytro-dashboard.html`, group "More orders (2026-12-01, sketch)": `mo-*` and `ar-*`;
- `docs/brand/lytro-storefront-builder.html`: `#mo-pp-phone`;
- PNGs in `Desktop/Lytro screenshots/ads-ready/`.

The build followed the owner's cut above; it needs no new screens, so no sketch round.

## What exists today (read from the code, origin/main 82201b5a)

| Piece | Where | State |
|---|---|---|
| Meta Pixel ID and Conversions API token per shop | `tenant.ad_tracking_settings`, Settings → Facebook ও Meta (`views/settings/meta.tsx`) | built |
| Browser events | `components/landing/meta-pixel.tsx` (PageView, ViewContent), `components/product/one-page-view.tsx` (InitiateCheckout, Purchase with `eventID`) | built |
| Server events (CAPI) | `public-api/services/meta-purchase-event.ts` + `meta-purchase-sender.ts`: Purchase only, with the hashed phone and city; **no `fbp`/`fbc`, IP or browser** | gap |
| Send status | server log only | gap |
| Test events | `graph-meta-conversions.ts` accepts `testEventCode` | ready |
| AddToCart | the cart button sends nothing | gap |
| New-order SMS to the owner | `SmsEvent.NewOrderAlert`, template "নতুন অর্ডার {order_number}, মোট ৳{amount}।", **`on: false` by default**, charged from the shop's balance at the SMS rate (production: **৳0.55 per 67-character part**; this SMS is 1 part), refused when the balance can't pay | gap |
| Push | dashboard web push and the browser's permission flow (`p37-push-ask`); 0 subscriptions on production (2026-11-30) | built, unused |
| Abandoned checkouts | nothing is kept | gap |
| Turnstile on the shop's checkout | none found in `apps/storefront` | |

## MO-1 AddToCart, with better matching (decided)

- When a shopper taps "কার্টে যোগ" (the one product page, `/p/` and `/l/`, and any other add-to-cart point), the browser sends the Pixel `AddToCart` event with:
  - `content_ids` (variant IDs, as the catalog feed lists them), `content_type: product`, `value`, `currency: BDT`;
  - an `eventID`.
- The storefront also makes a fire-and-forget call to the API, which sends the CAPI `AddToCart` with the **same `event_id`**, so Facebook counts it once. The call never delays the cart.
- **Every server event** (AddToCart, Purchase, MO-2) gains:
  - `fbp`/`fbc` from Meta's cookies, reusing `platform-ads/services/ad-visit-reader.ts` moved to the shared Meta module;
  - `client_ip_address` and `client_user_agent` from the shopper's request.
- Cases:
  - No Pixel: nothing is sent.
  - Pixel without a token: the browser event only.
  - Page cache: events fire in the browser after load, and the cache already ignores `fbclid`.
  - A blocked pixel: the server event still goes.
  - Orders paused (operator-created shops): no cart, no event.
  - The API call is rate limited like public calls and counts toward the allowance (see open question 3).

## MO-2 Real-buyer signals (decided)

- Seller confirms the order → CAPI custom event `OrderConfirmed`.
- Order delivered (courier news or marked by hand) → `OrderDelivered`.
- Cancelled → `OrderCancelled` (reporting only).
- Every event carries the same hashed user data as Purchase (plus MO-1's `fbp`/`fbc`, kept from the order), `value` = the order total, `currency: BDT`, and the variant `content_ids`.
- `event_id` = `<kind>-<trackingId>`: at most once per order per kind.
- A switch on the Facebook ও Meta page (the checklist row), **ON by default when a CAPI token is set**.
- The seller makes a custom conversion on `OrderDelivered` in Events Manager to optimise or report on real buyers. Tutorial 05 gets a follow-up.
- Cases:
  - **Meta's 7-day rule:** an event may be at most 7 days old when sent. Events go the moment the status changes, so a delivery 10 days after the order still goes. Only an event stuck in the queue for more than 7 days (an outage) is skipped, with the reason logged.
  - **Dashboard-placed orders:** no browser visit; see open question 2.
  - **Cancelled after confirmed:** both events go. CAPI can't retract.
  - **Returned:** no `OrderDelivered`.
  - **Pay-as-you-go:** no fee.
  - **Token removed or plan lacks ad tracking:** nothing is sent, and the switch is greyed out with the reason.
  - **Failures:** the Purchase sender's circuit and retry, with the result stored for MO-3.

## MO-3 "অ্যাড রেডি?" checklist (decided)

A card at the top of Settings → Facebook ও Meta (`ar-meta-ready`). Today's three cards are unchanged.

| Row | Ticked when | Otherwise |
|---|---|---|
| পিক্সেল যুক্ত আছে | Pixel ID saved | "পিক্সেল আইডি দেওয়া নেই" |
| সার্ভার থেকেও খবর যাচ্ছে | token saved and the last server event accepted ("শেষ পাঠানো: …") | no token: "সার্ভার ইভেন্ট বন্ধ" + why. Refused: a red row with Meta's reason in plain Bangla (`ar-meta-error`) |
| টেস্ট করে দেখুন | the last test arrived | "টেস্ট পাঠান" → paste the Test Event Code → result (`ar-meta-test`) |
| ফেসবুক প্রোডাক্ট ক্যাটালগ পড়ছে | Facebook's crawler fetched the feed | "ফেসবুক এখনো ক্যাটালগ পড়েনি" + where to put the link |
| কনফার্ম আর ডেলিভারির খবর ফেসবুকে যাচ্ছে | MO-2 on and accepted (this month's counts) | waits for server events |

- Header chip: "৫টার মধ্যে ৫টা ঠিক" (green), "N টা ঠিক" (amber) or "১টা সমস্যা" (red). A link to Tutorial 05.
- Stored per shop (new nullable columns):
  - the last accepted event's time;
  - the last refusal's time and code with a sanitized short message (never the token, never shopper data);
  - the last test's time and result;
  - the feed's last fetch by Facebook's crawler (`facebookexternalhit`, `meta-externalagent`, `facebookcatalog`).

## MO-4 অসম্পূর্ণ অর্ডার (incomplete orders), refreshed for PR 2 (sketch 2026-12-07)

**Why now.** The owner, 2026-12-07: "start the sketch for PR 2". On 5 Dec Nayvella boosted his order link and got 442
visits from 284 people, then 0 orders. Not one order attempt reached the server, so nobody can tell who almost bought.
The 2026-12-01 design is kept, redrawn on today's BUILT screens: batch 4, the tour, the no-phone sign-up, Facebook
connect.

**Where the sketch is:**
- `mo2-*` in `docs/brand/lytro-dashboard.html`: Orders and Home are drawn on the compare-paired `orders` and `home` screens.
- `mo2-landing` and `mo2-checkout` in `docs/brand/lytro-storefront.html`, on the compare-paired `oe-landing` and `oe-checkout`.
- `mo2-vc-shop` in `docs/brand/lytro-operator.html`.
- PNGs: `Desktop/Lytro screenshots/incomplete-orders/` 01–13 and 15–17. 14, the push, was dropped with the push.
- The 2026-12-01 `mo-*` screens stay as history.

### What the shopper sees: nothing new (the owner, 2026-12-07)

- **No note on the order form or the checkout.** The owner doesn't want shoppers told.
  - `mo2-landing` and `mo2-checkout` are today's built forms, unchanged.
  - Checkout keeps its existing "শপ এই নম্বরে কল করে অর্ডার কনফার্ম করবে" line, as built.
- **The disclosure is ONE low-key line in the privacy policy.** That makes a new privacy version, with notice as for any
  version (the Slice 9.8 rule).
  - bn: "অর্ডার ফর্মে দেওয়া তথ্য, যেমন ফোন নম্বর, অর্ডার শেষ না হলেও অর্ডারে সাহায্য করতে শপ সর্বোচ্চ ৭ দিন রাখতে পারে।"
  - en: "Details given on the order form, such as the phone number, may be kept by the shop for up to 7 days to help with
    the order, even if it isn't finished."
  - #473 added the 2026-12-04 version. The trust-first payments and ৳99-plan work may add terms or privacy versions too;
    whoever merges second takes the next version and date.

### What is kept: a draft

- **Starts** when the phone field holds a valid Bangladeshi mobile (11 digits, `01[3-9]`), a few seconds after typing
  stops.
- **Updated** when another field changes: name, delivery inside/outside, address, the lines.
- **Keeps:**
  - the phone, digits together;
  - the name, the delivery zone and the address, if typed;
  - the lines: product, design/variant, size, quantity, add-ons;
  - the page: product page, `/l/` link or checkout;
  - the visit's channel (Facebook, Messenger, WhatsApp, Google, direct…), from the visit counter's own signals;
  - whether confirm was tapped.
- **One draft per shopper visit,** updated in place. It is keyed by a random ID the browser keeps for the visit
  (sessionStorage).
- **Visible after 10 minutes.** A draft becomes "অসম্পূর্ণ", and visible to the seller, 10 minutes after its last change
  if no order followed. Before that, nobody sees it.
- **A real order from the same phone at the same shop deletes every draft with that phone,** this visit's included.
- **Kept 7 days** (decided, the owner 2026-12-07), then deleted by the nightly purge. "বাদ দিন" deletes it at once.

### What the seller sees

- **Orders** (`mo2-orders`): a chip "অসম্পূর্ণ N" right after "কনফার্ম বাকি"; both need the seller now.
- **The list** (`mo2-incomplete`). Each row shows:
  - the phone in full;
  - the name, or "নাম দেননি";
  - the product line(s);
  - a channel tag and the page;
  - the total, how long ago, and an "অসম্পূর্ণ" tag.

  Above it: "ফোন নম্বর দিয়েছেন, কিন্তু অর্ডার শেষ করেননি। ফোন করলে অনেকেই অর্ডার দেন। 7 দিন পর নিজে থেকেই মুছে
  যায়।"
- **Empty** (`mo2-incomplete-none`): "এখন কোনো অসম্পূর্ণ অর্ডার নেই। কেউ ফোন নম্বর দিয়ে অর্ডার শেষ না করলে 10 মিনিট পর এখানে আসবে।"
- **One entry** (`mo2-one`) shows:
  - the product with its photo, and the total before delivery;
  - name, phone, delivery and address;
  - **"কোথায় থেমেছেন"**: "শুধু ফোন নম্বর দিয়েছেন" / "ফোন নম্বর আর ঠিকানা দিয়েছেন, কনফার্ম চাপেননি" / "কনফার্ম চেপেছিলেন, কিন্তু ঠিকানা দেননি";
  - **"কোথা থেকে এসেছেন"**: channel and page.

  Then:
  - **কল করুন**: a `tel:` link.
  - **WhatsApp**: `wa.me/88<phone>` with a short greeting the seller can edit, naming the shop and the product (decided).
  - **অর্ডার বানান**: a new order prefilled with the product, phone, name, delivery and address (`mo2-prefilled`,
    source dashboard). It is saved only when the seller taps create. Then the entry leaves the list (`mo2-made`).
  - **বাদ দিন**.

  A footnote reads "একই নম্বর থেকে আসল অর্ডার এলে এটা নিজেই সরে যায়।"
- **Home** (`mo2-home`): a row in **আজকের কাজ**, right under "অর্ডার কনফার্ম করার অপেক্ষায়": "3টি অসম্পূর্ণ অর্ডার: ফোন করলে অর্ডার হতে পারে". It shows only when there are any.
- **No push and no SMS** (the owner, 2026-12-07). The seller finds incomplete orders on Home and in Orders only.
- **Staff who may only see orders** (`mo2-one-staff`):
  - they see the list and the entry, and may call or WhatsApp;
  - "অর্ডার বানান" and "বাদ দিন" need the orders-manage permission. In their place: "অর্ডার বানাতে বা বাদ দিতে
    অর্ডার সামলানোর অনুমতি লাগবে। মালিককে বলুন।"
  - Staff without orders view see no chip and no Home row.

### Cases, with my reading

- **Bots and spam.** The checkout has no Turnstile, and none is added for this.
  - Rate limits on the draft call: per visitor 20 a minute, per IP 120 a minute, per shop 1,000 an hour.
  - At most 5 drafts per phone per shop per day.
  - Bot user agents (the visit counter's `isBotAgent`) never draft.
- **Never drafted:**
  - the seller's own preview (the preview cookie, sample products);
  - a browser carrying the team or member marker (the visit counter's own-visit rule) or a console-opened link marker;
  - the console's setup mode, orders paused, a paused or read-only shop, a closed storefront.
- **The shopper fixes a typo:** the same draft takes the newest valid number. Clearing the phone deletes the draft,
  because the shopper took it back.
- **The same phone in several visits or devices:** the list shows one row per phone per shop, the newest draft. The
  older ones stay behind it until the purge.
- **Same phone, another shop:** no effect; drafts are per shop.
- **A cart checkout with several lines:** all lines are kept. The row says "চেকআউট · 2টা প্রোডাক্ট".
- **A product deleted or out of stock since:** the entry still shows it. "অর্ডার বানান" follows today's order rules;
  orders beyond stock are allowed.
- **Phone masking by plan.** Trial, the ৳99 Basic plan (`docs/PREPAID-PLAN.md`, branch docs/prepaid-plan), Starter,
  Growth, Pro and Pilot all show the full phone, exactly like an order's phone.
  - Pay-as-you-go fair use (#434), the only masking, is switched off on production and stays dormant under the Basic
    plan, so nothing is masked today.
  - If fair use were ever switched on, an incomplete entry's phone would follow the order rule: masked until unlocked,
    same fee (decided).
- **Measuring it:** an order made with "অর্ডার বানান" records the conversion (`converted_order_id` on the incomplete
  row). MO-6's console line counts it.
- **Language:** the seller's screens follow the seller's language; the shopper's note follows the shop's.

### Data, routes and checks the build will need

- **Table `tenant.incomplete_orders`**, an expand-only migration taking the next free number at build time (PR 1, the tour
  follow-ups, takes 0167). Row-level security by tenant, like the other tenant tables.
  - Columns:
    - `id`, `tenant_id`, `visit_key` (uuid, unique per tenant);
    - `phone` (11 digits), `name`, `zone`, `address`;
    - `lines` (jsonb, at most 20 lines), `page_kind`, `channel`, `confirm_tapped`;
    - `created_at`, `updated_at`, `dismissed_at`, `converted_order_id`.
  - Indexes on (`tenant_id`, `phone`) and (`tenant_id`, `updated_at`).
  - "Visible" means `updated_at` more than 10 minutes ago, not dismissed and not converted.
- **Storefront:** `POST /api/draft` on the shop's own host (no-store, like `/api/visit`). It calls
  **`POST /api/v1/public/order-drafts`**, the storefront vouching for the visitor as the visit beacon does. It always
  answers 204 and never holds the form.
- **Dashboard routes:**
  - `GET /orders/incomplete` (orders:read, cursor);
  - `GET /orders/incomplete/:id` (orders:read);
  - `DELETE /orders/incomplete/:id` (orders:manage);
  - the existing `POST /orders` takes an optional `fromIncompleteId` (orders:manage), which removes the entry and
    records the conversion;
  - `GET /home` adds `incompleteCount`.
- **Worker:** the nightly purge (7 days) only. There is no push tick.
- **SEC-02:**
  - every `:id` route goes in `apps/server/test/isolation/registry.ts` and the isolation.spec list;
  - the previous-release walk's ID targets get a seeded incomplete row (#473's CI failed on a missing target);
  - another shop's or an unknown ID gets 404;
  - the public draft route is scoped by the shop key AND the visit key, so a key from shop A can never touch shop B's
    draft.
- **Validators:** every new request field (`visitKey`, `lines`, `pageKind`, `channel`, `confirmTapped`,
  `fromIncompleteId`, `zone`) gets a FIELD_LABELS entry, null where nobody types it. Every string gets a longest length
  (SEC-12). Both checks failed #471's CI.
## MO-5 New-order alerts that reach the seller

- **The "নতুন অর্ডার" SMS is ON by default** for every shop, new and existing.
  - It goes to the shop's own phone for every shopper order, never for orders the seller made in the dashboard (as today).
  - A seller can still switch it off on the SMS page (`mo-sms`, with the note).
  - Existing shops that switched it off themselves keep it off. Only the default changes; see open question 5.
- **Lytro pays for this SMS while a shop is on Trial or Pilot:** ৳0.55 per order today (1 part).
  - Example: 30 shops × 5 orders a day = ৳82.50 a day, about ৳2,500 a month.
  - It is not charged to the shop's balance, so a ৳0 trial balance doesn't block it.
  - On paid plans it is charged as today.
  - Shown as Lytro's own cost in the operator reports.
- **Push permission at the right moment:**
  - **On the first order** (`mo-alerts-ask`): "প্রথম অর্ডার এসেছে! … নোটিফিকেশন চালু করুন" → the browser's own prompt (`p37-push-ask`) → "পরে". Asked once per person per device.
  - **After the first product is saved:** the onboarding branch (`docs/onboarding-ease`, `oe-saved`) already puts the install-the-app push there ("অর্ডার এলে সাথে…"). This plan does NOT add a second prompt there; it relies on that one.

## MO-6 The funnel: from visit to order (new, PR 2 sketch 2026-12-07)

**Why.** On Nayvella's 5 Dec, 284 people came and nobody ordered, and nothing could tell where they stopped. The visit
counter (#463) knows visits; nothing knows the steps after.

**The steps,** counted per shop per day as **people**, each person once a day:
1. **শপে এসেছেন:** the visit counter's people, unchanged.
2. **অর্ডার ফর্ম খুলেছেন:** the order form came half into view, or "অর্ডার করুন" was tapped. On the checkout, the page opened.
3. **ফোন নম্বর দিয়েছেন:** a valid number typed, the moment MO-4's draft starts.
4. **কনফার্ম চেপেছেন:** the confirm button tapped, whether or not the order went through.
5. **অর্ডার হয়েছে:** shopper orders placed that day (storefront, landing and checkout sources). These are read from the
   orders at read time, never counted in the browser.

**How it counts: the visit counter's way, with no database write per event.**
- The storefront's existing beacon (`/api/visit`) carries `step: form | phone | confirm`.
- The API adds the visitor to that day's Redis HyperLogLog for that step (PFADD, with the same salted visitor hash as
  people).
- The hourly flush writes new columns on `control.shop_visit_days`: `form_people`, `phone_people`, `confirm_people`
  (int, default 0, expand-only).
- **Same exclusions as visits:** bots, the Lytro team, the shop's own people (the member marker), console-opened links,
  and the seller's preview.
- Today's numbers are read live from Redis, as the console's visits are now.

**What the seller sees** (`mo2-home`, `mo2-home-phones`, `mo2-home-today`, `mo2-home-none`): a Home card right after the
আজ figures, before এখন.
- **"গত 7 দিন: শপে আসা থেকে অর্ডার"**, with an আজ / 7 দিন switch.
- **The five steps,** each with a bar and a count.
- **"বেশিরভাগ এসেছেন ফেসবুক থেকে"**: the top channel.
- **At most one hint:**
  - visits ≥ 20 and the form under 10% of visits: "অনেকে এসেছেন, কিন্তু খুব কম জন অর্ডার ফর্ম পর্যন্ত গেছেন। ছবি, দাম আর ডেলিভারি চার্জ পরিষ্কার কি না দেখুন; অ্যাড ঠিক ক্রেতাদের কাছে যাচ্ছে কি না দেখুন।"
  - phones ≥ 3 and orders under half the phones: "N জন ফোন নম্বর দিয়েও অর্ডার শেষ করেননি। অসম্পূর্ণ অর্ডারে গিয়ে তাঁদের ফোন করুন।", with a link to the list;
  - otherwise, no hint.
- **Nobody in 7 days:** "গত 7 দিনে এখনো কেউ আপনার শপে আসেনি", with "লিংক শেয়ার করুন". This is VC-11's card, no longer LATER.
- **Foot:** "একজন দিনে একবারই গোনা হন। আপনার আর আপনার স্টাফের নিজের দেখা গোনা হয় না।"
- **Who sees it:** the owner, and staff with orders view.
- **This is the seller's first visits number.** The `vc-home` card marked LATER becomes this card.

**Per-product funnel: not in this PR** (decided, the owner 2026-12-07). Step counts per product need a HyperLogLog per product per
step, and at today's volumes they would be noise. The console already lists the most-viewed products.

**Console** (`mo2-vc-shop`): the shop page's Visits card gains "শপে আসা থেকে অর্ডার · শেষ ১৪ দিন", with the same five
rows, and "এখন অসম্পূর্ণ অর্ডার: N · তালিকা থেকে অর্ডার বানানো হয়েছে: M". The Shops list is unchanged.

**Data and routes:**
- The visit beacon's body gains `step`: a bounded enum, with a null FIELD_LABELS entry.
- The public visits route accepts it, so **no new route** and no new SEC-02 entry.
- `GET /home` gains `funnel { today, week }`.
- The console's `GET /operator/tenants/:id/visits` gains the step columns.

**Tests:**
- **storefront e2e:** each step beacons once per visit, and nothing comes from the seller's own browser or the preview;
- **server e2e:** each step counts once per person per day and is flushed into its column; marked browsers are excluded;
- **MO-4:** drafts (10 minutes, phone-match removal, purge), rate limits, isolation, conversion;
- dashboard e2e plus compare pairs for every `mo2-*` screen;
- console compare for `mo2-vc-shop`;
- break checks.
## Data and rollout

- **One migration, expand-only:**
  - columns on `tenant.ad_tracking_settings` (MO-2 switch, MO-3 status);
  - the feed's last Meta fetch;
  - a new `incomplete_orders` table (MO-4);
  - the SMS default flip (MO-5) as a data change for shops that never changed it.
  - No new values in enums the live version reads.
- **Overlaps:**
  - The **operator-created shops** build (`feat/operator-created-shops`) edits `one-page-view.tsx` and checkout (orders paused). Build after it merges, and respect "orders paused" in MO-1 and MO-4.
  - The **onboarding** branch changes the order form to one "ডেলিভারি ঠিকানা" box. MO-4's draft takes whatever address fields exist. The phone note is drawn on today's built form and must follow the new form if it lands first.
  - **Bulk add** sketch: menu-line conflict only.
- **Tests:**
  - unit tests for the event builders, the draft rules (valid phone, 10 minutes, phone-match removal, 7 days) and the SMS payer;
  - server e2e: AddToCart CAPI, signals once per kind, switch off, the 7-day queue rule, status stored, a test event with `test_event_code`, feed fetch recorded, drafts and their rate limits and isolation, Lytro paying the trial SMS;
  - storefront e2e: the AddToCart pixel + API call, a draft after a valid phone, none for an invalid phone, the note shown;
  - dashboard e2e for every `mo-*` and `ar-*` state, plus compare.spec pairs;
  - break checks.

## Open questions (with recommendations)

1. `action_source` for MO-2 events: `website` (with the order page URL) or `system_generated`? **Recommend:** check in Events Manager during the build which one Meta accepts for custom conversions used in website campaigns. Default `website`.
2. Orders placed in the dashboard: send MO-2 signals for them too, matched by the hashed phone? **Recommend:** yes, but later, behind its own switch.
3. Should the AddToCart server call count toward the shop's request allowance? **Recommend:** yes, like other public calls.
4. Pay-as-you-go fair use and incomplete orders: is revealing an incomplete order's phone the same paid unlock as an order's? **Recommend:** yes, the same rule and fee, charged only when the seller taps to reveal.
5. Flip the new-order SMS on for existing shops that never touched the setting, as well as new shops? **Recommend:** yes, for all shops that never changed it, with a notice-board post.
6. The note's wording: "অর্ডার শেষ না হলে শপ আপনাকে ফোন করতে পারে।" Approve or change.
7. Incomplete-order push: at most one an hour per shop, no SMS. **Recommend:** as written.

Questions 4, 6 and 7 above were MO-4's in 2026-12-01; PR 2's decisions below replace them.

## PR 2 decisions (the owner, 2026-12-07)

1. **Incomplete orders are kept 7 days,** then purged.
2. **No note on the shopper's order form or checkout.** One low-key line goes in the privacy policy instead (bn and en above, a new privacy version).
3. **No push** (and no SMS) for incomplete orders. Only the Home row and the Orders list.
4. **No per-product funnel now.**
5. **The full phone on every plan,** like an order's phone.
6. **WhatsApp opens with an editable ready greeting** naming the shop and the product.

**Queue:** the build started 2026-12-07, after PR 1 (the tour follow-ups) merged.

## PR 2 as built (2026-12-07)

- **Migration `0169_incomplete_orders`** (expand only): `tenant.incomplete_orders`, row-level secured like every tenant table, one row per visit; and `form_people`, `phone_people`, `confirm_people` on `control.shop_visit_days`. Numbered after #475's 0168: whichever merges second renumbers.
- **Privacy version `2026-12-05`:** the one line, bn and en, under "Your customers' information". No note on the form or checkout.
- **The draft:** the storefront sends `POST /v1/shop/order-drafts` 2.5 s after typing rests, and only from the first valid phone. Never in a sample preview, a shop in setup mode, orders paused, or a browser the shop's own team marked. Limits: 20 a minute per shopper, 120 a minute per address, 1,000 an hour per shop, 5 drafts a day per phone.
- **The list:** one per phone, after 10 minutes without an order, kept 7 days, then the daily purge at 04:55 Dhaka. An order placed from the same phone settles it inside the order's own transaction. Make the order sends `fromIncompleteId`, which settles that one too and counts it as made from the list. Dismiss removes all of that phone's.
- **Who:** `orders:read` sees the list, the Home row and the funnel. `orders:manage` makes the order or dismisses it.
- **The funnel:** HyperLogLog people per step (form, phone, confirm), like the visit counter, flushed hourly into the new columns. Orders are read from the orders table (shopper orders from the storefront and landing pages).
- **Console:** the shop's Visits card adds the funnel over its 14 days and "Incomplete orders now: N · made into orders from the list: M".
- **No new audit action** (dismiss and make are not audited), so Activity needs no new words.

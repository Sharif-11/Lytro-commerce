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

**Status:**
- MO-1 to MO-3 were DECIDED by the owner on 2026-12-01 ("yes. all of the three").
- MO-4 and MO-5 are the owner's own asks of the same day. Their details below are my recommendations, awaiting the owner.
- **Dropped the same day:** the order "from an ad" chip, filter and Home card ("i think it is not a value added by lytro for seller"). No order columns are added for it.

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

## MO-4 অসম্পূর্ণ অর্ডার (incomplete orders)

**What the shopper sees** (`#mo-pp-phone`): under the phone field on the shop's order form, an honest note:
- "অর্ডার শেষ না হলে শপ আপনাকে ফোন করতে পারে।";
- the owner approves the wording;
- the privacy policy gets a matching line, and per the terms rule (Slice 9.8) that's a new version with notice.

**What is kept:**
- When the phone field holds a **valid Bangladeshi mobile number** (11 digits from 01), the storefront saves a draft a few seconds after typing stops, and again when other fields change:
  - the phone (digits together);
  - the name and address if typed;
  - the lines (product, design, size, quantity);
  - the page (product page, `/l/` link or checkout).
- One draft per shopper visit, updated in place, keyed by a random ID kept in the browser for the visit.
- **A draft becomes "incomplete" after 10 minutes without an order.** Before that, the seller doesn't see it.
- A real order from the **same phone at the same shop** deletes every draft with that phone, including the draft of the same visit.
- **Kept 7 days**, then deleted by a nightly job. "বাদ দিন" deletes it at once.

**What the seller sees:**
- **Orders:** a chip "অসম্পূর্ণ N" beside the status chips (`mo-incomplete`). Each row shows:
  - the phone (full, digits together);
  - the name or "নাম দেননি";
  - the product, design and size;
  - the total, how long ago, and an "অসম্পূর্ণ" tag.
- **One entry** (`mo-incomplete-one`): the product with photo, name, phone, address, where they stopped, then:
  - **"কল করুন"** (a tel: link);
  - **"অর্ডার বানান"**, which opens a new order prefilled with the product, phone, name and address (`mo-order-prefilled`, source: dashboard, saved only when the seller taps create);
  - **"বাদ দিন"**.
- **Home** (`mo-home`): "৩টা অসম্পূর্ণ অর্ডার", shown only when there are any. It opens the list.
- **Push:** at most one per hour per shop ("২টা অসম্পূর্ণ অর্ডার: ফোন করলে অর্ডার হতে পারে"). **No SMS** (recommended).

**Cases:**
- **Bots and spam:**
  - rate limits per IP and per shop on the draft call;
  - only a valid mobile number starts a draft, one per visit, at most N drafts per phone per day;
  - the checkout has no Turnstile today, so none is added for this.
- **Pay-as-you-go fair use:** an order's phone is masked (017•••••567) until the seller unlocks it. Incomplete orders follow the same rule: the phone is masked, and "কল করুন" or "অর্ডার বানান" uses the same phone unlock. See open question 4. With the switch off, as on production today, nothing changes.
- **Orders paused** (operator-created shops) or **the shop paused:** no drafts are kept.
- **The shopper fixes a typo in the phone:** the same draft takes the newest valid number.
- **A shopper with several products in the cart:** all lines are kept.
- **A product deleted or out of stock since:** the entry still shows it. "অর্ডার বানান" follows the order rules (orders beyond stock are allowed).
- **Staff:**
  - seeing incomplete orders needs the orders-view permission;
  - "অর্ডার বানান" and "বাদ দিন" need the orders-manage permission;
  - the isolation registry and inventory get the new routes;
  - every request field gets a field-labels entry.
- **Data:** a new table, expand-only, with no new values in enums the live version reads.
- **Measuring it:** count the incomplete orders turned into orders through "অর্ডার বানান" (a small field on the order). This is shown later, not in this PR.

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

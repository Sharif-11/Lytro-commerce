# Ads ready: help sellers bring more orders from Facebook ads (sketch, awaiting the owner)

**Purpose.** The owner, 2026-12-01: "here i want to help seller brings more order anyway thats my selling point". Most of
a seller's orders come from Facebook ads ("most of the order comes from ad because organic order is difficult"). Lytro's
part is to make those ads work better: Facebook must see every step a shopper takes, must learn which orders were real,
and the seller must know their setup works.

**Scope: three changes, all DECIDED by the owner on 2026-12-01 ("yes. all of the three").** The order "from an ad" chip,
filter and Home card were proposed and DROPPED the same day ("i think it is not a value added by lytro for seller"). No
order columns are added for it.

Sketch: `ar-*` screens in `docs/brand/lytro-dashboard.html` (menu: after "Facebook and Meta"). The build follows only after
the owner approves the screens. PNGs: `Desktop/Lytro screenshots/ads-ready/`.

## What exists today (read from the code, origin/main 82201b5a)

| Piece | Where | State |
|---|---|---|
| Meta Pixel ID, Conversions API token per shop | `tenant.ad_tracking_settings`, Settings → Facebook ও Meta (`views/settings/meta.tsx`) | built |
| Browser events | `components/landing/meta-pixel.tsx` (PageView, ViewContent), `components/product/one-page-view.tsx` (InitiateCheckout, Purchase with `eventID = purchaseEventId`) | built |
| Server events (CAPI) | `public-api/services/meta-purchase-event.ts` + `meta-purchase-sender.ts`: **Purchase only** | built |
| CAPI user data | hashed phone (`ph`) and city (`ct`) only: **no `fbp`, `fbc`, client IP or browser** | gap |
| Send status | only written to the server log; nothing per shop the seller can see | gap |
| Test events | `graph-meta-conversions.ts` already accepts `testEventCode` | ready to use |
| Catalog feed | per-shop CSV link (`fdTitle`), no record of Facebook fetching it | gap |
| AddToCart | the cart button (`one-page-view.tsx` `addToCart`) sends **nothing** | gap |
| Shops set up on production (2026-12-01) | rodh-fashion: Pixel + CAPI; ladies-all-shop: Pixel only | |

## AR-1 AddToCart, with better matching (decided)

- When a shopper taps "কার্টে যোগ" anywhere it exists (the one product page, both `/p/` and `/l/`, and any other add-to-cart point found at build time), the browser sends the Pixel `AddToCart` event with `content_ids` (variant IDs, as the catalog feed lists them), `content_type: product`, `value`, `currency: BDT` and an `eventID`.
- The same moment, the storefront sends a small fire-and-forget call to the API, which sends the CAPI `AddToCart` with the **same `event_id`**, so Facebook counts it once. It is never awaited: a slow or failed call never delays the cart.
- **Every server event** (AddToCart, Purchase and the AR-3 signals) gains `fbp` and `fbc` from Meta's own cookies, plus `client_ip_address` and `client_user_agent` from the shopper's request, where they exist. Reuse the cookie reader that Lytro's own pixel already has (`platform-ads/services/ad-visit-reader.ts`), moved to the shared Meta module.
  - Purchase today sends only the hashed phone and city. Adding these raises Facebook's match quality, so more orders are credited to the ads that brought them.
- Cases:
  - No Pixel set: nothing is sent, as today.
  - Pixel set but no CAPI token: only the browser event.
  - A page served from the page cache: events are fired in the browser after load, so cached HTML is fine. The `_fbc` cookie comes from Meta's pixel script when the URL had `fbclid`. The page cache already ignores `fbclid` in its key, so no change there.
  - A double tap: one event per tap, as Facebook expects.
  - A shopper blocking the pixel: the server event still goes.
  - The API call is rate limited per shopper the same way public calls are. It counts toward the shop's request allowance like any public call. It is one small call per add-to-cart; see open question 3.

## AR-2 "অ্যাড রেডি?" checklist (decided)

A card at the top of Settings → Facebook ও Meta (`ar-meta-ready`), above today's three cards (unchanged). Five rows, each a green tick when it works:

| Row | Ticked when | Not ticked or problem |
|---|---|---|
| পিক্সেল যুক্ত আছে | a Pixel ID is saved | "পিক্সেল আইডি দেওয়া নেই" |
| সার্ভার থেকেও খবর যাচ্ছে | a CAPI token is saved **and** the last server event was accepted ("শেষ পাঠানো: …") | no token: "সার্ভার ইভেন্ট বন্ধ" plus why it matters. Refused: red row with Meta's reason in plain words, e.g. token expired → "নতুন টোকেন নিয়ে নিচে বসান" (`ar-meta-error`) |
| টেস্ট করে দেখুন | the last test reached Facebook | waits for server events. The button opens `ar-meta-test`: paste the Test Event Code from Events Manager → "টেস্ট পাঠান" → the result |
| ফেসবুক প্রোডাক্ট ক্যাটালগ পড়ছে | Facebook's crawler fetched the feed ("শেষবার পড়েছে: …") | "ফেসবুক এখনো ক্যাটালগ পড়েনি" + where to add the link |
| কনফার্ম আর ডেলিভারির খবর ফেসবুকে যাচ্ছে | AR-3 is on and its events are accepted (with this month's counts) | waits for server events |

- Header chip: "৫টার মধ্যে ৫টা ঠিক" (green), "N টা ঠিক" (amber) or "১টা সমস্যা" (red).
- A link to Tutorial 05 (Meta Pixel), opened in Lytro's in-app player.
- Stored per shop (new nullable columns, expand-only):
  - the last accepted event's time;
  - the last refusal's time and Meta's error code with a short sanitized message (never the token, never shopper data);
  - the last test's time and result;
  - the feed's last fetch by Facebook's crawler, from user agents `facebookexternalhit` / `meta-externalagent` / `facebookcatalog`.
- The error message is translated into plain Bangla for the common codes (expired or invalid token, wrong pixel, permissions). Any other code shows "ফেসবুক ইভেন্ট নেয়নি (কোড N)".
- Staff without the settings permission see the card read-only, as the page is today.

## AR-3 Real-buyer signals: confirmed and delivered orders to Facebook (decided)

- Why: in Bangladesh most orders are cash on delivery and many are fake or never received. A `Purchase` only says someone ordered. Telling Facebook which orders the seller **confirmed** and which were **delivered** lets the seller optimise and report on real buyers, so Facebook finds more people like them.
- When the seller confirms an order → CAPI custom event `OrderConfirmed`. When the order is delivered (courier news or marked by hand) → `OrderDelivered`. When it is cancelled → `OrderCancelled`, for reporting only.
- Same hashed user data as Purchase (plus AR-1's `fbp`/`fbc`, kept from the order), `value` = the order total, `currency: BDT`, the order's variant `content_ids`.
- `event_id` = `<kind>-<trackingId>`: sent at most once per order per kind. Confirm → un-confirm → confirm again does not send twice.
- **Switch** on the ad-tracking page (the checklist row's switch), **ON by default when a CAPI token is set**. Off sends nothing new.
- The seller then makes a custom conversion in Events Manager on `OrderDelivered` (or `OrderConfirmed`) and can optimise campaigns or report on it. This goes into Tutorial 05's follow-up.
- Cases:
  - **Meta's event-time rule:** an event may be at most 7 days old when it is sent. Events are sent the moment the status changes, with that moment as the event time, so a delivery 10 days after the order still goes. Only an event stuck in the queue for more than 7 days (an outage) is skipped, with the reason logged.
  - **Orders placed by the seller in the dashboard** (Messenger or phone orders): no browser visit, so no Purchase is sent today. Whether they get signals is open question 2.
  - **Cancelled after confirmed:** `OrderConfirmed` stays sent and `OrderCancelled` follows. Facebook sees both. Nothing is retracted; CAPI can't retract.
  - **A delivery returned (courier "returned"):** no `OrderDelivered`. If it was already sent, nothing is retracted.
  - **Pay-as-you-go:** no fee for these events.
  - **Plan without the ad-tracking feature, or token removed:** nothing is sent. The switch is greyed out with the reason.
  - **Failures:** the same circuit and retry as Purchase. The result goes to the AR-2 status columns.
  - **Privacy:** the same data Purchase already sends (hashed phone, city). The privacy policy already covers sending order events to Meta for shops that connect it; confirm at build time.

## Data and rollout

- Migration, expand-only:
  - nullable columns on `tenant.ad_tracking_settings`: `signals_on boolean default true`, the AR-2 status columns;
  - a nullable `last_meta_fetch_at` on the feed row;
  - a jobs table entry only if AR-3 needs one. Prefer the existing job queue the Purchase sender uses.
  - No new values in enums the live version reads.
- The AddToCart call is a new public route: isolation registry + inventory, a field-labels entry for every request field, rate limits.
- Overlaps:
  - The **operator-created shops** build (branch `feat/operator-created-shops`) edits `one-page-view.tsx` and checkout (orders paused). Build AR-1 after it merges, and the AddToCart button respects "orders paused" (no add to cart).
  - The **onboarding** session: no overlap found.
  - The **bulk add** sketch (`docs/bulk-add`): menu-line conflict only.
- Tests:
  - unit tests for the event builders (AddToCart, signals, user data with `fbp`/`fbc`);
  - server e2e: one signal per order per kind, switch off sends nothing, the 7-day queue rule, refused → status stored, test event uses `test_event_code`, feed fetch recorded;
  - storefront e2e: AddToCart fires the pixel with an `eventID` and calls the API once;
  - dashboard e2e: each checklist state (`ar-meta-ready`, `ar-meta-missing`, `ar-meta-error`, `ar-meta-test`) plus compare.spec pairs;
  - break checks.

## Open questions (with recommendations)

1. `action_source` for the AR-3 events: `system_generated` or `website`? **Recommend:** check in Events Manager during the build which one Meta accepts for custom conversions used in website campaigns. Default `website`, with the order page URL as `event_source_url`.
2. Orders placed by the seller in the dashboard: send AR-3 signals for them too (matched by the hashed phone)? **Recommend: yes, later**, as a separate switch. Not in the first build.
3. Should the AddToCart server call count toward the shop's request allowance? **Recommend:** yes, like other public calls (small).
4. Show a Home nudge ("আপনার অ্যাড সেটআপ অসম্পূর্ণ") when the checklist is not all green? **Recommend:** later, not in this build.

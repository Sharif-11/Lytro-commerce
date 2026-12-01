# Visit counter: does anyone open a shop's pages?

**The owner, 2026-12-01:** "i need to trace seller and whether customer visits the landing page for now". Later the same day:
- "do we do any db write";
- "What if we run the flush every hours only";
- "can it distinguish unique visit, i also visit my seller pages regularly".

Status: **plan + sketch, awaiting the owner.** Nothing is built.

## 1. Why

Lytro can't tell today whether anyone opens a shop's pages:
- `control.api_usage_daily` counts only API keys, not storefront traffic; even Rodh Fashion reads 0.
- The API's request log has the route but not the shop.
- The server's Cloudflare key may purge the cache but not read analytics.
- Storefront HTML is cached at Cloudflare and in the page cache (`EDGE_LIFETIMES.page`), so counting at render would miss most visits.

The owner needs, now, per shop: **does anybody visit, how many different people, from where, and did the seller share the link on Facebook?** And the owner's own visits, the Lytro team's, and the seller's must not be counted.

## 2. Decisions (recommended, awaiting the owner)

| ID | Decision |
| --- | --- |
| VC-1 | **Counting happens in the shopper's browser.** A tiny beacon (`navigator.sendBeacon`, falling back to `fetch` with `keepalive`) fires once per page view after the page has run. Because it runs in the browser, it counts cached pages too. It goes to a same-origin, never-cached path on the shop's host (for example `/_v`), which Caddy sends to the API. Same origin means no new CSP host. |
| VC-2 | **What it sends:** the page kind (home, product `/p/`, landing `/l/`, category, offers, search, other), the product ID when there is one, and the source. The shop comes from the host on the server; the browser never names it. |
| VC-3 | **Source is judged in the browser** from the referrer host and the landing URL: **Facebook** (facebook.com, fb.me, or an `fbclid` with no Messenger referrer), **Messenger** (messenger.com, m.me), **Instagram**, **WhatsApp** (wa.me, whatsapp.com), **Google**, **direct** (no referrer), **other**. Facebook's in-app browser often hides the referrer and only adds `fbclid`, so Facebook and Messenger can't always be told apart. They show apart when known, and as "Facebook" otherwise. |
| VC-4 | **Unique visitors.** A first-party random visitor ID cookie (365 days, no personal data). The server adds a daily-salted hash of it to the shop's **HyperLogLog for that Dhaka day**. "People in the last 7 days" (and 14) is the `PFCOUNT` of those days' sketches merged, so **someone who comes back on three days counts once, not three times**. Summing daily counts would count them three times. **No IP address, user agent or visitor ID is stored in the database**; only counts are. |
| VC-5 | **No database write per visit.** The beacon touches only Redis (already running). A worker job (pg-boss) **flushes every hour**, at 5 minutes past, into two new tables: daily rollups per shop (views by page kind and source, the day's uniques, the 7-day uniques ending that day, Facebook-crawler fetches, own visits, last visit time) and per-product views per day. Rows are kept for **90 days**. The migration only adds tables, and no enum gets a new value (old readers ignore it). Details in §3. |
| VC-6 | **Bots:** the beacon route drops known bot user agents (checked, never stored), and a page that never ran JavaScript never calls it. |
| VC-7 | **"Shared on Facebook" signal:** Facebook's link-preview crawler (`facebookexternalhit`, `facebookcatalog`) fetches a page when someone pastes its link into Facebook or Messenger. It runs no JavaScript, so the **storefront counts it at render** on HTML requests whose user agent is that crawler. **Limits, said plainly:** Cloudflare serves cached HTML to crawlers too, and Facebook keeps a link's preview for about 30 days, so a count means "shared at least this often", and a second share of the same link may not show. It's shown as **"ফেসবুকে শেয়ার হয়েছে"** when at least 1 fetch falls in the period. |
| VC-8 | **The team's and the seller's own visits are not counted**, by a marker the browser carries (§4). The Lytro team's visits are dropped entirely. A shop member's (owner or staff) visits to that shop are kept out of views and uniques, and are counted only in a separate "নিজের ভিজিট" number (open question 4). |
| VC-9 | **Rate limit:** at most 60 beacons a minute per visitor ID and per IP, counted in Redis under salted hashes that expire after 60 seconds, so both API containers share it; never in the database. Anything over is dropped silently. |
| VC-10 | **Console first** (the owner's need now). The **Shops list** gains columns for visits in the last 7 days, people in the last 7 days, Facebook shared and last visit, plus the chips "সব / ভিজিট আছে / ভিজিট নেই". **Each shop's page** gains a "ভিজিট" card showing: <ul><li>the last 14 days by day;</li><li>totals;</li><li>the period's orders beside its visits;</li><li>top products, sources and page kinds;</li><li>the Facebook-shared signal with its last time;</li><li>the seller's own visits.</li></ul> **Today's numbers are live**, read from Redis, so the hourly flush never makes the console stale. |
| VC-11 | **Seller Home card "এই সপ্তাহে আপনার শপ দেখেছে N জন": LATER.** It's sketched only (`vc-home`), and the owner decides whether and when. |
| VC-12 | **Custom domains** count the same way: the beacon is same-origin on any host the shop answers on. Not counting your own visits works differently there (§4). |

## 3. No database write per visit: Redis, the hourly flush, memory

The owner asked, "do we do any db write" per visit. **No.** A visit costs a few Redis commands; Postgres only sees the hourly flush.

**Per beacon, in one Redis pipeline:**
- `HINCRBY` on the shop's live counter hash, one field each for the page kind, the source and the total, plus `HSET` of the last visit time. A shop member's visit increments only an `own` field.
- `HINCRBY` on the shop's live product hash, when the page is a product.
- `PFADD` of the hashed visitor ID to the shop's HyperLogLog for the Dhaka day.
- `SADD` of the shop to the day's index set. The production Redis has `KEYS` switched off, so the flush finds shops through this set and never scans.
- The rate-limit `INCR` (VC-9).

**The flush (pg-boss, hourly at :05, Dhaka time):**
- **Which days:** it walks every day that still has an index set (a small `vc:days` set). The 00:05 run flushes **yesterday's last hour** and closes yesterday. A worker that was down catches up when it's back.
- **Counters:** for each shop in a day's index, it `RENAME`s the live hashes to a snapshot. Redis does this in one step, so visits arriving meanwhile start a fresh live hash and nothing is lost between read and clear. It then adds the snapshot to that day's row (`views = views + n`, one upsert), adds the product snapshot in one multi-row upsert, and deletes the snapshots after the commit. If the database write fails, the snapshot is kept and merged into the next run.
- **Uniques:** it writes the day's `PFCOUNT` and the 7-day merged `PFCOUNT` as absolute values, never lower than what's already stored (`GREATEST`), so a Redis restart can't shrink them.
- **Writes per flush:** about 2 statements per shop that had visits in that hour, in one transaction. For 100 shops, at most about 200 statements an hour, whatever the traffic.
- **A known edge:** a crash exactly between the commit and the snapshot delete would count that shop's hour twice. It's rare, and acceptable for a visit counter.

**Eviction and expiry.** I checked production Redis on 2026-12-01: `maxmemory` 256 MB, policy **`volatile-lru`**, 1.25 MB used, 0 keys evicted. Under `volatile-lru`, only keys with an expiry can be evicted. So:
- **The live counter and product hashes, their snapshots and the index sets have NO expiry until flushed**, so memory pressure can never evict counts waiting for the hourly flush. The flush deletes them once they're in Postgres.
- **The daily HyperLogLogs carry a 15-day expiry.** They're needed for the 7- and 14-day "people" merges, and the day's number is already in Postgres. If memory pressure evicted one, a multi-day "people" count would read a little low; it would never be lost or wrong upward.
- This is the one exception to "every key Lytro writes expires" (the comment in `deploy/compose.yml`). The comment will say so. If the worker were down for days, the unflushed keys would grow by only about 1 MB a day at 100 shops.
- No separate Redis is needed: the budget below is tiny. A separate DB number wouldn't change eviction anyway, since `maxmemory` is per instance.

**When Redis is down or restarts:**
- The beacon still answers 204, the count is dropped silently, and the page is never affected (best effort).
- Production Redis has no persistence, so **a Redis restart loses up to one hour of counts** (the unflushed hour) and resets the day's sketches. Uniques then keep their last flushed value. Acceptable; it reads "a little low", never wrong upward.

**The console reads** the Postgres rollups plus today's not-yet-flushed live hashes and `PFCOUNT`s from Redis. Today's numbers are therefore live to the second.

**Memory** (`REDIS_MAXMEMORY` is 256 MB on production, 64 MB on staging), per shop at any moment:

| Key | Typical shop | Very busy shop |
| --- | --- | --- |
| Live counter hash (about 18 small fields, listpack; holds at most an hour) | ~0.5 KB | ~0.5 KB |
| Live product hash (product ID → views, one hour) | ~2 KB (30 products) | ~15 KB (300 products) |
| Daily HyperLogLogs × 15 days (sparse while small; 12 KB at most each) | 15 × ~0.2 KB = ~3 KB | 15 × 12 KB = 180 KB |
| Index set entries | ~0.1 KB | ~0.1 KB |
| **Total** | **~6 KB** | **~200 KB** |

The rate-limit keys add about 100 B per visitor active in the last minute (1,000 at once ≈ 100 KB), and they're gone in 60 seconds.

- **100 shops:** about 0.6 MB typical. Even if 10 were very busy, about 2.5 MB: about 1% of 256 MB.
- **2,000 shops:** about 12 MB typical, plus about 20 MB for every 100 very busy shops. Still well inside 256 MB.
- Staging's 64 MB holds today's demo shops easily.

## 4. Not counting the team and the seller

The owner: "i also visit my seller pages regularly".

**On `*.lytro.app` shops**, two non-secret marker cookies are set on the parent domain `.lytro.app`. They're `HttpOnly`, `Secure` and `SameSite=Lax`, and last 365 days. The beacon route (on the shop's host, under `.lytro.app`) receives them:
- **`lytro_team=1`** is set when someone signs in to the **console** (admin.lytro.app). It's also refreshed whenever the console loads while signed in, so nobody has to sign in again after the release. With it, **the visit is not counted at all**.
- **`lytro_member=<list>`** is set when a seller or staff member signs in to the **dashboard** (app.lytro.app), and refreshed on load. The list holds a keyed hash (HMAC with a server secret) of each shop ID they belong to, owner or staff. If this shop's hash is in it, **the visit goes to the "own" field only**, not to views or uniques.
- **The markers carry no sign-in power.** Sessions stay host-only (`__Host-`) as today. Forging a marker only hides the forger's own visits from a count. Signing out leaves the markers in place (the person is still the team or the seller). A removed staff member's list updates at their next sign-in.

**Never counted at all:**
- the dashboard's shop preview (`/preview`);
- the operator's setup-mode pages;
- the storefront when it runs inside the dashboard or console.

**Links that open the shop** from the dashboard ("দোকানে দেখুন") and the console add a **one-time `?lt=` marker**. It's signed, says "team" or "member of this shop", and expires in 10 minutes. It is needed on custom domains, where `.lytro.app` cookies don't reach (for example lytronix.shop):
1. The page sends the marker once with its first beacon. The page then removes it from the address bar (`history.replaceState`), so a link the seller copies and posts doesn't carry it.
2. If the marker is valid and fresh, the server answers "self", and the page keeps `lytro_self` in `localStorage` for that origin.
3. Later beacons send it, and the server treats them as above.
4. A leaked link stops working after 10 minutes, so it can't hide a shop's Facebook audience.

**Limits, said plainly:**
- The same person on a second device, after clearing cookies or site data, or in a private window counts again as a new visitor.
- A seller who opens their shop on a phone where they never signed in to the dashboard counts as a visitor.
- On a custom domain, visiting it directly, without ever having opened it from the console or dashboard in that browser, counts. It counts only once a day as a unique visitor.

## 5. Cases

- **No visits at all:** the card says "শেষ ১৪ দিনে কোনো ভিজিট নেই" and "লিংক ফেসবুকে শেয়ার হয়নি" (`vc-shop-none`).
- **Visits but no orders:** both numbers show side by side. This is the owner's question: the shop is probably used as a catalogue link while orders are taken in the inbox.
- **Only the seller visits:** views and people read 0, and "নিজের ভিজিট" shows the seller's count.
- **Orders paused** (operator-created shops): visits still count. The pitch link's opens show here too, unless the operator's own browser opened it.
- **A shopper opening many pages:** each page is a view. They count once a day, and once across the 7 days, as a person.
- **Cookies blocked:** the view counts; the unique count may run a little high.
- **Shop deleted:** its rollups go with it.
- **Time zone:** days are Dhaka days; the 00:05 flush closes the previous day.
- **Load:** one small POST per page view, which the API answers 204 with no database write (Redis only, §3). The hourly flush is about two statements per shop with visits.

## 6. Build plan (after approval, ONE PR on `feat/visit-counter`)

1. **Server:**
   - the beacon route (204, rate-limited, bot filter, markers, Redis);
   - the hourly flush job and the tables;
   - the marker cookies set at console and dashboard sign-in and load;
   - the one-time `lt` link marker;
   - a console read route that merges Postgres with live Redis;
   - isolation registry and field labels;
   - the `deploy/compose.yml` comment.
2. **Storefront:**
   - the beacon on every page kind, skipped on preview and setup mode;
   - the source judgement;
   - the `lt` hand-off and URL clean-up;
   - the crawler count at render.
3. **Dashboard and console:** "open shop" links carry the `lt` marker; the console list columns and the shop card, pixel-perfect to `vc-*`.
4. **Tests:**
   - server e2e for the route, the rollups (hourly and across midnight), uniques across days, the markers, bots and the rate limit;
   - storefront e2e that the beacon fires once per page kind, also from a cached page, and never on preview;
   - console e2e plus compare pairs;
   - breaks, every package's checks, the boot.

## 7. Open questions

1. Is the console only enough for now, with the seller Home card later? *Recommended: yes.*
2. Keep 90 days? *Recommended: yes.*
3. Show Facebook and Messenger as one source when they can't be told apart? *Recommended: yes, as "Facebook".*
4. Count the seller's own visits separately as "নিজের ভিজিট" (never in views or people), or drop them like the team's? *Recommended: count separately. It costs one Redis field and shows whether the seller opens their own shop, which is half of "trace seller". The team's visits are always dropped.*
5. Unique people over a **rolling 7 days** (merged daily sketches, as planned) or per **calendar week** (one weekly sketch)? *Recommended: rolling 7 days. It matches "last 7 days" in the list, and Monday morning doesn't show a near-empty week.*

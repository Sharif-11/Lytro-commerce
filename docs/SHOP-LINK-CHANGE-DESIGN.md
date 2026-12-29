# Shop link change: a seller changes their shop's link (slug.lytro.app)

Sketch for the owner's approval: drawn 2026-12-29. No code yet. Screens: `slc-*` in `docs/brand/lytro-dashboard.html`
(group "Shop link change (sketch 2026-12-29)"), `SL-01`..`SL-13` in `docs/brand/lytro-seller-app-v2.html` (the
download APK app) and `slc-op-*` in `docs/brand/lytro-operator.html`. Shots:
`Desktop/Lytro screenshots/shop-link-change/{web/phone,web/desktop,app,operator}/`.

Every rule below is **my reading**, not the owner's decision. Section 7 asks each one as a numbered question.

## 1. The owner's words

2026-12-28: "sketch the link change" (after the over-quota follow-up). The reason: many shops got junk links at
sign-up and can't fix them. Links on production today include `https-www-facebook-com-profile`,
`abduljaliljalil981-gmail-com` and `354-78899996-…`. These come from a seller typing an email or a Facebook address where
the shop link was made, before #458 started writing Bangla names in English letters. #458 also left one item open: refusing
an email or a URL as a link.

**The seller's words follow the one rule:** plain words and final facts. Never "301", "slug", "DNS", "cache" or
"redirect". The sketch says it this way: "পুরনো লিংকে গেলেও কাস্টমার নতুন লিংকে চলে যাবে।" Shoppers see nothing at all. The
old link silently opens the new one.

## 2. Today (from the code)

- **The link never changes (TEN-19).** A database trigger, `tenants_slug_immutable` (migration 0002, amended by 0037 for
  LIF-21), refuses every write to `control.tenants.slug`. The only exception is a shop deleted 30 or more days ago, whose
  link LIF-21 frees (`revokeExpiredTenant` rewrites it with a `-revoked-` marker).
- **The screens.** The dashboard's Settings › Shop details has a card called "শপের লিংক" with the link read-only, a
  Copy button and "লিংক একবারই ঠিক হয়; নাম বদলালেও বদলায় না।" (`apps/dashboard/src/views/settings/shop-details.tsx`,
  `menu.shopLinkNote`). The app's F-07 shows the same block (`apps/seller-app/src/shop-details/screens/shop-details.tsx`,
  `words.ts`). The older sketch still calls the card "শপের ঠিকানা". The new screens use the built name.
- **The format.** `SLUG_PATTERN` allows 3 to 30 characters: lower-case a–z and 0–9, with "-" only inside
  (`packages/validators/src/common/limits.ts`).
- **What is unavailable.** A name is unavailable when any shop holds it (in any state, a deleted shop included until
  LIF-21 frees it), or when it is in `control.reserved_slugs`. That table holds the platform's names (admin, api, www, app,
  dashboard, media, pay, status, static, mail, cdn, assets, support, platform, lytronix, lytro, download, staging) and the
  dashboard's own paths (auth, checkout, create-shop, sign-in, shops, verify-phone …). The check is
  `SlugRepository.findUnavailable`. `GET /shops/address-check` (`SlugService.checkAddress`) answers "free", or "taken"
  with the next free suggestion (`base-2`, `base-3` …). It doesn't tell taken apart from reserved.
- **Suggesting a link.** The dashboard writes a Bangla name in English letters: `banglaToLatin` in
  `apps/dashboard/src/lib/bangla-latin.ts`, used by `ShopSlug.suggest` in `apps/dashboard/src/lib/slug.ts`
  ("মেঘ ফ্যাশন" → `megh-fashion`). `ShopSlug.normaliseTyping` keeps typed input to a–z, 0–9 and "-". The app has no copy of
  `banglaToLatin`.
- **Where the link is used:**
  - Shop pages: `<slug>.lytro.app`, found by `HostClassifier` and then `TenantResolver`. The resolver keeps each host's
    shop for a minute (`TenantCache`). A miss isn't kept.
  - The dashboard: `app.lytro.app/<slug>/…` (TEN-31, `findSummaryBySlug`). The browser app's manifest and icon are served
    at `/api/v1/shops/<slug>/…`.
  - The storefront key's origin is `https://<slug>.lytro.app` (`StorefrontKeyService.keyFor`). Public keys list their
    allowed `websites`.
  - Own domain: the TXT record `_lytro.<domain>` must read `lytro=<slug>` (`domainTxtValue`, `DomainVerifier`). Records
    are checked again and again; two misses in a row stop the domain serving ("dmLost").
  - Cloudflare's purge tags are named by slug (D9-32, `EdgePurges`). There is also the Redis page cache (D9-33).
  - SMS tracking links: `https://<slug>.lytro.app/track/…`. Push and email links into the dashboard use the slug too.
  - The Meta feed lives at `api.lytro.app/v1/feeds/meta/<token>.csv`, which doesn't use the slug, but the product links
    inside it use the shop's origin.
  - The shopper's cart is kept in the browser per host (`apps/storefront/src/lib/cart/cart-store.ts`, `localStorage`).
- **A permanent redirect already exists.** Every host of a shop other than its main address is sent there with a 308.
  The path and query are kept (`mainAddressTarget`, `apps/storefront/src/lib/request-path.ts`). That is how
  `<slug>.lytro.app` leads to an own domain today.

## 3. Decisions (my readings, all open: section 7)

| # | Decision | Why |
|---|---|---|
| SLC-1 | **Only the shop's owner may change the link.** Staff see the link with Copy and the line "লিংক শুধু শপের মালিক বদলাতে পারবেন।". The server refuses staff even when they have the settings permission. | The link is the shop's identity. Every old post, ad and label depends on it. |
| SLC-2 | **Where:** in the dashboard, the Settings › Shop details card ("লিংক বদলান"). In the app, F-07's link block. In the console, a row in the shop page's account card. Nowhere else. | It is where the seller already sees and copies the link. |
| SLC-3 | **The old link leads to the new one forever, with a permanent redirect that keeps the path and query.** This covers products (`/p/…`), categories (`/c/…`), landing pages (`/l/…`), tracking (`/track/…`), the order page, offers, cart, checkout, sign-in, the sitemap and robots. It is one hop, straight to the shop's main address (the own domain while it serves, else the new link). The shopper sees no note. | Old links live in Facebook posts, ads, inbox replies, order SMS and printed labels. |
| SLC-4 | **Every old name stays the shop's forever.** Any other shop is refused it, worded as "taken". The shop itself may take back one of its own old names. LIF-21 frees a deleted shop's old names together with its current one, 30 days after deletion. | Nobody can open a look-alike shop on a link that buyers trust. |
| SLC-5 | **How often:** the first change may be made at any time. Each later change by the seller waits 90 days from the previous one. Nothing is charged. The card says the date: "পরের বার বদলাতে পারবেন 29 Mar 2027 থেকে।". The days are counted from the moment of the change; the date shown is in Dhaka time. | A junk link gets fixed once, and nobody can churn through names or hoard them. |
| SLC-6 | **A live check as the seller types**, after a 400 ms pause as on create-shop. It answers: free; another shop's (another shop's old link and a deleted shop's link within its 30 days are answered the same way); Lytro's own name; too short; an email or a URL; Bangla typed; the same as now; the shop's own old link. Save is on only for "free" and "own old link". | The answer comes before the seller commits. |
| SLC-7 | **Typing:** upper case becomes lower case; spaces and other signs become one "-"; the field stops at 30. Bangla is kept as typed, and the English-letters version is offered to tap. Whenever the field differs from it, the shop name's suggestion is offered ("শপের নাম থেকে:" `megh-fashion`, from `banglaToLatin`). | Most sellers have a Bangla name and no idea what a "slug" is. |
| SLC-8 | **A confirm before anything changes:** old → new and four plain lines (old links keep working; the old name stays the shop's; the domain, when there is one; the date of the next change). "হ্যাঁ, বদলান" / "না". | The change is hard to undo (SLC-5). |
| SLC-9 | **After the change:** the toast "লিংক বদলানো হয়েছে" (the app's snackbar adds "কপি"). The card shows the new link with Copy and "পুরনো লিংক" with the chip "নতুন লিংকে নিয়ে যায়". The tip "নতুন লিংক ফেসবুক পেজের বায়ো আর বাটনে দিয়ে দিন। পুরনো লিংকেও কাস্টমার আসবে।" shows once. The button stays visible but off, with the date and "এর আগে দরকার হলে লিট্রো সাপোর্টে বলুন।". | The seller sees what happened and what to do next. |
| SLC-10 | **The own domain is untouched.** It stays the main address, and the seller changes nothing in DNS: the TXT check accepts `lytro=` with any of the shop's names, current or old (safe, because old names never go to another shop: SLC-4). The old Lytro link leads to the own domain directly. The confirm adds "আপনার ডোমেইন megh.com যেমন আছে তেমনই চলবে।". | A link change must not break an own domain. |
| SLC-11 | **Everything Lytro sends from then on uses the new link:** SMS, emails, share sheets, QR codes, labels, product links in the Meta feed, the sitemap and canonical tags. What was already sent keeps working through SLC-3. | One current link everywhere. |
| SLC-12 | **The dashboard follows:** `app.lytro.app/<old>/…` leads to `/<new>/…` with the rest of the path kept. Other signed-in devices pick up the new link at their next load. A browser app installed on a phone keeps opening, through the same redirect. | Bookmarks, push notifications and installed icons hold the old path. |
| SLC-13 | **The console may change a shop's link** (assisted set-up) by the same rules. A reason is required for the audit log. The seller's 90-day wait doesn't apply, and an operator's change neither uses it up nor starts it. When a name is taken, the operator sees which shop holds it. | Operators fix junk links for sellers who can't. |
| SLC-14 | **The owner is told about every change:** a bell notice or push, and an email. This covers a change from another device and a change by Lytro. No SMS. | It is a security signal, and it costs nothing. |
| SLC-15 | **Records:** the shop's activity log gets a line ("শপের লিংক বদলানো হয়েছে: meghfashion981-gmail-com.lytro.app → megh-fashion.lytro.app"). The console's audit log gets an entry. The history table keeps who changed it and when. | Every change can be traced. |
| SLC-16 | **Which shops may change:** trial and paid shops, grace included. A read-only, locked, suspended or deleted shop can't: the button is hidden, as every action is on those shops. The console can still change it. | Same as every other setting. |
| SLC-17 | **Caches after a change:** Cloudflare and the page cache are purged for both hosts (the old slug's tags are read before the change), and `TenantCache` drops both hosts. | The old host must start leading to the new one at once. |
| SLC-18 | **Meta and Google:** Pixel and CAPI don't change (they belong to the shop, not the host). The catalogue's product links switch at the next hourly feed fetch. Ads with the old link keep working. Google follows the permanent redirect, the canonical tags and the new sitemap. | Nothing for the seller to redo. |

## 4. Screens and their words

### 4.1 Dashboard (`docs/brand/lytro-dashboard.html`, phone and desktop, Bangla and English)

These are drawn on the built Settings › Shop details (`ux-shop-contact` with the phones as built: digits together,
`01711234567`). The example shop is মেঘ ফ্যাশন. Its link `meghfashion981-gmail-com` became `megh-fashion`. The address bar
and the side column show the link as it stands on each screen. On a phone the page opens at the card.

| Screen | What it shows |
|---|---|
| `slc-details` | The card, never changed: the link with কপি; "শপের নাম বদলালে লিংক বদলায় না।" (replaces "লিংক একবারই ঠিক হয়; নাম বদলালেও বদলায় না।"); an outline button "লিংক বদলান" (pencil). |
| `slc-edit-empty` | The sheet "শপের লিংক বদলান": "এখনকার লিংক" with the current link. "নতুন লিংক" is empty, with the placeholder "ইংরেজি অক্ষরে লিখুন" and the suffix ".lytro.app". "শপের নাম থেকে:" `megh-fashion` (chip). The info box: "পুরনো লিংকে গেলেও কাস্টমার নতুন লিংকে চলে যাবে। একবার বদলালে আবার বদলাতে পারবেন 90 দিন পর।". "সেভ করুন" is off. |
| `slc-edit` | `megh-fashion` is free. The field is green with a tick. "megh-fashion.lytro.app খালি আছে, নিতে পারবেন।". "সেভ করুন" is on. |
| `slc-edit-taken` | `megh` belongs to another shop: "এই লিংকটা অন্য একটা শপের।", "এটা নিতে পারেন:" `megh-2`, and the name's chip. |
| `slc-edit-reserved` | `support`: "এই নামটা লিট্রোর নিজের, তাই নেওয়া যাবে না। অন্য নাম দিন।". |
| `slc-edit-short` | `mf`: "লিংকে কমপক্ষে 3টা অক্ষর দিন।". |
| `slc-edit-email` | `meghfashion981@gmail.com`: "ইমেইল বা ফেসবুকের লিংক দিয়ে শপের লিংক হয় না। শপের নাম দিন।", and the name's chip. |
| `slc-edit-bangla` | "মেঘ ফ্যাশন" typed: "লিংক ইংরেজি অক্ষরে হয়। এটা নিতে পারেন:" `megh-fashion`. Save is off until it is tapped. |
| `slc-edit-same` | The current link typed: "এটাই এখনকার লিংক।". Save is off. |
| `slc-edit-own-old` | Later, a shop on `megh-fashion-bd` types its own old `megh-fashion`: "আগে এটা আপনার শপের লিংক ছিল, আবার নিতে পারবেন।". Save is on. The card behind lists both old links. |
| `slc-confirm` | The dialog "লিংক বদলাবেন?": "এখন" meghfashion981-gmail-com.lytro.app ↓ "নতুন" megh-fashion.lytro.app. Then: "পুরনো লিংকে গেলেও কাস্টমার নতুন লিংকে চলে যাবে: ফেসবুক পোস্ট, অ্যাড, SMS আর প্রিন্ট করা লেবেলের লিংকও।"; "পুরনো নামটা শুধু আপনার শপের থাকবে; অন্য কোনো শপ নিতে পারবে না।"; "এরপর আবার বদলাতে পারবেন 90 দিন পর, 29 Mar 2027 থেকে।". Buttons "না" and "হ্যাঁ, বদলান". |
| `slc-confirm-domain` | The same dialog with "আপনার ডোমেইন megh.com যেমন আছে তেমনই চলবে।". |
| `slc-done` | The toast "লিংক বদলানো হয়েছে". The card shows the tip "নতুন লিংক ফেসবুক পেজের বায়ো আর বাটনে দিয়ে দিন। পুরনো লিংকেও কাস্টমার আসবে।", the new link with কপি, "পুরনো লিংক" meghfashion981-gmail-com.lytro.app with the chip "নতুন লিংকে নিয়ে যায়", "লিংক বদলান" off, and "পরের বার বদলাতে পারবেন 29 Mar 2027 থেকে। এর আগে দরকার হলে লিট্রো সাপোর্টে বলুন।" ("লিট্রো সাপোর্টে" opens the live chat with Lytro). |
| `slc-locked` | A later visit: the same card without the tip or the toast. |
| `slc-staff` | Staff: the link with কপি and "লিংক শুধু শপের মালিক বদলাতে পারবেন।". No button. |

English (the dashboard's language switch): "Change the link", "Change the shop link", "Current link", "New link",
"Type in English letters", "From the shop’s name:", "… is free.", "Another shop has this link.", "You can take:",
"This name is Lytro’s own, so it can’t be taken. Try another.", "Use at least 3 letters.", "A shop link can’t be an email
or a Facebook link. Use the shop’s name.", "A link is written in English letters. You can take:", "This is the current
link.", "This was your shop’s link before; you can take it back.", "Customers who open the old link land on the new one.
After a change, the next one can be made 90 days later.", "Change the link?", "Now", "New", "Yes, change it", "No",
"Link changed", "Old link", "Leads to the new link", "You can change it again from 29 Mar 2027. Need it sooner? Ask Lytro
support.", "Only the shop’s owner can change the link.", "Renaming the shop doesn’t change the link.".

The page's own "সেভ করুন" stays for the other fields. The link has its own flow and doesn't wait for that Save.

### 4.2 The app (`docs/brand/lytro-seller-app-v2.html`, Bangla only, as the file is)

F-07 is drawn as built (the web's labels; WhatsApp, Messenger and email under the Facebook page). The words are the
web's.

| Screen | What it shows |
|---|---|
| `SL-01` | F-07's link block: "শপের লিংক", the link, "শপের নাম বদলালে লিংক বদলায় না।", and the outline button "লিংক বদলান" (pencil). |
| `SL-02` | The page "শপের লিংক বদলান": "এখনকার লিংক", the empty outlined field "নতুন লিংক" with ".lytro.app", "শপের নাম থেকে:" `megh-fashion`, the blue note (the web's words), and "সেভ করুন" (amber) off. |
| `SL-03` | Free: the green field and tick, "megh-fashion.lytro.app খালি আছে, নিতে পারবেন।"; "সেভ করুন" is on. |
| `SL-04` | Taken: `megh` with the red field and warning, "এই লিংকটা অন্য একটা শপের।", "এটা নিতে পারেন:" `megh-2`, and the name's chip. |
| `SL-05` | Lytro's own name (`support`). |
| `SL-06` | Too short (`mf`). |
| `SL-13` | An email typed: refused, with the name's chip. |
| `SL-07` | Bangla typed: "লিংক ইংরেজি অক্ষরে হয়। এটা নিতে পারেন:" `megh-fashion`. |
| `SL-08` | The sheet "লিংক বদলাবেন?": old ↓ new and the three lines, "হ্যাঁ, বদলান" (amber) and "না". |
| `SL-09` | The same sheet with the own-domain line. |
| `SL-10` | F-07 after the change: the tip, the new link, "পুরনো লিংক" with "নতুন লিংকে নিয়ে যায়", the button off with the date line, and the snackbar "লিংক বদলানো হয়েছে · কপি". |
| `SL-11` | Later: the same block without the tip or the snackbar. |
| `SL-12` | Staff: the link and "লিংক শুধু শপের মালিক বদলাতে পারবেন।". No button. |

"Same as now" and "the shop's own old link" are not drawn in the app. They work as on the web (`slc-edit-same`,
`slc-edit-own-old`).

### 4.3 The console (`docs/brand/lytro-operator.html`, English and Bangla)

These are drawn on the final shop page, as built, for Rahim Fashion with the junk link `rahimfashion1987-gmail-com`.

| Screen | What it shows |
|---|---|
| `slc-op-shop` | The account card ("Owner's sign-in and the shop's data") with a new first row: "Shop link" / "শপের লিংক", the link, "never changed" / "কখনো বদলানো হয়নি", and "Change link" / "লিংক বদলান". |
| `slc-op-change` | The sheet "Change the shop link" for Rahim Fashion. The consequence: "The old link keeps working: it and every page under it lead to the new link, forever. The old name stays this shop’s; no other shop can take it. The owner gets a notice in the app and an email." Then "Current link"; "New link" `rahim-fashion` with "rahim-fashion.lytro.app is free."; "The shop’s own 90-day wait doesn’t apply here, and this change doesn’t start it. The same names are refused as for the seller: another shop’s link or old link, a deleted shop’s link for its 30 days, and Lytro’s own names."; the reason (required, for the audit log); Cancel and Change link. |
| `slc-op-taken` | `rahim`: "Another shop has this link: Rahim Electronics (rahim.lytro.app). Free: rahim-2". Change link is off. |
| `slc-op-changed` | The toast "Link changed: rahim-fashion.lytro.app". The page header shows the new link. The row reads "changed today by ops@lytro.app" and "Old link, leads here: rahimfashion1987-gmail-com.lytro.app". |

## 5. Every case, with my reading

| Case | Reading |
|---|---|
| The name is held by another live shop | "এই লিংকটা অন্য একটা শপের।" with the server's next free one (`megh-2`). Save is off. |
| The name is one of another shop's old links | Answered as taken, with the same words. The seller isn't told it is an old link. That link keeps leading to the other shop (SLC-4). |
| The name belonged to a shop deleted less than 30 days ago (LIF-21, `SLUG_RESERVATION_MS`) | Taken, with the same words. Once LIF-21 frees it (30 days after deletion), it is free, and so are that shop's old names. |
| Lytro's own names: www, app, api, pay, admin, staging, support, lytro, download, dashboard, media, cdn … and the dashboard's paths (sign-in, checkout, shops …) | "এই নামটা লিট্রোর নিজের, তাই নেওয়া যাবে না। অন্য নাম দিন।". These come from `control.reserved_slugs`, the same list sign-up uses. |
| Characters outside a–z, 0–9 and "-" | Changed as typed: upper case to lower case; spaces, ".", "_", "/" and other signs to one "-"; a "-" at the start or end is ignored. Only a sign that leaves nothing behind is dropped. |
| Length | Under 3: "লিংকে কমপক্ষে 3টা অক্ষর দিন।". The field stops at 30. |
| Bangla typed (all or part) | Kept as typed. "লিংক ইংরেজি অক্ষরে হয়। এটা নিতে পারেন:" offers a chip made by `banglaToLatin`, the same writing as sign-up (#458). Tapping the chip fills the field and checks it. |
| An email or a URL typed (it has "@", "http", "www." or "facebook.com") | Refused: "ইমেইল বা ফেসবুকের লিংক দিয়ে শপের লিংক হয় না। শপের নাম দিন।", with the name's chip. This closes #458's open refusal for this field. Sign-up's own refusal is a separate fix. |
| Digits only (a phone number) | Allowed. The format permits it and it is the seller's choice. |
| The same as now (case ignored) | "এটাই এখনকার লিংক।". Save is off. |
| Changing back to the shop's own old name | Free: "আগে এটা আপনার শপের লিংক ছিল, আবার নিতে পারবেন।". It counts as a change (the 90 days apply). The current name joins the old ones, and every old name leads to the new current one. |
| Changing twice over time (A → B, then later B → C) | A and B both lead straight to C, one hop each. No chain A → B → C. Both stay the shop's. |
| Within the 90 days | The button is off and the date shows. If a request still arrives, the server refuses it with the same words. Support can change the link in the console. |
| A mistake right after a change (a typo) | No undo window. Support fixes it in the console, with no wait (question 9). |
| A trial shop | May change; this is where most junk links are. The first change may be made at any time. The trial's sample products and preview don't change. |
| A shop in grace | May change. |
| A read-only, locked or suspended shop | Can't (view-only, the button hidden). The console can. The old link of a closed shop leads to the new link, which shows the same closed page. |
| A deleted shop | Can't. LIF-21's 30 days then free its current and old names together. |
| A shop with its own domain, serving | The domain stays the main address. The old Lytro link leads to the domain in one hop. DNS doesn't change: the TXT check accepts any of the shop's names. The domain page keeps showing the TXT value it was verified with; a domain added later shows the new name's value. |
| A shop with its own domain that doesn't serve (a plan without it, or records lost) | The old link leads to the new Lytro link. When the domain serves again, both lead to it. |
| Orders in transit with printed labels | The label's links and QR code lead to the new link's tracking page. Couriers aren't affected (they have the shop's name and phone). |
| SMS already sent (order placed, shipped, tracking) | The links work through the redirect. New SMS carry the new link. The same goes for emails, WhatsApp messages and inbox replies. |
| Facebook posts and ads with the old link | They work. Facebook's preview may show the old host until the post is shared again. Meta's catalogue product links switch at the next hourly feed fetch. Pixel and CAPI don't change. |
| Google | The permanent redirect, the canonical tags and the new host's sitemap carry the shop's ranking over. |
| Staff open the screen | The link with Copy and "লিংক শুধু শপের মালিক বদলাতে পারবেন।". The server refuses staff (forbidden). |
| The seller app | The same flow (`SL-*`). After a change the app reloads the shop, so share sheets, product links and QR codes use the new link. Other devices pick it up at their next load. |
| The browser app installed on a phone, bookmarks, push notifications already sent | `app.lytro.app/<old>/…` leads to `/<new>/…`. The installed icon keeps opening. |
| A dashboard tab left open on the old path | Its next page load moves to the new path. A request that names the shop by its old name finds the shop. |
| Two requests at once (a double tap, or the web and the app together) | One change. The server locks the shop's row and checks the wait and the name again inside the lock. The second request is refused and shows the locked card. |
| Two shops racing for the same new name | The unique name settles it. The loser sees "এই লিংকটা অন্য একটা শপের।" with the next free one. |
| A shopper with items in the cart on the old link when it changes | Their next page opens the new link with an empty cart (the cart is kept per host, as when an own domain is turned on today). Accepted (question 13). |
| A shopper who installed the storefront on a phone | The old icon opens the old host, which leads to the new link. |
| Abuse: a shop takes a brand's name and there is a complaint | The console changes the link. Reading: the console may also release that old name (question 11), so it stops leading to the shop. |
| One shop hoarding names | At most about 5 names a year (the 90 days). Operators are trusted and not limited. |
| The seller's own API keys listing the old origin | The new origin is added beside it automatically, so their website calls keep working. |
| Payment links (`pay.lytro.app/<token>`) and the Listener | Not affected. A payment's way back to the shop uses the current main address. |
| Staging | The same rules on `<slug>.staging.lytro.app`. |
| The console's shop search | Finds a shop by any of its old links too. |

## 6. Screens by file (for the build's comparison)

- **Dashboard:** `slc-details`, `slc-edit-empty`, `slc-edit`, `slc-edit-taken`, `slc-edit-reserved`, `slc-edit-short`,
  `slc-edit-email`, `slc-edit-bangla`, `slc-edit-same`, `slc-edit-own-old`, `slc-confirm`, `slc-confirm-domain`,
  `slc-done`, `slc-locked`, `slc-staff`.
- **App:** `SL-01`..`SL-13`.
- **Console:** `slc-op-shop`, `slc-op-change`, `slc-op-taken`, `slc-op-changed`.
- The existing `shopdetails`, `ux-shop-contact`, `tv-shopdetails` (web) and `F-07` (app) drawings are left as they are.
  The build points their comparisons at `slc-details` and `SL-01`.

## 7. Open questions for the owner

Each question comes with my reading, which is what the sketch draws.

1. **Old links:** do they lead to the new link forever, every page under them included? *Reading: yes, forever,
   silently (SLC-3).*
2. **Old names:** are they kept for the shop forever, never given to another shop, and may the shop take one back?
   *Reading: yes to all three (SLC-4).*
3. **How often:** the first change at any time, then once per 90 days, for free? *Reading: yes. Other options are 30
   days, once a year, or credits to change sooner. My reading charges nothing.*
4. **Who may change it:** the owner only, not staff with the settings permission? *Reading: owner only (SLC-1).*
5. **The words:** are the confirm's four lines, the card's "পুরনো লিংক · নতুন লিংকে নিয়ে যায়" and the tip "নতুন লিংক
   ফেসবুক পেজের বায়ো আর বাটনে দিয়ে দিন। পুরনো লিংকেও কাস্টমার আসবে।" right? *Reading: as drawn.*
6. **The console:** may it change a shop's link by the same rules, with a reason, without the seller's 90-day wait, and
   without using up the seller's change? *Reading: yes (SLC-13).*
7. **A deleted shop's old names:** are they freed with its current link 30 days after deletion (LIF-21)? *Reading: yes.*
8. **An email or a URL typed:** refused, with the name's suggestion? *Reading: yes ("ইমেইল বা ফেসবুকের লিংক দিয়ে শপের
   লিংক হয় না। শপের নাম দিন।").*
9. **A mistake just after a change:** is there no undo window, so support fixes it in the console? *Reading: yes. The
   other option is one free fix within 24 hours.*
10. **Telling the owner:** a bell notice or push and an email on every change, no SMS? *Reading: yes (SLC-14).*
11. **Abuse:** may the console release an old name after a complaint (a brand's name, for example), so that it stops
    leading to the shop? *Reading: yes, console only, with a reason. Not drawn.*
12. **Junk links today:** should shops whose link looks like an email, a URL or a phone get a one-time Home card ("আপনার
    শপের লিংক ঠিক করুন")? *Reading: not in this build. Many sellers won't find the setting, so it is worth asking.*
13. **Carts:** a shopper's open cart on the old link starts empty on the new one, as with an own domain today. Is that
    acceptable? *Reading: accepted.*

## 8. Build notes (what the build PR will touch; no code here)

- **Database (one migration, expand only, readers first; follow the migration PR checklist):**
  - A new table `control.tenant_slug_history`: `slug` varchar(30) as the primary key, `tenant_id`, `replaced_at`,
    `changed_by_kind` (owner | operator), `changed_by_id`, `reason`.
  - Replace the `tenants_slug_immutable` trigger's `WHEN`. It keeps refusing every slug write except LIF-21's case and
    one made with a transaction-local setting that the change service sets. TEN-19 stays absolute for every other write.
  - The seller's last change is read from the history: the latest owner row.
- **One definition:** `SHOP_LINK_CHANGE_WAIT_DAYS = 90` and the email/URL test go in `@lytronix/validators`. Move
  `banglaToLatin` there from `apps/dashboard/src/lib/bangla-latin.ts`, so the app writes Bangla the same way (the
  dashboard keeps importing it).
- **Availability:** `SlugRepository.findUnavailable` also reads the history, which keeps sign-up's check right too. A
  shop-aware check returns free | own_old | same | taken | reserved | format | email_like and a suggestion. "Reserved"
  means `reserved_slugs`; "taken" means another shop's current or old name. Endpoints:
  `GET /shop/link/check?address=` and `PUT /shop/link`, plus `POST /shops/:id/link` with a reason for the console.
- **The change (a class with injected dependencies):**
  - Guards: owner only; not read-only, locked, suspended or deleted; the 90 days for a seller's change.
  - Inside one transaction under the shop's row lock: the old name goes into the history and the new slug is written.
    The new origin is added to the storefront key's and public keys' `websites`. The activity line and the audit entry
    are written, and the notices are queued.
  - After commit: Cloudflare is purged for the old and the new slug's tags (the old slug is read before the update), the
    page cache for both hosts, and `TenantCache` for both hosts.
- **Resolving an old name:**
  - When `TenantDirectory.findBySlug` misses, a lookup by former slug finds the shop.
  - `StorefrontContextService` then answers with `mainHost` = the own domain while it serves, else `<current>.lytro.app`,
    so the existing `mainAddressTarget` 308 fires for every path, keeping the path and query.
  - The middleware must redirect an old host before the page cache or the edge render answers.
  - An old host's `/sw.js` is answered with a worker that removes itself, not a redirect: a browser refuses a redirected
    worker script and keeps the old one.
- **Dashboard (TEN-31):** a path with an old slug redirects to the current one, keeping the rest. The manifest and icon
  routes accept an old slug. After a change, the shell reloads `me` and the shop.
- **Own domain:** `DomainVerifier` accepts `lytro=<any of the shop's names>`. The domain page shows the value it was
  verified with (stored on `tenant_domains`).
- **Screens and words:**
  - Dashboard `shop-details.tsx`: the card, the sheet, the dialog, and `menu` bn/en (`shopLinkNote` replaced).
  - App: F-07's block, the new page, the confirm sheet and `shop-details/words.ts`. The app part ships in the next APK; an older app still shows the link read-only and picks up the new one.
  - Console: `account-card.tsx`'s row, the panel and its i18n. Audit words for the new action.
  - Notices: the owner's bell notice or push, and the email.
- **Tests:**
  - Unit: every check state, the guards (owner, state, 90 days), two requests at once, the resolver's redirect, the
    verifier with an old TXT value, LIF-21 freeing old names.
  - e2e compare pairs for `slc-*`, `SL-*` and `slc-op-*`.
  - Prove that `dist/main.js` boots.
- **Release:** nothing to switch on and no production data to change. The first changes will be the owner's test shops.

Nothing is decided yet: every question in section 7 waits for the owner.

# Shop link change: a seller changes their shop's link (slug.lytro.app)

Drawn 2026-12-29, redrawn the same day with the owner's answers (section 1). **Approved by the owner on 2026-12-29**
("the shop link change is ok"), every open question's reading as drawn, and the date written "28 Jan 2027" as drawn
(section 7). Built in one pull request (feat/shop-link-change). Screens: `slc-*` in `docs/brand/lytro-dashboard.html` (group "Shop link change (sketch 2026-12-29)"), `SL-01`..`SL-19`
in `docs/brand/lytro-seller-app-v2.html` (the download APK app) and `slc-op-*` in `docs/brand/lytro-operator.html`. Shots:
`Desktop/Lytro screenshots/shop-link-change/{web/phone,web/desktop,app,operator}/`.

Rules marked **decided** are the owner's (2026-12-29). The rest were **my readings**; the owner approved each one as
drawn the same day (section 7), so every rule below is decided.

## 1. The owner's words

- 2026-12-28: "sketch the link change". The reason: junk links from sign-up, e.g. `https-www-facebook-com-profile`,
  `abduljaliljalil981-gmail-com`, `354-78899996-…`. They come from a seller typing an email or a Facebook address where
  the link was made, before #458 started writing Bangla names in English letters. #458 also left one item open: refusing an
  email or a URL as a link.
- 2026-12-29:
  - "when seller change shop name try to automatically change domain if possible and no conflicts" ("domain" here is
    the `slug.lytro.app` link; an own domain is untouched).
  - "old name is kept for 1 month and redirected to new url then released for other"; "1 month is configurable".
  - "after released, the link is broken, if no one grab it"; "90 day is configurable"; "no sms".
  - Names: "two shop can have same name but different domain name … if conflicts we suggest another url also. and seller
    can pick or enter new url". Show only ONE suggestion, as sign-up does. Keep the "পুরনো লিংকই রাখুন" choice.
  - Words: the taken message is "এই নাম আরেকটা শপ নিয়ে নিয়েছে"; the button is "শপের লিংক পরিবর্তন করুন"; every line
    says "লিংক", never "URL". The lines were "too much technical, make it short and useful for seller". The confirm and the
    note under a new name show "only this line": "ফেসবুক পেজ, পোস্ট এবং অ্যাডে সবসময় নতুন লিংক ব্যবহার করুন।". "No
    timer, just say the expired date": "পুরনো লিংক <date> পর্যন্ত কাজ করবে।".

**The seller's words follow one rule:** one short sentence, what happens and what to do. Never "redirect", "reserve",
"release", "hold", "cache", "slug" or "URL". Shoppers see nothing: the old link silently opens the new one while it works,
and after that it shows the storefront's ordinary "এখানে কিছু নেই" page.

## 2. Today (from the code)

- **The link never changes (TEN-19).** A database trigger, `tenants_slug_immutable` (migration 0002, amended by 0037 for
  LIF-21), refuses every write to `control.tenants.slug`. The only exception is a shop deleted 30 or more days ago, whose
  link LIF-21 frees (`revokeExpiredTenant`, `SLUG_RESERVATION_MS`).
- **The screens.** The dashboard's Settings › Shop details has a card called "শপের লিংক" with the link read-only, a
  Copy button and "লিংক একবারই ঠিক হয়; নাম বদলালেও বদলায় না।" (`apps/dashboard/src/views/settings/shop-details.tsx`,
  `menu.shopLinkNote`). The app's F-07 shows the same block (`apps/seller-app/src/shop-details/`).
- **The format.** `SLUG_PATTERN` allows 3 to 30 characters: lower-case a–z and 0–9, with "-" only inside.
- **What is unavailable.** A name a shop holds (in any state, a deleted shop included until LIF-21), or one in
  `control.reserved_slugs`: the platform's names (admin, api, www, app, dashboard, media, pay, status, static, mail, cdn,
  assets, support, platform, lytronix, lytro, download, staging) and the dashboard's paths (auth, checkout, sign-in,
  shops …). The check is `SlugRepository.findUnavailable`.
- **Sign-up's conflict rule.** `SlugService.checkAddress` answers "free", or "taken" with ONE suggestion: the first free one
  of `base`, `base-2`, `base-3` … (`firstAvailable`, `SlugFormat.suffixCandidates`).
- **Shop names are not unique.** Two shops may share a name; only the link is unique, and sign-up already resolves a
  clash this way.
- **Writing a Bangla name in English letters:** `banglaToLatin` (`apps/dashboard/src/lib/bangla-latin.ts`), used by
  `ShopSlug.suggest` ("মেঘ ফ্যাশন" → `megh-fashion`, "মেঘ ফ্যাশন হাউস" → `megh-fashion-house`). The app has no copy of it.
- **An unknown shop link** shows the storefront's "এখানে কিছু নেই" / "এই ঠিকানায় কোনো দোকান নেই।" page
  (`NothingHerePage`, `apps/storefront/src/components/pages.tsx`).
- **Where the link is used:**
  - Shop pages: `<slug>.lytro.app` (`HostClassifier`, `TenantResolver`, one minute per host in `TenantCache`).
  - The dashboard: `app.lytro.app/<slug>/…` (TEN-31), and the browser app's manifest and icon under
    `/api/v1/shops/<slug>/…`.
  - The storefront key's origin and public keys' `websites`.
  - Own domain: the TXT record `_lytro.<domain>` = `lytro=<slug>`, checked again and again.
  - Cloudflare's purge tags (D9-32) and the page cache.
  - SMS tracking links `https://<slug>.lytro.app/track/…`, and push and email links into the dashboard.
  - The Meta feed's product links. The feed itself lives on `api.lytro.app`.
  - The shopper's cart, kept per host in `localStorage`.
- **A permanent redirect already exists:** every other host of a shop goes to its main address, with the path and query
  kept (`mainAddressTarget`, `apps/storefront/src/lib/request-path.ts`, 308).

## 3. Decisions

| # | Decision | Status |
|---|---|---|
| SLC-1 | **Only the shop's owner changes the link.** Staff see it with Copy and "লিংক শুধু শপের মালিক বদলাতে পারবেন।". The server refuses staff even when they have the settings permission. | reading (Q1) → approved 2026-12-29 |
| SLC-2 | **Where:** in the dashboard, the Settings › Shop details card. In the app, F-07's link block. In the console, the shop page's account card. The button reads "শপের লিংক পরিবর্তন করুন". | decided (words) |
| SLC-3 | **The old link keeps working for a set number of days**, an operator setting, 30 by default. It leads to the new link with every path and query (products, categories, landing pages, tracking, orders, checkout), in one hop to the shop's main address. On the day after its last day it stops. The old link then shows the storefront's ordinary "এখানে কিছু নেই" page, even if no other shop has taken the name. | decided |
| SLC-4 | **While the old link works, only this shop may take it back** (anyone else gets "এই নাম আরেকটা শপ নিয়ে নিয়েছে"). After its last day, any shop may take the name. Once another shop does, the old links open that shop: its pages, and its own "not found" for paths it doesn't have. There is no redirect from one shop to another. | decided |
| SLC-5 | **A change to the hold setting** applies only to links changed after it. Old links already working keep their date. | decided |
| SLC-6 | **The wait between a shop's own changes** is an operator setting, 90 days by default. My reading: the first change may be made at any time. The card says when the next one can be: "আবার বদলাতে পারবেন 29 Mar 2027 থেকে; আগে দরকার হলে লিট্রো সাপোর্টে বলুন।". | decided (setting); first change free: reading (Q2) → approved 2026-12-29 |
| SLC-7 | **A live check as the seller types**, after a 400 ms pause, shown in one line right under the box. Free: "লিংক হবে: megh-fashion.lytro.app ✓". Taken (another shop's link, or an old link still working for another shop): "এই নাম আরেকটা শপ নিয়ে নিয়েছে।" with ONE free suggestion, sign-up's, shown as the whole link (`megh-2.lytro.app`). Lytro's own name: "এই নামটা নেওয়া যাবে না, অন্য নাম দিন।". Too short: "কমপক্ষে 3টা অক্ষর দিন।". An email or a URL: "ইমেইল বা ফেসবুক লিংক নয়, শপের নাম দিন।". A name with nothing a link can be made from: "অন্য নাম লিখুন।". Same as now: "এটাই এখনকার লিংক।". Save is on only when the link is free. | decided (taken words, one suggestion); the rest: reading → approved 2026-12-29 |
| SLC-8 | **The seller types only a name, never ".lytro.app"** (the owner, 2026-12-29), as at sign-up (`create-shop`, `csLinkWillBe`). The box is labelled "লিংকের নাম", with the placeholder "যেমন: Megh Fashion", and takes the name the seller's way: spaces, capitals and Bangla. The link is made from it by sign-up's rule (#458: Bangla in English letters; lower case; other signs become one "-"; at most 30). A pasted link (`megh.lytro.app`, `https://…`) keeps only its name part, silently. The sheet opens with the shop's name in the box. | decided (name only); the rest: reading → approved 2026-12-29 |
| SLC-9 | **The confirm:** "লিংক বদলাবেন?", now → new, and only the owner's line "ফেসবুক পেজ, পোস্ট এবং অ্যাডে সবসময় নতুন লিংক ব্যবহার করুন।". Buttons: "না" and "হ্যাঁ, বদলান". | decided |
| SLC-10 | **After the change:** the toast "লিংক বদলানো হয়েছে". The card shows the owner's line as a tip, the new link with Copy, "পুরনো লিংক 28 Jan 2027 পর্যন্ত কাজ করবে।" with the old link and "ফিরিয়ে আনুন", and the button off with the date of the next change. It shows the date, not a countdown. | decided (date line); the rest: reading → approved 2026-12-29 |
| SLC-11 | **Taking back the link just left, while it still works,** counts as an undo. It is allowed inside the wait, and the wait keeps its date. The confirm is "আগের লিংক ফিরিয়ে আনবেন?" with the owner's line and "হ্যাঁ, ফিরিয়ে আনুন". | reading (Q3) → approved 2026-12-29 |
| SLC-12 | **One reminder, 7 days before the old link stops**, as a bell notice and an app push. No SMS. It reads "পুরনো লিংক 28 Jan 2027 পর্যন্ত কাজ করবে। ফেসবুক পেজ, পোস্ট এবং অ্যাডে সবসময় নতুন লিংক ব্যবহার করুন।". When the hold setting is under 8 days, there is no reminder. | decided (reminder, no SMS); under 8 days: reading (Q4) → approved 2026-12-29 |
| SLC-13 | **The own domain keeps working.** It stays the main address, and the old Lytro link leads to it in one hop. DNS doesn't change (build note: the TXT check must not depend on the link). | reading (Q5) → approved 2026-12-29 |
| SLC-14 | **Everything Lytro sends from then on uses the new link:** SMS, emails, share sheets, QR codes, labels, Meta feed product links, sitemap and canonical tags. What was already sent works while the old link works. Tracking and payment links keep finding their order after that (build risk, section 8). | reading; tracking: Q6 |
| SLC-15 | **The dashboard follows:** `app.lytro.app/<old>/…` leads to `/<new>/…` while the old link works. Other devices pick up the new link at their next load. | reading → approved 2026-12-29 |
| SLC-16 | **The console** changes a link or renames a shop by the same rules, with a reason for the audit log. The seller's wait doesn't apply, and a console change neither uses it nor starts it. A taken name shows the shop that holds it. The shop page lists each old link still working with its last day. | reading (Q7) → approved 2026-12-29 |
| SLC-17 | **The owner is told about every change** by a bell notice or push and an email, including a change from another device or by Lytro. | reading (Q8) → approved 2026-12-29 |
| SLC-18 | **Records:** the activity log gets "শপের লিংক বদলানো হয়েছে: <old> → <new>"; the console gets an audit entry; the history table keeps who and when. | reading → approved 2026-12-29 |
| SLC-19 | **A new shop name takes its link along.** As the seller types a name, the link made from it shows under the name field (`SlugService.suggest`, Bangla in English letters, by the same rules as SLC-7). Free and different: "শপের লিংকও বদলে যাবে: <link>" with the owner's line and "পুরনো লিংকই রাখুন" (off); one Save changes both. Taken: "এই নাম আরেকটা শপ নিয়ে নিয়েছে।" with ONE free suggestion (the whole link), a "লিংকের নাম" box with the live check under it (a name, as in SLC-8), and "পুরনো লিংকই রাখুন". Save is off until one is chosen. Inside the wait: "লিংক এখন বদলাবে না, আবার বদলাতে পারবেন 29 Mar 2027 থেকে।" and the name saves alone. Names stay non-unique: a duplicate name is never blocked or warned about. | decided (the follow, one suggestion, the choice); Save off until chosen: reading (Q9) → approved 2026-12-29 |
| SLC-20 | **Which shops may change:** trial and paid shops (grace included). Read-only, locked, suspended and deleted shops can't (view-only); the console can. | reading → approved 2026-12-29 |
| SLC-21 | **Caches after a change:** Cloudflare and the page cache are purged for both hosts (the old slug's tags are read before the change), and `TenantCache` drops both. Again at the old link's last day. | reading → approved 2026-12-29 |
| SLC-22 | **Meta and Google:** Pixel and CAPI don't change. The catalogue's product links switch at the next hourly fetch. Google follows the permanent redirect while it lasts, plus the canonical tags and the sitemap. | reading → approved 2026-12-29 |

## 4. Screens and their words

### 4.1 Dashboard (`docs/brand/lytro-dashboard.html`, phone and desktop, Bangla and English)

These are drawn on the built Settings › Shop details (WhatsApp, Messenger, the Facebook page; phones as built,
`01711234567`). The example is মেঘ ফ্যাশন, whose link `meghfashion981-gmail-com` becomes `megh-fashion` on 29 Dec 2026.
The old link works until 28 Jan 2027, and the next change can be made from 29 Mar 2027. The address bar and the side
column show the link (and a saved name) as it stands; a phone opens at the screen's own place.

| Screen | What it shows |
|---|---|
| `slc-details` | The card, never changed: the link with কপি and "শপের লিংক পরিবর্তন করুন" (pencil). The built line "লিংক একবারই ঠিক হয়; নাম বদলালেও বদলায় না।" is gone: it is no longer true. |
| `slc-edit-empty` | The sheet "শপের লিংক পরিবর্তন করুন": "এখনকার লিংক"; the box "লিংকের নাম", empty, with "যেমন: Megh Fashion"; "একবার বদলালে আবার বদলাতে পারবেন 90 দিন পর।". Save is off. |
| `slc-edit` | "Megh Fashion" typed: "লিংক হবে: megh-fashion.lytro.app ✓" and Save on. |
| `slc-edit-taken` | "Megh": "এই নাম আরেকটা শপ নিয়ে নিয়েছে।" and "এটা নিতে পারেন:" `megh-2.lytro.app`. |
| `slc-edit-reserved` | "support": "এই নামটা নেওয়া যাবে না, অন্য নাম দিন।". |
| `slc-edit-short` | "mf": "কমপক্ষে 3টা অক্ষর দিন।". |
| `slc-edit-none` | "★★★", a name nothing can be made from: "অন্য নাম লিখুন।". |
| `slc-edit-email` | "meghfashion981@gmail.com": "ইমেইল বা ফেসবুক লিংক নয়, শপের নাম দিন।". |
| `slc-edit-bangla` | "মেঘ ফ্যাশন" typed: "লিংক হবে: megh-fashion.lytro.app ✓" and Save on. |
| `slc-edit-same` | "meghfashion981 gmail com" typed: "এটাই এখনকার লিংক।". |
| `slc-confirm` | "লিংক বদলাবেন?", এখন → নতুন, "ফেসবুক পেজ, পোস্ট এবং অ্যাডে সবসময় নতুন লিংক ব্যবহার করুন।", "না" / "হ্যাঁ, বদলান". |
| `slc-done` | The toast "লিংক বদলানো হয়েছে"; the tip (the owner's line); the new link with কপি; "পুরনো লিংক 28 Jan 2027 পর্যন্ত কাজ করবে। ফিরিয়ে আনুন" over the old link; the button off; "আবার বদলাতে পারবেন 29 Mar 2027 থেকে; আগে দরকার হলে লিট্রো সাপোর্টে বলুন।". |
| `slc-locked` | A later visit: the same, without the tip and the toast. |
| `slc-undo-card` | A shop that moved from `megh-fashion` to `megh-fashion-bd`: the old link's date and "ফিরিয়ে আনুন". |
| `slc-undo` | "আগের লিংক ফিরিয়ে আনবেন?", এখন → আবার, the owner's line, "না" / "হ্যাঁ, ফিরিয়ে আনুন". |
| `slc-staff` | Staff: the link with কপি and "লিংক শুধু শপের মালিক বদলাতে পারবেন।". |
| `slc-name-follow` | The name typed as "মেঘ ফ্যাশন হাউস". Under it: "শপের লিংকও বদলে যাবে: megh-fashion-house.lytro.app", the owner's line, and "পুরনো লিংকই রাখুন" (off). |
| `slc-name-saved` | The toast "সেভ হয়েছে · শপের লিংক এখন megh-fashion-house.lytro.app"; the card as `slc-done`. |
| `slc-name-taken` | The name typed as "মেঘ": "এই নাম আরেকটা শপ নিয়ে নিয়েছে।", "এটা নিতে পারেন:" `megh-2.lytro.app`, the box "লিংকের নাম" (empty, "যেমন: Megh Fashion"), and "পুরনো লিংকই রাখুন". The page's Save is off. |
| `slc-name-typed` | The same with "Megh BD" typed: "লিংক হবে: megh-bd.lytro.app ✓", the owner's line, and Save on. |
| `slc-name-wait` | Inside the wait: "লিংক এখন বদলাবে না, আবার বদলাতে পারবেন 29 Mar 2027 থেকে।". |

English: "Change the shop link", "Current link", "Link name", "e.g. Megh Fashion", "The link will be: …", "Another shop
has taken this name.", "You can take:", "This name can’t be used; try another.", "Use at least 3 letters.", "Not an email
or a Facebook link; use the shop’s name.", "Type another name.", "This is the current link.", "After a change, the next one can be made 90 days later.", "Change the link?", "Yes, change it", "Always use the
new link on your Facebook page, posts and ads.", "Link changed", "The old link works until 28 Jan 2027.", "Take it back",
"You can change it again from 29 Mar 2027; ask Lytro support if you need it sooner.", "Take the old link back?", "Yes,
take it back", "Only the shop’s owner can change the link.", "The shop link changes too: …", "Keep the current link",
"Saved · the shop link is now …", "The link won’t change now; you can change it again from 29 Mar
2027.".

Day counts and the "{{days}}" of the settings are written with the file's digits (Latin, "90 দিন"). The page's own "সেভ
করুন" saves the other fields. The link has its own flow, except when a new name takes its link along.

### 4.2 The app (`docs/brand/lytro-seller-app-v2.html`, Bangla only, as the file is)

F-07 is drawn as built, with the web's words.

| Screen | What it shows |
|---|---|
| `SL-01` | The link block with "শপের লিংক পরিবর্তন করুন". |
| `SL-02` | The page "শপের লিংক পরিবর্তন করুন": the box "লিংকের নাম" empty ("যেমন: Megh Fashion"), the wait note, Save off. |
| `SL-03` | "Megh Fashion" typed: "লিংক হবে: megh-fashion.lytro.app ✓". |
| `SL-04` | Taken: the message, `megh-2.lytro.app`. |
| `SL-05` | Lytro's own name. |
| `SL-06` | Too short. |
| `SL-07` | Bangla typed: the link in English letters, Save on. |
| `SL-08` | An email typed. |
| `SL-19` | A name nothing can be made from ("★★★"): "অন্য নাম লিখুন।". |
| `SL-09` | The sheet "লিংক বদলাবেন?" with the owner's line. |
| `SL-10` | Changed: the tip, the new link, the old link's date with "ফিরিয়ে আনুন", the button off, the snackbar "লিংক বদলানো হয়েছে · কপি". |
| `SL-11` | Later: the same, without the tip or the snackbar. |
| `SL-12` | Staff. |
| `SL-13` | A new name: "শপের লিংকও বদলে যাবে", the owner's line, "পুরনো লিংকই রাখুন". |
| `SL-14` | A new name whose link is taken: the message, `megh-2.lytro.app`, the box "লিংকের নাম", "পুরনো লিংকই রাখুন", Save off. |
| `SL-15` | Saved: the snackbar "সেভ হয়েছে · শপের লিংক এখন megh-fashion-house.lytro.app". |
| `SL-16` | A new name inside the wait: the date line. |
| `SL-17` | "আগের লিংক ফিরিয়ে আনবেন?". |
| `SL-18` | The reminder push on the lock screen (the bell has the same notice). |

### 4.3 The console (`docs/brand/lytro-operator.html`, English and Bangla; exact dates)

| Screen | What it shows |
|---|---|
| `slc-op-shop` | The account card's new rows: "Shop name" with Rename, and "Shop link" (`rahimfashion1987-gmail-com.lytro.app`, never changed) with "Change link" / "শপের লিংক পরিবর্তন করুন". |
| `slc-op-change` | The sheet "Change the shop link". The consequence: "The old link keeps working until 28 Jan 2027 (the setting: 30 days), then stops; after that any shop can take the name. Only this shop can take it back meanwhile. The owner gets a notice in the app and an email." Then the current link; the box "Link name" / "লিংকের নাম" with "Rahim Fashion" and "The link will be: rahim-fashion.lytro.app" under it (a name, typed the seller's way); that the seller's wait doesn't apply; the names that are refused; the reason. |
| `slc-op-taken` | "Rahim": "Another shop has taken this name: Rahim Electronics (rahim.lytro.app). Free: rahim-2.lytro.app". Change link is off. |
| `slc-op-changed` | The toast "Link changed: rahim-fashion.lytro.app". The row: "changed today by ops@lytro.app" and "Old link … works until 28 Jan 2027; after that it stops and any shop can take the name." |
| `slc-op-rename` | "Rename the shop": the name "Rahim Fashion House"; "The shop link changes too: rahim-fashion-house.lytro.app. The old link works until 28 Jan 2027."; "Keep the current link" / "পুরনো লিংকই রাখুন"; "Names need not be unique; only links are."; the reason. |
| `slc-op-settings` | Settings › "Shop links" / "শপের লিংক". Row one: "How long an old link keeps working" / "পুরনো লিংক কতদিন ধরে রাখা হবে": 30 days, with a note (a new value applies to links changed after it; the reminder goes 7 days before, and not at all below 8 days). Row two: "Wait between a shop’s own link changes" / "শপ নিজে কতদিন পরপর লিংক বদলাতে পারবে": 90 days. |
| `slc-op-setting-hold` | The first row being changed inline, with the reason. |

## 5. Every case, with my reading

| Case | Reading |
|---|---|
| The name is held by another live shop | "এই নাম আরেকটা শপ নিয়ে নিয়েছে।" with the one free suggestion. Save is off. |
| The name is another shop's old link that still works | Exactly the same message. The shop isn't named. |
| The name is another shop's old link that has stopped | Free. The old links now open this shop (SLC-4). |
| A deleted shop's link within its 30 days (LIF-21) | Taken, with the same words. After that it is free, as today. |
| Lytro's own names (www, app, api, pay, admin, staging, support, lytro …, the dashboard's paths) | "এই নামটা নেওয়া যাবে না, অন্য নাম দিন।". |
| Spaces, capitals and signs in the name | Fine: the box takes a name; the link is made from it (lower case, other signs one "-"), shown under the box. |
| Too short or too long | Under 3: "কমপক্ষে 3টা অক্ষর দিন।". A longer name is cut at a word, as sign-up does, to 30. |
| Bangla typed | Written in English letters by sign-up's rule (`banglaToLatin`, #458): "লিংক হবে: megh-fashion.lytro.app ✓". |
| A name nothing can be made from (only signs or emoji) | "অন্য নাম লিখুন।". |
| ".lytro.app" or a whole link pasted (`megh.lytro.app`, `https://megh.lytro.app/p/…`) | Only the name part is kept, silently. |
| An email or a URL typed ("@", "http", "www.", "facebook.com") | "ইমেইল বা ফেসবুক লিংক নয়, শপের নাম দিন।". Refused. |
| Digits only | Allowed. |
| The same as now | "এটাই এখনকার লিংক।". |
| Changing back to the link just left, while it works | Allowed as a take-back, even inside the wait; the wait keeps its date (SLC-11). The link left this time works for the hold days. |
| Changing back after the old link stopped | Like any free name, if nobody has taken it; the wait applies. |
| Changing twice over time (A → B, then later B → C) | Each old link that still works leads straight to C, in one hop. |
| Within the wait | The button is off and the date shows. The server refuses too. Support can change it in the console. |
| A mistake right after a change | Take back the old link (SLC-11), or ask support. |
| A new name whose link is free | "শপের লিংকও বদলে যাবে" with "পুরনো লিংকই রাখুন" off; one Save (SLC-19). |
| A new name whose link is taken, reserved or invalid | The message, the one suggestion (none for a reserved or invalid base), the field, and "পুরনো লিংকই রাখুন"; Save off until one is chosen. |
| A new name that gives the same link as now (case, spaces, signs) | Nothing about the link is shown or changed. |
| A new name that gives the shop's own old link that still works | Offered as free; it takes it back (SLC-11). |
| A new name with nothing to make a link from | No suggestion: "অন্য নাম লিখুন।" and the "লিংকের নাম" box. |
| A new name inside the wait | "লিংক এখন বদলাবে না, আবার বদলাতে পারবেন … থেকে।"; the name saves alone. |
| A new name typed by staff | The name saves alone, with "লিংক শুধু শপের মালিক বদলাতে পারবেন।". |
| Two shops with the same name | Allowed; only links are unique. No warning. |
| Two shops saving names that give the same link at once | The first wins. The other is shown the taken message and a free suggestion before anything saves. |
| Existing shops | Nothing changes in bulk. Only a link change or a name saved from now on does anything. |
| A trial shop | May change. |
| Grace | May change. |
| Read-only, locked or suspended | Can't. The console can. |
| Deleted | Can't. LIF-21 as today. |
| A shop with its own domain | The domain stays the main address. The old Lytro link leads to it while it works. No DNS change (SLC-13). |
| Orders in transit with printed labels; SMS already sent | Links work while the old link works. After that, tracking and payment links keep finding their order by their code (section 8, risk). Other paths show "এখানে কিছু নেই", or the new owner's pages. |
| Facebook posts and ads with the old link | They work until the old link's date; then they break. Hence the owner's line on every confirm and the reminder. |
| Google | It follows the redirect while it lasts, then drops the old URLs. |
| The reminder | Sent once, 7 days before the old link stops (bell and push, no SMS). None when the hold setting is under 8 days. |
| The operator changes the hold setting | It applies to links changed after; old links keep their date. |
| The operator changes the wait setting | It applies from each shop's next change. |
| Staff open the screen | The link with Copy and the staff line. |
| The seller app | The same flow; after a change the app reloads the shop. |
| The browser app installed on a phone, bookmarks, push links | They lead to the new path while the old link works. |
| A dashboard tab left open on the old path | It moves to the new path on its next load. |
| Two requests at once (a double tap, or the web and the app) | One change, under the shop's row lock. The second is refused and shows the locked card. |
| A shopper's cart on the old link | Their next page opens the new link with an empty cart (it is kept per host). Accepted (Q10). |
| Hoarding names | At most one name held at a time per change, for the hold days; the wait limits changes. |
| The seller's own API keys listing the old origin | The new origin is added beside it automatically. |
| Payment links and the Listener | Not affected. |
| The console's shop search | Finds a shop by an old link while it works. |

## 6. Screens by file (for the build's comparison)

- **Dashboard:** `slc-details`, `slc-edit-empty`, `slc-edit`, `slc-edit-taken`, `slc-edit-reserved`, `slc-edit-short`,
  `slc-edit-none`, `slc-edit-email`, `slc-edit-bangla`, `slc-edit-same`, `slc-confirm`, `slc-done`, `slc-locked`, `slc-undo-card`,
  `slc-undo`, `slc-staff`, `slc-name-follow`, `slc-name-saved`, `slc-name-taken`, `slc-name-typed`, `slc-name-wait`.
- **App:** `SL-01`..`SL-19`.
- **Console:** `slc-op-shop`, `slc-op-change`, `slc-op-taken`, `slc-op-changed`, `slc-op-rename`, `slc-op-settings`,
  `slc-op-setting-hold`.
- The existing `shopdetails`, `ux-shop-contact`, `tv-shopdetails` (web), `F-07` (app) and the console's own screens are
  left as they are. The build points their comparisons at the new screens.

## 7. Open questions for the owner -- all answered 2026-12-29

Each question came with my reading, which is what the sketch draws. **The owner approved the sketch on 2026-12-29 ("the
shop link change is ok"): every reading below stands as drawn.** The date format was asked apart and answered the same
day: "28 Jan 2027", as drawn, in Bangla and English alike.

1. **Who:** the owner only, not staff with the settings permission? *Reading: owner only (SLC-1).*
   **Answered: yes, the owner only.**
2. **The first change:** may it be made at any time, with the wait counting from it? *Reading: yes.*
   **Answered: yes.**
3. **Taking back the link just left, while it still works:** allowed inside the wait, with the wait keeping its date?
   *Reading: yes ("ফিরিয়ে আনুন", `slc-undo`, `SL-17`).*
   **Answered: yes.**
4. **A hold setting under 8 days:** no reminder? *Reading: none.*
   **Answered: none.**
5. **Own domain:** may the build make its TXT record independent of the link, so a link change never needs a DNS change?
   *Reading: yes. Domains verified with the old value keep working while they stay active.*
   **Answered: yes.**
6. **Tracking and payment links after the old link stops:** do they still open their order by their code, on whatever host
   they arrive at? *Reading: yes. Every other path breaks, as decided.*
   **Answered: yes.**
7. **The console:** may it change a link or rename a shop by the same rules, with a reason, without the seller's wait, and
   without using it? *Reading: yes (SLC-16).*
   **Answered: yes.**
8. **Telling the owner** about every change (bell or push, and email)? *Reading: yes.*
   **Answered: yes.**
9. **A new name whose link is taken:** is Save off until the seller picks the free one, types one, or ticks "পুরনো লিংকই
   রাখুন" (nothing preselected)? *Reading: yes.*
   **Answered: yes.**
10. **Carts:** a shopper's open cart on the old link starts empty on the new one, as with an own domain today. Is that
    acceptable? *Reading: accepted.*
    **Answered: accepted.**
11. **Junk links today:** a one-time Home card for shops whose link looks like an email, a URL or a phone? *Reading: not
    in this build.*
    **Answered: not in this build.**
12. **Does a name-follow count as the shop's change for the wait?** *Reading: yes, the same as a manual change.*
    **Answered: yes.**

Settled on 2026-12-29 and removed from this list: the button's words, "লিংক" everywhere, the old link's life (configurable,
30 days, then broken), the wait (configurable, 90 days), no SMS, one suggestion, the "পুরনো লিংকই রাখুন" choice, non-unique
names, the confirm's one line, the date instead of a countdown, and a name box instead of typing the link.

## 8. Build notes (what the build PR will touch; no code here)

- **Database (one migration, expand only, readers first; follow the migration PR checklist):**
  - A new table `control.tenant_slug_history`: `slug` varchar(30), `tenant_id`, `changed_at`, `works_until` (the
    change's moment + the hold setting, fixed at the change), `changed_by_kind` (owner | operator), `changed_by_id`,
    `reason`. Unique on `slug` while `works_until` is in the future.
  - Replace the `tenants_slug_immutable` trigger's `WHEN`. It keeps refusing every write except LIF-21's case and one
    made with a transaction-local setting that the change service sets.
- **Settings:** two platform settings in `control.platform_settings`, NOT new `RateKey`s (the released `z.enum(RateKey)`
  would refuse an unknown key): `shop_link_hold_days` (30) and `shop_link_change_wait_days` (90). Show them in the
  console's Settings under "Shop links". Seller words take the numbers.
- **One definition:** in `@lytronix/validators`, the email/URL test and the reminder's 7 days. Move `banglaToLatin` there
  from the dashboard so the app writes Bangla the same way.
- **Availability:**
  - `SlugRepository.findUnavailable` also reads history rows still working, which keeps sign-up right too.
  - A shop-aware check returns free | own_old (still working) | same | taken | reserved | format | email_like, plus
    sign-up's ONE suggestion (`firstAvailable`, unchanged).
  - Endpoints: `GET /shop/link/check?address=`, `PUT /shop/link`, and `POST /shops/:id/link` with a reason.
  - The shop-details save takes an optional link (or "keep"), so a name and a link save as one.
  - Every link box takes a name and reuses sign-up's making (`ShopSlug.suggest` / `usableShopAddress`, moved to
    `@lytronix/validators` with `banglaToLatin`); a pasted host or URL is cut to its name part first.
- **The change (a class with injected dependencies):**
  - Guards: owner only; the shop's state; the wait (except an operator, and a take-back of a link still working).
  - Under the shop's row lock: the old slug goes into the history with `works_until`, the new slug is written, the new
    origin is added to the storefront key's and public keys' `websites`, the activity line and audit entry are written,
    and the notices are queued.
  - After commit: purge both hosts (Cloudflare tags read before the update, the page cache, `TenantCache`).
- **Resolving an old link:**
  - When `findBySlug` misses, a history row still working gives the shop. `StorefrontContextService` answers with
    `mainHost` = the own domain while it serves, else `<current>.lytro.app`, so `mainAddressTarget`'s 308 fires for every
    path.
  - The middleware redirects before the page cache or the edge render answers.
  - From `works_until` on, the host misses again and shows `NothingHerePage`. Purge both hosts at that moment (a daily
    job).
  - An old host's `/sw.js` answers with a worker that removes itself, not a redirect.
- **The reminder:** a daily job sends one bell notice and push 7 days before `works_until` (none when the hold setting is
  under 8 days). No SMS.
- **Risk (owner's point): links sent in SMS, on labels and in payment pages must keep finding the right order after the
  old link stops.** Tracking codes and payment tokens are platform-unique. A `/track/<code>` or payment path on any host
  that doesn't hold it looks the code up and opens its own shop's current address. Product, category and landing paths
  get no such help. Test this with a released name taken by another shop.
- **Dashboard (TEN-31):** a path with an old slug that still works redirects to the current one. The manifest and icon
  routes accept it. After a change or a name save, the shell reloads `me` and the shop.
- **Own domain:** make the TXT value independent of the link (for example, a fixed per-shop code) for new domains. Accept
  the old `lytro=<slug>` for domains already verified while they stay active (an active domain can't be claimed by another
  shop, TEN-12).
- **Screens and words:**
  - Dashboard: `shop-details.tsx` (the card, the sheet, the dialog, the name's line) and `menu` bn/en (`shopLinkNote`
    removed).
  - App: F-07, the new page, the sheets and `shop-details/words.ts`. The app part ships in the next APK; an older app
    still shows the link read-only.
  - Console: `account-card.tsx`'s rows, the panels, the settings group, i18n and audit words.
- **Tests:**
  - Unit: every check state, the guards, the take-back, two requests at once, the resolver until and after `works_until`,
    tracking by code after release, the reminder job (and none under 8 days), settings changes not moving old dates.
  - e2e compare pairs for every new screen.
  - Prove that `dist/main.js` boots.
- **Release:** nothing to switch on and no production data to change. The settings start at 30 and 90.

### 8.1 As built (2026-12-30)

- **One name held at a time:** PostgreSQL can't make a partial unique index on "works_until is in the future" (`now()` is
  not immutable). The change takes the shop's row lock and an advisory lock on the name it takes, the check reads the
  history's working rows, and the live slug stays unique; a released name is free with no clean-up job.
- **The redirect** is answered where the own domain's already is: the storefront's root layout leads every page of a
  host that isn't the shop's main address there (308), and the server names the current link as the main address of an
  old link still working. The page cache and the edge keep only 200 pages, and both hosts' kept pages are purged at the
  change, so no kept copy answers the old host.
- **The TXT record** asks for `lytro=<code>`, the shop's fixed code (16 hex of a hash of its ID). The check still takes
  `lytro=<link now>`, and for an active domain every link the shop left.
- **The reminder** goes at 10:00 Dhaka time on the day 7 days before the old link stops (the lifecycle tick, every
  5 minutes); the release purge within 5 minutes of the stop.
- **Notices** use the account notice kind (`account_notice`), which the previous release already reads; the change and
  the reminder add no new kind.

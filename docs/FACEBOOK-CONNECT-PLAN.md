# Facebook connect: the plan

**Sketch:** `fc-*` screens in `docs/brand/lytro-dashboard.html` (seller) and `fcc-*` in `docs/brand/lytro-operator.html` (console). PNGs are in `Desktop/Lytro screenshots/facebook-connect/`.

**Status:** sketch. The owner answered §10 on 2026-12-02, and the answers are applied below. The screens await the owner's look. There's no code yet.

**Supersedes** the Facebook half of `docs/BULK-ADD-AND-FB-IMPORT-PLAN.md` (BA-10 to BA-14, branch `docs/bulk-add`). The gallery bulk add stays there, unchanged.

## 1. Why

On 2026-12-02 the owner asked for "facebook connect, page import, meta pixel, capi setup automatically".

**The problem today:**
- Sellers type a Pixel ID and paste a Conversions API token by hand. They also add the catalogue feed in Commerce Manager by hand.
- RF Fashion House could not finish this on a phone.
- Half the real shops never added a product, although their products are already on their Facebook page.

**What the owner decided, 2026-12-01 and 2026-12-02:**
- **Import is automatic, with a safety net:**
  - confident posts go live;
  - the rest wait as hidden drafts;
  - non-products are skipped;
  - one summary, a "দাম দিন" flow, and an undo.
- **No AI.** Rules read the name, price and sizes. When there are two prices, Lytro asks and never guesses.
- **Media is copied into Lytro at import time**, because Facebook's links expire.
- **One record per post**, so nothing is imported twice. An imported product is the seller's own copy from then on.
- **Posting to the page and the Messenger/WhatsApp inbox come later.** This design leaves room for them.

## 2. What one tap does

```
Settings › Facebook ও Meta › "Facebook কানেক্ট করুন"
  └─ Meta's own window (Meta Business Extension): the seller logs in, then picks or creates
       their business, their PAGE, a Pixel (dataset) and a catalogue
  └─ back in Lytro, "সব ঠিক করা হচ্ছে…" (about 10 s, server side):
       1. Pixel ID saved. Server events now go with the business's own key
          (a system-user token), so no token is pasted.
       2. Lytro's catalogue feed is added to the catalogue as an hourly scheduled feed.
       3. The Pixel is linked to the catalogue, so retargeting can match products.
       4. The page is saved for importing.
  └─ Connected card: page ✓ · Pixel ✓ · server events ✓ · catalogue ✓ (N products)
       └─ "পেজ থেকে প্রোডাক্ট আনুন" ─► import (FC-20 onwards)
```

## 3. Research findings

These were checked on 2026-12-02. Every "confirm" item gets tested in Development mode before the build relies on it.

| Question | Finding | Confidence |
|---|---|---|
| What Meta's window sets up | Meta Business Extension (MBE, formerly FBE) is "a popup that allows users to easily set up the Meta Pixel, Catalog, and Shops". The assets are the business, a Page, an Instagram profile, a Pixel and a catalogue. The catalogue is optional, but catalogue ads need it. | Documented |
| What Lytro gets back | After install, Lytro reads asset IDs from `fbe_business/fbe_installs` (by our `external_business_id`): page ID, business ID, ad account ID, catalogue ID and pixel. The user token from Business Login can be exchanged for the **business's system-user token**, which also gives Page tokens. | Documented; **confirm** the exact pixel field |
| Access levels Lytro needs on assets | Catalogue MANAGE, Pixel EDIT; an ad account (MANAGE) only if ads are used later. | Documented |
| Scopes | Business Login for MBE needs `manage_business_extension`, plus `catalog_management` (and `ads_management` for ads, which is not needed now). | Documented |
| Page-post reading in the **same** window | `pages_show_list` and `pages_read_engagement` are normal permissions requested through the login scope. **Not confirmed** that MBE's Business Login accepts them in one window. Fallback: a second short "Facebook Login for Business" step when the seller first imports ("পোস্ট পড়ার অনুমতি দিন"). The sketch draws the one-window case and plans the fallback (FC-9). | **Confirm in Development mode** |
| Feed into the catalogue by API | `POST /{catalog_id}/product_feeds` with `name` and `schedule {url, interval}` (+ `hour`, `timezone`) creates a scheduled feed. "Scheduled feeds do not support uploads more frequently than once per hour." Store the feed ID. | Documented |
| Pixel ↔ catalogue link by API | `POST /{catalog_id}/external_event_sources` with the pixel ID. The Diagnostics API reports `CATALOG_NOT_CONNECTED_TO_EVENT_SOURCE` when the link is missing. | Documented |
| Reading the page's posts | `GET /{page-id}/published_posts` with a Page token holding `pages_read_engagement`. It returns "approximately 600 ranked, published posts per year", which is plenty for 90 days. | Documented |
| Before review (Development mode) | "If your app will only be used by app users who have a role on the app itself, App Review is not required." Testers "can grant the app any permission while it is in development." Up to 50 testers, or 500 once the business is verified. | Documented |
| To let every seller use it | Advanced Access needs **Business Verification**, then **App Review** (a screencast of each permission in use, the privacy policy and a data-deletion URL). MBE also has an **Integration Review** in its Developer Panel: Meta's standard app review, permission checks, the MBE setup and app quality. Lytro reads other businesses' data, so it also needs **Tech Provider** status and **access verification**, which come after Business Verification + App Review. | Documented |

**Still unconfirmed, to test first:**
- whether one window grants page reading;
- the exact pixel field returned;
- how MBE treats a page owned by a personal profile rather than a business portfolio. Many Bangladeshi pages are like that, and MBE may ask the seller to choose or create a business. This is drawn in `fc-dialog`.

**Sources:**
- [Meta Business Extension overview](https://developers.facebook.com/docs/facebook-business-extension/fbe/overview)
- [MBE product page](https://developers.facebook.com/products/business-apps/)
- [Get Asset IDs and Access Token](https://developers.facebook.com/docs/facebook-business-extension/fbe/guides/get-features)
- [MBE Business Login](https://developers.facebook.com/docs/facebook-business-extension/fbe/get-started/business-login)
- [MBE Integration Review](https://developers.facebook.com/docs/facebook-business-extension/fbe/integration-review)
- [MBE FAQs](https://developers.facebook.com/products/business-apps/faq/)
- [Scheduled feeds](https://developers.facebook.com/docs/marketing-api/catalog/guides/scheduled-feeds)
- [product_feeds](https://developers.facebook.com/docs/marketing-api/reference/product-catalog/product_feeds)
- [external_event_sources](https://developers.facebook.com/documentation/ads-commerce/marketing-api/reference/product-catalog/external_event_sources)
- [Page published_posts](https://developers.facebook.com/docs/graph-api/reference/page/published_posts/)
- [Pages API posts](https://developers.facebook.com/docs/pages-api/posts)
- [App roles](https://developers.facebook.com/docs/development/build-and-test/app-roles)
- [Access levels](https://developers.facebook.com/documentation/development/graph-api/overview/access-levels)
- [Permissions](https://developers.facebook.com/documentation/development/permissions)
- [Tech Provider](https://developers.facebook.com/documentation/business-messaging/whatsapp/solution-providers/get-started-for-tech-providers)
- [Access verification](https://developers.facebook.com/blog/post/2022/06/02/access-verification-process-for-tech-provider-apps/)

## 4. Decisions

"Owner" marks the owner's decision. "Default" marks my default, which the owner can change.

**Connect**

| ID | Decision | Who |
|---|---|---|
| FC-1 | **Where.** A top card on Settings › Facebook ও Meta: "Facebook কানেক্ট করুন". It lists what one tap sets up (page, Pixel, server events, catalogue). Home's checklist gains the step "Facebook কানেক্ট করুন" (`fc-home`). | Default |
| FC-2 | **Today's manual fields stay**, folded under "নিজে দিন (অ্যাডভান্সড)": the Pixel ID, the Conversions API token and the feed link with its four steps. They work exactly as built. A shop can use either way, never both at once (FC-6). | Default |
| FC-3 | **One page per shop.** One Facebook account may connect different pages to different Lytro shops. **A page already connected to another Lytro shop is refused** (`fc-page-taken`), which shows the other shop's name only to its own team. | Default |
| FC-4 | **What Lytro keeps:** business ID, page ID, name and picture, pixel ID, catalogue ID, Lytro's feed ID in that catalogue, the system-user token (sealed like courier keys, never shown, never logged) and the granted scopes. No ad account is used now. | Default |
| FC-5 | **After the window ("সব ঠিক করা হচ্ছে…", `fc-setting-up`)** Lytro runs the four steps of §2. Each step is ticked as it finishes. A step that fails (Meta down or rate-limited) is retried by itself for an hour, and the card names the step (`fc-meta-down`). What already succeeded stays. | Default |
| FC-6 | **A Pixel ID typed by hand before:** connecting asks first (`fc-replace-pixel`): "আগের পিক্সেল ১২৩৪…৩৪৫৬ বদলে নতুনটা বসবে". The manual token is deleted, because the business key replaces it. Keeping the old pixel is possible by choosing it inside Meta's window. | Default |
| FC-7 | **Server events with a connection** go through the business's system-user token. One rule chooses the key: the connection's key if connected, else the manual token, else none. It lives in one place on the server. | Default |
| FC-8 | **The connected card (`fc-meta-connected`)** shows the page name and picture, and a "ফেসবুকে দেখুন" link. Then:<br>• Pixel ✓ (ID)<br>• server events ✓ (last accepted time)<br>• catalogue ✓ (N products, Facebook's last read)<br>• buttons "পেজ থেকে প্রোডাক্ট আনুন" and "ডিসকানেক্ট". | Default |
| FC-9 | **Permissions only partly granted** (the seller unticks something in Meta's window): the card shows what works and what doesn't (`fc-partial`), with "অনুমতি দিন" opening Meta's window again for the missing part. Without page reading the import is off; without the catalogue, only catalogue ads are off. **If MBE can't grant page reading in one window**, the first import opens the short second window from this same row. | Default; the fallback window: **owner, 2026-12-02 ("OK")** |
| FC-10 | **Expired or revoked access** (password change, the app removed in Facebook, a business admin change): a daily check, plus any refusal from Meta, marks it ended. It then shows:<br>• a red banner on Settings › Facebook ও Meta and Home: "ফেসবুকের সংযোগ শেষ হয়েছে · আবার কানেক্ট করুন";<br>• a bell notice and an email (`fc-expired`).<br>Server events stop, while the browser Pixel keeps working, because it needs no key. | Default |
| FC-11 | **Disconnect (`fc-disconnect`):**<br>• Lytro uninstalls itself from the seller's business (MBE uninstall) and deletes its keys.<br>• Server events stop. The browser Pixel ID stays, so page events still go; the seller can remove it under "নিজে দিন".<br>• Imported products stay; they're the seller's.<br>• **The seller's own Facebook page, Pixel and catalogue stay in their Meta account.** The catalogue keeps reading Lytro's feed link until the seller makes a new link.<br>Recorded in Activity. | **Owner, 2026-12-02 ("YES")** |
| FC-12 | **Who:** only people with `settings:manage` (the owner and permitted staff), as today. Others see no Facebook ও Meta row and no Home step. | As built |
| FC-13 | **Plans:** ad tracking has no plan gate today (the controller checks only `settings:manage`), so every plan, including Trial and pay-as-you-go, may connect. The console's global switch (FC-40) controls who sees it while Meta's review is pending. | As built + FC-40 |
| FC-14 | **Shop states:**<br>• A read-only, locked or archived shop can't connect or import; the card says the shop must be active first.<br>• A connected shop that lapses keeps its connection: server events follow today's rules for a lapsed shop, and importing waits.<br>• **Operator setup mode** (OPERATOR-CREATED-SHOPS-PLAN) refuses it, because it's the seller's own Facebook (`fc-setup-mode`). | Default |
| FC-15 | **Data-deletion callback** (Meta requires one):<br>• `POST api.lytro.app/v1/meta/data-deletion` with Meta's signed request. It deletes that Facebook user's connection keys and post records, and answers with a confirmation code and a status link `lytro.app/facebook-data-deletion?code=…`.<br>• Imported products are the shop's own content and stay unless the seller deletes them; the status page says so.<br>• MBE's uninstall webhook also ends a connection. | Default |

**Import**

| ID | Decision | Who |
|---|---|---|
| FC-20 | **Start (`fc-import-start`):**<br>• **How far back:** 30, **90 (default)** or 365 days.<br>• **"নিশ্চিত প্রোডাক্ট নিজে থেকে চালু করুন":** on by default.<br>• A **storage estimate**: "আনুমানিক ১৪০ MB · আপনার বাকি ৩২০ MB".<br>• With pay-as-you-go fair use on, the most it can cost.<br>Then "শুরু করুন". | Owner (90 days, auto) + default |
| FC-21 | **Reading:** the page's posts within the period, newest first, through a queue a few at a time. The seller can leave; Products shows the progress (`fc-importing`). | Owner |
| FC-22 | **Skipped automatically,** each with a reason the seller can see (`fc-skipped`):<br>• shares and text-only posts;<br>• "স্টক শেষ" or "sold out";<br>• delivery-proof posts ("ডেলিভারি দেওয়া হলো", parcels);<br>• reviews and feedback screenshots;<br>• notices and greetings ("অফিস বন্ধ", "ঈদ মোবারক").<br>A review or notice post **that has a price** isn't skipped; it becomes a draft. "এটা প্রোডাক্ট" on a skipped post brings it in as a draft. | Owner |
| FC-23 | **Duplicates merged:** a re-post with the same cleaned text, or half or more of the same photos (a small image fingerprint), becomes **one** product from the newest post. The summary says "৩টা পুরনো পোস্ট একই প্রোডাক্টের, একসাথে করা হয়েছে". | Owner |
| FC-24 | **Confident = goes live by itself:**<br>• photos or a video;<br>• **exactly one** clear price;<br>• a usable name;<br>• not a duplicate;<br>• auto-publish on;<br>• the plan and storage allow it. | Owner |
| FC-25 | **Everything else is a hidden draft** that shoppers never see: no price, two prices, no usable name, or the product or fee limit reached. The summary leads with "দাম দিন". | Owner |
| FC-26 | **The summary (`fc-import-summary`):** "৪২টা পোস্ট পড়া হয়েছে → ৩১টা প্রোডাক্ট। ২৪টা চালু ✓ · ৭টায় দাম দরকার · ১১টা বাদ". The live ones show as thumbnails. "দাম দিন (৭)" starts the price flow. A "বাদ" link lists the skipped posts with reasons. "এই ইমপোর্ট বাতিল করুন" is the undo. | Owner |
| FC-27 | **The price flow (`fc-price`, `fc-price-two`):** one draft at a time, showing:<br>• the post's photo and its own words, quoted;<br>• the price field, or **the post's prices as chips to tap** when there are two ("৳১২৫০ · ৳৯৯০, কোনটা?"), never guessed;<br>• name and sizes to check;<br>• "সেভ করে পরেরটা" and "এখন না".<br>Progress reads "৭টার মধ্যে ৩". | Owner |
| FC-28 | **Undo deletes (`fc-undo`, `fc-undone`).** "এই ইমপোর্ট বাতিল করুন" **deletes** the products that import made, **with their photos and videos**, so the storage comes back. The posts go back to "new", so they can be imported again. Deleting can't be undone, and the confirm sheet says so.<br>• **A product that already has an order is not deleted.** It's kept, and the result names it: "২টা প্রোডাক্টে অর্ডার আছে, সেগুলো রাখা হলো".<br>• **Products the seller edited after the import are still deleted.** The confirm sheet warns first: "৩টা আপনি পরে বদলেছেন — সেগুলোও মুছে যাবে".<br>• **Any time:** undo stays on that import's summary for as long as any of its products remain, and acts on the ones still there. | **Owner, 2026-12-02 ("undo deletes")** + defaults (the cases) |
| FC-29 | **Every photo is a design** (PHOTO-DESIGNS: photo × size = variant). A post with N photos becomes **one** product with N designs. With sizes M–XL and 4 photos, that's 4 designs × 3 sizes = 12 variants.<br>• Designs are named "ডিজাইন ১…N". **Colour words in the text are never matched to photos** (no guessing): they stay in the description, and the seller can rename the designs.<br>• **One photo** makes a plain product, with no designs.<br>• **A video** goes to the product's video slot, never a design. Its poster is the cover when there's no photo (STO-09).<br>• **Every design has the same price.**<br>• **Angles of the same item still become separate designs.** The seller fixes that on the product with the built photo choices, "একই ডিজাইনের আরেকটি ছবি" or "এটি ডিজাইন নয়" (PD-3). The summary and the price flow say so. | **Owner, 2026-12-02 ("every photo is a design")** + defaults (the cases) |
| FC-30 | **Stock is left empty** (not counted), and orders come in anyway (#448). There's **no category**: the home page shows every product. | Default |
| FC-31 | **Media** is downloaded at import, the largest photo size Facebook offers. Videos go through the 720p step and show "ভিডিও আসছে…" until ready (`fc-products`). It all counts against storage. | Owner |
| FC-32 | **Storage full mid-import (`fc-storage-full`):** the import stops. The products made so far stay, and the remaining posts stay "new". "আবার শুরু" continues after space is freed or the plan is raised. | Default |
| FC-33 | **Plan product limit or pay-as-you-go balance reached:** the rest wait as drafts, with the reason and the way to raise it (BA-9 / BA-16's pattern). | Default |
| FC-34 | **The record:** one row per (shop, Facebook post ID) with a status: new, imported, draft, skipped (with reason), duplicate or failed. Nothing is imported twice. The next import starts with the new posts on top, and "শুধু নতুন পোস্ট" is the default. | Owner |
| FC-35 | **Imported products are independent copies.** Editing or deleting the Facebook post never changes the product, and the reverse is also true. A product page has no "from Facebook" mark for shoppers; the seller's Products list shows a small Facebook mark on rows that came from a post. | Owner + default |
| FC-36 | **Later, not drawn:**<br>• a new post on the page becomes a draft automatically (Page webhooks, `pages_manage_metadata`);<br>• posting a Lytro product to the page;<br>• the Messenger and WhatsApp inbox.<br>The connection is stored so these can reuse it. | Owner |

**Console**

| ID | Decision | Who |
|---|---|---|
| FC-40 | **Settings › Meta অ্যাপ (`fcc-settings`):**<br>• the App ID and the Business Login configuration ID; MBE's setup values (business type e-commerce, currency BDT, time zone Asia/Dhaka);<br>• the app secret in `server.env` (`META_APP_SECRET`), never in the database;<br>• **"Facebook কানেক্ট দেখান": Off / শুধু এই শপগুলো (a list of shops) / সব শপ.** It starts on "শুধু এই শপগুলো", because only app-role people can connect until Meta's review;<br>• a "যাচাই করুন" check that prints a result code, never the secret. | **Owner, 2026-12-02 ("YES")** (the starting value) + default |
| FC-41 | **The shop page's Facebook card (`fcc-shop`):** the page (a link), who connected it and when, Pixel ID, catalogue ID, the key's status and last check, and the last import ("৩১ প্রোডাক্ট · ৭ খসড়া · ১১ বাদ"). It's read-only. Support explains; it never acts in the seller's Facebook. | Default |

## 5. Import rules (no AI)

**Digits.** Bangla digits ০–৯ are read as 0–9. Commas inside numbers are dropped ("১,২৫০" → 1250).

**Price candidates.** A whole number from 50 to 500,000 counts as a candidate when either:
- **after it** comes ৳, টাকা, tk, taka, Tk or /- ("১২৫০/-", "1250tk"); or
- **before it**, within a few words, comes ৳, দাম, মূল্য, price, প্রাইস or রেট ("দাম: ১২৫০", "Price 950").

**Not prices:**
- numbers next to ডেলিভারি, delivery, চার্জ or charge;
- phone numbers (11 digits from 01, or +88…);
- sizes (28–46 next to সাইজ or size);
- percentages ("২০% ছাড়");
- counts ("৫০০+ অর্ডার");
- dates.

**What happens with the candidates:**

| Post | Result |
|---|---|
| Exactly one distinct price | The price |
| Two or more distinct ("৳১২৫০ · অফার ৳৯৯০", "১২০০-১৫০০") | **Ask, never guess** (FC-27) |
| No price ("দাম জানতে ইনবক্স") | Ask |

**Sizes:**
- S, M, L, XL, XXL, XXXL and 2XL–5XL as separate words;
- "ফ্রি সাইজ" or "free size";
- numbers 28–46 within a সাইজ or size phrase;
- ranges filled in steps: "M-XL" gives M, L, XL; "৩৮-৪৪" gives 38, 40, 42, 44.

No sizes found means one variant per design (or a single variant for a one-photo post).

**Photos.** Every photo of the post is a design (FC-29):
- N photos make N designs, named ডিজাইন ১…N;
- one photo makes no designs;
- a video goes to the video slot.

Variants are designs × sizes, all at the post's one price. Colour words are never matched to photos.

**Name:**
1. Take the post's first line that is not a generic opener (নতুন কালেকশন, নতুন এসেছে, অফার, হট ডিল, আলহামদুলিল্লাহ, ঈদ কালেকশন; one list, the owner adds more) and not a price, size, colour, delivery or contact line.
2. Remove emojis, hashtags, links, phone numbers and the price phrase.
3. Cut it to 60 characters at a word.
4. Fewer than 3 letters left means "no usable name", and the draft asks for one.

**Description.** The post's full text, with hashtags and links removed, and also without phone numbers, delivery-charge lines (the shop's own delivery charges apply) and "ইনবক্স করুন / inbox / মেসেজ দিন" ordering lines, since the product page has its own order button.

**Skip words.** These are kept in one list (one definition), and the owner can add to them later:

| Kind | Words |
|---|---|
| Delivery proof | ডেলিভারি দেওয়া, ডেলিভারি সম্পন্ন, আজকের ডেলিভারি, delivered, পার্সেল |
| Reviews | রিভিউ, ফিডব্যাক, review, feedback, মতামত |
| Notices | নোটিশ, অফিস বন্ধ, ছুটি, অর্ডার বন্ধ, ঈদ মোবারক, শুভ |
| Sold out | স্টক শেষ, sold out, আউট অফ স্টক |

## 6. Cases

**Connecting**

| Case | What happens |
|---|---|
| No page at all | `fc-no-page`: "আপনার কোনো ফেসবুক পেজ পাওয়া যায়নি", with how to make one or ask the page's admin to connect. The manual setup stays under "নিজে দিন". |
| Several pages | Meta's window lets the seller pick one (`fc-dialog-pages`). |
| A page already connected to another Lytro shop | Refused (FC-3). |
| A page owned by a personal profile, not a business | Meta's window offers to choose or create a business. The seller follows Meta; Lytro needs nothing more. |
| The seller closes Meta's window | Nothing changes; the card is as before. |
| Partial permissions | FC-9. |
| Expired or revoked | FC-10. |
| Disconnect | FC-11. |
| Meta down or rate-limited | FC-5 (connect); importing waits and retries by itself (FC-21). |
| Staff | FC-12. |
| Plans | FC-13. |
| Shop states and setup mode | FC-14. |
| Pixel typed by hand before | FC-6. |
| The console switch is off, or the shop isn't on the list | The card doesn't show; the manual fields show as today. |

**Importing**

| Case | What happens |
|---|---|
| No posts in the period | "এই সময়ে কোনো ছবির পোস্ট নেই", with a longer period or the gallery option. |
| A video still processing | The product is live with its photos, or a draft if it has only the video, and it shows "ভিডিও আসছে…". |
| Storage full | FC-32. |
| Plan or fee limit | FC-33. |
| A post deleted on Facebook mid-import | It's marked failed, "পোস্টটি আর নেই", and the others continue. |
| A product edited after import, then undo | Still deleted. The confirm sheet says how many were edited before anything goes (FC-28). |
| A product with an order, then undo | Kept, and named in the result: "২টা প্রোডাক্টে অর্ডার আছে, সেগুলো রাখা হলো" (`fc-undone`). |
| Undo after the seller already deleted some by hand | It deletes the ones still there; the storage of those already gone came back when they were deleted. |
| A post with 4 photos and sizes M–XL | One product: 4 designs × 3 sizes = 12 variants, one price (FC-29). |
| A post saying "লাল, নীল, কালো" with 3 photos | Designs ডিজাইন ১–৩. The colour words stay in the description and are never matched to photos. |
| Front, back and close-up photos of one kurti | 3 designs. The summary tells the seller how to make them one design (FC-29). |
| One photo and a video | A plain product with the video in its video slot. |
| Running a second import | It starts with the posts that are still new. Imported, duplicate and skipped posts aren't offered again, except a skipped one the seller taps "এটা প্রোডাক্ট" on. |
| Pay-as-you-go, fair use on | The start screen states the most it can cost; the shop is charged only for products that go live. Drafts cost nothing until they go live. |
| A shopper's link to a removed product | The existing removed-product page (SB-33). |

## 7. Data (expand-only; text + CHECK, no new enum values)

| Table | Content |
|---|---|
| `control.meta_connections` | **One per shop:**<br>• `tenant_id` (primary key), `business_id`, `page_id` (unique among active connections), `page_name`, `page_picture_url`;<br>• `pixel_id`, `catalog_id`, `product_feed_id`;<br>• `token_sealed`, `scopes text[]`;<br>• `status` (active, ended, disconnected), `ended_reason`, `last_checked_at`;<br>• `connected_by`, `connected_at`, `external_business_id`. |
| `tenant.facebook_import_runs` | `id`, `tenant_id`, `started_by`, `period_days`, `auto_publish`, `status` (running, done, stopped, undone), the counts, `started_at`, `finished_at`. |
| `tenant.facebook_posts` | `tenant_id` + `fb_post_id` (unique), `run_id`, `status`, `skip_reason`, `product_id`, `post_created_at`, `photo_fingerprints`. The text isn't kept separately: it becomes the product's description. |

**Also:**
- The isolation registry and the field labels cover every new route.
- The queue is `facebook_import`, a few jobs at a time per shop.
- The sealed token uses `DATA_ENCRYPTION_KEY`, as courier keys do.

## 8. Privacy policy addition (**approved by the owner, 2026-12-02, as written**; a new policy version at build)

**বাংলা**

> **ফেসবুক পেজ সংযোগ।** আপনি "Facebook কানেক্ট করুন" দিলে লিট্রো আপনার বেছে নেওয়া ফেসবুক পেজের নাম ও ছবি, আপনার বিজনেস, পিক্সেল আর ক্যাটালগের আইডি রাখে, আর পেজের পোস্টের লেখা, ছবি ও ভিডিও পড়ে — শুধু আপনি যেসব পোস্ট থেকে প্রোডাক্ট বানাতে চান সেগুলোর জন্য, আর আপনার পিক্সেল, সার্ভার ইভেন্ট ও ক্যাটালগ ঠিক রাখতে। আমরা আপনার ব্যক্তিগত প্রোফাইল, বন্ধু, মেসেজ বা অন্য কারো পেজ পড়ি না। সংযোগের চাবি তালাবদ্ধ অবস্থায় রাখা হয়, কেউ দেখতে পায় না। সেটিংস থেকে ডিসকানেক্ট করলে, বা ফেসবুকের Business Integrations থেকে লিট্রো সরালে, চাবি মুছে যায়। ইমপোর্ট করা প্রোডাক্ট আপনার শপের নিজের, আপনি মুছলেই মুছবে। ফেসবুক ডেটা মোছার অনুরোধ জানাতে: lytro.app/facebook-data-deletion।

**English**

> **Facebook page connection.** When you choose "Connect Facebook", Lytro keeps the name and picture of the Facebook page you pick and the IDs of your business, Pixel and catalogue. It reads the words, photos and videos of that page's posts, only to make the products you choose to import and to keep your Pixel, server events and catalogue working. We never read your personal profile, friends, messages or anyone else's page. The connection key is kept sealed, and no one can see it. Disconnecting in Settings, or removing Lytro in Facebook's Business Integrations, deletes the key. Imported products are your shop's own and are deleted only when you delete them. To ask us to delete your Facebook data: lytro.app/facebook-data-deletion.

## 9. Meta: the owner's part, and the order of work

1. **Now: Business Verification** of the "Lytro" portfolio. The legal name must match the trade licence exactly. It's the slowest step.
2. **The Meta app:**
   - Which one: the existing app from Facebook sign-in, or a new Business-type app in the Lytro portfolio. Tell me which.
   - Add **Facebook Login for Business** and **Meta Business Extension**.
   - Add the owner and 2–3 pilot sellers as **testers**.
3. **Build in Development mode** (only testers connect):
   - Two PRs (**the owner, 2026-12-02: "YES"**):
   - **PR 1, Connect:** MBE, the four steps, the card, disconnect, data deletion, the console settings and card.
   - **PR 2, Import:** reading, rules, summary, price flow, undo.
   - Each PR comes after its screens are approved, in the serial queue.
4. **Record the screencasts** from the working build for App Review + MBE Integration Review. Then Tech Provider / access verification.
5. **After approval:** turn the console switch to "সব শপ".

## 10. Questions for the owner: answered 2026-12-02

1. **Two PRs** (connect first, then import)? **Owner: "YES."** Connect (+ the automatic Pixel, Conversions API and catalogue) comes first, import second (§9).
2. **Disconnect keeps the browser Pixel and the catalogue feed** (FC-11)? **Owner: "YES."**
3. **Albums** (FC-29)? **Owner: CHANGED: "every photo is a design".** A post with N photos is one product with N designs. The cases are in FC-29 and §6.
4. **Undo** (FC-28)? **Owner: CHANGED: undo deletes** (no archive). It deletes the products and their media, so the storage comes back. The cases are in FC-28 and §6.
5. **The console switch starts on "শুধু এই শপগুলো"** (FC-40)? **Owner: "YES."**
6. **A second Facebook window** for reading posts, if Meta's one window can't grant it (FC-9)? **Owner: "OK."**
7. **The privacy text** (§8)? **Owner: APPROVED as written** (with লিট্রো and ইমপোর্ট). It becomes a new policy version at build.
8. **Which Meta app and portfolio** (§9.2)? Still open.

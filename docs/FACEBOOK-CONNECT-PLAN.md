# Facebook connect: the plan

**Sketch:** `fc-*` screens in `docs/brand/lytro-dashboard.html` (seller) and `fcc-*` in `docs/brand/lytro-operator.html` (console). PNGs are in `Desktop/Lytro screenshots/facebook-connect/`.

**Status:** APPROVED by the owner on 2026-12-02 ("approved"): the sketch, the AI privacy sentence and the defaults. Build: PR 1 connect + automatic Pixel/CAPI/catalogue, then PR 2 the AI import. The owner answered §10 on 2026-12-02, and the answers are applied below. On the same day the owner added an AI import, its spend model, and the rules that keep the AI correct (FC-50 to FC-78). The screens await the owner's look. There's no code yet.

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
- **The import uses AI** (the owner, 2026-12-02: "import post from facebook must use ai to create products automatically"). It replaces the no-AI import.
  - A free rule pre-filter runs before the AI.
  - Lytro's code checks every AI answer.
  - The rules fill in whatever the AI can't (FC-50 to FC-78).
  - A price must be quoted from the post's own text. Two prices still ask, and nothing is guessed.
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
       └─ "পেজ থেকে প্রোডাক্ট আনুন" ─► import (FC-20 onwards):
            free pre-filter ─► Gemini reads each post ─► Lytro checks the answer ─► product or draft
            (the rules take over wherever the AI can't: off, over the cap, a failed call, a Trial's later posts)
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
| What one AI read costs (FC-60) | Gemini 3.5 Flash-Lite: $0.30 per million input tokens (photos included) and $2.50 per million output tokens (Google's Gemini API pricing page, checked 2026-11-30). A typical post (text + 4 small photos, about 1,500 tokens in and 150 out) is about $0.0008, or ৳0.10. A heavy one (10 photos) is about ৳0.18. At ৳0.50 a post, a plan's free ৳50 is 100 posts, costing Lytro about ৳10–18. | Estimate; the build meters the real counts |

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
| FC-21 | **Reading,** newest first, a few at a time:<br>1. the **free pre-filter** (§5);<br>2. **the AI reads** each remaining post (FC-50);<br>3. **Lytro checks** the answer (FC-70);<br>4. **the rules** fill whatever the AI can't (§5).<br>The seller can leave; Products shows the progress, marked "AI" (`fc-importing`). | Owner |
| FC-22 | **Skipped automatically,** each with a reason the seller can see (`fc-skipped`):<br>• shares and text-only posts;<br>• "স্টক শেষ" or "sold out";<br>• delivery-proof posts ("ডেলিভারি দেওয়া হলো", parcels);<br>• reviews and feedback screenshots;<br>• notices and greetings ("অফিস বন্ধ", "ঈদ মোবারক").<br>A review or notice post **that has a price** isn't skipped; it becomes a draft. "এটা প্রোডাক্ট" on a skipped post brings it in as a draft. | Owner |
| FC-23 | **Duplicates merged:** a re-post with the same cleaned text, or half or more of the same photos (a small image fingerprint), becomes **one** product from the newest post. The summary says "৩টা পুরনো পোস্ট একই প্রোডাক্টের, একসাথে করা হয়েছে". | Owner |
| FC-24 | **Goes live by itself only with:**<br>• a product (the AI says so);<br>• **one validated price, quoted from the post's text**;<br>• a good name;<br>• not a duplicate;<br>• auto-publish on;<br>• the plan, storage and spend allow it.<br>A price found only on a photo is never enough (FC-72). Everything else is a hidden draft. | Owner, 2026-12-02 |
| FC-25 | **Everything else is a hidden draft** that shoppers never see: no price, two prices, no usable name, or the product or fee limit reached. The summary leads with "দাম দিন". | Owner |
| FC-26 | **The summary (`fc-import-summary`):** "৪২টা পোস্ট পড়া হয়েছে → ৩১টা প্রোডাক্ট। ২৪টা চালু ✓ · ৭টায় দাম দরকার · ১১টা বাদ". The live ones show as thumbnails. "দাম দিন" starts the price flow. A "বাদ" link lists the skipped posts with reasons. "এই ইমপোর্ট বাতিল করুন" is the undo. **The AI line** reads "AI দিয়ে ৮৪টা · ৳৪২ খরচ (ফ্রি থেকে)" (FC-62). | Owner |
| FC-27 | **The price flow (`fc-price`, `fc-price-two`):** one draft at a time, showing:<br>• the post's photo and its own words, quoted;<br>• the price field, or **the post's prices as chips to tap** when there are two ("৳১২৫০ · ৳৯৯০, কোনটা?"), never guessed;<br>• name and sizes to check;<br>• "সেভ করে পরেরটা" and "এখন না".<br>Progress reads "১৩টার মধ্যে ৩".<br>• **A price read only from a photo** shows prefilled, for a one-tap "ঠিক আছে" (`fc-price-photo`, FC-72). | Owner |
| FC-28 | **Undo deletes (`fc-undo`, `fc-undone`).** "এই ইমপোর্ট বাতিল করুন" **deletes** the products that import made, **with their photos and videos**, so the storage comes back. The posts go back to "new", so they can be imported again. Deleting can't be undone, and the confirm sheet says so.<br>• **A product that already has an order is not deleted.** It's kept, and the result names it: "২টা প্রোডাক্টে অর্ডার আছে, সেগুলো রাখা হলো".<br>• **Products the seller edited after the import are still deleted.** The confirm sheet warns first: "৩টা আপনি পরে বদলেছেন — সেগুলোও মুছে যাবে".<br>• **Any time:** undo stays on that import's summary for as long as any of its products remain, and acts on the ones still there.<br>• **AI charges aren't refunded** by undo. Re-importing those posts reuses the stored AI answer, free (FC-66). | **Owner, 2026-12-02 ("undo deletes")** + defaults (the cases) |
| FC-29 | **Designs from photos** (PHOTO-DESIGNS: photo × size = variant).<br>**With AI (FC-74):**<br>• each **colour** is one design, named from the fixed colour list;<br>• front, back and angle shots of one colour are **photos of that design**, not new designs.<br>**Worked example, জর্জেট থ্রি-পিস:** 4 photos (লাল front, লাল back, নীল front, নীল back) and sizes M–XL. With AI that's **2 designs (লাল, নীল) × 3 sizes = 6 variants**. Without AI it's 4 designs (ডিজাইন ১–৪) × 3 = 12 variants.<br>**"Every photo is a design" (ডিজাইন ১…N) is the fallback** (the owner, 2026-12-02): the AI's map fails the checks, the AI is off or over Lytro's cap, or it's a Trial post beyond its one AI post. Colour words are never matched to photos without the AI.<br>**Always:**<br>• one photo makes a plain product;<br>• a video goes to the video slot, never a design;<br>• all designs have one price;<br>• the seller fixes anything on the product with the built photo choices, "একই ডিজাইনের আরেকটি ছবি" or "এটি ডিজাইন নয়" (PD-3). | **Owner, 2026-12-02** + defaults (the cases) |
| FC-30 | **Stock is left empty** (not counted), and orders come in anyway (#448). There's **no category**: the home page shows every product. | Default |
| FC-31 | **Media** is downloaded at import, the largest photo size Facebook offers. Videos go through the 720p step and show "ভিডিও আসছে…" until ready (`fc-products`). It all counts against storage. | Owner |
| FC-32 | **Storage full mid-import (`fc-storage-full`):** the import stops. The products made so far stay, and the remaining posts stay "new". "আবার শুরু" continues after space is freed or the plan is raised. | Default |
| FC-33 | **Plan product limit or pay-as-you-go balance reached:** the rest wait as drafts, with the reason and the way to raise it (BA-9 / BA-16's pattern). | Default |
| FC-34 | **The record:** one row per (shop, Facebook post ID) with a status: new, imported, draft, skipped (with reason), duplicate or failed. Nothing is imported twice. The next import starts with the new posts on top, and "শুধু নতুন পোস্ট" is the default. | Owner |
| FC-35 | **Imported products are independent copies.** Editing or deleting the Facebook post never changes the product, and the reverse is also true. A product page has no "from Facebook" mark for shoppers; the seller's Products list shows a small Facebook mark on rows that came from a post. | Owner + default |
| FC-36 | **Later, not drawn:**<br>• a new post on the page becomes a draft automatically (Page webhooks, `pages_manage_metadata`);<br>• posting a Lytro product to the page;<br>• the Messenger and WhatsApp inbox.<br>The connection is stored so these can reuse it. | Owner |
| FC-37 | **"AI-এর সাজেশন" marks** show on every field the AI filled (name, category, design names, a price from a photo) **until the seller edits that field** (`fc-product-ai`). They're seller-only: shoppers never see them. | Owner, 2026-12-02 |

**The AI read (the owner, 2026-12-02)**

| ID | Decision | Who |
|---|---|---|
| FC-50 | **Gemini reads each post that passed the pre-filter:** its cleaned text and its photos, resized small, with thinking off. One call per post. | Owner |
| FC-51 | **It returns, to a strict schema (FC-70):**<br>• is-product, with a reason when not;<br>• the name;<br>• the price, **with the exact text it came from**, or a price seen only on a photo (FC-72);<br>• sizes;<br>• **a design per colour**, named from the colour list, listing which photos (ছবি ১…N) belong to it, angles included;<br>• a category from the shop's own. | Owner |
| FC-52 | **AI-filled fields are suggestions,** marked "AI-এর সাজেশন" until edited (FC-37). | Owner |
| FC-53 | **The rules take over** (§5; designs ডিজাইন ১…N, free) when:<br>• the AI is off (FC-42);<br>• Lytro's monthly cap is reached (FC-65);<br>• a call fails after its retries (FC-66);<br>• the answer fails the checks (FC-71 to FC-76; field by field, see FC-76);<br>• it's a Trial post after its one AI post (FC-63). | Owner + default |
| FC-54 | **The pre-filter is free and runs first:** skip words, shares, text-only posts and duplicates are decided without calling the AI. | Owner |
| FC-55 | **Not a product** (the AI says so): the post is listed under "বাদ" with the AI's reason, and the seller can still import it ("এটা প্রোডাক্ট" → a draft). It was read, so it's charged like any AI-read post. | Owner + **default** (charged) |

**Spend (the owner, 2026-12-02)**

| ID | Decision | Who |
|---|---|---|
| FC-60 | **The real cost is metered** from each Gemini response's usage counts: prompt, output and thinking tokens, times the console's **$ per million** input and output rates, times the console's **৳ per $**. It's stored per call (FC-80) for the owner's reports. | Owner |
| FC-61 | **Sellers pay a fixed price per AI-read post:** **৳0.50** by default, set in the console (FC-42). The metered cost only feeds Lytro's own reports. | Owner |
| FC-62 | **Every paid plan includes ৳50 of AI each billing month.** It's a per-plan setting (FC-43), the same pattern as SMS spend. The summary says "AI দিয়ে ৮৪টা · ৳৪২ খরচ (ফ্রি থেকে)". | Owner |
| FC-63 | **Trial includes 1 AI-read post** (a per-plan setting, in posts). **The rest of a Trial import comes in without AI:** the rules, designs ডিজাইন ১, ২…, free. The start sheet says so (`fc-import-start-trial`). | Owner |
| FC-64 | **After a paid plan's allowance,** each post is charged to the shop balance (the `ai` ledger kind, FC-81). **An empty balance pauses the import:**<br>• the remaining posts wait, with "টপ আপ করলে বাকিগুলো ইমপোর্ট হবে" (`fc-import-topup`);<br>• it **resumes by itself** once a top-up lands;<br>• "AI ছাড়া বাকিগুলো আনুন (ফ্রি)" brings them in by the rules instead. | Owner + **default** (auto-resume, the free option) |
| FC-65 | **Before an import:** "এই ইমপোর্টে আনুমানিক ৳৪২ · ফ্রি বাকি ৳৫০" (the posts after the pre-filter × the price per post).<br>**Lytro's own monthly $ cap** for all shops is set in the console. When it's reached, imports **fall back to the rules** and nothing is charged until the month turns. | Owner |
| FC-66 | **Free cases:**<br>• **a failed AI call** is free;<br>• **a retry is never charged twice** (one charge per post per import, by the post's record);<br>• **a re-import after undo reuses the stored AI answer**, with no new call and no charge. | Owner |
| FC-67 | **The balance line** reads "AI ইমপোর্ট". There's one ledger row per charged post, and the balance list shows them as one line per import ("AI ইমপোর্ট · ২০টা পোস্ট · −৳১০"), which opens that import's summary (`fc-balance`). | Owner + default (grouped) |
| FC-68 | **Plan and shop states:**<br>• pay-as-you-go shops have no allowance, so each AI-read post is charged to the balance from the first;<br>• a shop with a frozen balance (lapsed) can't import;<br>• **setup mode** never imports (FC-14). | Default |

**How the AI stays correct (the owner accepted, 2026-12-02)**

| ID | Decision | Who |
|---|---|---|
| FC-70 | **The call:**<br>• a **strict response schema**, **temperature 0**, and the **model pinned** in the console (FC-42);<br>• **input:** the cleaned text; the photos, numbered ছবি ১…N; the shop type; the allowed size list; the shop's own categories; and a fixed Bangla colour list: লাল, নীল, কালো, সাদা, মেরুন, গোলাপি, সবুজ, হলুদ, কমলা, বেগুনি, ছাই, বাদামি, ঘিয়ে, অফ-হোয়াইট, মাল্টিকালার;<br>• it must **quote the text a price came from**. | Owner |
| FC-71 | **Price check, in code:** the quote must exist in the post's text, and its number must equal the price. A delivery charge, a phone number or two different prices are refused, and the post becomes a draft, "দাম দিন". | Owner |
| FC-72 | **A price found only on a photo** is a suggestion: a draft with the price filled in, which the seller confirms with one tap (`fc-price-photo`). It's **never auto-published**. | Owner |
| FC-73 | **Sizes:** each must be in the allowed list **and** in the post's text; others are dropped. | Owner |
| FC-74 | **Photo → design map:**<br>• **every photo is used exactly once**, and colours come only from the list;<br>• **with AI, front, back and angle shots of one colour are one design**, and the extra photos are photos of that design;<br>• **otherwise, every photo is a design** (ডিজাইন ১…N). Without AI (the rest of a Trial import), every photo is a design too. | Owner |
| FC-75 | **Category:** must be one of the shop's own; otherwise none.<br>**Name:** no price, phone number or emoji, and at most 60 characters; otherwise the rule name (§5). | Owner |
| FC-76 | **Field by field:** a field that fails its check is replaced by the rule's value or left empty. The rest of the answer stays. The draft rules (FC-24, FC-25) then decide live or draft. | Default |
| FC-77 | **Quality:**<br>• a **golden test set** of real posts (with the owner's consent, kept as test fixtures) reruns on **every prompt or model change**; a change ships only if it does no worse;<br>• Lytro **counts how often sellers edit each AI field** (name, price, sizes, designs, category), so the owner sees where the AI is weak. | Owner |
| FC-78 | **The worked example** (§FC-29): জর্জেট থ্রি-পিস, 4 photos (লাল front/back, নীল front/back), "দাম ১৮৫০ টাকা", "সাইজ M L XL" → one product, **2 designs (লাল: ছবি ১, ২; নীল: ছবি ৩, ৪) × 3 sizes = 6 variants**, ৳1,850 from the quote "দাম ১৮৫০ টাকা", live by itself (`fc-product-ai`). | Owner |

**Follow-up after PR 2 (the coordinator, 2026-12-03):** FC-77's **golden test set** (real posts, rerun on every prompt or model
change) and its **count of seller edits per AI field** are not in PR 2. They need real posts from Development-mode
testing with the owner's consent. They come as their own PR once those posts exist, and the console's "নির্দিষ্ট মডেল"
note about the golden set stays a promise until then. FC-78's worked example is covered by PR 2's server tests.

**Console**

| ID | Decision | Who |
|---|---|---|
| FC-40 | **Settings › Meta অ্যাপ (`fcc-settings`):**<br>• the App ID and the Business Login configuration ID; MBE's setup values (business type e-commerce, currency BDT, time zone Asia/Dhaka);<br>• the app secret in `server.env` (`META_APP_SECRET`), never in the database;<br>• **"Facebook কানেক্ট দেখান": Off / শুধু এই শপগুলো (a list of shops) / সব শপ.** It starts on "শুধু এই শপগুলো", because only app-role people can connect until Meta's review;<br>• a "যাচাই করুন" check that prints a result code, never the secret. | **Owner, 2026-12-02 ("YES")** (the starting value) + default |
| FC-41 | **The shop page's Facebook card (`fcc-shop`):** the page (a link), who connected it and when, Pixel ID, catalogue ID, the key's status and last check, and the last import ("৩১ প্রোডাক্ট · ৭ খসড়া · ১১ বাদ"). It's read-only. Support explains; it never acts in the seller's Facebook. | Default |
| FC-42 | **Settings › AI ইমপোর্ট (`fcc-ai-settings`)**, like the chat AI and address reading settings:<br>• the **on/off switch** for this feature;<br>• its own **provider and pinned model** (Gemini, `gemini-3.5-flash-lite` today);<br>• **$ per million** input and output tokens;<br>• **৳ per $**;<br>• the **price per AI-read post** (৳0.50);<br>• **Lytro's monthly $ cap**, with this month's spend. | Owner |
| FC-43 | **The plan editor's AI field (`fcc-plan-ai`):** "AI ইমপোর্ট · প্রতি মাসে ফ্রি ৳" (৳50 on paid plans); for Trial, "AI দিয়ে পোস্ট" (1). | Owner |
| FC-44 | **The spend report (`fcc-ai-report`):** per shop and month — posts AI-read, Lytro's real cost ($ and ৳), what was charged (from the free allowance, from the balance), and the difference. There's a total row and this month's cap use. | Owner |

## 5. The rules: the free pre-filter, the validator and the fallback

With the AI on, these rules have three jobs:
1. **The pre-filter, before any AI call (free).** It skips shares, text-only posts, the skip words below and duplicates (FC-22, FC-23). No AI is called for them, and nothing is charged.
2. **The validator** of the AI's answer (FC-70 to FC-76). The price and size rules below check what the AI says against the post's own text.
3. **The fallback,** when there's no AI for a post (FC-53): the AI is off, Lytro's cap is reached, the call failed, or it's a Trial's later post. Then the name, price and sizes come from these rules, and every photo is a design (ডিজাইন ১…N).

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
| **AI:** the জর্জেট থ্রি-পিস example | 2 designs × 3 sizes = 6 variants, ৳1,850 validated from the text, live (FC-78). |
| **AI:** a price only on a photo ("৳১২৫০" printed on the image) | A draft with ৳1,250 filled in; one tap "ঠিক আছে" makes it live; never by itself (FC-72). |
| **AI:** "আগের দাম ২৫০০, এখন ২২০০" | Two different prices are refused; a draft that asks (FC-71). |
| **AI:** the AI's quote isn't in the post, or its number differs | Price refused; a draft "দাম দিন" (FC-71). |
| **AI:** "ডেলিভারি চার্জ ৮০ টাকা" picked as the price | Refused as a delivery number; a draft (FC-71). |
| **AI:** a size not in the text, or not allowed | Dropped (FC-73). |
| **AI:** a photo used twice, or a colour not on the list | The map is refused; every photo is a design (FC-74). |
| **AI:** a category the shop doesn't have | None (FC-75). |
| **AI:** a name with an emoji, a price or over 60 characters | The rule name (FC-75). |
| **AI:** "not a product" | Listed under "বাদ" with the AI's reason; "এটা প্রোডাক্ট" still imports it; it's charged (FC-55). |
| **AI:** the call fails or times out | Retried; still failing means the rules, free (FC-66). |
| **AI** off, or Lytro's cap reached mid-import | The remaining posts go by the rules, free; the summary says "এবার AI ছাড়া" for them (FC-53, FC-65). |
| **Spend:** a paid plan with ৳50 free, an import estimated at ৳42 | All from the allowance; ৳8 free left; no ledger rows (FC-62). |
| **Spend:** an estimate over the free amount left | The start sheet shows both: "আনুমানিক ৳৪২ · ফ্রি বাকি ৳২০ · বাকি ৳২২ ব্যালেন্স থেকে". |
| **Spend:** the allowance runs out mid-import | The next posts are charged to the balance (FC-64). |
| **Spend:** the balance runs out mid-import | Paused for a top-up; resumes by itself after one; or "AI ছাড়া বাকিগুলো আনুন (ফ্রি)" (FC-64). |
| **Spend:** Trial | 1 post with AI, the rest by the rules, free (FC-63). |
| **Spend:** pay-as-you-go | Charged from the first AI-read post (FC-68). |
| **Spend:** a re-import after undo | Reuses the stored AI answer; no call, no charge (FC-66). |
| **Spend:** a retried job | Never charged twice (FC-66). |
| **Spend:** the billing month turns mid-import | Posts after the turn use the new month's allowance. |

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

**For the AI (FC-50 to FC-81):**

| What | Where |
|---|---|
| FC-80 · **The stored AI answer and metering** | On `tenant.facebook_posts`: `ai_result jsonb` (the validated answer, kept so a re-import reuses it), `ai_model`, `ai_read_at`.<br>A new `control.ai_import_calls` table, one row per call: `tenant_id`, `run_id`, `fb_post_id`, `model`, `prompt_tokens`, `output_tokens`, `thinking_tokens`, `cost_usd`, `usd_rate_bdt`, `cost_bdt`, `charged_bdt`, `charged_from` (text + CHECK: allowance, balance, trial, free_retry, reused, failed), `ledger_entry_id`, `created_at`. The spend report (FC-44) and Lytro's cap (FC-65) read it. |
| FC-81 · **The balance charge** | Uses the **existing `ai` ledger kind** (`LedgerEntryType.Ai`, already in the `ledger_entry_type` database enum and unused while chat AI is off, D7-1), with `reference = { kind: 'facebook_import', runId, postId }`. **No new enum value, so there's no previous-release trap and no reader release** (unlike #437, which had to read new ledger kinds ahead). The dashboard's row label for `ai` becomes reference-aware: "AI ইমপোর্ট" for `facebook_import`. |
| FC-82 · **The price per post** | Preferred: a **platform setting** (`ai_import_price_bdt`, text keys, no strict reader).<br>If it should live with the other per-use rates as a `RateKey` (`ai_import_post`): the previous release's balance DTO parses rates with `z.enum(RateKey)` (`balance-response.dto.ts`), so a new rate row would break its rate list during the deploy. That needs **PR 0, a read-ahead** that tolerates unknown keys, deployed first, like #437. **Recommended: the platform setting**, which needs no PR 0. |
| FC-83 · **The allowances** | **Plan limit keys** following the SMS spend pattern: `ai_import_monthly_bdt` (paid plans, ৳ per billing month, 50) and `ai_import_posts_total` (Trial, posts, 1). `planLimitsSchema` is a plain `z.object`, which drops unknown keys, so the previous release reads plans safely. **Usage metric** `ai_import_spend` (text, like `sms_spend`), warned at 80%. The console settings (FC-42) are platform-setting keys: switch, provider, model, $ in, $ out, ৳/$, the monthly $ cap. |

## 8. Privacy policy addition (**approved by the owner, 2026-12-02, as written**; a new policy version at build)

**বাংলা**

> **ফেসবুক পেজ সংযোগ।** আপনি "Facebook কানেক্ট করুন" দিলে লিট্রো আপনার বেছে নেওয়া ফেসবুক পেজের নাম ও ছবি, আপনার বিজনেস, পিক্সেল আর ক্যাটালগের আইডি রাখে, আর পেজের পোস্টের লেখা, ছবি ও ভিডিও পড়ে — শুধু আপনি যেসব পোস্ট থেকে প্রোডাক্ট বানাতে চান সেগুলোর জন্য, আর আপনার পিক্সেল, সার্ভার ইভেন্ট ও ক্যাটালগ ঠিক রাখতে। আমরা আপনার ব্যক্তিগত প্রোফাইল, বন্ধু, মেসেজ বা অন্য কারো পেজ পড়ি না। সংযোগের চাবি তালাবদ্ধ অবস্থায় রাখা হয়, কেউ দেখতে পায় না। সেটিংস থেকে ডিসকানেক্ট করলে, বা ফেসবুকের Business Integrations থেকে লিট্রো সরালে, চাবি মুছে যায়। ইমপোর্ট করা প্রোডাক্ট আপনার শপের নিজের, আপনি মুছলেই মুছবে। ফেসবুক ডেটা মোছার অনুরোধ জানাতে: lytro.app/facebook-data-deletion।

**English**

> **Facebook page connection.** When you choose "Connect Facebook", Lytro keeps the name and picture of the Facebook page you pick and the IDs of your business, Pixel and catalogue. It reads the words, photos and videos of that page's posts, only to make the products you choose to import and to keep your Pixel, server events and catalogue working. We never read your personal profile, friends, messages or anyone else's page. The connection key is kept sealed, and no one can see it. Disconnecting in Settings, or removing Lytro in Facebook's Business Integrations, deletes the key. Imported products are your shop's own and are deleted only when you delete them. To ask us to delete your Facebook data: lytro.app/facebook-data-deletion.

**Approved by the owner 2026-12-02 ("approved"): one sentence for the AI.**

> বাংলা: পোস্টের লেখা আর ছবি থেকে প্রোডাক্ট বানাতে লিট্রো Google-এর Gemini AI ব্যবহার করে; শুধু আপনি যেসব পোস্ট ইমপোর্ট করেন, সেগুলোই পাঠানো হয়।
>
> English: To make products from posts' words and photos, Lytro uses Google's Gemini AI; only the posts you import are sent.

## 9. Meta: the owner's part, and the order of work

1. **Now: Business Verification** of the "Lytro" portfolio. The legal name must match the trade licence exactly. It's the slowest step.
2. **The Meta app:**
   - Which one: the existing app from Facebook sign-in, or a new Business-type app in the Lytro portfolio. Tell me which.
   - Add **Facebook Login for Business** and **Meta Business Extension**.
   - Add the owner and 2–3 pilot sellers as **testers**.
3. **Build in Development mode** (only testers connect):
   - **PR 0, a tiny read-ahead,** only if the rate key route is chosen (§7, build note): the rate readers tolerate a key they don't know. It deploys first, like #437.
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
8. **Which Meta app and portfolio** (§9.2)? **Answered 2026-12-02:** the owner's new app "Lytro", App ID 1697608545401547, in the Lytro business portfolio 30326730933595525. It becomes the ONE Lytro Meta app (no one signs in with Facebook on production yet, so there are no app-scoped ID issues).

**Added by the owner, 2026-12-02 (decided):**
- **A. The import uses AI**: "import post from facebook must use ai to create products automatically". FC-50 to FC-55; the rules are the pre-filter, the validator and the fallback (§5).
- **B. Spend**:
  - metered real cost;
  - ৳0.50 per AI-read post;
  - ৳50 of AI a month on paid plans, and 1 AI post on Trial;
  - then the balance, pausing for a top-up;
  - the estimate before an import;
  - the free cases;
  - Lytro's $ cap;
  - the console switch and model.

  These are FC-60 to FC-68 and FC-42 to FC-44.
- **C. The screens**: `fc-import-start`, `fc-import-start-trial`, `fc-importing`, `fc-import-summary`, `fc-import-topup`, `fc-product-ai`, `fc-price-photo`, `fc-balance`, `fcc-ai-settings`, `fcc-plan-ai`, `fcc-ai-report`.
- **D. The build note**: §7 FC-80 to FC-83. The existing `ai` ledger kind avoids the enum trap; the price per post is a platform setting.
- **How the AI stays correct** (accepted): FC-70 to FC-78.

**Defaults I chose, which the owner can change:**
9. **Not a product, but read:** charged, because the post was read (FC-55).
10. **Paused for a top-up:** resumes by itself after the top-up, plus a free "AI ছাড়া বাকিগুলো আনুন" option (FC-64).
11. **The balance list** groups an import's charges into one "AI ইমপোর্ট" line (FC-67).
12. **The price per post** lives as a platform setting, not a rate key, so no read-ahead PR is needed (FC-82).

**Still open:**
13. **The privacy sentence about Gemini** (§8, end): approve it or change it.

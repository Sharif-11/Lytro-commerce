# Unified inbox: Messenger and Page comments inside Lytro

Sketch for the owner's approval, drawn 2026-12-29. No code yet.

Screens:
- `inb-*` in `docs/brand/lytro-dashboard.html`, group "Unified inbox (sketch 2026-12-29)", phone and computer;
- `IN-01`..`IN-23` in `docs/brand/lytro-seller-app-v2.html` (the download APK app);
- `inbc-*` in `docs/brand/lytro-operator.html`, group "Unified inbox (sketch 2026-12-29)".

Shots: `Desktop/Lytro screenshots/unified-inbox/{web/phone,web/desktop,app,operator}/`.

Builds on Facebook connect (`docs/FACEBOOK-CONNECT-PLAN.md`, FC-*), the live chat with Lytro (`docs/LIVE-CHAT-PLAN.md`,
LC-*) and the live orders (#496).

## 1. The owner's words

- 2026-12-01: "before ai sales agent we need inputbox access for messenger and whatsapp".
- 2026-12-29: "can you start unified inbox also. at first tell me its scope". The proposed scope (PR 1 Messenger, PR 2 Page
  comments) was sent the same day, with three questions.
- 2026-12-29, the answers: "1. messenger + facebook 2. every plan 3. can code".
- 2026-12-29, on the APK's Home (`IN-01`): "since there is two identical chatbox in app home, it is confusing remove the
  operator facing chat and relocate it" (INB-45).
- 2026-12-29, the answers to §8 (A1 to A16): "A2. yes, it counts"; "A1. yes, it is also upcoming feature, since meta
  verification is not done yet, but i need the full feature works because i offer two seller as developers"; "Facebook
  connect is an important task for new comers and the seller who don't connect yet, please use sound for incoming
  message"; "A3. keep messages for 2 month, and photos for 1 month (configurable), delete everything after seller
  disconnect facebook after 30 days"; "A4. yes"; "A5-A15. yes". A16 is still open (§8). The same day: "When lytro replies
  use a popup with unread count in any screen" (INB-45).
  - **v1 channels: Facebook Messenger and Facebook Page comments.** Instagram, WhatsApp and an AI agent come later.
  - **Every plan, trial included.** A console rollout switch like Facebook connect's is fine.
  - **The build may start before Meta's Business Verification and App Review**, in Development mode with the owner's Meta
    app (App ID 1697608545401547) and testers who have a role on the app.

**What the seller gets, in one line:** one place in Lytro (browser app and APK) to read and answer the customers who write
to their Facebook Page or comment on its posts, and to turn a chat into an order in a tap. Messenger and Meta Business
Suite keep working alongside; a message sent in either place shows in both.

## 2. Today (from the code, origin/main 23a9e6de)

- **Facebook connect (#470, `apps/server/src/modules/meta-connect`):** Meta's own window (Facebook Login for Business with
  a Meta Business Extension setup, `meta-connect.service.ts` `start()`/`finish()`) returns the business's system-user
  token, sealed in `control.meta_connections.token_sealed` (registered for key rotation since #470's CI round 2), with
  the page ID, Pixel, catalogue and the granted `scopes`. One page per shop (FC-3). `POST_READING =
  'pages_read_engagement'` is the only scope the code checks (FC-9).
- **Meta's callbacks today (`meta-webhooks.controller.ts`):** only `POST public/meta/data-deletion` and
  `POST public/meta/deauthorize`, each a signed request checked with the app secret (`signed-request.ts`). No Page webhook
  is subscribed and nothing receives messages.
- **The Graph client (`graph-meta-graph.ts`)** calls `graph.facebook.com/{META_GRAPH_VERSION}` with the business token and
  the app secret proof; the post import (#473, `facebook-import/providers/graph-page-posts.ts`) reads posts with it.
- **Production:** the connect is built but switched off for sellers: `meta_login_config_id` is empty and
  `meta_connect_visibility` is "listed" with no shop listed. The inbox needs the same Meta setup first.
- **The live chat with Lytro (#456, `apps/server/src/modules/live-chat`):** the patterns to reuse:
  - `chat-sockets.ts`: one Socket.IO server per API process, rooms per shop, IDs only over the socket, every write over
    HTTPS with its CSRF token; `LiveBus` (Redis) carries events between processes; the live orders (#496) ride the same
    socket (`ShopSocketEvent`).
  - `chat-push.ts` + `notifications/services/push-sender.ts`: a push to each person's browsers (web push) and phones (FCM,
    `fcm-push.provider.ts`), with a short preview.
  - photos in a private bucket (`control.chat_photos`), deleted after a console setting; never counted toward a plan's
    storage (OVER-QUOTA OQ-S8).
- **Orders:** New order (`o29NewOrder`, the `order-new` screen) and the prefilled form from an incomplete order
  (`mo-order-prefilled`); a customer is one per phone (`tenant.customers`, `customers_phone_idx`); the fake-order check on
  tap (#455, `p37Fraud`). Typed orders have source `dashboard` and never count toward the month's quota
  (`RECEIVED_ORDER_SOURCES`, OQ-1).
- **Staff:** roles hold permissions (`Permission` in `packages/validators/src/db/enums.ts`); the role editor lists them in
  words (`PERMISSION_ROWS`, `views/team/team-words.ts`). `chat:read`, `chat:reply`, `chat:manage` belong to the live chat
  with Lytro, not to this inbox.
- **Privacy policy (version 2026-12-05):** the Facebook paragraph says "আমরা আপনার ব্যক্তিগত প্রোফাইল, বন্ধু, মেসেজ বা অন্য
  কারো পেজ পড়ি না।" The inbox reads the page's messages, so a new version is needed (§9.7).

## 3. Research: what Meta allows (checked 2026-12-29)

> **Before Business Verification: what works for sellers added as developers on Lytro's Meta app (the owner's plan for
> two sellers).** Checked against Meta's docs on 2026-12-29.
>
> - **Their real customers' messages and comments do NOT reach Lytro yet.** Meta's Messenger webhooks page: Standard
>   Access is "to receive notifications from people who have a role on your app, such as your app admins, developers or
>   testers"; Advanced Access is "to receive notifications from your customers, people who do not have a role on your
>   app" and "Requires App Review" ([Messenger webhooks](https://developers.facebook.com/docs/messenger-platform/webhooks)).
>   The Graph webhooks page: "Apps in development mode can only receive test notifications initiated through the app
>   dashboard" or "notifications initiated by people who have a role on the app"
>   ([Webhooks](https://developers.facebook.com/docs/graph-api/webhooks)). The role that counts is the **sender's** (the
>   customer's), not the page admin's: a seller being a developer on the app lets them connect their page, but a customer
>   without a role is not heard. Comments follow the same rule (`feed` is a webhook like the others).
> - **So replies to real customers can't happen either:** Lytro never receives their messages, and replying past
>   24 hours needs the Human Agent permission, which "is not available in standard access or development mode"
>   ([Send API](https://developers.facebook.com/docs/messenger-platform/reference/send-api)).
> - **What works now:** the two sellers connect their own pages from their Lytro shops (they have a role, so Meta's
>   window grants them the permissions: "Apps in Development mode can request permissions only from role users",
>   [App modes](https://developers.facebook.com/docs/development/build-and-test/app-modes)); everything is tried with
>   people who have a role writing and commenting: the sellers themselves, their staff and friends added as **testers**
>   (up to 50, 500 once the business is verified, [App roles](https://developers.facebook.com/docs/development/build-and-test/app-roles)).
>   Their real customers keep using Messenger and Business Suite, which are untouched.
> - **What turns it on for real customers, in order:** (1) **Business Verification** of the Lytro portfolio ("Business
>   Verification is required for all apps making requests for Advanced Access",
>   [Permissions](https://developers.facebook.com/docs/permissions)); (2) **App Review** for **Advanced Access** to
>   `pages_messaging`, `pages_manage_metadata`, `pages_show_list`, `pages_read_engagement`, `pages_read_user_content`,
>   `pages_manage_engagement`, `business_management` and the **Business Asset User Profile Access** feature (one screen
>   recording each, §9.9); (3) the app to **Live mode** ("You should only switch the app to Live mode after you have
>   completed app development and have completed App Review", [App modes](https://developers.facebook.com/docs/development/build-and-test/app-modes));
>   (4) the **Human Agent** feature (its own review, after Business Verification) for replies up to 7 days; (5) the
>   console's inbox switch to "সব শপ". Until (1)-(3), the full feature works end to end only with role users.

Meta moved the Messenger docs to `developers.facebook.com/documentation/business-messaging/messenger-platform/…`; the
older `/docs/messenger-platform/…` addresses still answer. "Confirmed" means a Meta doc says so; **UNCONFIRMED** items are
tested in Development mode before the build relies on them (§9.8).

| # | Question | Finding | Status |
|---|---|---|---|
| R1 | Webhook fields for Messenger | `messages`, `message_echoes`, `message_reads`, `message_deliveries`, `message_reactions`, `message_edits`, `messaging_postbacks`, `messaging_referrals`, `messaging_optins`, `messaging_handovers`, `standby` and more. Ad referrals need `messages` + `messaging_referrals`. [Webhooks](https://developers.facebook.com/docs/messenger-platform/webhooks) | Confirmed |
| R2 | Living beside Meta Business Suite | Handover Protocol is retired for Messenger; **Conversation Routing** replaced it: "All connected applications receive messaging webhooks." The Page Inbox counts as another connected app. A default app exists only if the page's admin sets one: "Businesses can enable conversation routing by setting up the default application on the page settings" (an inbox may be it). Without a default app every app may reply; with one, "only the default app can send a message when the thread is idle" (no message from the customer in 24 h). `standby` fires when Lytro isn't the thread owner (Meta Business Agent owning a chat is the documented case). [Conversation routing](https://developers.facebook.com/documentation/business-messaging/messenger-platform/conversation-routing.md), [standby](https://developers.facebook.com/documentation/business-messaging/messenger-platform/webhooks/webhook-events/standby.md) | Confirmed; **UNCONFIRMED** how many sellers' pages have set a default app, which would stop Lytro's HUMAN_AGENT replies after 24 h (test, Q5) |
| R3 | Message payload | `entry[].messaging[]`: `sender.id` (the customer's page-scoped ID), `recipient.id` (the page), `timestamp` (ms), `message.mid`, `text`, `reply_to`, `attachments[]` `{type, payload.url}`; types image (GIFs too), audio, video, file, sticker (`payload.sticker_id`; only as sticker since 2026-08-30), reel, ig_reel, post, ig_post, fallback. An entry may carry several events. [messages](https://developers.facebook.com/docs/messenger-platform/reference/webhook-events/messages) | Confirmed |
| R4 | Echoes | `is_echo`, `app_id`, optional `metadata`. Since v12.0 a reply from the Page Inbox carries the Page Inbox's app ID (commonly 263902037430900; the doc prints 14 digits, likely a typo). Lytro tells its own echoes by its own app ID and the `mid` it stored. [message_echoes](https://developers.facebook.com/docs/messenger-platform/reference/webhook-events/message-echoes) | Confirmed; **UNCONFIRMED** the app ID of Business Suite's phone app and whether an echo names which admin sent it (reading: it doesn't) |
| R5 | Signature, answer time, retries | `X-Hub-Signature-256`, HMAC-SHA256 of the raw body with the app secret; GET verification with `hub.mode`, `hub.verify_token`, `hub.challenge`. Answer 200 within 5 s (the App Review page says 20; build for 5). Failed deliveries are retried; after 15 minutes Meta alerts; **after 1 hour of failures the app is unsubscribed from the page**. Duplicates happen; events may come out of order (sort by `timestamp`). Graph's general rule: retries for up to 36 hours. [Getting started](https://developers.facebook.com/docs/graph-api/webhooks/getting-started), [Messenger webhooks](https://developers.facebook.com/docs/messenger-platform/webhooks) | Confirmed |
| R6 | Comments by webhook (`feed`) | "Webhooks are not sent for Ad Posts, but are sent for Comments on Ad Posts." A change carries `item` (comment…), `verb` (add, edited, remove, hide, unhide…), `comment_id`, `post_id`, `parent_id`, `from {id, name}`, `message`, `created_time`, `post {status_type, is_published, permalink_url}`, `ad_id`. Needs `pages_manage_metadata` + `pages_show_list`, from a person with a page task. [Page webhooks reference](https://developers.facebook.com/docs/graph-api/webhooks/reference/page), [Webhooks for Pages](https://developers.facebook.com/docs/graph-api/webhooks/getting-started/webhooks-for-pages) | Confirmed; **UNCONFIRMED** whether `from` is always filled |
| R7 | Send API | `POST /{page-id}/messages` with the **page** token; `messaging_type` RESPONSE, UPDATE or MESSAGE_TAG; `recipient` by `id`, `comment_id` or `post_id`; attachments by URL (images up to 8 MB by URL, 25 MB uploaded; a saved `attachment_id` lasts 90 days); `sender_action` typing_on/off and mark_seen, sent alone. [Send API](https://developers.facebook.com/docs/messenger-platform/reference/send-api), [Sender actions](https://developers.facebook.com/documentation/business-messaging/messenger-platform/send-messages/sender-actions.md), [Saving assets](https://developers.facebook.com/documentation/business-messaging/messenger-platform/saving-assets.md) | Confirmed |
| R8 | The product card | The **generic template** is current: up to 10 cards in a carousel, title and subtitle 80 characters, an image (1.91:1), up to 3 buttons (`web_url`). [Generic template](https://developers.facebook.com/documentation/business-messaging/messenger-platform/send-messages/template/generic.md) | Confirmed |
| R9 | The 24-hour rule and tags | Replies are free within 24 h of the customer's last message (7 days after a Click-to-Messenger ad). **HUMAN_AGENT** allows a person's reply up to 7 days after the customer's last message; "Your app must be approved before you can use the human agent tag" and it is "only available with business verification". CONFIRMED_EVENT_UPDATE, ACCOUNT_UPDATE and POST_PURCHASE_UPDATE stopped working on 2026-04-27. Outside the window Meta answers code 10, subcode 2018278. [Policy](https://developers.facebook.com/documentation/business-messaging/messenger-platform/policy), [Human agent](https://developers.facebook.com/docs/features-reference/human-agent), [Changelog](https://developers.facebook.com/docs/messenger-platform/changelog), [Error codes](https://developers.facebook.com/documentation/business-messaging/messenger-platform/error-codes) | Confirmed, and the Send API reference adds: "Human Agent permission is not available in standard access or development mode", so replies past 24 h can't be tested before the approval |
| R10 | Private replies | `recipient: {comment_id}`; "Only one message can be sent to the person who commented", within 7 days of the comment; the conversation continues only after the person answers, then the 24 h rule applies; needs `pages_messaging`. "All messaging types available for using the Send API are available for private replies" (Meta's example sends a button template), so a product card may go too. The comment's `can_reply_privately` and `private_reply_conversation` fields say whether it's still possible. [Private replies](https://developers.facebook.com/documentation/business-messaging/messenger-platform/discovery/private-replies.md), [Comment](https://developers.facebook.com/docs/graph-api/reference/comment) | Confirmed; **UNCONFIRMED** on ad comments, and the error for a second private reply |
| R11 | Moderating comments | Public reply `POST /{object-id}/comments` (`pages_manage_engagement`, a person with the MODERATE task); hide with `is_hidden` ("Only applicable to Page comments"); `DELETE /{comment-id}`. Reading comments needs `pages_read_engagement` and/or `pages_read_user_content`; `pages_manage_engagement` depends on `pages_read_user_content`. [Object comments](https://developers.facebook.com/docs/graph-api/reference/object/comments), [Permissions](https://developers.facebook.com/docs/permissions) | Confirmed |
| R12 | Permissions and access | Standard Access works only for people with a role on the app. Advanced Access needs App Review, and "Business Verification is required for all apps making requests for Advanced Access." `pages_messaging` needs `pages_manage_metadata` + `pages_show_list`. **With Standard Access, webhooks arrive only for people with a role on the app**, so even on the owner's page, real customers' messages need Advanced Access. [Access levels](https://developers.facebook.com/docs/graph-api/overview/access-levels), [Permissions](https://developers.facebook.com/docs/permissions) | Confirmed |
| R13 | One window or two | Facebook Login for Business supports `pages_messaging`, `pages_manage_metadata`, `pages_read_engagement`, `pages_manage_engagement`, `pages_read_user_content`, `pages_show_list`, `business_management` for user and system-user tokens; system-user tokens are for Tech Providers and never expire by default. The Meta Business Extension login documents only `manage_business_extension` + `catalog_management`/`ads_management`. [Facebook Login for Business](https://developers.facebook.com/docs/facebook-login/facebook-login-for-business), [MBE business login](https://developers.facebook.com/docs/facebook-business-extension/fbe/get-started/business-login) | **UNCONFIRMED** whether #470's one configuration can also grant the messaging permissions; fallback: a second short window (INB-4) |
| R14 | Subscribing the page | `POST /{page-id}/subscribed_apps?subscribed_fields=…` with the page token (`pages_manage_metadata`, + `pages_messaging` for message fields); `GET` lists it. The callback URL and verify token are set once in the App Dashboard. [Webhooks for Pages](https://developers.facebook.com/docs/graph-api/webhooks/getting-started/webhooks-for-pages) | Confirmed |
| R15 | The customer's name and photo | `GET /{psid}?fields=name,first_name,last_name,profile_pic` with the page token, after the customer wrote; needs Advanced Access to **Business Asset User Profile Access**; `profile_pic` URLs expire; phone-only accounts answer 2018218. [User profile](https://developers.facebook.com/documentation/business-messaging/messenger-platform/identity/user-profile.md) | Confirmed |
| R16 | Attachment links from webhooks | No documented lifetime. | **UNCONFIRMED**; reading: download at once into Lytro's private bucket (as the post import does, FC-31) |
| R17 | Rate limits and past chats | Send API 300 calls/s per page (10/s for audio or video); Conversations API 2 calls/s per page; Messenger API 200 × engaged people per 24 h. `GET /{page-id}/conversations?platform=messenger` gives only the **20 latest messages** per conversation; Requests-folder chats idle 30 days are left out. [Rate limiting](https://developers.facebook.com/documentation/business-messaging/messenger-platform/overview/rate-limiting.md), [Conversations](https://developers.facebook.com/documentation/business-messaging/messenger-platform/conversations.md) | Confirmed; **UNCONFIRMED** the `unread_count` field |
| R18 | Development mode | Webhooks only from people with a role on the app; permissions only from them; 50 testers (500 once the business is verified). [App modes](https://developers.facebook.com/docs/development/build-and-test/app-modes), [App roles](https://developers.facebook.com/docs/development/build-and-test/app-roles), [Graph webhooks](https://developers.facebook.com/docs/graph-api/webhooks) | Confirmed |
| R19 | App Review | A 1080p screen recording per permission and feature; at least one successful call per permission in the 30 days before; Meta tests with its own accounts; the linked page must be published; data-handling questions; a decision in about a week. [Submission guide](https://developers.facebook.com/docs/resp-plat-initiatives/individual-processes/app-review/submission-guide), [Messenger App Review](https://developers.facebook.com/documentation/business-messaging/messenger-platform/app-review.md) | Confirmed |
| R20 | Changes in 2025-2026 worth knowing | Handover retired; reply-to and reactions in the Send API; Messenger calling GA (2026-02); "Meta Business Agent" handoffs can put `admin_text`/`handoff_reason` on `messages` events, and while Business Agent owns a chat other apps should not answer standby events; the webhook client certificate moved to Meta's own CA (2026-04-15). [Changelog](https://developers.facebook.com/docs/messenger-platform/changelog) | Confirmed |

## 4. Decisions (INB-*)

**The owner answered §8 on 2026-12-29:** every row marked "Default (Qn)" stands as decided, except Q2 and Q3, which the owner changed (INB-26, INB-41); Q16 is still open.

"Owner" marks the owner's decision; "Default" marks my reading, which the owner can change (§8 lists the ones to answer).

**Scope and access**

| ID | Decision | Who |
|---|---|---|
| INB-1 | **v1 channels:** Facebook Messenger (PR 1) and Facebook Page comments, on posts and on ads when Meta sends them (PR 2). **Later, not drawn:** Instagram messages and comments, WhatsApp, the AI sales agent, bots and automatic replies, broadcasts, assigning chats to staff. | Owner |
| INB-2 | **Every plan, trial and pay-as-you-go included.** No plan gate, no credit charge for receiving or sending messages. The paid "মেসেজ থেকে ঠিকানা পড়া" keeps its own rules where the seller uses it (INB-25). | Owner |
| INB-3 | **The console's rollout switch** (Settings › Meta অ্যাপ, `inbc-settings`): "ইনবক্স দেখাবে: কোনো শপকে না / শুধু এই শপগুলো / সব শপ", starting on "শুধু এই শপগুলো", like FC-40. The shop must also be allowed to see Facebook connect. | Owner ("a console rollout switch … is fine") |
| INB-4 | **Built on Facebook connect: one page per shop** (FC-3). The connect window also asks for the messaging and comment permissions (§9.2). A shop that connected before the inbox, or that unticked them in Meta's window, sees "ইনবক্স চালু করুন", which opens Meta's window again for the missing part only (FC-9's pattern). If Meta can't grant them in #470's one window (R13), that same button opens a **second short window** with its own Facebook Login for Business configuration. | Default (the owner OK'd a second window for post reading, FC-9) |
| INB-5 | **Not connected:** the inbox opens to "ফেসবুক পেজ কানেক্ট করলে মেসেজ আর কমেন্ট এখানে আসবে।" with "Facebook কানেক্ট করুন", which leads to the existing card in Settings › Facebook ও Meta (`inb-not-connected`, `IN-13`). A shop that can't see Facebook connect yet (INB-3) sees no inbox at all. | Default |

**Where it lives**

| ID | Decision | Who |
|---|---|---|
| INB-6 | **The entry:** a Messenger-like icon (two speech bubbles) in the top bar, beside the bell, with the number of chats that have unread messages (`inb-nav`). In the APK it takes the place of the chat with Lytro's icon in Home's shop row: search, the inbox, the bell, at the built sizes (`IN-01`, INB-45). On a computer it is a rail item "ইনবক্স" between Home and Orders, with the same count. The tab bar stays five tabs. | Default (Q1) + owner (INB-45) |
| INB-7 | **The page:** `/inbox`, two tabs "মেসেজ" and "কমেন্ট" (the second comes with PR 2). On a phone: the list, then a chat full screen (the tab bar hides inside a chat; the composer takes its place). On a computer: three columns, the list (360 px), the chat, the customer panel (300 px). | Default |

**The chat list**

| ID | Decision | Who |
|---|---|---|
| INB-8 | **A row:** the customer's Facebook photo and name, the last message's first line ("আপনি: …" when the page sent it, "📷 ছবি", "🎤 ভয়েস", a sticker as "স্টিকার"), its time, and a count of unread messages. Newest first. A row whose customer has orders shows a small bag mark with the count. | Default |
| INB-9 | **Filters:** "সব" and "না পড়া" (with its count). **Search:** a name, words from the messages, or phone digits ("01712"), across the shop's kept messages (INB-27). | Default |
| INB-10 | **A reply that will soon be too late:** a row not yet answered whose 24 hours end within 3 hours carries "রিপ্লাই {time} পর্যন্ত" in amber. It states the end time, never a countdown. | Default (the owner on the link change: "no timer, just say the expired date") |
| INB-11 | **Unread is one state for the whole shop.** Opening a chat marks it read for everyone, and Lytro tells Messenger it was seen (`mark_seen`), as Business Suite does. A reply from Business Suite (an echo) also marks it read. | Default (Q6) |

**A chat**

| ID | Decision | Who |
|---|---|---|
| INB-12 | **Bubbles:** the customer's on the left (white), the page's on the right (teal). Above each of the page's bubbles, only for the shop's people, who sent it: "সুমি · স্টাফ", "রুমানা · মালিক", or "Business Suite থেকে" for an echo (INB-21). Times on each; "দেখেছে" under the page's last message once Messenger says the customer read it. The customer sees only the page, never a staff name. | Default |
| INB-13 | **What the customer sends shows as it is:** text; photos and GIFs (tap to open large); a sticker as a small picture; a voice message as a play bar with its length; a video as a picture with ▶; a file as a row with its name. Anything Lytro can't show (a shared reel or post, a location, a call) is a line "এই মেসেজটা এখানে দেখা যায় না" with "Messenger-এ দেখুন". A reaction (❤️) sits on the bubble it answers; an edited message says "এডিট করা". | Default |
| INB-14 | **A phone number the customer typed** is underlined in their bubble with a small "অর্ডার বানান" chip under it (INB-17). Bangla digits, spaces and +88 are read as one number (01712345678). Only the customer's own messages count, never the page's. | Default |
| INB-15 | **A chat started from an ad** (Click-to-Messenger, `messaging_referrals`) shows a line on top: "বিজ্ঞাপন থেকে এসেছে: {ad name}". A chat that started as a private reply to a comment shows "কমেন্ট থেকে: '{comment}'". | Default |
| INB-16 | **Long chats:** the latest 30 messages open first, older ones as the seller scrolls up. Chats from before the connection show at most Meta's 20 latest messages (R17), with "আগের মেসেজ Messenger-এ আছে" at the top. | Default |

**Replying**

| ID | Decision | Who |
|---|---|---|
| INB-17 | **The composer:** a photo button (gallery or camera, up to 5 photos, each sent as its own message), the text box "মেসেজ লিখুন…", "সেভ করা রিপ্লাই" (a lightning mark), "প্রোডাক্ট" (a tag mark), and Send. On a computer Enter sends and Shift+Enter makes a new line; "/" opens the saved replies. | Default |
| INB-18 | **Saved replies:** a shop-wide list, each a short title and its words; tapping one puts its words in the box to change before sending: never sent by itself. Five starters, written from the shop's own settings, which the seller can edit or delete: "ডেলিভারি চার্জ" ("ঢাকার ভেতরে ডেলিভারি চার্জ ৳70, ঢাকার বাইরে ৳130।"), "ক্যাশ অন ডেলিভারি" ("ক্যাশ অন ডেলিভারি আছে। পণ্য হাতে পেয়ে টাকা দিবেন।"), "সাইজ" ("M, L, XL সাইজ আছে। আপনার সাইজ জানালে অর্ডার করে দিচ্ছি।"), "অর্ডার করতে" ("অর্ডার করতে আপনার নাম, ফোন নম্বর আর পুরো ঠিকানা দিন।"), "দাম" ("দাম আর অর্ডারের লিংক দিলাম, লিংকে চাপলেই অর্ডার করতে পারবেন।"). Anyone who may reply may add, edit and delete them (`inb-saved`, `inb-saved-edit`, `IN-04`). | Default (Q9) |
| INB-19 | **The product card:** "প্রোডাক্ট" opens a picker of the shop's live products (search, photo, name, price, a "স্টক শেষ" chip; hidden and draft products are left out). One to ten can be sent at once, as one Messenger card or a swipe of cards: the cover photo, the name, "৳1,450 · M, L, XL" (an offer shows "৳1,450 · আগে ৳1,800"), and a button "অর্ডার করুন" that opens the product's page on the shop with the chat's mark, so an order placed from it is tied to this chat (INB-20). Out-of-stock products can be sent: orders come in anyway (#448). | Default |
| INB-20 | **An order the customer places from a card's link** arrives as any storefront order (it counts toward the month's orders, OQ-1) and the chat shows a line "এই চ্যাট থেকে অর্ডার এসেছে · #261229-0014". | Default |
| INB-21 | **Echoes:** a message the page sent from Messenger, Business Suite or another app shows on the right with "Business Suite থেকে" (or "অন্য অ্যাপ থেকে"). Lytro's own messages come back as echoes too; they are matched by Meta's message ID and never shown twice. | Default |
| INB-22 | **Two people replying at once:** nothing is locked; both messages go, each with its sender's name. While one types, the other sees "সুমি লিখছে…" inside Lytro (nothing is sent to the customer). A colleague's message appears live in the open chat. | Default |
| INB-23 | **A message that fails** shows red under the bubble with the reason and "আবার পাঠান": "পাঠানো যায়নি। আবার পাঠান।" (Meta down or busy), "কাস্টমার এখন মেসেজ নিচ্ছেন না।" (blocked, code 551), "রিপ্লাইয়ের সময় শেষ, পাঠানো যায়নি।" (the window closed while typing, code 10/2018278). Nothing is resent by itself. | Default |

**Meta's 24-hour rule (R9)**

| ID | Decision | Who |
|---|---|---|
| INB-24 | **The window, as the seller sees it** (it always counts from the customer's last message; the page's own messages and echoes never move it):<br>• **open, more than 2 hours left:** nothing extra;<br>• **open, the last 2 hours, without Meta's Human Agent approval:** an amber line over the composer: "আজ সকাল 11:20-এর পর আর রিপ্লাই করা যাবে না। তার আগে রিপ্লাই দিন।" (`inb-window-ending`);<br>• **24 hours passed, up to 7 days, with the approval (console switch, INB-40):** replies go with Meta's HUMAN_AGENT tag; a quiet line: "রিপ্লাই করা যাবে 3 জানুয়ারি রাত 9:40 পর্যন্ত।" (`inb-window-agent`);<br>• **24 hours passed, without the approval:** the composer gives way to "24 ঘণ্টা পার হয়ে গেছে, তাই এখন লিট্রো থেকে রিপ্লাই যাবে না। কাস্টমার আবার মেসেজ দিলে রিপ্লাই করতে পারবেন।" with "Business Suite-এ খুলুন" (`inb-window-closed`);<br>• **7 days passed:** "7 দিন পার হয়ে গেছে। কাস্টমার আবার মেসেজ দিলে রিপ্লাই করতে পারবেন।"<br>A new customer message opens it again at once. The 7 days after a Click-to-Messenger ad count as open. | Default (Q4, Q5) |

**An order from a chat**

| ID | Decision | Who |
|---|---|---|
| INB-25 | **"অর্ডার বানান"** (in the chat's top bar, under a typed phone, and in the customer panel) opens New order, filled: the Facebook name; the phone the customer typed (the latest; with two different numbers, chips under the field: "চ্যাটে 2টা নম্বর: 01712345678 · 01819876543"); the products sent as cards in this chat in the last 7 days, 1 each (none: the item list is empty); a banner "চ্যাট থেকে: নাম, ফোন আর চ্যাটে পাঠানো প্রোডাক্ট বসানো আছে। ঠিকানা মিলিয়ে নিন।" The address is not read by itself: "মেসেজ থেকে ঠিকানা পড়ুন" runs today's paid reader on the customer's messages, with its usual allowance and credits. Everything else is New order as built (`inb-order`, `IN-06`). | Default (Q10) |
| INB-26 | **A chat order counts toward the month's orders** (the owner, A2: "yes, it counts"). Within the month's quota it is made as drawn, and counted. **Past it, "অর্ডার তৈরি করুন" asks before the order is made**, in the over-quota sheets' words and ways (OQ-3, §3a): "এই মাসের অর্ডার শেষ" / "এই মাসের 5টা অর্ডার শেষ। এই অর্ডারটা বানাতে 1,000 ক্রেডিট লাগবে।", the flat 1,000 credits (OQ-4), "1,000 ক্রেডিট দিয়ে অর্ডার বানান", "আপগ্রেড করুন", "ক্রেডিট টপ-আপ", "ক্রেডিট ফেরত হবে না।" (`inb-quota`, `IN-17`). Short of credits, top up leads and "আপনার ক্রেডিট কম: লাগবে 1,000 ক্রেডিট, আছে 400 ক্রেডিট।" (`inb-quota-low`); staff who can't spend: "নতুন অর্ডার বানাতে শপের মালিককে বলুন।" (`inb-quota-staff`, OQ-15); a trial past its 5: "ট্রায়ালের 5টা অর্ডার শেষ। চ্যাট থেকে আরও অর্ডার বানাতে প্ল্যান নিন।" with "প্ল্যান নিন" only (`inb-quota-trial`, `IN-18`, OQ-5). In each refusal "আপনার লেখা অর্ডারটা এই ফর্মে থাকবে।" **The auto-unlock switch on** (OQ-8): it goes through and is charged, "অর্ডার বানানো হয়েছে · 1,000 ক্রেডিট কাটা হয়েছে" (`inb-quota-auto`). The order is never made locked: the seller typed it and paid first. **After saving:** the chat shows "অর্ডার #261229-0012 বানানো হয়েছে · দেখুন", the order keeps a link to the chat ("Messenger চ্যাট" on the order page), and the composer offers (never sends) "অর্ডার কনফার্ম হয়েছে আপু। মোট ৳1,520, পণ্য হাতে পেয়ে টাকা দিবেন।" Who may make it: whoever may make orders today (`orders:manage`); others don't see the button. **The edge, listed for the owner:** New order typed by hand stays uncounted (OQ-1), so a seller could copy a chat into New order by hand instead of "অর্ডার বানান"; my reading: accepted for now (it costs the seller the typing the inbox saves), watched in the console's counts (INB-44's "orders made from chats"). | Owner (A2) + default (the sheet, the edge) |

**The customer panel**

| ID | Decision | Who |
|---|---|---|
| INB-27 | **The panel** (a column on a computer; "কাস্টমার" opens it as a sheet on a phone, `inb-customer`, `IN-07`): the photo and name; "চ্যাটে পাওয়া নম্বর" (each phone typed, tap to copy or call); past orders of this customer (number, date, total, status), with the totals "2টা অর্ডার · ৳2,230 ডেলিভারড"; the fake-order check as built (#455: checked when the seller taps "চেক করুন"; without a phone it says "ফোন নম্বর পেলে চেক করা যাবে।"); "অর্ডার বানান". | Default |
| INB-28 | **Who the customer is:** matched by phone only, never by name. A phone typed in the chat that belongs to a shop customer links the chat to them at once; an order made from the chat links the chat (its page-scoped ID) to that order's customer for good. Two different numbers that belong to two customers: the panel shows both, each with its orders. | Default |

**Live, push and sound**

| ID | Decision | Who |
|---|---|---|
| INB-29 | **Live:** new messages, echoes, reads and comments come over the existing live connection (Socket.IO, IDs only; each screen reads the rest over HTTPS as its permissions allow). The icon's count, the list and an open chat change at once. **Sound** (the owner: "please use sound for incoming message"): **web**, the inbox's own chime for each new customer message, distinct from the new-order sound and the chat with Lytro's, played once across every open tab (the built `chat-sound-claim.ts` claim, `notification-sound.ts`), never for the chat the person has on screen, never for the page's own messages or echoes; a row "ইনবক্সে নতুন মেসেজে সাউন্ড" in Notifications › সাউন্ড, on by default, on this device only (`inb-sound`). **APK**: a notification channel "ইনবক্সের মেসেজ" with its own tone (the phone's channel settings change it), and an in-app chime while the app is open, with "অ্যাপ খোলা থাকলেও বাজবে" on by default, never for the open chat (`IN-21`). | Owner (sound) + default (how) |
| INB-30 | **Push** (browser and the APK's phone push, the same sender as the live chat): to each person who may see the inbox and has "ইনবক্সের মেসেজ ও কমেন্ট" on in Notifications (on by default). **One notification per chat**, replaced as messages come: "তানিয়া ইসলাম" / "L সাইজ দিয়েন। আমার নম্বর 01712345678…", then "তানিয়া ইসলাম · 3টা নতুন মেসেজ"; on Android a summary "মেঘ ফ্যাশন · 4টা চ্যাটে নতুন মেসেজ" groups them (`IN-12`). A comment: "নাসরিন আক্তার কমেন্ট করেছেন" / "দাম কত?". No push for the page's own messages or echoes, nor on the device where that chat is open. Tapping opens the chat. | Default (Q7) |

**Staff**

| ID | Decision | Who |
|---|---|---|
| INB-31 | **Two new permissions in the role editor**, after the customers' rows: "ইনবক্সের মেসেজ ও কমেন্ট দেখা" (`inbox:read`) and "ইনবক্সে রিপ্লাই করা" (`inbox:reply`; it also covers public replies, hiding and private replies on comments, and the saved replies). The owner holds both always (`inb-team`). | Owner ("staff permission ইনবক্স") + default (two rows) |
| INB-32 | **Staff without them:** no icon, no rail item, no push; a link to the inbox says "ইনবক্স দেখার অনুমতি নেই। মালিককে বলুন।" **With "দেখা" only:** everything readable, no composer and no comment actions: "রিপ্লাই করার অনুমতি নেই। মালিককে বলুন।" (`inb-staff-read`). | Default |
| INB-33 | **Lytro's support view** (an operator watching the shop) shows the list and the chats' shapes but not their words or photos: "সাপোর্ট ভিউতে কাস্টমারের মেসেজ দেখা যায় না।" | Default (Q12) |

**Page comments (PR 2)**

| ID | Decision | Who |
|---|---|---|
| INB-34 | **The "কমেন্ট" tab** lists comment threads newest first: the post's photo and first words, "বিজ্ঞাপন" for an ad, the commenter, the comment, its time, an unread mark. Filters: "সব", "উত্তর বাকি" (no reply from the page yet), "লুকানো" (`inb-comments`, `IN-09`). | Default |
| INB-35 | **A thread** (`inb-comment`, `IN-10`): the post on top (photo, first lines, "ফেসবুকে দেখুন"), the comment and its replies, and under each comment from a customer: "রিপ্লাই" (public, as the page), "ইনবক্সে মেসেজ" (the private reply), "লুকান". The page's own replies (from Lytro or Business Suite) show on the right as the page. The composer at the bottom writes a public reply: "মেঘ ফ্যাশন হিসেবে পাবলিক রিপ্লাই লিখুন…". | Default |
| INB-36 | **"ইনবক্সে মেসেজ" (the "দাম ইনবক্সে" habit):** a sheet to the commenter with the words ready to change: when the post was imported into a product, "আপু, চিকনকারি কুর্তির দাম ৳1,450। সাইজ M, L, XL। অর্ডার করতে: megh.lytro.app/p/…"; otherwise empty, with the saved replies. A tick, on by default: "কমেন্টেও লিখুন: ইনবক্সে জানিয়েছি আপু 💌". The note: "একটা কমেন্টে একবারই ইনবক্সে মেসেজ দেওয়া যায়। কাস্টমার উত্তর দিলে চ্যাটটা মেসেজে আসবে।" (`inb-private`, `IN-11`). | Default (Q8, Q15) |
| INB-37 | **After a private reply:** the comment says "ইনবক্সে পাঠানো হয়েছে" and the button goes; when the customer answers, a chat opens in "মেসেজ" with "কমেন্ট থেকে: '{comment}'" (INB-15). **Older than 7 days, or Meta says no** (`can_reply_privately` false, which may be every ad comment, R10): the button is off with "7 দিনের বেশি পুরোনো কমেন্টে ইনবক্সে মেসেজ দেওয়া যায় না।" or "এই কমেন্টে ইনবক্সে মেসেজ দেওয়া যাচ্ছে না।" (`inb-comment-used`). | Default |
| INB-38 | **Hide, never delete, in v1:** "লুকান" hides the comment from everyone but the commenter and their friends (Facebook's rule); the row greys with "লুকানো" and "দেখান". Hiding in Business Suite shows here too. Deleting stays in Facebook. | Default (Q11) |

**Shop states, storage and keeping data**

| ID | Decision | Who |
|---|---|---|
| INB-39 | **Shop states:** a trial or a grace period works fully. **Read-only:** the inbox reads, but no replies: "শপ রিড-অনলি, রিপ্লাই করতে প্ল্যান রিনিউ করুন।" **Locked, archived, closed:** the inbox is off and the page's new messages aren't kept (Business Suite still has them); after a renewal, recent chats come back with Meta's 20 latest messages each. **Setup mode** (a shop Lytro is making): off, like FC-14. | Default |
| INB-40 | **Storage:** the photos, voice, videos and files customers send, and those the seller sends, sit in Lytro's private inbox bucket. **They never count toward the plan's storage**, like the live chat's photos (OQ-S8); Lytro pays for them. | Default (the brief's reading: no) |
| INB-41 | **Keeping** (the owner, A3): while connected, messages and comments stay **60 days** (2 months) and photos, voice, videos and files **30 days** (1 month); after a disconnect or an ended connection, **everything is deleted 30 days later** (a reconnect within them keeps the history). All three are console settings (INB-43). The seller sees, at the top of a chat whose older messages are gone, "এর আগের মেসেজ আর রাখা হয় না।", and in place of a file past its days, "ছবিটা আর নেই।" (`inb-old-chat`). Saved replies are the shop's own and stay. Orders made from chats stay; they are the shop's. | Owner (A3) + default (the two lines) |
| INB-42 | **Meta's data-deletion request or "Lytro removed in Facebook"** (FC-15): the connection ends as built, and the inbox's messages, comments and files of that page are deleted at once, not after 30 days. The status page says so. | Default |

**The console**

| ID | Decision | Who |
|---|---|---|
| INB-43 | **Settings › Meta অ্যাপ gains a card "ইনবক্স"** (`inbc-settings`): the rollout switch (INB-3); the webhook address `api.lytro.app/v1/meta/webhook`, its verify state and the last event received; "Meta-র Human Agent অনুমোদন" (off until Meta approves; on lets replies go up to 7 days, INB-24); the keeping settings, in days, 60, 30 and 30 by default (INB-41). A table of listed shops: page, inbox state, page subscribed, last message received. | Default + owner (A3) |
| INB-44 | **The shop page's Facebook card gains an inbox part** (`inbc-shop`): messaging permission, the page's webhook subscription and its fields, the last message received, the last reply sent, the last error code, this month's counts (chats, messages in and out, comments). **No message words, ever** (support explains; it never reads customers' messages). A page Meta unsubscribed (R5) is subscribed again by the hourly check; the card shows when. | Default |
| INB-45 | **The chat with Lytro leaves the APK's Home** (the owner: two identical chat icons there confuse). My reading, drawn:<br>• **Home's shop row:** search, the inbox (with its count), the bell; the support chat's icon goes (`IN-01`);<br>• **Menu:** the chat with Lytro moves from the Help group to the top, right under the shop's card: "লিট্রো সাপোর্ট চ্যাট", with a **headset** icon (never the chat bubble the inbox uses), the unread count, and "লিট্রো উত্তর দিয়েছে" while an answer is unread (`IN-15`). The help line's own "Lytro সাপোর্ট" row (call, WhatsApp, hours) stays in Help as built; the row's name says "চ্যাট" so the two aren't confused;<br>• **the Menu tab** shows the dot while Lytro's answer is unread, as it does for notices (`IN-01`, `IN-15`);<br>• **when Lytro answers, a small card on any screen** (the owner: "When lytro replies use a popup with unread count in any screen"): in the APK, just above the tab bar (above a screen's own button when it has one), the headset with the unread count, "লিট্রো উত্তর দিয়েছে", "দেখুন" and "×" (`IN-22` over Home, `IN-23` over Orders); it shows on any screen but inside the chat with Lytro itself, also when the app opens with an unread answer; its count goes up as more answers come; "দেখুন" opens the chat; "×" hides it until the next answer; it never blocks the screen. On the web the built launcher already comes onto every screen with the count and the chat's sound while an answer is unread (it hides while the page scrolls); the same card sits beside it, with the same words and rules (`inb-support-pop`, `inb-support-pop-orders`);<br>• **Lytro's push** still opens the chat with Lytro directly; Home's plan card's support button still opens it; every "লিট্রো সাপোর্টে যোগাযোগ করুন" button (plan status, wallet, SMS, Home's plan card) carries the headset instead of the bubble;<br>• **the Orders tab's header** also has the support chat's icon (built): it goes too, so a chat bubble always means the inbox (`IN-16`, Q16);<br>• **the web dashboard:** unchanged. Its chat with Lytro is the floating round launcher (Lucide "message", one bubble), not a top-bar icon, and the inbox uses two bubbles ("messages-square"), so the two never sit side by side. | Owner (2026-12-29: move it) + default (where, the icon, the Orders header) |
| INB-46 | **Facebook connect as a task** (the owner: "an important task for new comers and the seller who don't connect yet"). Every shop the console's switch lets connect (FC-40) that has no connection sees, on Home, a card "Facebook পেজ কানেক্ট করুন" with "কাস্টমারের মেসেজ আর কমেন্ট লিট্রোতেই দেখুন।", "কানেক্ট করুন" (Settings › Facebook ও Meta's built connect) and "পরে": **"পরে" hides it for 7 days for that person, then it comes back until the page is connected** (`inb-home-task`, `IN-19`, on the APK in place of the built "Facebook কানেক্ট · শিগগিরই" card, right under the new order's card). A new shop's setup checklist keeps its built Facebook step (FC-1) with the same words (`inb-setup-step`), and the APK's setup steps gain it as step 3, after the first product (`IN-20`). Staff without `settings:manage` don't see it (FC-12). A connected shop never sees it (`IN-01`). **When (the owner, 2026-12-29: "facebook connect is an important task for onboarded seller, when meta verification is done"):** the task and the setup step appear only where connect is available, i.e. the console switch (FC-40). Until Meta Business Verification, App Review and Live mode are done, the switch stays on "শুধু এই শপগুলো" (the test shops), so no other seller sees the task, the step or the "শিগগিরই" card's replacement; a shop where connect isn't available keeps the built "শিগগিরই" card and its checklist doesn't count the Facebook step. Once verified and the switch is on "সব শপ", every onboarded seller who isn't connected sees the task, existing shops as well as new ones. | Owner (the task, after Meta verification) + default (where, "পরে" 7 days) |

## 5. Screens

**Dashboard (`docs/brand/lytro-dashboard.html`, group "Unified inbox (sketch 2026-12-29)"), each on a phone and a
computer, Bangla and English:**

| ID | What it shows |
|---|---|
| `inb-nav` | Home with the inbox icon and its count (4) in the top bar; on a computer the rail's "ইনবক্স" with 4. |
| `inb-list` | "মেসেজ" tab: the chats, newest first; "সব", "না পড়া 4"; search; Tania's row with 3 unread, Sharmin's with "রিপ্লাই আজ সকাল 11:20 পর্যন্ত". On a computer, Tania's chat and her panel open beside it. |
| `inb-unread` | The "না পড়া" filter on: the four unread chats. |
| `inb-search` | Searching "01712": Tania's chat, the message with the number marked. |
| `inb-chat` | Tania's chat: yesterday her photo and "এটার দাম কত আপু?", the page's answer "Business Suite থেকে"; today her question, Sumi's saved reply and product card, her sticker, voice message and "L সাইজ দিয়েন। আমার নম্বর 01712345678, মিরপুর 11, রোড 6" with the number marked and "অর্ডার বানান". |
| `inb-customer` | Phone: the customer sheet (numbers found, 2 past orders, the fake-order check). Computer: the same panel, the check run. |
| `inb-saved` | The saved replies sheet over the chat. |
| `inb-saved-edit` | Editing the saved replies: the five starters, add, edit, delete. |
| `inb-product` | The product picker: search, the shop's products, two ticked, "2টা প্রোডাক্ট পাঠান". |
| `inb-order` | New order from the chat: the banner, Tania's name and number, the kurti (L) ×1, the address empty with "মেসেজ থেকে ঠিকানা পড়ুন", the totals ৳1,450 + ৳70 = ৳1,520 COD. |
| `inb-order-phones` | Two numbers in the chat: the chips under the phone. |
| `inb-order-done` | Back in the chat: "অর্ডার #261229-0012 বানানো হয়েছে · দেখুন", the offered words in the composer. |
| `inb-window-ending` | The amber line: the last 2 hours. |
| `inb-window-agent` | Past 24 hours with Meta's approval: "রিপ্লাই করা যাবে 3 জানুয়ারি রাত 9:40 পর্যন্ত।" |
| `inb-window-closed` | Past 24 hours without the approval: the composer gives way, "Business Suite-এ খুলুন". |
| `inb-failed` | A message that failed: the red line and "আবার পাঠান". |
| `inb-not-connected` | No Facebook connection: the empty state and "Facebook কানেক্ট করুন". |
| `inb-allow` | Connected, the inbox not allowed in Meta's window: "ইনবক্স চালু করুন". |
| `inb-ended` | The connection ended: the red banner, the chats readable, no composer. |
| `inb-empty` | Connected, no messages yet. |
| `inb-staff-read` | A staff member who may only see: no composer, the line. |
| `inb-comments` | "কমেন্ট" tab: threads from a post and an ad, "উত্তর বাকি 3". |
| `inb-comment` | A thread: the post, Nasrin's "দাম কত?" with রিপ্লাই / ইনবক্সে মেসেজ / লুকান, a hidden comment, the page's reply. |
| `inb-private` | The private-reply sheet with the ready words and the tick. |
| `inb-comment-used` | After a private reply ("ইনবক্সে পাঠানো হয়েছে") and an 8-day-old comment (the button off). |
| `inb-team` | The role editor: a new role "মেসেজ স্টাফ" with the two inbox rows ticked. |
| `inb-quota` | The owner's answers: a chat order past the month's 5 orders: 1,000 credits, upgrade, top up (sheet over the form). |
| `inb-quota-low` | · credits short: top up leads; the typed order stays. |
| `inb-quota-staff` | · staff who can't spend: ask the owner. |
| `inb-quota-trial` | · a trial past its 5 orders: "প্ল্যান নিন" only. |
| `inb-quota-auto` | · the auto-unlock switch on: made and charged (toast). |
| `inb-home-task` | Home: "Facebook পেজ কানেক্ট করুন" with "কানেক্ট করুন" and "পরে". |
| `inb-setup-step` | A new shop's setup checklist: the Facebook step in the same words. |
| `inb-sound` | Notifications › সাউন্ড: "ইনবক্সে নতুন মেসেজে সাউন্ড", on. |
| `inb-old-chat` | An older chat: "এর আগের মেসেজ আর রাখা হয় না।" and "ছবিটা আর নেই।". |
| `inb-support-pop` | Lytro answered: the card beside the chat button, on Home. |
| `inb-support-pop-orders` | · the same on Orders. |

**The APK (`docs/brand/lytro-seller-app-v2.html`):** `IN-01` Home: search, the inbox icon (4), the bell, and the Menu tab's
dot (the chat with Lytro's icon gone, INB-45); `IN-02` the chats; `IN-03`
Tania's chat; `IN-04` the saved replies sheet; `IN-05` the product picker; `IN-06` New order from the chat; `IN-07` the
customer sheet; `IN-08` past 24 hours without the approval; `IN-09` the comments; `IN-10` a comment thread; `IN-11` the
private-reply sheet; `IN-12` the pushes on the lock screen (one per chat, the summary, a comment); `IN-13` not connected;
`IN-14` the role's two inbox rows; `IN-15` Menu with "লিট্রো সাপোর্ট চ্যাট" at the top (headset, 1 unread, the Menu tab's
dot); `IN-16` Orders without the chat with Lytro's icon in its header (Q16); `IN-17` a chat order past the month's orders
(the review step, 1,000 credits); `IN-18` the same on a trial ("প্ল্যান নিন"); `IN-19` Home's "Facebook পেজ কানেক্ট করুন"
task; `IN-20` a new shop's setup steps with Facebook as step 3; `IN-21` the sound list with the inbox's channel and the
in-app chime's switch; `IN-22`, `IN-23` "লিট্রো উত্তর দিয়েছে" over Home and Orders. `IN-01` (a connected shop) no longer
shows the built "Facebook কানেক্ট · শিগগিরই" card.

**The console (`docs/brand/lytro-operator.html`):** `inbc-settings` (keeping in days, 60 / 30 / 30; the inbox card in Settings › Meta অ্যাপ, with the
listed shops' table) and `inbc-shop` (the shop page's Facebook card with its inbox part).

**Words (all new screens):** "ইনবক্স"; "মেসেজ"; "কমেন্ট"; "সব"; "না পড়া"; "নাম, মেসেজ বা ফোন নম্বর খুঁজুন"; "আপনি:";
"📷 ছবি"; "🎤 ভয়েস"; "স্টিকার"; "রিপ্লাই {time} পর্যন্ত"; "Business Suite থেকে"; "দেখেছে"; "এই মেসেজটা এখানে দেখা যায়
না"; "Messenger-এ দেখুন"; "এডিট করা"; "বিজ্ঞাপন থেকে এসেছে: …"; "কমেন্ট থেকে: …"; "আগের মেসেজ Messenger-এ আছে"; "মেসেজ
লিখুন…"; "সেভ করা রিপ্লাই"; "প্রোডাক্ট"; "পাঠান"; "অর্ডার করুন"; "2টা প্রোডাক্ট পাঠান"; "অর্ডার বানান"; "চ্যাট থেকে: নাম,
ফোন আর চ্যাটে পাঠানো প্রোডাক্ট বসানো আছে। ঠিকানা মিলিয়ে নিন।"; "চ্যাটে 2টা নম্বর"; "মেসেজ থেকে ঠিকানা পড়ুন"; "অর্ডার
#261229-0012 বানানো হয়েছে · দেখুন"; "এই চ্যাট থেকে অর্ডার এসেছে"; "কাস্টমার"; "চ্যাটে পাওয়া নম্বর"; "আগের অর্ডার"; "ফোন নম্বর
পেলে চেক করা যাবে।"; "আজ সকাল 11:20-এর পর আর রিপ্লাই করা যাবে না। তার আগে রিপ্লাই দিন।"; "রিপ্লাই করা যাবে 3 জানুয়ারি রাত
9:40 পর্যন্ত।"; "24 ঘণ্টা পার হয়ে গেছে, তাই এখন লিট্রো থেকে রিপ্লাই যাবে না। কাস্টমার আবার মেসেজ দিলে রিপ্লাই করতে
পারবেন।"; "Business Suite-এ খুলুন"; "7 দিন পার হয়ে গেছে। কাস্টমার আবার মেসেজ দিলে রিপ্লাই করতে পারবেন।"; "পাঠানো যায়নি।
আবার পাঠান।"; "কাস্টমার এখন মেসেজ নিচ্ছেন না।"; "রিপ্লাইয়ের সময় শেষ, পাঠানো যায়নি।"; "ফেসবুক পেজ কানেক্ট করলে মেসেজ আর
কমেন্ট এখানে আসবে।"; "ইনবক্স চালু করুন"; "ফেসবুকের সংযোগ শেষ হয়েছে · আবার কানেক্ট করুন"; "এখনো কোনো মেসেজ আসেনি। কেউ পেজে
মেসেজ দিলে এখানে দেখাবে।"; "রিপ্লাই করার অনুমতি নেই। মালিককে বলুন।"; "ইনবক্স দেখার অনুমতি নেই। মালিককে বলুন।"; "উত্তর বাকি";
"লুকানো"; "বিজ্ঞাপন"; "রিপ্লাই"; "ইনবক্সে মেসেজ"; "লুকান"; "দেখান"; "ফেসবুকে দেখুন"; "মেঘ ফ্যাশন হিসেবে পাবলিক রিপ্লাই
লিখুন…"; "কমেন্টেও লিখুন: ইনবক্সে জানিয়েছি আপু 💌"; "একটা কমেন্টে একবারই ইনবক্সে মেসেজ দেওয়া যায়। কাস্টমার উত্তর দিলে
চ্যাটটা মেসেজে আসবে।"; "ইনবক্সে পাঠানো হয়েছে"; "7 দিনের বেশি পুরোনো কমেন্টে ইনবক্সে মেসেজ দেওয়া যায় না।"; "এই কমেন্টে
ইনবক্সে মেসেজ দেওয়া যাচ্ছে না।"; "ইনবক্সের মেসেজ ও কমেন্ট দেখা"; "ইনবক্সে রিপ্লাই করা"; "ইনবক্সের মেসেজ ও কমেন্ট" (the
notification switch).

## 6. Every case, with my reading

| Case | Reading |
|---|---|
| Not connected | INB-5: the empty state and "Facebook কানেক্ট করুন". The icon shows no count. |
| The shop can't see Facebook connect yet (console list) | No inbox anywhere (INB-3). |
| Connected without the messaging permissions | "ইনবক্স চালু করুন" in the inbox and on the connected card in Settings; Meta's window asks for the missing part only (INB-4). Comments without `pages_read_user_content`/`pages_manage_engagement`: the comments tab says the same. |
| Partly allowed (messages yes, comments no) | Messages work; the comments tab shows "ইনবক্স চালু করুন" for comments. |
| The page disconnected, the key expired or revoked | FC-10's red banner on the inbox: "ফেসবুকের সংযোগ শেষ হয়েছে · আবার কানেক্ট করুন"; the chats stay readable for 30 days (INB-41); no composer; nothing new arrives. After reconnecting, the gap is filled from Meta (20 latest messages per chat). |
| Meta unsubscribed the page after an hour of failed deliveries (R5) | The hourly check subscribes it again and fetches what was missed from the Conversations API; the console shows when. |
| The 24 hours open | Replies go as RESPONSE; nothing extra shown until the last 2 hours (INB-24). |
| The last 2 hours, without Meta's approval | The amber line with the end time (INB-24); the row in the list carries "রিপ্লাই … পর্যন্ত" (INB-10). |
| Past 24 hours, Meta's approval on | Replies go with HUMAN_AGENT; the quiet line with the 7-day end. Saved replies and product cards are sent by a person, so they count as a person's reply. |
| Past 24 hours, no approval | The composer gives way (INB-24) with "Business Suite-এ খুলুন". |
| Past 7 days | The 7-day line; nothing can be sent until the customer writes. |
| The customer writes again | The window opens at once; the line goes. |
| A Click-to-Messenger ad chat | Open for 7 days from Meta's referral (R9). |
| The page set a default app (R2) | Only when the seller's page has set Business Suite's inbox or another app as its default app: Lytro can't send once the chat is idle 24 h, even with HUMAN_AGENT; the closed line shows from 24 h for that page (Q5). Pages without a default app are unaffected. |
| A customer who already has orders | Matched by phone only (INB-28): when they type a number that belongs to a customer, or after an order is made from the chat (the page-scoped ID is then linked). Never by name. |
| The same phone typed in several messages | One number in the panel. |
| Different phones typed | The latest first; the order form shows chips (INB-25); the panel lists each with its orders. |
| A phone in Bangla digits, with spaces, +88 or dashes | Read as one number (01712345678). Numbers that aren't a Bangladeshi mobile number are left alone. |
| A phone typed by the page itself | Ignored (only the customer's own messages). |
| Photo, GIF | Shown; kept 90 days in the private bucket (INB-40, INB-41). |
| Voice | A play bar with its length; kept 90 days. |
| Video | A picture with ▶; plays in Lytro; kept 90 days. |
| Sticker (the big like included) | A small picture. |
| File | A row with its name and size; opens in a new tab. |
| A shared post, reel, location, call or other kind | "এই মেসেজটা এখানে দেখা যায় না" with "Messenger-এ দেখুন" (INB-13). |
| A message edited by the customer | The new words with "এডিট করা". |
| A message removed by the customer | Kept as it came (no removal event is documented); UNCONFIRMED, tested. |
| A reaction | Shown on the bubble. |
| The seller replies from Business Suite or Messenger (echo) | Shown on the right with "Business Suite থেকে"; the chat counts as read; the window doesn't move (INB-21, INB-11). |
| Lytro's own message comes back as an echo | Matched by its message ID; shown once. |
| Two staff reply at once | Both messages go, each named; "… লিখছে" inside Lytro (INB-22). |
| Staff without "ইনবক্স" | No icon, rail item or push; a direct link explains (INB-32). |
| Staff with "দেখা" only | Read everything; no composer, no comment actions (INB-32). |
| Staff without `orders:manage` | No "অর্ডার বানান". |
| The support view | Message words and photos hidden (INB-33). |
| A comment deleted by the customer | It leaves the list; an open thread shows "কমেন্টটা মুছে ফেলা হয়েছে।" |
| A private reply already used | "ইনবক্সে পাঠানো হয়েছে"; the button gone (INB-37). |
| A comment older than 7 days | The private reply is off with its line; a public reply still works (INB-37). |
| A hidden comment | Greyed with "লুকানো" and "দেখান" (INB-38). |
| A comment on an ad | Listed with "বিজ্ঞাপন" (R6); a private reply where Meta allows it, else the button is off (INB-37). |
| A reply to a reply | Facebook has one level; shown under the first comment. |
| The page's own replies on a post (from Lytro or Business Suite) | On the right, as the page. |
| A comment with a photo or a sticker | Shown. |
| Very long chats | 30 at a time, older on scroll (INB-16). |
| Chats from before the connection | Chats active in the last 30 days, each with Meta's 20 latest messages (R17), "আগের মেসেজ Messenger-এ আছে" on top. |
| The app or browser offline | The existing offline bar; loaded chats stay readable; Send is off ("ইন্টারনেট নেই"), the typed words stay; nothing is queued to go later (the window may close meanwhile). |
| Push grouping | One per chat, replaced; a summary on Android; none for the page's own messages, echoes, or a chat open on that device (INB-30). |
| Many messages at once (a busy evening) | Live events are IDs only; the list reloads in one call; pushes are replaced, not stacked. |
| Trial shop | Everything, free (INB-2). |
| Pay-as-you-go shop | Everything, free. |
| Grace, read-only, locked, archived, closed | INB-39. |
| Setup mode | Off (INB-39). |
| Storage | Never counted (INB-40). |
| Keeping while connected | 12 months for words, 90 days for files (INB-41). |
| Keeping after a disconnect | 30 days, then deleted (INB-41). |
| Meta's data-deletion callback, or Lytro removed in Facebook | Deleted at once (INB-42). |
| The shop deleted (ADM-13) | Deleted with the shop. |
| The customer blocks the page or deletes the chat | A send fails with "কাস্টমার এখন মেসেজ নিচ্ছেন না।" (INB-23). |
| Meta down or rate-limited | The send fails with "আবার পাঠান"; incoming messages wait in Meta's retries and arrive late, in order of their time. |
| The customer's name can't be read (a phone-only account, error 2018218) | "Facebook ব্যবহারকারী" and a plain round mark. |
| The customer's photo link expired | Refreshed on the next message or once a week; meanwhile the first letter. |
| A product sent as a card is later deleted | The card stays in the chat; its link opens the removed-product page (SB-33). |
| A product's price changes after the card was sent | The card in Messenger keeps what was sent; the link shows today's price. |
| Out-of-stock products in the picker | Shown with "স্টক শেষ"; can be sent (INB-19). |
| Hidden or draft products | Not in the picker. |
| An order placed from a card's link | A storefront order, counted and locked past the quota as any (INB-20). |
| An order made with "অর্ডার বানান" | Typed, not counted (INB-26, Q2). |
| A seller with two Facebook pages | One page per shop (FC-3); the second page goes with a second shop. |
| A page already connected to another Lytro shop | Refused (FC-3). |
| Instagram or WhatsApp messages | Not received in v1 (INB-1). |
| Meta Business Agent owns a chat (R20) | Lytro shows the messages and does not send while Meta says another app owns the chat; reading: the composer says "এই চ্যাট এখন Business Suite-এ চলছে।" (UNCONFIRMED how often this happens in Bangladesh). |
| Mark seen | Sent when a person opens the chat (INB-11, Q6). |
| Language | Messages show as written; the screens follow each person's language. |
| A chat order within the month's quota | Made as drawn; it counts (INB-26). |
| A chat order past the quota | The sheet before it is made (INB-26); the trial, the staff and short-of-credits cases as drawn. |
| A chat order with the auto-unlock switch on | Made and charged 1,000 credits; the toast says so. |
| The same chat typed into New order by hand | Uncounted (OQ-1): the edge listed in INB-26, accepted for now. |
| A chat order deleted or cancelled after the charge | No refund, as an unlock (OQ-4, PF-6). |
| A new customer message while the person looks at that chat | No chime, no push on that device (INB-29). |
| Several tabs open | One chime (INB-29). |
| A message older than 60 days | Gone; "এর আগের মেসেজ আর রাখা হয় না।" on top (INB-41). |
| A photo older than 30 days | "ছবিটা আর নেই।" in its place (INB-41). |
| A shop not connected, Home opened | The "Facebook পেজ কানেক্ট করুন" task, unless hidden with "পরে" in the last 7 days (INB-46). |
| Lytro answers while the person is inside the chat with Lytro | No card; the message shows in the chat (INB-45). |
| Lytro answers twice | The card's count goes to 2 (INB-45). |
| The chat with Lytro (APK) | In Menu, at the top, with a headset; the Menu tab's dot while an answer is unread; Lytro's push opens it directly (INB-45). |
| The chat with Lytro (web) | The floating launcher, unchanged; its single bubble differs from the inbox's two (INB-45). |

## 7. What changes underneath (summary)

- **Connect:** the Facebook Login for Business configuration adds `pages_messaging`, `pages_manage_metadata`,
  `pages_read_user_content`, `pages_manage_engagement` (plus what it has); the code reads the granted scopes as FC-9 does.
  A page token is fetched with the business token and kept sealed.
- **Webhook:** `GET`/`POST api.lytro.app/v1/meta/webhook`, signature checked, events queued for the worker.
- **New tenant tables** for chats, messages, files, saved replies, comment posts and comments; a link from orders to chats;
  two permissions; one notification kind; a privacy policy version.
- **Screens:** the inbox in the dashboard and the APK; the role editor's two rows; Notifications' switch; the order page's
  "Messenger চ্যাট" line; the console's card and table.

## 8. Questions for the owner: answered 2026-12-29

A1 and A4 to A15: **yes**, my readings stand. **A2: changed**, chat orders count (INB-26). **A3: changed**, 60 days,
30 days, 30 days after a disconnect, all in the console (INB-41). **Q16 is still open.** The questions as they were asked:

1. **Where the inbox lives:** an icon with the unread count in the top bar (phone and APK) and a rail item on a computer,
   keeping five tabs? Reading: yes. The other way is a sixth tab "ইনবক্স", which crowds the tab bar.
2. **Orders made with "অর্ডার বানান" count toward the month's orders?** Reading: no, like every order the seller types
   (OQ-1). The inbox makes typed orders easy, so a shop on Basic (5 orders) could take most of its orders this way without
   reaching the quota; orders placed by the customer from a product card's link do count. Say if chat orders should count.
3. **Keeping:** messages and comments 12 months, files 90 days, everything 30 days after a disconnect, all console
   settings? Reading: yes.
4. **Meta's Human Agent approval:** ask for it in App Review (it needs Business Verification first), so replies can go up
   to 7 days; until then replies stop at 24 hours with "Business Suite-এ খুলুন"? Reading: yes.
5. **A page that set a default app** in its Page settings (Business Suite's inbox or another app) stops Lytro's replies
   once a chat is idle 24 hours, even with the approval (R2). Pages without one are unaffected. Reading: Lytro shows the
   closed line from 24 hours for such a page and, in Settings › Facebook ও Meta, a line on how to clear the default app;
   confirm the behaviour in the Development-mode test first.
6. **Opening a chat tells the customer "Seen"**, as Business Suite does? Reading: yes.
7. **Push to everyone who may see the inbox**, one notification per chat, with a switch per person, on by default?
   Reading: yes.
8. **The private reply also writes "ইনবক্সে জানিয়েছি আপু 💌" under the comment**, ticked by default? Reading: yes, so
   other people see the page answers.
9. **Saved replies:** five starters written from the shop's settings; anyone who may reply may edit them? Reading: yes
   (the other way: only the owner edits).
10. **The address in "অর্ডার বানান":** not read by itself; "মেসেজ থেকে ঠিকানা পড়ুন" uses today's paid reader? Reading: yes.
    The phone is picked free.
11. **Comments: hide only, no delete in v1?** Reading: yes; deleting stays in Facebook.
12. **Lytro's support view hides customers' message words and photos?** Reading: yes.
13. **Chats from before the connection:** bring chats active in the last 30 days, each with Meta's 20 latest messages?
    Reading: yes (Meta gives no more).
14. **A second Meta window** ("ইনবক্স চালু করুন") if #470's window can't grant the messaging permissions? Reading: OK, as
    the owner agreed for post reading (FC-9).
15. **The private message's form:** Meta allows one message per comment, words or a product card (R10). Reading: words
    with the product's link, as drawn, so the answer (price, sizes) and the link go together; the other way is the card
    with its "অর্ডার করুন" button and no words.
16. **OPEN. The Orders tab's header** also carries the chat with Lytro's icon (built). Reading: it goes too, so in the APK a
    chat bubble always means the inbox and the chat with Lytro lives in Menu (`IN-16`); "লিট্রো উত্তর দিয়েছে" (`IN-23`)
    already covers Orders. The other way keeps it there.

**Listed for the owner, not a question:** a seller could type a chat into New order by hand to stay under the quota
(INB-26); accepted for now and watched in the console's counts.

## 9. Build notes (no code here)

### 9.1 Two PRs, after the screens are approved, in the serial queue

- **PR 1, the Messenger inbox:** connect's permissions + page token + page subscription; the webhook; chats, messages,
  files; replies with text, photos, product cards; saved replies; "অর্ডার বানান"; the customer panel; live + push; echoes;
  the 24-hour states; the two permissions; the console card; the privacy version; the web dashboard and the APK in the
  same PR, with proof.
- **PR 2, Page comments:** the `feed` field; comment posts and comments; public reply, hide, private reply; the comments
  tab on web + APK.
- Each PR: Development-mode test with the owner's page before merge (§9.8).

### 9.2 Connect

- Add to the Facebook Login for Business configuration: `pages_messaging`, `pages_manage_metadata`,
  `pages_read_user_content`, `pages_manage_engagement` (it has `business_management`, `pages_show_list`,
  `pages_read_engagement`). Features: **Business Asset User Profile Access** (names and photos) and, after Business
  Verification, **Human Agent**.
- `meta-connect.service.ts`: an `INBOX_SCOPES` list beside `POST_READING`; the page view gains "inbox allowed". If one
  window can't grant them (R13), a second configuration ID in the console (`meta_inbox_config_id`) and a `start('inbox')`
  that opens it.
- **The page token:** `GET /{page-id}?fields=access_token` with the business token at connect and at the daily key check;
  sealed in a new column `control.meta_connections.page_token_sealed` (`SecretPurpose.MetaPageToken`), **registered in
  `SEALED_COLUMNS` with a reseal e2e case** (the #470 lesson). Never logged.
- **Subscribe the page:** `POST /{page-id}/subscribed_apps` with `messages, message_echoes, message_reads,
  message_reactions, message_edits, messaging_referrals, standby` (PR 1) and `feed` (PR 2); the daily check reads `GET
  subscribed_apps` and subscribes again when Meta dropped it (R5). Disconnect unsubscribes.

### 9.3 The webhook

- `GET /v1/meta/webhook` (on api.lytro.app, the server's `public/meta/webhook`, `@PublicApiRoute`, `@SkipTenant`): answers
  `hub.challenge` when `hub.verify_token` matches `META_WEBHOOK_VERIFY_TOKEN` (server.env, never in the database).
- `POST /v1/meta/webhook`: needs the **raw body** to check `X-Hub-Signature-256` (HMAC-SHA256, `META_APP_SECRET`,
  constant-time compare); refused without a valid signature. It only stores the payload and enqueues it: answer 200 in
  well under 5 s (R5).
- **Queue:** pg-boss queue `meta_webhook`, handled by the worker; one job per entry, keyed by page; the worker finds the
  shop by `page_id` among active connections (FC-3 makes it unique), checks the rollout switch, the shop state (INB-39) and
  the scopes, then writes in the shop's own context (RLS).
- **Idempotency:** messages by `mid` (unique per shop), reads by (thread, watermark), comments by `comment_id` + `verb` +
  `created_time`. Duplicates and out-of-order events are normal (R5): order by Meta's `timestamp`, not arrival.
- **Files:** downloaded by the worker at once (R16) into a private bucket `inbox-media` (like `chat_photos`), resized like
  chat photos; voice and video kept as sent, within a size cap; never in `media_objects` (INB-40).
- **The raw payload** is kept 7 days for replays and then deleted (it holds customers' words).

### 9.4 Data (expand-only; text + CHECK, no new database enum values)

| Table | Content |
|---|---|
| `tenant.inbox_threads` | `id`, `tenant_id`, `channel` ('messenger'), `page_id`, `psid` (unique with tenant + page), `name`, `avatar_key`, `customer_id` (null), `last_message_at`, `last_customer_message_at` (the window), `preview`, `unread_count`, `read_at`, `phones` text[], `referral` jsonb (ad), `from_comment_id`, `created_at`. |
| `tenant.inbox_messages` | `id`, `tenant_id`, `thread_id`, `mid` (unique per tenant), `direction` ('in','out'), `sent_from` ('customer','lytro','page_inbox','other_app'), `sent_by` (user, for Lytro's), `text`, `attachments` jsonb (type, file key, sticker ID, length, name), `product_ids` uuid[], `reply_to_mid`, `reaction`, `edited_at`, `tag` (null or 'HUMAN_AGENT'), `status` ('sending','sent','failed'), `error_code`, `meta_time`, `created_at`. Index (thread, meta_time desc); trigram on `text` for search. |
| `tenant.inbox_files` | `id`, `tenant_id`, `message_id`, `kind`, `bytes`, `key`, `delete_after`, `deleted_at`: the 90-day clean-up's list. |
| `tenant.inbox_saved_replies` | `id`, `tenant_id`, `title`, `body`, `position`, `updated_by`, `updated_at`. Five starters made at the first connect from the shop's delivery zones and sizes. |
| `tenant.inbox_order_links` | `order_id`, `thread_id`, `kind` ('made_from_chat','placed_from_card'). Keeps `orders` untouched and needs no new `OrderSource` value (the previous release reads `OrderSource` strictly). |
| `tenant.inbox_posts` (PR 2) | `post_id`, `tenant_id`, `first_words`, `picture_key`, `permalink`, `ad_id`, `created_time`. |
| `tenant.inbox_comments` (PR 2) | `id`, `tenant_id`, `comment_id` (unique), `post_id`, `parent_id`, `from_id`, `from_name`, `text`, `attachment` jsonb, `created_time`, `hidden`, `deleted_at`, `page_replied_at`, `private_reply_at`, `private_reply_by`, `can_reply_privately`, `thread_id`. |

- All tenant tables under the shop's row-level security, registered in the isolation registry and the field labels, with
  ID targets for the previous-release SEC-02 walk (#473's lesson: seed rows for every new route).
- Permissions `inbox:read`, `inbox:reply` added to `Permission` before any route checks them; the role editor's
  `PERMISSION_ROWS` and `CHANGES` (`inbox:read` → `inbox:reply`); the seller app's role screen.
- A notification kind `inbox` (per-person switch, default on); the push sender's `chat()` pattern with a collapse key per
  thread (FCM `tag`/`collapse_key`, web push `tag`) so one notification per chat is replaced (INB-30).
- Platform settings (text keys, no strict reader): `inbox_visibility`, `inbox_shops`, `inbox_human_agent`,
  `inbox_keep_days` (60), `inbox_file_days` (30), `inbox_after_disconnect_days` (30). No `RateKey`, no ledger kind.
- Audit actions (bn + en Activity sentences, #470's CI lesson): `inbox_enabled`, `saved_reply_changed`, `comment_hidden`,
  `comment_unhidden`. Single messages are not audited (too many; the message keeps its sender).

### 9.5 Sending

- `POST /inbox/threads/:id/messages` (CSRF, `inbox:reply`): checks the window from `last_customer_message_at` (and the
  console's Human Agent switch), writes the message as `sending`, calls the Send API with the page token
  (`messaging_type: RESPONSE`, or `MESSAGE_TAG` + `HUMAN_AGENT`), stores the returned `mid`, then `sent`. The echo that
  follows finds the row by `mid`. Meta's code 10/2018278 → `failed` with the closed reason; 551 → blocked; others → retry
  allowed.
- Photos: uploaded to the inbox bucket first, sent by URL (a signed link valid long enough for Meta to fetch), or through
  `message_attachments` for files over 8 MB.
- The product card: a generic template built on the server from the product (cover, name, the price line, `web_url` to
  `{shop}/p/{id}?ref=inbox-{thread}`), up to 10 elements; the storefront keeps the `ref` with the order so
  `inbox_order_links` gets `placed_from_card` (INB-20).
- `mark_seen` when a person opens a thread (INB-11); no `typing_on` to customers.
- The 24-hour state is worked out in one place on the server and sent to every screen with the thread (one definition).

### 9.5a The chat with Lytro in the APK (INB-45, PR 1)

- `apps/seller-app/src/hub/screens/home.tsx` (~424): the shop row's `IconButton icon="chat"` (`chatT`, `chatUnread`)
  becomes the inbox's button (its count, opening the inbox); the plan card's support button (~579) keeps opening the chat
  with Lytro, with the headset icon.
- `apps/seller-app/src/menu/screens/menu.tsx` (~154): the `chat` row moves above the "শপ চালানো" group, as "লিট্রো সাপোর্ট
  চ্যাট" with a new `headset` icon and the unread count; the bottom bar's Menu tab shows the dot from the same unread flag
  Home used (`chatAt`/`chatSeen` in `hub-context.tsx`).
- `apps/seller-app/src/hub/screens/orders.tsx` (~267): the header's chat button goes (if Q16 stays yes).
- The headset replaces `chat` on the support buttons: `billing/screens/plan-status.tsx` (~91), `billing/screens/wallet.tsx`
  (~220), `sms/screens/sms.tsx` (~368).
- The app's screen comparison (`apps/seller-app/compare`) redraws C-11 (Home), C-12 (Orders) and F-01 (Menu) from `IN-01`,
  `IN-16` and `IN-15`.

### 9.6 Live and push (reuse)

- `ChatSockets`: a new `ShopSocketEvent.Inbox` (`thread_id`, kind: message, read, echo, comment) to the shop room, heard
  only by people with `inbox:read` (the event carries IDs only; screens read over HTTPS).
- `LiveBus` carries the worker's events to the API processes, as the live orders do.
- Push: `PushSender` gains `inbox(tenantId, userId, thread, preview, count)`; previews with the live chat's
  `pushPreview` rules (120 characters, a photo mark); nothing for echoes or the page's own messages.

### 9.7 The privacy policy (a new version, for the owner's approval at the build)

Replaces the sentence "আমরা আপনার ব্যক্তিগত প্রোফাইল, বন্ধু, মেসেজ বা অন্য কারো পেজ পড়ি না।" and adds:

> **বাংলা:** ইনবক্স চালু করলে লিট্রো আপনার পেজের Messenger মেসেজ আর পোস্টের কমেন্ট পায় ও রাখে, যাতে আপনি আর আপনার
> অনুমতি দেওয়া স্টাফ লিট্রো থেকে দেখতে আর উত্তর দিতে পারেন: কাস্টমারের ফেসবুক নাম ও ছবি, তাদের লেখা, ছবি, ভয়েস ও
> ভিডিও। মেসেজ ও কমেন্ট 2 মাস আর ছবি ও ফাইল 1 মাস রাখা হয়; ডিসকানেক্ট করলে 30 দিন পরে সব মুছে যায়। আমরা এগুলো বিজ্ঞাপন বা অন্য
> কোনো কাজে ব্যবহার করি না, কারো কাছে বিক্রি করি না। আপনার ব্যক্তিগত প্রোফাইল, বন্ধু বা ব্যক্তিগত মেসেজ আমরা পড়ি না।
>
> **English:** When you turn on the inbox, Lytro receives and keeps your page's Messenger messages and the comments on its
> posts, so you and the staff you allow can read and answer them in Lytro: your customers' Facebook names and pictures and
> the words, photos, voice messages and videos they send. Messages and comments are kept for 2 months and photos and
> files for 1 month; after you disconnect, everything is deleted after 30 days. We never use them for ads or anything else, and never sell
> them. We never read your personal profile, friends or personal messages.

The privacy version joins `PUBLISHED_PRIVACY_VERSIONS` with its bn + en text, in the same change (LEG-01).

### 9.5b The owner's answers in the build

- **Chat orders count (INB-26):** the month's count of received orders (`RECEIVED_ORDER_SOURCES`, OQ-1) also counts
  `dashboard` orders that have an `inbox_order_links` row of kind `made_from_chat`. "অর্ডার বানান" checks the quota
  before saving: past it, the order is made only after the 1,000-credit charge (the `quota_unlock` rate and
  `LedgerEntryType.QuotaUnlock`, one transaction with the order, as the ledger rule asks), or at once when
  `auto_unlock_over_quota` is on; a trial past its total refuses with `plan_limit_reached`. The order is never stored
  locked. The same rule in one place on the server, used by web and APK.
- **Sound (INB-29):** web, a third chime `inboxSound` in `notification-sound.ts` with its on/off saved per device, the
  claim in `chat-sound-claim.ts` keyed by the message ID so one tab plays it, skipped when the thread is the open one; the
  row in `views/notifications/prefs.tsx`'s `SoundCard`. APK: an Android notification channel `inbox` with its own tone,
  and an in-app chime with its switch on the sound screen.
- **The Facebook task (INB-46):** the Home card from `useMetaConnection()` (available, not connected) and
  `settings:manage`; "পরে" saves a per-person `hide_until` (7 days) on the server so it holds on every device; the built
  checklist step's words change (`ckFacebook`, `ckFacebookD`); the APK's Home card and setup step likewise.
- **Keeping (INB-41):** the nightly clean-up reads `inbox_keep_days`, `inbox_file_days`, `inbox_after_disconnect_days`;
  a thread whose oldest kept message isn't its first shows the line.
- **"লিট্রো উত্তর দিয়েছে" (INB-45):** web, a card beside `ChatLauncher` while `unread > 0` and the chat is closed, hidden
  by "×" until the next answer (kept in session storage by the last message ID); APK, the same card above the tab bar
  from `chatAt`/`chatSeen` in `hub-context.tsx`, on every screen but the chat itself.

### 9.8 Development-mode test plan (the owner's page, before each PR merges)

Only people with a role on the Meta app can write to the page and be seen (§3's box, R12, R18), so the "customers" are
testers. **The two sellers the owner adds as developers** connect their own pages the same way, and test with their staff
and friends added as testers; their real customers' messages arrive only after Business Verification, App Review and Live
mode (§3's box).

1. The owner adds 2-3 testers to the app (their own Facebook accounts) and lists a test shop (rodh-fashion) in both console
   switches; production needs `meta_login_config_id`, `META_APP_SECRET` and the new `META_WEBHOOK_VERIFY_TOKEN`.
2. In the App Dashboard: Webhooks → Page → callback `https://api.lytro.app/v1/meta/webhook` + the verify token; add the
   permissions and features of §9.2 to the Facebook Login for Business configuration.
3. Connect the owner's page from the test shop; check the granted scopes, the page token, `GET subscribed_apps`.
4. Each tester messages the page: text, photo, voice, sticker, a file, a shared post; then the owner replies from Lytro
   (text, photo, a product card, a saved reply) and from Business Suite on a phone (the echo and its app ID, R4).
5. **The unconfirmed items:** one window or two (R13); a page with a default app after 24 h (R2, Q5); `standby` vs
   `messages` delivery; the customer's name and photo (R15); the
   attachment link lifetime (R16); a removed message; `from` on comments (R6); a private reply on a post comment and on an
   ad comment, and the error for a second one (R10).
6. Make an order from a chat; place one from a card's link; check the links.
7. PR 2: testers comment on a post and on a small boosted post (an ad); reply, hide, private reply.
8. Record the screen recordings for App Review from these runs (§9.9).
9. Replies past 24 hours (HUMAN_AGENT) can't be tried before Meta approves the feature (R9): after the approval, reply to a
   tester's 2-day-old chat once before turning the console's switch on.

### 9.9 App Review: the owner's checklist

1. **Business Verification** of the Lytro portfolio (30326730933595525): the legal name exactly as the trade licence. It
   gates Advanced Access and the Human Agent feature, so **it is the step that decides when real customers' messages
   reach Lytro** (§3's box); start it now.
2. The app's basic settings already have the privacy policy, terms and data-deletion URL (FC); the icon 1024×1024; the
   app's category; a published Facebook page linked to the app.
3. **Requests, each with a 1080p screen recording** from the working build and test steps for Meta's reviewers (a test
   shop login):
   - `pages_messaging`: a customer writes, the message shows in Lytro, the seller answers, the answer arrives in Messenger;
   - `pages_manage_metadata`: connecting subscribes the page (show the inbox receiving);
   - `pages_read_engagement` and `pages_show_list`: the connect window choosing the page;
   - `pages_read_user_content`: comments showing in the inbox;
   - `pages_manage_engagement`: a public reply and hiding a comment;
   - `business_management`: the connect (already part of #470's review);
   - **Business Asset User Profile Access**: the customer's name and photo in the list;
   - **Human Agent**: a reply after 24 hours, typed by a person, explaining why customers need it (sellers answer
     order questions the next day).
4. At least one successful call per permission in the 30 days before submitting (Development-mode runs count).
5. The data-handling questions (what's kept, for how long, who sees it: §9.7's text).
6. After approval: switch the app to **Live mode**, then the console's inbox switch to "সব শপ", and "Meta-র Human Agent
   অনুমোদন" on once Meta approves it (A4: apply for it).

## 10. Later (not in v1)

Instagram messages and comments (the same Conversations and webhook model, R20), WhatsApp (the Cloud API through Embedded
Signup as a Tech Provider; coexistence in Bangladesh unconfirmed), the AI sales agent (it points; Lytro answers), automatic
replies and bots, broadcasts, assigning chats to staff, quick replies from a push, deleting comments.

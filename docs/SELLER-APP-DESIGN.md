# Seller app design: an Android app, not a shrunk website

**Status (2026-12-03):**
- **The owner chose "B with A's calm".** It is the app's design system (§2). Directions A and B are kept in the sketch
  as **explored, not chosen**.
- **Onboarding is drawn first** (O-01…O-27, §3), from the owner-approved web onboarding, with the owner's same-day
  decisions on Google, Facebook and email sign-up.
- **The icon's count and the order sound** are drawn too (S-06, S-07, §4).
- **The owner liked the onboarding and the first daily-work batch** ("the sketch is very nice, i like it"); the style
  is locked.
- **Wave 1 is finished in this style** (C-32…C-102, §7a): every order state and action, the courier pickers and
  errors, printing, payments in full, pay-as-you-go fair use, the Home variants, the banners and the app's states.
- **Waves 2 to 4 are drawn too** (D-01…D-38, E-01…E-22, F-01…F-36; §7b–§7d), from the code.
- **Sketch:** `docs/brand/lytro-seller-app-v2.html`.
- **Pictures, at 2x:** `Desktop/Lytro screenshots/seller-app-v2/`.

**Why:** the owner, 2026-12-03: "i think the screen is exactly same as browser app. it does not give us any android app
like feeling…". The first sketch (`lytro-seller-app.html`, 325 screens, PR #435) put the web dashboard's cards inside a
phone frame. It stays the record of *what* each screen holds (SELLER-APP-PLAN.md's parity list). This document decides
*how* the app looks and behaves, and the code decides *what it says* (§5).

---

## 1. Principles

1. **It must feel like Android.**
   - Edge to edge: the app draws under the status bar and the gesture bar.
   - The system back gesture always does the expected thing: close the sheet, then the screen, then leave.
   - Material 3 parts sellers already know from Gmail, WhatsApp and bKash:
     - a bottom navigation bar with a pill;
     - bottom sheets instead of pop-up boxes;
     - chips instead of drop-downs;
     - a snackbar with "আনডু" instead of "Are you sure?".
   - Android's own screens wherever Android has one: the Google account sheet, the notification question, the
     add-contact screen, the phone's notification settings.
2. **One hand, thumb first.**
   - Everything frequent sits in the lower half: the navigation bar, the FAB, sheet buttons and the order page's
     action bar.
   - Top-bar icons hold only what's rare: search, লিট্রো চ্যাট and the bell.
   - Touch targets are at least 48dp.
3. **Speed for inbox sellers.** Each Messenger order must be faster than writing it in a notebook:
   - a new order in three short steps, with ONE address box;
   - swipe an order to confirm, swipe the other way to call;
   - confirm from the order page in one tap, then book the courier in one more.
4. **Photos carry the meaning.** Every order row, card and notification shows the photo of what was ordered (SA-29,
   SA-31). Sellers recognise products by picture faster than by name.
5. **Bangla first, readable at arm's length.**
   - Bangla body text is 15–16sp with a 1.45 line height.
   - Numbers use Roboto digits, so money columns line up and big figures read at a glance.
   - Labels follow the style guide: transliterated words (কনফার্ম, শিপ, সেভ, সিলেক্ট, ইমপোর্ট, ফুল), the brand as
     লিট্রো, and phone numbers with their digits together (01711234567).
6. **Calm by default, loud only for money.** Colour marks status. The only loud things are a new order, money waiting
   and a problem.

## 2. The design system: "B with A's calm" (chosen 2026-12-03)

### 2.1 The three rules

1. **The branded teal header appears only on Home, Orders and the order page.**
   - It is a gradient, #0a5953 → #0e7d74 → #17a89e.
   - It carries the screen's money: this month's sales, the order count, the COD to collect.
   - It shrinks into a small teal bar on scroll.
   - Every other screen uses A's plain top app bar.
2. **Amber (#f2a516, ink #10201f) marks only two things:**
   - the ONE main action of a screen (কনফার্ম, সেভ করুন, এগিয়ে যান, শপ তৈরি করুন);
   - the new-order banner.

   A screen may have no amber at all. The welcome screen has none: Google's button must stay white by Google's rules.
3. **Everything else is A's tonal calm:**
   - surfaces, lists and settings;
   - status chips and sheets.

Home keeps B-01's look, because the owner liked it ("b-01 home.png sketch is nice"). That look is the teal header with
the big money, the four quick-action tiles, a new-order card with কনফার্ম, colour tiles and the Facebook connect card.
Home is not calmed.

**Explored, not chosen:** A ("Material You, calm") and B ("Bold branded") stay in the sketch as A-01…A-06 and
B-01…B-06 for the record.

### 2.2 Tokens

| Role | Value |
|---|---|
| primary / on-primary | #006b63 / #ffffff |
| header gradient | #0a5953 → #0e7d74 → #17a89e |
| primary-container / on | #a6f2e6 / #00201d |
| secondary-container / on (chips, nav pill) | #cde8e3 / #06201c |
| accent: the one main action and the new-order banner | #f2a516 with ink #10201f |
| surface / lowest / low / container | #f4fbf9 / #ffffff / #eef5f3 / #e8efed |
| on-surface / on-surface-variant | #161d1c / #3a4644 |
| outline / outline-variant | #6a7875 / #bcc9c5 |
| error / error-container | #ba1a1a / #ffdad6 |
| notice (info, "no phone yet") | #fff8e6 with ink #4a3200 |

- Muted text never goes lighter than #3a4644, the neutral-700 rule.
- Status chips always carry their word, never colour alone:

  | Status | Background / text |
  |---|---|
  | কনফার্ম বাকি | #ffefcc / #5a3c00 |
  | কনফার্মড, প্রসেসিং | #d3f2ee / #043f3a |
  | শিপড | #dde8ff / #0b3a7a |
  | ডেলিভারড | #dcf2dc / #14521a |
  | হোল্ডে | #efe3ff / #3a1f66 |
  | ক্যানসেলড, রিটার্নড | #ececec / #3d3d3d |

**Type** (sp; Bangla in Hind Siliguri, Latin and digits in Roboto):

| Style | Size / line height | Used for |
|---|---|---|
| Display | 40–44 / 1.15, weight 700 | the header's money, the COD, price entry |
| Headline | 22–24 / 1.3 | screen titles, onboarding titles |
| Title | 16–17 / 1.35, weight 600–700 | card titles, names |
| Body | 15–16 / 1.45 | lists, fields |
| Label | 13–14 / 1.3, weight 500–600 | chips, buttons, nav |
| Caption | 12–12.5 / 1.4 | hints, time ago |

**Shape and depth:**
- A 4dp grid. Screen margin 16dp. List rows at least 56dp, 72–88dp with a photo.
- Radii: chips 8, cards 16–20, sheets 28 (top), FAB 16, buttons fully round.
- Tonal surfaces. A soft shadow only on cards over the header, the FAB, sheets and the snackbar.

### 2.3 Components

| Component | Behaviour |
|---|---|
| Navigation bar | The built hubs: **হোম, অর্ডার, শপ, ওয়ালেট, মেনু**. Pill on the current one; a count on অর্ডার (orders to confirm). |
| Top app bar | Search, **লিট্রো চ্যাট** (with a badge) and the bell (with the unread count). |
| The + menu's quick actions | The built four: **নতুন অর্ডার, প্রোডাক্ট, স্টক যোগ, টপ-আপ**. On Home they are tiles under the header. |
| Extended FAB | Amber "নতুন অর্ডার" on Orders. It shrinks to an icon on scroll and moves above a snackbar. |
| Bottom sheet | Every create, pick and confirm: filters, cancel reason, courier, payment verify, the phone step. Back closes it. |
| Swipe actions | Orders: right = কনফার্ম, left = কল. A snackbar with আনডু; no confirm dialog. |
| Notifications | Per-channel sound (§4). A big picture of the ordered item with কল করুন and খুলুন. Lytro's chat replies are a message thread with উত্তর দিন. |
| Text fields | Outlined, with a floating label. Phone fields keep digits together and use the number keyboard. |

**Motion:** standard Material easing. Sheets 300ms, exits 200ms. Container transform from an order row into its page.
Nothing pulses except the order tone (§4).

**Accessibility:**
- Contrast at least 4.5:1, header text checked on the darkest stop.
- Font scaling to 130% without clipping.
- A Bangla TalkBack label on every icon button.
- Every swipe also exists as a button.

## 3. Onboarding (app)

**Source:** the web onboarding as merged on main: the tour #471 (1347d81c), on top of #465 and #469
(`docs/ONBOARDING-FLOW-DESIGN.md` §7; `apps/dashboard/src/views/welcome/*`, `views/set-up`, `views/product`
(`samples-leave.ts`), `lib/welcome.ts` for the contact card; the words in `i18n/locales/onboarding/bn.json`: `cs*`,
`pw*`, `su*`, `wc*`, `wn*`, `ws*`). Checked against main on 2026-12-03; where the web's words change later, the app
takes the change. The app draws the same steps the Android way.

**Checked against main, 2026-12-03:**
- The shop preview's frame is titled **আপনার শপ** (`wcShopFrame`) on both the samples step and the logo step (O-08,
  O-10).
- The shop-type step's button is the built **সেভ করে ড্যাশবোর্ডে যান** (`suSubmit`), though the tour follows (O-07).
- O-10's "আর দুইটা ছোট ধাপ, তারপর প্রোডাক্ট।" is app words: the web has one step there (`wcOneMore`), because its
  notification question rides on the install step the app skips.
- The notification step (`wn*`), the support step (`ws*`, the hello `wsHello` sent through wa.me) and the contact card
  (`FN:Lytro সাপোর্ট`, `ORG:Lytro`, the phone, `URL`) match O-11…O-18 word for word.
- The first landing has the tutorial row and no link card; opening the add form removes the samples once and silently,
  for someone who may manage products, never in a Lytro setup session (`useSamplesLeaveOnAdd`).

**Owner decisions, 2026-12-03 (both apps):**
- No sign-up except the phone one asks for a phone. That covers Google, Facebook and email. The web follows the same,
  and the other session has been told.
- The phone is asked later, optional and never blocking, in two places:
  - Home's set-up step **"ফোন নম্বর দিন — অর্ডারের SMS পেতে"**;
  - the same prompt on Settings → SMS.
- A phone sign-up is unchanged: the phone is the sign-up.

### 3.1 The flow, step by step

| Web step | App step | Screens |
|---|---|---|
| Sign-in: phone, code, Google, Facebook (one door, AUTH-12) | The same one door. **Google first, then the phone, then Facebook** (§3.3). The terms box is ticked, as built (LEG-01). | O-01 |
| The code | The same; Gboard's "From Messages" suggestion fills it in one tap | O-02 |
| Google / Facebook (`auth/oauth/$provider`) | Google: Android's own account sheet (Credential Manager), one tap. Facebook: the Facebook app if installed, else a Custom Tab; back in Lytro, "লগইন হচ্ছে…" | O-03, O-04 |
| Create shop: শপের নাম + আপনার নাম, the live link line | The same. After Google or Facebook, আপনার নাম comes from the profile and the shop name starts empty. A line offers a known seller the way back: "…-এ কোনো শপ নেই। আগে থেকে শপ আছে? ফোন নম্বর দিয়ে লগইন করুন". | O-05 |
| Password, optional (পরে করব); the Facebook-only note | The same, with the built note for a Facebook-only account | O-06 |
| মূলত কী বিক্রি করেন? (এখন বাদ দিন) | The same tiles; the built button সেভ করে ড্যাশবোর্ডে যান | O-07 |
| The shop with its samples (আপনার শপ এমন দেখাবে…) | Full screen, inside the app, marked প্রিভিউ; samples tagged স্যাম্পল | O-08 |
| The logo (লোগো বেছে নিন / পরে করব) | Camera or gallery | O-09 |
| The shop with its logo | The same; the bar says "আর দুইটা ছোট ধাপ, তারপর প্রোডাক্ট।" | O-10 |
| **Install the app (§7.7)** | **Skipped**: the seller is already in the app | — |
| অর্ডার এলেই ফোনে জানুন (K, K-on, K-blocked) | The same words. Android 13+'s own question. On or blocked, and blocked has **সেটিংসে চালু করুন**, which opens Lytro's page in the phone's notification settings. A no-phone account gets one more line (O-12). | O-11…O-15 |
| লিট্রো সাপোর্ট নম্বর সেভ করুন (§7.8) | The same words. "কন্টাক্ট সেভ করুন" opens Android's own add-contact screen, prefilled Lytro সাপোর্ট / Lytro / +8801711223344 / https://lytro.app. "WhatsApp-এ হ্যালো বলুন" opens WhatsApp with the hello. | O-16…O-18 |
| The first landing: the add form with the tutorial row (§7.9) | The same: "ভিডিও দেখুন: কীভাবে প্রোডাক্ট যোগ করবেন · পর্ব ৩ · ৩:১২". The camera comes first. | O-19 |
| Opening the add form removes the samples (§7.10) | The same, silently: nothing on screen says so | — |
| Home | B-01's look, after the first product | O-20 |

**Each sign-up path, in order:**
- **Phone:** O-01 → O-02 → O-05 (both names typed) → O-06 → O-07 → O-08 → O-09 → O-10 → O-11 → O-13 → O-14 or O-15 →
  O-16 → O-17 → O-18 → O-19 → O-20.
- **Google:** O-01 → O-03 → O-05 → O-06 → … the same, but with O-12 in place of O-11, and Home is O-22.
- **Facebook:** O-01 → O-04 → O-05 → O-06 (with the Facebook-only note) → … the same as Google.

**An existing seller's first app launch:**
1. They sign in at O-01, by Google, the phone or Facebook. An account found by Google or Facebook goes straight in.
2. Then O-21 ("আবার স্বাগতম"): the notification step and the support step, once each (O-11/O-12 → O-13 → O-14/O-15,
   then O-16 → O-18).
3. Then Home.

**When the notification question comes:**
- for a new seller, right after they first see their own shop (after the logo);
- for an existing seller, right after sign-in.

The wording matches the web's step: "অর্ডার এলেই ফোনে জানুন".

### 3.2 Every case, and my reading

- **The install step** is dropped in the app. "আর দুইটা ছোট ধাপ" on O-10 counts the notification and support steps.
- **The Android question is in the phone's language.** Most sellers' phones are in English, so O-11 says "Allow চাপবেন",
  as the web does.
- **Blocked:**
  - Android asks twice at most.
  - After "Don't allow", O-15's **সেটিংসে চালু করুন** opens Lytro's notification page in the phone's settings.
  - Menu → সেটিংস → নোটিফিকেশন (S-07) shows the same state later.
- **The support step's ✓ marks** say the seller took the step. We can't know whether the contact was saved or the hello
  sent, as on the web.
- **Samples:**
  - They are removed silently when the add form opens, on any visit (§7.10).
  - O-20 says "শপে দেখা যাচ্ছে" about the new product, not "samples removed".
- **The password for a Facebook-only account:** the step still shows, with the built note. পরে করব works. It is only
  useful once a phone is added; signing in stays by Facebook until then.
- **Google picked by mistake** (a seller with a shop picks a Google account that isn't on it):
  - O-05 says that account has no shop and offers "ফোন নম্বর দিয়ে লগইন করুন".
  - The built server makes the account at the Google step. If the seller then signs in by phone, a shop-less Google
    account is left behind.
  - **Trap:** adding that Google account to the real one is then refused ("এই অ্যাকাউন্টটি যুক্ত করা যাচ্ছে না",
    AUTH-08).
  - My reading: the server should let "যোগ করুন" take a provider identity from an account that has no shop and no
    other way to sign in. That is a small server follow-up; the owner decides.
- **An email option:** the app's door has no email button, as the web's door has none today. If one is added, it
  follows the same rule: no phone step.

### 3.3 The order of the three ways (my recommendation)

**Google first, then the phone, then Facebook.**
- **Google is now the shortest sign-up.** With no phone step after it:
  - it is one tap (every Android phone has a Google account, because the Play Store needs one);
  - there is no SMS wait and no SMS cost to Lytro;
  - the seller's name comes prefilled.
- **The phone is second.** It is the way a seller with a password signs in, and it is the only sign-up that brings the
  phone, which order SMS needs.
- **Facebook is last.**
  - It leaves the app for Facebook and comes back.
  - Many sellers' Facebook accounts carry no email, so those accounts get the Facebook-only recovery risk.
  - It stays visible, because sellers live in Facebook.
- **The cost of Google first:** more shops start without a phone, so without order SMS. In the app that is covered by
  push, which this flow switches on (O-12 says so), and Home asks for the phone (O-22).

### 3.4 The phone, later (no-phone accounts)

The app follows the owner-approved web design exactly (2026-12-03, feat/no-phone-signup: TENANT-DASHBOARD-DESIGN §7.35
"No phone after a Google, Facebook or email sign-up", AUTH-28, TVR-01 and AUTH-09 amended; the prototype's `np-*`
screens; PNGs in `Desktop/Lytro screenshots/no-phone-signup/`).

- **Sign-up:** Google, Facebook or email → create shop (O-05) → password → what you sell → the tour. No phone step.
  A phone sign-up is unchanged.
- **Without a phone, the owner's SMS (new order, trial and pay-as-you-go notices, the shop-ready text) go nowhere.**
  The bell and push carry them. O-12 says so: "অ্যাকাউন্টে ফোন নম্বর নেই, তাই অর্ডারের SMS আসবে না। অর্ডারের খবর আসবে
  এই নোটিফিকেশনে।" Email is not promised: the web PR builds none.
- **Home's checklist** (O-22): **"ফোন নম্বর দিন — অর্ডারের SMS পেতে"**, with "কাস্টমারও তখন বিকাশ-নগদে পে করতে পারবে"
  under it, the last item of the first group. It shows only to an owner with no phone, counts in the total while it
  shows, and goes once a phone is added. No other Home warning, except the web's one case: no phone and notifications
  on no device ("নতুন অর্ডার এলে আপনাকে জানানোর কোনো পথ নেই। ফোন নম্বর দিন বা এই ফোনে নোটিফিকেশন চালু করুন।"). In
  the app, push on this phone rules that out, so it isn't drawn.
- **The sheet** goes phone (O-23) → SMS code (O-24) → added (O-28). It is the sheet Payment methods already uses, its
  lead naming the SMS: "নতুন অর্ডার এলে এই নম্বরে SMS যাবে। নম্বরটি আপনার অ্যাকাউন্টে যোগ হবে, এটা দিয়ে লগইনও করতে
  পারবেন। কোডের জন্য আপনার কোনো চার্জ নেই।" Added, the row goes and a toast says "ফোন নম্বর যোগ হয়েছে। নতুন অর্ডারের SMS
  এই নম্বরে যাবে।"
- **A number on another account** (O-29): refused only once its code is right, as built: "একটা নম্বর একটা অ্যাকাউন্টেই
  থাকতে পারে। আপনার আরেকটা নম্বর দিন।" with only **অন্য নম্বর দিন**. No account merge, and no switching to that
  account from inside a shop.
- **Settings → SMS** (owner only; O-25): the "আপনাকে" card says "মালিকের ফোনে যায়। আপনার এখনো কোনো ফোন নম্বর নেই, তাই
  এগুলো বন্ধ আছে।" with **ফোন নম্বর দিন**; tapping one of its switches opens the same sheet (O-30). Added (O-31), the
  owner's phone shows, "নতুন অর্ডার" SMS turns on ("ফোন নম্বর যোগ হয়েছে। "নতুন অর্ডার" SMS চালু হলো।", PR #472's
  `p37PhoneAdded`) and the others keep their defaults. From Home the toast is `ckPhoneAdded` (O-28).
- **What the server does** (PR #472, head 1ea8c3f5): sign-in never asks verify-phone; the owner identity is the sign-up
  identity and `ownerPhone` is null; a phone verified later (`/me/identities/verify`) becomes the owner's SMS phone in
  their live shops and turns the new-order SMS on.
- **Payments (TVR-01, kept):** with no verified owner phone, the shop offers shoppers cash on delivery only, until a
  phone is added. Payment methods (F-10) shows the built line "আপনার ফোন নম্বর ভেরিফাই করা নেই, তাই কাস্টমার অনলাইনে
  পে করতে পারবে না।" with **ভেরিফাই করুন**; bKash, Nagad and bank are greyed. The verify sheet (F-11) is the built one
  ("ফোন নম্বর ভেরিফাই করুন"). With a phone, F-37 and F-38.
- **The new-shop limit** (AUTH-09, TEN-15) is server-side only, with no screen: one shop per verified identity and one
  per internet connection in 90 days. An owner with no phone is counted by the identity the session signed in with
  (Google, Facebook or email), else the account's oldest identity.
- **The app reads `/me`:** `needsPhone` stays in the answer and is always false.

### 3.5 Settings → লগইনের উপায় (built: `identities`)

- O-26 lists ফোন নম্বর, ইমেইল, Google and Facebook, each with যোগ করুন or সরান.
- A refused add shows the built server words: **"এই অ্যাকাউন্টটি যুক্ত করা যাচ্ছে না। অন্য একটি ব্যবহার করুন।"**
  - The coordinator's suggestion "এই Google অ্যাকাউন্ট অন্য একটি লিট্রো অ্যাকাউন্টে আছে" would tell anyone that the
    account is on Lytro.
  - The built words don't, so I kept them. Changing them is the owner's call.
- **The last way can't be removed** (O-27, the built words): "এটাই লগইনের একমাত্র উপায়" / "আগে একটা ফোন, ইমেইল বা
  Google যোগ করুন, তারপর এটা সরাতে পারবেন।" / "আগে আরেকটা যোগ করুন".

### 3.6 The welcome and the phone on one screen (O-01b, O-01c, O-01d; owner 2026-12-08)

**The owner, 2026-12-08:**
- "since there is only phone signup now we can merge login screen with welcome screen";
- "icon-> splash-> welcome screen+ phone input or password login -> phone number -> otp -> in or password login then in";
- "sketch the welcome screen first".

**The flow:**
- icon → splash (C-01) → **O-01b**, the welcome with the phone on it.
- The phone path: O-01b → the code (O-02) → in.
- The password path: পাসওয়ার্ড দিয়ে লগইন করুন → C-05 → in.

**What changes:** O-01b replaces the built O-01. It brings back C-02's photos, the order card and its words, and adds the phone box under them. Nothing else moves: the code, the password screen, the terms tick and the staff link stay as built in #478.

| Case | What happens (my reading) |
|---|---|
| Already signed in | Splash → Home. No welcome. |
| A new number, এগিয়ে যান | The human check if the server asks (as today) → O-02 → the shop is created (O-05…). |
| A known number, এগিয়ে যান | → O-02 → Home. Several shops → the shop picker (C-08). |
| The number is wrong (not 01 + 9 digits) | The box's own error under it. The screen stays. |
| Terms unticked | এগিয়ে যান is off, as today. |
| পাসওয়ার্ড দিয়ে লগইন করুন | C-05, with the number already typed. Wrong password: the server's words. Forgot: the reset (web, until PR E). |
| স্টাফ? এখানে লগইন করুন | The staff sign-in (web, until PR E's G-34). |
| Typing (O-01c) | The photos and the line under the words fold away. The box and এগিয়ে যান sit above the keyboard; the terms and staff link are a scroll away. Closing the keyboard brings the photos back. |
| A short phone (under 700dp) or a large display size | The photo row shrinks first, then the screen scrolls. Text never clips. |
| EN | The same screen in English: "Facebook orders, in one place, no hassle." |
| Offline | The offline bar. এগিয়ে যান says there's no internet; what's typed stays. |
| Google / Facebook later | O-01d: Google above the phone, Facebook below it, on this same screen. No second screen. |

**Google and Facebook on it (O-01d; the owner, 2026-12-08: "can we incorporate facebook and gmail in this way"):**
- The order follows §3.3: **গুগল দিয়ে চালিয়ে যান** first, then "অথবা ফোন নম্বর দিয়ে" and the phone, then "অথবা" and **ফেসবুক দিয়ে চালিয়ে যান**.
- To fit all three, the photo row is shorter and the line under the words goes.
- **Each row appears only once its way is live**, and the screen closes up around a hidden row. With both hidden it is O-01b.
- **Google needs:**
  - a server route that takes the Google ID token from Android's Credential Manager (O-03), because Google refuses its sign-in inside a web view;
  - the owner's Android OAuth client in Google Cloud. That client is tied to the release key's SHA-1, so it comes after the release key.

  The route and the button can be built now and switched on by the client ID.
- **Facebook needs Meta live again.** The developer account has been locked since 2026-12-03, and `meta_login_config_id` is empty. O-04's hand-off is the flow.
- Both keep #472's rules: no phone step after them; COD only until a phone is added (TVR-01); Home asks for the phone later (O-22).
- While the phone is typed (O-01c), the Google row and the photos fold away. The Facebook row is a scroll away.

**Photos:**
- Bundled in the app, so they load offline: fashion-5 (chikankari kurti), fashion-6 (saree) and fashion-7 (a palm-print shirt). All are under the Pexels licence (sample-photos/builder/CREDITS.txt).
- fashion-7 replaces C-02's red polo: its collar label shows another brand's logo.

**Built (PR #486, approved 2026-12-10):**
- O-01b replaces O-01 in the app; O-01c folds as the box is tapped and while the keyboard shows. On a short phone the
  photo row gives up height first, down to half, then the screen scrolls.
- Google: the app's own module `modules/lytro-google` (Credential Manager, "Sign in with Google") and two server
  routes, `POST /auth/google/nonce` and `POST /auth/google/id-token` (API-CONTRACT §2). The row shows only when
  `GET /auth/providers` names `appGoogleClientId`, which needs `GOOGLE_APP_SIGN_IN_ENABLED` on the server. If Google's
  sheet fails for any reason but the seller's cancel, the row goes for the session and the web's words show.
- Facebook: the row is built and off (`FACEBOOK_SIGN_IN` in the app's config.ts) until Meta is live again and O-04 is
  built.

## 4. Notifications: the icon's count and the order sound (owner 2026-12-03)

The owner: "we need a notification count badge on app icon when there is new notification and with a sharp sound".

### 4.1 The count on the icon (S-06)

- **The count is the unread notifications,** the same number as the in-app bell. It drops as they are read and goes
  when all are read.
- **How it shows depends on the phone's launcher:**
  - Samsung and Xiaomi show the number;
  - Pixel shows only a dot;
  - a long-press shows the count and the latest alert, above the shortcuts.
- **Reading in the app also clears that alert from the notification shade,** so the launcher's count drops with the
  bell's.
- **One phone, several shops:** the token rides on the session (SA.1), so one phone hears every shop its person belongs
  to. My reading: the icon counts the unread of all those shops; with one shop it equals the bell.

### 4.2 Sound by channel

Android files every alert in a channel. The seller sees the channels by name in the phone's settings.

| Channel (app) | SA.1 groups mapped to it | Importance | Sound | Vibration |
|---|---|---|---|---|
| **নতুন অর্ডার** | `orders` | High: shows on top of the screen | Lytro's own short, sharp order tone | A short double pattern |
| **পেমেন্ট এসেছে** | `payments` | Default | A softer Lytro tone | Once |
| **লিট্রো চ্যাট** | `lytro` (chat replies and tests) | Default | The phone's normal message sound | The phone's default |
| **অন্যান্য** | `couriers`, `stock`, `media`, `account` | Default | The phone's default | The phone's default |

- **The tones are Lytro's own**, made by us, so no licence is needed. Each is under a second, and they are two files
  in the app.
- **Silent and Do Not Disturb are respected.** A silent phone or Do Not Disturb plays no tone; the alert still arrives.
  S-07 says so.
- **In the foreground:**
  - a new order plays the same tone with the in-app new-order banner;
  - it plays through the notification's own sound, not a media player, because the media volume ignores silent mode.
- **A channel's sound can't change after it is made.** Android keeps the first settings, so a new sound needs a new
  channel id:
  - ids carry a version (`new_order_v1`, `payment_v1`, `lytro_chat_v1`, `other_v1`);
  - the app deletes the old id when it makes the new one;
  - the server picks the id by the app version it already keeps with each token.
- **The in-app settings page** (S-07, Menu → সেটিংস → নোটিফিকেশন) shows:
  - the permission state;
  - the icon count;
  - each channel with its sound and vibration;
  - a ▶ **সাউন্ড টেস্ট** button per channel, amber for নতুন অর্ডার;
  - "ফোনের সেটিংসে বদলান ↗" per channel;
  - the silent/DND note;
  - the built "কোন খবর আসবে" switches (বেল, পুশ আর ইমেইল).

  ▶ posts a real test alert on that channel, so the seller hears exactly what an order sounds like on their phone,
  with their own volume and silent setting.

## 5. The current app, from the code (the source of truth)

The code wins over any sketch: screens take the built content and wording. This was read from `origin/main` on
2026-12-03.

**Signed out:**
- `sign-in`: one door, AUTH-12, with the terms box ticked;
- `verify-code`, `verify-phone`, `forgot-password` and its verify step, `set-password`;
- `staff-sign-in`, `staff-set-password`;
- `auth/oauth/$provider/callback`, `auth/setup` (an operator-created shop's hand-over);
- `create-shop`, `set-up` (the shop type);
- `shops` (কোন শপে যাবেন?), `checkout`.

**The tour:** `welcome` (the shop with samples), `welcome/logo`, `welcome/done`.

**Hubs:**

| Hub | What it holds |
|---|---|
| হোম | Stats: আজকের অর্ডার, শিপ করতে, এই মাসের বিক্রি (ডেলিভারড অর্ডার থেকে); the job queue; the set-up checklist; the samples card; the link card with কপি / শপটা দেখুন |
| অর্ডার | Tabs: কনফার্ম বাকি, কনফার্মড, প্রসেসিং, হোল্ডে, শিপড, ডেলিভারড, রিটার্নড, ক্যানসেলড, সব |
| শপ | Products |
| ওয়ালেট | Balance, payments, billing |
| মেনু | Everything else |

**Orders:**
- the order page, edit, and new order (ONE address box, #460);
- short lines: "{n}টা কম", "অর্ডারে {o}, স্টকে {h}";
- the fraud check, off by default and run on tap: "এই নম্বর চেক করুন";
- courier booking and tracking, cancel with a reason, label print.

**Products:**
- new and edit (the short form, আরও সেটিংস, photo as design);
- categories, attributes, add-ons, offers.

**Stock:** stock, checks, expiring, value; purchases and suppliers.

**Money:**
- payments: ভেরিফাই বাকি / ভেরিফাইড / রিজেক্টেড;
- balance, billing, invoices, plan, renew, usage, sales.

**Settings:**
- shop, brand, delivery;
- couriers, payment methods, SMS, notifications;
- fraud checks, listener, Meta, tax, storefront (design, themes, domain);
- export, API keys, developers;
- team and roles, account (লগইনের উপায়).

**Also built:** customers, activity, notices (Lytro-র নোটিশ), search, tutorials, লিট্রো চ্যাট (#456).

**Coming, drawn as coming:** Facebook connect ("শিগগিরই"), the WhatsApp one-tap.

## 6. Where the code changed the earlier sketches

| Earlier sketch | The code says | Now |
|---|---|---|
| Nav tab "প্রোডাক্ট" | The hub is **শপ** | শপ |
| Home money "আজকের বিক্রি" | **এই মাসের বিক্রি (ডেলিভারড অর্ডার থেকে)** | This month |
| Invented quick actions | The + menu's four: নতুন অর্ডার, প্রোডাক্ট, স্টক যোগ, টপ-আপ | The four |
| Order filters "নতুন / পথে" | The built tabs (§5) | The built tabs |
| "১টা কম" wording | "{n}টা কম", "অর্ডারে {o}, স্টকে {h}" | As built |
| "ডেলিভারি রেকর্ড" | "এই নম্বর চেক করুন", on tap | As built |
| Payments "এসেছে / মিলেছে" | ভেরিফাই বাকি / ভেরিফাইড / রিজেক্টেড | As built |
| Chat agent "লিট্রো টিম" | **লিট্রো সাপোর্ট**, with help hours | As built |
| Sign-in "এগিয়ে গেলে… মেনে নিচ্ছেন" line | A ticked box: "আমি টার্মস আর প্রাইভেসি পলিসি মেনে নিচ্ছি।" | O-01 |
| "Google দিয়ে চালিয়ে যান" | **গুগল দিয়ে চালিয়ে যান / ফেসবুক দিয়ে চালিয়ে যান** | O-01 |
| "লগইন পদ্ধতি" | **লগইনের উপায়** | O-26 |
| "এই Google অ্যাকাউন্ট অন্য একটি লিট্রো অ্যাকাউন্টে আছে" | "এই অ্যাকাউন্টটি যুক্ত করা যাচ্ছে না। অন্য একটি ব্যবহার করুন।" | O-26 (§3.5) |
| Tutorial "পর্ব 3 · 3:12" | "পর্ব ৩ · ৩:১২" (the built row) | O-19 |
| Stock in the short form | Not on the form; under আরও সেটিংস, no stock words (#467) | O-19 |
| Password "পরে দিব" | **পরে করব** (the built and approved word) | O-06 |

## 7. The screens

**O: onboarding** (drawn first, 2026-12-03). PNGs are named `<id>-<slug>.png`:

| ID | Screen |
|---|---|
| O-01 | The one door: গুগল, then the phone, then ফেসবুক; terms ticked; staff link |
| O-02 | The code, filled from Gboard's suggestion |
| O-03 | Google's account sheet (Android's own) |
| O-04 | Facebook's hand-off (app or Custom Tab), then "লগইন হচ্ছে…" |
| O-05 | Create shop after Google: name from the profile; the way back for a known seller |
| O-06 | Password, with the Facebook-only note |
| O-07 | মূলত কী বিক্রি করেন? |
| O-08 | The shop with its samples (frame: আপনার শপ) |
| O-09 | The logo: camera or gallery |
| O-10 | The shop with its logo |
| O-11 | অর্ডার এলেই ফোনে জানুন |
| O-12 | The same, for an account with no phone |
| O-13 | Android 13+'s question |
| O-14 | On |
| O-15 | Blocked, with সেটিংসে চালু করুন |
| O-16 | লিট্রো সাপোর্ট নম্বর সেভ করুন |
| O-17 | Android's add-contact, prefilled |
| O-18 | Hello and contact done → প্রোডাক্ট যোগ করুন |
| O-19 | The first product: the tutorial row, camera first |
| O-20 | Home after the first product (B-01 look) |
| O-21 | An existing seller's first app launch |
| O-22 | Home for a no-phone account: the checklist's last row, "ফোন নম্বর দিন — অর্ডারের SMS পেতে" |
| O-23 | The phone sheet |
| O-24 | The phone sheet's SMS code |
| O-28 | Added: the row goes, a toast says where new-order SMS goes |
| O-29 | A number on another account: only অন্য নম্বর দিন |
| O-25 | Settings → SMS: no phone, so off; ফোন নম্বর দিন |
| O-30 | Settings → SMS: a switch opens the phone sheet |
| O-31 | Added from Settings → SMS: "নতুন অর্ডার" SMS on |
| O-26 | Settings → লগইনের উপায়, with a refused add |
| O-27 | The last way can't go |

**S: Android extras:**
- S-01 app icon;
- S-02 splash;
- S-03 widgets;
- S-04 shortcuts;
- S-05 Share to Lytro;
- **S-06** the icon's count;
- **S-07** notification settings.

**C: the first daily-work batch (liked by the owner, 2026-12-03):**
- **Sign-in screens:** C-01…C-10, including the password sign-in, forgot password, the shop picker and the
  operator-created shop's first sign-in.
- **Home:** C-11.
- **Orders:** C-12…C-24: list, filters, empty, new, actions, cancel with a reason, confirmed, courier, booked,
  tracking, the short line, print, print done.
- **New order:** C-25…C-27.
- **Payments:** C-28, C-29.
- **Notifications and লিট্রো চ্যাট:** C-30, C-31.
- **Superseded by onboarding:**
  - C-02 (welcome) and C-03 (phone sign-in) by O-01;
  - C-04 (code) by O-02;
  - C-07 (the notification question) by O-11…O-15.

  They stay in the sketch for the record; the build follows the O screens.

## 7a. Wave 1, finished (C-32…C-102)

Drawn from the current code (`origin/main` f9ea0d50), with the old sketch's Wave 1 list (`sa-*` in
`lytro-seller-app.html`) as the checklist. Every line is the built Bangla unless marked "app words".

| Group | Screens | What they show |
|---|---|---|
| Calls and hold | C-32…C-34 | কল কেমন গেল? (কনফার্মড, কল ধরেনি, পরে কল, ক্যানসেল); পরে কল: 1 ঘণ্টা পর, আজ সন্ধ্যা 6টা, কাল সকাল 10টা, সময় সিলেক্ট করুন; an order on hold with its call-back line |
| Edit and items | C-35…C-40 | অর্ডার এডিট (until it ships); আইটেম যোগ করুন (search by name or SKU); কোনটা দেবেন? (variants with stock, out of stock greyed); a combo's sizes (লাগবেই) and add-ons (2টি পর্যন্ত); a line's details; প্রতিটার দাম (আগে ছিল ৳1,250) |
| Courier booking | C-41…C-45 | RedX's area for the thana, "সম্ভবত" first, পুরো ঢাকা-এ খুঁজুন; Pathao's শহর, জোন, এরিয়া with the customer's address shown and the whole-taka note; a refusal in the courier's own words ("RedX বুক নেয়নি: “…” অর্ডারে কিছুই বদলায়নি।"); Pathao's login ended; the fee the balance can't pay (the step greyed, the reason above it, টপ-আপ করুন) |
| A booked order | C-46…C-50 | its ⋮ (বুকিং ক্যানসেল করুন, এডিট only the customer's details, লেবেল প্রিন্ট; hold and cancel greyed until the booking goes); edit locked to name, phone, address and note; Steadfast's cancel (in its panel first, then confirm here; RedX takes a request instead); no answer from the courier (Lytro checks every 15 minutes) and ঠিক করুন with a consignment ID |
| Ship | C-51, C-52 | হাতে শিপ করুন (courier, tracking code or link); the IMEIs for phones, scanned or typed |
| Printing | C-53…C-57 | select orders to print (3টি লেবেল প্রিন্ট); find a printer (paired first, nearby next; phones and earbuds left out; Android's "Nearby devices" asked once); the paper, not the printer language (stickers 2 × 3 or 3 × 3, rolls 58 or 80 mm; each phone remembers); the test label (ঠিক আছে / লেখা ভাঙা বা কাটা, which returns to the paper); the 58 mm roll label, QR above the facts. App words: the printer screens have no web twin. |
| Deliver, hand over, return | C-58…C-60 | ডেলিভারড মার্ক (the COD recorded as a payment); হ্যান্ড ওভার at the counter (cash taken, delivered and paid); রিটার্ন নিন (বিক্রিযোগ্য back to stock, নষ্ট recorded as loss) |
| Money on an order | C-61…C-66 | পেমেন্ট রেকর্ড করুন (method chips, amount, sender, TrxID, never more than due); পেমেন্ট লিংক পাঠান (অ্যাডভান্স or পুরো ডিউ) and the ready link (24 hours, WhatsApp message); ভয়েড with a reason; রিফান্ডেড (a record only, Lytro sends no money); অর্ডার ডিলিট (mistakes only; the number is never reused) |
| Looking | C-67, C-68 | an item's picture large (1 / 3, the item's chips); অর্ডারের তারিখ (থেকে, পর্যন্ত) |
| Payments | C-69…C-79 | ভেরিফাইড with the period's total; ফিল্টার (কীভাবে এসেছে, dates); পেমেন্টের বিস্তারিত; রিজেক্ট ("অন্য কারণ" needs a note the customer reads; a checkout payment's order is cancelled); ফোনের রিসিট and one receipt (অর্ডার মেলেনি waits for the TrxID); কুরিয়ার পেআউট and one payout; a new shop's empty page (অ্যাকাউন্ট যোগ); the listener phone gone quiet (app words: "লিসেনার ফোন অফলাইন · 3 ঘণ্টা আগে দেখা গেছে…"); no listener phone (হাতে চেক) |
| Pay-as-you-go fair use | C-80…C-83 | the list with locked orders (3টি অর্ডার লক করা, ৳7 + ৳3, the balance); a locked order (ধাপ 1 নম্বর দেখুন ৳7, ধাপ 2 কনফার্ম ৳3 · ঠিকানা, তারপর কুরিয়ার · আর ফি নেই; cancel is free); the number shown (৳7 taken, confirm ৳3); locked with no balance (টপ-আপ করুন) |
| Home variants | C-84…C-87 | activation: a new shop's শপ প্রস্তুত করুন (3/9 হয়েছে, the trial's days left); trial day 25 (ট্রায়ালের আর 5 দিন বাকি, ৳10 টপ-আপ or a plan); day 29 (কাল ট্রায়াল শেষ); after the trial (আপনার স্টোরফ্রন্ট এখন বন্ধ: one ৳10 top-up, not monthly) |
| Banners and a locked shop | C-88…C-92 | every banner in the order it wins (Lytro's save pause, limited mode and maintenance first, then the email bounce, then the trial, grace and read-only, and the support session); read-only Orders with every change greyed; a suspended shop (never why: Lytro সাপোর্ট, ব্যালেন্স দেখুন, লগআউট); an important notice at the next sign-in (1/2, পড়ুন / পরে); an update already downloaded (app words: "লিট্রোর নতুন আপডেট রেডি") |
| The app's states | C-93…C-102 | loading in the page's own shape; ইন্টারনেট নেই (what's loaded stays readable); আবার অনলাইন; a page never loaded offline; Save waits offline (what's typed stays); a one-tap action offline (a snackbar); a page that didn't load, with its এরর আইডি, কপি and WhatsApp-এ পাঠান; a save that failed inside a sheet; a toast; Lytro সাপোর্ট (hours, open now, WhatsApp with the shop's link, call) |

**Every case, and my reading:**
- **Banners:** one at a time under the app bar, the winner by the order above. A banner never covers the bottom bar
  or the FAB.
- **Read-only:** the list still opens and calls still work; confirm, swipe, new order and every sheet's save are
  greyed. The FAB stays visible but greyed, so the seller sees why nothing moves.
- **A suspended shop:** the owner sees it is closed, never why, as the web. Staff are refused at sign-in (no screen).
- **The fair-use fees** are production's: ৳7 to show the number, ৳3 at confirm, ৳10 an order. Cancel before the
  number is free; after it, the ৳7 isn't returned (the built line on the cancel sheet).
- **The update banner** is an over-the-air update already downloaded (EAS Update). "আপডেট" restarts into it; the
  banner says nothing typed is lost, and on a form the restart keeps what's typed. A version the server refuses is the Wave 0 force-update screen.
  As built (the polish, 2026-12-10): there is no EAS Update yet, so it is Google Play's own flexible in-app update
  (our `lytro-updates` module). Play's sheet offers a newer version once; it downloads while the seller works, and
  the banner shows on Home once it is in. A copy installed from download.lytro.app is never offered one.
- **The printer** is remembered per phone, not per shop. A seller with two printers picks on the print screen
  (বদলান).
- **The listener phone line** follows the web's rule (VER-07) for when a paired phone counts as quiet; "no phone
  paired" shows until one is.
- **Courier errors** always quote the courier's own sentence, in its language, and always say nothing changed on the
  order. "আবার চেষ্টা করুন" never re-books a parcel that may exist: a lost answer goes to C-49 instead.

## 7b. Wave 2: the catalogue, stock, offers, customers and money (D-01…D-38)

From the current code (`views/products`, `stock`, `offers`, `customers`, `search`, `balance`, `plan`), drawn
2026-12-03.

| Group | Screens | What they show |
|---|---|---|
| Products | D-01…D-05 | the শপ hub's list (each row: price, "বিক্রি করা যাবে" or "স্টক গোনা হয় না", designs, share); filter by category and archived; search; the product page (ডিজাইন আর সাইজ অনুযায়ী স্টক, red out, yellow low; the last 30 days); its ⋮ (দোকানে দেখুন, কপি, স্টক হিস্ট্রি, আর্কাইভ, ডিলিট) |
| Add and edit | D-06…D-14 | the camera first (each photo a design); the form with every part (sizes, category, delivery zones, size chart, description, stock left empty = not counted); what a photo is (আলাদা ডিজাইন / একই ডিজাইনের ছবি / ডিজাইন নয়); the designs' names (only the seller sees them); sizes and variants (designs × sizes, an own price per size); category; delivery zones; the size chart (category's, own, none; table or picture); saved, with the share link |
| Archive, delete, combo, history | D-15…D-18 | archive (orders and figures stay); delete refused when orders exist (archive instead); a combo pack (stock from its parts); stock history (sold, back, added, recounted, lost) |
| Stock | D-19…D-25 | tracked products only; add stock to an untracked product (it starts counting from today); batches with expiry (oldest expiry sells first); IMEIs; count stock (differences logged as "আবার গুনেছি"); average cost; write off as loss |
| Offers | D-26, D-27 | the list (চালু, শুরু হয়নি, শেষ); a new offer (% or ৳ off or free delivery; products; dates; the অফার chip) |
| Customers and search | D-28…D-31 | customers (search by name or the phone's last 4 digits); one customer (call, WhatsApp, orders, spend); erase a customer's details; search across orders, customers and products |
| Money | D-32…D-35 | the wallet's balance and its lines; top-up (৳10/20/50/100, opens on ৳50; ৳10 to ৳2,000); paying by bKash or Nagad; the plan (Starter ৳349, Growth ৳649, Pro ৳999; 1, 3 or 6 months; pay-as-you-go ৳10 an order) |
| Coming and limits | D-36…D-38 | import from the Facebook page (AI reads name, price and photo from posts; marked শিগগিরই, Facebook connect PR 2); remove the sample products; storage full (স্টোরেজ ফুল: an upload refused, add-ons or delete photos) |

**My reading:** a plan's limits (products, seats, storage) refuse only the new thing and say which limit; nothing
already made stops working. The Facebook import draws from the approved plan and is not built.

## 7c. Wave 3: sales, billing, usage, notices, activity and purchasing (E-01…E-22)

From the current code (`views/sales`, `billing`, `plan`, `usage`, `addons`, `notices`, `activity`, `purchases`,
`stock/value`, `stock/expiring`), drawn 2026-12-03.

| Group | Screens | What they show |
|---|---|---|
| Sales | E-01…E-03 | সেলস by week, month, quarter or year (only delivered orders, by the day they came); figures, a month-by-month bar, best sellers; the period sheet (এই মাস … তারিখ সিলেক্ট করুন, at most 5 years); one product month by month (profit only for those who may see costs) |
| Billing | E-04…E-10 | the plan and its payments (ভেরিফাই হচ্ছে, পেইড, ক্যানসেলড); a pending payment (cancel it; the shop keeps running); renew from the balance or by bKash/Nagad (no refund for a started term); change the plan (the unused days' credit taken off); switch to pay-as-you-go at the term's end (limits drop, extra products keep selling); close the shop (pay-as-you-go has no term, so it archives now); a wallet payment submitted and being checked |
| Usage and add-ons | E-11…E-13 | usage bars (orders, products, seats with the owner, storage, API requests; a full limit in red); add-ons (limits, packs, features; renew with the plan); buying one from the balance or a wallet |
| Notices and activity | E-14…E-16 | Lytro's notices (kept 24 months, unread count, severity and category); one notice with বুঝেছি; the activity log by area |
| Purchasing | E-17…E-22 | purchases (খোলা, ড্রাফট, সব; অর্ডার দেওয়া, আংশিক এসেছে, মাল এসেছে); a purchase order (items with unit cost, expected date, draft or order); receiving all or part (the rest stays open, or close short); suppliers; stock value and losses; expiring batches (write off the expired) |

**My reading:** money screens never move money in the app without the seller's tap on the amount; a wallet payment
always shows "ভেরিফাই হচ্ছে" until Lytro checks it, and nothing about the shop stops meanwhile.

## 7d. Wave 4: the menu and every setting (F-01…F-36)

From the current code (`views/menu`, `team`, `settings`, `couriers`, `payment-methods`, `sms`, `notifications`,
`fraud-checks`, `tax`, `storefront`, `design`, `delivery`, `categories`, `domain`, `listener`, `api-keys`, `export`,
`tutorials`, `account`) and, for Facebook connect, its open PR #470 (`docs/facebook-connect`, PR 1), drawn
2026-12-03.

| Group | Screens | What they show |
|---|---|---|
| Menu and team | F-01…F-06 | the মেনু hub (running the shop, settings, help, you); settings grouped; the team with seats (the owner counts); adding staff with a temporary password; a role's permissions; seats full |
| Shop, couriers, money | F-07…F-11 | shop details with the WhatsApp one-tap (এই নম্বরেই কি WhatsApp?; the link can't change yet); couriers (Steadfast default, Pathao with its store, RedX to connect); connecting one by pasting its token; payment methods with no verified owner phone (cash on delivery only, F-10) and its verify sheet (F-11); with a phone, the methods (F-37) and adding an account (F-38) |
| SMS and notices | F-12…F-17 | SMS (the name, the monthly cap, customer and owner events); the log (delivered, not delivered and refunded); the SMS name with a one-part preview; which notices come where (bell, push, email; the sound row opens S-07); the fake-order check (on tap by default); tax |
| Facebook ও Meta | F-18…F-21 | connect (four things in one tap: page, Pixel, server events, catalogue; admin only; we never read the profile or messages); the progress steps; connected (each part's state, disconnect); the advanced fold (Pixel ID, Conversions API token, the feed link) |
| Storefront | F-22…F-27 | the storefront (link, on/off, design, themes, domain); five themes; the design editor's sections (drag to order, switch off, add); a section (the hero banner); brand identity (colour, font, logo); publish |
| Catalogue set-up and links | F-28…F-33 | delivery zones (home area, charges, check an address); categories, attributes and option sets; the own domain (two A records, waiting and checked); the listener phone (paired phones, the app's download); API keys (shown once; this month's requests); export (orders, products, customers or payments as CSV) |
| Help and you | F-34…F-36 | video tutorials (11 Bangla episodes, watched ticks) and one playing 9:16 in the app; the account (name, password, লগইনের উপায় as O-26, email, language, sign out everywhere) |

**Already drawn, not repeated:** লিট্রো চ্যাট is C-31, লগইনের উপায় is O-26 and O-27, the notification sounds are
S-07, and the optional phone prompt on SMS is O-25.

**My reading:** Facebook connect follows PR #470 as drawn today; once it merges, its built words replace these. The
app opens Facebook's own login for the connect, like the sign-in (O-04).

## 7e. Share to Lytro and "মেসেজ পেস্ট করুন" (SH-01…SH-18, sketch 2026-12-07)

**The owner, 2026-12-07:**
- "IT IS A GOOD AND USEFUL FEATURE".
- "MESSENGER HAS NO BUILT IN SHARE OPTION" for a text message.

**The aim:** most orders start in a chat. Today the seller types each one into Lytro by hand, or doesn't use Lytro at all.
- For a **message**, the seller **sends it to Lytro**, and New order is filled in by the existing reader (ORD-30…34).
- For **photos**, the seller shares them, and a **new product** starts with them.
- **No Meta approval is needed.** This is how chat orders reach Lytro before the Messenger inbox exists.

**Which apps offer Share for a text message:**

| App | Share for text? | Path in Lytro |
|---|---|---|
| Messenger | **No** (owner-confirmed 2026-12-07) | long-press → **কপি** → Lytro → **মেসেজ পেস্ট করুন** (SH-09), or the icon shortcut (SH-12) |
| Messenger Lite, Facebook Lite | Not confirmed | design assumes copy → paste |
| WhatsApp, WhatsApp Business | Not confirmed on the owner's phones (Android WhatsApp usually offers Share in the message menu) | Share → **Lytro · নতুন অর্ডার** (SH-01); else copy → paste |
| SMS (Google Messages, Samsung) | Usually yes | Share → Lytro · নতুন অর্ডার |
| Gallery, Facebook, WhatsApp **photos** | Yes | Share → **Lytro · নতুন প্রোডাক্ট** or **Lytro · নতুন অর্ডার** (SH-02) |

Both paths work for every app, so the design doesn't depend on the answer.

**Rules** (the design owner's, told to the owner 2026-12-03/04):
1. **The share target** takes `text/plain` and `image/*`. An Android Direct Share shortcut, **"Lytro · নতুন অর্ডার"**, sits near the top of the share sheet (SH-01). Photos also get **"Lytro · নতুন প্রোডাক্ট"** (SH-02).
2. **The clipboard is read ONLY when "মেসেজ পেস্ট করুন" is tapped,** never when the app opens. Android 12+ shows its own toast "Lytro আপনার ক্লিপবোর্ড থেকে পেস্ট করেছে" (SH-10), and reading on open would look like spying.
3. **An address split over several messages:** each new share or paste **appends** to the same message box, and the whole box is read again (SH-11).
4. **Not signed in:** sign in first. The shared message is still waiting on New order afterwards (SH-18).
5. **After a read:**
   - fields to check get the web's marigold edge and "দেখে নিন"; fields not in the message say "মেসেজে নেই" (ORD-30…34, Part 37's ReadMark);
   - a phone that belongs to a past customer is recognised, with the delivery record (fraud check) one tap away (SH-04);
   - **nothing is saved until the seller taps save.**
6. **Cost:**
   - a read costs **only when it finds something** (PLN-20, ORD-34), with the web's same pack and balance lines (BalanceNote / use-balance-gate);
   - no money words reach shoppers.
   - With the ৳99 Basic plan the unit becomes **credits** (1 ৳ = 100 credits), so these lines switch to the credit wording when that plan ships.
7. **A shared screenshot is NOT read and NOT attached** (the owner chose option (b), 2026-12-07). New order shows exactly one line, "মেসেজের লেখাটা কপি করে 'মেসেজ পেস্ট করুন' চাপুন।", plus the highlighted paste button (SH-14).
   - **Later options, not planned:** attaching the screenshot to the order. That is server work, because orders can't hold an attachment today: there's no media column or table on orders or order lines.
8. **No image reading.** Reading an order from a screenshot (Gemini vision) is a future option only. Bonik markets "screenshot to order in 3 seconds"; not planned here.
9. **Gallery photos → a new product** follows the existing rules (SH-15, SH-16):
   - each photo is a design ("ডিজাইন ১…");
   - photo × size = variant;
   - same-design photos are grouped with the D-08 sheet.

**Every case, and my reading:**

| Case | Screen | Reading |
|---|---|---|
| A text shared from WhatsApp or SMS | SH-01 → SH-03 → SH-04 | New order opens on step 1 with the message box, reads it, and fills the six fields |
| Messenger (no Share) | SH-09, SH-10 | "মেসেজ পেস্ট করুন" is the big first thing on New order. One tap reads the clipboard and the same read follows |
| From the home screen | SH-12 | The icon's long-press shortcut "মেসেজ থেকে নতুন অর্ডার" opens New order with the paste button highlighted. It still reads only on tap |
| First time | SH-13 | A one-time sheet with both paths, Messenger (copy) and WhatsApp/SMS (share), plus "ঠিকানা কয়েকটা মেসেজে থাকলে একে একে পেস্ট করুন" |
| Two messages | SH-11 | Appended, then read again together. Each read that finds something counts once |
| Several phone numbers | SH-05 | Pick the customer's; the other goes to the delivery note |
| Past customer | SH-04 | A line under the phone: "আগের কাস্টমার · 3টি অর্ডার, 1টি ফেরত · ডেলিভারি রেকর্ড" |
| Nothing found | SH-06 | The web's words "মেসেজে বসানোর মতো কিছু পাওয়া যায়নি। কোনো টাকা কাটা হয়নি।" The message stays; fill by hand |
| No reads left, no balance | SH-07 | The web's no-balance words with টপ-আপ / 200টি পড়া. Fields stay empty and the message is kept |
| Offline | SH-08 | The message is kept; "আবার পড়ুন" when online. Nothing charged |
| A screenshot to New order | SH-14 | Not read, not attached (option b): only "মেসেজের লেখাটা কপি করে 'মেসেজ পেস্ট করুন' চাপুন।" and the paste button |
| Photos to New product | SH-15 | The source line, photos as designs, price first, then save |
| Over 50 photos, or a video | SH-16 | The first 50 (PRODUCT_IMAGES_MAX) are kept, with a snackbar saying so. A video goes to the video slot |
| Staff without permission | SH-17 | "প্রোডাক্ট যোগ করার অনুমতি নেই … মালিককে বলুন।" Nothing is kept. The same pattern applies to New order without `orders:manage` |
| Signed out | SH-18 | Sign in first; the share waits |
| A long text | (web words) | Over 4,000 characters: the web's p37RdLong, "শুধু ঠিকানার অংশটুকু পেস্ট করুন" |
| Too many reads in a minute | (web words) | The web's p37RdMinute; try again shortly |

**What the build needs** (PR B for orders, PR C for products; no new server route):
- **Android:**
  - intent filters for `text/plain` and `image/*` (single and multiple), a Direct Share shortcut, and the static app shortcut "মেসেজ থেকে নতুন অর্ডার";
  - the clipboard read in the paste button's handler only;
  - an Expo config plugin for the filters and shortcuts. This is native, so it ships in an app release, not an update.
- **Server:** the existing `POST /orders/read-address` (text only), the existing customer lookup by phone, and the fraud-check card.
- **Products:** the media upload already used by D-06/D-07.
- **Nothing for screenshots:** option (b) was chosen, so there is no attachment and no image reading in this build.

**Open questions for the owner:**
1. **Phone screenshots of the long-press menus** on their sellers' phones: Messenger, Messenger Lite, Facebook Lite, WhatsApp, WhatsApp Business. This confirms which apps show Share for text. Both paths are designed either way.
2. ~~The screenshot attachment~~: **decided 2026-12-07, option (b):** no attachment and no image reading now; both are later options.

## 7f. Parity with the web dashboard, 2026-12-08

The owner, 2026-12-08: "yes i want the app fully done, everything currently in web app dashboard. you can sketch if anything missing".

This section inventories the web dashboard as it stands on main (e8ee64b1), plus the open #477 and the peer's `feat/basic-plan`. Every item maps to an app screen, or to a new **G-** screen drawn here. G screens follow the locked style and use the built web wording.

A dashed line on a G screen names what it depends on.

**Counts:**
- 95 route files, plus 11 items that aren't routes: Home cards, banners, sheets and the features merged since the v2 sketch. That's **106 items**.
- **58** were already drawn.
- **9** stay web-only, on purpose.
- **39** were missing and are now drawn as **G-01…G-39**.

### Routes → screens

| Web route(s) | App screen(s) |
|---|---|
| `sign-in`, `verify-code` | O-01, O-02 · C-03, C-04 |
| `forgot-password`, `forgot-password/verify` | C-06 · **G-36** (the new password after the code) |
| `staff-sign-in`, `staff-set-password` | **G-34**, **G-35** |
| `create-shop`, `set-password`, `set-up`, `shops` | O-05, O-06, O-07, C-08 |
| `auth/oauth/$provider/callback` | O-03 (Google), O-04 (Facebook, hidden until Meta is live) |
| `auth/setup` (a shop Lytro built) | C-09, C-10 |
| `$shop/welcome`, `welcome/logo`, `welcome/done`, `welcome/notify`, `welcome/support` | O-08…O-18 (#471, mapped) |
| `$shop/index` (Home): checklist, today's jobs, banners | C-11, C-84…C-88, O-20…O-22 · **G-22** (payment rows, #475) · **G-27** (incomplete + funnel, #477) |
| `$shop/orders`, `orders/$orderId`, `orders/$orderId/edit`, `orders/new` | C-12…C-27, C-32…C-68 · **G-23…G-26** (#477) |
| `$shop/payments` | C-28, C-29, C-61…C-65, C-69…C-79 |
| `$shop/customers`, `customers/$customerId` | D-28, D-29, D-30 |
| `$shop/products`, `products/$productId`, `products/$productId/edit`, `products/new` | D-01…D-17, D-37, D-38 |
| `products/facebook/prices`, `products/facebook/left-out` (#473) | D-36 · **G-28…G-33** |
| `$shop/stock`, `stock/expiring`, `stock/value` | D-18…D-25, E-21, E-22 |
| `stock/checks`, `stock/checks/new`, `stock/checks/$checkId` | D-23 (counting) · **G-39** (past counts) |
| `$shop/offers`, `offers/new`, `offers/$offerId` | D-26, D-27 |
| `$shop/categories`, `attributes`, `attributes/option-sets` | F-29 |
| `$shop/sales`, `sales/$productId` | E-01, E-02, E-03 |
| `$shop/purchases`, `purchases/$purchaseId`, `purchases/suppliers` | E-17…E-20 |
| `$shop/search` | D-31 |
| `$shop/notifications` (the bell) | C-30 |
| `$shop/notices`, `notices/$noticeId` | E-14, E-15, C-91 |
| `$shop/activity` | E-16 |
| `$shop/balance` | D-32…D-34 → **G-01…G-04** once Basic ships (credits) |
| `$shop/plan`, `renew` | D-35, E-06, E-07 → **G-05…G-08** once Basic ships |
| `$shop/billing`, `billing/$paymentId` | E-04, E-05, E-10 · **G-09**, **G-10** (trust-first, live), **G-11** |
| `$shop/invoices` | **G-38** |
| `$shop/usage` | E-11 → **G-12** once Basic ships |
| `$shop/addons` | E-12, E-13 → **G-13** once Basic ships |
| `$shop/menu`, `more`, `settings`, `account` | F-01, F-02, F-36 |
| `$shop/team`, `team/roles` | F-03…F-06 |
| `settings/shop`, `settings/brand` | F-07, F-26 |
| `settings/couriers`, `settings/couriers/$courierKey` | F-08, F-09 |
| `settings/payment-methods` | F-10, F-11, F-37, F-38 |
| `settings/sms`, `settings/notifications`, `settings/fraud-checks`, `settings/tax` | F-12…F-17 |
| `settings/meta` + `auth/meta` | F-18…F-21 |
| `settings/storefront`, `…/design`, `…/design/themes`, `…/design/brand`, `…/domain` | F-22…F-27, F-30 |
| `settings/storefront/design/products` (the order of products) | **G-37** |
| `$shop/delivery` | F-28 |
| `settings/listener`, `settings/api-keys`, `settings/export` | F-31, F-32, F-33 |
| `$shop/tutorials` | F-34, F-35 |

**What changes on screens already drawn.** Each change is a new G screen; no existing screen was edited:
- **Courier booking** with the fee in credits: G-14 and G-15 sit over C-14.
- **The Orders tabs** gain অসম্পূর্ণ: G-23 and G-24 extend C-12's tabs.
- **The trial-end Home cards:** G-16…G-18 replace C-85…C-87's pay-as-you-go wording.
- **Read-only:** G-21 replaces C-89's renew-only line.

### Web-only on purpose (9)

| Item | Why it isn't native |
|---|---|
| `welcome/app` and the install row | The app IS installed (§7.7 maps install → skipped) |
| `auth/hand-off` | A browser-to-Chrome bridge, meaningless inside the app |
| `checkout` (plan checkout from lytro.app's pricing) | SA-28: sign-up in the app never asks for a plan |
| `verify-phone` | Nothing sends sellers there since #472 |
| `settings/developers` (API docs) | Reading docs is better in the browser; the app opens lytro.app/developers in a Custom Tab |
| The Facebook import's AI settings and console pages | Console-only |
| `staff-set-password`'s web layout | Drawn natively as G-35; the web page stays for browsers |
| `index` (root redirect), `$shop/route` (layout) | Not screens |

### Retire when the Basic PR ships (pay-as-you-go is gone)

Retire these:
- C-80…C-83: pay-as-you-go's locked orders and phone unlock;
- E-08: the pay-as-you-go switch;
- C-87: the storefront paused after the trial;
- the pay-as-you-go card on D-35.

E-09 ("close the shop") loses its pay-as-you-go sentence.

**Wording rules:** "ব্যালেন্স" becomes "ক্রেডিট" on seller screens. The wallet tab stays "ওয়ালেট".

### The new screens (G-01…G-39)

| # | Screen | Depends on |
|---|---|---|
| G-01 | Wallet: the credit total (no rate shown: owner 2026-12-08, "we don't need to say 1tk=100 credit"), top-up / plan buttons, a top-up being checked, history in credits | Basic PR |
| G-02 | Wallet after a missed renewal: "প্রিপেইড ক্রেডিট বাতিল · রিনিউ হয়নি" line and banner | Basic PR |
| G-03 | Wallet while read-only: "শপ বন্ধ থাকায় ক্রেডিট আটকে আছে…" | Basic PR |
| G-04 | Credit top-up: ৳10/20/50/100 = 1,000…10,000 credits; added only after the check | Basic PR |
| G-05 | Plans during the trial: Basic first (৳149, "প্রতি মাসে 5,000 ক্রেডিট পাবেন"), Starter/Growth/Pro, terms; no pay-as-you-go card | Basic PR |
| G-06 | Take Basic: ৳149 = ৳99 Lytro fee + 5,000 credits; can't be paid with credits; credit after the check | Basic PR |
| G-07 | Basic for 3 months: ৳420 (an example price, set in the console), 15,000 credits; the discount always comes off the fee, never the credit | Basic PR |
| G-08 | Basic → Starter: pay with top-up credits only ("প্ল্যানে দেওয়া যাবে 10,000 ক্রেডিট পর্যন্ত"); plan credit never pays a plan | Basic PR |
| G-09 | Billing: a trusted plan payment "চালু · চেক হচ্ছে"; Basic's credits arrive after the check | #475 (live) + Basic PR |
| G-10 | Billing: rejected, "পেমেন্ট পাওয়া যায়নি · প্ল্যান আগের মতো হয়েছে"; no credit to take back | #475 (live) |
| G-11 | Payment checked: "পেমেন্ট পাওয়া গেছে। 5,000 ক্রেডিট যোগ হয়েছে।" | Basic PR |
| G-12 | Usage: limits, and every fee in credits (order 1.5% min 2,000, product 1,000, SMS 55, AI read 50, listener check 50) | Basic PR |
| G-13 | Add-ons: payable with top-up credits or bKash/Nagad; trusted add-on line | Basic PR + #475 |
| G-14 | Courier booking: Lytro fee in credits, credits after booking | Basic PR |
| G-15 | Not enough credits to book → "ক্রেডিট টপ-আপ" | Basic PR |
| G-16 | Home, trial day 25: "ট্রায়াল 5 দিন পর শেষ হবে… বেসিক মাসে ৳149।" | Basic PR |
| G-17 | Home, trial day 29 | Basic PR |
| G-18 | Home, trial ended: 3 days of grace, then read-only + storefront offline | Basic PR |
| G-19 | Home, Basic ends in 3 days: names the 1,795 credits that would be cancelled | Basic PR |
| G-20 | Home, Basic's term ended: grace | Basic PR |
| G-21 | Read-only: "শপ রিড-অনলি, স্টোরফ্রন্ট বন্ধ। একটা প্ল্যান নিলেই আবার চালু হবে, সব ডেটা আছে।" | Basic PR |
| G-22 | Home's today rows: plan payment checking, top-up checking, rejected-and-back | #475 (live) |
| G-23 | Orders with the অসম্পূর্ণ tab after কনফার্ম বাকি | #477 |
| G-24 | The incomplete list: phone, name or "নাম দেননি", item, source, page, time | #477 |
| G-25 | One incomplete order: where they stopped, where they came from; কল করুন / WhatsApp / অর্ডার বানান / বাদ দিন | #477 |
| G-26 | The new order filled in from it | #477 |
| G-27 | Home: the incomplete row + "গত 7 দিন: শপে আসা থেকে অর্ডার" funnel with its hint | #477 |
| G-28 | Facebook import: start (period, auto-publish, estimate). The AI line is in credits: "প্রতি মাসে 5,000 ক্রেডিট ফ্রি", "প্রতি পোস্ট 50 ক্রেডিট" | #473 + Meta live; the credit wording depends on the Basic PR |
| G-29 | Reading / paused for a top-up / without AI | #473 + Meta live; Basic PR |
| G-30 | Import summary: live, needs a price, left out; "AI দিয়ে 84টা · 4,200 ক্রেডিট খরচ (ফ্রি থেকে)"; undo link | #473 + Meta live; Basic PR |
| G-31 | Give prices: "কোনটা দাম?", a price read from a photo needs one tap | #473 + Meta live |
| G-32 | Left out: "এটা প্রোডাক্ট" | #473 + Meta live |
| G-33 | Undo the import dialog | #473 + Meta live |
| G-34 | Staff sign-in | — |
| G-35 | A staff member's first sign-in: set a password | — |
| G-36 | Reset: the new password after the code | — |
| G-37 | Storefront: the order of products, press-and-drag | — |
| G-38 | Invoices | — |
| G-39 | Stock counts: past and running counts | — |

### Paying Lytro, natively (G-40…G-56, owner 2026-12-08)

**This supersedes SA-36.** SA-36 opened pay.lytro.app in a browser tab inside the app. The owner wants the payment native, so the app draws the built payment page's screens itself:
- the states from `apps/server/src/modules/payment-page/page/screens.ts`;
- the words from `words.ts` (the Lytro-payee wording);
- the steps from `wallets.ts`;
- the rules from trust first (#475, [TRUST-FIRST-PAYMENTS.md](TRUST-FIRST-PAYMENTS.md)).

**Every method's line comes from its "way" in the console** (automatic, listener or manual), never written into the app. Today bKash is on the listener. It moves to automatic once the trade licence and bKash's API arrive; until then, its line reads like Nagad's.

**The sample is a one-month Starter renewal, ৳349.** It is live on the current plans, so the flow doesn't wait on Basic. Lytro's number (01811223344) and the bank account are placeholders; the real ones come from the console.

**Entry points.** Each opens G-40 with what is being paid at the top:
- G-05/G-06: Basic, ৳149. G-06's choice goes straight on, to G-41 for bKash or G-46 for Nagad.
- G-04: a credit top-up, from "৳50 পাঠান".
- E-06 and E-06b (renew), and a plan change paid in taka (E-07, G-08's wallet choice).
- G-13: an add-on paid in taka.

| # | Screen | Way | Depends on |
|---|---|---|---|
| G-40 | Method picker: bKash, Nagad, bank, each with its mark and its console way; "লিট্রো কখনো PIN বা OTP চায় না" | all | — |
| G-41 | "bKash-এ নিয়ে যাওয়া হচ্ছে…", "এগিয়ে যান"; "নিজে টাকা পাঠান" falls back to Send Money | automatic | bKash automatic (trade licence + API) |
| G-42 | bKash's own checkout, drawn only as a frame: bKash draws it, and the number, code and PIN are typed there | automatic | the same |
| G-43 | Back from bKash: "পেমেন্ট হয়েছে", the plan on with its date, and the method shown with its mark. A top-up says its credits were added. | automatic | the same |
| G-44 | Cancelled: "bKash-এ পেমেন্ট শেষ হয়নি"; "আবার bKash-এ যান" or "নিজে টাকা পাঠান" | automatic | the same |
| G-45 | Failed: "bKash পেমেন্টটি নিতে পারেনি"; the same two ways on | automatic | the same |
| G-46 | **Nagad · Send Money, drawn exactly as the web payment page** (§1.3–§1.5): the header card (mark, amount), the yellow note, the Nagad-red card (TrxID box, "যে নম্বর থেকে পাঠালেন", নির্দেশনা with the countdown, wallets.ts steps with *167# and Lytro's number with the black কপি), the fixed red "ভেরিফাই করুন". Verify leads to G-48 (listener) or G-50 (manual) | listener / manual | — |
| G-46b | **bKash · Send Money, the same page in bKash pink**, with bKash's steps (*247#, "প্রাপক নম্বর হিসেবে এই নম্বরটি লিখুন:"). It is today's bKash (listener), and where "নিজে টাকা পাঠান" on G-41, G-44 and G-45 leads | listener / manual | — |
| G-47 | **TrxID refused, on the same Nagad Send Money page as G-46** (web page §2): the typed ID in a yellow ring and the built page's words under it inside the card, "এই ট্রান্সেকশন আইডি ইতিমধ্যে ব্যবহৃত হয়েছে". A wrong shape reads "6 থেকে 20টি অক্ষর বা সংখ্যা দিন" | listener / manual | — |
| G-48 | "SMS মেলানো হচ্ছে…", usually about 10 s. With no match after 30 s, a plan goes to G-50. | listener | — |
| G-49 | The SMS matched: "পেমেন্ট হয়েছে" | listener | — |
| G-50 | Trusted: "প্ল্যান চালু হয়েছে", "চালু · চেক হচ্ছে". Basic's 5,000 credits come after the check. | listener after 30 s, or manual | #475 (live); the credit line needs the Basic PR |
| G-51 | A top-up waits: never trusted; "যাচাই হলে ক্রেডিট যোগ হবে" | listener / manual | Basic PR |
| G-52 | No trust, because another payment is still being checked ("আপনার আরেকটা পেমেন্ট এখনো চেক হচ্ছে…") | listener / manual | #475 |
| G-53 | No trust, because an earlier payment was rejected ("আগের একটা পেমেন্ট রিজেক্ট হয়েছিল…") | listener / manual | #475 |
| G-54 | "টাকা মিলছে না": less money came, or a smaller amount was typed. No trust; Lytro reviews it. | listener / manual | #475 |
| G-55 | Rejected later: "পেমেন্ট কনফার্ম হয়নি", "এই TrxID-র টাকা আসেনি, তাই প্ল্যান আগের মতো হয়ে গেছে।", with Lytro's note; "আবার পেমেন্ট করুন" | listener / manual | #475 |
| G-56 | **Bank transfer, drawn exactly as the web page** (§1.3a): the header card, no yellow note and no sender box, the teal card "ব্যাংকের রেফারেন্স দিন", the amount, bank, account name, number (কপি), branch, routing (কপি) and SWIFT (কপি), the fixed teal "ভেরিফাই করুন". Verify goes to Lytro's check: G-50 for a plan, G-51 for a top-up | manual | — |

**G-46, G-46b, G-47 and G-56 follow the web payment page exactly** (owner 2026-12-08: "here the send money screens only"). They take its values from `apps/server/assets/pay/page.css`, its steps from `page/wallets.ts`, and its Lytro-payee words (§8): the sender box has no "(ঐচ্ছিক)", since Lytro's phone checks it, and there is no shop note and no report link. The highlighted words are the built page's pale yellow (#fef9c3), not the reference's #fde047 (§7, contrast). Everything else in G-40…G-56 stays in the app's v2 style.

**App adaptations on those four, and only these:**
- the app's own top bar (back, close) for the frosted strip;
- the phone's safe area under the fixed button;
- no "English" at the end of the legal line, because the app's language is its own setting;
- Hind Siliguri for both scripts, as on the page (the rest of the app is Roboto with Hind Siliguri for Bangla).

**App-only words:** the web page doesn't say these, because a phone app speaks for itself and can push.

| Word | Where | Instead of the web's |
|---|---|---|
| "লিট্রো কখনো PIN বা OTP চায় না" | — | "এই পেজ…" |
| "যেটার জন্য পেমেন্ট" | — | — |
| "কনফার্ম হলে নোটিফিকেশন পাবেন।" | G-52, G-53 | — |
| "পরের ধাপে পাঠানোর নিয়ম দেখাবে" | E-06b | "পেমেন্ট পেজে" |
| "যেভাবে পাঠাবেন" | G-04 | — |
| "টাকায় দিলে" | G-13 | — |
| "বেসিক নিলে: …" | G-50 | — |

### The wallets' own marks (owner 2026-12-08)

bKash and Nagad show their original marks (`docs/brand/third-party/bkash.png` and `nagad.png`, unaltered) wherever a payment method is named. They are drawn as the web's MethodMark (a white 40 px tile with a hairline) and WalletMarks (a pill). Rocket, Upay and the bank have no mark files, so they keep their coloured names or the store icon, as on the web.

- **Changed in place (G screens):**
  - G-04: the marks under the amounts.
  - G-06: the two choices.
  - G-08: the wallet choice.
  - G-09 and G-10: each billing row leads with the wallet's mark.
  - G-13: the marks beside "বিকাশ বা নগদে".
- **Variants (each original stays as drawn; the variant replaces it in the build):**
  - C-28b, C-29b: payments to verify, and the verify sheet.
  - C-69b, C-71b, C-73b, C-74b, C-78b, C-79b: the other payments and receipts screens.
  - D-34b: paying a top-up.
  - E-06b: renew.
  - E-10b: a wallet payment being checked, which now names the wallet.
  - F-10b, F-37b: payment methods.
  - F-38b: adding an account.

### Decisions (the billing owner, 2026-12-08)

1. **The Facebook import's AI line is in credits under Basic.** "৳50 free a month" becomes "প্রতি মাসে 5,000 ক্রেডিট ফ্রি", and ৳0.50 a post becomes "প্রতি পোস্ট 50 ক্রেডিট" (G-28, G-30). The AI allowance stays its own monthly free amount, separate from the plan's prepaid credit; only the unit changes. Digits stay Latin, as everywhere in the app.
2. **Starter, Growth and Pro carry credit 0 and show no credit line** (G-05 as drawn). A line appears automatically if a credit is set in the console.
3. **G-07's ৳420 is an example price.** The discount always comes off the fee; the credit stays 15,000.

### Open question

- **Developers docs:** open lytro.app/developers in a browser tab (recommended), or a native page?
- **Naming the wallet on Lytro's billing:** G-09, G-10, G-43, G-49, G-50 and E-10b show which wallet paid Lytro, with its mark. The built web Billing doesn't name it (trust first §9). Should the app keep it (drawn), or match the web?
- **The bKash mark:** the file is bKash's Bangla wordmark (বিকাশ). Swap in the English one when the merchant kit arrives (third-party README).

## 8. Build notes (for SA.3 onwards, not for this sketch)

**Platform:**
- Expo + React Native (SA-1). Material 3 from React Native Paper (MD3), or our own components on these tokens.
- Bottom sheets: @gorhom/bottom-sheet. Swipe rows: react-native-gesture-handler.

**Sign-in:**
- **Google:** Android's Credential Manager ("Sign in with Google"). It needs an **Android OAuth client with the release
  key's SHA-1** (the upload key and Play's app-signing key both) **plus the web client ID**, which the server checks
  the ID token against. GOOGLE_APP_SIGN_IN_ENABLED switches it, on top of the web's GOOGLE_SIGN_IN_ENABLED (§3.6).
- **Facebook:** the Facebook Login SDK, or a Custom Tab when the app isn't installed.
  - It uses the **same Meta app as Facebook connect (1697608545401547)**, so there is ONE app review.
  - FACEBOOK_SIGN_IN_ENABLED switches it.
- **SMS code:** `autoComplete="sms-otp"` gives Gboard's one-tap suggestion with no server change. A silent fill (the
  SMS Retriever API) would need the app's hash in the code SMS; that is optional, not planned.

**Notifications:**
- The app makes the four channels at start (expo-notifications `setNotificationChannelAsync`):
  - with their sounds bundled through the expo-notifications config plugin;
  - with versioned ids (§4.2).
- **Badge:** `setBadgeCountAsync(unread)` whenever the bell's unread changes. Reading an alert in the app dismisses its
  shade notification by tag.
- **Foreground:** the handler plays the channel's sound (`shouldPlaySound`) and the app shows its own banner instead
  of the system one.
- The permission question uses Android 13+'s POST_NOTIFICATIONS. "সেটিংসে চালু করুন" opens
  ACTION_APP_NOTIFICATION_SETTINGS.
- **Add contact:** ContactsContract's insert screen with name, company, phone and website (no contacts permission
  needed).
- Widgets and the share target need small native modules. They come in Wave 2.

**Server follow-ups (small, SA.1's branch or after it):**
1. **Channel ids:** `phoneChannelOf` maps the groups to the four versioned app channels (§4.2), picking by the token's
   app version.
2. **The icon's count while the app is closed:** the FCM message's `android.notification.notification_count` carries
   the person's unread count, so the badge updates while the app is closed.
3. **No-phone accounts:** the new-order alert also goes by email when the account has one (§3.4).
4. **A forgotten Google account:** let "যোগ করুন" take a provider identity from an account with no shop and no other
   way to sign in (§3.2's trap).

## 9. For the owner

**Defaults in place until the owner says otherwise:**
1. **The door's order:** Google first, then the phone, then Facebook (§3.3).
2. **The refused-account words:** the built "এই অ্যাকাউন্টটি যুক্ত করা যাচ্ছে না…" (§3.5).
3. **The forgotten Google account:** the server follow-up in §3.2 is listed, not built.

**Share to Lytro (§7e, SH-01…SH-18, 2026-12-07)** was **APPROVED by the owner 2026-12-07** with option (b) for screenshots. One question remains open: the long-press menus.

**Every wave is now drawn** in this style: O, C (Wave 1), D (Wave 2), E (Wave 3) and F (Wave 4). Next is the build, SA.3 onwards.

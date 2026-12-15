# The seller app 1.0.2 on Google Play: plan

Status: **sketch for the owner's approval** (2026-12-15). Nothing is built yet. Once the owner approves, the build goes on
this branch (`docs/play-ready`) as one PR.

Sketch: `docs/brand/lytro-seller-app-v2.html`, screens **DL-01 to DL-11** (account deletion) and **PL-01 to PL-16**
(the Play build). `docs/brand/lytro-site-pages.html` has the page `#delete` and its steps (lytro.app/delete-account).

## 0. The owner's decisions (2026-12-14)

| Question | Answer |
| --- | --- |
| How does an owner's deletion work? | **Auto after 7 days.** The code goes to the account's phone and the shop goes offline at once. Everything is deleted after 7 days. Signing in during those days shows the deletion with a cancel. Lytro's billing records stay. |
| What can staff delete? | **Only their own login.** The shop is untouched. |
| What does the Play build show about money? | **Status only.** The plan and the credits as they are. No buy, renew, top-up, upgrade or add-on button, and no word about paying anywhere else (Google Play's payments policy). |

Google Play requires two ways to delete an account: inside the app, and on a web page that works without the app. Both are
in this plan. The APK from download.lytro.app keeps every buying screen exactly as built today; only the Play build
changes.

## 1. Account deletion: who deletes what

| Who | What goes | When | Undo |
| --- | --- | --- | --- |
| **Shop owner** (a subscriber who owns one shop or more) | The account and **every shop it owns** | Shops offline at once; everything deleted on day 7 | Sign in within the 7 days → "ডিলিট বাতিল করুন" (DL-06 to DL-08) |
| **Staff login a shop made** (the staff page's login, TEN-31) | That login only | At once | None. The owner can add them again. |
| **A person's own account that owns no shop** (staff in other shops through their own phone) | Their account and their memberships | At once | None |

*My reading:* the 7-day window exists only where shops would go offline. Nothing else has anything to bring back, so it
goes at once (question 3).

### 1.1 Every case, with my reading

1. **Owner, one shop.**
   - At once: the shop is archived, so the storefront goes offline and data entry stops. The account's sessions and push
     tokens end, the staff's sessions end, Listener phones are unpaired, and Facebook connections end.
   - SMS on the account's phone: "অ্যাকাউন্ট মুছে যাবে <date>; বাতিল করতে লগইন করুন". A second SMS goes the day before.
   - Day 7: the same steps as today's day-60 shop deletion (LIF-19, `ShopDataDeletionService` / ADM-13's job), then the
     subscriber itself is deleted (section 1.2).
2. **Owner with several shops.**
   - One login can own several shops: `control.tenants.subscriber_id` is not unique, and the app has a shop picker (C-08).
   - Account deletion lists and takes **all of them** (DL-03 shows two).
   - To drop just one shop, today's close-shop route (E-09) and the operator's data deletion remain (question 2).
3. **Owner with staff.**
   - The staff are signed out at once. Their shop logins are deleted with the shop on day 7.
   - Staff who sign in with their own phone keep their own accounts and lose only this shop.
4. **A staff login deletes itself** (DL-02, DL-09 to DL-11).
   - The `tenant.users` row is made anonymous: the name becomes "সাবেক স্টাফ", the phone and password are removed, and
     it is deactivated. Orders and the activity log keep pointing at it, so the shop's history stays whole.
   - The owner's Team page and Activity show "<name> নিজের লগইন মুছে দিয়েছেন" (a new AuditAction, with its sentence in
     both languages).
   - The seat frees up.
5. **Operator-created shop still in setup mode** (#459, not yet taken over). Same as an owner: its phone's account is
   the owner. The operator console shows "ডিলিট হচ্ছে · <date>" on the shop.
6. **An active paid plan or unused credits.**
   - *Reading:* no refund, said plainly before the code (DL-03: "বাকি ক্রেডিট আর প্ল্যানের দিন ফেরত হবে না", with the
     figures). See question 1.
   - The plan's clock keeps running through the 7 days. A cancel doesn't add days back.
7. **A payment to Lytro still being checked** (trust-first). The check goes on, because billing records stay. Nothing
   new switches on for a shop that is offline.
8. **Orders and cash on delivery in flight.**
   - Parcels already booked stay with the courier, and Lytro cannot recall them.
   - COD money goes from the courier to the seller's own account, not through Lytro, so it is unaffected.
   - The order data is deleted on day 7. DL-03 doesn't mention exporting (question 12); Data export (F-33) is where it
     would point.
9. **The Listener app.**
   - Its pairings to the deleted shops end at once, and the phone shows it is unpaired.
   - Its receipts on the server go on day 7.
10. **Signing in during the 7 days.**
    - Only the owner can sign in. Home is read-only with the red card (DL-06). Every other screen behaves as an
      archived shop does today.
    - Cancel (DL-07) brings back the shops' earlier state, plan and staff logins.
11. **Signing in after day 7.** The account no longer exists. The number signs up as a new person, and nothing says an
    account was deleted.
12. **Signing up again with the same phone.** Allowed: a brand-new account and shop. The old shop addresses follow the
    day-60 deletion's existing rule for freed addresses (LIF-21).
13. **The web page and a number without an account.**
    - The code step says "এই নম্বরে লিট্রো অ্যাকাউন্ট থাকলে … কোড গেছে" for every number.
    - **No SMS goes to a number without an account.** That costs nothing and gives an attacker nothing to learn. Without
      a code, nobody gets past that step.
14. **An account with no phone** (Google or Facebook only, O-22).
    - In the app, a code goes to the account's email; with no email, the person signs in again with Google or Facebook.
    - The web page tells them to use the app or the dashboard (`#delete`, third note).
15. **Code limits.** Exactly the sign-in code's rules: 6 digits, the same expiry and resend wait, the same per-number and
    per-IP limits, and Turnstile on the web page as sign-in has it. Lytro pays for these SMS (essential SMS).
16. **What "billing records kept" covers.**
    - Invoices, plan payments, credit top-ups, Lytro's fee lines in the ledger, and payment evidence (TrxIDs). They keep
      the shop's name and the payer's name and phone as printed on each invoice.
    - They are kept as long as the law requires (question 9), as LIF-20 keeps them for a deleted shop today.
    - Everything else goes: products, media files, orders, customers, courier keys, SMS logs, staff, and the activity
      log except billing and deletion events.
17. **The dashboard.** The same deletion is in the web dashboard's Account page, because one server route serves both.
    The web dashboard is not a Play surface, so it is not sketched here. It reuses DL-03's words.

### 1.2 The build, briefly

- **Server:**
  - `AccountDeletionService` with `requestOwner`, `cancel`, `requestStaffLogin` and `requestNoShop`.
  - A scheduled job on day 7.
  - A route for the web page: send the code, check it, list what goes, confirm. It uses the sign-in code machinery.
  - Audit and platform-audit events.
- **Database:** `control.account_deletions` (subscriber, requested_at, deletes_at, cancelled_at, done_at) in one
  expand-only migration with the PR's four lines.
- **App:** DL-01 to DL-11.
- **Website:** `app/(legal)/delete-account`, in the legal pages' look, as sketched.
- **Dashboard:** Account › delete.
- **Operator console:** the state on the shop.

## 2. The Play build: status only

One flag picks the build:

1. `LYTRO_CHANNEL=play` in the build's environment.
2. `app.config.ts` reads it into `extra.channel`, either `'play'` or `'direct'`, with `'direct'` as the default.
3. `src/config.ts` exposes it as `CHANNEL`.
4. One `canBuy()` helper is the single definition every screen asks. The Play build never registers the pay routes
   (`Pay`, `BillingPayment`, send money).

### 2.1 Every buying place in the app (from the code, 2026-12-15) and its Play form

| Where (sketch · code) | Today | Play build |
| --- | --- | --- |
| Home quick action (C-11 · `hub/screens/home.tsx` `qaTopUp`) | টপ-আপ | **ক্রেডিট**, which opens the wallet to look (PL-01; question 4) |
| Home plan pill (C-11b · `planOpen`) | Opens the plans | Opens the plan's status (PL-02) |
| Plans (G-05 to G-08, E-07, D-35 · `billing/screens/plans.tsx`) | Plans, prices, নিন, আপগ্রেড করুন | **PL-02:** the plan, its end, the credits and this month's use. No other plans and no prices. |
| Wallet (G-01 to G-04 · `wallet.tsx`) | ক্রেডিট টপ-আপ, প্ল্যান দেখুন, প্ল্যান নিন, রিনিউ করুন, the top-up sheet | Total, checks and history only (PL-03, PL-04). The ⋮ menu loses its buying items. |
| Billing (E-04, G-09, G-10 · `billing.tsx`) | রিনিউ করুন, প্ল্যান বদলান, আবার পেমেন্ট করুন, finishing a payment | The plan and the history only (PL-05) |
| Pay screens (G-40 to G-56, E-06, D-33, D-34 · `pay.tsx`, `send-money.tsx`) | Paying Lytro | Not reachable |
| Home cards (G-16 to G-20 · `billing/rules.ts` fair cards, `action: 'plans' \| 'renew'`) | Price and a button | The date and what follows, with no button (PL-06, PL-07) |
| Banners (BN.trial, grace, ro) | "রিনিউ করুন", "প্ল্যান দেখুন" | The state only, with no "রিনিউ" in the text (PL-08) |
| Add-ons (E-12, E-13, G-13 · `extras.tsx`) | কিনুন, আগে রিনিউ | Only the add-ons already on, with their end dates. No menu row if there are none (PL-10). |
| Courier booking short of credits (G-15 · `order-courier.tsx` `feeTopUp`, web `/balance`) | ক্রেডিট টপ-আপ | The shortfall, with বুক করুন greyed (PL-09) |
| SMS short of credits (F-12 · `sms.tsx` `onTopUp`) | টপ-আপ | The line only (PL-11). লিমিট বাড়ান stays, because it is a setting. |
| Listener phones all paired (F-31 · `listener/words.ts` `full`, `seePlan`) | "…অথবা প্ল্যান আপগ্রেড করুন", প্ল্যান দেখুন | "…আগে একটি ক্যানসেল করুন" only (PL-12) |
| Listener download card (F-31) | Downloads an APK | Opens lytro.app's Listener page in the browser (PL-12; question 6) |
| Own domain (F-30 · `storefront/screens/domain.tsx` `seePlans`) | "Growth আর Pro প্ল্যানে…", প্ল্যান দেখুন | "আপনার এখনকার প্ল্যানে নিজের ডোমেইন নেই" (PL-13) |
| Storage full, product limit (D-38 · `catalogue` `limitFull`, web `/addons` and `/usage` from `product-form.tsx`) | অ্যাড-অন দেখুন, links to buy | Delete old photos; the limit as a fact (PL-14) |
| Reading a message with no credits (SH-07 · `hub/words.ts`) | টপ-আপ, a pack of 200 reads | "ক্রেডিট নেই, তাই মেসেজটা পড়া যায়নি", then type it in (PL-15) |
| Update screen (SA-16 · `screens/simple-screens.tsx`) | Downloads the newest APK | Opens the Play listing (PL-16) |
| In-app web pages (`Web` screen to the dashboard: `/balance`, `/addons`, `/usage`, plan pages) | The dashboard's own buy buttons | The Play build never opens billing paths. The WebView tells the dashboard it is the Play app (a user-agent token), and the dashboard hides its buying parts. This needs a small dashboard change. |
| Pushes and Lytro's notices | "রিনিউ করুন" in reminders | Status wording for app pushes in both channels; SMS and email keep their links (question 11) |

Live chat with Lytro support stays as it is. A test renders every screen above with `CHANNEL='play'` and fails on any
buy word (টপ-আপ as an action, কিনুন, রিনিউ করুন, আপগ্রেড, পেমেন্ট করুন, প্ল্যান নিন/দেখুন).

## 3. The Play bundle (AAB)

1. **Build flag.** `apps/seller-app/scripts/build-release.sh --play` sets `LYTRO_CHANNEL=play` and runs
   `./gradlew bundleRelease` for arm64-v8a, armeabi-v7a and x86_64. It leaves `lytro-<version>-play.aab` and its
   `.sha256` beside the APK in `D:/lytro-release/seller/<version>/`.
2. **Same version.** The bundle has the same version name and code as that release's APK, from the same commit.
3. **One key, ever** (deploy/README, "The seller app's release").
   - In Play Console › App integrity, use **Play App Signing with our existing key**, uploaded once with Google's PEPK
     tool, so that copies from Play and from download.lytro.app update each other.
   - Google sign-in's SHA-1 stays the same.
   - Whether the upload key is that same key or a new one: question 7.
4. **Target API level.** Check that the build's target SDK meets Play's current minimum for new apps before the first
   upload.
5. **Play Console tasks (the owner's):**
   - privacy policy: `lytro.app/privacy`;
   - account deletion URL: `lytro.app/delete-account`;
   - Data safety: name, phone, email, photos, orders and push token; encrypted in transit; deletion available;
   - content rating;
   - target audience 18+;
   - no ads;
   - app access for reviewers: a working demo login, entered in the Console only (question 10).
6. **Testing tracks.** Internal testing first, then closed testing. A personal developer account needs **12+ testers
   for 14 days** in a closed test before production (question 8).

## 4. The 1.0.2 release

1. The build PR (deletion, the Play variant, `--play`, the website page, the dashboard tweak) is merged.
2. The server and website parts are deployed, with the owner's word. The deletion URL must work before Play's review.
3. A PR raises `APP_VERSION` to **1.0.2**, code **3**.
4. **Direct APK:**
   - run `build-release.sh`;
   - check the signature;
   - upload to `download.lytro.app/seller/` with `latest.json`.
5. **Play:**
   - run `build-release.sh --play`;
   - upload to internal testing, then closed testing, then production after review.
6. **Raise the minimum version** (SA-16) to 1.0.2 only once both channels have 1.0.2 live. Before that, Play users would
   be locked out. Play users' Update screen opens the Play listing.
7. 1.0.2 bundles **#495** (plan pill, two coins), **#496** (live orders, the stack) and **#497** (product form v2), all
   on main since 9b227b78. Their server parts must be on production first.

## 5. Questions for the owner

1. **Refunds at deletion:** unused credits and plan days are not refunded, and DL-03 says so plainly. Is that right?
2. **Several shops:** deleting the account takes every shop the login owns (DL-03 lists them). Is that right, or should
   the owner pick shops?
3. **No window for staff:** a staff login, or an account that owns no shop, is deleted at once with no 7 days. Is that
   right?
4. **Play Home's 4th quick action:** should it be "ক্রেডিট" (opens the wallet to look), or another action?
5. **Support on read-only screens:** a read-only shop in the Play app shows only its state. Should those screens get
   "লিট্রো সাপোর্টে লিখুন" (live chat)?
6. **The Listener card in the Play app:** open lytro.app's Listener page in the browser (PL-12), or hide the card in the
   Play build?
7. **The upload key:** with our existing key as Play's app signing key, should the upload key be that same key, or a
   separate new one?
8. **Your Play developer account:** is it personal or an organisation? A personal account must run a closed test with
   12+ testers for 14 days first.
9. **Keeping billing records:** for how long (your accountant)? Until you answer, the pages say "আইন মেনে রাখতে হয়".
10. **The reviewer's login:** which shop should Google's reviewer use (rodh-fashion?)? You enter its login in the Play
    Console yourself, never in chat.
11. **Reminder pushes:** make Lytro's app reminder pushes status-only in both channels, with SMS and email keeping their
    links?
12. **An export tip in DL-03:** add "আগে মেনু › ডেটা এক্সপোর্ট থেকে অর্ডার আর কাস্টমারের তালিকা নামিয়ে নিন"?

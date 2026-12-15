# The seller app 1.0.2 on Google Play: plan

Status: **the owner approved the sketch (2026-12-15, "yes approved"); built on `feat/app-play-ready` as one PR (#500).**
Built: the server's account deletion (§1.2, migration 0173) with its e2e spec, lytro.app/delete-account, DL-01 to
DL-11, the Play flag and every PL screen (PL-01 to PL-16), Home's banners, status-only phone pushes (decision 11), the
dashboard's buying pages and banners hidden inside the Play app (its `LytroPlay` mark), the web dashboard's Account ›
delete (case 17, a card and one dialog in the app's words; not sketched for the web), the console's read-only deletion
card, the export lead line (case 8) and `build-release.sh --play`. Left: the built app screens' emulator shots beside the
sketch's (the preview build has no sample values for the DL and PL screens yet).

Sketch: `docs/brand/lytro-seller-app-v2.html`, screens **DL-01 to DL-11** (account deletion) and **PL-01 to PL-16**
(the Play build). `docs/brand/lytro-site-pages.html` has the page `#delete` and its steps (lytro.app/delete-account).

## 0. The owner's decisions (2026-12-14)

| Question | Answer |
| --- | --- |
| How does an owner's deletion work? | **Auto after 7 days.** The code goes to the account's phone and the shop goes offline at once. Everything is deleted after 7 days. Signing in during those days shows the deletion with a cancel. Lytro's billing records stay. |
| What can staff delete? | **Only their own login.** The shop is untouched. |
| What does the Play build show about money? | **Status only.** The plan and the credits as they are. No buy, renew, top-up, upgrade or add-on button, and no word about paying anywhere else (Google Play's payments policy). |

The follow-up answers of 2026-12-15 are in section 5.

Google Play requires two ways to delete an account: inside the app, and on a web page that works without the app. Both are
in this plan. The APK from download.lytro.app keeps every buying screen exactly as built today; only the Play build
changes.

## 1. Account deletion: who deletes what

| Who | What goes | When | Undo |
| --- | --- | --- | --- |
| **Shop owner** (a subscriber who owns one shop or more) | The account and **every shop it owns** (decision 2) | Shops offline at once; everything deleted on day 7 | Sign in within the 7 days → "ডিলিট বাতিল করুন" (DL-06 to DL-08) |
| **Staff login a shop made** (the staff page's login, TEN-31) | That login only | At once (decision 3) | None. The owner can add them again. |
| **A person's own account that owns no shop** (staff in other shops through their own phone) | Their account and their memberships | At once (decision 3) | None |

### 1.1 Every case

1. **Owner, one shop.**
   - At once: the shop is archived, so the storefront goes offline and data entry stops. The account's sessions and push
     tokens end, the staff's sessions end, Listener phones are unpaired, and Facebook connections end.
   - SMS on the account's phone: "অ্যাকাউন্ট মুছে যাবে <date>; বাতিল করতে লগইন করুন". A second SMS goes the day before.
   - Day 7: the same steps as today's day-60 shop deletion (LIF-19, `ShopDataDeletionService` / ADM-13's job), then the
     subscriber itself is deleted (section 1.2).
2. **Owner with several shops.**
   - One login can own several shops: `control.tenants.subscriber_id` is not unique, and the app has a shop picker (C-08).
   - Account deletion lists and takes **all of them** (decision 2; DL-03 shows two).
   - To drop just one shop, today's close-shop route (E-09) and the operator's data deletion remain.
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
   - **No refund** (decision 1), said plainly before the code. DL-03 reads "বাকি ক্রেডিট আর প্ল্যানের দিন ফেরত হবে না",
     with the figures.
   - The plan's clock keeps running through the 7 days. A cancel doesn't add days back.
7. **A payment to Lytro still being checked** (trust-first). The check goes on, because billing records stay. Nothing
   new switches on for a shop that is offline.
8. **Orders and cash on delivery in flight.**
   - Parcels already booked stay with the courier, and Lytro cannot recall them.
   - COD money goes from the courier to the seller's own account, not through Lytro, so it is unaffected.
   - The order data is deleted on day 7. DL-03 and the web owner step carry the tip "আগে মেনু › সেটিংস › ডেটা
     এক্সপোর্ট থেকে অর্ডার আর কাস্টমারের তালিকা নামিয়ে নিন" (decision 12). The web page says "অ্যাপে বা ড্যাশবোর্ডে"
     before it.
   - The path is the real one in both the app and the web dashboard: **মেনু › সেটিংস › ডেটা এক্সপোর্ট**, owner only
     (app `menu/rules.ts` group "দোকান আর সংযোগ"; dashboard `/settings/export`). Its ZIP holds `orders.csv`,
     `order-items.csv` and `customers.csv` (`data-export.service.ts`).
   - **Fix in the build:** the export screen's own lead line ("ইনভয়েস, অ্যাক্টিভিটি, প্রোডাক্ট আর স্টক …", in the app's
     `export/words.ts` and the dashboard's `exLead`) leaves out orders and customers. Add them, so the tip and the
     screen agree.
9. **The Listener app.**
   - Its pairings to the deleted shops end at once, and the phone shows it is unpaired.
   - Its receipts on the server go on day 7.
10. **Signing in during the 7 days.**
    - Only the owner can sign in. Home is read-only and shows "শপ অফলাইন" with the red card (DL-06). Every other screen
      behaves as an archived shop does today.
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
    - The pages say "আইন মেনে রাখতে হয়" (decision 9), as LIF-20 keeps them for a deleted shop today.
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
| Home quick action (C-11 · `hub/screens/home.tsx` `qaTopUp`) | টপ-আপ | **শপ শেয়ার** with the share icon (decision 4; PL-01). It opens Android's share sheet with the shop's link, as the Orders tab's empty state "শপের লিংক শেয়ার করুন" (`hub/words.ts` `shareLink`) does. |
| Home plan pill (C-11b · `planOpen`) | Opens the plans | Opens the plan's status (PL-02) |
| Plans (G-05 to G-08, E-07, D-35 · `billing/screens/plans.tsx`) | Plans, prices, নিন, আপগ্রেড করুন | **PL-02:** the plan, its end, the credits and this month's use. No other plans and no prices. |
| Wallet (G-01 to G-04 · `wallet.tsx`) | ক্রেডিট টপ-আপ, প্ল্যান দেখুন, প্ল্যান নিন, রিনিউ করুন, the top-up sheet | Total, checks and history only (PL-03). Read-only after a missed renewal: the support button (PL-04). The ⋮ menu loses its buying items. |
| Billing (E-04, G-09, G-10 · `billing.tsx`) | রিনিউ করুন, প্ল্যান বদলান, আবার পেমেন্ট করুন, finishing a payment | The plan and the history only (PL-05) |
| Pay screens (G-40 to G-56, E-06, D-33, D-34 · `pay.tsx`, `send-money.tsx`) | Paying Lytro | Not reachable |
| Home cards (G-16 to G-20 · `billing/rules.ts` fair cards, `action: 'plans' \| 'renew'`) | Price and a button | The date and what follows (PL-06). Once the term has ended, the support button (PL-07). |
| Banners (BN.trial, grace, ro) | "রিনিউ করুন", "প্ল্যান দেখুন" | The state only, with no "রিনিউ" in the text. The read-only plan page has the support button (PL-08). |
| Add-ons (E-12, E-13, G-13 · `extras.tsx`) | কিনুন, আগে রিনিউ | Only the add-ons already on, with their end dates. No menu row if there are none (PL-10). |
| Courier booking short of credits (G-15 · `order-courier.tsx` `feeTopUp`, web `/balance`) | ক্রেডিট টপ-আপ | The shortfall, বুক করুন greyed, and the support button (PL-09) |
| SMS short of credits (F-12 · `sms.tsx` `onTopUp`) | টপ-আপ | The line, with the support chat as its action (PL-11). লিমিট বাড়ান stays, because it is a setting. |
| Listener phones all paired (F-31 · `listener/words.ts` `full`, `seePlan`) | "…অথবা প্ল্যান আপগ্রেড করুন", প্ল্যান দেখুন | "…আগে একটি ক্যানসেল করুন" only (PL-12) |
| Listener app download (F-31 and the pair flow · `listener/screens/listener.tsx`) | Downloads an APK | **Hidden** (decision 6; PL-12). See section 2.3. |
| Own domain (F-30 · `storefront/screens/domain.tsx` `seePlans`) | "Growth আর Pro প্ল্যানে…", প্ল্যান দেখুন | "আপনার এখনকার প্ল্যানে নিজের ডোমেইন নেই" (PL-13) |
| Storage full, product limit (D-38 · `catalogue` `limitFull`, web `/addons` and `/usage` from `product-form.tsx`) | অ্যাড-অন দেখুন, links to buy | Delete old photos; the limit as a fact (PL-14) |
| Reading a message with no credits (SH-07 · `hub/words.ts`) | টপ-আপ, a pack of 200 reads | "ক্রেডিট নেই, তাই মেসেজটা পড়া যায়নি", then type it in (PL-15) |
| Update screen (SA-16 · `screens/simple-screens.tsx`) | Downloads the newest APK | Opens the Play listing (PL-16) |
| In-app web pages (`Web` screen to the dashboard: `/balance`, `/addons`, `/usage`, plan pages) | The dashboard's own buy buttons | The Play build never opens billing paths. The WebView tells the dashboard it is the Play app (a user-agent token), and the dashboard hides its buying parts. This needs a small dashboard change. |
| Reminder pushes from Lytro | "রিনিউ করুন" in reminders | Status wording only, for app pushes in both channels (decision 11). SMS and email keep their links. |

A test renders every screen above with `CHANNEL='play'` and fails on any buy word (টপ-আপ as an action, কিনুন, রিনিউ
করুন, আপগ্রেড, পেমেন্ট করুন, প্ল্যান নিন/দেখুন) or a Listener download.

### 2.2 The support button (decision 5)

The button reads **"লিট্রো সাপোর্টে যোগাযোগ করুন"** and opens the existing live chat with Lytro (#456). It goes on the
Play screens where the seller has no way forward:

| Screen | Why |
| --- | --- |
| **PL-04** | Wallet after a missed renewal; the shop is read-only |
| **PL-07** | Home, plan term ended; read-only in a few days |
| **PL-08** | Read-only plan page |
| **PL-09** | Courier booking, credits short |
| **PL-11** | SMS stopped, credits short |

It does not go on these screens, because the seller can still move on:
- PL-06: trial days are left;
- PL-12: cancel a phone;
- PL-13: the lytro.app address keeps working;
- PL-14: delete old photos;
- PL-15: type the order in.

The button fits on one line in every shot. Live chat itself is unchanged in both builds.

### 2.3 Where the Listener app disappears in the Play build (decision 6)

**Hidden:**
- The Listener app's card on the Listener phones screen (`AppCard`, F-31; with the install steps before the first
  phone).
- In the pair sheet, the link "অ্যাপ এখনও নেই? ডাউনলোড করুন" (`noApp`) and the app sheet it opens (`AppSheet`).

**Stays:**
- Pairing itself (the code, ফোন পেয়ার করুন) and the phone list, for a phone that already has the Listener.
- The setup checklist's "লিসেনার ফোন পেয়ার করুন" step (`ckListener`), which opens that same screen.

**Unaffected:**
- The dashboard's own Listener page, with its download button, is never opened from the Play app.
- lytro.app/listener and download.lytro.app are not part of the Play app.

## 3. The Play bundle (AAB) and the Play account

1. **Build flag.** `apps/seller-app/scripts/build-release.sh --play` sets `LYTRO_CHANNEL=play` and runs
   `./gradlew bundleRelease` for arm64-v8a, armeabi-v7a and x86_64. It leaves `lytro-<version>-play.aab` and its
   `.sha256` beside the APK in `D:/lytro-release/seller/<version>/`.
2. **Same version.** The bundle has the same version name and code as that release's APK, from the same commit.
3. **One key, ever** (deploy/README, "The seller app's release"; decision 7). The app signing key and the upload key are
   both our existing release key, `D:/lytro-signing/lytro-seller-release.jks`.
   - **Once, the owner:** Play Console › App integrity › App signing › use your own key › "Export and upload a key from
     Java keystore". Run Google's PEPK tool on that keystore. It encrypts the private key for Google, so the file never
     leaves in the clear. Upload its output.
   - **Every release:** `build-release.sh --play` signs the bundle with the same key (Gradle reads `LYTRO_SELLER_KEY`, as
     for the APK). Play checks it against the upload certificate, which is the same certificate, and delivers the app
     signed with that same key.
   - Copies from Play and from download.lytro.app therefore update each other, and Google sign-in's SHA-1 stays the
     same.
   - **The trade:** with one key in both roles, losing it stops the APK channel's updates. Play could then only take a
     new upload key through its support. The backups in deploy/README matter even more.
4. **Target API level.** Check that the build's target SDK meets Play's current minimum for new apps before the first
   upload.
5. **Play Console tasks (the owner's):**
   - privacy policy: `lytro.app/privacy`;
   - account deletion URL: `lytro.app/delete-account`;
   - Data safety: name, phone, email, photos, orders and push token; encrypted in transit; deletion available;
   - content rating;
   - target audience 18+;
   - no ads;
   - app access for reviewers (decision 10; see below).
6. **The reviewer's login** (decision 10). Google's reviewer signs in to **rodh-fashion**, the demo shop. The owner types
   its login into Play Console › App content › App access themselves; it never goes into chat, the repo or this plan.
   - **Note:** earlier checks found a few orders in rodh-fashion with real customers' names and phones, and the reviewer
     will see them. If that's unwanted, archive those orders before submitting.
7. **The developer account is personal for now** (decision 8). Google's rule for a personal account: the app needs a
   **closed test with at least 12 testers opted in for 14 days in a row** before you can apply for production.
   - **The owner collects the testers' Gmail addresses**, the Google accounts they use on their Android phones. Aim for
     15 to 20, so that 12 stay opted in even if some drop.
   - In Play Console › Testing › Closed testing, create a track, add the addresses as an email list, and upload the
     bundle. Send each tester the opt-in link.
   - Testers accept, install from Play and keep it. They must stay opted in for **14 consecutive days**. A tester who
     opts out mid-way breaks their streak.
   - Then Dashboard › **Apply for production**, answering Google's questions about the test: who tested, what feedback
     came, what changed. Google then reviews the app for production.
8. **When the account becomes an organisation** (decision 8, later):
   - **Steps:** it needs a D-U-N-S number for Lytronix and Google's organisation verification. Depending on what Play
     Console offers then, either the account's type changes, or the app moves to a new organisation account by Play's
     app transfer. A transfer keeps the package, the signing key, the ratings and the installs. Check in Play Console
     at the time.
   - **What changes:** the 12-testers/14-days rule is for new personal accounts, so later apps under the organisation
     skip it. The developer name on the listing becomes the organisation's, and its contact details show as for any
     organisation account.
   - **What doesn't change:** nothing in the app; the privacy, deletion and Data safety answers stay.

## 4. The 1.0.2 release

1. The build PR (deletion, the Play variant, `--play`, the website page, the dashboard tweak, the export lead line) is
   merged.
2. The server and website parts are deployed, with the owner's word. The deletion URL must work before Play's review.
3. A PR raises `APP_VERSION` to **1.0.2**, code **3**.
4. **Direct APK:**
   - run `build-release.sh`;
   - check the signature;
   - upload to `download.lytro.app/seller/` with `latest.json`.
5. **Play:**
   - run `build-release.sh --play`;
   - upload to **closed testing** (section 3.7): the owner's 12+ testers, opted in for 14 days in a row;
   - apply for production;
   - after Google's review, release to production.
   - Fixes found during the test go out as 1.0.3 to both channels.
6. **Raise the minimum version** (SA-16) to 1.0.2 only once both channels have 1.0.2 live. Before that, Play users would
   be locked out. Play users' Update screen opens the Play listing.
7. 1.0.2 bundles **#495** (plan pill, two coins), **#496** (live orders, the stack) and **#497** (product form v2), all
   on main since 9b227b78. Their server parts must be on production first.

## 5. Decisions (owner, 2026-12-15)

1. **Refunds at deletion:** none. DL-03 stays as drawn.
2. **Several shops:** deleting the account deletes every shop the login owns. Kept as drawn.
3. **No window for staff:** a staff login, or an account with no shop, is deleted at once with no 7-day window. Kept as
   drawn.
4. **Play Home's 4th quick action:** a shop-link share, **"শপ শেয়ার"** with the share icon (the sketch's existing
   quick action). It opens the phone's share sheet with the shop link (PL-01).
5. **Support button:** read-only and stuck Play screens get **"লিট্রো সাপোর্টে যোগাযোগ করুন"**, which opens the
   existing live chat with Lytro. It is on PL-04, PL-07, PL-08, PL-09 and PL-11 (section 2.2).
6. **The Listener card:** hidden in the Play build, not linked to lytro.app (PL-12; section 2.3).
7. **The upload key:** the same key as the app signing key, our existing release key (section 3.3).
8. **The developer account:** personal for now, an organisation later. Closed test with 12+ testers for 14 days in a
   row; the owner collects the Gmail addresses (sections 3.7, 3.8, 4.5).
9. **Billing records:** keep "আইন মেনে রাখতে হয়" as written.
10. **The reviewer's login:** Google's reviewer uses rodh-fashion. The owner types its login into Play Console
    themselves (section 3.6).
11. **Reminder pushes:** status-only for app pushes in both channels; SMS and email keep their links.
12. **The export tip:** added to DL-03 and the web owner step, with the real path "মেনু › সেটিংস › ডেটা এক্সপোর্ট"
    (section 1.1, case 8).

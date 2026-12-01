# Shops Lytro creates for a seller: the plan

Status: **built** (branch `feat/operator-created-shops`, one PR with this plan and the sketch). Every decision below is the owner's; §10 says how it was built and what differs.
Sketch screens: `cs-*` in `docs/brand/lytro-operator.html` (the console), `docs/brand/lytro-dashboard.html` (setup mode
and the seller's first sign-in) and `docs/brand/lytro-storefront-builder.html` (orders paused). Pictures:
`Desktop/Lytro screenshots/operator-created-shops/`.

## 1. Why

The owner, 2026-11-30, after the day's production read showed most sign-ups were low-intent and did not answer calls:
**"I NEED ADMIN INITIATED SHOPS FOR SELLER, HERE I WANT TO CREATE SHOP FOR THE FACEBOOK PAGES AND SHOW THEM HOW THE
STOREFRONT WILL BE … TO DEMONSTRATE THE VALUE OF MY SAAS"**; then **"the shop is actual shops. i can provide them
credentials to login after they accept my pitch"**; then **"here i can setup everything for the shop from my operator
side"**.

So Lytro picks a Facebook page that already sells, creates a real shop for it, sets it up from the console, shows the
seller the finished shop, and, once they agree, hands them the sign-in.

## 2. Decisions

The owner's words are quoted. The six recommendations left open in §9 were all accepted (the owner, 2026-11-30: "all suggestion are ok").

| ID | Decision |
|---|---|
| CS-1 | **A real, normal shop** (the owner: "the shop is actual shops"). Created from the console's Shops page, "নতুন শপ তৈরি করুন", with no code sent and no approval from anyone. Not a demo state and not a claim flow. |
| CS-2 | **The form:** shop name; link (slug); business type; the owner's phone (the page's number); plan (Pilot by default) and how long. No password is made at creation. |
| CS-3 | **Set up from the console** (the owner: "i can setup everything for the shop from my operator side"). The shop's console page has **"শপ সাজান"**. It opens the **real dashboard** (`app.lytro.app/<shop>`) in an **operator setup session**: a third kind of session, separate from operator and shop sessions, bound to that one shop and that operator, started by a one-time link from the console (60 seconds, burned on first use), with no seller approval because Lytro created the shop and no seller has signed in. The operator never uses a seller password. |
| CS-4 | **Setup mode is visible and recorded.** A bar on every dashboard screen: "Lytro সেটআপ মোড · <operator>". Every write goes to the shop's Activity as "Lytro · <operator>" (the existing `platform_support` actor) and to the platform audit log. Creation itself is recorded as "Lytro তৈরি করেছে". |
| CS-5 | **What setup mode may do. Decided** (the owner, 2026-11-30: "your recommendation about my scope is right"): everything the dashboard offers **except** these, which the server refuses: the balance, top-up, billing and buying a plan; the team and staff, the password and the phone; API keys and the domain; and **wallet and account numbers and courier keys**. The seller enters their own money destinations and keys: a wrong number typed by Lytro could send a seller's money elsewhere. A refused control says "এটা শপের মালিক নিজে দেবেন". |
| CS-6 | **Setup mode ends at the seller's first sign-in.** From then the shop is theirs and Lytro's access ends at once, including any setup session open at that moment. Later help would be the seller-approved support view (ADM-05), which is not in this slice. |
| CS-7 | **Hand-over.** The shop page's "হস্তান্তর" sheet **makes the seller's temporary password at that moment** (shown only there, with Copy) together with a ready Bangla message holding the dashboard address, the phone and the password, to send on WhatsApp or Messenger. Lytro sends nothing itself. The seller can also sign in by a code sent to the page's phone instead. A new temporary password can be made from the same sheet, and only until the seller's first sign-in. |
| CS-8 | **The seller's first sign-in. Decided** (the owner, 2026-11-30: "all suggestion are ok"): (1) "Lytro আপনার জন্য এই শপ সাজিয়েছে": what is ready, and what only the owner can add; (2) **accept the terms and the privacy policy**, recorded on the account exactly as sign-up records them (version and time), since this person never saw sign-up; (3) **set their own password** through the existing `must_set_password` (the temporary password stops working). A first sign-in by code also verifies the phone. |
| CS-9 | **Safeguard: hidden from search** (noindex) until the seller's first sign-in. **Decided** (the owner, 2026-11-30: "yes"): on by default, a switch on the create form the operator can turn off for one shop. |
| CS-10 | **Safeguard: orders paused** until the seller's first sign-in, so no real order arrives that nobody answers. The order form and the cart's checkout say "শিগগিরই অর্ডার নেওয়া শুরু হবে" (the storefront's unused `ordering_soon` line); browsing, the landing link and sharing all work. Nothing like this exists today: the only switch is the whole storefront on or off, and with it off the landing link still takes orders. The server's public order route refuses too. **Decided** (the owner, 2026-11-30: "yes"): on by default, a switch on the create form the operator can turn off for one shop; lifts by itself at the first sign-in. |
| CS-11 | **The list.** The console's "Lytro-র তৈরি শপ" shows each shop's seller-signed-in (yes or no), days since creation, link opens, orders paused, and "শপ সাজান", "হস্তান্তর", "মুছে ফেলুন". **Decided** (the owner, 2026-11-30: "all suggestion are ok"): no automatic deletion; delete by hand. |
| CS-12 | **The plan's period** starts at the seller's first sign-in, not at creation, so the seller gets the whole Pilot period. **Decided** (the owner, 2026-11-30: "all suggestion are ok"). |

## 3. How it fits what exists

- **Accounts.** A shop needs an account holder (`control.subscribers`) with the phone as its identity. Lytro creates
  it with **no password** and **no terms recorded** (`terms_version` empty), the same as staff an owner added (LEG-01).
  CS-7 adds the temporary password at hand-over; CS-8 records the terms.
- **`must_set_password`** already exists, and the session guard allows only the set-password route while it is on.
  CS-8 reuses it.
- **The setup session** is ADM-05's mechanism (a one-time link from the console, a separate session bound to one shop,
  a bar on every screen, every page logged) with three differences: no seller approval, writes allowed within CS-5,
  and available only before the first sign-in. When ADM-05's view-as-tenant is built later, it shares this session
  type.
- **The other session's onboarding work** (2026-11-30) makes passwords optional. If that lands, the first sign-in
  still ends the temporary password: the seller sets their own or chooses code-only sign-in, and the temporary one is
  wiped either way, because Lytro knew it. The two PRs must agree on this screen.
- **noindex:** the storefront already marks a paused storefront noindex (PYG-23); CS-9 adds "created by Lytro, not yet
  signed in by the seller" to the same rule.
- **Plans:** the operator already assigns a plan with a period (`plan_assignments`).
- **The activity log** already has the `platform_support` actor, so setup writes need no new value in an enum the live
  release reads.

## 4. Every case

| Case | What happens |
|---|---|
| The phone already has a Lytro account | **Refused:** "এই নম্বরে আগে থেকেই Lytro অ্যাকাউন্ট আছে". A shop is never attached to someone else's account. |
| The link (slug) is taken | Refused, as at sign-up, with a suggestion. |
| Two operators open setup mode at once | Both may work, like two staff members; the bar names each, and the activity log records who changed what. (One session per operator per shop.) |
| A setup session expires mid-save | The save is refused with "সেটআপ সেশন শেষ"; the form keeps what was typed on screen, and "শপ সাজান" opens a new session. |
| The seller signs in while an operator is in setup mode | Every setup session for that shop ends at once; the operator's next request is refused with "বিক্রেতা ঢুকেছেন: শপ এখন তার". Unsaved changes are lost. |
| The operator tries a refused action | The control says "এটা শপের মালিক নিজে দেবেন"; the server refuses any direct call with 403 `setup_scope`. |
| The plan's period | Starts at the first sign-in (CS-12). If the pitch drags on, nothing runs out. |
| The seller says no | "মুছে ফেলুন" deletes the shop, its products and photos (the normal deletion). |
| The seller wants a different phone | Before the first sign-in: delete and create again with the right number (simplest). After it: the existing "reset owner sign-in" with a changed phone and a reason (ADM-04, D8-5). |
| SMS at creation | None. The new-order SMS and every other owner SMS reach the page's phone only from the first sign-in; orders are paused until then anyway (CS-10). |
| Plan limits | Products Lytro adds count toward the plan's limits like any owner's. |
| Media | Photos count toward the shop's storage like any upload. |
| Pay-as-you-go fees | **Decided** (the owner, 2026-11-30: "all suggestion are ok"): none for products Lytro adds before hand-over. As built this holds by construction: a created shop is always on a plan (Pilot by default), never pay-as-you-go, so no per-product fee applies. |
| The temporary password is forgotten or leaks | A new one from the hand-over sheet; the old one stops at once. Only before the first sign-in. |
| A shopper finds the link before hand-over | Browsing works; ordering says "শিগগিরই অর্ডার নেওয়া শুরু হবে"; search engines don't index it (CS-9, CS-10). |
| The seller signs in on two phones on day one | The first to finish the steps sets the password; the other is asked to sign in again. |
| Signed in but the terms not yet accepted | Only the welcome, terms and password steps open, as `must_set_password` does today. |

## 5. Security

- **A third session type** for setup mode: its own cookie, never the seller's and never the console's; bound to one
  shop and one operator; created only by the one-time link (60 seconds, burned on first use) from a console session
  with two-factor sign-in (ADM-01) and the support permission; it ends at its time limit (**8 hours, decided** (the owner, 2026-11-30: "all suggestion are ok")), at
  the seller's first sign-in, or when the operator leaves.
- **Scope on the server:** CS-5's refusals are an allow-list check on every route, not only hidden buttons.
- **CSRF** with the session's own token, so it never overwrites a seller's token on a shared browser.
- **The temporary password** is made only in the hand-over sheet, shown only there, never stored in plain text, never
  in a log or audit entry, and ends at the first sign-in.
- **Rate limits** on creation, link creation and hand-over.
- **Logged:** creation, every setup session (start, end, why it ended), every write, every hand-over sheet opened,
  every new temporary password, deletion, and the seller's first sign-in.
- **The phone is not verified at creation:** it is only a label until the seller signs in. A code sign-in verifies
  it; a password sign-in does not, and the console shows "ফোন এখনো যাচাই হয়নি" until a code is used.

## 6. The terms (LEG-02)

Nothing in the current terms changes. The seller accepts them at the first sign-in (CS-8), as every owner does at
sign-up, and the welcome step says plainly that Lytro set the shop up from their public page. One line is worth adding
to the next version of the privacy policy, with the usual notice: that Lytro may create a shop for a business using its
public contact number, and deletes it if the business does not want it.

## 7. Screens (the sketch)

**Console (`lytro-operator.html`):**
- `cs-list`: "Lytro-র তৈরি শপ": seller signed in, days, link opens, orders paused, actions.
- `cs-new`: "নতুন শপ তৈরি করুন": the fields and the two safeguards.
- `cs-created-one`: created: "শপ সাজান" next.
- `cs-shop`: the shop's console page with its "Lytro-র তৈরি শপ" card: শপ সাজান, হস্তান্তর, মুছে ফেলুন.
- `cs-setup-link`: "শপ সাজান" pressed: the one-time link opening setup mode.
- `cs-handover`: the hand-over sheet: the temporary password made now, and the ready message.
- `cs-handover-again`: a new temporary password, before the first sign-in only.

**Dashboard (`lytro-dashboard.html`):**
- `cs-setup`: Products in setup mode, with the bar.
- `cs-setup-refused`: a refused action in setup mode (a bKash account number).
- `cs-first`: the seller's first sign-in: "Lytro আপনার জন্য এই শপ সাজিয়েছে".
- `cs-first-terms`: accept the terms and set a password.
- `cs-first-home`: Home after the first sign-in: orders open, what to do next.
- `cs-bulk-later`: **later (phase 2):** many photos at once in Products, each becoming a product card with its name
  and price typed inline. Photos are always added by hand, never collected automatically from Facebook.

**Storefront (`lytro-storefront-builder.html`):**
- `cs-paused`: a product page while orders are paused.

## 8. Not in this slice

- Automated collection from Facebook pages: never (Meta's terms; the content is the page's).
- Bulk photo import (phase 2, §7).
- Messages sent by Lytro to the page: the operator pitches personally.
- Lytro help after hand-over: the seller-approved support view (ADM-05), later.

## 9. Open questions for the owner

All answered. The scope (CS-5, "your recommendation about my scope is right"), the safeguards (CS-9, CS-10, "yes"),
and the six below (the owner, 2026-11-30: "all suggestion are ok"):

1. **Deleting** by hand only (CS-11), no automatic deletion. **Decided: yes.**
2. **The first sign-in's steps** (CS-8): welcome, then terms, then their own password. **Decided: yes.**
3. **The plan's period** starts at the first sign-in (CS-12). **Decided: yes.**
4. **Pay-as-you-go fees** for products added before hand-over: none. **Decided: none.**
5. **A setup session's length** (§5): 8 hours, then "শপ সাজান" again. **Decided: yes.**
6. **Phase 2 bulk photo import:** later, its own PR; not in this one. **Decided: later** (`cs-bulk-later` stays marked later).

## 10. As built

- **Data (migration 0157, expand-only):** `control.operator_created_shops` (one row per created shop: who made it, the
  plan and its length, the two safeguards, `seller_signed_in_at`, `handed_over_at`, `link_opens`),
  `control.setup_links` (one-time, 60 seconds, hashed) and a nullable `control.sessions.setup_operator_id`. No enum the
  live release reads gains a value; the new audit actions are text columns.
- **Setup session:** a session row with `setup_operator_id`, on its own cookie (`lytronix_setup`) and its own CSRF token
  in the dashboard, so a person's own sign-in on the same browser is untouched. It acts as the owner. Every activity
  entry it writes is recorded as `platform_support` with the operator's id; opening it is in both audit logs.
- **Refusals (CS-5):** `@SetupRefused()` on the balance, billing, add-ons, plans, API keys, domain, staff, roles, payment
  methods, couriers, sign-in methods and the password routes. Reads stay open; a write is refused with 403 `forbidden`
  and `details.setup: true` ("এটা শপের মালিক নিজে দেবেন।"). The dashboard shows the locked state on the wallet/bank
  account sheets and the courier keys sheet.
- **The link:** the console's "শপ সাজান" opens `app.lytro.app/auth/setup?code=…` in a new tab (under the reserved `auth`
  path, so no new reserved slug); it lands on Products.
- **First sign-in (CS-6 to CS-8, CS-12):** in the one place every sign-in passes (`SignedInSession.open`), for the owner
  of a created shop whose seller has not signed in: the safeguards lift, every setup session ends, the temporary
  password is wiped, the plan's period starts (its length from creation), the shop's pages are purged from the edge
  cache, and the session must set a password with the terms. This holds for a password sign-in and a code sign-in
  alike, so it works with today's flow and with the optional-password onboarding work.
- **Safeguards (CS-9, CS-10):** `GET /v1/shop` says `ordersPaused`, `hiddenFromSearch` and `countsOpens`; the public
  order route refuses with `tenant_offline` and `details.ordersPaused` meanwhile. The storefront shows "শিগগিরই অর্ডার
  নেওয়া শুরু হবে" in place of the order form (product page, landing link) and the checkout, with no order bar, and the
  pages say noindex. The storefront keeps the shop's details up to a minute, so orders may read as paused for up to a
  minute after the first sign-in; the server already takes them.
- **Link opens (CS-11):** a visit counts once per browser session through `POST /v1/shop/opened`, only while the shop
  waits for its seller.
- **Delete:** the existing ADM-13 deletion on the shop page; the list's Delete opens it there.

**Differs from the plan, or not built in this PR:**
- §4's dedicated words for an expired setup session and for a seller who signed in mid-setup: the session simply ends
  (401), and the setup tab goes to sign-in.
- §5's "ফোন এখনো যাচাই হয়নি" label in the console, and route-specific rate limits on creation, links and hand-over.
- The welcome (CS-8) shows the shop's newest five product photos and its counts, not a per-product summary.
- The first sign-in's password step shows the three password rules as they are typed (as every password screen does);
  the sketch leaves them out.

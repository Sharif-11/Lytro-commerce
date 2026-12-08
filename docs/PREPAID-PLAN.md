# The ৳99 prepaid plan and credits (replaces pay-as-you-go)

**Status:** approved 2026-12-03 (all eight answers); **built** on `feat/basic-plan` (2026-12-07). Read §0 first: the owner's 2026-12-07 decisions change the numbers and make the fee + credit split apply to every plan. The rest of this document is the approved plan; where it says ৳99 / ৳50 / ৳49 / 4,900, read ৳149 / ৳99 / ৳50 / 5,000.

**Sketch:**
- Seller screens: `pp99-*` in `docs/brand/lytro-dashboard.html`.
- Console screens: `pp99c-*` in `docs/brand/lytro-operator.html`.
- The lytro.app pricing section: `docs/brand/lytro-landing-v2-pp99.html`. It is a copy of `lytro-landing-v2.html` with only the pricing, zero-risk and FAQ text changed, so the original's compare pairs stay true. Its other plans' prices are the old sketch's; the live page shows production prices.
- PNGs: `Desktop/Lytro screenshots/prepaid-plan/`.
- The existing balance screens in the sketches keep the word "ব্যালেন্স" (their compare pairs). Only the new `pp99-*` screens show credits. Appendix A lists every place the word changes in the code.

## 0. The owner's decisions of 2026-12-07 (they override the numbers below)

| # | Decision |
|---|---|
| D7-1 | **Basic is ৳149 a month: ৳99 platform fee + ৳50 of prepaid credits (5,000 credits).** "HERE THE PLAN PRICE IS 149 PER MONTH AND 99 TK AS PLATFORM FEE." Both stay settings: the console sets the price (the plan × term grid) and the platform fee (the plan editor). |
| D7-2 | **Any plan can have a platform fee and credit** ("HERE ANY PLAN CAN HAVE A PLATFORM FEE AND CREDIT"): Basic, Starter, Growth, Pro, Pilot and any later plan. Stored as the plan's monthly `platform_fee` (null = the fee is the whole price, so no credits). The monthly credit = the 1-month price − the fee. |
| D7-3 | **Starter, Growth and Pro start with ৳0 credit** and behave exactly as before, until the owner sets a fee in the console ("1,2,3: AS YOU SAY"). |
| D7-4 | **Multi-month terms:** credit = monthly credit × months, all added when the payment is checked. Example: Basic 3 months = ৳150 = 15,000 credits. A term's credit is never more than its own price. |
| D7-5 | **A term discount comes off the platform fee, never the credit.** (This replaces PP-7's "term fee = monthly fee × months".) |
| D7-6 | **Trust first never trusts credits** (TRUST-FIRST-PAYMENTS TF-D4, the owner: top-ups not trusted). A plan payment on the listener or manual way turns the plan on at its TrxID, but its prepaid credits arrive only when its money is checked (listener match or operator approve). A trusted payment that is rejected therefore has no credits to take back. A payment checked at once (automatic checkout, from credits, an operator entry) credits at once. |
| D7-7 | **An upgrade starts a new term of the new plan,** so it gives the new plan's credits for that term (never more than what it charges), at its check. Its credit for unused time counts only the fee part of the old payments (§5.1, invoices now record `prepaid_credit`). |

**Cases (2026-12-07):**

| Case | What happens |
|---|---|
| Basic bought by Nagad (manual), trust first on | Plan on at the TrxID; **no credits**. Approved → +5,000 prepaid credits and the invoice. Rejected → plan back as it was, no credits to take back. |
| Basic 3 months (৳420) | Approved → +15,000 prepaid credits; the ৳270 rest is Lytro's fee. |
| Growth with a ৳549 fee (price ৳649) | Each month gives ৳100 = 10,000 credits, exactly as Basic's do (pots, spend order, forfeit). |
| Starter with no fee | No credits; nothing changes from before. |
| Basic paid from credits | Refused: only top-up credits pay a plan, and the pay sheet offers the payment page (PP-10). |
| A renewal sent in grace, still being checked when grace ends | The cancel waits; a later tick cancels if it is rejected or expires (§5.1). |

## 1. What the owner decided (2026-12-03)

**1. The plan:**
> "Since payg don't give us benefit we want to make it like a prepaid plan, current prepaid plan is 99 tk per month. we cut 50 tk as platform cost and rest of the tk added to his balance, so he can use it. never refundable."

| # | Question | Owner's answer |
|---|---|---|
| A1 | Per-order and per-product fees on the ৳99 plan? | **Kept, paid from credits**, as pay-as-you-go does today: 1.5% of a shipped order (at least 2,000 credits), and 1,000 credits per new product |
| A2 | Can the plan's credits pay the next month's ৳99? | **No. They are for usage only.** The plan is always paid fresh, by bKash, Nagad or the payment page |
| A3 | Trial ends and nothing was bought? | **Like any unpaid plan:** grace, then read-only with the storefront offline, along the existing lapse ladder. This replaces TRL-07 ("the trial becomes pay-as-you-go") |
| A4 | The plan's limits? | **The owner sets them** in the console's plan editor. The code holds no fixed limits |

**2. Both prices are settings:**
> "infact the platform fee and total prepaid fee is configurable"

**3. Two pots behind one balance:**
> "i think the credits needs a separate ledger than top up"

> "we can replace the balance with credit, behind we use two pots, one for prepaid subscribe balance one for his topups, both added as credit but since the unused credit from prepaid subscriber is gone after subscription is expired so we need to use two pots"

**4. Credits are a unit, and the seller sees one number:**
> "here we don't use the term tk, we use credit, 1 tk is equal to 100 credits, in ui the seller see total credits only, there is no split for them, in behind we track two pots, we spend prepaid pots first then top up pots, but user saw the total credits in two pots always"

**5. The reminder:**
> "reminds them about their prepaid pot expire"

So:
- the balance is now **credits**, and **1 taka = 100 credits**;
- the seller sees **one number**, the total;
- behind it are **two pots**: **prepaid** credits (from each plan payment) and **top-up** credits (from the seller's own top-ups);
- prepaid credits are **spent first**, and **cancelled when the subscription lapses**;
- the reminders say how many credits a missed renewal cancels, and the history shows the cancel line.

৳99 / ৳50 / 4,900 credits are only today's example values.

## 2. What changes, in one table

| | Today | After |
|---|---|---|
| The trial ends without a purchase | The shop becomes **pay-as-you-go** (৳0 a month, fees per order and product) | **Grace → read-only → …**, like an unpaid plan, until the seller buys **Basic** or a bigger plan |
| The cheapest way to keep a shop | Pay-as-you-go, ৳0 a month | **Basic, ৳99 a month:** ৳50 to Lytro + **4,900 prepaid credits** for the seller, every month |
| The balance | "ব্যালেন্স ৳412.50" | **"41,250 ক্রেডিট"**: one number, both pots |
| Charges | "৳0.55 a part", "at least ৳20" | **"55 credits a part", "at least 2,000 credits"** |
| Unused plan money | — | **Cancelled at the end of grace** if the shop has no paid plan by then; top-up credits stay |
| Fees per order and product | Pay-as-you-go only | Basic, from credits, exactly as pay-as-you-go charges them today |
| Starter ৳349 / Growth ৳649 / Pro ৳999 | — | **Unchanged** |
| Pilot and assigned plans | — | **Unchanged** |
| The pay-as-you-go fair-use code (#434) | Built, switch off | **Stays off and dormant.** Nothing becomes pay-as-you-go any more (§9) |

## 3. The plan's name in Bangla (question for the owner)

| Option | For it | Against it |
|---|---|---|
| **"বেসিক" (Basic)**, recommended | It reads as a tier below Starter, like the other plan names, and is easy to say in a pitch: "বেসিক মাসে ৳৯৯" | — |
| "প্রিপেইড" (Prepaid) | It names the credits idea | Every Lytro plan is paid in advance, so "prepaid" doesn't set this one apart and invites "are the others postpaid?" |

The sketch uses **বেসিক / Basic**. The name is the plan's own name in the console, so changing it later is a rename, not code.

## 4. Credits, the unit (CR rows)

| # | Decision |
|---|---|
| CR-1 | **1 taka = 100 credits, so 1 credit = 1 paisa.** Amounts are stored exactly as today (taka, to 0.01). Only the display changes: credits = taka × 100. |
| CR-2 | **Rounding: nothing new.** Every amount is already kept to the paisa, so it is always a whole number of credits. Percentage charges round to the paisa as today (BAL-16), so they also come out whole. Examples: 1.5% of a ৳3,470 order = ৳52.05 = **5,205 credits**; 0.10% of a ৳70 advance = ৳0.07 = **7 credits**. |
| CR-3 | **How a number looks:** Latin digits with thousands commas, as the dashboard and app show numbers today, then the word: **"4,900 ক্রেডিট"** / **"4,900 credits"** ("1 credit" in English; Bangla has one form). lytro.app keeps its Bangla digits: "৪,৯০০ ক্রেডিট". One shared formatter writes it everywhere (dashboard, app, emails, SMS, notices), so a line never says the word twice. |
| CR-4 | **What is shown in credits:** the total; every charge (SMS, order and product fees, AI reads, fraud checks, payment-check fees, API requests); every rate; the history; low-credit warnings (BAL-13's ৳50 = **5,000 credits**); spending caps (SMS and API limits); the top-up limits. |
| CR-5 | **What stays in taka:** money the seller pays from outside (plan, add-on and seat prices, top-up payments, receipts, invoices, VAT) and the shop's own money (order totals, COD, shoppers' payments). **Where taka buys credits, both show:** "৳50 টপ-আপ = 5,000 ক্রেডিট"; "৳99/মাস · প্রতি মাসে 4,900 ক্রেডিট পাবেন". **Something priced in taka and paid with credits** (an add-on, a pack, Starter from credits) shows its price in taka and the credits on the button: "32,900 ক্রেডিট দিয়ে দিন". |
| CR-6 | **The seller sees one number, the total, everywhere the balance was:** the Home pill, Home's tile, the credit page, the top-up sheet, fee lines, banners, emails, SMS. **There is no split.** The history shows each charge as one line, even one that drew on both pots. |
| CR-7 | **The prepaid part shows in exactly two places** (the owner confirmed 2026-12-03: "reminds them about their prepaid pot expire"): (1) the **renewal reminders**: "রিনিউ না করলে X ক্রেডিট বাতিল হবে"; (2) the **history's cancel line**: "প্রিপেইড ক্রেডিট বাতিল · −X". **Why:** without them the total drops by itself one day, which looks like a bug or theft. One more place is a question (§12, question 2): paying a plan with credits, where only top-up credits can pay. |

**Today's numbers in credits:**

| | Taka | Credits |
|---|---|---|
| Basic gives, each month | ৳99 − ৳50 = ৳49 | **4,900** |
| SMS, a part | ৳0.55 | **55** |
| AI message read | ৳0.50 | **50** |
| Order fee | 1.5%, at least ৳20 | **1.5%, at least 2,000** |
| Product fee | ৳10 | **1,000** |
| Payment check (listener / gateway) | 0.10% / 1.00% | **0.10% / 1.00%**, in credits |
| Top-ups | ৳10 / ৳20 / ৳50 / ৳100 | **1,000 / 2,000 / 5,000 / 10,000** |
| Top-up limits (production settings) | ৳10 to ৳2,000 | **1,000 to 200,000** |
| Low-credit notice (BAL-13) | ৳50 | **5,000** |

**What 4,900 credits cover, for the pitch:** about **2 shipped orders** at the 2,000 minimum, or **4 new products**, or about **89 order SMS**, or a mix. A busy seller tops up, or moves to Starter, which has no per-order fee.

## 5. Decisions (PP rows)

| # | Decision |
|---|---|
| PP-1 | **A new plan row, "বেসিক",** sold like Starter/Growth/Pro: it appears on the plan cards, the pricing page and the console's plan grid. It sits below Starter (rank 1; the old pay-as-you-go row is retired, PP-14). |
| PP-2 | **Two prices on the plan:** the **total price** (in the plan × term grid, as every plan's price is today) and a new **Lytro fee** (in the plan editor). **Prepaid credits = (total − fee) × 100.** Example: ৳99 − ৳50 → 4,900 credits. Any plan can have both; Starter/Growth/Pro have fee = total, so they give no credits. |
| PP-3 | **Validation:** 0 ≤ fee ≤ total, whole taka. A fee above the total is refused ("লিট্রো-র ফি মোট দামের বেশি হতে পারে না"). Fee = total means no credits; fee = 0 means the whole payment becomes credits. Both are allowed. The editor shows a live preview: **"বিক্রেতা পাবেন: 4,900 ক্রেডিট (৳49)"**. |
| PP-4 | **A change applies to the next purchase or renewal,** never to a period already paid or a payment already waiting to be checked. A payment request made before the change keeps the numbers it was made with (BIL rules as built). |
| PP-5 | **Every payment records what it used:** the price, the fee and the credits, on the payment and on its invoice. Receipts, invoices and reports stay right after any later change. |
| PP-6 | **A price change shows at once** on the plan cards, the pricing page and in the app. The pricing page's cached copy is cleared on save (Cloudflare tag `site`), as a plan edit does today. |
| PP-7 | **Terms: monthly only** (default). If the owner adds 3- or 6-month terms for this plan, the fee is per month: a term's fee = monthly fee × months, and its credits = (the term's total − that fee) × 100. The validation (PP-3) applies per term. |
| PP-8 | **On a verified payment** (wallet, payment page, or operator-recorded), in ONE transaction: (1) the plan period starts as built; (2) the invoice shows two lines, "প্ল্যান ফি ৳50" and "প্রিপেইড ক্রেডিট 4,900 (৳49)"; (3) the **prepaid pot** gets **+4,900**, shown in the history as "বেসিক · ডিসেম্বর +4,900". VAT on each line follows today's rules for plan lines and top-up lines (the accountant confirms). |
| PP-9 | **What credits pay for:** SMS, order and product fees, payment-check fees, AI reads and import, fraud checks if they become paid, API requests, and add-ons or packs bought with credits. |
| PP-10 | **Prepaid credits never pay for a plan** (A2). Basic itself is never paid with credits: its pay sheet offers only bKash / Nagad / the payment page. Other plans paid with credits (UPG-01 as built) can use **top-up credits only**. |
| PP-11 | **Spending order: prepaid first, then top-up.** Every usage charge takes from the prepaid pot first, because prepaid credits can be cancelled and top-up credits can't. |
| PP-12 | **Prepaid credits carry over** and add up month after month **while the subscription is renewed on time or during grace**. They are **never refunded and never paid out**. |
| PP-13 | **Unused prepaid credits are cancelled when the subscription lapses:** at the **end of grace**, the moment the shop goes read-only (default). So: renewing during grace keeps them; moving straight to another paid plan (e.g. Starter) with no gap keeps them (default); only a lapse cancels them. Paying again after read-only brings back none of them; the new payment brings its own. Top-up credits are never cancelled. |
| PP-14 | **The pay-as-you-go plan row is retired:** not for sale, never offered, hidden from the plan cards and the pricing page, and kept in the database for history. |
| PP-15 | **Fees on Basic,** from credits, exactly as pay-as-you-go charges them today (PYG-02/03/16): 1.5% of a shipped order (at least 2,000 credits), charged when a courier is booked or the order is shipped; 1,000 credits per new product. They come from a new plan switch, **"ফি ক্রেডিট থেকে কাটবে"** (on for Basic, off for Starter/Growth/Pro), not from the tenant state. The rates stay the operator's existing rate settings (the `payg_*` RateKeys are reused, so no new enum values). |
| PP-16 | **The reminders** (the owner confirmed): the renewal reminders at **7, 3 and 1 days** before the end, and the **grace** notices, add **"রিনিউ না করলে X ক্রেডিট বাতিল হবে।"** when X > 0, where X is the prepaid credits left when the reminder is sent. They go by **in-app + push + SMS + email**, the channels the renewal reminders use today (BIL-14). With X = 0 the line is left out. |
| PP-17 | **The cancel line:** at the cancel, one history line **"প্রিপেইড ক্রেডিট বাতিল · রিনিউ হয়নি −X"**, and an in-app notice with the read-only notice as built: "বেসিক রিনিউ হয়নি, তাই শপ রিড-অনলি আর X প্রিপেইড ক্রেডিট বাতিল হয়েছে। বাকি ক্রেডিট আছে, প্ল্যান নিলে আবার চলবে।" |

### 5.1 The cases, spelled out

| Case | What happens |
|---|---|
| **A 2,000-credit fee with 500 prepaid credits left** | 500 from prepaid, 1,500 from top-up. The seller sees one line, −2,000. Behind it are two ledger entries (one per pot) with the same reference, in one transaction. |
| **The same fee with 500 prepaid + 1,000 top-up (1,500 in all)** | Refused as today (PYG-03): the total can't pay it. Nothing is split and nothing is charged. |
| **A charge reversed** (a failed courier booking, PYG-04; a failed service, BAL-12) | Each part goes back to the pot it came from. If the prepaid pot was cancelled in between, the prepaid part is not given back. |
| **Money between pots** | Never moves. A top-up never turns into prepaid credit, and prepaid never into top-up. |
| **Basic renewed on time, 1,795 prepaid credits left** | The 1,795 stay and the new 4,900 add to them: 6,695 prepaid. |
| **Renewed on day 2 of grace** | The same: nothing is cancelled. |
| **A renewal paid before the end of grace, still being checked when grace ends** | The cancel **waits** while a plan payment the seller sent before the end of grace is being checked. Verified → nothing is cancelled. Rejected or expired → cancelled then (default). |
| **Not renewed; grace ends** | The shop goes read-only and, in the same transaction, the prepaid credits left are cancelled (PP-17). Top-up credits stay, frozen as today (LIF-09, BAL-07/08). |
| **Pays again after read-only** | The shop comes back (LIF-15 as built), the top-up credits work again, and the new payment adds its own prepaid credits. The cancelled ones stay cancelled. |
| **Basic → Starter mid-period** | As built (UPG): prorated for the days left, and **the proration counts only the fee part** (৳50 × days left / days in the period), because the credits were already given. Prepaid credits stay (no gap) and are cancelled only if Starter later lapses. |
| **Starter → Basic at the period's end** | As built. The first Basic payment adds its credits. If the shop is over Basic's limits (the owner's numbers), the existing over-limit rules apply. |
| **Starter paid with credits: 1,795 prepaid + 10,000 top-up** | Up to 10,000 credits can pay. The sheet says "প্ল্যানে দেওয়া যাবে 10,000 ক্রেডিট পর্যন্ত" and why (question 2). Starter's 32,900 credits can't be paid this way, so the sheet offers the payment page. |
| **Basic → Basic, price changed meanwhile** | The renewal uses the price, fee and credits in force when the payment request is made (PP-4). |
| **The seller closes the shop** | The prepaid credits are cancelled at once (the same entry). Top-up credits follow the existing close and carry-over rules. |
| **The shop is deleted (LIF-19), the owner opens a new shop** | The prepaid credits were already cancelled at read-only. Only top-up credits carry over (BAL-18, LIF-21). |
| **Operator adjustment** | The operator picks the pot; it defaults to top-up, so a goodwill credit stays the seller's for good. It is a ledger entry with a reason (BAL-17), never a refund. |
| **The operator reverses a Basic payment** (rare, BIL-18) | It takes back that payment's prepaid credits, up to what is left in the prepaid pot. |
| **Existing balances** | Every existing entry and balance becomes **top-up credits**. Today's money keeps today's rules. |
| **Pilot and assigned plans** | They give no prepaid credits (no payment). A shop that holds prepaid credits and is given Pilot keeps them until Pilot lapses. |

## 6. At zero credits (as built, unchanged)

| Action | At 0 credits, or not enough |
|---|---|
| Book a courier | **Refused**, the booking waits: "এই অর্ডারের ফি দেওয়ার মতো ক্রেডিট নেই: লাগবে 5,205 ক্রেডিট, আছে 1,250 ক্রেডিট। অর্ডারে কোনো পরিবর্তন হয়নি।" (PYG-03 as built) |
| Add a product | **Refused** until 1,000 credits are there (PYG-16 as built) |
| Order SMS | **Blocked** as built (SMS-06) |
| Shoppers ordering | **Never blocked:** orders always arrive (orders-beyond-stock rules unchanged) |

## 7. The trial and its end (replaces TRL-07)

| When | What happens |
|---|---|
| Day 25 (5 days left) | In-app banner + push + SMS (Lytro's cost) + email if the account has one: "ট্রায়াল 5 দিন পর শেষ হবে (24 ডিসেম্বর)। শপ চালু রাখতে একটা প্ল্যান নিন। বেসিক মাসে ৳99, প্রতি মাসে 4,900 ক্রেডিট পাবেন।" **Independent of the fair-use switch** (today's day-25/29 warning only runs with fair use on, PYG-25). |
| Day 29 (1 day left) | The same, with "আগামীকাল". |
| Day 30, no purchase | **Grace** (3 days, a platform setting): everything works, with a red banner "ট্রায়াল শেষ। 3 দিনের মধ্যে একটা প্ল্যান নিন, নইলে শপ রিড-অনলি হবে আর স্টোরফ্রন্ট বন্ধ থাকবে।" |
| Day 33 | **Read-only:** the dashboard is view and export only, **the storefront and landing pages are offline**, and credits are frozen. (A trial shop has no prepaid credits, so nothing is cancelled.) |
| Day 37 → 45 → 90 | **Locked → archived → deleted**, along the existing ladder and its settings, with deletion warnings as built. |
| Any time | **Buying Basic or a bigger plan restores the shop at once** (LIF-15 as built) and starts a new period. |

Trials that exist when this ships **keep their end dates**. The first trials made after the 23 Nov production reset end around 23–28 Dec.

## 8. Renewal reminders on Basic (PP-16)

The sketch's example: Basic ends 3 January, grace ends 6 January, 1,795 prepaid credits left.

| When | In-app banner / bell / push | SMS (one part) |
|---|---|---|
| 7 days before | "বেসিক 7 দিন পর শেষ হবে। 3 জানুয়ারির মধ্যে ৳99-এ রিনিউ করুন। রিনিউ না করলে 1,795 ক্রেডিট বাতিল হবে।" | "Lytro: বেসিক 3 জানু. শেষ হবে। রিনিউ না করলে 1,795 ক্রেডিট বাতিল হবে।" |
| 3 days, 1 day before | The same, with "3 দিন" / "আগামীকাল" | The same |
| Grace (each day) | Red: "বেসিকের মেয়াদ শেষ। 6 জানুয়ারির মধ্যে রিনিউ করুন, নইলে শপ রিড-অনলি হবে আর 1,795 ক্রেডিট বাতিল হবে।" | "Lytro: বেসিক শেষ। 6 জানু.-র মধ্যে রিনিউ না করলে শপ বন্ধ আর 1,795 ক্রেডিট বাতিল।" |
| End of grace | The cancel line and notice (PP-17) | — |

The email says the same, with the renew button. **Auto-renew with credits is not offered for Basic** (PP-10).

## 9. Existing shops, Pilot and the fair-use code

- **Shops on pay-as-you-go today:** the 23 Nov reset wiped production, and the first post-reset trials end around 23 Dec, so **no shop should be on pay-as-you-go**. Before switching, the build runs a read-only count. If any exist, the owner chooses: give them 7 days' notice and then the lapse ladder, or move them to Basic for one free month by assignment.
- **Pilot and assigned plans** are unchanged (they lapse as built, PLN-17). **Operator-created shops** keep their Pilot assignment.
- **The PAYG fair-use code (#434):**
  - It stays **switched off and dormant**; nothing new becomes pay-as-you-go. Its screens (plan-payg, activation top-up) are unreachable.
  - Wording that must change: "তারপর পে-অ্যাজ-ইউ-গো" in the trial countdown; the plan page's pay-as-you-go card and "পে-অ্যাজ-ইউ-গো-তে যান"; the app sketch's E-08; and lytro.app's pricing card, subtitle, zero-risk line and FAQ 01/05 (§11).
  - Its own texts (Appendix A marks them) stay until a later clean-up removes the dormant code.
- **SRS:** TRL-07 amended (trial end → the lapse ladder); PYG-* marked retired for new shops; BAL-* amended for credits and the two pots; new PP and CR rows referenced from PLN and BAL.

## 10. Two pots behind one number: ledger, console and data

### 10.1 The pots

| | Prepaid (`prepaid`) | Top-up (`topup`) |
|---|---|---|
| **Comes from** | The credit part of each plan payment (PP-8) | The seller's own top-ups (BAL-03), as today |
| **Pays for** | Usage only (PP-9) | Everything credits pay for, **including plans** (UPG-01) |
| **Spent** | **First** (PP-11) | Once the prepaid pot is empty |
| **Refund** | **Never** | **Never as cash, the same as today.** BAL-17: "The balance shall not be refunded; the operator may adjust it only with a reason". Terms §3: "money in the balance cannot be taken back as cash". |
| **Expiry** | **Cancelled at the end of grace** if the shop has no paid plan (PP-13); also on closing the shop | **None** (BAL-09; terms: "The balance has no expiry date") |
| **Shop lapses** | Cancelled at read-only | Frozen (LIF-09, BAL-07/08); works again with a plan |
| **Shop deleted, owner opens a new shop** | Already cancelled | Carried to the new shop (BAL-18, LIF-21), as built |
| **Below zero** | Never | Never (SMS-06 amended 2026-11-06: no charge takes credits below zero) |

### 10.2 The operator console (sketch `pp99c-*`)

- **A shop's page** (`pp99c-shop-credit`): the total the seller sees, then **both pots, in credits and in taka**. The prepaid pot carries its cancel date ("রিনিউ না হলে 7 জানু. বাতিল"). The ledger shows each entry's pot.
- **Adjust** (`pp99c-shop-adjust`): amount in credits (taka shown under it), the pot picked (top-up by default), and a reason.
- **Credits held** (`pp99c-credit-report`), all shops: **prepaid outstanding** vs **top-up held**, plus each month's prepaid given, spent and cancelled, and topped up and spent. Only the fee part of a plan payment is revenue. Cancelled prepaid credits are reported apart, not as revenue: how the books treat them is the accountant's call.
- **The plan editor** (`pp99c-plan-edit`): total, Lytro's fee, the live preview "বিক্রেতা পাবেন: 4,900 ক্রেডিট (৳49)", and the refusal when the fee is above the total (`pp99c-plan-edit-error`).
- The console says **ক্রেডিট** too (default), so support and seller use the same word.

### 10.3 Data and the enum trap (build notes)

- **No new DB enum values.**
  - The credit-in entry uses the existing `top_up` ledger type, with pot `prepaid` and a reference `{ kind: 'plan_credit', planPaymentId }`.
  - The cancel uses the existing `adjustment` type, with pot `prepaid`, the system as actor, and a reference `{ kind: 'prepaid_cancelled', periodId }`.
  - The fees use the existing `order_fee` / `product_fee` types and the `payg_*` RateKeys.
  - The plan switch (PP-15) is a plan feature key (`usage_fees`). Plan features are JSON, so an old release ignores it.
- **The pot column** on `tenant.balance_ledger`: **`pot text NOT NULL DEFAULT 'topup'` with `CHECK (pot IN ('topup','prepaid'))`**. It is a text column, **not a pg enum**, so an older release never reads an enum value it doesn't know. Adding it with a default fills every existing row as `topup`: that is the migration of existing balances. Expand-only.
- **The pot total:** `control.tenants.prepaid_amount numeric(12,2) NOT NULL DEFAULT 0` with `CHECK (prepaid_amount >= 0)`. The top-up pot is `balance_amount − prepaid_amount`, so `balance_amount` keeps meaning the total and an old release reading it stays right.
  - The ledger trigger `tenant.apply_balance_entry` (migration 0055) also moves `prepaid_amount` when `NEW.pot = 'prepaid'`.
  - The guard `control.guard_balance_amount` protects the new column the same way.
  - Both are `CREATE OR REPLACE` in the migration. An old release's entries default to `topup`, so it behaves exactly as before.
- **The split** (which pot pays) is decided in the server's BalanceService, under the row lock it already takes (BAL-11), in the caller's transaction (ledger charges share the caller's transaction).
- **The cancel** runs in the job that moves a shop to read-only (the lapse ladder), in the same transaction as the state change. It skips a shop with a plan payment being checked (§5.1).
- **Other new columns, expand-only:** the plan's `platform_fee` (per month, whole taka); the payment request's and invoice's `platform_fee` and `balance_credit` as charged (PP-5).
- **Display only:** amounts stay taka in the database and the API. One shared formatter (in `packages/validators`, used by the dashboard, the app and the server's texts) turns taka into "4,900 ক্রেডিট".
- **The release order:**
  - No shop can hold prepaid credits before the operator creates the Basic plan, and that happens only after the release is fully out. So no old release ever sees a non-zero prepaid pot. **No reader-first PR is needed for the pot column.**
  - **The seller's balance DTO doesn't carry the pots** (the seller sees one number); only the console's does. If the build still puts `pot` into a shared Zod schema as `z.enum([...])` that an older reader parses strictly, it **does need** a reader-first release first, as #437 did for pay-as-you-go. The build checks this first and prefers a plain string.
  - **Roll forward only** once a shop holds prepaid credits: an older release would charge everything to the top-up pot.

## 11. Terms and pricing text (for the owner's approval)

A new terms version, dated at release. §3 "Balance, adding money and invoices" becomes "Credits, adding money and invoices", with "ব্যালেন্স" → "ক্রেডিট" throughout, and this text:

> **বাংলা:** লিট্রোতে খরচ হয় ক্রেডিটে: **১ টাকা = ১০০ ক্রেডিট**। আপনি একটা মোট ক্রেডিট দেখবেন, তার ভেতরে দুই রকম ক্রেডিট থাকে।
> - **প্রিপেইড ক্রেডিট:** প্ল্যানের পেমেন্টের একটা অংশ (বেসিকে এখন প্রতি মাসে ৪,৯০০ ক্রেডিট)। শুধু লিট্রোর ভেতরের খরচে ব্যবহার হয়: SMS, অর্ডার আর প্রোডাক্টের ফি, পেমেন্ট চেকের ফি, AI আর অ্যাড-অন। কোনো প্ল্যানের দাম এটা দিয়ে দেওয়া যায় না। খরচের সময় আগে প্রিপেইড ক্রেডিট কাটা হয়। সময়মতো বা গ্রেস পিরিয়ডের মধ্যে রিনিউ করলে, বা ফাঁক ছাড়া অন্য প্ল্যান নিলে, এটা থেকে যায় আর জমে। গ্রেস পিরিয়ড শেষে কোনো প্ল্যান না থাকলে, বা শপ বন্ধ করলে, বাকি প্রিপেইড ক্রেডিট বাতিল হয়; পরে প্ল্যান নিলেও ফেরত আসে না। প্রিপেইড ক্রেডিট ফেরতযোগ্য নয়, নগদে তোলা যায় না।
> - **টপ-আপ ক্রেডিট:** আপনি নিজে টাকা দিয়ে যা যোগ করেন। এর কোনো মেয়াদ নেই; প্ল্যান, অ্যাড-অন আর সব খরচ এটা দিয়ে দেওয়া যায়। প্ল্যান শেষ হলে এটা ফ্রিজ থাকে, মুছে যায় না; প্ল্যান নিলে আবার চলে। শপ মুছে গেলেও এটা আপনার অ্যাকাউন্টে থাকে, নতুন শপ খুললে সেখানে চলে যায়। টপ-আপ ক্রেডিটও নগদে ফেরত দেওয়া হয় না।
>
> প্ল্যানের দাম, লিট্রো-র ফি আর প্রিপেইড ক্রেডিটের পরিমাণ বদলাতে পারে; বদল পরের পেমেন্ট থেকে চালু হয়, চলতি মেয়াদে নয়।
>
> **English:** Lytro charges in credits: **1 taka = 100 credits**. You see one total, made of two kinds of credits.
> - **Prepaid credits:** part of a plan payment (on Basic, 4,900 credits a month today). They can be spent only inside Lytro: SMS, order and product fees, payment-check fees, AI and add-ons. They can't pay for any plan. Prepaid credits are spent first. They stay and add up if you renew on time or within the grace period, or move to another plan with no gap. If you have no plan when the grace period ends, or you close the shop, the prepaid credits left are cancelled, and taking a plan later doesn't bring them back. Prepaid credits are non-refundable and can't be withdrawn.
> - **Top-up credits:** what you add with your own money. They never expire and can pay for plans, add-ons and every charge. When your plan ends they are frozen, not deleted, and work again with a plan. If your shop is deleted they stay on your account and move to your next shop. Top-up credits are not refunded as cash either.
>
> The plan price, Lytro's fee and the prepaid credits may change; a change applies from your next payment, never to a period already paid.

The privacy policy's one line ("সাবস্ক্রিপশন ও ব্যালেন্সের হিসাব রাখতে") changes in its next version.

**lytro.app changes (sketched in `lytro-landing-v2-pp99.html`):**
- the pay-as-you-go card → the Basic card: "৳৯৯ / মাস", "প্রতি মাসে ৪,৯০০ ক্রেডিট পাবেন (১ টাকা = ১০০ ক্রেডিট)", fees in credits, and "প্ল্যানের ক্রেডিট ফেরতযোগ্য নয়, প্ল্যানের দাম দেওয়া যায় না, রিনিউ না করলে বাতিল হয়";
- the other plans' "ব্যালেন্স টপ-আপ" → "ক্রেডিট টপ-আপ";
- the subtitle "প্ল্যান না নিলে এমনিতেই পে-অ্যাজ-ইউ-গো…" → "সব প্ল্যান একই ৩০ দিনের ফ্রি ট্রায়াল দিয়ে শুরু। তারপর মাসে ৳৯৯ থেকে।";
- the zero-risk "ট্রায়াল শেষে তালা পড়ে না" → "ট্রায়ালে কার্ড লাগে না";
- FAQ 01 and 05 reworded (05 says plan credits are cancelled at read-only and topped-up credits stay).

## 12. Questions for the owner (with my recommendation)

1. **The plan's Bangla name:** **"বেসিক"** (§3).
2. **Paying Starter or a bigger plan with credits:** only top-up credits can pay (A2), and the seller can't see the split. **Show "প্ল্যানে দেওয়া যাবে Y ক্রেডিট পর্যন্ত" on the pay sheet only** (sketch `pp99-upgrade`). The other choice is simpler: plans are never paid with credits at all, so no split ever shows.
3. **A plan payment being checked when grace ends holds the cancel (§5.1)?** **Yes:** a seller who paid on time shouldn't lose credits to the checking queue.
4. **Upgrade proration counts only the ৳50 fee part (§5.1)?** **Yes:** the credits were already given.
5. **The app's tab stays "ওয়ালেট"** with "ক্রেডিট" inside? **Yes** (default); renaming the tab is one word later.
6. **The console says "ক্রেডিট" too (§10.2)?** **Yes**, so support and seller use one word.
7. **Approve the terms text (§11)** and the lytro.app wording.
8. **Basic's limits:** set them in the console (A4). Starting values to consider are pay-as-you-go's old ones (25 products, 1 seat, 250 MB).

## Appendix A. Where "ব্যালেন্স" and balance amounts change (the rename table)

**The rules:**
- Seller-facing **"ব্যালেন্স" → "ক্রেডিট"**, and every balance amount, charge and rate is shown in credits (CR-4); money paid stays taka (CR-5).
- The proposals below are a checklist, **not a mass replace**: the build changes each key by hand, reads it in context, and fixes the grammar (Bangla style guide).
- Where a placeholder holds credits (`{{amount}}`, `{{balance}}`, `{{have}}`, `{{need}}`, `{{r}}`, `{{c}}`, `{{rate}}`), the shared formatter writes the number **and** the word ("2,000 ক্রেডিট"), so the line drops its own "ক্রেডিট" next to it.
- English follows the same keys: "balance" → "credits" ("Top up the balance" → "Top up credits", "Low balance" → "Low credits", "The balance has {{balance}}" → "You have {{balance}}").
- Digits stay as built: Latin in the dashboard and app, Bangla on lytro.app.
- Internal names don't change: `balance_amount`, `BalanceService`, the `/balance` route (links in old emails keep working).

### A.1 Dashboard keys with "ব্যালেন্স" or "balance" (99 keys; 10 are dormant pay-as-you-go texts)

**`apps/dashboard/src/i18n/locales/home/bn.json`** (and `en.json`), 5 keys:

| Key | Now | Proposed |
|---|---|---|
| `jobBalance` | ব্যালেন্স {{amount}}, SMS বন্ধ হতে পারে | {{amount}} বাকি, SMS বন্ধ হতে পারে |
| `stBalance` | ব্যালেন্স | ক্রেডিট |
| `fairPausedB` | ট্রায়াল শেষ, আপনি এখন পে-অ্যাজ-ইউ-গো-তে। স্টোরফ্রন্ট আর ল্যান্ডিং পেজ চালু করতে একবার {{amount}} টপ-আপ করুন। টাকাটা ব্যালেন্সেই থাকবে, প্রথম অর্ডার খুলতে খরচ হবে। | *Pay-as-you-go only, dormant: left as is and removed with the PAYG clean-up* |
| `fairLastDayB` | আজ {{amount}} টপ-আপ না করলে কাল থেকে স্টোরফ্রন্ট আর ল্যান্ডিং পেজ বন্ধ থাকবে। টাকাটা ব্যালেন্সেই থাকবে, প্রথম অর্ডার খুলতে খরচ হবে। | *Pay-as-you-go only, dormant: left as is and removed with the PAYG clean-up* |
| `fairDaysB` | {{day}}-এর পর স্টোরফ্রন্ট চালু রাখতে একবার {{amount}} টপ-আপ লাগবে, অথবা একটা প্ল্যান নিন। টাকাটা ব্যালেন্সে থাকবে। | *Pay-as-you-go only, dormant: left as is and removed with the PAYG clean-up* |

**`apps/dashboard/src/i18n/locales/menu/bn.json`** (and `en.json`), 23 keys:

| Key | Now | Proposed |
|---|---|---|
| `act.addon_not_renewed` | ব্যালেন্স কম ছিল, তাই একটা অ্যাড-অন রিনিউ হয়নি | ক্রেডিট কম ছিল, তাই একটা অ্যাড-অন রিনিউ হয়নি |
| `act.balance_adjusted` | Lytro সাপোর্ট ব্যালেন্স অ্যাডজাস্ট করেছে | Lytro সাপোর্ট ক্রেডিট অ্যাডজাস্ট করেছে |
| `act.pack_auto_buy_failed` | ব্যালেন্স কম ছিল, তাই অটো-বাই প্যাক কিনতে পারেনি | ক্রেডিট কম ছিল, তাই অটো-বাই প্যাক কিনতে পারেনি |
| `brSmBalance` | ব্যালেন্স ৳412 | ক্রেডিট 41,200 ক্রেডিট |
| `pmBalanceManage` | ব্যালেন্স টপ-আপ করা | ক্রেডিট টপ-আপ করা |
| `pmBalanceRead` | ব্যালেন্স দেখা | ক্রেডিট দেখা |
| `spends` | ব্যালেন্স খরচ করে | ক্রেডিট খরচ করে |
| `pmAutoNote` | চেকআউট খোলা থাকলে তার ফি ব্যালেন্সে হোল্ড থাকে। ব্যালেন্সে ফি না থাকলে কাস্টমার পেমেন্ট পেজে পে করবে, পেমেন্ট আটকাবে না। | চেকআউট খোলা থাকলে তার ফি ক্রেডিট থেকে হোল্ড থাকে। ফি-র ক্রেডিট না থাকলে কাস্টমার পেমেন্ট পেজে পে করবে, পেমেন্ট আটকাবে না। |
| `p37SmsLead` | অর্ডারের খবর কাস্টমারকে SMS-এ যায়, আপনার শপের নামে। প্রতিটি SMS ব্যালেন্স থেকে কাটে: প্রতি 67 অক্ষরে এক পার্ট, পার্ট ৳0.55। | অর্ডারের খবর কাস্টমারকে SMS-এ যায়, আপনার শপের নামে। প্রতিটি SMS ক্রেডিট থেকে কাটে: প্রতি 67 অক্ষরে এক পার্ট, পার্ট ৳0.55। *(and "পার্ট ৳0.55" becomes "পার্ট 55 ক্রেডিট")* |
| `p37EsSignin` | লগইন কোডও আগে ফ্রি SMS থেকে, পরে ব্যালেন্স থেকে যায়। ব্যালেন্সে টাকা না থাকলে কোড যাবে না, তখন পাসওয়ার্ড দিয়ে লগইন করতে হবে। | লগইন কোডও আগে ফ্রি SMS থেকে, পরে ক্রেডিট থেকে যায়। ক্রেডিট না থাকলে কোড যাবে না, তখন পাসওয়ার্ড দিয়ে লগইন করতে হবে। |
| `p37EsShopperD` | প্রতিটি ব্যালেন্স থেকে কাটে | প্রতিটি ক্রেডিট থেকে কাটে |
| `p37EsResetD` | ফ্রি SMS থেকে; শেষ হলে ব্যালেন্স থেকে | ফ্রি SMS থেকে; শেষ হলে ক্রেডিট থেকে |
| `smsShort` | ব্যালেন্স পর্যাপ্ত নেই, তাই চালু করা SMS যাচ্ছে না। একটা SMS-এ {{need}} লাগে, ব্যালেন্সে আছে {{have}}। | ক্রেডিট পর্যাপ্ত নেই, তাই চালু করা SMS যাচ্ছে না। একটা SMS-এ {{need}} লাগে, আছে {{have}}। |
| `smsOffNote` | কাস্টমারকে SMS শুরুতে বন্ধ থাকে, যাতে আপনার ব্যালেন্স না কাটে। যেটা দরকার সেটা চালু করুন; প্রতিটি SMS-এ ব্যালেন্স থেকে কাটা হবে। | কাস্টমারকে SMS শুরুতে বন্ধ থাকে, যাতে আপনার ক্রেডিট না কাটে। যেটা দরকার সেটা চালু করুন; প্রতিটি SMS-এ ক্রেডিট থেকে কাটা হবে। |
| `p37SeeRates` | ব্যালেন্সে রেট দেখুন | ক্রেডিট পেজে রেট দেখুন |
| `p37CapHelp` | কমপক্ষে ৳1। লিমিট না দিলে ব্যালেন্সে যত টাকা আছে, তত পর্যন্ত খরচ হতে পারে। | কমপক্ষে ৳1। লিমিট না দিলে যত ক্রেডিট আছে, তত পর্যন্ত খরচ হতে পারে। *(and "৳1" becomes "100 ক্রেডিট")* |
| `p37BlBalance` | ব্যালেন্সে টাকা ছিল না | ক্রেডিট ছিল না |
| `p37BlFrozen` | প্ল্যান শেষ, ব্যালেন্স ফ্রিজ | প্ল্যান শেষ, ক্রেডিট ফ্রিজ |
| `p37MailD` | {{e}}-এ যায়: লিমিট আর ব্যালেন্সের সতর্কতা, প্ল্যান ও রিনিউ, আর Lytro-র গুরুত্বপূর্ণ ও জরুরি নোটিশ। এগুলো বন্ধ করা যায় না। | {{e}}-এ যায়: লিমিট আর ক্রেডিটের সতর্কতা, প্ল্যান ও রিনিউ, আর Lytro-র গুরুত্বপূর্ণ ও জরুরি নোটিশ। এগুলো বন্ধ করা যায় না। |
| `p37MailNone` | লিমিট আর ব্যালেন্সের সতর্কতা, প্ল্যানের খবর আর Lytro-র গুরুত্বপূর্ণ নোটিশ ইমেইলে পেতে অ্যাকাউন্টে একটা ইমেইল দিন। | লিমিট আর ক্রেডিটের সতর্কতা, প্ল্যানের খবর আর Lytro-র গুরুত্বপূর্ণ নোটিশ ইমেইলে পেতে অ্যাকাউন্টে একটা ইমেইল দিন। |
| `p37NkLowBalance` | ব্যালেন্স কম | ক্রেডিট কম |
| `p37FrCostRate` | প্রতিটি চেকে ব্যালেন্স থেকে {{c}} কাটে, শুধু Steadfast উত্তর দিলে। | প্রতিটি চেকে ক্রেডিট থেকে {{c}} কাটে, শুধু Steadfast উত্তর দিলে। |
| `apiHow` | প্রতি মাসে {{n}}টি ফ্রি, তারপর প্রতি 1,000টি সফল রিকোয়েস্টে {{rate}}, প্রতিদিন রাতে ব্যালেন্স থেকে কাটে। ভুল বা আটকে যাওয়া রিকোয়েস্ট ফ্রি। স্টোরফ্রন্ট আর ল্যান্ডিং পেজের ভিজিট গোনা হয় না। | প্রতি মাসে {{n}}টি ফ্রি, তারপর প্রতি 1,000টি সফল রিকোয়েস্টে {{rate}}, প্রতিদিন রাতে ক্রেডিট থেকে কাটে। ভুল বা আটকে যাওয়া রিকোয়েস্ট ফ্রি। স্টোরফ্রন্ট আর ল্যান্ডিং পেজের ভিজিট গোনা হয় না। |

**`apps/dashboard/src/i18n/locales/money/bn.json`** (and `en.json`), 50 keys:

| Key | Now | Proposed |
|---|---|---|
| `abBalance` | ব্যালেন্স থেকে · এখনই চালু | ক্রেডিট থেকে · এখনই চালু |
| `abLow` | ব্যালেন্সে {{balance}} আছে, লাগবে {{amount}}। টপ-আপ করুন, বা {{wallets}} দিয়ে পেমেন্ট করুন। | {{balance}} আছে, লাগবে {{amount}}। টপ-আপ করুন, বা {{wallets}} দিয়ে পেমেন্ট করুন। |
| `abNowNotePayg` | 30 দিনের জন্য, {{date}} পর্যন্ত; তারপর প্রতি 30 দিনে ব্যালেন্স থেকে {{amount}}। | *Pay-as-you-go only, dormant: left as is and removed with the PAYG clean-up* |
| `abRenewRowBal` | প্রতি 30 দিনে ব্যালেন্স থেকে রিনিউ | প্রতি 30 দিনে ক্রেডিট থেকে রিনিউ |
| `aoHeadBal_one` | {{count}}টা অ্যাড-অন চালু · প্রতিটা নিজের মেয়াদ শেষে ব্যালেন্স থেকে রিনিউ হয় | {{count}}টা অ্যাড-অন চালু · প্রতিটা নিজের মেয়াদ শেষে ক্রেডিট থেকে রিনিউ হয় |
| `aoHeadBal_other` | {{count}}টা অ্যাড-অন চালু · প্রতিটা নিজের মেয়াদ শেষে ব্যালেন্স থেকে রিনিউ হয় | {{count}}টা অ্যাড-অন চালু · প্রতিটা নিজের মেয়াদ শেষে ক্রেডিট থেকে রিনিউ হয় |
| `aoRenewsBal` | ব্যালেন্স থেকে রিনিউ | ক্রেডিট থেকে রিনিউ |
| `aoRenewShort` | ব্যালেন্স কম, রিনিউ হবে না | ক্রেডিট কম, রিনিউ হবে না |
| `aoShortBanner` | "{{name}}" {{date}}-এ {{amount}}-এ রিনিউ হবে, কিন্তু ব্যালেন্সে {{balance}} আছে। তার আগে টপ-আপ করুন, নইলে শেষ হয়ে যাবে। | "{{name}}" {{date}}-এ {{amount}}-এ রিনিউ হবে, কিন্তু {{balance}} আছে। তার আগে টপ-আপ করুন, নইলে শেষ হয়ে যাবে। |
| `autoRenew` | ব্যালেন্স থেকে অটো-রিনিউ | ক্রেডিট থেকে অটো-রিনিউ |
| `autoRenewNote` | {{date}} তারিখে {{amount}} কাটা হবে, ব্যালেন্স থাকলে। | {{date}} তারিখে {{amount}} কাটা হবে, ক্রেডিট থাকলে। |
| `balanceHas` | ব্যালেন্সে আছে {{amount}} | আছে {{amount}} |
| `balanceTitle` | ব্যালেন্স | ক্রেডিট |
| `blForTopUp` | ব্যালেন্সে {{amount}} যোগ হবে | {{amount}} যোগ হবে *({{amount}} is the credits the top-up gives; the payment row shows the taka beside it)* |
| `blForTopUpDone` | ব্যালেন্সে {{amount}} যোগ হয়েছে | {{amount}} যোগ হয়েছে *(the same)* |
| `blRejectedLead` | এই পেমেন্টে কিছু চালু হয়নি; প্ল্যান আর ব্যালেন্স আগের মতোই। সাপোর্টের নোট দেখে আবার পেমেন্ট করুন, বা সাপোর্টে লিখুন। | এই পেমেন্টে কিছু চালু হয়নি; প্ল্যান আর ক্রেডিট আগের মতোই। সাপোর্টের নোট দেখে আবার পেমেন্ট করুন, বা সাপোর্টে লিখুন। |
| `blTlBalance` | ব্যালেন্স থেকে পেমেন্ট করা হয়েছে | ক্রেডিট থেকে পেমেন্ট করা হয়েছে |
| `blTopUp` | ব্যালেন্স টপ-আপ | ক্রেডিট টপ-আপ |
| `cnStep4` | {{day}} দিন পর: শপের ডেটা ডিলিট হবে। ব্যালেন্স ও ইনভয়েস থাকবে। | {{day}} দিন পর: শপের ডেটা ডিলিট হবে। ক্রেডিট ও ইনভয়েস থাকবে। |
| `csCons2` | 60 দিন পর: প্রোডাক্ট, অর্ডার, কাস্টমার, ছবি ডিলিট হয়ে যাবে। ব্যালেন্স, ইনভয়েস আর আপনার অ্যাকাউন্ট থাকবে। | 60 দিন পর: প্রোডাক্ট, অর্ডার, কাস্টমার, ছবি ডিলিট হয়ে যাবে। ক্রেডিট, ইনভয়েস আর আপনার অ্যাকাউন্ট থাকবে। |
| `frozenNote` | শপ বন্ধ থাকায় ব্যালেন্স আটকে আছে। প্ল্যান নিলে আবার চলবে। | শপ বন্ধ থাকায় ক্রেডিট আটকে আছে। প্ল্যান নিলে আবার চলবে। |
| `payFromBalance` | ব্যালেন্স থেকে {{amount}} দিন | {{amount}} দিয়ে দিন *({{amount}} is the credits, CR-5: "32,900 ক্রেডিট দিয়ে দিন")* |
| `pgFees` | কোনো মান্থলি ফি নেই। অর্ডার শিপ বা কুরিয়ারে বুক হলে {{min}} বা অর্ডার ভ্যালুর {{pct}}%—যেটি বেশি, সেটি চার্জ হবে। প্রতিটি নতুন প্রোডাক্ট যোগ করতে {{product}} চার্জ হবে। সব চার্জ ব্যালেন্স থেকে কাটা হবে। | *Pay-as-you-go only, dormant: left as is and removed with the PAYG clean-up* |
| `pkCap` | নিজে থেকে এক সাইকেলে সর্বোচ্চ 3টা প্যাক কেনা হবে; ব্যালেন্স না থাকলে কেনা বন্ধ। | নিজে থেকে এক সাইকেলে সর্বোচ্চ 3টা প্যাক কেনা হবে; ক্রেডিট না থাকলে কেনা বন্ধ। |
| `pkLow` | ব্যালেন্সে {{balance}} আছে, এই প্যাকে লাগবে {{amount}}। প্যাক শুধু ব্যালেন্স থেকে কেনা যায়। | {{balance}} আছে, এই প্যাকে লাগবে {{amount}}। প্যাক শুধু ক্রেডিট থেকে কেনা যায়। |
| `pkNote` | এখনকার লিমিটের সাথে যোগ হয়; শেষ না হওয়া পর্যন্ত থাকে, মাস পেরোলেও। শুধু ব্যালেন্স থেকে কেনা যায়। | এখনকার লিমিটের সাথে যোগ হয়; শেষ না হওয়া পর্যন্ত থাকে, মাস পেরোলেও। শুধু ক্রেডিট থেকে কেনা যায়। |
| `psBalance` | ব্যালেন্স থেকে | ক্রেডিট থেকে |
| `psBalanceHas` | ব্যালেন্সে আছে {{amount}} | আছে {{amount}} |
| `psPlanPayable` *(new, §12 question 2)* | — | প্ল্যানে দেওয়া যাবে {{amount}} পর্যন্ত *(the plan pay sheets, only when the shop holds credits a plan gave)* |
| `psPrepaidNoPlan` *(new, the same)* | — | প্ল্যানের সাথে পাওয়া ক্রেডিট দিয়ে প্ল্যানের দাম দেওয়া যায় না। |
| `psBalanceLow` | আপনার ব্যালেন্স পর্যাপ্ত নেই। ব্যালেন্স টপ-আপ করুন অথবা {{wallets}} দিয়ে পেমেন্ট করুন। | আপনার ক্রেডিট পর্যাপ্ত নেই। ক্রেডিট টপ-আপ করুন অথবা {{wallets}} দিয়ে পেমেন্ট করুন। |
| `pyAddons` | অ্যাড-অন 30 দিনের মেয়াদে চলে, ব্যালেন্স থেকে রিনিউ হয়। | অ্যাড-অন 30 দিনের মেয়াদে চলে, ক্রেডিট থেকে রিনিউ হয়। |
| `pyFeeBalance` | ফি ব্যালেন্স থেকে কাটে; কম থাকলে অর্ডার তৈরি আটকায় না, শিপ করার সময় টপ-আপ লাগবে। | ফি ক্রেডিট থেকে কাটে; কম থাকলে অর্ডার তৈরি আটকায় না, শিপ করার সময় টপ-আপ লাগবে। |
| `row.top_up` | ব্যালেন্স টপ-আপ | ক্রেডিট টপ-আপ |
| `seeBalance` | ব্যালেন্স দেখুন | ক্রেডিট দেখুন |
| `stBalance` | ব্যালেন্স | ক্রেডিট |
| `tuNoteWallet` | এরপর {{wallets}} দিয়ে টাকা পাঠান। পেমেন্ট ভেরিফাই হলে ব্যালেন্সে যোগ হবে। | এরপর {{wallets}} দিয়ে টাকা পাঠান। পেমেন্ট ভেরিফাই হলে ক্রেডিট যোগ হবে। |
| `tuRejected` | {{amount}} টপ-আপ রিজেক্ট হয়েছে: "{{note}}" ব্যালেন্সে কিছু যোগ হয়নি। | {{amount}} টপ-আপ রিজেক্ট হয়েছে: "{{note}}" ক্রেডিটে কিছু যোগ হয়নি। *({{amount}} stays taka (money sent))* |
| `uAbFailed` | ব্যালেন্স কম ছিল, তাই অটো-বাই প্যাক কিনতে পারেনি। | ক্রেডিট কম ছিল, তাই অটো-বাই প্যাক কিনতে পারেনি। |
| `uAbFailedShort` | ব্যালেন্স কম, কিনতে পারেনি | ক্রেডিট কম, কিনতে পারেনি |
| `uAutoBuyHelp` | ব্যালেন্স থেকে কেনা হয়; ব্যালেন্স শেষ হলে বন্ধ। লিমিট শেষ হলেও 110% পর্যন্ত ফ্রিতে চলে। | ক্রেডিট থেকে কেনা হয়; ক্রেডিট শেষ হলে বন্ধ। লিমিট শেষ হলেও 110% পর্যন্ত ফ্রিতে চলে। |
| `uFullSms` | ফ্রি SMS শেষ: এ মাসে {{used}} / {{limit}}। এরপরের জরুরি SMS ব্যালেন্স থেকে {{amount}} করে কাটবে। | ফ্রি SMS শেষ: এ মাসে {{used}} / {{limit}}। এরপরের জরুরি SMS ক্রেডিট থেকে {{amount}} করে কাটবে। |
| `uFullSmsNoRate` | ফ্রি SMS শেষ: এ মাসে {{used}} / {{limit}}। এরপরের জরুরি SMS ব্যালেন্স থেকে কাটবে। | ফ্রি SMS শেষ: এ মাসে {{used}} / {{limit}}। এরপরের জরুরি SMS ক্রেডিট থেকে কাটবে। |
| `uFullSmsTrial` | ফ্রি SMS শেষ: {{used}} / {{limit}}। এরপর জরুরি SMS, লগইন কোডও, ব্যালেন্স থেকে কাটবে; ব্যালেন্স না থাকলে যাবে না। | ফ্রি SMS শেষ: {{used}} / {{limit}}। এরপর জরুরি SMS, লগইন কোডও, ক্রেডিট থেকে কাটবে; ক্রেডিট না থাকলে যাবে না। |
| `wLowBal` | ব্যালেন্স {{amount}}। যে SMS-এর টাকা ব্যালেন্সে নেই, সেটা যায় না। | {{amount}} বাকি। যে SMS-এর ক্রেডিট নেই, সেটা যায় না। |
| `spMisBalance` | ব্যালেন্স কম ছিল, তাই নিজে থেকে ভেরিফাই হয়নি। এটার জন্য কোনো ফি কাটবে না। | ক্রেডিট কম ছিল, তাই নিজে থেকে ভেরিফাই হয়নি। এটার জন্য কোনো ফি কাটবে না। |
| `p37AoReadsD` | এই মেয়াদে {{n}}টি মেসেজ পড়া যাবে; ব্যালেন্সের আগে এগুলো খরচ হয় | এই মেয়াদে {{n}}টি মেসেজ পড়া যাবে; ক্রেডিটের আগে এগুলো খরচ হয় |
| `p37AoPaygNote` | পে-অ্যাজ-ইউ-গোতে প্রতিটি মেসেজ পড়তে ব্যালেন্স থেকে {{r}} কাটে। | *Pay-as-you-go only, dormant: left as is and removed with the PAYG clean-up* |
| `p37UReadsThen` | শেষ হলে প্রতিটি {{r}} ব্যালেন্স থেকে | শেষ হলে প্রতিটি {{r}} ক্রেডিট থেকে |
| `p37UReadsLow` | মেসেজ থেকে পড়া {{p}}%: {{d}} পর্যন্ত আর {{n}}টি বাকি। তারপর প্রতিটি {{r}} ব্যালেন্স থেকে। | মেসেজ থেকে পড়া {{p}}%: {{d}} পর্যন্ত আর {{n}}টি বাকি। তারপর প্রতিটি {{r}} ক্রেডিট থেকে। |
| `p99.added` | ব্যালেন্সে যোগ হয়েছে | ক্রেডিট যোগ হয়েছে |
| `p99.vatNoteBal` | ব্যালেন্স থেকে পেমেন্ট, তাই এখানে VAT নেই; টপ-আপের ইনভয়েসে VAT দেখানো আছে। | ক্রেডিট থেকে পেমেন্ট, তাই এখানে VAT নেই; টপ-আপের ইনভয়েসে VAT দেখানো আছে। |

**`apps/dashboard/src/i18n/locales/onboarding/bn.json`** (and `en.json`), 1 keys:

| Key | Now | Proposed |
|---|---|---|
| `csReturning` | আগের শপের ইনভয়েস আর বাকি ব্যালেন্স নতুন শপে চলে আসবে। | আগের শপের ইনভয়েস আর বাকি ক্রেডিট নতুন শপে চলে আসবে। |

**`apps/dashboard/src/i18n/locales/orders/bn.json`** (and `en.json`), 13 keys:

| Key | Now | Proposed |
|---|---|---|
| `lowBalanceT` | এই অর্ডারের ফি দেওয়ার মতো ব্যালেন্স নেই | এই অর্ডারের ফি দেওয়ার মতো ক্রেডিট নেই |
| `lowBalanceP` | অর্ডারে কোনো পরিবর্তন হয়নি। ব্যালেন্স যোগ করে আবার শিপ করুন। | অর্ডারে কোনো পরিবর্তন হয়নি। ক্রেডিট টপ-আপ করে আবার শিপ করুন। |
| `addBalance` | ব্যালেন্স যোগ করুন | ক্রেডিট টপ-আপ করুন |
| `p37RdCost` | প্রতিটি {{r}}, ব্যালেন্স থেকে; কিছু না পেলে টাকা কাটে না। | প্রতিটি {{r}}, ক্রেডিট থেকে; কিছু না পেলে কিছু কাটে না। |
| `p37RdCharged` | ব্যালেন্স থেকে {{a}} | {{a}} কাটা হয়েছে *(the credits beside it say where from)* |
| `p37RdNoBal` | ব্যালেন্সে মেসেজ পড়ার টাকা ({{r}}) নেই, প্যাকও শেষ। টপ-আপ করুন, বা 200টি মেসেজ পড়ার প্যাক নিন। | মেসেজ পড়ার ক্রেডিট ({{r}}) নেই, প্যাকও শেষ। টপ-আপ করুন, বা 200টি মেসেজ পড়ার প্যাক নিন। |
| `p37LineFrom` | ব্যালেন্স থেকে | *removed: the line shows "55 ক্রেডিট" alone, so it never reads "55 ক্রেডিট ক্রেডিট থেকে"* |
| `p37BlBalance` | ব্যালেন্সে টাকা ছিল না | ক্রেডিট ছিল না |
| `p37BlFrozen` | প্ল্যান শেষ, ব্যালেন্স ফ্রিজ | প্ল্যান শেষ, ক্রেডিট ফ্রিজ |
| `fair.emptyT` | ব্যালেন্স {{balance}}, তাই নম্বর দেখা যাচ্ছে না। | *Pay-as-you-go only, dormant: left as is and removed with the PAYG clean-up* |
| `fair.listTopB` | নম্বর দেখতে অর্ডার প্রতি {{phone}}, কনফার্মে আরও {{confirm}}। ব্যালেন্সে আছে {{balance}}। | *Pay-as-you-go only, dormant: left as is and removed with the PAYG clean-up* |
| `fair.listEmptyT` | ব্যালেন্স {{balance}}। | *Pay-as-you-go only, dormant: left as is and removed with the PAYG clean-up* |
| `fair.bookBalance` | ব্যালেন্স | *Pay-as-you-go only, dormant: left as is and removed with the PAYG clean-up* |

**`apps/dashboard/src/i18n/locales/shell/bn.json`** (and `en.json`), 5 keys:

| Key | Now | Proposed |
|---|---|---|
| `bgNot` | ব্যালেন্স পর্যাপ্ত নেই। | ক্রেডিট পর্যাপ্ত নেই। |
| `bgNeeds` | {{what}} {{need}} লাগে, ব্যালেন্সে আছে {{have}}। | {{what}} {{need}} লাগে, আছে {{have}}। |
| `seeBalance` | ব্যালেন্স দেখুন | ক্রেডিট দেখুন |
| `balance` | ব্যালেন্স | ক্রেডিট |
| `secBalance` | ব্যালেন্স | ক্রেডিট |

**`apps/dashboard/src/i18n/locales/shop/bn.json`** (and `en.json`), 2 keys:

| Key | Now | Proposed |
|---|---|---|
| `qaFeeShort` | ব্যালেন্সে আছে {{have}}, তাই আগে টপ-আপ করুন, না হলে সেভ হবে না। | আছে {{have}}, তাই আগে টপ-আপ করুন, না হলে সেভ হবে না। |
| `qaFeeOk` | এটি সেভ করলে ব্যালেন্স থেকে {{need}} কাটা হবে। ব্যালেন্সে আছে {{have}}। | এটি সেভ করলে {{need}} কাটা হবে। আছে {{have}}। *(both in credits)* |

### A.2 Dashboard keys that show a charge or top-up in taka (no "ব্যালেন্স" in them)

| File · key | Now | Proposed |
|---|---|---|
| home · `jobTopup` | {{amount}} টপ-আপ চেক হচ্ছে | ৳{{amount}} টপ-আপ ({{credits}}) চেক হচ্ছে |
| menu · `act.balance_topped_up` | {{amount}} টপ-আপ হয়েছে | {{credits}} টপ-আপ হয়েছে (৳{{amount}}) |
| menu · `p37EstOrder`, `p37EstOff`, `p37Est30` | SMS cost estimates, {{c}} in taka | {{c}} in credits |
| menu · `p37Cap80`, `p37Capped`, `p37SpendOf` | the SMS spending limit, in taka | in credits |
| menu · `p37HowCountedD`, `p37TplCost` | "{{r}} a part", "{{m}} each" | in credits: "55 ক্রেডিট" a part |
| menu · `apiNearT`, `apiSpent` | the API cost and limit, in taka | in credits |
| money · `pyFeeOrderV` | {{min}} or {{pct}}% | {{min}} in credits (2,000 ক্রেডিট) |
| money · `unitsAtRate` | {{units}} × {{rate}} | {{rate}} in credits |
| money · `p37UReadsNone` | "{{r}} a read" | in credits (50 ক্রেডিট) |
| money · `topupTitle` | টপ-আপ | ক্রেডিট টপ-আপ |
| money · `tuPending` | {{amount}} টপ-আপ চেক হচ্ছে… | ৳{{amount}} টপ-আপ ({{credits}}) চেক হচ্ছে… |
| money · `ux2.topErr` | {{min}} থেকে {{max}} টাকার মধ্যে | ৳{{min}} ({{minCredits}}) থেকে ৳{{max}} ({{maxCredits}}) |
| orders · `p37RdCostLeft_one/_other` | "then {{r}} each" | in credits |
| orders · `p37LinePlaced`, `p37LineShip`, `p37LineBook`, `p37LineCancel`, `p37LinePay` | each SMS line's cost {{c}} | in credits |
| orders · `p37FrCheckD` | a fraud check's cost {{c}} | in credits |
| shop · `qaFeeShortB` | A new product costs {{need}} | {{need}} in credits (1,000 ক্রেডিট) |
| menu · add-on and seat prices (`brBuyAgain`, `brNoAddon`, `brTrialNote`, `stAddWaysBoth`, `stAddWaysSeat`, `stWaysBoth`, `stWaysSeat`) | {{price}}/মাস | **Unchanged, taka** (prices, CR-5); paid with credits, the button shows the credits |
| menu · `pmWayAutoD`, `pmWayListenerD` | Fee {{fee}}% | **Unchanged** (a percentage) |
| home `fair*`, orders `fair.*`, shop `qsPaused`, `qsActivate` | pay-as-you-go fair use | *Dormant: left as is* |

### A.3 Server texts (emails, SMS, notices, errors)

| File | Where | Now | Proposed |
|---|---|---|---|
| `apps/server/src/common/i18n/messages.ts` | `BalanceFrozen` | ব্যালেন্স ফ্রিজ করা আছে। | ক্রেডিট ফ্রিজ করা আছে। |
| | `InsufficientBalance` | পর্যাপ্ত ব্যালেন্স নেই। | পর্যাপ্ত ক্রেডিট নেই। |
| | `PaymentClosed` | …যে টাকা পাঠিয়েছেন সেটা রাখতে টপ-আপ দিয়ে ব্যালেন্সে যোগ করুন। | …যে টাকা পাঠিয়েছেন সেটা রাখতে ক্রেডিট টপ-আপ দিয়ে যোগ করুন। |
| | `BalanceRetrieved` | ব্যালেন্স পাওয়া গেছে। | ক্রেডিট পাওয়া গেছে। |
| | `BalanceAdjusted` | ব্যালেন্স অ্যাডজাস্ট হয়েছে। | ক্রেডিট অ্যাডজাস্ট হয়েছে। |
| | `ShopCannotPayForCode` | শপের ব্যালেন্সে এই কোডের টাকা নেই। পাসওয়ার্ড দিয়ে লগইন করুন বা টপ-আপ করুন। | শপে এই কোডের ক্রেডিট নেই। পাসওয়ার্ড দিয়ে লগইন করুন বা ক্রেডিট টপ-আপ করুন। |
| | `PaymentCreditedInstead` | টাকাটা ব্যালেন্সে যোগ করা হয়েছে। | টাকাটা ক্রেডিট হিসেবে যোগ হয়েছে। |
| `apps/server/src/modules/balance/services/mail-low-balance-notifier.ts` | 3 emails (empty, low, too low to verify) | "আপনার ব্যালেন্স শেষ", "আপনার শপের ব্যালেন্স ${balanceAfter} TK, ${threshold} TK-এর কম…" | "আপনার ক্রেডিট শেষ", "আপনার শপে {{credits}} বাকি, 5,000 ক্রেডিটের কম… ক্রেডিট টপ-আপ করুন।" |
| `apps/server/src/modules/billing/services/billing-notice-words.ts` | add-on renew short, auto-buy pack, payment credited instead, add-ons not renewed, (fair-use line 260, dormant) | "${taka} TK কম আছে", "আপনার ব্যালেন্স থেকে ${price} TK দিয়ে…" | "{{credits}} কম আছে", "আপনার ক্রেডিট থেকে {{credits}} দিয়ে…"; **the renewal reminders gain the PP-16 line** |
| `apps/server/src/modules/usage/services/usage-notice-text.ts` | auto-buy pack lines | "ব্যালেন্স পর্যাপ্ত নেই", "${price} TK" | "ক্রেডিট পর্যাপ্ত নেই", in credits |
| `apps/server/src/modules/public-api/services/api-charges.ts` | API limit reached notice + email | "API খরচের লিমিট বা ব্যালেন্স শেষ (খরচ ${charged} TK, লিমিট ${cap} TK)… ব্যালেন্স টপ-আপ করুন" | "…লিমিট বা ক্রেডিট শেষ (খরচ {{credits}}, লিমিট {{credits}})… ক্রেডিট টপ-আপ করুন" |
| `packages/validators/src/common/plan-card.ts` | the plan cards' line 59 (line 83 is fair use, dormant) | SMS আর পেইড ফিচারের জন্য ব্যালেন্স টপ-আপ | SMS আর পেইড ফিচারের জন্য ক্রেডিট টপ-আপ |
| `packages/validators/src/developer-api/content.ts` · `writers.ts` | developer docs: SMS cost "শপের ব্যালেন্স থেকে কাটা হয়"; the API limit line | ব্যালেন্স | ক্রেডিট (the docs test, `developer-api-samples.spec.ts`, checks messages against `messages.ts`, so both change together) |
| The trial, renewal and read-only notices (BIL-14, TRL) | the reminder texts | — | the PP-16 / PP-17 lines and the trial lines in §7 |

### A.4 Other places the seller sees it

| Place | Now | Proposed |
|---|---|---|
| `apps/dashboard/src/shell/balance-pill.tsx` | the top-bar pill: "ব্যালেন্স দেখুন", then "৳412.50" | "ক্রেডিট দেখুন", then "41,250 ক্রেডিট" (sketch `pp99-home-pill`) |
| `apps/dashboard/src/views/settings/developers/words.ts` | "লিমিট শেষ হলে বা ব্যালেন্স খালি হলে…" | "…বা ক্রেডিট শেষ হলে…" |
| `apps/website/src/content/legal/terms/` | §3 and the lines that say "ব্যালেন্স" (23 in the Bangla version) | the new version (§11) |
| `apps/website/src/content/legal/privacy/` | "সাবস্ক্রিপশন ও ব্যালেন্সের হিসাব রাখতে" | "সাবস্ক্রিপশন ও ক্রেডিটের হিসাব রাখতে" (next version) |
| `apps/website/src/components/landing/faq.tsx` | FAQ 05 (pay-as-you-go) | §11 |
| `apps/website/src/components/developers/words.ts` | the pay-as-you-go API line | dormant; reworded with the PAYG clean-up |
| `apps/listener-android/.../values/strings.xml` | `r_balance`: "ব্যালেন্স কম, তাই স্টাফ হাতে ভেরিফাই করবে" | "ক্রেডিট কম, তাই স্টাফ হাতে ভেরিফাই করবে" (the next listener release; the old text stays true enough until then) |
| `docs/brand/lytro-seller-app.html` (the app sketch) | 53 strings with "ব্যালেন্স"; the Money tab is "ওয়ালেট" | the same swap when each app screen is built; **the tab stays "ওয়ালেট"** (question 5) |
| `apps/operator` (the console, 50 strings) | "ব্যালেন্স" | "ক্রেডিট" (question 6), plus both pots on the shop page (§10.2) |

### A.5 Code that formats a balance amount (each `money()` on a balance amount, charge or rate → the credits formatter)

`views/balance/` (balance-card, rates-card, statement, top-up-sheet, index), `views/home/now-tiles.tsx`, `shell/balance-pill.tsx`, `views/addons/` (buy-sheet, pack-sheet, addon-row, index), `views/orders/` (book-sheet, ship-sheet, read-message, order-page), `views/product/quick-add.tsx` and `more-settings.tsx`, `views/sms/` (index, sms-line), `views/usage/` (index, per-use-card, usage-parts), `views/fraud/` (fraud-card, rule), `views/plan/` (plan-page, upgrade-sheet, how-to-pay-sheet), `views/billing/` (payment-banner, payment-detail), `views/payment-methods/index.tsx`, `views/create-shop/index.tsx`, `views/unavailable/index.tsx`. `views/home/fair-use-card.tsx`, `views/plan/payg-page.tsx` and `views/orders/order-access.tsx` / `order-locked-line.tsx` are fair use, dormant.

**APPROVED by the owner 2026-12-03 ("all are ok"):** all 8 recommendations:
1. name বেসিক;
2. top-up credits may pay a bigger plan, with "প্ল্যানে দেওয়া যাবে Y ক্রেডিট পর্যন্ত" on that sheet only;
3. hold the cancel while a renewal payment is being checked;
4. upgrade proration counts only the platform-fee part;
5. the app tab stays ওয়ালেট;
6. the console says ক্রেডিট;
7. the terms + lytro.app wording approved;
8. Basic starts at 25 products, 1 seat, 250 MB (the owner can change them in the console).

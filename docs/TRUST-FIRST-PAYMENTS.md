# Trust first: a payment to Lytro turns on at once, and a check decides if it stays

**Purpose.** The owner, 2026-12-07:
- "currently i don't have automated checkout account, that's why i will rely on listener or manual verifcation, but my
  device may be offline or me that's why payment may not be imediately verified";
- "i want to allow the plan activated right after payment in case of manual payment. and after payment verfication the
  seller continue otherwse stopped the plan immediately".

Today a shop that pays Lytro waits until Lytro's phone (the listener) matches the bKash SMS, or until the owner approves
it in the console's payment queue. With the phone offline or the owner away, a seller who has paid sees nothing change
for hours. Trust first turns the plan or add-on on the moment the seller submits the TrxID. The check that follows only
confirms it. A rejection undoes it at once and puts the shop back exactly as it stood.

Status: **sketch** (this document, and the screens listed in §8). It is a small addition: the sketch and the build go in
ONE PR on `feat/trust-first-payments`, opened only after the owner approves the sketch.

## 1. Decided (the owner, 2026-12-07)

| # | Question | The owner's answer |
|---|---|---|
| TF-D1 | Which payments are trusted | Every payment kind a shop pays Lytro for: plan purchase, renewal, upgrade, add-on. Top-ups are not (TF-D4). |
| TF-D2 | A time limit if nobody checks | **No limit.** A trusted payment stays on until the listener or the owner verifies or rejects it. |
| TF-D3 | Abuse guard | **Yes.** One trusted payment at a time per shop, and a shop with an earlier rejected payment gets no trust: its payments wait for the check, as today. |
| TF-D4 | A trusted top-up rejected after it was spent | **Top-ups are not trusted** (chosen over "take back all; the balance goes below zero"). A top-up, and later the ৳99 plan's ৳49 credit (`docs/PREPAID-PLAN.md` on the `docs/prepaid-plan` branch), waits for the check exactly as today. |
| TF-D5 | Which verification ways | **Only a method on the listener or manual way** (the operator's per-method way from #337: automatic, listener, manual). A method on **automatic** verifies at once through its own checkout and never takes a trust step. When the owner switches bKash to automatic (with a trade license and Lytro's own bKash API keys), bKash payments stop being trusted by themselves; Nagad and bank transfer, still on listener or manual, keep trust first. |

My recommendations had been to leave out add-ons as well as top-ups, and a 72-hour limit; the owner chose otherwise.

## 2. The flow

```
seller pays (bKash / Nagad / bank), types the TrxID on pay.lytro.app
  │
  ├─ the method is on AUTOMATIC ─────────────► bKash's own checkout, verified at once (as today; no trust step)
  │
  ├─ a TOP-UP ───────────────────────────────► waits for the check (as today); "যাচাই হলে ব্যালেন্সে যোগ হবে"
  │
  ├─ trust not allowed (TF-04, TF-05, TF-06) ─► waits for the check (as today), with a one-line reason
  │
  └─ trusted ──► the same activation a check runs today, at once, without the invoice;
                the shop's standing before it is saved on the payment
                   │
                   ├─ the listener matches the SMS, or the owner approves ──► verified; the invoice is issued; nothing else changes
                   ├─ the listener sees a different amount or sender ──► still on; it goes to the owner's review
                   └─ the owner rejects (with a note) ──► the saved standing is put back at once; the seller is told
```

**On the payment page**, after "ভেরিফাই":
- listener way, phone online: the usual "SMS মেলানো হচ্ছে…" ring (about 10 seconds; most payments verify here, and a
  "plan on, being checked" screen would only flash). After 30 seconds without a match, the trusted screen (§8, P1) replaces
  today's "checking, past 30 s";
- listener way, phone offline, or manual way: the trusted screen at once;
- automatic way: unchanged. The page hands on to the wallet's checkout and there is no "being checked" state at all.

## 3. Every case

"Saved standing" is what the console's manual entries already save and restore (ADM-15, D8-48): the shop's plan, version,
billing term, period start and end, state, and any scheduled downgrade.

| # | Situation | Right after the TrxID | Verified later | Rejected later |
|---|---|---|---|---|
| TF-01 | A trial shop buys a plan | The plan is on now; the trial ends | Stays on; invoice issued | Back to the trial with its old end date. If that date has passed meanwhile, the lifecycle tick lapses the shop on its next run (minutes) |
| TF-02 | Renewal while the plan still runs | The period is extended now | Stays extended | The old end date comes back. If it has passed, the shop lapses on the tick's next run |
| TF-03 | A lapsed (grace, read-only or locked) shop pays | Active now | Stays active | Back to the same lifecycle state and day count, as if the payment never came |
| TF-04 | Another trusted payment of this shop is still unchecked | **Not trusted.** Waits for the check, as today. The page says why (§8, P4) | Turns on then | Nothing was on |
| TF-05 | The shop had a payment rejected before | **Not trusted.** Waits for the check. The page says why (§8, P5) | Turns on then | Nothing was on |
| TF-06 | The seller typed a smaller amount than the price | **Not trusted** (it lands in review at once, BIL-06, as today) | The owner approves, or credits it to the balance | Nothing was on |
| TF-07 | Upgrade | The bigger plan now, with today's credit for the time left | Stays | Back to the old plan, version, term and period |
| TF-08 | Add-on bought on its own | On now, to the end of the paid period (PLN-14) | Stays; invoice issued | Off at once; its limit or feature is gone again |
| TF-09 | Add-ons carried with a plan payment | On with the plan | Stay | Undone with the plan (`renewals.undoFor`) |
| TF-10 | The listener sees less money, or another sender | Stays on; the payment moves to review | The owner approves: stays | The owner rejects: off at once · The owner credits it to the balance instead: off at once, and what arrived goes to the balance |
| TF-11 | Nobody checks for a long time | Stays on (TF-D2: no limit) | — | — |
| TF-12 | The seller used more than the old plan allows while it was on | — | — | Nothing is deleted. The same rules apply as when a plan ends today (over-limit items stay; adding more is refused) |
| TF-13 | A downgrade was scheduled before the renewal | The renewal clears it, as today | Stays cleared | The scheduled downgrade comes back with its date |
| TF-14 | The same TrxID used twice | Refused, as today (BIL-07) | — | — |
| TF-15 | A top-up | **Not trusted** (TF-D4). The balance grows only after the check | Credited | Nothing was added |
| TF-16 | A method on automatic (bKash after the owner switches it) | Verified at once by the wallet's checkout, as today. **No trust step** | — | — |
| TF-17 | The SMS reached Lytro's phone before the seller typed the TrxID | Verified at once, as today. No trust step | — | — |
| TF-18 | A shop whose deletion has begun (LIF-19) | **Not trusted**; a payment never brings it back | Its money goes to the balance, as today | — |
| TF-19 | A suspended shop | Trusted like any other; the suspension stays (a payment never lifts it) | Stays suspended | Back as it stood, still suspended |
| TF-20 | The plan moved on before the rejection (another verified payment, an extension, a downgrade) | — | — | The newer standing is kept and only this payment's own part is taken back: the console shows what will change before the owner confirms (see §6) |
| TF-21 | The console switch is turned off | Payments submitted after it wait for the check | — | Payments already trusted stay trusted until decided |
| TF-22 | The owner approves a trusted payment twice | — | No second effect (approve is already once-only) | — |

## 4. What the seller sees

| Where | Trusted, being checked | Verified | Rejected |
|---|---|---|---|
| Payment page | P1, P2 (§8) | Today's "পেমেন্ট হয়েছে" | P6 |
| Back in the dashboard (toast) | "প্ল্যান চালু হয়েছে। পেমেন্ট চেক হচ্ছে।" | — | — |
| Billing (list chip, detail) | **চালু · চেক হচ্ছে**; the detail says it is on and what happens if no money is found | Today's **পেইড** with the invoice | Today's **রিজেক্টেড**, with "যা চালু হয়েছিল তা বন্ধ হয়েছে" |
| Plan / Add-ons | A blue line: on, being checked | Nothing extra | A red banner with the owner's note and **আবার পেমেন্ট করুন** |
| Home | Nothing (no action is needed) | Nothing | The red row in Home's queue (BIL-19), worded for what stopped |
| Notification (bell, and push once the app has it) | — | "৳449 পেমেন্ট কনফার্ম হয়েছে। Starter চালু থাকছে।" | "৳449 পেমেন্ট পাওয়া যায়নি। প্ল্যান আগের মতো হয়ে গেছে।" |

Billing's existing chip says **চেক হচ্ছে**, so the trusted one adds **চালু** in front of it rather than a new word
(যাচাই হচ্ছে in the chat was the same idea).

The rejected notice is new: today a rejection reaches the seller only through Home, Billing and Plan. No SMS is added
(the owner's SMS rule: only the new-order SMS is on).

## 5. What the owner sees in the console

- **Payment queue:** a trusted payment's status chip reads **চালু · যাচাই বাকি** (On · not checked yet) instead of
  Pending; a new figure "চালু করা আছে" counts them; a chip filters to them.
- **Approve:** "Already on since …; approving marks it verified and issues the invoice. Nothing else changes."
- **Reject:** a warning naming exactly what stops, per kind (§8, O3 to O6), above the note the seller will read.
- **Credit to balance instead** (BIL-06): the same warning, plus "what arrived goes to the balance".
- **Settings:** a switch **আগে চালু, পরে যাচাই** (Turn on first, check after), on by default, described as
  "শুধু লিসেনার আর ম্যানুয়াল যাচাইয়ের পেমেন্টে প্রযোজ্য। টপ-আপ সবসময় যাচাইয়ের পরে যোগ হয়।"

## 6. What the code has today, and what the build needs

Read on `origin/main` ea8deac8 (2026-12-03).

**Already there:**
- `PaymentQueueService.verifyWithin` is the one place a check turns things on: plan purchase and renewal
  (`purchase.activate`), upgrade (`upgrade.activate`), add-on (`addons.activate`), top-up (`topUps.creditWithin`). The
  listener (`LytroReceipts`), the gateway (`lytro-checkouts`) and the console's Approve all call it.
- Manual entries (ADM-15) already save the shop's standing before a payment (`beforeOf`: `planStanding` plus the scheduled
  downgrade) and put it back (`undoPlan`: `renewals.undoFor`, `tenants.restorePlanStanding`, `downgrade.restoreWithin`,
  and a credit note for the invoice). Trust first reuses `beforeOf`/`undoPlan`'s steps, not a second copy.
- `PlanPaymentsService.reject` already cancels the add-ons a payment carried (`renewals.cancelFor`).

**Needs building:**
1. **Activate without the invoice.** Every activation issues its invoice now (Mushak-6.3, Slice 9.9). A trusted payment
   must issue it only when verified: a rejected one would otherwise need a credit note for money that never came, and VAT
   records for it. So activation is split: "turn on" at the trust step, "invoice" at the check. Approving a payment that
   was never trusted still does both, as today.
2. **Undo a standalone add-on.** Manual entries never covered add-on payments, so there is no undo for
   `addons.activate`. It needs one: the add-on purchase goes back to unpaid and its limit or feature goes off.
3. **An add-on the shop can't take any more** (its period ended, the limit became unlimited): `addons.activate` puts the
   money on the balance instead. At the trust step that would be an unchecked top-up, so such a payment is **not trusted**;
   it waits for the check, as today.
4. **TF-20 (the plan moved on).** Manual entries refuse a reversal once the plan moved on (`ManualEntryPlanMovedOn`). A
   rejection can't be refused: the money never came. Inside trust first, the one-trusted-at-a-time rule (TF-04) means
   only a renewal or upgrade from the balance, an operator extension or a downgrade can move the plan meanwhile. The
   build takes back this payment's own days and plan change and keeps the rest; the reject panel shows the result before
   the owner confirms.
5. **The listener's later match** must only mark a trusted payment verified and issue its invoice, never activate twice.
6. **Notifications:** new bell lines (and push, through SA.1's server push) for verified and rejected.

**Data (migration 0167 or later, expand-only):**
- `control.plan_payments.trusted_at` (timestamptz, null): when it was turned on before its check.
- `control.plan_payments.trusted_before` (jsonb, null): the saved standing, the same shape as a manual entry's `before`.
- A platform setting `trust_first_payments` (boolean, true).
- No new payment status: a trusted payment is `pending` or `needs_review` with `trusted_at` set. No new enum values.

**Rollback trap:** the previous release doesn't know `trusted_at`. If production rolls back while a payment is trusted,
the old release's Approve would activate it a second time (a renewal would add its months twice). The build's
previous-release check must cover this; in practice, don't approve trusted payments during a rollback.

**Balance below zero (checked for TF-D4):** the balance ledger has a floor at spend time (0055 guards, BAL-07/08/10), and
`balance.takeBack` is used only by manual-entry reversals. With top-ups not trusted, nothing here changes.

## 7. Open questions (my reading in brackets)

1. **Which rejections take trust away (TF-05)?** [Any rejected payment from the day this ships, of any kind, including
   a top-up. Rejections before it don't count, so no shop starts out distrusted.]
2. **A way to give trust back?** [Yes: a "trust again" button on the console's shop page, for a seller whose rejection
   was a typing mistake. Not drawn yet.]
3. **The verified notification:** worth sending, or noise? [Send it: it tells the seller their payment really arrived,
   and they paid with no proof in hand.]
4. **TF-06:** a seller who typed a smaller amount gets no trust. [Agree: they told us they paid less.]

## 8. Screens (sketch)

PNGs in `Desktop/Lytro screenshots/trust-first/`: every screen in Bangla, and a few in English. The dashboard's embedded copy
of the payment page (`id="paytpl"`, used by Part 38's `pay-*` screens) is kept identical to the page, these screens included.
A trusted payment's page keeps "TrxID ভুল দিয়েছেন? বদলান" (PAY-21's TrxID change): a corrected TrxID keeps it on.
The dashboard's sample is a trial shop (16 Nov trial end) buying its first Starter month on 20 Oct, paid by Nagad. The prototypes are `docs/brand/lytro-payment-page.html` (open with
`?payee=lytro`), `lytro-dashboard.html` and `lytro-operator.html`, each with a "Trust first (sketch 2026-12-07)" group.

| # | Screen | Prototype id |
|---|---|---|
| P1 | Payment page · a plan: on, being checked | `tf-plan` |
| P2 | Payment page · an add-on: on, being checked | `tf-addon` |
| P3 | Payment page · a top-up: not trusted. Today's "Lytro will check" screen only says the dashboard will show it, so the line "যাচাই হলে ব্যালেন্সে যোগ হবে" is new | `tf-topup` |
| P4 | Payment page · not trusted: another payment still being checked | `tf-wait-open` |
| P5 | Payment page · not trusted: an earlier payment was rejected | `tf-wait-rejected` |
| P6 | Payment page · a trusted plan rejected | `tf-rejected` |
| D1 | Dashboard · back from the page (toast) | `tf-return` |
| D2 | Billing · the trusted payment (chip, detail, history) | `tf-billing` |
| D3 | Plan · on, being checked | `tf-plan-on` |
| D4 | Add-ons · on, being checked | `tf-addons-on` |
| D5 | Home · a trusted plan rejected (the queue row) | `tf-home-rejected` |
| D6 | Plan · rejected banner: back as it was | `tf-plan-rejected` |
| D7 | Add-ons · rejected banner: off again | `tf-addons-rejected` |
| D8 | Billing · rejected detail | `tf-billing-rejected` |
| D9 | Notifications · verified and rejected | `tf-bell` |
| O1 | Console · payment queue with trusted payments | `tf-queue` |
| O2 | Console · approve a trusted payment | `tf-approve` |
| O3 | Console · reject: a trial shop's first plan | `tf-reject-purchase` |
| O4 | Console · reject: a renewal | `tf-reject-renewal` |
| O5 | Console · reject: an upgrade | `tf-reject-upgrade` |
| O6 | Console · reject: an add-on | `tf-reject-addon` |
| O7 | Console · settings: the switch (drawn first in the first group; the build may put it with the online-payment settings) | `tf-settings` |


# The credit icon (sketch)

**Status:** built. The owner chose A, the Lytro coin, on 2026-12-11 (#494), then **B, two coins**, on 2026-12-12 ("use two
coin icon as credit"); B is built in the seller app and the dashboard (the plan-pill PR). Screenshots of both options are in
`Desktop/Lytro screenshots/credit-icon/`; the prototype group is "Credit icon" (`ci-*`) in `docs/brand/lytro-dashboard.html`,
and the built screens compare with its `ci-*-b`.

**The ask:** the owner wrote "can you sketch the credit icon you proposed earlier". That came after they showed Bonik AI's web
app: an always-visible top-bar pill reading "ক্রেডিট ৬৯৭" with a coins icon, and a "ক্রেডিট" menu row with the same icon.

## 1. What is built today (main, after #479)

- **A credit pill already sits in the top bar** (`apps/dashboard/src/shell/balance-pill.tsx`, the sketch's `bb-*`, the
  owner 2026-11-19).
  - It works the way bKash shows a balance: hidden behind **"ক্রেডিট দেখুন"**, and a tap shows the number for 5
    seconds; tapping the number opens the credit page.
  - On a computer it sits beside the bell; on a phone it sits under the shop's name.
  - It turns **amber when credits are low and red at 0**. There is no word for it: the owner said "just only the
    balance, no comment such as kom, beshi".
  - Its badge is a round teal circle with **"ক"** ("C" in English).
- **No other credit number has an icon:** not the Home tile, the credit page, the history, the add-on and pack buttons
  ("কিনুন · 9,900 ক্রেডিট"), the top-up choices or the section row.
- **The seller app has no credit pill.** Its ওয়ালেট tab shows the credits.

## 2. The two options

| | A, the Lytro coin (recommended) | B, generic coins |
|---|---|---|
| Look | An amber coin (accent-500 `#F2A516`, accent-700 rim) carrying the Lytro mark (the L with a tick) in brand-900 | Two stacked coins as an outline, in the text colour (Lucide style) |
| File | `docs/brand/lytro-credit-coin.svg`, plus a one-colour form `lytro-credit-coin-mono.svg` | `docs/brand/lytro-credit-coins.svg` |
| Why | Lytro's own, and can't be mistaken for taka (৳) or for Bonik's coins. Reads at 16 px. Keeps its amber in every state | Instantly understood, but generic: the same icon Bonik uses |
| States | Full colour on any background. The mono form is for a place that needs the text colour | Takes the text colour: amber when low, red at 0, white on a teal button |

The icon board (`01-icon-board.png`) shows both at 16, 20, 24, 32 and 48 px on light and dark backgrounds, next to
today's "ক" badge.

## 3. Where the icon goes (each drawn with A and with B)

The rule: **the icon goes before a credit NUMBER. Sentences keep the word "ক্রেডিট".** Money paid from outside
(plan, add-on and seat prices, top-up taka) stays in taka, as CR-5 says.

| # | Place | Today | With the icon | Picture |
|---|---|---|---|---|
| 1 | Top bar, computer (beside the bell) | [ক] ক্রেডিট দেখুন → 11,795 [ক] | [icon] ক্রেডিট দেখুন → 11,795 [icon] | 02 |
| 2 | Top bar, phone (under the shop name) | the same, smaller | the same, smaller | 03 |
| 3 | Section row: the computer's list, the phone's chip | ক্রেডিট | [icon] ক্রেডিট (optional: no other section has an icon) | 04 |
| 4 | Home, the credits tile | 11,795 | [icon] 11,795 | 05 |
| 5 | Credit page, the total | 11,795 ক্রেডিট | [icon] 11,795 ক্রেডিট | 06 |
| 6 | Add-on / pack buy button | কিনুন · 9,900 ক্রেডিট | কিনুন · [icon] 9,900 | 07 |
| 7 | Top-up choices | ৳50 / 5,000 | ৳50 / [icon] 5,000 | 08 |
| 8 | History lines | −2,000 | −[icon] 2,000 | 09 |
| 9 | Seller app header | (no pill) | [icon] ক্রেডিট দেখুন, at the right of the hero beside the month's sales (the shop row has no room) | 10 |

**Unchanged:** "আছে 11,795 ক্রেডিট" on the sheets, the rates ("55 ক্রেডিট"), banners, emails and SMS, the lytro.app
cards ("প্রতি মাসে ৫,০০০ ক্রেডিট পাবেন"). These are all sentences, so they keep the word.

## 4. States of the top-bar pill

| State | Shown | Colour |
|---|---|---|
| Normal, hidden | [icon] ক্রেডিট দেখুন | surface, line border |
| Normal, shown (5 s) | 11,795 [icon] | the same |
| Low | 120 [icon] | amber (warning-soft). **The threshold is open:** today's BAL-13 line is 5,000 credits, which is Basic's whole month, so I suggest 2,000 (one minimum order fee) |
| Used up | 0 [icon] | red (danger-soft) |
| Loading | no pill (as built: it waits for Home's read) | — |

**Not drawn:** the parent's brief asked for the word "কম" on the low pill. I kept the built rule, colour only, because the
owner decided it on 2026-11-19. Say if that should change.

## 5. Building it (after the pick)

- **Web dashboard:** one icon component (`CreditIcon`), used by `balance-pill.tsx` in place of the "ক" badge, and by the
  credits formatter's number-only spots: the Home tile, the credit page total, history amounts, the add-on/pack buttons
  and the top-up choices. Labels and sentences are untouched.
- **Seller app:** the same SVG in `apps/seller-app`, a pill in the Home hero (tap: 5 seconds, then the ওয়ালেট tab), and
  the same number-only spots. That's the app session's PR.
- **Console:** keeps "cr" text. It is operator-only and has no need for the icon.
- One small PR each, with compare pairs against these screens.

## 6. Open questions (my recommendation first)

1. **Which icon?** A, the Lytro coin. It's ours, it's distinct from ৳, and it's distinct from Bonik.
2. **The low threshold for the amber pill.** 2,000 credits (one minimum order fee) instead of 5,000.
3. **Do sentences keep the word "ক্রেডিট"?** Yes. The icon goes only before numbers.
4. **The section row icon (#3).** Skip it: no other section has an icon. The pill and the page carry the icon.
5. **The app pill's place.** At the right of the hero, level with the month's sales, as drawn.

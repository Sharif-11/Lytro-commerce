# Seller app design: an Android app, not a shrunk website

**Status:** two directions drawn for the owner's pick, 2026-12-03. Sketch: `docs/brand/lytro-seller-app-v2.html` (17
screens). Pictures: `Desktop/Lytro screenshots/seller-app-v2/` (A-01…A-06, B-01…B-06, S-01…S-05).

**Why:** the owner, 2026-12-03: "i think the screen is exactly same as browser app. it does not give us any android app
like feeling and we add or update many things now. you should design android app with different but professional look,
like a senior ui/ux developer". The first sketch (`lytro-seller-app.html`, 325 screens, PR #435) put the web dashboard's
cards inside a phone frame. It stays as the record of *what* each screen holds (SELLER-APP-PLAN.md's parity list). This
document decides *how* the app looks and behaves.

**Next, after the pick:** every Wave 0 and Wave 1 screen is redrawn in the chosen direction, then Waves 2 to 4. The 325-screen
inventory stays the checklist; nothing is dropped, only redrawn.

---

## 1. Principles

1. **It must feel like Android.**
   - Edge to edge: the app draws under the status bar and the gesture bar.
   - The system back gesture always does the expected thing: close the sheet, then the screen, then leave.
   - Material 3 parts sellers already know from Gmail, WhatsApp and bKash: a bottom navigation bar with a pill, a
     floating "নতুন অর্ডার" button, bottom sheets instead of pop-up boxes, chips instead of drop-downs, a snackbar with
     "আনডু" instead of "Are you sure?".
2. **One hand, thumb first.**
   - Everything frequent sits in the lower half: the navigation bar, the FAB, sheet buttons and the order page's
     action bar.
   - Top-bar icons hold only what's rare (search, Lytro chat, the bell).
   - Touch targets are at least 48dp.
3. **Speed for inbox sellers.** The app's job is to make each Messenger order faster than writing it in a notebook:
   - a new order in one sheet (name, phone, ONE address box, product, total);
   - swipe an order to confirm, swipe the other way to call;
   - confirm from the order page in one tap; confirm and book the courier in one more.
4. **Photos carry the meaning.** Every order row, card and notification shows the photo of what was ordered (SA-29,
   SA-31). Sellers recognise products by picture faster than by name.
5. **Bangla first, readable at arm's length.**
   - Bangla body text is 15–16sp with a 1.45 line height. Bangla glyphs need more height than Latin.
   - Numbers use Roboto digits, tabular, so money columns line up and big figures read at a glance.
   - Labels follow the style guide: transliterated words (কনফার্ম, শিপ, ডেলিভার্ড, সেভ, সিলেক্ট, ইমপোর্ট, ফুল), the brand
     as লিট্রো, and phone numbers with digits together (01711234567).
6. **Calm by default, loud only for money.** Colour marks status; the only loud elements are a new order, money waiting,
   and a problem.

## 2. The two directions

Both use the same screens, components and behaviour. They differ in mood: colour, weight and how much brand the seller
sees.

### Direction A: "Material You, calm"
- A light tonal surface built from brand teal (Material 3's tonal palette), quiet like Google's own apps.
- The shop's name and balance sit in a plain top app bar. Today's work is one tonal list; big plain numbers below.
- The FAB is tonal (primary container). Status lives in small tonal chips.
- **Strengths:**
  - the most "native" of the two;
  - scales to hundreds of screens without fatigue;
  - honours the user's dark mode and dynamic colour later;
  - easiest to build with Material 3 components.
- **Risk:** it can look plain in a pitch next to bright local apps.

### Direction B: "Bold branded"
- A teal gradient header on Home, Orders and the order page carries the day's sales or the COD amount in big white
  numbers.
- White cards with soft elevation; quick-action tiles; colour tiles for today's work.
- An amber FAB and amber primary actions ("কনফার্ম ও বুক").
- **Strengths:**
  - memorable and confident;
  - the money moment (today's sales, the COD to collect) is the hero;
  - feels close to the local fintech and commerce apps sellers use daily, without copying any.
- **Risk:**
  - heavier;
  - the header costs vertical space on small phones;
  - amber plus teal needs discipline, so it isn't used for anything else.

### My recommendation
**B for the four money and decision screens (Home, the order page, the new order's total, the order list header), built
on A's components and A's calm for everything else.** Concretely, choose **B** as the direction, but with these rules:
- **The header is limited to Home, Orders and the order page.** Every other screen uses A's plain top app bar.
- **Amber only on the one primary action per screen**, plus the new-order banner.
- **Tonal chips and lists come from A**, for status, settings and long lists.

The reasons:
- The pitch is "more orders, faster". B shows the money and the next action first, which is what a seller opens the
  app for, and it looks like a product worth paying for.
- A's calm everywhere else keeps 325 screens consistent and cheap to build.
- Both run on the same Material 3 components, so the choice is mostly tokens.

If the owner prefers one pure direction, choose **A** for long-term consistency or **B** for impact.

## 3. Design tokens

Tokens are the same names in both directions, with different values. Muted text never goes lighter than the neutral-700
equivalent (on-surface-variant #3a4644 in A, #384543 in B), per the contrast rule.

| Role | A: Material You calm | B: Bold branded |
|---|---|---|
| primary | #006b63 | #0e7d74 (brand #17a89e for gradients, deep #0a5953) |
| on-primary | #ffffff | #ffffff |
| primary-container / on | #a6f2e6 / #00201d | #d3f2ee / #043b36 |
| secondary-container / on (chips, nav pill) | #cde8e3 / #06201c | #d3f2ee / #043b36 |
| tertiary-container (new order, money waiting) | #ffdfa6 / #261900 | #ffefcc / #3d2900 |
| accent (one primary action, FAB) | — (FAB uses primary-container) | #f2a516 with ink #10201f |
| surface / lowest / low / container | #f4fbf9 / #fff / #eef5f3 / #e8efed | #eef3f2 / #fff / #f6f9f8 / #e6eceb |
| on-surface / on-surface-variant | #161d1c / #3a4644 | #10201f / #384543 |
| outline / outline-variant | #6a7875 / #bcc9c5 | #667573 / #c5d0ce |
| error | #ba1a1a | #ba1a1a |

**Status colours (both):**

| Status | Background / text |
|---|---|
| কনফার্ম বাকি | #ffefcc / #5a3c00 |
| শিপ বাকি / কনফার্মড | #d3f2ee / #043f3a |
| পথে | #dde8ff / #0b3a7a |
| ডেলিভার্ড | #dcf2dc / #14521a |
| বাতিল | #ececec / #3d3d3d |

Status is never colour alone: every chip carries its word.

**Type scale** (sp; Bangla uses Hind Siliguri, Latin and digits Roboto):

| Style | Size / line height | Used for |
|---|---|---|
| Display | 40–44 / 1.15, weight 700 (B) or 500 (A) | today's sales, COD, product price entry |
| Headline | 22 / 28 | screen titles |
| Title | 16–17 / 1.35, weight 600–700 | card titles, names |
| Body | 15–16 / 1.45 | lists, fields |
| Label | 13–14 / 1.3, weight 500–600 | chips, buttons, nav |
| Caption | 12–12.5 / 1.4 | hints, time ago |

**Spacing:** 4dp grid; screen margin 16dp; card padding 12–16dp; list row height at least 56dp (72–88dp with a photo).

**Radii:**

| Element | A | B |
|---|---|---|
| Chips | 8 | 8 |
| Cards | 16 | 20 |
| Sheets | 28 (top) | 28 (top) |
| FAB | 16 | 16 |
| Buttons | 24 (full) | 24 (full) |
| Product photos | 12–16 | 12–16 |

**Elevation:**
- **A:** tonal (surface containers), with shadow only on the FAB, sheets and the snackbar.
- **B:** a soft card shadow (0 1 2 and 0 4 14, ink at 6%).

## 4. Components (both directions)

| Component | Behaviour |
|---|---|
| Top app bar | Small (64dp) on lists; collapses on scroll. B's branded header shrinks into a small teal bar on scroll. |
| Navigation bar | 5 places: হোম, অর্ডার, প্রোডাক্ট, ওয়ালেট, মেনু. Pill on the current one; red count badge on অর্ডার (orders to confirm); amber dot on মেনু for something new. |
| Extended FAB | "নতুন অর্ডার" on Home (A) and Orders (both). It shrinks to an icon while scrolling and moves up above a snackbar. |
| Bottom sheet | Every create, pick and confirm action: new order, size picker, courier choice, disconnect. Drag handle; back gesture closes it. |
| Chips | Filters (orders), sizes (product), categories (product picker). |
| List row with photo | 56–64dp photo, name + amount, a supporting line, a status chip and the time. |
| Swipe actions | Orders: swipe right = কনফার্ম (teal), swipe left = কল (blue). A snackbar with "আনডু" for 5 seconds; no confirm dialog. |
| Pull to refresh | Orders, payments, Home. |
| Snackbar | Results and undo. Errors that need action stay as banners. |
| Text field | Outlined; the label floats; helper text below; phone fields keep digits together with a contacts button. |
| Number pad | B's price entry: big Roboto digits with the system keyboard's number layout. A uses the number keyboard in a normal field. |
| Notification | A big picture of the ordered item plus "কল করুন" and "খুলুন" actions (SA-31). The Lytro support chat is MessagingStyle with "উত্তর দিন". Payments are a plain line. |

## 5. Motion

- Standard Material easing: emphasized-decelerate for entering, 250–300ms; sheets slide up at 300ms; exits at 200ms.
- Container transform from an order row into its page, so the photo stays in place.
- Swipe actions follow the finger, with haptic feedback at the commit threshold.
- The new-order banner slides down once and doesn't loop. Nothing bounces or pulses for attention, except the
  notification's own sound.

## 6. Accessibility

- Contrast: body and muted text at least 4.5:1 on their surface. Big numbers and white-on-teal header text are checked
  against the darkest gradient stop.
- Font scaling up to 130% without clipping: rows grow, chips wrap to two lines rather than truncating Bangla.
- Every icon button has a Bangla label for TalkBack ("কল করুন", "WhatsApp-এ মেসেজ দিন"). Status is never colour-only.
- Swipe actions also exist as buttons (the order page and the row's long-press menu), so nothing needs a gesture.

## 7. How web screens become app patterns

| Web dashboard | App |
|---|---|
| Side menu / Menu page | Bottom navigation (5) + মেনু tab for everything else |
| Modal dialogs (confirm, pick) | Bottom sheets; destructive confirms use a snackbar with আনডু where reversible |
| Drop-downs | Chips (few options) or a searchable sheet (many) |
| Tables (orders, payments) | Lists with a photo, status chip and swipe actions |
| "Save" buttons at the end of long forms | A sticky bottom button bar; the first field is focused, with the right keyboard (numbers for price and phone) |
| Toasts | Snackbars |
| Browser alerts and the bell | Android notifications with actions + an in-app bell |
| Floating live-chat button (web) | **A chat icon in the top app bar with a badge**, plus a MessagingStyle notification when Lytro replies. In the app the corner belongs to the FAB, so a floating chat button would collide. |
| Product photo upload | Camera first, with gallery and "Share to Lytro" from any app (S-05) |

## 8. What changed since the first sketch (24 Nov), and where it lands

| Since 24 Nov | Where it lands in the app |
|---|---|
| New-order SMS on by default + phone push (SA.1, live) | The notification (A-06, B-06) with the item's photo and Call/Open |
| Live chat with Lytro (#456) | The top-bar chat icon with a badge (A-01, B-01); Lytro's replies as notifications (B-06) |
| Tutorials (#457) | A "ভিডিও দেখে শিখুন" row on Home and inside each screen's help (redrawn next pass) |
| Facebook connect (building) | A Home card (B-01) and Settings → Facebook ও Meta |
| AI import from the Facebook page (planned) | "Facebook পেজ থেকে ইমপোর্ট · শিগগিরই" on add product (B-05) |
| Every photo is a design; short product form; stock untracked unless given | Add product (A-05, B-05): photos become designs; only the price is required; stock under "আরও সেটিংস" |
| Orders beyond stock | The order page's item note "স্টকে নেই, শিপের আগে স্টক যোগ করুন" (A-03, B-03) |
| Address-only orders (#460) | New order: ONE address box (A-04) |
| Operator-created shops' first sign-in, sample products | Wave 0 and Home's empty state, redrawn next pass |
| Real-buyer signals, Pixel on every page | No app screen; a Facebook connect status row later |
| Wording: ফুল, ইমপোর্ট, লিট্রো, digits together | Throughout |

## 9. Android extras (style board)

| Extra | What it is |
|---|---|
| **S-01 app icon** | Adaptive: teal background with the white লিট্রো mark, safe inside every mask. Themed monochrome for Android 13+. A white notification glyph. The name stays "Lytro" (SA-27). |
| **S-02 splash** | Android 12+ splash: the mark on teal, with a "লিট্রো" line under it. |
| **S-03 widgets** | A 4×2 widget (today's orders, to confirm, to ship, plus নতুন অর্ডার / প্রোডাক্ট) and a 2×1 widget (today's sales). |
| **S-04 shortcuts** | Long-press the icon for নতুন অর্ডার, প্রোডাক্ট যোগ, অর্ডার খুঁজুন and শপের লিংক শেয়ার. |
| **S-05 Share to Lytro** | From the gallery (or Facebook's save), share photos to "Lytro: নতুন প্রোডাক্ট". Add product opens with the photos as designs. |

**Build notes for later, not for this sketch:**
- Expo + React Native (SA-1).
- Material 3 components come from React Native Paper (MD3) or our own on its tokens.
- Bottom sheets: @gorhom/bottom-sheet. Swipe rows: react-native-gesture-handler.
- Notification image and actions: FCM's notification image + expo-notifications categories.
- Widgets and the share target need small native modules or config plugins. Plan them for Wave 2, not Wave 1.

## 10. For the owner

**Pick one:**
- **A**;
- **B**;
- **B with A's calm (recommended)**: the branded header only on Home, Orders and the order page.

After the pick, every Wave 0 and Wave 1 screen is redrawn in that direction, in the same file.

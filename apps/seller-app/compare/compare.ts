/**
 * The seller app's screens beside the approved sketch (docs/brand/lytro-seller-app-v2.html), at the same size, failing
 * on real drift. Run on a computer with an Android emulator or phone attached (adb), from apps/seller-app:
 *
 *   node compare/compare.ts sketch          the reference images, drawn from the sketch (compare/sketch/*.png, kept)
 *   node compare/compare.ts app [out-dir]   the app's screens from a preview build, each laid beside its reference
 *   node compare/compare.ts app <out-dir> --saved   the same, judging the app's screenshots already in out-dir
 *   ... --only=D-19,D-23                    just those screens (and `sketch D-19 D-23` draws just those)
 *
 * The app must be a preview build (LYTRO_PREVIEW=1, CI's `seller-app-preview-apk`): `lytro://preview/<id>` opens one
 * screen with the sketch's own sample values. The phone is set to the sketch's 360 x 800 dp (1080 x 2400 at density
 * 480). The sketch's status bar is 32dp and Android's is its own height, so each screen is compared from the top of
 * its content down, and Android's own bars (and, on O-02, the keyboard the sketch draws) are left out.
 *
 * Text is drawn by Chrome in the sketch and by Android in the app, so single pixels at the edges of letters differ.
 * Both sides are taken to 1 dp per pixel and a pixel counts as drift only when no pixel within 1 dp on the other side
 * matches it. A screen fails when more than DRIFT_LIMIT of its pixels drift, or when drift crowds into one place: more
 * than WINDOW_LIMIT of any WINDOW_DP square (a missing word, a moved icon). Out-of-place blocks, a wrong colour, a
 * missing or extra word all fail; a letter's anti-aliasing, scattered thinly, does not.
 */
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { argv, env, exit } from 'node:process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { chromium, type Page } from '@playwright/test';
import { e2Edit } from './e2-edits.ts';
import {
  e1Catalogue,
  e1Couriers,
  e1Links,
  e1Menu,
  e1Pay,
  e1Profile,
  e1Sms,
  e1Team,
} from './e1-edits.ts';
import { printEdit } from './print-edits.ts';
import { slEdit } from './sl-edits.ts';

interface Screen {
  /** The sketch's id, also the preview link's: lytro://preview/<id>. */
  id: string;
  title: string;
  /** Laid out from the top of the screen (the splash), not from under the status bar. */
  fullBleed?: boolean;
  /** How much of the content to compare, in dp, when the sketch draws something the app doesn't (the keyboard). */
  contentDp?: number;
  /**
   * What sits at the foot of the screen (a foot bar, a FAB, the camera's panel): `dp` of it, standing `aboveDp` over
   * Android's navigation bar (the tab bar, on a tab). A phone's status and navigation bars differ from the sketch's 32 and
   * 20 dp, so the foot is compared aligned to the bottom, the rest aligned to the top.
   */
  foot?: { dp: number; aboveDp?: number };
  /** A change made to the sketch's screen before it is drawn, for what the build leaves out on purpose (runs in the page). */
  edit?: ((id: string) => void) | readonly ((id: string) => void)[];
  /**
   * B2: bands of the sketch (dp from the phone's top), each laid beside the app where it is anchored: `top` under the
   * status bar (the page), `bottom` over the gesture bar (a sheet, the foot), `middle` where it is on the whole screen
   * (a dialog). Android's status bar is taller than the sketch's 32dp, so one alignment can't hold for a sheet and the
   * page under it at once. Without bands the screen is one band from the top.
   */
  bands?: readonly { from: number; to: number; anchor: 'top' | 'middle' | 'bottom' }[];
}

const SCALE = 3;
const WIDTH = 360;
const HEIGHT = 800;
const SKETCH_STATUS_DP = 32;
const SKETCH_GESTURE_DP = 20;

/**
 * B2: a sheet or dialog over the order page. Its photos are grey tiles; over C-18 and C-20 the customer card shows "এই
 * নম্বর চেক করুন", as an order not yet checked does, in place of the delivery record the sketch draws there (the page's
 * own sample). The header's print stays: label printing is native (C-23). Runs in the page.
 */
function overOrder(id: string): void {
  const phone = document.querySelector(`.device[data-id="${id}"] .phone`);
  for (const photo of Array.from(phone?.querySelectorAll<HTMLElement>('.ph') ?? []))
    photo.style.background = '#e8efed';
  const record = Array.from(phone?.querySelectorAll<HTMLElement>('div') ?? []).find(
    (box) =>
      box.style.background === 'rgb(238, 248, 241)' && box.textContent.includes('ডেলিভারি রেকর্ড'),
  );
  if (record) {
    // The sketch's own unchecked card (its custCard), from the page's script.
    // eslint-disable-next-line @typescript-eslint/no-implied-eval
    const card = (new Function('return custCard(false)') as () => string)();
    const holder = document.createElement('div');
    holder.innerHTML = card;
    const plain = holder.firstElementChild?.lastElementChild;
    if (plain) record.replaceWith(plain);
  }
}

/**
 * Where two alignments meet, the page's edge sits up to 16dp apart (Android's status bar is 12dp taller, its gesture bar
 * 4dp shorter than the sketch's): a seam that wide is left out between two bands.
 */
const SEAM_DP = 16;

/** A bottom sheet from `top` (dp, as the sketch draws it): the page above from the top, the sheet from the bottom. */
function sheetAt(top: number): Screen['bands'] {
  return [
    { from: SKETCH_STATUS_DP, to: top - SEAM_DP, anchor: 'top' },
    { from: top, to: HEIGHT - SKETCH_GESTURE_DP, anchor: 'bottom' },
  ];
}

/** A dialog from `top` to `bottom`: the page above from the top, the dialog where it is, the foot from the bottom. */
function dialogAt(top: number, bottom: number): Screen['bands'] {
  return [
    { from: SKETCH_STATUS_DP, to: top - SEAM_DP, anchor: 'top' },
    { from: top, to: bottom, anchor: 'middle' },
    { from: bottom + SEAM_DP / 2, to: HEIGHT - SKETCH_GESTURE_DP, anchor: 'bottom' },
  ];
}

/**
 * PR D: the Send Money page's fixed button (G-46, G-46b, G-56) stands on the gesture bar under a 28dp fade
 * (`ppPage`: 28 over the 52dp button, 30 under it with the gesture bar). The page scrolls under the fade from the top
 * and the fade sits on the bottom, so where they overlap neither alignment holds: the 12dp status-bar difference
 * moved the card's last row and edge through the fade. The page is judged from the top down to the fade, the button
 * from the bottom, and the fade left out, as a seam is.
 */
const SEND_MONEY_FADE = { top: 690, button: 718 };

function fadeOver(fade: { top: number; button: number }): Screen['bands'] {
  return [
    { from: SKETCH_STATUS_DP, to: fade.top, anchor: 'top' },
    { from: fade.button, to: HEIGHT - SKETCH_GESTURE_DP, anchor: 'bottom' },
  ];
}

/**
 * Label printing (C-23, C-24, C-57): the page from the top down to the label, and on from under it (the sizes and the
 * copies); the label's own band left out, because it is the web's label and the sketch draws an outline of one (the
 * fake printer's bytes check it); the foot (and C-24's snackbar) from the bottom. In dp, measured on the sketch after
 * printEdit: the label from 174 to 426 at 3 × 3, its shadow 10dp around.
 */
function aroundLabel(
  labelTop: number,
  labelBottom: number | null,
  pageEnd: number | null,
  footTop: number,
): Screen['bands'] {
  return [
    { from: SKETCH_STATUS_DP, to: labelTop, anchor: 'top' },
    ...(labelBottom !== null && pageEnd !== null
      ? [{ from: labelBottom, to: pageEnd, anchor: 'top' as const }]
      : []),
    { from: footTop, to: HEIGHT - SKETCH_GESTURE_DP, anchor: 'bottom' },
  ];
}

/** Where PR D's sheets start in the sketch, in dp (measured on the drawn references, after dEdit). */
const D_SHEET_TOP = { 'C-29b': 298, 'C-72': 299, 'E-19': 383 };

/** Where the product form v2's sheets start in the sketch, in dp (measured on the drawn references, after greyPhotos). */
const PF_SHEET_TOP = {
  'PF-03': 331,
  'PF-04': 368,
  'PF-05': 389,
  'PF-08': 290,
  'PF-09': 278,
  'PF-10': 275,
  'PF-11': 64,
  'PF-12': 272,
  'PF-13': 388,
};

/** Where the quantity rule's sheet and the offer's end sheet start in the sketch, in dp (measured, after the edits). */
const QD_SHEET_TOP = {
  'QD-02': 346,
  'QD-03': 469,
  'QD-04': 469,
  'QD-05': 469,
  'QD-06': 499,
  'QD-10': 309,
  'QD-16': 448,
};

/** C-92's card, as the sketch lays it out: 96dp from the phone's foot (the tab bar and the gesture bar), 80dp tall. */
const UPDATE_CARD = { from: 624, to: 704 };
/** C-94, C-95: the Orders header (172), the bar (58) and the tabs (46), less a seam. */
const ORDERS_TABS_END = 270;
/** Where the polish's sheets start in the sketch, in dp (measured on the drawn references, after polishEdit). */
const POLISH_SHEET_TOP = { 'C-97': 224 };

/** DL-07's question over the deletion's Home: where the sketch draws it (dp). */
const PLAY_DIALOG = { top: 270, bottom: 530 };
/** DL-08's snackbar (the sketch's snack: 110dp over the phone's foot, 48dp tall), and PL-14's card over the form's foot. */
const PLAY_TOAST = { top: 636, bottom: 694 };
const PLAY_STORAGE_TOP = 566;
/** OC-01's foot: the step (12 + 48), the courier line (10 + two lines), and 30 under it. */
const OC_FOOT = 140;
/** Where OC-02…OC-06 lay the items: just under the order's header (196dp), less a few dp. */
const OC_ITEMS = 192;

/**
 * OVER-QUOTA-ORDERS-DESIGN: where its sheets start in the sketch, in dp (measured on the drawn references, after the
 * edits), and the snackbar of OQ-07 (the sketch's snack: 110dp over the phone's foot, as DL-08's).
 */
const OQ_SHEET_TOP = {
  'OQ-03': 475,
  'OQ-P1': 291,
  'OQ-P2': 242,
  'OQ-P3': 632,
  'OQ-P4': 361,
  'OQ-S1': 334,
  'OQ-ST1': 430,
  'OQ-ST2': 381,
  'OQ-R1': 205,
  'OQ-R2': 161,
  'OQ-T1': 181,
  'OQ-P5': 632,
  'OQ-S4': 656,
  'OQ-ST3': 656,
};
/** OQ-01, OQ-08: the list down to above the FAB (the preview has no tab bar under it, so the FAB stands lower). */
const OQ_LIST_END = 620;
/** OQ-D1…OQ-D3: the head card with what the shop holds (the plan cards under it list what each plan includes). */
const OQ_PLANS_HEAD_END = 192;

/** An OC screen: its items from `top` down to the foot (aligned under the status bar), the foot `foot` dp from the bottom. */
/** SHOP-LINK-CHANGE-DESIGN's sheets, where each starts (dp, logged by `sketch`). */
const SL_SHEET_TOP = { 'SL-09': 403, 'SL-17': 403 };
/** SL-10's and SL-15's snackbars (the sketch's snack(), 110dp over the phone's bottom): where each starts, in dp. */
const SL_SNACK_TOP = { 'SL-10': 642, 'SL-15': 623 };
/** The snackbar's foot, 110dp over the phone's bottom, and its shadow's 4dp (as PLAY_TOAST). */
const SNACK_BOTTOM = HEIGHT - 110 + 4;

/**
 * A page under a snackbar (SL-10, SL-15): the page from the top down to the snackbar; the snackbar where it is on the
 * whole screen (the preview lays it 110dp over the phone's foot, as the sketch does, whatever Android's bars); the foot
 * bar from the bottom; the strips of page between them left out, as a seam is.
 */
function snackOver(top: number): Screen['bands'] {
  return [
    { from: SKETCH_STATUS_DP, to: top - SEAM_DP, anchor: 'top' },
    { from: top, to: SNACK_BOTTOM, anchor: 'middle' },
    { from: HEIGHT - SKETCH_GESTURE_DP - 70, to: HEIGHT - SKETCH_GESTURE_DP, anchor: 'bottom' },
  ];
}

function ocBands(top: number, foot: number): Screen['bands'] {
  const footTop = HEIGHT - foot;
  return [
    { from: top, to: footTop - SEAM_DP, anchor: 'top' },
    { from: footTop, to: HEIGHT - SKETCH_GESTURE_DP, anchor: 'bottom' },
  ];
}

const SCREENS: readonly Screen[] = [
  { id: 'C-01', title: 'splash', fullBleed: true },
  // The welcome with the phone (SELLER-APP-DESIGN §3.6): O-01b as built, Google and Facebook hidden until they are live.
  // Its photos are the sketch's own files, bundled. The order card's ৳ is Hind Siliguri's in the app and the browser's
  // fallback in the sketch: a known drift, accepted.
  { id: 'O-01b', title: 'welcome-with-phone' },
  // While typing, down to under the password link: the sketch draws the keyboard over the rest, the preview none.
  { id: 'O-01c', title: 'welcome-typing', contentDp: 306 },
  // O-01d with both rows shown, as they will be once each way is live.
  { id: 'O-01d', title: 'welcome-three-ways-photos' },
  // Above Gboard's "From Messages" chip (bottom 266 + 40) and the keyboard the sketch draws: 800 - 306 - 32.
  { id: 'O-02', title: 'code', contentDp: 462 },
  { id: 'C-05', title: 'password' },
  // PR B. The preview has no photos, so the sketch's are grey tiles, as an order without one shows. C-15's header
  // prints the label (C-23, native since the printing PR).
  {
    id: 'C-11',
    title: 'home',
    // Down to the tab bar (800 - 96 - 32): the tabs are React Navigation's, outside the preview's screen.
    contentDp: 672,
    edit: homeEdit,
  },
  // The live orders (the owner, 2026-12-13): the deck of new orders. C-11e's glow lasts two seconds and C-11f draws the
  // toast over it, so those two are looked at on the phone (lytro://preview/C-11e, C-11f) rather than compared.
  { id: 'C-11d', title: 'home-order-stack', contentDp: 672, edit: homeEdit },
  {
    id: 'C-15',
    title: 'order',
    foot: { dp: 70 },
    edit: (id) => {
      const phone = document.querySelector(`.device[data-id="${id}"] .phone`);
      for (const photo of Array.from(phone?.querySelectorAll<HTMLElement>('.ph') ?? []))
        photo.style.background = '#e8efed';
    },
  },
  // PR B2: the order's sheets and dialogs over C-15 (C13()), C-18 (C14()) and C-20 (C15()).
  { id: 'C-41', title: 'book-redx-area', edit: overOrder, bands: sheetAt(339) },
  { id: 'C-51', title: 'ship-by-hand', edit: overOrder, bands: sheetAt(305) },
  { id: 'C-60', title: 'take-return', edit: overOrder, bands: sheetAt(247) },
  { id: 'C-61', title: 'record-payment', edit: overOrder, bands: sheetAt(296) },
  { id: 'C-63', title: 'payment-link-ready', edit: overOrder, bands: sheetAt(470) },
  { id: 'C-64', title: 'payment-void', edit: overOrder, bands: dialogAt(245, 555) },
  { id: 'C-66', title: 'order-delete', edit: overOrder, bands: dialogAt(257, 543) },
  // PR C. The previews have no photos, so the sketch's are grey tiles, as a product without one shows (the camera's
  // viewfinder and the product page's hero too).
  // The FAB stands over the tab bar (76 dp above the gesture area); a foot bar, and the camera's panel with its tip, at
  // the bottom.
  { id: 'D-01', title: 'products', foot: { dp: 120, aboveDp: 76 }, edit: greyPhotos },
  { id: 'D-04', title: 'product-page', foot: { dp: 70 }, edit: greyPhotos },
  { id: 'D-06', title: 'product-camera', foot: { dp: 300 }, edit: greyPhotos },
  // The product form v2 (the owner 2026-12-14) replaced D-07's and SH-15's form: PF-01 and PF-02 are compared in their
  // place (the preview's D-07 link shows PF-01). Its sheets are judged in bands; its two pages (PF-06, PF-07) from the
  // top, PF-06's foot from the bottom.
  { id: 'PF-01', title: 'product-form-v2', foot: { dp: 70 }, edit: greyPhotos },
  { id: 'PF-02', title: 'product-form-v2-full', foot: { dp: 70 }, edit: greyPhotos },
  {
    id: 'PF-03',
    title: 'product-designs',
    edit: greyPhotos,
    bands: sheetAt(PF_SHEET_TOP['PF-03']),
  },
  {
    id: 'PF-04',
    title: 'product-size-colour',
    edit: greyPhotos,
    bands: sheetAt(PF_SHEET_TOP['PF-04']),
  },
  {
    id: 'PF-05',
    title: 'product-custom-option',
    edit: greyPhotos,
    bands: sheetAt(PF_SHEET_TOP['PF-05']),
  },
  { id: 'PF-06', title: 'product-item-prices', foot: { dp: 70 }, edit: greyPhotos },
  { id: 'PF-07', title: 'product-more-settings', edit: greyPhotos },
  {
    id: 'PF-08',
    title: 'product-addons',
    edit: greyPhotos,
    bands: sheetAt(PF_SHEET_TOP['PF-08']),
  },
  {
    id: 'PF-09',
    title: 'product-colour-swatch',
    edit: greyPhotos,
    bands: sheetAt(PF_SHEET_TOP['PF-09']),
  },
  {
    id: 'PF-10',
    title: 'product-image-swatch',
    edit: greyPhotos,
    bands: sheetAt(PF_SHEET_TOP['PF-10']),
  },
  {
    id: 'PF-11',
    title: 'product-description-sheet',
    edit: greyPhotos,
    bands: sheetAt(PF_SHEET_TOP['PF-11']),
  },
  {
    id: 'PF-12',
    title: 'product-payment-policy',
    edit: greyPhotos,
    bands: sheetAt(PF_SHEET_TOP['PF-12']),
  },
  {
    id: 'PF-13',
    title: 'product-design-names',
    edit: greyPhotos,
    bands: sheetAt(PF_SHEET_TOP['PF-13']),
  },
  // PR F. The sketch's dashed "depends on…" notes are the designer's, never the app's; the rest of each edit is named.
  { id: 'G-01', title: 'wallet-credits', contentDp: 672, edit: gEdit },
  { id: 'G-05', title: 'plan-basic-trial', edit: gEdit },
  { id: 'G-06', title: 'basic-pay', foot: { dp: 446 }, edit: gEdit },
  { id: 'G-09', title: 'billing-trusted', edit: gEdit },
  // PR D: the page from the top, the fixed button from the bottom, and the fade between them (fadeOver) left out.
  {
    id: 'G-46',
    title: 'pay-lytro-nagad-send-money',
    edit: gEdit,
    bands: fadeOver(SEND_MONEY_FADE),
  },
  {
    id: 'G-46b',
    title: 'pay-lytro-bkash-send-money',
    edit: gEdit,
    bands: fadeOver(SEND_MONEY_FADE),
  },
  { id: 'G-56', title: 'pay-lytro-bank', edit: gEdit, bands: fadeOver(SEND_MONEY_FADE) },
  // C2. The stock and the offers are the শপ hub's sections, their FAB over the tab bar as D-01's; the counts, an offer,
  // the customers and the search open over the tabs (the customers' list is compared down to the sketch's tab bar, the
  // search down to the keyboard it draws). The sheets and the dialog are judged in bands, as B2's; c2Edit names what is
  // built otherwise on purpose.
  { id: 'D-19', title: 'stock', foot: { dp: 120, aboveDp: 76 }, edit: greyPhotos },
  { id: 'D-20', title: 'stock-add-start', edit: [c2Edit, greyPhotos], bands: sheetAt(345) },
  { id: 'D-21', title: 'stock-batch-expiry', edit: greyPhotos, bands: sheetAt(375) },
  { id: 'D-22', title: 'stock-serials', edit: [c2Edit, greyPhotos], bands: sheetAt(477) },
  { id: 'D-23', title: 'stock-count', foot: { dp: 70 }, edit: [c2Edit, greyPhotos] },
  { id: 'D-25', title: 'stock-write-off', edit: greyPhotos, bands: sheetAt(450) },
  { id: 'G-39', title: 'stock-checks', foot: { dp: 70 }, edit: [c2Edit, greyPhotos] },
  { id: 'D-26', title: 'offers', foot: { dp: 120, aboveDp: 76 }, edit: [c2Edit, greyPhotos] },
  // QUANTITY-DISCOUNT-DESIGN: the offer form with free delivery, its times and the অফার page switch (QD-09, QD-11) is
  // compared in D-27's place.
  { id: 'D-28', title: 'customers', contentDp: 672, edit: [c2Edit, greyPhotos] },
  { id: 'D-29', title: 'customer', edit: [c2Edit, greyPhotos] },
  { id: 'D-30', title: 'customer-erase', edit: [c2Edit, greyPhotos], bands: dialogAt(245, 555) },
  { id: 'D-31', title: 'search-all', contentDp: 510, edit: [c2Edit, greyPhotos] },
  // E1: the menu and the shop's settings. The menu is a tab (down to the sketch's tab bar, as G-01); an extended FAB
  // stands 20dp over the gesture bar (a 76dp foot), a foot bar is 70dp; sheets and dialogs in bands, measured on the
  // sketch after its edit. e1-edits.ts names what is built otherwise on purpose. F-10b, F-37b and F-38b are the
  // sketch's own variants with the wallets' marks, which the build draws.
  { id: 'F-01', title: 'menu', contentDp: 672, edit: e1Menu },
  { id: 'F-02', title: 'settings', edit: e1Menu },
  { id: 'F-03', title: 'team', foot: { dp: 76 }, edit: e1Team },
  { id: 'F-04', title: 'staff-add', edit: e1Team, bands: sheetAt(334) },
  { id: 'F-05', title: 'role', foot: { dp: 70 }, edit: e1Team },
  // F-07's comparison is SL-01's now (SHOP-LINK-CHANGE-DESIGN §6: the link block gained its button and lost "লিংক একবারই
  // ঠিক হয়…"); lytro://preview/F-07 still opens the page, at megh-fashion.lytro.app.
  { id: 'F-08', title: 'couriers', edit: e1Couriers },
  { id: 'F-09', title: 'courier-connect', edit: e1Couriers, bands: sheetAt(440) },
  { id: 'F-10b', title: 'payment-methods-logos' },
  { id: 'F-11', title: 'payment-verify-phone', bands: sheetAt(542) },
  { id: 'F-37b', title: 'payment-methods-with-phone-logos', foot: { dp: 76 }, edit: e1Pay },
  { id: 'F-38b', title: 'payment-account-add-logos', edit: e1Pay, bands: sheetAt(293) },
  { id: 'F-12', title: 'sms', edit: e1Sms },
  { id: 'F-13', title: 'sms-log', edit: e1Sms },
  { id: 'F-14', title: 'sms-name', edit: e1Sms, bands: sheetAt(434) },
  { id: 'O-25', title: 'settings-sms-phone-prompt' },
  { id: 'F-15', title: 'notification-prefs', edit: e1Sms },
  { id: 'S-07', title: 'notification-settings' },
  { id: 'F-16', title: 'fraud-check', edit: e1Couriers },
  { id: 'F-17', title: 'tax', foot: { dp: 76 }, edit: e1Sms },
  { id: 'F-28', title: 'delivery', foot: { dp: 76 }, edit: e1Catalogue },
  { id: 'F-29', title: 'categories', foot: { dp: 76 }, edit: e1Catalogue },
  { id: 'F-31', title: 'listener', foot: { dp: 70 }, edit: e1Links },
  { id: 'F-32', title: 'api-keys', foot: { dp: 76 }, edit: e1Links },
  { id: 'F-33', title: 'export', foot: { dp: 70 }, edit: e1Links },
  { id: 'F-34', title: 'tutorials', edit: [e1Profile, greyPhotos] },
  { id: 'F-35', title: 'tutorial-play', foot: { dp: 150 }, edit: [e1Profile, greyPhotos] },
  { id: 'F-36', title: 'account', edit: e1Profile },
  { id: 'O-26', title: 'settings-sign-in-ways', edit: e1Profile },
  { id: 'O-27', title: 'sign-in-ways-last-one', edit: e1Profile, bands: dialogAt(270, 507) },
  // PR D. The payments in their logo variants (C-28b…C-74b); C-72's page gets the same marks. A sheet is judged from
  // the bottom; dEdit draws into the sketch what is built otherwise on purpose (below).
  { id: 'C-28b', title: 'payments-logos', contentDp: 672, edit: dEdit },
  {
    id: 'C-29b',
    title: 'payment-verify-logos',
    edit: [dEdit, greyPhotos],
    bands: sheetAt(D_SHEET_TOP['C-29b']),
  },
  { id: 'C-72', title: 'payment-reject', edit: dEdit, bands: sheetAt(D_SHEET_TOP['C-72']) },
  { id: 'C-75', title: 'courier-payouts', edit: dEdit },
  { id: 'E-01', title: 'sales', edit: [dEdit, greyPhotos] },
  { id: 'E-14', title: 'notices', edit: dEdit },
  { id: 'E-17', title: 'purchases', foot: { dp: 120, aboveDp: 76 }, edit: dEdit },
  { id: 'E-18', title: 'purchase-new', foot: { dp: 70 }, edit: greyPhotos },
  {
    id: 'E-19',
    title: 'purchase-receive',
    edit: [dEdit, greyPhotos],
    bands: sheetAt(D_SHEET_TOP['E-19']),
  },
  { id: 'E-21', title: 'stock-value', edit: dEdit },
  { id: 'E-22', title: 'expiring', edit: dEdit },
  // Label printing (SA-12, SA-21). The label itself is the web's (#395), not the sketch's outline: its band is left
  // out (aroundLabel) and the label is checked by the fake printer's bytes. printEdit names the rest.
  { id: 'C-23', title: 'label-print', edit: printEdit, bands: aroundLabel(164, 436, 560, 708) },
  { id: 'C-24', title: 'print-done', edit: printEdit, bands: aroundLabel(164, 436, 560, 644) },
  { id: 'C-53', title: 'orders-select-print', foot: { dp: 70 }, edit: greyPhotos },
  { id: 'C-54', title: 'printer-find' },
  { id: 'C-55', title: 'printer-paper', foot: { dp: 70 } },
  { id: 'C-56', title: 'printer-test', foot: { dp: 112 }, edit: printEdit },
  { id: 'C-57', title: 'print-roll-58', edit: printEdit, bands: aroundLabel(160, null, null, 708) },
  // E2: the storefront, Facebook ও Meta, and the rest of sign-in. A foot bar is 70dp; F-25's sheet and F-27's dialog
  // in bands, measured on the sketch; C-06 down to the keyboard it draws; C-09's and C-10's button stands 14dp over the
  // gesture bar. e2-edits.ts names what is built otherwise on purpose.
  { id: 'F-18', title: 'facebook-connect', edit: e2Edit },
  { id: 'F-19', title: 'facebook-connecting', edit: e2Edit },
  { id: 'F-20', title: 'facebook-connected', edit: e2Edit },
  { id: 'F-21', title: 'facebook-advanced', foot: { dp: 70 }, edit: e2Edit },
  { id: 'F-22', title: 'storefront', edit: e2Edit },
  { id: 'F-23', title: 'themes', foot: { dp: 70 }, edit: e2Edit },
  { id: 'F-24', title: 'design-editor', foot: { dp: 70 }, edit: e2Edit },
  { id: 'F-25', title: 'design-section', edit: [e2Edit, greyPhotos], bands: sheetAt(314) },
  { id: 'F-26', title: 'brand', foot: { dp: 70 }, edit: e2Edit },
  { id: 'F-27', title: 'publish', edit: e2Edit, bands: dialogAt(281, 519) },
  { id: 'F-30', title: 'domain', foot: { dp: 70 }, edit: e2Edit },
  { id: 'G-37', title: 'storefront-product-order', foot: { dp: 70 }, edit: [e2Edit, greyPhotos] },
  { id: 'G-34', title: 'staff-sign-in' },
  { id: 'G-35', title: 'staff-set-password', edit: e2Edit },
  { id: 'G-36', title: 'reset-new-password', edit: e2Edit },
  { id: 'C-06', title: 'forgot-password', contentDp: 510, edit: e2Edit },
  { id: 'C-08', title: 'shop-picker', edit: e2Edit },
  { id: 'C-09', title: 'created-shop-welcome', foot: { dp: 62 }, edit: e2Edit },
  { id: 'C-10', title: 'created-shop-take-over', foot: { dp: 62 }, edit: e2Edit },
  // The polish's new screens. C-92: the update card alone, from the foot (W92 draws it over an older Orders list; the
  // app shows it on Home and Orders, over whatever the list holds). C-94, C-95: the real Orders tab judged on its header, the bar and the tabs
  // (W94's rows are an older row than C-12's, which this PR leaves alone). C-96: a page that never loaded. C-97: C-61's
  // sheet as built (polishEdit), with no internet.
  { id: 'C-92', title: 'update-ready', bands: [{ ...UPDATE_CARD, anchor: 'bottom' }] },
  {
    id: 'C-94',
    title: 'offline',
    edit: ordersPrint,
    bands: [{ from: 32, to: ORDERS_TABS_END, anchor: 'top' }],
  },
  {
    id: 'C-95',
    title: 'online-again',
    edit: ordersPrint,
    bands: [{ from: 32, to: ORDERS_TABS_END, anchor: 'top' }],
  },
  { id: 'C-96', title: 'offline-page' },
  {
    id: 'C-97',
    title: 'offline-save',
    // The order page under it as C-61's (B2's overOrder). The preview draws the page without its own no-internet bar,
    // as W97 does (in the app the page under the sheet says it too).
    edit: [polishEdit, overOrder],
    bands: sheetAt(POLISH_SHEET_TOP['C-97']),
  },
  // 1.0.2 (PLAY-RELEASE-PLAN): deleting the account (DL-*) and the Google Play build's money screens, status only (PL-*,
  // drawn by the preview build as the Play channel). The Homes as C-11, down to the tab bar; a page's foot bar from the
  // bottom. PL-09 (the booking fee short of credits) left with the booking fee (OVER-QUOTA-ORDERS-DESIGN §8).
  { id: 'DL-01', title: 'account-delete-row', edit: e1Profile },
  { id: 'DL-02', title: 'staff-login-delete-row', edit: e1Profile },
  { id: 'DL-03', title: 'account-delete-explain', foot: { dp: 70 } },
  { id: 'DL-04', title: 'account-delete-code', foot: { dp: 70 } },
  // DL-05, DL-11: the words sit in the middle of the whole phone, status bar and all, as the sketch's dlDone.
  { id: 'DL-05', title: 'account-delete-started', fullBleed: true, foot: { dp: 70 } },
  { id: 'DL-06', title: 'account-delete-window-home', contentDp: 672, edit: homeEdit },
  {
    id: 'DL-07',
    title: 'account-delete-cancel',
    edit: homeEdit,
    bands: dialogAt(PLAY_DIALOG.top, PLAY_DIALOG.bottom),
  },
  // The page from the top, the snackbar from the foot (both lay it 110dp over the phone's foot).
  {
    id: 'DL-08',
    title: 'account-delete-cancelled',
    edit: homeEdit,
    bands: [
      { from: SKETCH_STATUS_DP, to: PLAY_TOAST.top - SEAM_DP, anchor: 'top' },
      { from: PLAY_TOAST.top, to: PLAY_TOAST.bottom, anchor: 'bottom' },
    ],
  },
  { id: 'DL-09', title: 'staff-login-delete-explain', foot: { dp: 70 } },
  { id: 'DL-10', title: 'staff-login-delete-code', foot: { dp: 70 } },
  { id: 'DL-11', title: 'staff-login-deleted', fullBleed: true, foot: { dp: 70 } },
  { id: 'PL-01', title: 'play-home', contentDp: 672, edit: [liveCard, homeEdit] },
  { id: 'PL-02', title: 'play-plan-status', edit: meterAt80 },
  { id: 'PL-03', title: 'play-wallet', contentDp: 672, edit: [gEdit, walletCoins] },
  {
    id: 'PL-04',
    title: 'play-wallet-credit-cancelled',
    contentDp: 672,
    edit: [gEdit, walletCoins],
  },
  { id: 'PL-05', title: 'play-billing' },
  { id: 'PL-06', title: 'play-home-trial-ending', contentDp: 672, edit: homeEdit },
  { id: 'PL-07', title: 'play-home-plan-ended', contentDp: 672, edit: homeEdit },
  { id: 'PL-08', title: 'play-read-only' },
  { id: 'PL-10', title: 'play-add-ons' },
  { id: 'PL-11', title: 'play-sms-short', edit: e1Sms },
  { id: 'PL-12', title: 'play-listener-full', foot: { dp: 70 }, edit: e1Links },
  { id: 'PL-13', title: 'play-domain-not-in-plan' },
  // The form from the top; the card over its foot (bottom 96) and the foot from the bottom.
  {
    id: 'PL-14',
    title: 'play-storage-full',
    edit: greyPhotos,
    bands: [
      { from: SKETCH_STATUS_DP, to: PLAY_STORAGE_TOP - SEAM_DP, anchor: 'top' },
      { from: PLAY_STORAGE_TOP, to: HEIGHT - SKETCH_GESTURE_DP, anchor: 'bottom' },
    ],
  },
  { id: 'PL-15', title: 'play-read-no-credits', foot: { dp: 70 } },
  { id: 'PL-16', title: 'play-update' },
  // 1.0.3 (APP-ORDER-CHIPS-DESIGN): the order's items as chips; the foot with the courier line under its step (OC_FOOT).
  // The OC sketch draws the page above the items simply (no steps card, the number already checked); what changed is
  // the items and the foot, so those are compared: the items from where the sketch lays them, the foot from the bottom.
  { id: 'OC-01', title: 'order-chips-no-courier', bands: ocBands(370, OC_FOOT), edit: greyPhotos },
  {
    id: 'OC-02',
    title: 'order-chips-typed-addons',
    bands: ocBands(OC_ITEMS, 90),
    edit: greyPhotos,
  },
  { id: 'OC-03', title: 'order-chips-combo', bands: ocBands(OC_ITEMS, OC_FOOT), edit: greyPhotos },
  { id: 'OC-04', title: 'order-chips-long', bands: ocBands(OC_ITEMS, OC_FOOT), edit: greyPhotos },
  { id: 'OC-05', title: 'order-chips-returned', bands: ocBands(OC_ITEMS, 90), edit: greyPhotos },
  { id: 'OC-06', title: 'order-chips-units', bands: ocBands(OC_ITEMS, OC_FOOT), edit: greyPhotos },
  { id: 'OC-07', title: 'order-chips-staff-line', bands: ocBands(370, OC_FOOT), edit: greyPhotos },
  { id: 'OC-08', title: 'order-chips-picture', edit: greyPhotos },
  // ADDON-QUANTITY-DESIGN: the add-on counted with its line, the same order as the sketch.
  {
    id: 'AQ-01',
    title: 'addon-quantity-order',
    bands: ocBands(OC_ITEMS, 90),
    edit: greyPhotos,
  },
  // QUANTITY-DISCOUNT-DESIGN: the form's row and its sheet, the offers on time, and the orders with a rule.
  { id: 'QD-01', title: 'qty-rule-row', foot: { dp: 70 }, edit: greyPhotos },
  { id: 'QD-02', title: 'qty-rule-pick', edit: greyPhotos, bands: sheetAt(QD_SHEET_TOP['QD-02']) },
  { id: 'QD-03', title: 'qty-rule-free', edit: greyPhotos, bands: sheetAt(QD_SHEET_TOP['QD-03']) },
  { id: 'QD-04', title: 'qty-rule-taka', edit: greyPhotos, bands: sheetAt(QD_SHEET_TOP['QD-04']) },
  {
    id: 'QD-05',
    title: 'qty-rule-percent',
    edit: greyPhotos,
    bands: sheetAt(QD_SHEET_TOP['QD-05']),
  },
  {
    id: 'QD-06',
    title: 'qty-rule-errors',
    edit: greyPhotos,
    bands: sheetAt(QD_SHEET_TOP['QD-06']),
  },
  { id: 'QD-07', title: 'qty-rule-set', foot: { dp: 70 }, edit: greyPhotos },
  {
    id: 'QD-08',
    title: 'offers-timed',
    foot: { dp: 120, aboveDp: 76 },
    edit: [qdEdit, greyPhotos],
  },
  { id: 'QD-09', title: 'offer-dates', foot: { dp: 70 }, edit: [qdEdit, greyPhotos] },
  {
    id: 'QD-10',
    title: 'offer-end-sheet',
    edit: [qdEdit, greyPhotos],
    bands: sheetAt(QD_SHEET_TOP['QD-10']),
  },
  { id: 'QD-11', title: 'offer-free-delivery', foot: { dp: 70 }, edit: [qdEdit, greyPhotos] },
  // QD-12 to QD-15 are looked at on the phone (lytro://preview/QD-12…) rather than compared: the sketch draws the
  // items and the review simply, the app with the order's chips (OC-01…) and the payment choice it already had.
  { id: 'QD-16', title: 'qty-rule-kg', edit: greyPhotos, bands: sheetAt(QD_SHEET_TOP['QD-16']) },
  // OVER-QUOTA-ORDERS-DESIGN (the download APK; the Play build's OQ-PL*, OQ-S2 and OQ-S3 wait, decision 21). oqEdit names
  // what is built otherwise on purpose. The orders list as C-94's (its header and tabs as built), down to above the FAB;
  // the locked order as C-15, its foot from the bottom; sheets in bands; Home as C-11 with the live card (PL-01).
  {
    id: 'OQ-01',
    title: 'over-quota-orders',
    edit: [ordersPrint, greyPhotos],
    bands: [{ from: SKETCH_STATUS_DP, to: OQ_LIST_END, anchor: 'top' }],
  },
  { id: 'OQ-02', title: 'over-quota-locked-order', foot: { dp: 70 }, edit: [oqEdit, greyPhotos] },
  {
    id: 'OQ-03',
    title: 'over-quota-unlock-sheet',
    edit: [oqEdit, greyPhotos],
    bands: sheetAt(OQ_SHEET_TOP['OQ-03']),
  },
  { id: 'OQ-04', title: 'over-quota-home', contentDp: 672, edit: [liveCard, homeEdit] },
  { id: 'OQ-05', title: 'over-quota-trial', foot: { dp: 70 }, edit: [oqEdit, greyPhotos] },
  { id: 'OQ-06', title: 'over-quota-low-credits', foot: { dp: 70 }, edit: [oqEdit, greyPhotos] },
  {
    id: 'OQ-07',
    title: 'over-quota-unlocked',
    edit: greyPhotos,
    bands: [
      { from: SKETCH_STATUS_DP, to: PLAY_TOAST.top - SEAM_DP, anchor: 'top' },
      { from: PLAY_TOAST.top, to: PLAY_TOAST.bottom, anchor: 'bottom' },
    ],
  },
  {
    id: 'OQ-08',
    title: 'over-quota-orders-trial',
    edit: [ordersPrint, greyPhotos],
    bands: [{ from: SKETCH_STATUS_DP, to: OQ_LIST_END, anchor: 'top' }],
  },
  {
    id: 'OQ-P1',
    title: 'over-limit-product',
    edit: greyPhotos,
    bands: sheetAt(OQ_SHEET_TOP['OQ-P1']),
  },
  {
    id: 'OQ-P2',
    title: 'over-limit-product-low',
    edit: greyPhotos,
    bands: sheetAt(OQ_SHEET_TOP['OQ-P2']),
  },
  {
    id: 'OQ-P3',
    title: 'over-limit-product-staff',
    edit: greyPhotos,
    bands: sheetAt(OQ_SHEET_TOP['OQ-P3']),
  },
  {
    id: 'OQ-P4',
    title: 'over-limit-product-edit',
    edit: greyPhotos,
    bands: sheetAt(OQ_SHEET_TOP['OQ-P4']),
  },
  {
    id: 'OQ-S1',
    title: 'over-limit-storage',
    edit: e1Catalogue,
    bands: sheetAt(OQ_SHEET_TOP['OQ-S1']),
  },
  {
    id: 'OQ-ST1',
    title: 'over-limit-seat',
    edit: e1Team,
    bands: sheetAt(OQ_SHEET_TOP['OQ-ST1']),
  },
  {
    id: 'OQ-ST2',
    title: 'over-limit-seat-low',
    edit: e1Team,
    bands: sheetAt(OQ_SHEET_TOP['OQ-ST2']),
  },
  {
    id: 'OQ-D1',
    title: 'downgrade-extra',
    bands: [{ from: SKETCH_STATUS_DP, to: OQ_PLANS_HEAD_END, anchor: 'top' }],
  },
  {
    id: 'OQ-D2',
    title: 'downgrade-fits',
    bands: [{ from: SKETCH_STATUS_DP, to: OQ_PLANS_HEAD_END, anchor: 'top' }],
  },
  {
    id: 'OQ-D3',
    title: 'downgrade-extra-short',
    bands: [{ from: SKETCH_STATUS_DP, to: OQ_PLANS_HEAD_END, anchor: 'top' }],
  },
  // The renewal's sheet alone: the sketch draws it over Home's "৳149-এ রিনিউ" (G-19), the app over the plans it opens.
  {
    id: 'OQ-R1',
    title: 'renew-extra',
    edit: [gEdit, oqEdit],
    bands: [{ from: OQ_SHEET_TOP['OQ-R1'], to: HEIGHT - SKETCH_GESTURE_DP, anchor: 'bottom' }],
  },
  {
    id: 'OQ-R2',
    title: 'renew-extra-short',
    edit: [gEdit, oqEdit],
    bands: [{ from: OQ_SHEET_TOP['OQ-R2'], to: HEIGHT - SKETCH_GESTURE_DP, anchor: 'bottom' }],
  },
  {
    id: 'OQ-T1',
    title: 'first-plan-extra',
    edit: [gEdit, oqEdit],
    bands: [{ from: OQ_SHEET_TOP['OQ-T1'], to: HEIGHT - SKETCH_GESTURE_DP, anchor: 'bottom' }],
  },
  // A trial past its products, storage or seats (the owner, 2026-12-25): one way out, a plan; the sheet over the form,
  // the categories and the team, as OQ-P3, OQ-S1 and OQ-ST1.
  {
    id: 'OQ-P5',
    title: 'trial-limit-product',
    edit: greyPhotos,
    bands: sheetAt(OQ_SHEET_TOP['OQ-P5']),
  },
  {
    id: 'OQ-S4',
    title: 'trial-limit-storage',
    edit: e1Catalogue,
    bands: sheetAt(OQ_SHEET_TOP['OQ-S4']),
  },
  {
    id: 'OQ-ST3',
    title: 'trial-limit-seat',
    edit: e1Team,
    bands: sheetAt(OQ_SHEET_TOP['OQ-ST3']),
  },
  // G-12 (changed by OVER-QUOTA-ORDERS-DESIGN): Usage's meters on the current Basic and what passing each limit costs.
  { id: 'G-12', title: 'usage-credits', edit: [gEdit, oqEdit, meterAt80] },
  // The over-quota follow-up (drawn 2026-12-28): Usage with the auto-unlock switch, off and on (OQ-8), and the biggest
  // files with the extra's monthly cost (OQ-D9), and deleting one.
  { id: 'OQ-U1', title: 'usage-auto-unlock-off', edit: [gEdit, oqEdit, meterAt80] },
  { id: 'OQ-U2', title: 'usage-auto-unlock-on', edit: [gEdit, oqEdit, meterAt80] },
  { id: 'OQ-F1', title: 'biggest-files', edit: greyPhotos },
  { id: 'OQ-F2', title: 'biggest-files-delete', edit: greyPhotos },
  // SHOP-LINK-CHANGE-DESIGN (sketch 2026-12-29): F-07 as built with its link block (SL-01, SL-10…SL-16) and the page that
  // changes the link (SL-02…SL-08, SL-19), each a page over a 70dp foot bar; the confirm and the take-back in bands, the
  // snackbars (SL-10, SL-15) from the bottom. SL-18 is Android's lock screen with the reminder's push: shot on the phone
  // (lytro://preview/SL-18 posts it), not compared.
  { id: 'SL-01', title: 'shop-link-card', foot: { dp: 70 }, edit: slEdit },
  { id: 'SL-02', title: 'shop-link-edit', foot: { dp: 70 } },
  { id: 'SL-03', title: 'shop-link-free', foot: { dp: 70 } },
  { id: 'SL-04', title: 'shop-link-taken', foot: { dp: 70 }, edit: slEdit },
  { id: 'SL-05', title: 'shop-link-reserved', foot: { dp: 70 } },
  { id: 'SL-06', title: 'shop-link-short', foot: { dp: 70 } },
  { id: 'SL-07', title: 'shop-link-bangla', foot: { dp: 70 } },
  { id: 'SL-19', title: 'shop-link-no-name', foot: { dp: 70 } },
  { id: 'SL-08', title: 'shop-link-email', foot: { dp: 70 } },
  { id: 'SL-09', title: 'shop-link-confirm', bands: sheetAt(SL_SHEET_TOP['SL-09']) },
  { id: 'SL-10', title: 'shop-link-done', bands: snackOver(SL_SNACK_TOP['SL-10']), edit: slEdit },
  { id: 'SL-11', title: 'shop-link-locked', foot: { dp: 70 }, edit: slEdit },
  { id: 'SL-12', title: 'shop-link-staff', foot: { dp: 70 }, edit: slEdit },
  { id: 'SL-13', title: 'shop-name-link-follows', foot: { dp: 70 }, edit: slEdit },
  { id: 'SL-14', title: 'shop-name-link-taken', foot: { dp: 70 }, edit: slEdit },
  {
    id: 'SL-15',
    title: 'shop-name-link-saved',
    bands: snackOver(SL_SNACK_TOP['SL-15']),
    edit: slEdit,
  },
  { id: 'SL-16', title: 'shop-name-link-wait', foot: { dp: 70 }, edit: slEdit },
  {
    id: 'SL-17',
    title: 'shop-link-take-back',
    bands: sheetAt(SL_SHEET_TOP['SL-17']),
    edit: slEdit,
  },
];

/**
 * OVER-QUOTA-ORDERS-DESIGN's screens as built, made in the sketch before it is drawn (runs in the page):
 * - OQ-02, OQ-03, OQ-05, OQ-06: no print in the header while the order is locked (OQ-2: the label is locked until it is
 *   unlocked; the order page prints only an order whose address shows), where the sketch's shared detHdr draws it.
 * - OQ-R1, OQ-R2, OQ-T1: under the payment ways, Basic's note as built (RF-2: "the payment ways and the note stay as
 *   built"): its credits come once the payment is checked. And decision 23 (2026-12-23, after the sketch), top-up
 *   credits only: the fee is paid from the topped-up credits, so its line and note say "টপ-আপ করা ক্রেডিট" ("আপনার টপ-আপ
 *   করা ক্রেডিট থেকে কাটা হবে", "টপ-আপ করা ক্রেডিট আছে 4,350।", "আপনার টপ-আপ করা ক্রেডিট কম …", "… নেই …").
 * - G-12: Usage ends with অ্যাড-অন দেখুন, as built since PR F.
 */
function oqEdit(id: string): void {
  const phone = document.querySelector<HTMLElement>(`.device[data-id="${id}"] .phone`);
  if (!phone) return;
  if (id === 'OQ-02' || id === 'OQ-03' || id === 'OQ-05' || id === 'OQ-06') {
    // eslint-disable-next-line @typescript-eslint/no-implied-eval
    const print = (new Function('return P.print') as () => string)();
    for (const path of Array.from(phone.querySelectorAll('path'))) {
      if (path.getAttribute('d') === print) path.closest('.ibtn')?.remove();
    }
  }
  if (id === 'OQ-R1' || id === 'OQ-R2' || id === 'OQ-T1') {
    for (const note of Array.from(phone.querySelectorAll<HTMLElement>('.sheet div'))) {
      if (
        note.children.length === 0 &&
        note.textContent === 'বেসিকের দাম ক্রেডিট দিয়ে দেওয়া যায় না।'
      )
        note.textContent =
          'বেসিকের দাম ক্রেডিট দিয়ে দেওয়া যায় না। ক্রেডিট আসবে পেমেন্ট চেক হওয়ার পরে।';
      if (note.textContent === 'আপনার আছে 4,350 ক্রেডিট।')
        note.innerHTML = 'টপ-আপ করা ক্রেডিট আছে <span class="num">4,350</span>।';
    }
    const walk = document.createTreeWalker(phone, NodeFilter.SHOW_TEXT);
    for (let node = walk.nextNode(); node; node = walk.nextNode()) {
      node.textContent = (node.textContent ?? '')
        .replace('আপনার ক্রেডিট থেকে কাটা হবে', 'আপনার টপ-আপ করা ক্রেডিট থেকে কাটা হবে')
        .replace('আপনার ক্রেডিট কম', 'আপনার টপ-আপ করা ক্রেডিট কম')
        .replace('আপনার ক্রেডিট নেই', 'আপনার টপ-আপ করা ক্রেডিট নেই');
    }
  }
  if (id === 'G-12' || id === 'OQ-U1' || id === 'OQ-U2') {
    phone
      .querySelector('.scroll')
      ?.insertAdjacentHTML(
        'beforeend',
        '<div style="padding:8px 16px 0"><span class="btn o" style="width:100%">অ্যাড-অন দেখুন</span></div>',
      );
  }
}

/**
 * QUANTITY-DISCOUNT-DESIGN's offers as the server has them: a row's cut, count, time and list switch in the web's words
 * (the server names no category), and the free delivery offer with no start keeps both of the form's buttons (start now
 * or later), as the web's `qd-offer-free` draws. Runs in the page.
 */
function qdEdit(id: string): void {
  const phone = document.querySelector<HTMLElement>(`.device[data-id="${id}"] .phone`);
  if (!phone) return;
  const all = (selector: string): HTMLElement[] =>
    Array.from(phone.querySelectorAll<HTMLElement>(selector));
  const n = (digits: string): string => `<span class="num">${digits}</span>`;
  if (id === 'QD-08') {
    const rows: [string, string][] = [
      [
        'ঈদ অফার',
        `${n('15%')} ছাড় · ${n('22')}টি প্রোডাক্ট · ${n('31')} ডিসেম্বর, রাত ${n('11:59')} পর্যন্ত`,
      ],
      [
        'ফ্রি ডেলিভারি',
        `ফ্রি ডেলিভারি · সব প্রোডাক্ট · ${n('12')} ডিসেম্বর থেকে · ${n('৳2,000')} বা বেশির অর্ডারে`,
      ],
      [
        'লাইভ অফার',
        `${n('20%')} ছাড় · ${n('14')}টি প্রোডাক্ট · ${n('10')} ডিসেম্বর থেকে · শপের অফার পেজে নেই, শুধু নিজের লিংকে`,
      ],
      [
        'শীতের সেল',
        `${n('৳200')} ছাড় · ${n('9')}টি প্রোডাক্ট · ${n('15')} ডিসেম্বর, সকাল ${n('10:00')} থেকে`,
      ],
      ['পূজা অফার', `${n('10%')} ছাড় · ${n('8')}টি প্রোডাক্ট · ${n('25')} অক্টোবর শেষ`],
    ];
    all('.card').forEach((card, index) => {
      const state = card.querySelector<HTMLElement>('.st');
      if (state && state.textContent === 'চালু') state.textContent = 'চলছে';
      const [name, line] = rows[index] ?? [];
      const title = card.querySelector('b');
      if (title && name) title.textContent = name;
      const under = card.children[1];
      if (under && line) under.innerHTML = line;
    });
    return;
  }
  const label = all('div, span, label, b').find(
    (node) => node.children.length === 0 && node.textContent.trim() === 'কত শতাংশ',
  );
  if (label) label.textContent = 'কত শতাংশ ছাড়';
  const products = all('.li')
    .find((node) => node.textContent.includes('কোন প্রোডাক্টে'))
    ?.querySelector('.s');
  if (products) products.innerHTML = `${n('22')}টি প্রোডাক্ট`;
  if (id !== 'QD-11') return;
  const foot = all('div').find(
    (node) => node.style.position === 'absolute' && node.textContent === 'অফার সেভ করুন',
  );
  if (foot)
    foot.innerHTML =
      '<span class="btn o" style="flex:1">পরে শুরু করব</span><span class="btn am" style="flex:1">অফার শুরু করুন</span>';
}

/**
 * C-11, Home: its photos as grey tiles; and the balance pill in credits, as every balance has read since the
 * Basic plan (#479: "credits show everywhere the balance did"), the preview's ৳1,240 as 124,000 ক্রেডিট. Runs in the
 * page.
 */
function homeEdit(id: string): void {
  const phone = document.querySelector(`.device[data-id="${id}"] .phone`);
  for (const photo of Array.from(phone?.querySelectorAll<HTMLElement>('.ph') ?? []))
    photo.style.background = '#e8efed';
  const pill = Array.from(phone?.querySelectorAll<HTMLElement>('span') ?? []).find(
    (span) => span.style.marginLeft === 'auto' && span.textContent.trim() === '৳1,240',
  );
  if (pill) pill.innerHTML = '<span class="num">124,000</span> ক্রেডিট';
}

/**
 * PL-01: the new order on Home is the live orders' card as built (#496, C-11d: its call button beside কনফার্ম); the
 * sketch's PL-01 reuses C-11's card from before it. Runs in the page.
 */
function liveCard(id: string): void {
  const phone = document.querySelector(`.device[data-id="${id}"] .phone`);
  const card = Array.from(phone?.querySelectorAll<HTMLElement>('.card') ?? []).find((each) =>
    each.style.borderLeft.includes('5px'),
  );
  // eslint-disable-next-line @typescript-eslint/no-implied-eval
  const stack = new Function(
    "return orderStack([{ img: 'fashion-5.jpg', name: 'রুমানা আক্তার', amt: '৳1,320', item: 'চিকনকারি কুর্তি', when: 'এইমাত্র' }])",
  ) as () => string;
  if (card) card.outerHTML = stack();
}

/**
 * PL-02: a meter turns amber at 80%, as the web's and G-12's do; the sketch drew the storage's 72% amber by hand. Runs
 * in the page.
 */
function meterAt80(id: string): void {
  const phone = document.querySelector(`.device[data-id="${id}"] .phone`);
  for (const bar of Array.from(phone?.querySelectorAll<HTMLElement>('i') ?? [])) {
    if (bar.style.height === '8px' && parseFloat(bar.style.width) < 80)
      bar.style.background = '#006b63';
  }
}

/**
 * PL-03, PL-04: the credit icon beside every credit figure (the owner 2026-12-12, #495: two coins), which G-01 and G-02
 * were drawn before: 34dp and 8dp before the total; 14dp in a history row, 1dp from its sign and 2dp from its number.
 * Runs in the page.
 */
function walletCoins(id: string): void {
  const phone = document.querySelector(`.device[data-id="${id}"] .phone`);
  // eslint-disable-next-line @typescript-eslint/no-implied-eval
  const coin = new Function('px', 'return coins(px)') as (px: number) => string;
  const total = Array.from(phone?.querySelectorAll<HTMLElement>('.num') ?? []).find(
    (each) => each.style.fontSize === '36px',
  );
  if (total) {
    total.style.display = 'flex';
    total.style.alignItems = 'center';
    total.style.gap = '8px';
    total.innerHTML = `${coin(34)}<span>${total.textContent}</span>`;
  }
  for (const amount of Array.from(phone?.querySelectorAll<HTMLElement>('.li > span.num') ?? [])) {
    const text = amount.textContent;
    const sign = /^[−+]/.test(text) ? text.slice(0, 1) : '';
    amount.style.display = 'inline-flex';
    amount.style.alignItems = 'center';
    amount.innerHTML = `${sign}<span style="display:inline-flex;margin:0 2px 0 1px">${coin(14)}</span>${text.slice(sign.length)}`;
  }
}

/**
 * The Orders header's print mark (the owner, 2026-12-10: as the web's printer button, a tap starts picking orders to
 * print), drawn between chat and the filter; and the অসম্পূর্ণ tab after the first, as the list has had it since the
 * incomplete orders came (G-24: its call mark, no count while there are none). Runs in the page.
 */
function ordersPrint(id: string): void {
  const phone = document.querySelector<HTMLElement>(`.device[data-id="${id}"] .phone`);
  const chat = Array.from(phone?.querySelectorAll<HTMLElement>('.ibtn') ?? []).find(
    (button) => button.parentElement?.textContent.trim() === 'অর্ডার',
  );
  // eslint-disable-next-line @typescript-eslint/no-implied-eval
  const print = (new Function("return ic('print')") as () => string)();
  chat?.insertAdjacentHTML('afterend', `<span class="ibtn" style="color:#fff">${print}</span>`);
  const first = Array.from(phone?.querySelectorAll<HTMLElement>('div') ?? []).find(
    (tab) => tab.style.borderBottom.includes('3px') && tab.textContent.startsWith('কনফার্ম বাকি'),
  );
  // eslint-disable-next-line @typescript-eslint/no-implied-eval
  const call = (new Function("return ic('call', 'xs')") as () => string)();
  first?.insertAdjacentHTML(
    'afterend',
    `<div style="padding:12px 10px 10px;font-size:14px;font-weight:500;color:#3a4644;border-bottom:3px solid transparent;display:flex;gap:6px;align-items:center;white-space:nowrap">${call}অসম্পূর্ণ</div>`,
  );
}

/**
 * The polish's screens as built, made in the sketch before it is drawn (runs in the page, so it carries what it uses):
 * - C-97: the sheet is C-61's as built and drawn (W61: how it came, the sender, the due line), not W97's shorter one,
 *   with W97's note under the due line and its save button greyed; the wallets' marks, as the app draws them (LOGO).
 */
function polishEdit(id: string): void {
  const phone = document.querySelector<HTMLElement>(`.device[data-id="${id}"] .phone`);
  if (!phone) return;
  const sketch = (code: string): string =>
    // eslint-disable-next-line @typescript-eslint/no-implied-eval
    (new Function(`return ${code}`) as () => string)();
  if (id === 'C-97') {
    // eslint-disable-next-line @typescript-eslint/no-implied-eval
    const logo = new Function('h', 'return LOGO(h)') as (h: string) => string;
    phone.innerHTML = logo(sketch('W61()'));
    const due = Array.from(phone.querySelectorAll<HTMLElement>('.sheet div')).find((node) =>
      node.textContent.startsWith('ডিউ'),
    );
    due?.insertAdjacentHTML(
      'afterend',
      sketch(
        "nt('<b>ইন্টারনেট নেই।</b> যা লিখেছেন তা এই পেজে আছে। ইন্টারনেট ফিরলে সেভ করুন।', 'calm', 'cloudoff')",
      ),
    );
    const save = Array.from(phone.querySelectorAll<HTMLElement>('.sheet span.btn.am')).find(
      (button) => button.textContent.includes('সেভ করুন'),
    );
    if (save) save.style.opacity = '.4';
  }
  for (const photo of Array.from(phone.querySelectorAll<HTMLElement>('.ph')))
    photo.style.background = '#e8efed';
}

/**
 * PR D: what is built otherwise on purpose, made in the sketch before it is drawn (runs in the page, so it carries
 * everything it uses):
 * - C-28b, C-29b, C-72: the web's words (অ্যাপ্রুভ, the listener phone's line "লিসেনার ফোন N মিনিট আগে দেখা গেছে");
 *   the third card, verified by the phone while the list was open, goes (the tab lists what waits). C-29b adds the web's
 *   "কত টাকা এসেছে" (verify what arrived) and the amount on the button; C-72's page takes the wallets' marks, as C-28b.
 *   (The polish: a card names its customer, as drawn, since GET /payments gives the order's.)
 * - C-75: as drawn.
 * - E-01: the period button in the bar; the bars named as the web names months (Jul…Dec).
 * - E-14: search in the bar; a window's time with two-digit hours (02:00).
 * - E-17: the web's status words; E-19 over it. E-19 (the polish): under each item, "ফেরত দিলে লিখুন", which opens the
 *   web's rejected units and their reason.
 * - E-21: the server's figures: no retail value, the units as "86টি", the losses titled and counted as the web's.
 * - E-22: the web's এক্সপায়ার্ড and its line under the lead.
 */
function dEdit(id: string): void {
  const phone = document.querySelector<HTMLElement>(`.device[data-id="${id}"] .phone`);
  if (!phone) return;
  const all = (selector: string): HTMLElement[] =>
    Array.from(phone.querySelectorAll<HTMLElement>(selector));
  const sketch = (code: string): string =>
    // eslint-disable-next-line @typescript-eslint/no-implied-eval
    (new Function(`return ${code}`) as () => string)();
  const n = (digits: string): string => `<span class="num">${digits}</span>`;
  const swap = (from: string, to: string): void => {
    for (const node of all('div, span, b, label')) {
      if (node.children.length === 0 && node.textContent.trim() === from) node.textContent = to;
    }
  };
  const bar = (icon: string): void => {
    phone
      .querySelector('.tab')
      ?.insertAdjacentHTML('beforeend', `<span class="ibtn">${sketch(`ic('${icon}')`)}</span>`);
  };
  const payments = (): void => {
    // C-72's page takes the wallets' marks, as the sketch's LOGO() draws C-28b.
    if (id === 'C-72') {
      // eslint-disable-next-line @typescript-eslint/no-implied-eval
      const logo = new Function('h', 'return LOGO(h)') as (h: string) => string;
      phone.innerHTML = logo(phone.innerHTML);
    }
    for (const node of all('div')) {
      if (node.children.length === 1 && node.textContent.includes('লিসেনার অ্যাপ চালু থাকলে')) {
        const icon = node.firstElementChild?.outerHTML ?? '';
        node.innerHTML = `${icon}লিসেনার ফোন 4 মিনিট আগে দেখা গেছে`;
      }
    }
    // The tabs run on past রিজেক্টেড (the sketch's C22 draws three).
    const chips = phone.querySelector('.chips');
    if (chips && chips.children.length === 3)
      for (const word of ['রিফান্ডেড', 'ভয়েড', 'ফোনের রিসিট', 'কুরিয়ার পেআউট'])
        chips.insertAdjacentHTML('beforeend', `<span class="chip">${word}</span>`);
    const cards = all('.card').filter((card) => card.textContent.includes('TrxID'));
    cards[2]?.remove();
    for (const button of all('span.btn')) {
      if (button.textContent.trim() === 'ভেরিফাই করুন')
        button.innerHTML = button.innerHTML.replace('ভেরিফাই করুন', 'অ্যাপ্রুভ');
    }
  };
  switch (id) {
    case 'C-28b':
    case 'C-72':
      payments();
      break;
    case 'C-29b': {
      payments();
      const sheet = phone.querySelector<HTMLElement>('.sheet');
      const note = Array.from(sheet?.querySelectorAll<HTMLElement>('div') ?? []).find((node) =>
        node.textContent.startsWith('আপনার bKash অ্যাপে'),
      );
      if (note) {
        note.innerHTML = note.innerHTML.replace('তারপর ভেরিফাই করুন।', 'তারপর অ্যাপ্রুভ করুন।');
        note.insertAdjacentHTML(
          'beforebegin',
          `${sketch("tfw('কত টাকা এসেছে', '৳<span class=\"num\">500</span>', false, '#fff', 'margin-bottom:1px')")}<div style="padding:0 20px 10px;font-size:12.5px" class="muted">চাওয়া হয়েছিল ${n('৳500')}। যতটা এসেছে ততটাই লিখুন।</div>`,
        );
      }
      for (const button of Array.from(sheet?.querySelectorAll<HTMLElement>('span.btn') ?? [])) {
        if (button.textContent.includes('অ্যাপ্রুভ'))
          button.innerHTML = button.innerHTML.replace('অ্যাপ্রুভ', `${n('৳500')} অ্যাপ্রুভ`);
      }
      break;
    }
    case 'E-01': {
      bar('cal');
      // The web writes taka in thousands (formatTaka, en-US), not lakhs.
      for (const node of all('.num'))
        if (node.textContent === '৳1,24,500') node.textContent = '৳124,500';
      const months = ['জুলাই', 'আগস্ট', 'সেপ্টে', 'অক্টো', 'নভে', 'ডিসে'];
      const english = ['Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
      months.forEach((month, index) => {
        swap(month, english[index] ?? month);
      });
      break;
    }
    case 'E-19':
      for (const item of all('.sheet .li'))
        item.insertAdjacentHTML(
          'afterend',
          '<div style="padding:0 10px 2px;margin-top:-6px"><span class="tbtn" style="display:inline-block">ফেরত দিলে লিখুন</span></div>',
        );
      break;
    case 'E-14':
      bar('search');
      for (const node of all('.s'))
        node.innerHTML = node.innerHTML.replace(
          /<span class="num">2<\/span>:<span class="num">00<\/span>–<span class="num">2<\/span>:<span class="num">30<\/span>/,
          `${n('02:00')}–${n('02:30')}`,
        );
      break;
    case 'E-21': {
      const tileRow = all('div').find(
        (node) => node.children.length === 3 && node.textContent.includes('বিক্রি দামে'),
      );
      tileRow?.children[1]?.remove();
      swap('স্টকের দাম', 'হাতে থাকা মালের দাম');
      const units = Array.from(tileRow?.children ?? [])[1]?.querySelector<HTMLElement>('.num');
      if (units) units.textContent = '86টি';
      for (const node of all('div')) {
        if (node.children.length === 0 && node.textContent === 'নষ্ট / হারানো · এই মাস')
          node.innerHTML = `এ মাসের লোকসান · ${n('৳3,910')}`;
      }
      for (const row of all('div')) {
        const value = row.children[1];
        if (
          row.children.length !== 2 ||
          !(value instanceof HTMLElement) ||
          value.style.color !== 'rgb(186, 26, 26)'
        )
          continue;
        if (row.textContent.startsWith('এক্সপায়ার্ড')) row.remove();
        else
          value.innerHTML = value.innerHTML.replace(
            /^<span class="num">(\d+)<\/span>/,
            '<span class="num">$1</span>টি',
          );
      }
      break;
    }
    case 'E-22':
      for (const node of all('div')) {
        if (node.children.length > 0 && node.textContent.startsWith('30 দিনের মধ্যে'))
          node.innerHTML = `${n('30')} দিনের মধ্যে · মেয়াদ শেষ হলে ওই ব্যাচ বিক্রির হিসাব থেকে বাদ যায়।`;
      }
      swap('মেয়াদ শেষ', 'এক্সপায়ার্ড');
      break;
  }
}

/**
 * PR F's changes to the G screens before they are drawn (runs in the page, so it carries everything it uses):
 * - every screen: the dashed "depends on the Basic PR" notes go.
 * - G-01: the history rows read the web's own row words (money:row.*): the API names no SMS event, so "SMS · নতুন
 *   অর্ডার" is drawn as "SMS চার্জ". (An order unlock names its order: OVER-QUOTA-ORDERS-DESIGN's rows are as drawn.)
 * - G-05, G-06: a plan's seats are "সিট" (the limit counts the owner, as the web's lSeats); Pro, below the fold, goes.
 * - G-06: a wallet's line before a payment exists can't know its console way, so both read "Send Money করে TrxID দিন".
 * - G-09: the paid row reads the web's renewal name, its invoice number (INV-000042) and chip (পেইড).
 */
function gEdit(id: string): void {
  const phone = document.querySelector(`.device[data-id="${id}"] .phone`);
  if (!phone) return;
  for (const box of Array.from(phone.querySelectorAll<HTMLElement>('div'))) {
    if (box.getAttribute('style')?.includes('dashed #8a6a00')) box.remove();
  }
  const words: [string, string][] = [
    ['SMS · নতুন অর্ডার', 'SMS চার্জ'],
    ['AI · মেসেজ থেকে ঠিকানা পড়া', 'মেসেজ থেকে ঠিকানা পড়া'],
    ['বেসিক · নভেম্বর', 'বেসিক · ১ মাস · রিনিউ'],
    ['bKash অ্যাপে পে করবেন, ফিরে এলে নিজে থেকে যোগ হবে', 'Send Money করে TrxID দিন'],
    ['নগদে পাঠিয়ে TrxID দিন', 'Send Money করে TrxID দিন'],
  ];
  for (const node of Array.from(phone.querySelectorAll<HTMLElement>('.h, .s, div, span'))) {
    if (node.children.length > 0 && !node.classList.contains('h') && !node.classList.contains('s'))
      continue;
    const text = node.textContent;
    for (const [from, to] of words) if (text === from) node.textContent = to;
    if (text.startsWith('1 পার্ট · ')) node.textContent = text.replace('1 পার্ট · ', '');
    if (text.startsWith('bKash · ইনভয়েস INV-2611-0042'))
      node.textContent = 'bKash · ইনভয়েস INV-000042';
    if (text === 'ভেরিফাইড') {
      node.textContent = 'পেইড';
      node.style.background = '#dcf2dc';
      node.style.color = '#14521a';
    }
  }
  for (const line of Array.from(phone.querySelectorAll<HTMLElement>('div'))) {
    if (line.children.length === 0 || !line.innerHTML.includes('</span> স্টাফ')) continue;
    if (line.closest('.card')?.textContent.includes('Pro')) continue;
    line.innerHTML = line.innerHTML.replace('</span> স্টাফ', '</span> সিট');
  }
  for (const card of Array.from(phone.querySelectorAll<HTMLElement>('.card'))) {
    if (card.querySelector('b')?.textContent === 'Pro') card.remove();
  }
}

/**
 * C2: what is built otherwise on purpose, made in the sketch before it is drawn (runs in the page):
 * - D-20: the cost's label is the web's ("প্রতি ইউনিটের দাম").
 * - D-22: no স্ক্যান (the app's camera has no barcode reader, as B2's C-52), so the box takes the row.
 * - D-23: ⋮ to add to the count or drop it, which the sketch has no way to do.
 * - G-39: the running count first; a past count's line in the web's words (lines and changes).
 * - D-26: the server's offers, in the web's words.
 * - D-28…D-31: the list's own figures (orders and spend; it has no area), the customer's last order day for the
 *   delivered-spend box the server has no figure for, the web's erase text, and no empty products group.
 */
function c2Edit(id: string): void {
  const phone = document.querySelector<HTMLElement>(`.device[data-id="${id}"] .phone`);
  if (!phone) return;
  const all = (selector: string): HTMLElement[] =>
    Array.from(phone.querySelectorAll<HTMLElement>(selector));
  const holding = (selector: string, text: string): HTMLElement | undefined =>
    all(selector).find((node) => node.textContent.includes(text));
  const leaf = (text: string): HTMLElement | undefined =>
    all('div, span, label, b').find(
      (node) => node.children.length === 0 && node.textContent.trim() === text,
    );
  const sketch = (code: string): string =>
    // eslint-disable-next-line @typescript-eslint/no-implied-eval
    (new Function(`return ${code}`) as () => string)();
  const n = (digits: string): string => `<span class="num">${digits}</span>`;
  const customer = (): void => {
    const box = all('div').find(
      (node) => node.children[0]?.textContent === 'ডেলিভারড অর্ডারে' && node.children.length === 2,
    );
    const [label, value] = box ? Array.from(box.children) : [];
    if (label) label.textContent = 'শেষ অর্ডার';
    if (value) {
      value.classList.remove('num');
      value.textContent = 'আজ';
    }
    const delivered = all('div').find(
      (node) =>
        node.children.length === 0 &&
        node.textContent === 'ডেলিভারড' &&
        node.style.fontSize === '12.5px',
    );
    if (delivered) delivered.innerHTML = `ডেলিভারড · ${n('28/11')}`;
  };
  switch (id) {
    case 'D-20': {
      const label = leaf('প্রতি ইউনিটের খরচ (অপশনাল)');
      if (label) label.textContent = 'প্রতি ইউনিটের দাম (অপশনাল)';
      break;
    }
    case 'D-22':
      holding('span.btn.t', 'স্ক্যান')?.remove();
      break;
    case 'D-23':
      phone
        .querySelector('.tab')
        ?.insertAdjacentHTML('beforeend', `<span class="ibtn">${sketch("ic('more')")}</span>`);
      break;
    case 'G-39': {
      const rows = all('.li');
      const [whole, running, panjabi] = rows;
      if (whole && running) whole.before(running);
      const sub = (row: HTMLElement | undefined, html: string): void => {
        const line = row?.querySelector<HTMLElement>('.s');
        if (line) line.innerHTML = html;
      };
      sub(whole, `${n('5')} ডিসেম্বর · ${n('48')}টি লাইন · ${n('3')}টি বদলেছে`);
      sub(panjabi, `${n('20')} নভেম্বর · ${n('9')}টি লাইন · ${n('0')}টি বদলেছে`);
      break;
    }
    case 'D-26': {
      const lines = [
        `${n('15%')} ছাড় · ${n('14')}টি প্রোডাক্ট · ${n('5')} ডিসেম্বর থেকে`,
        `${n('৳200')} ছাড় · ${n('6')}টি প্রোডাক্ট · ${n('1')} ডিসেম্বর থেকে`,
        `${n('20%')} ছাড় · ${n('14')}টি প্রোডাক্ট`,
        `${n('10%')} ছাড় · ${n('8')}টি প্রোডাক্ট · ${n('25')} অক্টোবর শেষ`,
      ];
      all('.card').forEach((card, index) => {
        const state = card.querySelector<HTMLElement>('.st');
        if (state && state.textContent === 'চালু') state.textContent = 'চলছে';
        const line = card.children[1];
        if (line && lines[index]) line.innerHTML = lines[index];
        const name = card.querySelector('b');
        if (index === 1 && name) name.innerHTML = `শাড়িতে ${n('৳200')} ছাড়`;
      });
      break;
    }
    case 'D-28': {
      const lines = [
        `${n('7')}টি অর্ডার · মোট ${n('৳11,420')} · অ্যাকাউন্ট আছে`,
        `${n('3')}টি অর্ডার · মোট ${n('৳3,750')}`,
        `${n('1')}টি অর্ডার · মোট ${n('৳1,250')}`,
        `${n('12')}টি অর্ডার · মোট ${n('৳18,600')} · অ্যাকাউন্ট আছে`,
      ];
      all('.li .s').forEach((line, index) => {
        if (lines[index]) line.innerHTML = lines[index];
      });
      break;
    }
    case 'D-29':
      customer();
      break;
    case 'D-30': {
      customer();
      const dialog = all('div').find((node) => node.style.transform === 'translateY(-50%)');
      const body = dialog?.children[1];
      if (body)
        body.textContent =
          'নাম, ফোন, ঠিকানা, সেভ করা ঠিকানা আর স্টোরফ্রন্ট অ্যাকাউন্ট মুছে যাবে, আর ফেরত আনা যাবে না। অর্ডারগুলো থাকবে তাদের আইটেম আর টাকার হিসাব নিয়ে, কাস্টমারের তথ্য ছাড়া।';
      break;
    }
    case 'D-31': {
      const heading = all('div').find(
        (node) => node.children.length === 0 && node.textContent === 'প্রোডাক্ট',
      );
      heading?.nextElementSibling?.remove();
      heading?.remove();
      const found = all('.li .s.num')[0];
      if (found) {
        found.classList.remove('num');
        found.innerHTML = `${n('01711234567')} · ${n('7')}টি অর্ডার`;
      }
      break;
    }
  }
}

/**
 * The sketch's sample photos, and any picture drawn as a background, as the app's empty photo tiles. And a number the
 * sketch wraps in `.num` inside a flex row ("গ্যালারি থেকে 3টি ছবি এসেছে", "পরের ধাপ · 3টি ছবি") gets the row's gap on
 * both sides, "3 টি": the line is joined back into one run of text, as the words are written.
 */
function greyPhotos(id: string): void {
  const phone = document.querySelector(`.device[data-id="${id}"] .phone`);
  for (const photo of Array.from(phone?.querySelectorAll<HTMLElement>('.ph') ?? []))
    photo.style.background = '#e8efed';
  for (const box of Array.from(
    phone?.querySelectorAll<HTMLElement>('[style*="sample-photos"]') ?? [],
  ))
    box.style.background = '#e8efed';
  const inline = (node: ChildNode | null): boolean =>
    node !== null &&
    (node.nodeType === Node.TEXT_NODE || (node instanceof HTMLElement && node.matches('span.num')));
  for (const num of Array.from(phone?.querySelectorAll<HTMLElement>('span.num') ?? [])) {
    const row = num.parentElement;
    if (!row || !getComputedStyle(row).display.includes('flex')) continue;
    let start: ChildNode = num;
    while (inline(start.previousSibling) && start.previousSibling) start = start.previousSibling;
    let end: ChildNode = num;
    while (inline(end.nextSibling) && end.nextSibling) end = end.nextSibling;
    if (start === end) continue;
    const run = document.createElement('span');
    row.insertBefore(run, start);
    let node: ChildNode | null = start;
    while (node) {
      const next: ChildNode | null = node === end ? null : node.nextSibling;
      run.appendChild(node);
      node = next;
    }
  }
}

/** A pixel drifts when its colour is further than this (0-255, the largest of R, G, B) from every pixel near it. */
const COLOUR_TOLERANCE = 48;
/** The share of a screen's pixels that may drift. */
const DRIFT_LIMIT = 0.02;
/** The side of the square, in dp, in which drift may not crowd, and the share of it that may drift. */
const WINDOW_DP = 16;
const WINDOW_LIMIT = 0.25;

const here = dirname(fileURLToPath(import.meta.url));
const SKETCH_HTML = resolve(here, '../../../docs/brand/lytro-seller-app-v2.html');
const REFERENCES = join(here, 'sketch');
// React Native's own types widen the environment's values to any, so each is read as text or nothing.
function setting(name: string): string | undefined {
  const value: unknown = env[name];
  return typeof value === 'string' && value !== '' ? value : undefined;
}
const androidHome = setting('ANDROID_HOME');
const ADB = setting('ADB') ?? (androidHome ? join(androidHome, 'platform-tools', 'adb') : 'adb');
const PACKAGE = 'app.lytro.seller';
/** A cold start loads the JavaScript before the first screen shows; later screens open in the running app. */
const COLD_START_MS = 8000;
/** A density change reaches a newly started app late; started sooner, it measures text at the old density. */
const DENSITY_SETTLE_MS = 5000;

function adb(...args: string[]): Buffer {
  return execFileSync(ADB, args, { maxBuffer: 64 * 1024 * 1024 });
}

function sleep(ms: number): Promise<void> {
  return new Promise((done) => setTimeout(done, ms));
}

/** Draws each sketch screen alone, square-cornered, at 3x: 1080 x 2400, as the phone's own screenshot. */
async function drawSketch(only: readonly string[]): Promise<void> {
  mkdirSync(REFERENCES, { recursive: true });
  const browser = await chromium.launch();
  const page = await browser.newPage({
    viewport: { width: 1200, height: 1000 },
    deviceScaleFactor: SCALE,
  });
  for (const screen of SCREENS.filter((each) => only.length === 0 || only.includes(each.id))) {
    // A query of its own each time: the sketch draws the screen in its address's hash only as the page loads.
    await page.goto(`${pathToFileURL(SKETCH_HTML).href}?screen=${screen.id}#${screen.id}`, {
      waitUntil: 'networkidle',
    });
    await page.addStyleTag({ content: '.phone{border-radius:0 !important}' });
    // C2: several edits run in turn (the screen's own, then the photos as grey tiles).
    for (const edit of [screen.edit ?? []].flat()) await page.evaluate(edit, screen.id);
    await page.evaluate(() => document.fonts.ready.then(() => undefined));
    const file = join(REFERENCES, `${screen.id}-${screen.title}.png`);
    await page.locator(`.device[data-id="${screen.id}"] .phone`).screenshot({ path: file });
    // PR D: where a sheet starts, for its bands (sheetAt).
    const sheetTop = await page.evaluate(
      (id) =>
        document.querySelector<HTMLElement>(`.device[data-id="${id}"] .sheet`)?.offsetTop ?? null,
      screen.id,
    );
    console.log(`drew ${file}${sheetTop === null ? '' : ` (sheet at ${String(sheetTop)} dp)`}`);
  }
  await browser.close();
}

/** Android's own bars on the attached phone, in pixels: the status bar's bottom and the navigation bar's top. */
function systemBars(): { top: number; bottom: number } {
  const dump = adb('shell', 'dumpsys', 'window').toString();
  const frame = (kind: string): number[] | null => {
    const match = new RegExp(`type=${kind} frame=\\[(\\d+),(\\d+)\\]\\[(\\d+),(\\d+)\\]`).exec(
      dump,
    );
    return match ? match.slice(1).map(Number) : null;
  };
  const status = frame('statusBars');
  const navigation = frame('navigationBars');
  return { top: status?.[3] ?? 0, bottom: navigation?.[1] ?? HEIGHT * SCALE };
}

async function shootApp(screen: Screen): Promise<Buffer> {
  adb(
    'shell',
    'am',
    'start',
    '-W',
    '-a',
    'android.intent.action.VIEW',
    '-d',
    `lytro://preview/${screen.id}`,
    PACKAGE,
  );
  // A slow emulator takes its time to draw the next screen.
  await sleep(4000);
  return adb('exec-out', 'screencap', '-p');
}

interface Verdict {
  drift: number;
  /** The most crowded WINDOW_DP square's share of drift, and where it is (dp from the compared area's top left). */
  crowd: { share: number; x: number; y: number };
  sideBySide: string;
}

/**
 * In the browser, for its canvas: both images to 1 dp per pixel over the compared rows, each pixel matched against
 * the other side's within 1 dp, and the three panels (sketch, app, drift in red) side by side.
 */
async function judge(
  page: Page,
  sketch: Buffer,
  app: Buffer,
  rows: { sketchTop: number; appTop: number; height: number },
  title: string,
): Promise<Verdict> {
  return page.evaluate(
    async ({ sketchUrl, appUrl, rows, title, scale, tolerance, window }) => {
      const load = async (url: string): Promise<HTMLImageElement> => {
        const image = new Image();
        image.src = url;
        await image.decode();
        return image;
      };
      const [sketchImage, appImage] = await Promise.all([load(sketchUrl), load(appUrl)]);
      const width = sketchImage.width / scale;
      const height = Math.floor(rows.height / scale);
      const small = (image: HTMLImageElement, top: number): Uint8ClampedArray => {
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const context = canvas.getContext('2d');
        if (context === null) throw new Error('no canvas');
        context.imageSmoothingQuality = 'high';
        context.drawImage(image, 0, top, image.width, height * scale, 0, 0, width, height);
        return context.getImageData(0, 0, width, height).data;
      };
      const a = small(sketchImage, rows.sketchTop);
      const b = small(appImage, rows.appTop);
      const distance = (x: Uint8ClampedArray, i: number, y: Uint8ClampedArray, j: number): number =>
        Math.max(
          Math.abs((x[i] ?? 0) - (y[j] ?? 0)),
          Math.abs((x[i + 1] ?? 0) - (y[j + 1] ?? 0)),
          Math.abs((x[i + 2] ?? 0) - (y[j + 2] ?? 0)),
        );
      const nearest = (
        x: Uint8ClampedArray,
        y: Uint8ClampedArray,
        px: number,
        py: number,
      ): number => {
        let best = 255;
        for (let dy = -1; dy <= 1; dy += 1) {
          for (let dx = -1; dx <= 1; dx += 1) {
            const qx = px + dx;
            const qy = py + dy;
            if (qx < 0 || qy < 0 || qx >= width || qy >= height) continue;
            best = Math.min(best, distance(x, (py * width + px) * 4, y, (qy * width + qx) * 4));
          }
        }
        return best;
      };
      const drifted = new Uint8Array(width * height);
      let count = 0;
      for (let py = 0; py < height; py += 1) {
        for (let px = 0; px < width; px += 1) {
          if (Math.max(nearest(a, b, px, py), nearest(b, a, px, py)) > tolerance) {
            drifted[py * width + px] = 1;
            count += 1;
          }
        }
      }

      // The most crowded square, from running sums.
      const sums = new Uint32Array((width + 1) * (height + 1));
      for (let py = 0; py < height; py += 1) {
        for (let px = 0; px < width; px += 1) {
          sums[(py + 1) * (width + 1) + px + 1] =
            (drifted[py * width + px] ?? 0) +
            (sums[py * (width + 1) + px + 1] ?? 0) +
            (sums[(py + 1) * (width + 1) + px] ?? 0) -
            (sums[py * (width + 1) + px] ?? 0);
        }
      }
      const crowd = { share: 0, x: 0, y: 0 };
      for (let py = 0; py + window <= height; py += 2) {
        for (let px = 0; px + window <= width; px += 2) {
          const at = (x: number, y: number): number => sums[y * (width + 1) + x] ?? 0;
          const inside =
            at(px + window, py + window) - at(px, py + window) - at(px + window, py) + at(px, py);
          const share = inside / (window * window);
          if (share > crowd.share) Object.assign(crowd, { share, x: px, y: py });
        }
      }

      // Sketch | app | drift, each at 2 px per dp, under a title line.
      const panel = 720;
      const panelHeight = (sketchImage.height / scale) * 2;
      const head = 56;
      const sheet = document.createElement('canvas');
      sheet.width = panel * 3 + 40;
      sheet.height = panelHeight + head;
      const context = sheet.getContext('2d');
      if (context === null) throw new Error('no canvas');
      context.fillStyle = '#e6e9e8';
      context.fillRect(0, 0, sheet.width, sheet.height);
      context.fillStyle = '#10201f';
      context.font = '600 26px Roboto, sans-serif';
      context.fillText(
        `${title}   sketch | app | drift ${((count / (width * height)) * 100).toFixed(2)}%`,
        12,
        38,
      );
      context.drawImage(sketchImage, 0, head, panel, panelHeight);
      context.drawImage(
        appImage,
        panel + 20,
        head,
        panel,
        (appImage.height / appImage.width) * panel,
      );
      const x0 = panel * 2 + 40;
      context.globalAlpha = 0.35;
      context.drawImage(appImage, x0, head, panel, (appImage.height / appImage.width) * panel);
      context.globalAlpha = 1;
      context.fillStyle = '#e00000';
      const top = head + (rows.appTop / scale) * 2;
      for (let py = 0; py < height; py += 1) {
        for (let px = 0; px < width; px += 1) {
          if (drifted[py * width + px]) context.fillRect(x0 + px * 2, top + py * 2, 2, 2);
        }
      }
      return { drift: count / (width * height), crowd, sideBySide: sheet.toDataURL('image/png') };
    },
    {
      sketchUrl: `data:image/png;base64,${sketch.toString('base64')}`,
      appUrl: `data:image/png;base64,${app.toString('base64')}`,
      rows,
      title,
      scale: SCALE,
      tolerance: COLOUR_TOLERANCE,
      window: WINDOW_DP,
    },
  );
}

/** A band's rows in the sketch's image and the app's, by where the band is anchored (Screen.bands). */
function bandRows(
  band: { from: number; to: number; anchor: 'top' | 'middle' | 'bottom' },
  bars: { top: number; bottom: number },
): { sketchTop: number; appTop: number; height: number } {
  let sketchTop = band.from * SCALE;
  let height = (band.to - band.from) * SCALE;
  let appTop =
    band.anchor === 'top'
      ? bars.top + (band.from - SKETCH_STATUS_DP) * SCALE
      : band.anchor === 'middle'
        ? band.from * SCALE
        : bars.bottom - (HEIGHT - SKETCH_GESTURE_DP - band.from) * SCALE;
  // Inside Android's own bars only.
  if (appTop < bars.top) {
    const cut = bars.top - appTop;
    sketchTop += cut;
    appTop += cut;
    height -= cut;
  }
  height = Math.max(0, Math.min(height, bars.bottom - appTop));
  return { sketchTop, appTop, height };
}

async function compareApp(
  outDir: string,
  saved: boolean,
  only: readonly string[],
): Promise<boolean> {
  const size = adb('shell', 'wm', 'size').toString();
  const wanted = `${String(WIDTH * SCALE)}x${String(HEIGHT * SCALE)}`;
  if (!size.includes(wanted)) {
    throw new Error(`The phone must be ${wanted}: ${size.trim()}`);
  }
  const density = String(160 * SCALE);
  const densityNow = adb('shell', 'wm', 'density').toString();
  // An app that measured its text at another density draws it at this one, and a line's last word drops out: so
  // a new density settles before the app starts, and the app starts fresh, with time for the cold start.
  if (!new RegExp(`(Override|Physical) density: ${density}\\s*$`).test(densityNow.trim())) {
    adb('shell', 'wm', 'density', density);
    await sleep(DENSITY_SETTLE_MS);
  }
  if (!saved) {
    adb('shell', 'am', 'force-stop', PACKAGE);
    // Into the splash, not a screen of words: an app cold-started straight into words under an overridden density
    // measures them short (React Native), and the screens opened after it measure them right.
    adb(
      'shell',
      'am',
      'start',
      '-a',
      'android.intent.action.VIEW',
      '-d',
      'lytro://preview/C-01',
      PACKAGE,
    );
    await sleep(COLD_START_MS);
  }
  mkdirSync(outDir, { recursive: true });
  const bars = systemBars();
  const browser = await chromium.launch();
  const page = await browser.newPage();
  let passed = true;
  for (const screen of SCREENS.filter((each) => only.length === 0 || only.includes(each.id))) {
    const reference = join(REFERENCES, `${screen.id}-${screen.title}.png`);
    if (!existsSync(reference))
      throw new Error(`No reference ${reference}: run "node compare/compare.ts sketch"`);
    const shotFile = join(outDir, `${screen.id}-${screen.title}-app.png`);
    const shot = saved ? readFileSync(shotFile) : await shootApp(screen);
    if (!saved) writeFileSync(shotFile, shot);
    const appBottom = bars.bottom;
    const file = join(outDir, `${screen.id}-${screen.title}-side-by-side.png`);
    let verdict: Verdict;
    // B2's sheets and dialogs are judged in bands (Screen.bands); C's screens with a foot (Screen.foot).
    if (screen.bands) {
      const bands = screen.bands.map((band) => bandRows(band, bars));
      // Each band judged on its own; the screen's drift is theirs together, its crowding the worst of them.
      const verdicts: Verdict[] = [];
      for (const rows of bands)
        verdicts.push(
          await judge(page, readFileSync(reference), shot, rows, `${screen.id} ${screen.title}`),
        );
      const total = bands.reduce((sum, rows) => sum + rows.height, 0);
      verdict = {
        drift:
          verdicts.reduce((sum, each, index) => sum + each.drift * (bands[index]?.height ?? 0), 0) /
          total,
        crowd: verdicts.reduce(
          (worst, each) => (each.crowd.share > worst.share ? each.crowd : worst),
          {
            share: 0,
            x: 0,
            y: 0,
          },
        ),
        sideBySide: verdicts[0]?.sideBySide ?? '',
      };
      verdicts.forEach((each, index) => {
        writeFileSync(
          index === 0 ? file : file.replace(/\.png$/, `-${String(index + 1)}.png`),
          Buffer.from(each.sideBySide.replace(/^data:image\/png;base64,/, ''), 'base64'),
        );
      });
      if (verdicts.length > 1)
        console.log(
          `  bands: ${verdicts
            .map(
              (each, index) =>
                `${String(screen.bands?.[index]?.from)}-${String(screen.bands?.[index]?.to)} dp ${(each.drift * 100).toFixed(2)}% (crowd ${(each.crowd.share * 100).toFixed(0)}%)`,
            )
            .join(', ')}`,
        );
    } else {
      const rows = screen.fullBleed
        ? { sketchTop: bars.top, appTop: bars.top, height: appBottom - bars.top }
        : {
            sketchTop: SKETCH_STATUS_DP * SCALE,
            appTop: bars.top,
            height: Math.min(
              appBottom - bars.top,
              (HEIGHT - SKETCH_STATUS_DP - SKETCH_GESTURE_DP) * SCALE,
              (screen.contentDp ?? HEIGHT) * SCALE,
            ),
          };
      const above = (screen.foot?.aboveDp ?? 0) * SCALE;
      const footRows = screen.foot
        ? {
            sketchTop: (HEIGHT - SKETCH_GESTURE_DP) * SCALE - above - screen.foot.dp * SCALE,
            appTop: appBottom - above - screen.foot.dp * SCALE,
            height: screen.foot.dp * SCALE,
          }
        : null;
      if (footRows) rows.height = Math.min(rows.height, footRows.appTop - rows.appTop);
      const sketchShot = readFileSync(reference);
      verdict = await judge(page, sketchShot, shot, rows, `${screen.id} ${screen.title}`);
      writeFileSync(
        file,
        Buffer.from(verdict.sideBySide.replace(/^data:image\/png;base64,/, ''), 'base64'),
      );
      if (footRows) {
        const foot = await judge(
          page,
          sketchShot,
          shot,
          footRows,
          `${screen.id} ${screen.title} foot`,
        );
        writeFileSync(
          join(outDir, `${screen.id}-${screen.title}-foot-side-by-side.png`),
          Buffer.from(foot.sideBySide.replace(/^data:image\/png;base64,/, ''), 'base64'),
        );
        verdict.drift =
          (verdict.drift * rows.height + foot.drift * footRows.height) /
          (rows.height + footRows.height);
        if (foot.crowd.share > verdict.crowd.share)
          verdict.crowd = { ...foot.crowd, y: foot.crowd.y + Math.round(rows.height / SCALE) };
      }
    }
    const ok = verdict.drift <= DRIFT_LIMIT && verdict.crowd.share <= WINDOW_LIMIT;
    passed &&= ok;
    const crowd = verdict.crowd;
    console.log(
      `  crowded at ${String(crowd.x)},${String(crowd.y)} dp: ${(crowd.share * 100).toFixed(0)}% of ${String(WINDOW_DP)}x${String(WINDOW_DP)} dp`,
    );
    console.log(
      `${ok ? 'PASS' : 'FAIL'} ${screen.id} ${screen.title}: ${(verdict.drift * 100).toFixed(2)}% drift  ${file}`,
    );
  }
  await browser.close();
  return passed;
}

// C2: `--only=D-19,D-23` (or the ids after `sketch`) draws or compares just those screens.
const [command, ...rest] = argv.slice(2);
const onlyFlag = rest.find((each) => each.startsWith('--only='));
const ids = (onlyFlag ? onlyFlag.slice('--only='.length).split(',') : []).filter(Boolean);
if (command === 'sketch') {
  await drawSketch([...ids, ...rest.filter((each) => !each.startsWith('--'))]);
} else if (command === 'app') {
  const out = rest.find((each) => !each.startsWith('--'));
  const passed = await compareApp(resolve(out ?? join(here, 'out')), rest.includes('--saved'), ids);
  exit(passed ? 0 : 1);
} else {
  console.log('node compare/compare.ts sketch | app [out-dir]');
  exit(2);
}

/**
 * The seller app's screens beside the approved sketch (docs/brand/lytro-seller-app-v2.html), at the same size, failing
 * on real drift. Run on a computer with an Android emulator or phone attached (adb), from apps/seller-app:
 *
 *   node compare/compare.ts sketch          the reference images, drawn from the sketch (compare/sketch/*.png, kept)
 *   node compare/compare.ts app [out-dir]   the app's screens from a preview build, each laid beside its reference
 *   node compare/compare.ts app <out-dir> --saved   the same, judging the app's screenshots already in out-dir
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

interface Screen {
  /** The sketch's id, also the preview link's: lytro://preview/<id>. */
  id: string;
  title: string;
  /** Laid out from the top of the screen (the splash), not from under the status bar. */
  fullBleed?: boolean;
  /** How much of the content to compare, in dp, when the sketch draws something the app doesn't (the keyboard). */
  contentDp?: number;
  /**
   * How much of the screen, in dp above the sketch's gesture bar, sits on the phone's own bottom bar (a sheet, a fixed
   * button): compared from the bottom, the rest from the top.
   */
  bottomDp?: number;
  /** A change made to the sketch's screen before it is drawn, for what the build leaves out on purpose (runs in the page). */
  edit?: (id: string) => void;
}

const SCREENS: readonly Screen[] = [
  { id: 'C-01', title: 'splash', fullBleed: true },
  {
    id: 'O-01',
    title: 'welcome',
    // Google and Facebook are not offered in the app yet: their rows and অথবা lines go, and the phone field sits 22px
    // under the heading as on the sketch's other forms (C-03, C-05).
    edit: (id) => {
      const scroll = document.querySelector(`.device[data-id="${id}"] .scroll`);
      for (const row of Array.from(scroll?.children ?? [])) {
        const text = row.textContent;
        if (
          text.includes('গুগল দিয়ে') ||
          text.includes('ফেসবুক দিয়ে') ||
          text.trim().startsWith('অথবা')
        )
          row.remove();
      }
      const field = scroll?.querySelector<HTMLElement>('.tf');
      if (field) field.style.marginTop = '22px';
    },
  },
  // Above Gboard's "From Messages" chip (bottom 266 + 40) and the keyboard the sketch draws: 800 - 306 - 32.
  { id: 'O-02', title: 'code', contentDp: 462 },
  { id: 'C-05', title: 'password' },
  // PR B. The preview has no photos, so the sketch's are grey tiles, as an order without one shows; C-15 has no label
  // print (C-23 is a later PR).
  {
    id: 'C-11',
    title: 'home',
    // Down to the tab bar (800 - 96 - 32): the tabs are React Navigation's, outside the preview's screen.
    contentDp: 672,
    edit: (id) => {
      const phone = document.querySelector(`.device[data-id="${id}"] .phone`);
      for (const photo of Array.from(phone?.querySelectorAll<HTMLElement>('.ph') ?? []))
        photo.style.background = '#e8efed';
    },
  },
  {
    id: 'C-15',
    title: 'order',
    edit: (id) => {
      const phone = document.querySelector(`.device[data-id="${id}"] .phone`);
      for (const photo of Array.from(phone?.querySelectorAll<HTMLElement>('.ph') ?? []))
        photo.style.background = '#e8efed';
      const print = Array.from(phone?.querySelectorAll<HTMLElement>('.ibtn') ?? []).find((button) =>
        button.innerHTML.includes('M19 8H5c-1.66'),
      );
      print?.remove();
    },
  },
  // PR F. The sketch's dashed "depends on…" notes are the designer's, never the app's; the rest of each edit is named.
  { id: 'G-01', title: 'wallet-credits', contentDp: 672, edit: gEdit },
  { id: 'G-05', title: 'plan-basic-trial', edit: gEdit },
  { id: 'G-06', title: 'basic-pay', bottomDp: 446, edit: gEdit },
  { id: 'G-09', title: 'billing-trusted', edit: gEdit },
  { id: 'G-46', title: 'pay-lytro-nagad-send-money', bottomDp: 62, edit: gEdit },
  { id: 'G-46b', title: 'pay-lytro-bkash-send-money', bottomDp: 62, edit: gEdit },
  { id: 'G-56', title: 'pay-lytro-bank', bottomDp: 62, edit: gEdit },
];

/**
 * PR F's changes to the G screens before they are drawn (runs in the page, so it carries everything it uses):
 * - every screen: the dashed "depends on the Basic PR" notes go.
 * - G-01: the history rows read the web's own row words (money:row.*): the API names no SMS event, order number or
 *   product on a fee, so "SMS · নতুন অর্ডার", "অর্ডার ফি · #…" and "প্রোডাক্ট ফি · …" are drawn as "SMS চার্জ", "অর্ডার ফি"
 *   and "প্রোডাক্ট ফি".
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
    if (text.startsWith('অর্ডার ফি · #')) node.textContent = 'অর্ডার ফি';
    if (text.startsWith('প্রোডাক্ট ফি · ')) node.textContent = 'প্রোডাক্ট ফি';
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

const SCALE = 3;
const WIDTH = 360;
const HEIGHT = 800;
const SKETCH_STATUS_DP = 32;
const SKETCH_GESTURE_DP = 20;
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
async function drawSketch(): Promise<void> {
  mkdirSync(REFERENCES, { recursive: true });
  const browser = await chromium.launch();
  const page = await browser.newPage({
    viewport: { width: 1200, height: 1000 },
    deviceScaleFactor: SCALE,
  });
  for (const screen of SCREENS) {
    // A query of its own each time: the sketch draws the screen in its address's hash only as the page loads.
    await page.goto(`${pathToFileURL(SKETCH_HTML).href}?screen=${screen.id}#${screen.id}`, {
      waitUntil: 'networkidle',
    });
    await page.addStyleTag({ content: '.phone{border-radius:0 !important}' });
    if (screen.edit) await page.evaluate(screen.edit, screen.id);
    await page.evaluate(() => document.fonts.ready.then(() => undefined));
    const file = join(REFERENCES, `${screen.id}-${screen.title}.png`);
    await page.locator(`.device[data-id="${screen.id}"] .phone`).screenshot({ path: file });
    console.log(`drew ${file}`);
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
  await sleep(2500);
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

async function compareApp(outDir: string, saved: boolean): Promise<boolean> {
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
  for (const screen of SCREENS) {
    const reference = join(REFERENCES, `${screen.id}-${screen.title}.png`);
    if (!existsSync(reference))
      throw new Error(`No reference ${reference}: run "node compare/compare.ts sketch"`);
    const shotFile = join(outDir, `${screen.id}-${screen.title}-app.png`);
    const shot = saved ? readFileSync(shotFile) : await shootApp(screen);
    if (!saved) writeFileSync(shotFile, shot);
    const appBottom = bars.bottom;
    const contentHeight = Math.min(
      appBottom - bars.top,
      (HEIGHT - SKETCH_STATUS_DP - SKETCH_GESTURE_DP) * SCALE,
      (screen.contentDp ?? HEIGHT) * SCALE,
    );
    // A sheet or a fixed button sits on the phone's own bar, not under the content: the phone's bars are taller than the
    // sketch's (its status bar 32dp, its gesture bar 20dp), so that part is laid beside the sketch from the bottom.
    const bottom = (screen.bottomDp ?? 0) * SCALE;
    const bands: { name: string; rows: { sketchTop: number; appTop: number; height: number } }[] =
      screen.fullBleed
        ? [
            {
              name: '',
              rows: { sketchTop: bars.top, appTop: bars.top, height: appBottom - bars.top },
            },
          ]
        : [
            {
              name: '',
              rows: {
                sketchTop: SKETCH_STATUS_DP * SCALE,
                appTop: bars.top,
                height: contentHeight - bottom,
              },
            },
            ...(bottom > 0
              ? [
                  {
                    name: '-bottom',
                    rows: {
                      sketchTop: (HEIGHT - SKETCH_GESTURE_DP) * SCALE - bottom,
                      appTop: appBottom - bottom,
                      height: bottom,
                    },
                  },
                ]
              : []),
          ];
    for (const band of bands) {
      const verdict = await judge(
        page,
        readFileSync(reference),
        shot,
        band.rows,
        `${screen.id} ${screen.title}${band.name}`,
      );
      const file = join(outDir, `${screen.id}-${screen.title}${band.name}-side-by-side.png`);
      writeFileSync(
        file,
        Buffer.from(verdict.sideBySide.replace(/^data:image\/png;base64,/, ''), 'base64'),
      );
      const ok = verdict.drift <= DRIFT_LIMIT && verdict.crowd.share <= WINDOW_LIMIT;
      passed &&= ok;
      const crowd = verdict.crowd;
      console.log(
        `  crowded at ${String(crowd.x)},${String(crowd.y)} dp: ${(crowd.share * 100).toFixed(0)}% of ${String(WINDOW_DP)}x${String(WINDOW_DP)} dp`,
      );
      console.log(
        `${ok ? 'PASS' : 'FAIL'} ${screen.id} ${screen.title}${band.name}: ${(verdict.drift * 100).toFixed(2)}% drift  ${file}`,
      );
    }
  }
  await browser.close();
  return passed;
}

const [command, out, flag] = argv.slice(2);
if (command === 'sketch') {
  await drawSketch();
} else if (command === 'app') {
  const passed = await compareApp(resolve(out ?? join(here, 'out')), flag === '--saved');
  exit(passed ? 0 : 1);
} else {
  console.log('node compare/compare.ts sketch | app [out-dir]');
  exit(2);
}

import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { hubOfPath, hubPath } from '../src/lib/hubs';
import { isOlderThan } from '../src/lib/version';
import { PREVIEW_SCREENS, previewIdOf } from '../src/lib/preview-link';
import { shopPathOf } from '../src/lib/shop-path';
import { richParts, Words } from '../src/i18n';
import { shareRoute } from '../src/lib/share-route';
import { readPageMessage, sessionScript, webLinkAction } from '../src/lib/web-links';
import { PHONE_CHANNELS } from '../src/push/channels';

describe('the lowest app version (SA-16)', () => {
  it('blocks only an app older than the lowest one served', () => {
    expect(isOlderThan('1.0.0', '1.0.1')).toBe(true);
    expect(isOlderThan('1.2.0', '1.10.0')).toBe(true);
    expect(isOlderThan('1.0.0', '1.0.0')).toBe(false);
    expect(isOlderThan('2.0', '1.9.9')).toBe(false);
    expect(isOlderThan('1.0.0', null)).toBe(false);
    expect(isOlderThan('1.0.0', 'beta')).toBe(false);
  });
});

describe('the words (SA-11)', () => {
  it('opens in Bangla whatever the phone is set to, and switches on the EN chip', () => {
    const words = new Words();
    expect(words.current()).toBe('bn');
    expect(words.t('goOn')).toBe('এগিয়ে যান');
    const heard: string[] = [];
    words.subscribe(() => heard.push(words.current()));
    words.set('en');
    words.set('en');
    expect(words.t('goOn')).toBe('Continue');
    expect(words.t('codeLead', { phone: '01711234567' })).toBe(
      'A 6-digit code was sent to 01711234567',
    );
    expect(heard).toEqual(['en']);
  });

  it("splits the terms line into its words and its two links, as the web's", () => {
    expect(richParts(new Words().t('terms'))).toEqual([
      { text: 'আমি ', link: null },
      { text: 'টার্মস', link: 'terms' },
      { text: ' আর ', link: null },
      { text: 'প্রাইভেসি পলিসি', link: 'privacy' },
      { text: ' মেনে নিচ্ছি।', link: null },
    ]);
    expect(richParts('plain')).toEqual([{ text: 'plain', link: null }]);
  });
});

describe('a shop reached in the web view', () => {
  it("is a shop's page, never one of the dashboard's own pages", () => {
    expect(shopPathOf('/megh')).toBe('megh');
    expect(shopPathOf('/megh/orders?tab=new')).toBe('megh');
    expect(shopPathOf('/megh/settings')).toBeNull();
    expect(shopPathOf('/staff-sign-in')).toBeNull();
    expect(shopPathOf('/shops')).toBeNull();
    expect(shopPathOf('/forgot-password?phone=1')).toBeNull();
    expect(shopPathOf('/create-shop')).toBeNull();
  });
});

describe('the preview build (compare/)', () => {
  it('opens only the screens the comparison draws', () => {
    expect(previewIdOf('lytro://preview/O-01b')).toBe('O-01b');
    expect(previewIdOf('lytro://preview/o-01c')).toBe('O-01c');
    expect(previewIdOf('lytro://preview/O-01')).toBeNull();
    expect(previewIdOf('lytro://preview/c-05')).toBe('C-05');
    expect(previewIdOf('lytro://preview/X-99')).toBeNull();
    expect(previewIdOf('lytro://new-order')).toBeNull();
    expect(previewIdOf('lytro://preview/OQ-P1/x')).toBeNull();
  });

  it('opens every screen it lists, whatever the shape of its id (OQ-P1, OQ-ST1, OQ-D1, G-46b)', () => {
    for (const id of PREVIEW_SCREENS) {
      expect(previewIdOf(`lytro://preview/${id}`)).toBe(id);
      expect(previewIdOf(`lytro://preview/${id.toLowerCase()}`)).toBe(id);
    }
    expect(previewIdOf('lytro://preview/OQ-ST1')).toBe('OQ-ST1');
    expect(previewIdOf('lytro://preview/oq-p1')).toBe('OQ-P1');
  });

  // The route table, read as written: what the comparison asks for is listed, and every listed screen is drawn.
  const text = (path: string): string =>
    readFileSync(fileURLToPath(new URL(path, import.meta.url)), 'utf8');
  it('lists every screen the comparison compares', () => {
    const compare = text('../compare/compare.ts');
    const table = compare.slice(compare.indexOf('const SCREENS: readonly Screen[] = ['));
    const ids = [...table.slice(0, table.indexOf('\n];')).matchAll(/\bid: '([^']+)'/g)].map(
      (m) => m[1],
    );
    expect(ids.length).toBeGreaterThan(150);
    const listed: readonly string[] = PREVIEW_SCREENS;
    expect(ids.filter((id) => !listed.includes(id ?? ''))).toEqual([]);
  });

  it('draws every screen it lists (a case in the preview screen)', () => {
    const preview = text('../src/screens/preview.tsx');
    expect(PREVIEW_SCREENS.filter((id) => !preview.includes(`case '${id}':`))).toEqual([]);
  });
});

describe('the tabs (SA-11)', () => {
  it("opens each hub at the dashboard's own root", () => {
    expect(hubPath('megh', 'home')).toBe('/megh');
    expect(hubPath('megh', 'orders')).toBe('/megh/orders');
    expect(hubPath('megh', 'money')).toBe('/megh/balance');
  });

  it("finds the tab a notification's link belongs to", () => {
    expect(hubOfPath('megh', '/megh/orders/9f1c')).toBe('orders');
    expect(hubOfPath('megh', '/megh?chat=open')).toBe('home');
    expect(hubOfPath('megh', '/megh/products/new')).toBe('shop');
    expect(hubOfPath('megh', '/megh/settings/sms')).toBe('menu');
    expect(hubOfPath('megh', '/other/orders')).toBeNull();
  });
});

describe('the web view (SA-3, SA-6)', () => {
  const host = 'https://app.lytro.app';

  it("keeps the dashboard's pages, hands sign-in back to the app, and opens the rest outside", () => {
    expect(webLinkAction('https://app.lytro.app/megh/orders', host)).toBe('stay');
    expect(webLinkAction('https://app.lytro.app/sign-in?next=x', host)).toBe('signed-out');
    // The owner's fixes (item 4): another app's link opens that app, a web page a tab over the app.
    expect(webLinkAction('https://wa.me/8801711223344?text=hi', host)).toBe('app');
    expect(webLinkAction('https://megh.lytro.app/', host)).toBe('tab');
    expect(webLinkAction('tel:01711223344', host)).toBe('app');
    expect(webLinkAction('about:blank', host)).toBe('stay');
  });

  it("hands the page the session's token and reads the page's own back", () => {
    const script = sessionScript('tok"en');
    expect(script).toContain('localStorage.setItem("lytro.tenant.csrf","tok\\"en")');
    expect(sessionScript(null)).not.toContain('localStorage.setItem(');
    // A token the page stores later (the web's staff sign-in moves on without loading again) is told to the app.
    expect(script).toContain('Storage.prototype.setItem=function(k,v)');
    expect(readPageMessage('{"type":"csrf","token":"abc"}')).toEqual({
      type: 'csrf',
      token: 'abc',
    });
    expect(readPageMessage('{"type":"csrf","token":5}')).toBeNull();
    expect(readPageMessage('not json')).toBeNull();
  });
});

describe('the Android channels (SELLER-APP-DESIGN §4.2)', () => {
  it("names the server's four versioned ids, the sharp tone on new orders only", () => {
    expect(PHONE_CHANNELS.map((channel) => channel.id)).toEqual([
      'new_order_v1',
      'payment_v1',
      'lytro_chat_v1',
      'other_v1',
    ]);
    expect(PHONE_CHANNELS.filter((channel) => channel.sound === 'new_order.wav')).toHaveLength(1);
    expect(PHONE_CHANNELS.filter((channel) => channel.high).map((channel) => channel.id)).toEqual([
      'new_order_v1',
    ]);
  });
});

describe('Share to Lytro (SELLER-APP-DESIGN §7e)', () => {
  it('sends a message to New order, photos to a new product and shortcuts to their screens', () => {
    expect(shareRoute('megh', { kind: 'text', text: 'নাম: রুমানা' })).toEqual({
      hub: 'orders',
      path: '/megh/orders/new',
    });
    expect(
      shareRoute('megh', { kind: 'images', uris: ['content://x/1'], mime: 'image/jpeg' }),
    ).toEqual({
      hub: 'shop',
      path: '/megh/products/new',
    });
    expect(shareRoute('megh', { kind: 'link', link: 'lytro://new-order?paste=1' })?.path).toBe(
      '/megh/orders/new?paste=1',
    );
    expect(shareRoute('megh', { kind: 'link', link: 'lytro://new-order' })?.path).toBe(
      '/megh/orders/new',
    );
    expect(shareRoute('megh', { kind: 'link', link: 'lytro://orders?search=1' })?.path).toBe(
      '/megh/orders?search=1',
    );
    expect(shareRoute('megh', { kind: 'link', link: 'lytro://share-shop' })?.path).toBe('/megh');
    expect(shareRoute('megh', { kind: 'link', link: 'lytro://elsewhere' })).toBeNull();
  });
});

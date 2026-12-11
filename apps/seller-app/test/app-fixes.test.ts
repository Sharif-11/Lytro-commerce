import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it, vi } from 'vitest';

// The owner's app fixes (2026-12-11): the rules behind each, as the screens use them.
vi.mock('../src/i18n', () => ({ currentLanguage: () => 'bn' }));

const { ChatAlerts, chatAlertLook, isChatPush } = await import('../src/push/chat-alerts');
const { routeOf } = await import('../src/hub/links');
const { linkWay, webLinkAction } = await import('../src/lib/web-links');
const { coversCountry } = await import('../src/catalogue/rules');
const { withUnit } = await import('../src/stock/words');
const { bw } = await import('../src/billing/words');
const { hw } = await import('../src/hub/words');
const { cw } = await import('../src/catalogue/words');
type DeliverySettings = import('../src/catalogue/model').DeliverySettings;

describe("item 3: Lytro's chat answer while the app is open", () => {
  it('knows the chat push by its tag or its link', () => {
    expect(isChatPush({ tag: 'chat', url: '/megh?chat=open' })).toBe(true);
    expect(isChatPush({ url: '/megh?chat=open' })).toBe(true);
    expect(isChatPush({ tag: 'b1c2', url: '/megh/orders/1', kind: 'order_new' })).toBe(false);
    expect(isChatPush({ tag: 'test', url: '/megh' })).toBe(false);
    expect(isChatPush(undefined)).toBe(false);
  });

  it('is quiet on the chat screen; elsewhere its sound plays under the app banner, the badge stays the bell', () => {
    expect(chatAlertLook(true)).toEqual({
      shouldPlaySound: false,
      shouldSetBadge: false,
      shouldShowBanner: false,
      shouldShowList: false,
    });
    expect(chatAlertLook(false)).toEqual({
      shouldPlaySound: true,
      shouldSetBadge: false,
      shouldShowBanner: false,
      shouldShowList: true,
    });
  });

  it('counts the chat screen open until it leaves, once, and tells each listener', () => {
    const alerts = new ChatAlerts();
    const leave = alerts.enterChat();
    expect(alerts.chatOpen).toBe(true);
    leave();
    leave();
    expect(alerts.chatOpen).toBe(false);
    const heard: string[] = [];
    const off = alerts.listen((alert) => heard.push(alert.body));
    alerts.arrived({ title: 'Lytro', body: 'কানেক্ট হয়ে গেছে?', id: 'n1', at: 1 });
    off();
    alerts.arrived({ title: 'Lytro', body: 'আর একটা', id: 'n2', at: 2 });
    expect(heard).toEqual(['কানেক্ট হয়ে গেছে?']);
  });

  it('a tapped chat push opens the chat, not Home', () => {
    expect(routeOf('megh', '/megh?chat=open')).toEqual({ screen: 'Chat' });
    expect(routeOf('megh', '/megh')).toEqual({ screen: 'Home' });
  });
});

describe('item 4: links leave the app only for another app', () => {
  it("opens another app's link in that app, and a web page in a tab over the app", () => {
    expect(linkWay('tel:01711223344')).toBe('app');
    expect(linkWay('https://wa.me/8801711223344?text=hi')).toBe('app');
    expect(linkWay('https://www.facebook.com/sharer/sharer.php?u=x')).toBe('app');
    expect(linkWay('https://www.youtube.com/playlist?list=x')).toBe('app');
    expect(linkWay('https://lytro.app/terms')).toBe('tab');
    expect(linkWay('https://pay.lytro.app/p/abc?w=bkash')).toBe('tab');
    expect(linkWay('https://megh.lytro.app/')).toBe('tab');
  });

  it("keeps the dashboard's frames in its page and sends the rest by linkWay", () => {
    const host = 'https://app.lytro.app';
    expect(
      webLinkAction('https://challenges.cloudflare.com/cdn-cgi/challenge-platform/x', host),
    ).toBe('stay');
    expect(webLinkAction('https://megh.lytro.app/', host)).toBe('tab');
    expect(webLinkAction('https://wa.me/8801711223344', host)).toBe('app');
  });
});

describe('items 5 and 6: the words', () => {
  it('says আনলিমিটেড for no limit and সিলেক্ট করুন for choose', () => {
    expect(bw('noLimit')).toBe('আনলিমিটেড');
    expect(hw('fPickDates')).toBe('তারিখ সিলেক্ট করুন');
    expect(hw('crOtherCourier')).toBe('অন্য কুরিয়ার সিলেক্ট করুন');
  });

  it('has no বাছুন and no সীমা নেই left in the app', () => {
    const files: string[] = [];
    const walk = (dir: string): void => {
      for (const name of readdirSync(dir)) {
        const path = join(dir, name);
        if (statSync(path).isDirectory()) walk(path);
        else if (/\.tsx?$/.test(name)) files.push(path);
      }
    };
    walk(fileURLToPath(new URL('../src', import.meta.url)));
    const found = files.filter((path) => /বাছুন|সীমা নেই/.test(readFileSync(path, 'utf8')));
    expect(found).toEqual([]);
  });
});

describe("item 10: a product's delivery, as the web says it", () => {
  const zone = (id: string, extra: { isFallback?: boolean; noDelivery?: boolean } = {}) => ({
    id,
    label: { bn: id, en: id },
    noDelivery: extra.noDelivery ?? false,
    isFallback: extra.isFallback ?? false,
  });
  const settings = (zones: ReturnType<typeof zone>[]): DeliverySettings => ({
    homeArea: { kind: 'city' },
    zones,
  });

  it('reads সারা বাংলাদেশ when the shop goes everywhere, or before its settings are read', () => {
    expect(coversCountry(null)).toBe(true);
    expect(coversCountry(settings([zone('dhaka'), zone('out', { isFallback: true })]))).toBe(true);
    expect(cw('zonesCountry')).toBe('সারা বাংলাদেশ');
    expect(cw('zonesSomeT')).toBe('নির্দিষ্ট কিছু এলাকা');
  });

  it("says the shop's own reach when it refuses somewhere or has no zone for everywhere else", () => {
    expect(
      coversCountry(settings([zone('dhaka'), zone('out', { isFallback: true, noDelivery: true })])),
    ).toBe(false);
    expect(coversCountry(settings([zone('dhaka')]))).toBe(false);
    expect(cw('zonesAllShop')).toBe('শপ যেখানে ডেলিভারি দেয়');
  });
});

describe("item 18: the stock line names the product's unit", () => {
  it('writes the count with its unit, or alone from a server that sends none', () => {
    expect(cw('canSell', { n: withUnit(10, 'piece') })).toBe('10 পিস বিক্রি করা যাবে');
    expect(cw('canSell', { n: withUnit(2.5, 'kg') })).toBe('2.5 কেজি বিক্রি করা যাবে');
    expect(cw('canSell', { n: withUnit(0, 'piece') })).toBe('0 পিস বিক্রি করা যাবে');
    expect(withUnit(5, undefined)).toBe('5');
  });
});

describe('New order: the Idempotency-Key POST /orders needs (the owner, 2026-12-11)', () => {
  it('keeps the key for the same order sent again, and makes a new one for a changed order', async () => {
    const { attemptFor } = await import('../src/hub/order-key');
    let made = 0;
    const next = (): string => `k${String(++made)}`;
    const first = attemptFor(null, '{"a":1}', next);
    expect(first).toEqual({ sent: '{"a":1}', key: 'k1' });
    expect(attemptFor(first, '{"a":1}', next)).toBe(first);
    expect(attemptFor(first, '{"a":2}', next)).toEqual({ sent: '{"a":2}', key: 'k2' });
  });

  it('sends the key as the Idempotency-Key header', async () => {
    const { HubApi } = await import('../src/hub/hub-api');
    const calls: { path: string; init: RequestInit }[] = [];
    const api = {
      request: (path: string, init: RequestInit) => {
        calls.push({ path, init });
        return Promise.resolve({ id: 'o1', orderNumber: '1' });
      },
    };
    await new HubApi(api as never).create({ items: [] } as never, 'key-1');
    expect(calls[0]?.path).toBe('/orders');
    expect(calls[0]?.init.method).toBe('POST');
    expect((calls[0]?.init.headers as Record<string, string>)['Idempotency-Key']).toBe('key-1');
  });
});

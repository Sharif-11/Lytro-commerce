import { Script } from 'node:vm';
import { describe, expect, it } from 'vitest';
import { removingWorkerSource } from '../src/lib/app/service-worker';
import { mainAddressTarget, movedOrderTarget } from '../src/lib/request-path';

// SHOP-LINK-CHANGE-DESIGN SLC-3, SLC-14, §8 (approved by the owner 2026-12-29).

describe('an old link still working (SLC-3)', () => {
  // The server names the shop's current link as the main address of an old link's host.
  const current = {
    mainHost: 'megh-fashion.lytro.app',
    publicOrigin: 'https://megh-fashion.lytro.app',
  };

  it('leads every path and query to the same page at the new link', () => {
    expect(
      mainAddressTarget(
        'meghfashion981-gmail-com.lytro.app',
        current,
        '/p/kurti',
        '?v=2&fbclid=ad',
      ),
    ).toBe('https://megh-fashion.lytro.app/p/kurti?v=2&fbclid=ad');
    expect(
      mainAddressTarget('meghfashion981-gmail-com.lytro.app', current, '/track/K7F2M9QX', ''),
    ).toBe('https://megh-fashion.lytro.app/track/K7F2M9QX');
    expect(mainAddressTarget('megh-fashion.lytro.app', current, '/p/kurti', '')).toBeNull();
  });

  it('leads straight to the own domain while it serves, in one hop (SLC-13)', () => {
    const domain = { mainHost: 'megh.com', publicOrigin: 'https://megh.com' };
    expect(mainAddressTarget('meghfashion981-gmail-com.lytro.app', domain, '/c/saree', '')).toBe(
      'https://megh.com/c/saree',
    );
  });
});

describe('a tracking or payment link after the old link stopped (SLC-14)', () => {
  it("opens the same page at the order's shop's current address", () => {
    expect(
      movedOrderTarget(
        'megh.lytro.app',
        'https://megh-fashion.lytro.app',
        '/order/K7F2M9QX',
        '?pay=failed',
      ),
    ).toBe('https://megh-fashion.lytro.app/order/K7F2M9QX?pay=failed');
  });

  it('stays when no shop has the order, or the address found is the one asked on', () => {
    expect(movedOrderTarget('megh.lytro.app', null, '/track/K7F2M9QX', '')).toBeNull();
    expect(
      movedOrderTarget(
        'megh-fashion.lytro.app',
        'https://megh-fashion.lytro.app',
        '/track/K7F2M9QX',
        '',
      ),
    ).toBeNull();
  });
});

describe("an old link's service worker (§8)", () => {
  it('drops what was kept, removes itself and reloads the pages it looked after', async () => {
    const listeners: Record<string, (event: unknown) => void> = {};
    const deleted: string[] = [];
    const navigated: string[] = [];
    let unregistered = false;
    let skipped = false;
    const context = {
      self: {
        addEventListener: (type: string, listener: (event: unknown) => void) => {
          listeners[type] = listener;
        },
        skipWaiting: () => {
          skipped = true;
          return Promise.resolve();
        },
        registration: {
          unregister: () => {
            unregistered = true;
            return Promise.resolve(true);
          },
        },
        clients: {
          matchAll: () =>
            Promise.resolve([
              {
                url: 'https://meghfashion981-gmail-com.lytro.app/p/kurti',
                navigate: (url: string) => {
                  navigated.push(url);
                  return Promise.resolve();
                },
              },
            ]),
        },
      },
      caches: {
        keys: () => Promise.resolve(['frame-build-42', 'pages', 'photos']),
        delete: (name: string) => {
          deleted.push(name);
          return Promise.resolve(true);
        },
      },
    };
    new Script(removingWorkerSource()).runInNewContext(context);
    listeners['install']?.({});
    expect(skipped).toBe(true);
    let done: Promise<unknown> = Promise.resolve();
    listeners['activate']?.({
      waitUntil: (promise: Promise<unknown>) => {
        done = promise;
      },
    });
    await done;
    expect(deleted).toEqual(['frame-build-42', 'pages', 'photos']);
    expect(unregistered).toBe(true);
    expect(navigated).toEqual(['https://meghfashion981-gmail-com.lytro.app/p/kurti']);
  });
});

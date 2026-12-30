import { afterEach, describe, expect, it, vi } from 'vitest';
import { shopOfPath, withShopInPath } from '../src/session/shop-of-path';
import { TenantSession } from '../src/session/tenant-session';

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('the shop a page belongs to (TEN-31)', () => {
  it("is the first segment of a shop's page", () => {
    expect(shopOfPath('/megh/products')).toBe('megh');
    expect(shopOfPath('/megh')).toBe('megh');
  });

  it("is none on the dashboard's own pages", () => {
    for (const page of ['/checkout', '/sign-in', '/shops', '/staff-sign-in', '/']) {
      expect(shopOfPath(page)).toBeNull();
    }
  });

  it("is named on every call the session's client makes from that page", async () => {
    window.history.replaceState({}, '', '/megh/products');
    const fetchMock = vi
      .fn()
      .mockResolvedValue(
        new Response(JSON.stringify({ success: true, statusCode: 200, message: 'ok', data: {} })),
      );
    vi.stubGlobal('fetch', fetchMock);
    await new TenantSession().client.get('/me');
    const sent = new Headers((fetchMock.mock.calls[0]?.[1] as RequestInit | undefined)?.headers);
    expect(sent.get('x-lytro-shop')).toBe('megh');
  });
});

describe('a path opened by an old link still working (TEN-31, SLC-15)', () => {
  it('moves to the shop’s link now, the rest of the path, the query and the fragment kept', () => {
    expect(withShopInPath('/meghfashion981-gmail-com/settings/shop', 'megh-fashion')).toBe(
      '/megh-fashion/settings/shop',
    );
    expect(withShopInPath('/megh/orders/o-47?tab=items#notes', 'megh-fashion')).toBe(
      '/megh-fashion/orders/o-47?tab=items#notes',
    );
    expect(withShopInPath('/megh', 'megh-fashion')).toBe('/megh-fashion');
    expect(withShopInPath('/megh?x=1', 'megh-fashion')).toBe('/megh-fashion?x=1');
  });

  it('leaves the dashboard’s own pages and an empty path alone', () => {
    expect(withShopInPath('/sign-in?shop=megh', 'megh-fashion')).toBe('/sign-in?shop=megh');
    expect(withShopInPath('/', 'megh-fashion')).toBe('/');
  });

  it('remembers which shop /me was asked about', async () => {
    window.history.replaceState({}, '', '/meghfashion981-gmail-com/settings/shop');
    vi.stubGlobal(
      'fetch',
      vi
        .fn()
        .mockResolvedValue(
          new Response(JSON.stringify({ success: true, statusCode: 200, message: 'ok', data: {} })),
        ),
    );
    const session = new TenantSession();
    expect(session.shopMeAskedFor()).toBeNull();
    await session.refreshMe();
    expect(session.shopMeAskedFor()).toBe('meghfashion981-gmail-com');
  });
});

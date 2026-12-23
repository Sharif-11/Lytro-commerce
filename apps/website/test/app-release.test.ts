import { describe, expect, it } from 'vitest';
import { AppReleases, sizeInMegabytes } from '../src/lib/downloads/release';
import { SiteEnvironment } from '../src/lib/env';

// What counts as a release is checked once, in @lytronix/validators (test/listener-release.spec.ts); here, how the
// pages ask for it: the listener's at the bucket's root (SITE-PAGES-DESIGN §6), the seller app's in `seller/` (§6b).
const BASE = 'https://download.lytro.app';
const SELLER = `${BASE}/seller`;
const GOOD = {
  version: '1.2.3',
  file: 'lytro-listener-1.2.3.apk',
  sha256: 'a'.repeat(64),
  bytes: 9_000_000,
};
const SELLER_GOOD = {
  version: '1.0.3',
  file: 'lytro-1.0.3.apk',
  sha256: 'b'.repeat(64),
  bytes: 55_210_278,
};

function answering(body: unknown, status = 200): typeof fetch {
  return () => Promise.resolve(new Response(JSON.stringify(body), { status }));
}

function recording(body: unknown): { fetcher: typeof fetch; asked: string[] } {
  const asked: string[] = [];
  const fetcher = ((url: string) => {
    asked.push(url);
    return Promise.resolve(new Response(JSON.stringify(body)));
  }) as unknown as typeof fetch;
  return { fetcher, asked };
}

describe('sizeInMegabytes', () => {
  it('rounds, and never says 0', () => {
    expect(sizeInMegabytes(9 * 1024 * 1024)).toBe(9);
    expect(sizeInMegabytes(9.6 * 1024 * 1024)).toBe(10);
    expect(sizeInMegabytes(1000)).toBe(1);
  });

  it("says the seller app's 1.0.3 as 53 MB, as the page shows it", () => {
    expect(sizeInMegabytes(SELLER_GOOD.bytes)).toBe(53);
  });
});

describe('AppReleases', () => {
  it("asks the bucket for the listener's latest.json", async () => {
    const { fetcher, asked } = recording(GOOD);
    const release = await new AppReleases(BASE, fetcher).latest();
    expect(asked).toEqual([`${BASE}/latest.json`]);
    expect(release?.version).toBe('1.2.3');
  });

  it("asks the seller folder for the seller app's, and links the file in that folder", async () => {
    const { fetcher, asked } = recording(SELLER_GOOD);
    const release = await new AppReleases(SELLER, fetcher).latest();
    expect(asked).toEqual([`${SELLER}/latest.json`]);
    expect(release).toMatchObject({
      version: '1.0.3',
      url: `${SELLER}/lytro-1.0.3.apk`,
      bytes: 55_210_278,
    });
  });

  it('is null until a release is uploaded', async () => {
    // A good body, so it's the status that refuses it: some error pages answer with whatever they hold.
    expect(await new AppReleases(BASE, answering(GOOD, 404)).latest()).toBeNull();
  });

  it('is null when the bucket cannot be reached, so the page still renders', async () => {
    const down = (() => Promise.reject(new Error('down'))) as unknown as typeof fetch;
    expect(await new AppReleases(SELLER, down).latest()).toBeNull();
  });

  it('is null for a file that does not read as a release', async () => {
    const broken = (() => Promise.resolve(new Response('not json'))) as unknown as typeof fetch;
    expect(await new AppReleases(BASE, broken).latest()).toBeNull();
    expect(
      await new AppReleases(
        SELLER,
        answering({ ...SELLER_GOOD, file: 'https://evil.example/a.apk' }),
      ).latest(),
    ).toBeNull();
  });
});

describe("the seller app's downloads address", () => {
  it("is the bucket's seller folder unless a setting says otherwise", () => {
    expect(new SiteEnvironment({ NODE_ENV: 'test' }).sellerAppDownloadUrl).toBe(SELLER);
    expect(
      new SiteEnvironment({
        NODE_ENV: 'test',
        SELLER_APP_DOWNLOAD_URL: 'https://download-staging.lytro.app/seller/',
      }).sellerAppDownloadUrl,
    ).toBe('https://download-staging.lytro.app/seller');
  });

  it("never shares the listener's folder", () => {
    const env = new SiteEnvironment({ NODE_ENV: 'test' });
    expect(env.sellerAppDownloadUrl).not.toBe(env.listenerDownloadUrl);
  });
});

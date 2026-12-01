import { describe, expect, it } from 'vitest';
import { PageKeepPolicy } from '../src/lib/edge/page-keep';
import { landingSignalsOf, readBeaconBody, withoutOwnWords } from '../src/lib/visits/visit-beacon';

// VISIT-COUNTER-PLAN VC-1, §5: what the shopper's browser tells of a page, and how it keeps the landing's signals.

const page = (path: string): URL => new URL(`https://megh.lytro.app${path}`);

describe("a page's landing signals", () => {
  it("reads Lytro's tag, an ad's source and Meta's click word from the landing link", () => {
    expect(landingSignalsOf(page('/l/x?s=wa&utm_source=fb&fbclid=IwAR0'), '')).toEqual({
      shareTag: 'wa',
      utmSource: 'fb',
      referrerHost: null,
      hasFbclid: true,
    });
  });

  it('keeps only the host of a referrer on another site', () => {
    expect(landingSignalsOf(page('/'), 'https://l.facebook.com/l.php?u=secret')).toEqual({
      shareTag: null,
      utmSource: null,
      referrerHost: 'l.facebook.com',
      hasFbclid: false,
    });
  });

  it("is no landing when the page was reached from the shop's own page with nothing to tell", () => {
    expect(landingSignalsOf(page('/p/x'), 'https://megh.lytro.app/')).toBeNull();
    expect(landingSignalsOf(page('/p/x'), '')).toBeNull();
  });
});

describe("Lytro's own words in the address", () => {
  it('takes the share tag and the link marker out, and keeps the rest', () => {
    expect(withoutOwnWords(page('/l/x?v=red&s=wa&lt=abc.def#top'))).toBe('/l/x?v=red#top');
  });

  it('leaves an address without them alone', () => {
    expect(withoutOwnWords(page('/l/x?v=red'))).toBeNull();
  });

  it("are no part of the page the storefront's cache keeps, like an ad's words", () => {
    expect(PageKeepPolicy.queryOf('?s=wa&lt=abc&fbclid=x&v=red')).toBe('v=red');
  });
});

describe("the beacon's body as the storefront's server reads it", () => {
  it('takes the path, the signals and a marker', () => {
    expect(
      readBeaconBody({
        path: '/l/x',
        signals: {
          shareTag: 'fb',
          utmSource: null,
          referrerHost: 'm.facebook.com',
          hasFbclid: true,
        },
        marker: 'abc.def',
      }),
    ).toEqual({
      path: '/l/x',
      signals: { shareTag: 'fb', utmSource: null, referrerHost: 'm.facebook.com', hasFbclid: true },
      marker: 'abc.def',
    });
  });

  it('drops what is odd, and refuses a body with no page path', () => {
    expect(readBeaconBody({ path: 'http://evil/', signals: {} })).toBeNull();
    expect(readBeaconBody(null)).toBeNull();
    expect(readBeaconBody({ path: '/', signals: { hasFbclid: 'yes', shareTag: 7 } })).toEqual({
      path: '/',
      signals: { shareTag: null, utmSource: null, referrerHost: null, hasFbclid: false },
    });
  });
});

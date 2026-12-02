import { describe, expect, it } from 'vitest';
import { SAMPLE_PREVIEW_LINK_MINUTES } from '@lytronix/validators';
import { SAMPLE_PREVIEW_REFRESH_MS, samplePreviewHref } from '../src/lib/sample-preview';

// ONBOARDING-FLOW-DESIGN §7.2: শপটা দেখুন opens the seller's own preview of the shop, with its sample products.
describe('the shop preview link', () => {
  it("opens the shop's own preview address with the link, escaped", () => {
    expect(samplePreviewHref('https://megh-fashion.lytro.app', 'ab.c+d/e=')).toBe(
      'https://megh-fashion.lytro.app/preview/shop?t=ab.c%2Bd%2Fe%3D',
    );
    // A shop's own domain, its main address, the same way; a trailing slash is not doubled.
    expect(samplePreviewHref('https://megh.com/', 'x')).toBe('https://megh.com/preview/shop?t=x');
  });

  it('is asked for again well before the link ends', () => {
    expect(SAMPLE_PREVIEW_REFRESH_MS).toBeGreaterThan(0);
    expect(SAMPLE_PREVIEW_REFRESH_MS * 2).toBeLessThan(SAMPLE_PREVIEW_LINK_MINUTES * 60_000);
  });
});

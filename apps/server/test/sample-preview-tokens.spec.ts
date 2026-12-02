import { describe, expect, it } from 'vitest';
import { SAMPLE_PREVIEW_HOURS, SAMPLE_PREVIEW_LINK_MINUTES } from '@lytronix/validators';
import { SamplePreviewTokens } from '../src/modules/samples/services/sample-preview-tokens';

// ONBOARDING-FLOW-DESIGN §7.2: the seller's preview tokens -- the dashboard's link and the browser's token -- each open
// only their own kind, for their own shop, while they last, and nothing anyone changed.
const NOW = new Date('2026-12-01T10:00:00Z');
const MINUTE = 60_000;
const holder = { tenantId: 'shop-a', sessionId: 'session-1' };

describe('SamplePreviewTokens', () => {
  const tokens = new SamplePreviewTokens({ OTP_SECRET: 'sample-preview-unit-secret-0123456789' });

  it('opens a link for its shop and session until it ends, and never as a browser token', () => {
    const link = tokens.link(holder, NOW);
    expect(link.expiresAt).toBe(
      new Date(NOW.getTime() + SAMPLE_PREVIEW_LINK_MINUTES * MINUTE).toISOString(),
    );
    expect(tokens.read(link.token, 'link', 'shop-a', NOW)).toBe('session-1');
    expect(tokens.read(link.token, 'browser', 'shop-a', NOW)).toBeNull();
    expect(tokens.read(link.token, 'link', 'shop-b', NOW)).toBeNull();
    const ended = new Date(NOW.getTime() + SAMPLE_PREVIEW_LINK_MINUTES * MINUTE);
    expect(tokens.read(link.token, 'link', 'shop-a', ended)).toBeNull();
  });

  it("keeps a browser's preview for a day, never as a link", () => {
    const browser = tokens.browser(holder, NOW);
    const dayLater = NOW.getTime() + SAMPLE_PREVIEW_HOURS * 60 * MINUTE;
    expect(browser.expiresAt).toBe(new Date(dayLater).toISOString());
    expect(tokens.read(browser.token, 'browser', 'shop-a', new Date(dayLater - 1))).toBe(
      'session-1',
    );
    expect(tokens.read(browser.token, 'browser', 'shop-a', new Date(dayLater))).toBeNull();
    expect(tokens.read(browser.token, 'link', 'shop-a', NOW)).toBeNull();
  });

  it('refuses a token changed, signed with another secret, or not a token at all', () => {
    const browser = tokens.browser(holder, NOW).token;
    const [body = '', signature = ''] = browser.split('.');
    const otherShop = Buffer.from(
      JSON.stringify({ ...JSON.parse(Buffer.from(body, 'base64url').toString()), t: 'shop-b' }),
    ).toString('base64url');
    expect(tokens.read(`${otherShop}.${signature}`, 'browser', 'shop-b', NOW)).toBeNull();
    const elsewhere = new SamplePreviewTokens({ OTP_SECRET: 'another-secret-0123456789abcdef' });
    expect(elsewhere.read(browser, 'browser', 'shop-a', NOW)).toBeNull();
    for (const junk of ['', 'abc', 'a.b.c', `${body}.`, `.${signature}`]) {
      expect(tokens.read(junk, 'browser', 'shop-a', NOW), junk).toBeNull();
    }
  });
});

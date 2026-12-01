import { describe, expect, it } from 'vitest';
import {
  isBotAgent,
  isFacebookPreviewer,
  type VisitChannel,
  visitChannelOf,
  visitPageKindOf,
  visitProductOf,
  type VisitSignals,
  withShareTag,
} from '../src';

// VISIT-COUNTER-PLAN §5's table, row by row: a user agent, the referrer and the landing's words, and the channel the
// visit counts under. The agents are cut to the part that matters, as the plan prints them, around a real phone's.
const CHROME =
  'Mozilla/5.0 (Linux; Android 13; SM-A145F) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36';
const FACEBOOK_ANDROID =
  'Mozilla/5.0 (Linux; Android 13; SM-A145F Build/TP1A.220624.014; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/131.0.6778.135 Mobile Safari/537.36 [FB_IAB/FB4A;FBAV/489.0.0.62.109;]';
const FACEBOOK_IPHONE =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 [FBAN/FBIOS;FBAV/489.0.0.47.106;FBBV/680000000;FBDV/iPhone14,5;FBMD/iPhone;FBSN/iOS;FBSV/18.1;FBSS/3;FBID/phone;FBLC/en_US;FBOP/5]';
const MESSENGER_ANDROID =
  'Mozilla/5.0 (Linux; Android 13; SM-A145F Build/TP1A.220624.014; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/131.0.6778.135 Mobile Safari/537.36 [FB_IAB/Orca-Android;FBAV/482.0.0.13.104;]';
const MESSENGER_IPHONE =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 [FBAN/MessengerForiOS;FBAV/482.0.0.37.106;FBBV/670000000;FBDV/iPhone14,5;FBMD/iPhone;FBSN/iOS;FBSV/18.1]';
const INSTAGRAM_ANDROID =
  'Mozilla/5.0 (Linux; Android 14; SM-A256E Build/UP1A.231005.007; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/131.0.6778.135 Mobile Safari/537.36 Instagram 356.0.0.41.109 Android (34/14; 450dpi; 1080x2340; samsung; SM-A256E; a25x; s5e8835; en_US; 657000000)';
const IPHONE_SAFARI =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1';
const SHOP = 'rodh-fashion.lytro.app';

/** The landing's signals as the browser keeps them, from a referrer and the landing link's words. */
function signals(referrer: string | null, query: string): VisitSignals {
  const words = new URLSearchParams(query);
  return {
    shareTag: words.get('s'),
    utmSource: words.get('utm_source'),
    referrerHost: referrer === null ? null : new URL(referrer).host,
    hasFbclid: words.has('fbclid'),
  };
}

const TABLE: [number, string, string | null, string, VisitChannel][] = [
  [1, CHROME, null, '?s=wa', 'whatsapp'],
  [2, FACEBOOK_ANDROID, null, '?s=ms&fbclid=IwAR0abc', 'messenger'],
  [3, FACEBOOK_ANDROID, null, '?s=copy&fbclid=IwAR0abc', 'facebook'],
  [4, CHROME, null, '?s=copy', 'copied'],
  [5, CHROME, null, '?s=xyz', 'direct'],
  [6, FACEBOOK_ANDROID, null, '?utm_source=facebook&utm_medium=paid&fbclid=IwAR0abc', 'facebook'],
  [7, INSTAGRAM_ANDROID, null, '?utm_source=ig&fbclid=PAZXh0bgNhZW0', 'instagram'],
  [8, CHROME, null, '?utm_source=newsletter', 'direct'],
  [9, MESSENGER_ANDROID, null, '?fbclid=IwAR0abc', 'messenger'],
  [10, MESSENGER_IPHONE, null, '', 'messenger'],
  [11, FACEBOOK_IPHONE, null, '?fbclid=IwAR0abc', 'facebook'],
  [12, FACEBOOK_ANDROID, 'https://m.facebook.com/', '', 'facebook'],
  [13, INSTAGRAM_ANDROID, null, '', 'instagram'],
  [14, CHROME, 'https://l.facebook.com/', '?fbclid=IwAR0abc', 'facebook'],
  [15, CHROME, 'https://lm.facebook.com/', '', 'facebook'],
  [16, CHROME, 'https://www.messenger.com/', '', 'messenger'],
  [17, CHROME, 'https://l.instagram.com/', '', 'instagram'],
  [18, CHROME, 'https://web.whatsapp.com/', '', 'whatsapp'],
  [19, CHROME, 'https://www.google.com.bd/', '', 'google'],
  [20, CHROME, 'https://example.com/blog', '', 'other'],
  [21, CHROME, null, '?fbclid=IwAR0abc', 'facebook'],
  [22, CHROME, null, '', 'direct'],
  // The second page of a visit that landed with ?s=wa: the browser sends the landing's signals again.
  [23, CHROME, null, '?s=wa', 'whatsapp'],
  [24, IPHONE_SAFARI, null, '?utm_source=Facebook&s=', 'facebook'],
];

describe("a visit's channel (VISIT-COUNTER-PLAN §5)", () => {
  it.each(TABLE)('row %i', (_row, agent, referrer, query, expected) => {
    expect(visitChannelOf(signals(referrer, query), agent, SHOP)).toBe(expected);
  });

  it("a referrer on the shop's own host tells nothing, so the visit falls to its other signals", () => {
    expect(visitChannelOf(signals(`https://${SHOP}/p/x`, ''), CHROME, SHOP)).toBe('direct');
    expect(visitChannelOf(signals(`https://${SHOP}/`, '?fbclid=IwAR0'), CHROME, SHOP)).toBe(
      'facebook',
    );
  });

  it('a copy tag with an outside referrer counts where it came from', () => {
    expect(visitChannelOf(signals('https://example.com/', '?s=copy'), CHROME, SHOP)).toBe('other');
  });
});

describe("Lytro's share tags", () => {
  it("adds the button's tag and keeps the link's own words", () => {
    expect(withShareTag('https://megh.lytro.app/l/abc?d=1', 'wa')).toBe(
      'https://megh.lytro.app/l/abc?d=1&s=wa',
    );
  });

  it('replaces a tag the link had', () => {
    expect(withShareTag('https://megh.lytro.app/?s=fb', 'copy')).toBe(
      'https://megh.lytro.app/?s=copy',
    );
  });

  it('leaves what is not a whole address as it is', () => {
    expect(withShareTag('megh.lytro.app', 'fb')).toBe('megh.lytro.app');
  });
});

describe('page kinds and products', () => {
  it.each([
    ['/', 'home'],
    ['/p/6f9619ff-8b86-4011-b42d-00c04fc964ff', 'product'],
    ['/l/6f9619ff-8b86-4011-b42d-00c04fc964ff', 'landing'],
    ['/c/kurti', 'category'],
    ['/offers', 'offers'],
    ['/offers/eid', 'offers'],
    ['/search', 'search'],
    ['/cart', 'other'],
    ['/new', 'other'],
  ] as const)('%s is a %s page', (path, kind) => {
    expect(visitPageKindOf(path)).toBe(kind);
  });

  it("names the product of a product or landing page's ID link, and nothing for an old slug", () => {
    expect(visitProductOf('/p/6F9619FF-8B86-4011-B42D-00C04FC964FF')).toBe(
      '6f9619ff-8b86-4011-b42d-00c04fc964ff',
    );
    expect(visitProductOf('/l/6f9619ff-8b86-4011-b42d-00c04fc964ff/')).toBe(
      '6f9619ff-8b86-4011-b42d-00c04fc964ff',
    );
    expect(visitProductOf('/p/cotton-panjabi')).toBeNull();
    expect(visitProductOf('/c/6f9619ff-8b86-4011-b42d-00c04fc964ff')).toBeNull();
  });
});

describe('bots and previews (VC-6, VC-7)', () => {
  it.each([
    'facebookexternalhit/1.1 (+http://www.facebook.com/externalhit_uatext.php)',
    'Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)',
    'Mozilla/5.0 (compatible; bingbot/2.0; +http://www.bing.com/bingbot.htm)',
    'WhatsApp/2.23.20.0',
    'TelegramBot (like TwitterBot)',
    'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) HeadlessChrome/131.0.0.0 Safari/537.36',
    'python-requests/2.32.3',
    'curl/8.5.0',
    '',
  ])('%s is not a person', (agent) => {
    expect(isBotAgent(agent)).toBe(true);
  });

  it.each([
    CHROME,
    FACEBOOK_ANDROID,
    MESSENGER_IPHONE,
    INSTAGRAM_ANDROID,
    IPHONE_SAFARI,
    'Mozilla/5.0 (Linux; Android 10; Cubot X30) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36',
  ])('%s is a person', (agent) => {
    expect(isBotAgent(agent)).toBe(false);
  });

  it("is Facebook's link preview only for Facebook's fetchers", () => {
    expect(isFacebookPreviewer('facebookexternalhit/1.1')).toBe(true);
    expect(isFacebookPreviewer('facebookcatalog/1.0')).toBe(true);
    expect(isFacebookPreviewer(FACEBOOK_ANDROID)).toBe(false);
    expect(isFacebookPreviewer(null)).toBe(false);
  });
});

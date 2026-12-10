import { describe, expect, it, vi } from 'vitest';

// The words read the app's language from i18n.ts, which reaches Expo's storage; the tests read Bangla unless told.
const language = vi.hoisted((): { now: 'bn' | 'en' } => ({ now: 'bn' }));
vi.mock('../src/i18n', () => ({ currentLanguage: () => language.now }));

const listener = await import('../src/listener/rules');
const keys = await import('../src/api-keys/rules');
const exporting = await import('../src/export/rules');
type ListenerPhone = import('../src/listener/model').ListenerPhone;
type ListenerPhones = import('../src/listener/model').ListenerPhones;
type ApiKey = import('../src/api-keys/model').ApiKey;
type DataExport = import('../src/export/model').DataExport;

const NOW = new Date('2026-12-10T04:42:00.000Z');

function phone(change: Partial<ListenerPhone> = {}): ListenerPhone {
  return {
    id: 'p1',
    name: 'Redmi Note 11',
    model: 'Redmi Note 11',
    appVersion: '1.0.0',
    pairedAt: '2026-11-21T06:00:00.000Z',
    lastSeenAt: '2026-12-10T04:40:00.000Z',
    online: true,
    status: 'active',
    revokedAt: null,
    revokeReason: null,
    flags: 0,
    uploadsToday: 14,
    ...change,
  };
}

function view(devices: ListenerPhone[], limit: number | null = 2): ListenerPhones {
  return {
    devices,
    active: devices.filter((each) => each.status === 'active').length,
    limit,
  };
}

function apiKey(change: Partial<ApiKey> = {}): ApiKey {
  return {
    id: 'k1',
    name: 'ওয়েবসাইট',
    type: 'public',
    purpose: null,
    prefix: 'lytro_pk_7f3a',
    websites: [],
    expiresAt: null,
    createdAt: '2026-11-20T04:00:00.000Z',
    lastUsedAt: null,
    revokedAt: null,
    ...change,
  };
}

function made(change: Partial<DataExport> = {}): DataExport {
  return {
    id: 'e1',
    status: 'ready',
    fileSizeBytes: 2202010,
    requestedAt: '2026-12-09T12:20:00.000Z',
    readyAt: '2026-12-09T12:23:00.000Z',
    expiresAt: '2026-12-10T12:23:00.000Z',
    ...change,
  };
}

describe('the listener phone (F-31)', () => {
  it('says an online phone and its receipts as the sketch does', () => {
    expect(listener.phoneLine(phone(), NOW)).toBe('অনলাইন · আজ 14টি রিসিট');
  });

  it('says when an offline phone was last seen, or that it never was', () => {
    expect(
      listener.phoneLine(
        phone({ online: false, lastSeenAt: '2026-12-10T01:42:00.000Z', uploadsToday: 0 }),
        NOW,
      ),
    ).toBe('অফলাইন · 3 ঘণ্টা আগে দেখা গেছে · আজ 0টি রিসিট');
    expect(listener.phoneLine(phone({ online: false, lastSeenAt: null }), NOW)).toBe(
      'অফলাইন · এখনো দেখা যায়নি · আজ 14টি রিসিট',
    );
  });

  it('reads spans as minutes, hours under two days, then days (the web spanWords)', () => {
    expect(listener.spanWords('2026-12-10T04:41:50.000Z', NOW)).toBe('1 মিনিট');
    expect(listener.spanWords('2026-12-10T04:00:00.000Z', NOW)).toBe('42 মিনিট');
    expect(listener.spanWords('2026-12-08T10:42:00.000Z', NOW)).toBe('42 ঘণ্টা');
    expect(listener.spanWords('2026-12-07T04:42:00.000Z', NOW)).toBe('3 দিন');
  });

  it('says English counts in their own forms', () => {
    language.now = 'en';
    try {
      expect(listener.phoneLine(phone({ uploadsToday: 1 }), NOW)).toBe('Online · 1 receipt today');
      expect(listener.phoneLine(phone({ uploadsToday: 2 }), NOW)).toBe('Online · 2 receipts today');
    } finally {
      language.now = 'bn';
    }
  });

  it("puts the plan's count after the lead once a phone is paired", () => {
    const lead =
      'শপের bKash নম্বরের SIM যে ফোনে আছে, সেই ফোনে Lytro Listener অ্যাপ চালালে SMS মিলিয়ে পেমেন্ট নিজে থেকেই ভেরিফাই হয়।';
    expect(listener.leadLine(view([phone()]))).toBe(`${lead} 2টির মধ্যে 1টি ফোন পেয়ার করা আছে।`);
    expect(listener.leadLine(view([phone()], null))).toBe(`${lead} 1টি ফোন পেয়ার করা আছে।`);
    expect(listener.leadLine(view([]))).toBe(lead);
    expect(listener.leadLine(null)).toBe(lead);
  });

  it('stops pairing at the plan limit, and flags another phone using one', () => {
    expect(listener.isFull(view([phone()]))).toBe(false);
    expect(listener.isFull(view([phone(), phone({ id: 'p2' })]))).toBe(true);
    expect(listener.isFull(view([phone(), phone({ id: 'p2' })], null))).toBe(false);
    expect(listener.flagged(view([phone({ flags: 1 })]))).toBe(true);
    expect(listener.flagged(view([phone({ flags: 1, status: 'revoked' })]))).toBe(false);
  });

  it('keeps cancelled phones apart, with why and the day', () => {
    const gone = phone({
      id: 'p2',
      status: 'revoked',
      revokedAt: '2026-12-01T04:00:00.000Z',
      revokeReason: 'owner',
    });
    const both = view([phone(), gone]);
    expect(listener.activeOf(both).map((each) => each.id)).toEqual(['p1']);
    expect(listener.goneOf(both).map((each) => each.id)).toEqual(['p2']);
    expect(listener.goneLine(gone)).toBe('শপ থেকে ক্যানসেল করা হয়েছে · 1 ডিসেম্বর');
    expect(listener.goneLine(phone({ revokeReason: 'flags', revokedAt: null }))).toBe(
      'অন্য ফোন থেকে ব্যবহারের চেষ্টায় নিজে থেকে ক্যানসেল হয়েছে',
    );
  });

  it('finds the phone that paired while the sheet was open', () => {
    const before = ['p1'];
    expect(listener.arrivedPhone(view([phone()]), before)).toBeNull();
    expect(
      listener.arrivedPhone(view([phone(), phone({ id: 'p2', name: 'Samsung' })]), before)?.name,
    ).toBe('Samsung');
    expect(listener.arrivedPhone(null, before)).toBeNull();
  });

  it('shows the code in fours, its time left, and the same-phone link', () => {
    expect(listener.spacedCode('K7MP4X2H')).toBe('K7MP 4X2H');
    expect(listener.codeLeft(582_000)).toBe('9:42');
    expect(listener.codeLeft(-5)).toBe('0:00');
    expect(listener.pairLink('K7MP4X2H')).toBe('lytro-listener://pair?code=K7MP4X2H');
  });

  it("adds the release's version and size to the app card's line", () => {
    expect(listener.appLine({ release: { version: '1.0.0', url: 'x', bytes: 5452595 } })).toBe(
      'Play Store-এ নেই, Lytro থেকে সরাসরি নিন। শুধু Android ফোনে চলে। ভার্সন 1.0.0 · 5.2 MB',
    );
    expect(listener.appLine({ release: null })).toBe(
      'Play Store-এ নেই, Lytro থেকে সরাসরি নিন। শুধু Android ফোনে চলে।',
    );
  });

  it('lets the owner and listener:manage staff pair and cancel', () => {
    expect(listener.mayManage({ isOwner: true, permissions: [] })).toBe(true);
    expect(listener.mayManage({ isOwner: false, permissions: ['listener:manage'] })).toBe(true);
    expect(listener.mayManage({ isOwner: false, permissions: ['listener:read'] })).toBe(false);
  });
});

describe('API keys (F-32)', () => {
  it("says a key's first characters and when it was last used", () => {
    expect(keys.keyLine(apiKey({ lastUsedAt: '2026-12-10T04:12:00.000Z' }), NOW)).toBe(
      'lytro_pk_7f3a… · শেষ ব্যবহার এইমাত্র',
    );
    expect(keys.keyLine(apiKey({ lastUsedAt: '2026-12-10T01:30:00.000Z' }), NOW)).toBe(
      'lytro_pk_7f3a… · শেষ ব্যবহার 3 ঘণ্টা আগে',
    );
    expect(keys.keyLine(apiKey({ lastUsedAt: '2026-12-07T09:30:00.000Z' }), NOW)).toBe(
      'lytro_pk_7f3a… · শেষ ব্যবহার 7 ডিসেম্বর',
    );
    expect(keys.keyLine(apiKey(), NOW)).toBe('lytro_pk_7f3a… · কখনো ব্যবহার হয়নি');
  });

  it('adds its websites and its expiry', () => {
    expect(
      keys.keyLine(
        apiKey({
          websites: ['https://megh.com', 'https://shop.megh.com'],
          expiresAt: '2027-06-30T17:59:59.000Z',
        }),
        NOW,
      ),
    ).toBe(
      'lytro_pk_7f3a… · https://megh.com, https://shop.megh.com · কখনো ব্যবহার হয়নি · মেয়াদ 30 জুন 2027',
    );
  });

  it("lists Lytro's storefront key first, and offers a first own key beside it", () => {
    const lytros = apiKey({ id: 's', purpose: 'storefront' });
    const own = apiKey({ id: 'o' });
    expect(keys.listed([own, lytros]).map((each) => each.id)).toEqual(['s', 'o']);
    expect(keys.noOwnKey([lytros])).toBe(true);
    expect(keys.noOwnKey([lytros, own])).toBe(false);
    expect(keys.noOwnKey([])).toBe(false);
  });

  it("says this cycle's requests against the limit, or alone with none", () => {
    expect(keys.requestsLine({ used: 1240, limit: 10000 })).toBe(
      'এই সাইকেলে 1,240 / 10,000 রিকোয়েস্ট',
    );
    expect(keys.requestsLine({ used: 1240, limit: null })).toBe('এই সাইকেলে 1,240 রিকোয়েস্ট');
    expect(keys.mayReadRequests({ isOwner: false, permissions: ['payments:read'] })).toBe(true);
    expect(keys.mayReadRequests({ isOwner: false, permissions: [] })).toBe(false);
  });

  it('sends a new key with its websites one a line and its day as the end of it in Dhaka', () => {
    expect(
      keys.newKeyBody({
        name: ' ওয়েবসাইট ',
        websites: 'https://megh.com\n\n https://b.com ',
        expiry: '2027-06-30',
      }),
    ).toEqual({
      name: 'ওয়েবসাইট',
      websites: ['https://megh.com', 'https://b.com'],
      expiresAt: '2027-06-30T23:59:59+06:00',
    });
    expect(keys.newKeyBody({ name: 'x', websites: '', expiry: null })).toEqual({
      name: 'x',
      websites: [],
    });
  });

  it("finds the server's refusal of any website line", () => {
    expect(keys.websitesProblem({ 'websites.1': 'https:// দিন' })).toBe('https:// দিন');
    expect(keys.websitesProblem({ name: 'x' })).toBeUndefined();
  });
});

describe('the export (F-33)', () => {
  it('says when it was asked for in Dhaka, and its file once ready', () => {
    expect(exporting.requestedLine(made())).toBe('9 ডিসেম্বর 2026 · 18:20');
    expect(exporting.exportLine(made())).toBe('CSV + JSON · 2.1 MB · 24 ঘণ্টা থাকবে');
    expect(exporting.exportLine(made({ status: 'pending', fileSizeBytes: null }))).toBe(
      'CSV + JSON',
    );
    expect(exporting.exportLine(made({ status: 'failed' }))).toBe('CSV + JSON');
  });

  it('crosses midnight in Dhaka, not in UTC', () => {
    expect(exporting.requestedLine(made({ requestedAt: '2026-12-09T18:30:00.000Z' }))).toBe(
      '10 ডিসেম্বর 2026 · 00:30',
    );
  });

  it('says sizes as the dashboard does', () => {
    expect(exporting.fileSize(512)).toBe('1 KB');
    expect(exporting.fileSize(300 * 1024)).toBe('300 KB');
    expect(exporting.fileSize(2202010)).toBe('2.1 MB');
    expect(exporting.fileSize(42 * 1024 * 1024)).toBe('42 MB');
  });

  it('reads the list again while one is being made', () => {
    expect(exporting.preparing([made(), made({ status: 'pending' })])).toBe(true);
    expect(exporting.preparing([made()])).toBe(false);
    expect(exporting.preparing(null)).toBe(false);
  });

  it("downloads from the export's own route under the API, naming its shop for Android's downloader", () => {
    expect(exporting.downloadUrl('https://app.lytro.app/api/v1/', 'e 1', 'megh-fashion')).toBe(
      'https://app.lytro.app/api/v1/exports/e%201/download?shop=megh-fashion',
    );
  });
});

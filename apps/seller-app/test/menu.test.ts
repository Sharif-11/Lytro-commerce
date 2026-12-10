import { describe, expect, it, vi } from 'vitest';

// The words read the app's language from i18n.ts, which reaches Expo's storage; the tests read Bangla.
vi.mock('../src/i18n', () => ({ currentLanguage: () => 'bn' }));
// The links reach the Custom Tab helper, which reaches Expo's browser module.
vi.mock('expo-web-browser', () => ({ openBrowserAsync: () => Promise.resolve() }));
vi.mock('react-native', () => ({ Linking: { openURL: () => Promise.resolve() } }));

const rules = await import('../src/menu/rules');
const { routeOf } = await import('../src/hub/links');
type MeShop = import('../src/hub/model').MeShop;

const OWNER = { isOwner: true, permissions: [] as string[] };
const staff = (...permissions: string[]) => ({ isOwner: false, permissions });

function me(
  change: Partial<MeShop> = {},
  tenant: Partial<NonNullable<MeShop['tenant']>> = {},
): MeShop {
  return {
    isOwner: true,
    permissions: [],
    name: 'রুমানা আক্তার',
    roles: [],
    tenant: {
      slug: 'megh-fashion',
      shopName: 'মেঘ ফ্যাশন',
      state: 'active',
      suspended: false,
      periodEnd: '2027-02-18T18:00:00.000Z',
      logo: null,
      planName: 'Growth',
      ...tenant,
    },
    ...change,
  };
}

describe('the menu card and its lines (F-01)', () => {
  it('names the person, their role and the plan; ট্রায়াল on the trial', () => {
    expect(rules.whoLine(me())).toBe('রুমানা আক্তার · মালিক · Growth');
    expect(rules.whoLine(me({ isOwner: false, roles: ['ম্যানেজার', 'প্যাকার'] }))).toBe(
      'রুমানা আক্তার · ম্যানেজার, প্যাকার · Growth',
    );
    expect(rules.whoLine(me({ isOwner: false, roles: [], name: null }))).toBe('স্টাফ · Growth');
    expect(rules.whoLine(me({}, { state: 'trial' }))).toBe('রুমানা আক্তার · মালিক · ট্রায়াল');
  });

  it('বিলিং says the plan and its days left, else the web’s billing line', () => {
    const now = new Date('2026-12-10T19:00:00.000Z');
    expect(rules.billingLine(me(), now)).toBe('Growth · 70 দিন বাকি');
    expect(rules.billingLine(me({}, { periodEnd: null }), now)).toBe('পেমেন্ট আর ইনভয়েস');
  });

  it('টিম counts the seats with the owner among them, or says how many with no limit', () => {
    expect(rules.seatsLine({ used: 3, total: 3 })).toBe('3/3 সিট');
    expect(rules.seatsLine({ used: 1, total: 1 })).toBe('1/1 সিট');
    expect(rules.seatsLine({ used: 4, total: null })).toBe('4টা সিট');
    expect(rules.seatsLine(null)).toBe('');
  });

  it('the tutorials count only unwatched videos that have a file', () => {
    expect(
      rules.tutorialsLine([
        { video: {}, watched: false },
        { video: {}, watched: true },
        { video: null, watched: false },
      ]),
    ).toBe('1টি নতুন');
    expect(rules.tutorialsLine([{ video: {}, watched: true }])).toBe('ভিডিও দেখে লিট্রো শিখুন');
  });

  it('Lytro সাপোর্ট says open now, or when it opens', () => {
    expect(rules.supportLine({ opensHour: 9, open: true }, 'bn')).toBe('WhatsApp বা কল · এখন খোলা');
    expect(rules.supportLine({ opensHour: 9, open: false }, 'bn')).toBe(
      'WhatsApp বা কল · সকাল 9টায় খুলবে',
    );
    expect(rules.wholeHour(14, 'en')).toBe('2 pm');
  });

  it('shows each row as the person’s permissions allow, never greyed', () => {
    expect(rules.menuRows(OWNER)).toEqual({
      team: true,
      activity: true,
      billing: true,
      usage: true,
      notices: true,
      settings: true,
      ads: true,
    });
    const packer = rules.menuRows(staff('orders:read'));
    expect(packer.team || packer.activity || packer.billing || packer.notices || packer.ads).toBe(
      false,
    );
    expect(packer.settings).toBe(true);
    expect(rules.menuRows(staff('staff:read', 'payments:read')).team).toBe(true);
  });
});

describe('the settings (F-02)', () => {
  const titles = (viewer: { isOwner: boolean; permissions: string[] }) =>
    rules
      .settingsGroups(viewer, 'x')
      .map((group) => [group.title, group.rows.map((row) => row.key)]);

  it('the owner sees every row, in the sketch’s three groups', () => {
    expect(titles(OWNER)).toEqual([
      ['শপ', ['shop', 'brand', 'delivery', 'categories']],
      ['অর্ডার ও টাকা', ['couriers', 'methods', 'sms', 'notifications', 'fraud', 'tax']],
      ['দোকান আর সংযোগ', ['storefront', 'domain', 'ads', 'listener', 'api', 'export']],
    ]);
  });

  it('staff see only their pages; notifications are everyone’s; the export is the owner’s', () => {
    expect(titles(staff('orders:read'))).toEqual([['অর্ডার ও টাকা', ['notifications']]]);
    expect(titles(staff('orders:manage', 'sms:read', 'products:read'))).toEqual([
      ['শপ', ['categories']],
      ['অর্ডার ও টাকা', ['couriers', 'sms', 'notifications']],
    ]);
    expect(
      titles(staff('settings:manage', 'keys:manage')).flatMap(([, rows]) => rows),
    ).not.toContain('export');
  });

  it('E2’s pages stay the dashboard’s; the rest are native', () => {
    const rows = rules.settingsGroups(OWNER, 'x').flatMap((group) => group.rows);
    const to = (key: string) => rows.find((row) => row.key === key)?.to;
    expect(to('storefront')).toEqual({ web: '/settings/storefront' });
    expect(to('brand')).toEqual({ web: '/settings/brand' });
    expect(to('domain')).toEqual({ web: '/settings/storefront/domain' });
    expect(to('ads')).toEqual({ web: '/settings/meta' });
    expect(to('methods')).toEqual({ screen: 'PaymentMethods' });
  });

  it('ট্যাক্স says none, the default and how many, or how many', () => {
    expect(rules.taxLine(null)).toBe('কোনো ট্যাক্স ক্লাস নেই');
    const classes = [
      { id: 'a', name: 'স্ট্যান্ডার্ড VAT' },
      { id: 'b', name: 'ছাড়প্রাপ্ত' },
    ];
    expect(rules.taxLine({ classes, defaultId: 'a' })).toBe('স্ট্যান্ডার্ড VAT ডিফল্ট · 2টি ক্লাস');
    expect(rules.taxLine({ classes, defaultId: null })).toBe('2টি ক্লাস');
  });
});

describe('E1’s links', () => {
  it('open the native menu, settings and their pages', () => {
    expect(routeOf('megh', '/megh/menu')).toEqual({ screen: 'Menu' });
    expect(routeOf('megh', '/megh/settings')).toEqual({ screen: 'Settings' });
    expect(routeOf('megh', '/megh/more')).toEqual({ screen: 'Settings' });
    expect(routeOf('megh', '/team')).toEqual({ screen: 'Team' });
    expect(routeOf('megh', '/team/roles')).toEqual({ screen: 'TeamRoles' });
    expect(routeOf('megh', '/megh/settings/shop')).toEqual({ screen: 'ShopDetails' });
    expect(routeOf('megh', '/settings/couriers/pathao')).toEqual({
      screen: 'Courier',
      key: 'pathao',
    });
    expect(routeOf('megh', '/settings/sms?tab=log')).toEqual({ screen: 'Sms', tab: 'log' });
    expect(routeOf('megh', '/settings/sms')).toEqual({ screen: 'Sms', tab: 'settings' });
    expect(routeOf('megh', '/attributes/option-sets')).toEqual({
      screen: 'Categories',
      tab: 'option-sets',
    });
    expect(routeOf('megh', '/delivery')).toEqual({ screen: 'Delivery' });
    expect(routeOf('megh', '/settings/export')).toEqual({ screen: 'Export' });
    expect(routeOf('megh', '/tutorials')).toEqual({ screen: 'Tutorials' });
    expect(routeOf('megh', '/account')).toEqual({ screen: 'Account' });
  });

  it('send the developer docs to the browser and keep E2’s pages the dashboard’s', () => {
    expect(routeOf('megh', '/settings/developers')).toEqual({ screen: 'Docs' });
    expect(routeOf('megh', '/settings/storefront')).toEqual({
      screen: 'Web',
      path: '/megh/settings/storefront',
    });
    expect(routeOf('megh', '/settings/meta')).toEqual({
      screen: 'Web',
      path: '/megh/settings/meta',
    });
    expect(routeOf('megh', '/settings/couriers/ecourier')).toEqual({
      screen: 'Web',
      path: '/megh/settings/couriers/ecourier',
    });
    expect(routeOf('megh', '/activity')).toEqual({ screen: 'Web', path: '/megh/activity' });
  });
});

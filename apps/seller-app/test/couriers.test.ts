import { describe, expect, it, vi } from 'vitest';

// The words read the app's language from i18n.ts, which reaches Expo's storage; the tests read Bangla.
vi.mock('../src/i18n', () => ({ currentLanguage: () => 'bn' }));

const rules = await import('../src/couriers/rules');
const fraud = await import('../src/fraud-rule/rules');
type CourierAdapter = import('../src/couriers/model').CourierAdapter;
type CourierConnection = import('../src/couriers/model').CourierConnection;
type PickupStore = import('../src/couriers/model').PickupStore;

const NOW = new Date('2026-12-03T04:42:00.000Z');
const ago = (minutes: number): string => new Date(NOW.getTime() - minutes * 60_000).toISOString();

function adapter(
  change: Partial<CourierAdapter> & Pick<CourierAdapter, 'key' | 'name'>,
): CourierAdapter {
  return {
    credentialFields: [],
    needsArea: false,
    needsThana: false,
    hasStores: false,
    addsStores: false,
    hasPlaces: false,
    takesWeight: false,
    canCancel: false,
    retiring: false,
    ...change,
  };
}

function connection(
  change: Partial<CourierConnection> & Pick<CourierConnection, 'courierKey' | 'name'>,
): CourierConnection {
  return {
    isDefault: false,
    hasCredentials: true,
    state: 'active',
    connectedAt: '2026-11-20T06:00:00.000Z',
    messages: 'arriving',
    lastMessageAt: null,
    messagesMissedAt: null,
    pickupStore: null,
    retiring: false,
    suggestedKey: null,
    backSince: null,
    asksByOrderNumber: false,
    ...change,
  };
}

const STEADFAST = adapter({
  key: 'steadfast',
  name: 'Steadfast',
  credentialFields: ['apiKey', 'secretKey'],
});
const PATHAO = adapter({
  key: 'pathao',
  name: 'Pathao',
  credentialFields: ['clientId', 'clientSecret', 'username', 'password'],
  hasStores: true,
  addsStores: true,
});
const REDX = adapter({
  key: 'redx',
  name: 'RedX',
  credentialFields: ['apiToken'],
  needsArea: true,
});

const owner = { isOwner: true, permissions: [] };
const booker = { isOwner: false, permissions: ['orders:manage'] };
const manager = { isOwner: false, permissions: ['couriers:manage'] };

describe('who may do what', () => {
  it('lets the owner do everything, and staff by their permissions', () => {
    expect(rules.managesCouriers(owner)).toBe(true);
    expect(rules.managesCouriers(manager)).toBe(true);
    expect(rules.managesCouriers(booker)).toBe(false);
    expect(rules.seesCouriers(booker)).toBe(true);
    expect(rules.seesCouriers({ isOwner: false, permissions: ['orders:read'] })).toBe(false);
    expect(fraud.changesRule({ isOwner: false, permissions: ['fraud:read'] })).toBe(false);
    expect(fraud.changesRule({ isOwner: false, permissions: ['fraud:manage'] })).toBe(true);
  });
});

describe('a span of time (the web spanWords)', () => {
  it('reads minutes, then hours, then days past 48 hours', () => {
    expect(rules.spanText(ago(0), NOW)).toBe('1 মিনিট');
    expect(rules.spanText(ago(30), NOW)).toBe('30 মিনিট');
    expect(rules.spanText(ago(3 * 60), NOW)).toBe('3 ঘণ্টা');
    expect(rules.spanText(ago(47 * 60), NOW)).toBe('47 ঘণ্টা');
    expect(rules.spanText(ago(48 * 60), NOW)).toBe('2 দিন');
  });
});

describe('a connection message line', () => {
  it('says a refused login, missed news, a missing token, arriving news and none yet', () => {
    const base = { courierKey: 'steadfast', name: 'Steadfast' } as const;
    expect(rules.messageLine(connection({ ...base, state: 'login_refused' }), NOW).tone).toBe(
      'bad',
    );
    expect(
      rules.messageLine(connection({ ...base, messagesMissedAt: ago(60) }), NOW),
    ).toMatchObject({ tone: 'warn', text: expect.stringContaining('রাতের চেকে') as string });
    expect(rules.messageLine(connection({ ...base, messages: 'token_missing' }), NOW)).toEqual({
      tone: 'warn',
      text: 'মেসেজ আসছে, কিন্তু টোকেন ছাড়া। টোকেনটিও পেস্ট করুন।',
    });
    expect(rules.messageLine(connection({ ...base, lastMessageAt: ago(48 * 60) }), NOW)).toEqual({
      tone: 'ok',
      text: 'মেসেজ আসছে · শেষ 2 দিন আগে',
    });
    expect(rules.messageLine(connection({ ...base, messages: 'none_yet' }), NOW)).toEqual({
      tone: 'plain',
      text: 'এখনো কোনো মেসেজ আসেনি',
    });
  });
});

describe('F-08 cards', () => {
  const connections = [
    connection({
      courierKey: 'steadfast',
      name: 'Steadfast',
      isDefault: true,
      lastMessageAt: ago(48 * 60),
    }),
    connection({
      courierKey: 'pathao',
      name: 'Pathao',
      messages: 'none_yet',
      pickupStore: { id: 's1', name: 'মেঘ ফ্যাশন মিরপুর' },
    }),
  ];

  it('lists the connected couriers first, the default marked, then the ones still to connect', () => {
    const cards = rules.courierCards(connections, [STEADFAST, PATHAO, REDX], true, NOW);
    expect(cards.map((card) => [card.kind, card.key])).toEqual([
      ['connected', 'steadfast'],
      ['connected', 'pathao'],
      ['offered', 'redx'],
    ]);
    const [steadfast, pathao, redx] = cards;
    expect(steadfast?.kind === 'connected' && steadfast.tags.map((tag) => tag.label)).toEqual([
      'ডিফল্ট',
    ]);
    expect(pathao?.kind === 'connected' && pathao.tags.map((tag) => tag.label)).toEqual([
      'কানেক্টেড',
    ]);
    expect(pathao?.kind === 'connected' && pathao.lines.map((line) => line.text)).toEqual([
      'পিকআপ স্টোর: মেঘ ফ্যাশন মিরপুর',
      'এখনো কোনো মেসেজ আসেনি',
    ]);
    expect(redx?.kind === 'offered' && redx.asks).toBe('API token · প্রতি বুকিংয়ে এরিয়া লাগে');
  });

  it('shows staff who may only book the connected couriers, without actions', () => {
    const cards = rules.courierCards(connections, [STEADFAST, PATHAO, REDX], false, NOW);
    expect(cards).toHaveLength(2);
    expect(cards.every((card) => card.kind === 'connected' && !card.opens)).toBe(true);
  });

  it('marks a retiring courier and says where the default went', () => {
    const retiring = connection({
      courierKey: 'redx',
      name: 'RedX',
      retiring: true,
      suggestedKey: 'steadfast',
    });
    const cards = rules.courierCards([retiring], [REDX], true, NOW);
    expect(cards[0]?.kind === 'connected' && cards[0].tags.map((tag) => tag.label)).toEqual([
      'কানেক্টেড',
      'রিটায়ার হচ্ছে',
    ]);
    expect(rules.retiringText(retiring, [retiring], rules.COURIER_NAME)).toContain(
      'নতুন বুকিংয়ের জন্য Steadfast কানেক্ট করুন',
    );
    const moved = connection({ courierKey: 'steadfast', name: 'Steadfast', isDefault: true });
    expect(rules.retiringText(retiring, [retiring, moved], rules.COURIER_NAME)).toContain(
      'আপনার ডিফল্ট কুরিয়ার এখন Steadfast',
    );
    expect(rules.retiringText(retiring, [retiring, moved], rules.COURIER_NAME, true)).toContain(
      'Steadfast কানেক্ট করুন',
    );
    expect(rules.pageTags(retiring).map((tag) => tag.label)).toEqual(['রিটায়ার হচ্ছে']);
  });
});

describe('the connect sheet (F-09)', () => {
  it('asks each courier for its own fields; Pathao logs in again with its email and password only', () => {
    expect(rules.connectFields(STEADFAST, 'connect')).toEqual(['apiKey', 'secretKey']);
    expect(rules.connectFields(PATHAO, 'login')).toEqual(['username', 'password']);
    expect(rules.connectFields(REDX, 'replace')).toEqual(['apiToken']);
    expect(rules.fieldLabel('apiToken')).toBe('API token');
    expect(rules.fieldLabel('username')).toBe('ইমেইল');
    expect(
      ['apiKey', 'secretKey', 'clientSecret', 'password', 'apiToken'].every(rules.isSecret),
    ).toBe(true);
    expect(rules.isSecret('username') || rules.isSecret('clientId')).toBe(false);
  });

  it('needs every field to connect, any one to replace keys, the password to log in', () => {
    const fields = rules.connectFields(STEADFAST, 'connect');
    expect(rules.connectReady(fields, { apiKey: 'k' }, 'connect')).toBe(false);
    expect(rules.connectReady(fields, { apiKey: 'k', secretKey: '  ' }, 'connect')).toBe(false);
    expect(rules.connectReady(fields, { apiKey: 'k', secretKey: 's' }, 'connect')).toBe(true);
    expect(rules.connectReady(fields, { secretKey: 's' }, 'replace')).toBe(true);
    expect(rules.connectReady(fields, {}, 'replace')).toBe(false);
    const login = rules.connectFields(PATHAO, 'login');
    expect(rules.connectReady(login, { username: 'a@b.c' }, 'login')).toBe(false);
    expect(rules.connectReady(login, { password: 'x' }, 'login')).toBe(true);
  });

  it('sends each field trimmed, a blank one blank (it keeps what is saved)', () => {
    expect(rules.connectBody('steadfast', ['apiKey', 'secretKey'], { apiKey: '  abc  ' })).toEqual({
      courierKey: 'steadfast',
      credentials: { apiKey: 'abc', secretKey: '' },
    });
    expect(rules.connectBody('redx', ['apiToken'], { apiToken: 'eyJhbGciOi' })).toEqual({
      courierKey: 'redx',
      credentials: { apiToken: 'eyJhbGciOi' },
    });
  });

  it('titles the sheet by what it is for', () => {
    expect(rules.connectWords(REDX, 'connect')).toEqual({
      title: 'RedX কানেক্ট করুন',
      lead: 'RedX-এর মার্চেন্ট প্যানেলের API সেকশন থেকে API token দিন।',
      button: 'টেস্ট করে কানেক্ট করুন',
    });
    expect(rules.connectWords(PATHAO, 'login').button).toBe('লগইন করুন');
    expect(rules.connectWords(STEADFAST, 'replace').title).toBe('কী বদলান');
  });

  it('tells why the courier refused, in its own words where it gave them', () => {
    const failure = (code: string | null, details: Record<string, unknown> = {}) => ({
      code,
      text: 'সার্ভারের কথা',
      details,
    });
    expect(rules.refusalText(failure('rate_limited'), STEADFAST)).toBe(
      'অনেকবার ভুল কী দেওয়া হয়েছে, Steadfast কী লক করে দিতে পারে। 5 মিনিট পর আবার ট্রাই করুন।',
    );
    expect(rules.refusalText(failure('rate_limited'), PATHAO)).toBe('সার্ভারের কথা');
    expect(rules.refusalText(failure('conflict', { courierMessage: 'Invalid token' }), REDX)).toBe(
      'RedX বলেছে: “Invalid token” কিছুই সেভ হয়নি।',
    );
    expect(rules.refusalText(failure(null), REDX)).toBe('সার্ভারের কথা');
  });

  it('pastes the token for Steadfast and Pathao only, with each courier steps', () => {
    expect(rules.tokenLabel('steadfast')).toBe('টোকেন');
    expect(rules.tokenLabel('pathao')).toBe('Secret');
    expect(rules.tokenLabel('redx')).toBeNull();
    expect(rules.pasteSteps('steadfast')).toHaveLength(4);
    expect(rules.pasteSteps('redx')).toEqual([
      'RedX-এর মার্চেন্ট প্যানেলে Webhook সেটিংস খুলুন।',
      'ঠিকানাটি পেস্ট করুন। আর কিছু দিতে হবে না।',
      'সেভ করুন।',
    ]);
  });
});

describe('the connection page', () => {
  it('only moves the default by switching another courier on', () => {
    const steadfast = connection({ courierKey: 'steadfast', name: 'Steadfast', isDefault: true });
    const pathao = connection({ courierKey: 'pathao', name: 'Pathao' });
    expect(rules.defaultChange(pathao, true)).toBe(true);
    expect(rules.defaultChange(steadfast, false)).toBe(false);
    expect(rules.defaultChange(steadfast, true)).toBe(false);
  });

  it('names the pickup store, or that none is chosen', () => {
    expect(rules.storeSub(connection({ courierKey: 'pathao', name: 'Pathao' }))).toBe(
      'কোনো স্টোর বাছা নেই',
    );
    expect(rules.storeSub(connection({ courierKey: 'redx', name: 'RedX' }))).toBe(
      'কোনো স্টোর বাছা নেই · RedX নিজের ডিফল্ট স্টোর নেবে',
    );
    expect(
      rules.storeSub(
        connection({
          courierKey: 'pathao',
          name: 'Pathao',
          pickupStore: { id: 's', name: 'মিরপুর' },
        }),
      ),
    ).toBe('মিরপুর');
  });

  it('reads a link key, and nothing else', () => {
    expect(rules.courierKeyOf('pathao')).toBe('pathao');
    expect(rules.courierKeyOf('ecourier')).toBeNull();
  });

  it('saves a store only when another active one is tapped', () => {
    const stores: PickupStore[] = [
      { id: 'a', name: 'মিরপুর', address: null, active: true },
      { id: 'b', name: 'উত্তরা', address: null, active: true },
      { id: 'c', name: 'ধানমন্ডি', address: null, active: false },
    ];
    expect(rules.storeChoice(stores, 'a', null)).toEqual({
      picked: 'a',
      canSave: false,
      current: 'মিরপুর',
    });
    expect(rules.storeChoice(stores, 'a', 'b').canSave).toBe(true);
    expect(rules.storeChoice(stores, 'a', 'c').canSave).toBe(false);
    expect(rules.storeChoice(stores, null, null)).toEqual({
      picked: null,
      canSave: false,
      current: null,
    });
  });

  it('checks a new pickup store field by field, and sends the phone as the server keeps it', () => {
    const draft = rules.newStoreDraft('রুমানা আক্তার');
    expect(Object.keys(rules.storeProblems(draft)).sort()).toEqual(
      ['areaId', 'cityId', 'contactNumber', 'storeAddress', 'storeName', 'zoneId'].sort(),
    );
    const full = {
      ...draft,
      storeName: ' মেঘ ফ্যাশন মিরপুর ',
      contactNumber: '+8801711234567',
      cityId: '1',
      zoneId: '2',
      areaId: '3',
      storeAddress: 'বাসা ১২, রোড ৪, মিরপুর ১০, ঢাকা',
    };
    expect(rules.storeProblems(full)).toEqual({});
    expect(rules.newStoreBody(full)).toEqual({
      storeName: 'মেঘ ফ্যাশন মিরপুর',
      contactName: 'রুমানা আক্তার',
      contactNumber: '01711234567',
      storeAddress: 'বাসা ১২, রোড ৪, মিরপুর ১০, ঢাকা',
      cityId: '1',
      zoneId: '2',
      areaId: '3',
      use: true,
    });
    expect(rules.storeProblems({ ...full, storeAddress: 'মিরপুর' }).storeAddress).toBe(
      'অন্তত 15 অক্ষর: বাসা, রোড, এলাকা',
    );
  });

  it('says what happened to a new store: chosen, kept, or waiting for the courier', () => {
    const store = (id: string, active: boolean): PickupStore => ({
      id,
      name: id,
      address: null,
      active,
    });
    expect(
      rules.storeAddedOutcome({ stores: [store('n', false)], chosenId: 'a', addedId: 'n' }),
    ).toEqual({ kind: 'waiting', id: 'n' });
    expect(
      rules.storeAddedOutcome({ stores: [store('n', true)], chosenId: 'n', addedId: 'n' }),
    ).toEqual({ kind: 'chosen' });
    expect(
      rules.storeAddedOutcome({ stores: [store('n', true)], chosenId: 'a', addedId: 'n' }),
    ).toEqual({ kind: 'kept' });
  });

  it('reads the server field problems', () => {
    expect(
      rules.fieldProblems({ fields: [{ field: 'storeName', message: 'খুব ছোট' }, 'x'] }),
    ).toEqual({ storeName: 'খুব ছোট' });
    expect(rules.fieldProblems({})).toEqual({});
  });
});

describe('the fake-order check (F-16)', () => {
  it('takes an empty smallest amount, or one above ৳0 with two decimals at most', () => {
    expect(fraud.minProblem('')).toBeNull();
    expect(fraud.minProblem(' 500 ')).toBeNull();
    expect(fraud.minProblem('499.50')).toBeNull();
    for (const bad of ['0', 'abc', '12.345', '-5'])
      expect(fraud.minProblem(bad)).toBe('৳0-এর বেশি একটা অ্যামাউন্ট লিখুন, অথবা খালি রাখুন।');
  });

  it('sends the smallest amount only while the check is on', () => {
    expect(fraud.ruleBody(false, '500')).toEqual({ codOrders: false, minAmount: null });
    expect(fraud.ruleBody(true, '')).toEqual({ codOrders: true, minAmount: null });
    expect(fraud.ruleBody(true, ' 500 ')).toEqual({ codOrders: true, minAmount: '500' });
    expect(fraud.amountText('500.00')).toBe('500');
    expect(fraud.amountText(null)).toBe('');
  });

  it('shows সেভ করুন only once something changed', () => {
    const saved = { codOrders: true, minAmount: '500.00' };
    expect(fraud.ruleChanged(saved, true, '500')).toBe(false);
    expect(fraud.ruleChanged(saved, true, '600')).toBe(true);
    expect(fraud.ruleChanged(saved, true, '')).toBe(true);
    expect(fraud.ruleChanged(saved, false, '500')).toBe(true);
    expect(fraud.ruleChanged({ codOrders: false, minAmount: null }, false, '300')).toBe(false);
  });

  it('reads whether Steadfast is connected, and what a check costs', () => {
    expect(fraud.steadfastConnected(null)).toBeUndefined();
    expect(fraud.steadfastConnected([])).toBe(false);
    expect(
      fraud.steadfastConnected([connection({ courierKey: 'steadfast', name: 'Steadfast' })]),
    ).toBe(true);
    expect(fraud.costText(null)).toBeNull();
    expect(fraud.costText([{ key: 'sms', value: '0.55' }])).toBeNull();
    expect(fraud.costText([{ key: 'fraud_check', value: '0' }])).toBe('এখন প্রতিটি চেক ফ্রি।');
    expect(fraud.costText([{ key: 'fraud_check', value: '0.50' }])).toMatch(
      /^প্রতিটি চেকে ক্রেডিট থেকে 50 ক্রেডিট কাটে, শুধু Steadfast উত্তর দিলে।$/,
    );
  });
});

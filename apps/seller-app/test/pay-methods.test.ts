import { describe, expect, it, vi } from 'vitest';

// The words read the app's language from i18n.ts, which reaches Expo's storage; the tests read Bangla.
vi.mock('../src/i18n', () => ({ currentLanguage: () => 'bn' }));

const rules = await import('../src/pay-methods/rules');
type PaymentAccount = import('../src/pay-methods/model').PaymentAccount;
type PaymentMethodRow = import('../src/pay-methods/model').PaymentMethodRow;
type PaymentMethodsView = import('../src/pay-methods/model').PaymentMethodsView;
type AccountMethod = import('../src/pay-methods/model').AccountMethod;

function account(id: string, change: Partial<PaymentAccount> = {}): PaymentAccount {
  return {
    id,
    accountName: 'রুমানা আক্তার',
    number: '01711234567',
    accountType: 'personal',
    note: null,
    bankName: null,
    accountNumber: null,
    branch: null,
    routingNumber: null,
    swiftCode: null,
    instructions: null,
    active: true,
    hasCredentials: false,
    credentialsUnreadable: false,
    sandbox: false,
    automated: false,
    ...change,
  };
}

function method(key: AccountMethod, change: Partial<PaymentMethodRow> = {}): PaymentMethodRow {
  return {
    method: key,
    kind: key === 'bank' ? 'bank' : 'wallet',
    enabled: false,
    levels: ['manual'],
    way: 'manual',
    ways: ['manual'],
    accounts: [],
    ...change,
  };
}

const BKASH_ON = method('bkash', {
  enabled: true,
  way: 'listener',
  ways: ['automated', 'listener', 'manual'],
  accounts: [account('a1')],
});
const NAGAD_ON = method('nagad', { enabled: true, accounts: [account('a2')] });

function view(ownerPhoneVerified: boolean, methods: PaymentMethodRow[]): PaymentMethodsView {
  return { ownerPhoneVerified, methods };
}

describe('which methods show by the owner phone (TVR-01: F-10, F-37)', () => {
  it('with no verified phone, every method is locked behind the phone (cash on delivery only)', () => {
    const page = view(false, [BKASH_ON, NAGAD_ON, method('rocket'), method('bank')]);
    expect(rules.noPhone(page)).toBe(true);
    const lines = rules.linesOf(page, true);
    expect(lines.map((line) => line.method)).toEqual(['bkash', 'nagad', 'rocket', 'bank']);
    expect(lines.every((line) => line.locked)).toBe(true);
    expect(lines.every((line) => line.sub === 'ফোন নম্বর ভেরিফাই হলে চালু করা যাবে')).toBe(true);
    expect(lines.some((line) => line.add || line.tag !== null)).toBe(false);
  });

  it('with a phone, the wallets set up and the bank show, nothing locked', () => {
    const page = view(true, [BKASH_ON, NAGAD_ON, method('rocket'), method('upay'), method('bank')]);
    expect(rules.noPhone(page)).toBe(false);
    const lines = rules.linesOf(page, true);
    expect(lines.map((line) => line.method)).toEqual(['bkash', 'nagad', 'bank']);
    expect(lines.some((line) => line.locked)).toBe(false);
  });

  it('a wallet switched off but with an account still shows, as does one on with none', () => {
    const page = view(true, [
      method('rocket', { accounts: [account('r1', { active: false })] }),
      method('upay', { enabled: true }),
    ]);
    expect(rules.linesOf(page, true).map((line) => line.method)).toEqual(['rocket', 'upay']);
  });

  it("F-37's rows: the wallet and type, the number and how it is checked, and the state", () => {
    const [bkash, nagad, bank] = rules.linesOf(
      view(true, [BKASH_ON, NAGAD_ON, method('bank')]),
      true,
    );
    expect(bkash).toMatchObject({
      title: 'bKash পার্সোনাল',
      sub: '01711234567 · লিসেনার ফোনে চেক',
      tag: { label: 'অ্যাক্টিভ' },
      add: false,
    });
    expect(nagad).toMatchObject({ title: 'Nagad পার্সোনাল', sub: '01711234567 · হাতে চেক' });
    expect(bank).toMatchObject({
      title: 'ব্যাংক ট্রান্সফার',
      sub: 'কোনো অ্যাকাউন্ট নেই',
      tag: null,
      add: true,
    });
  });

  it('staff see no যোগ; an off method with an account says so with বন্ধ', () => {
    const off = method('nagad', { accounts: [account('n1', { active: false })] });
    const [bank, nagad] = rules.linesOf(view(true, [method('bank'), off]), false);
    expect(bank?.add).toBe(false);
    expect(nagad).toMatchObject({
      sub: 'বন্ধ · 1টি অ্যাকাউন্ট সেভ করা আছে',
      tag: { label: 'বন্ধ' },
    });
  });

  it('F-38 offers every wallet the server shows the shop, never the bank', () => {
    const page = view(true, [BKASH_ON, method('rocket'), method('bank')]);
    expect(rules.walletsOf(page).map((row) => row.method)).toEqual(['bkash', 'rocket']);
  });

  it("the listener's note: phones paired, none paired, or no method on the listener", () => {
    const page = view(true, [BKASH_ON, NAGAD_ON]);
    expect(rules.listenerNote(page, 1)).toEqual({
      ok: true,
      text: '1টি ফোন পেয়ার করা আছে। bKash-এর SMS মিলিয়ে নিজে থেকে ভেরিফাই হয়।',
    });
    expect(rules.listenerNote(page, 0)?.ok).toBe(false);
    expect(rules.listenerNote(view(true, [NAGAD_ON]), 1)).toBeNull();
    expect(rules.listenerNote(page, null)).toBeNull();
  });

  it('the first time: nothing on and no account anywhere', () => {
    expect(rules.firstTime(view(true, [method('bkash'), method('bank')]))).toBe(true);
    expect(rules.firstTime(view(true, [BKASH_ON]))).toBe(false);
  });
});

describe('an account as the server takes it (WAL-01, WAL-14)', () => {
  const typed = {
    number: '01711234567',
    accountName: ' মেঘ ফ্যাশন ',
    type: 'merchant' as const,
    note: '',
  };

  it('a new wallet account: its local number, trimmed name, type, not active, no empty note', () => {
    expect(rules.walletBody(method('bkash'), null, typed)).toEqual({
      body: {
        accountName: 'মেঘ ফ্যাশন',
        number: '01711234567',
        accountType: 'merchant',
        active: false,
      },
    });
  });

  it('a number written with +88 and dashes reads as its local form', () => {
    const answer = rules.walletBody(method('nagad'), null, {
      ...typed,
      number: '+880-1711-234567',
    });
    expect('body' in answer && 'number' in answer.body ? answer.body.number : null).toBe(
      '01711234567',
    );
  });

  it("a wrong number names the method's lengths; Rocket's may be 11 or 12 digits", () => {
    expect(rules.walletBody(method('bkash'), null, { ...typed, number: '0171123' })).toEqual({
      error: 'নম্বরটি ঠিক নেই। 01 দিয়ে শুরু করে 11 সংখ্যা দিন।',
    });
    expect(rules.walletBody(method('rocket'), null, { ...typed, number: '0171' })).toEqual({
      error: 'নম্বরটি ঠিক নেই। 01 দিয়ে শুরু করে 11 বা 12 সংখ্যা দিন।',
    });
    expect(
      'body' in rules.walletBody(method('rocket'), null, { ...typed, number: '017112345678' }),
    ).toBe(true);
    expect(
      'error' in rules.walletBody(method('bkash'), null, { ...typed, number: '017112345678' }),
    ).toBe(true);
  });

  it('a number already saved for the method is refused, but an account keeps its own', () => {
    const saved = account('a1');
    const row = method('bkash', { accounts: [saved] });
    expect(rules.walletBody(row, null, typed)).toEqual({ error: 'এই নম্বরটি আগেই যোগ করা আছে।' });
    const edited = rules.walletBody(row, saved, { ...typed, note: ' Send Money করুন ' });
    expect(edited).toEqual({
      body: {
        id: 'a1',
        accountName: 'মেঘ ফ্যাশন',
        number: '01711234567',
        accountType: 'merchant',
        note: 'Send Money করুন',
        active: true,
      },
    });
  });

  it('a wallet sheet needs a number and a name', () => {
    expect(rules.walletReady({ ...typed, accountName: '  ' })).toBe(false);
    expect(rules.walletReady(typed)).toBe(true);
  });

  it("a bank's body leaves out what's optional when empty", () => {
    const bank = {
      bankName: 'ডাচ-বাংলা ব্যাংক',
      accountName: 'মেঘ ফ্যাশন',
      accountNumber: ' 1234567890 ',
      branch: 'মিরপুর',
      routingNumber: '',
      swiftCode: ' ',
      instructions: '',
    };
    expect(rules.bankReady(bank)).toBe(true);
    expect(rules.bankReady({ ...bank, accountNumber: '' })).toBe(false);
    expect(rules.bankBody(null, bank)).toEqual({
      accountName: 'মেঘ ফ্যাশন',
      bankName: 'ডাচ-বাংলা ব্যাংক',
      accountNumber: '1234567890',
      branch: 'মিরপুর',
      active: false,
    });
  });

  it('every save sends the whole list: put in, made active, taken out, switched', () => {
    const one = account('a1');
    const two = account('a2', { number: '01811234567', active: false });
    const row = method('bkash', { enabled: true, accounts: [one, two] });
    expect(
      rules.listWith(row, null, {
        accountName: 'x',
        number: '01911234567',
        accountType: 'personal',
        active: false,
      }).accounts,
    ).toHaveLength(3);
    const active = rules.listActive(row, two);
    expect(active.accounts.map((each) => each.active)).toEqual([false, true]);
    expect(rules.listWithout(row, one)).toEqual({
      enabled: true,
      accounts: [
        {
          id: 'a2',
          accountName: 'রুমানা আক্তার',
          number: '01811234567',
          accountType: 'personal',
          active: false,
        },
      ],
    });
    expect(rules.listSwitched(row, false).enabled).toBe(false);
  });

  it("a field the server refused is read by this account's place in the list", () => {
    expect(
      rules.problemsAt(
        { 'accounts.1.number': 'আগেই আছে', 'accounts.0.number': 'x', enabled: 'y' },
        1,
      ),
    ).toEqual({ number: 'আগেই আছে' });
  });
});

describe('the owner phone (F-11)', () => {
  it('reads a Bangladeshi mobile however it is written, and sends it with +88', () => {
    expect(rules.phoneToSend('01711234567')).toBe('+8801711234567');
    expect(rules.phoneToSend('+880 1711-234567')).toBe('+8801711234567');
    expect(rules.phoneToSend('1711234567')).toBe('+8801711234567');
    expect(rules.phoneToSend('0171123456')).toBeNull();
    expect(rules.phoneToSend('02123456789')).toBeNull();
  });

  it('shows it with its digits together', () => {
    expect(rules.phoneSentTo('+8801711234567')).toBe('+8801711234567');
    expect(rules.phoneLocal('+8801711234567')).toBe('01711234567');
    expect(rules.phoneTyped('01711-234 567ab')).toBe('01711-234 567');
  });
});

describe("the method's sheet and bKash's keys", () => {
  it("a method's line under its name, as the web's card head", () => {
    expect(rules.cardSubOf(BKASH_ON)).toBe('অ্যাক্টিভ: 01711234567');
    expect(rules.cardSubOf(method('nagad'))).toBe('বন্ধ');
    expect(rules.cardSubOf(method('nagad', { enabled: true }))).toBe('কোনো অ্যাকাউন্ট নেই');
  });

  it('warns the owner only, when a method is on but can take no money', () => {
    expect(rules.warningOf(method('nagad', { enabled: true }), true)).toContain(
      'অ্যাকাউন্ট যোগ না করা',
    );
    expect(rules.warningOf(method('nagad', { enabled: true }), false)).toBeNull();
    expect(
      rules.warningOf(
        method('nagad', { enabled: true, accounts: [account('n', { active: false })] }),
        true,
      ),
    ).toContain('কোনো অ্যাকাউন্ট অ্যাক্টিভ নেই');
    expect(rules.warningOf(BKASH_ON, true)).toBeNull();
  });

  it('fees with two decimals, a dash before they are read', () => {
    expect(
      rules.feesOf([
        { key: 'gateway_verification_pct', value: '1' },
        { key: 'listener_verification_pct', value: '0.1' },
      ]),
    ).toEqual({ automated: '1.00', listener: '0.10' });
    expect(rules.feesOf(null)).toEqual({ automated: '–', listener: '–' });
  });

  it('the keys sit on the automated account first, then any with keys', () => {
    const plain = account('p');
    const keyed = account('k', { hasCredentials: true });
    const chosen = account('c', { hasCredentials: true, automated: true });
    expect(rules.keyedAccount(method('bkash', { accounts: [plain, keyed, chosen] }))?.id).toBe('c');
    expect(rules.keyedAccount(method('bkash', { accounts: [plain, keyed] }))?.id).toBe('k');
    expect(
      rules.gatewayStart(method('bkash', { accounts: [account('x', { active: false }), plain] })),
    ).toBe('p');
    expect(rules.gatewayStart(method('bkash'))).toBe('');
  });

  it("a test's answer: connected, two tries used, out of reach, or bKash's code", () => {
    expect(rules.gatewayAnswer({ ok: true, code: null }).tone).toBe('ok');
    expect(rules.gatewayAnswer({ ok: false, code: 'token_limit' }).tone).toBe('warn');
    expect(rules.gatewayAnswer({ ok: false, code: 'timeout' }).text).toContain(
      'যোগাযোগ করা গেল না',
    );
    expect(rules.gatewayAnswer({ ok: false, code: '2001' }).text).toContain('কোড 2001');
  });

  it("an account's chips: its type, active, automated, and test only when automated", () => {
    expect(
      rules
        .accountChips(account('a', { automated: true, sandbox: true }))
        .map((chip) => chip.label),
    ).toEqual(['পার্সোনাল', 'অ্যাক্টিভ', 'অটোমেটিক', 'টেস্ট']);
    expect(
      rules.accountChips(account('b', { active: false, sandbox: true })).map((chip) => chip.label),
    ).toEqual(['পার্সোনাল']);
  });
});

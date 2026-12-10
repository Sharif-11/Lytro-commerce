import { ApiClientError } from '@lytronix/api-client';
import { describe, expect, it, vi } from 'vitest';

// The words read the app's language from i18n.ts, which reaches Expo's storage; the tests read Bangla.
vi.mock('../src/i18n', () => ({ currentLanguage: () => 'bn' }));

const team = await import('../src/team/rules');
const shop = await import('../src/shop-details/rules');
type StaffMember = import('../src/team/model').StaffMember;
type RoleSummary = import('../src/team/model').RoleSummary;
type ShopSettings = import('../src/shop-details/model').ShopSettings;

function person(change: Partial<StaffMember> = {}): StaffMember {
  return {
    id: 's1',
    phone: '+8801812345678',
    name: 'নাসির উদ্দিন',
    isOwner: false,
    active: true,
    createdAt: '2026-11-01T04:00:00.000Z',
    mustSetPassword: false,
    roleIds: [],
    ...change,
  };
}

const ROLES: RoleSummary[] = [
  { id: 'r1', name: 'ম্যানেজার', permissions: ['orders:read', 'orders:manage'], holders: 1 },
  { id: 'r2', name: 'প্যাকার', permissions: ['orders:read'], holders: 2 },
];

describe('seats (STF-02: the owner counts as one)', () => {
  it('says the seats in use against the plan, the owner among them', () => {
    expect(team.seatsLine({ used: 3, total: 3 })).toBe('মালিকসহ 3টির মধ্যে 3টি সিট');
    expect(team.seatsLine({ used: 2, total: null })).toBe(
      'মালিকসহ 2টা সিট ব্যবহার হচ্ছে; কোনো লিমিট নেই',
    );
  });

  it('is full when every seat, the owner’s included, is used', () => {
    expect(team.seatsFull({ used: 3, total: 3 })).toBe(true);
    expect(team.seatsFull({ used: 2, total: 3 })).toBe(false);
    // A plan with no seat key gets one seat from the server: the owner alone fills it.
    expect(team.seatsFull({ used: 1, total: 1 })).toBe(true);
    // Over the plan (a smaller plan taken later) is still full.
    expect(team.seatsFull({ used: 4, total: 2 })).toBe(true);
  });

  it('never fills unlimited seats, nor seats not read yet', () => {
    expect(team.seatsFull({ used: 40, total: null })).toBe(false);
    expect(team.seatsFull(null)).toBe(false);
    expect(team.seatsFull(undefined)).toBe(false);
  });

  it('counts the seats still free', () => {
    expect(team.seatsFree({ used: 1, total: 3 })).toBe(2);
    expect(team.seatsFree({ used: 4, total: 3 })).toBe(0);
    expect(team.seatsFree({ used: 4, total: null })).toBeNull();
  });
});

describe('the team list (F-03)', () => {
  it('puts the owner first, then the active, then the rest', () => {
    const sorted = team.sortPeople([
      person({ id: 'off', active: false }),
      person({ id: 'on' }),
      person({ id: 'owner', isOwner: true }),
    ]);
    expect(sorted.map((each) => each.id)).toEqual(['owner', 'on', 'off']);
  });

  it('shows the phone with its digits together and the roles in the tag', () => {
    expect(team.memberRow(person({ roleIds: ['r1', 'r2'] }), ROLES)).toEqual({
      title: 'নাসির উদ্দিন',
      sub: '01812345678',
      tag: 'ম্যানেজার, প্যাকার',
      owner: false,
    });
    expect(team.memberRow(person({ isOwner: true, name: 'রুমানা আক্তার' }), ROLES).tag).toBe(
      'মালিক',
    );
    expect(team.memberRow(person(), ROLES).tag).toBe('কোনো রোল নেই');
  });

  it('names someone without a name by their phone, and marks the inactive and those with no password', () => {
    expect(team.memberRow(person({ name: null }), ROLES)).toMatchObject({
      title: '01812345678',
      sub: '',
    });
    expect(team.memberRow(person({ active: false }), ROLES).sub).toBe('01812345678 · ইনঅ্যাক্টিভ');
    expect(team.memberRow(person({ mustSetPassword: true }), ROLES).sub).toBe(
      '01812345678 · পাসওয়ার্ড সেট হয়নি',
    );
    // An inactive member's unset password isn't theirs to worry about until they're back.
    expect(team.memberRow(person({ active: false, mustSetPassword: true }), ROLES).sub).toBe(
      '01812345678 · ইনঅ্যাক্টিভ',
    );
  });

  it('asks the team permissions by their text, the owner holding every one', () => {
    expect(team.holds({ isOwner: true, permissions: [] }, 'staff:manage')).toBe(true);
    expect(team.holds({ isOwner: false, permissions: ['staff:read'] }, 'staff:manage')).toBe(false);
    expect(team.holds({ isOwner: false, permissions: ['staff:manage'] }, 'staff:manage')).toBe(
      true,
    );
    expect(team.canPay({ isOwner: false, permissions: ['payments:manage'] })).toBe(false);
    expect(team.canPay({ isOwner: false, permissions: ['payments:manage', 'payments:read'] })).toBe(
      true,
    );
  });
});

describe('adding staff (F-04, STF-01)', () => {
  const form = { phone: '01712345678', name: ' কামাল ', password: 'k7m4-p9qx', roleIds: ['r2'] };

  it('sends the phone as +880…, the name trimmed and the roles', () => {
    expect(team.staffBody(form)).toEqual({
      body: { phone: '+8801712345678', password: 'k7m4-p9qx', name: 'কামাল', roleIds: ['r2'] },
    });
  });

  it('reads the phone however it is written', () => {
    for (const typed of ['+8801712345678', '880 1712-345678', '০১৭১২৩৪৫৬৭৮'])
      expect(team.staffBody({ ...form, phone: typed })).toMatchObject({
        body: { phone: '+8801712345678' },
      });
  });

  it('leaves a blank name out, and refuses a phone that is not a mobile number', () => {
    expect(team.staffBody({ ...form, name: '  ' })).toEqual({
      body: { phone: '+8801712345678', password: 'k7m4-p9qx', roleIds: ['r2'] },
    });
    expect(team.staffBody({ ...form, phone: '0171234' })).toEqual({ error: 'phone' });
    expect(team.staffBody({ ...form, phone: '01212345678' })).toEqual({ error: 'phone' });
  });

  it('clears a blank name when someone is changed', () => {
    expect(team.staffChange('  ', ['r1'])).toEqual({ name: null, roleIds: ['r1'] });
    expect(team.staffChange(' শিমু ', [])).toEqual({ name: 'শিমু', roleIds: [] });
  });

  it('ticks and unticks a role, and says what is picked', () => {
    expect(team.toggledId(['r1'], 'r2')).toEqual(['r1', 'r2']);
    expect(team.toggledId(['r1', 'r2'], 'r1')).toEqual(['r2']);
    expect(team.rolesText(['r2'], ROLES)).toBe('প্যাকার');
    expect(team.rolesText([], ROLES)).toBe('কোনো রোল নেই');
  });
});

describe('the first password (STF-01, STF-13: the web’s rule)', () => {
  it('is two groups of four from letters that cannot be mistaken', () => {
    let next = 0;
    const counting = new team.FirstPassword((below) => next++ % below);
    expect(counting.suggest()).toBe('abcd-efgh');
    expect(team.PASSWORD_LETTERS).not.toMatch(/[01ilo]/);
  });

  it('makes a fresh one each time from the phone’s own source', () => {
    const made = Array.from({ length: 20 }, () => team.firstPassword.suggest());
    for (const password of made) {
      expect(team.isFirstPassword(password)).toBe(true);
      expect(password).toHaveLength(9);
    }
    expect(new Set(made).size).toBeGreaterThan(1);
  });

  it('knows a password the web would not make', () => {
    expect(team.isFirstPassword('meghPack42')).toBe(false);
    expect(team.isFirstPassword('k7m4p9qx')).toBe(false);
    expect(team.isFirstPassword('k7m4-p9q0')).toBe(false);
  });
});

describe('roles (F-05, STF-07…STF-09)', () => {
  it('says what a role lets someone do, a change permission standing for its see', () => {
    expect(team.roleLine(['orders:read', 'orders:manage', 'products:read'])).toBe(
      'অর্ডার কনফার্ম, শিপ ও ক্যানসেল করা · প্রোডাক্ট দেখা',
    );
    expect(team.roleLine(['payments:manage', 'chat:read'])).toBe(
      'প্ল্যান, অ্যাড-অন ও প্যাকের পেমেন্ট করা',
    );
  });

  it('groups only the web’s eighteen permissions, each once', () => {
    const rows = team.PERMISSION_GROUPS.flatMap((group) => group.rows.map((row) => row.permission));
    expect(rows).toHaveLength(18);
    expect(new Set(rows).size).toBe(18);
    expect(rows).not.toContain('wallets:manage');
  });

  it('keeps a permission the editor does not offer, and drops one the server does not know', () => {
    const draft = team.draftOf({
      id: 'r',
      name: 'চ্যাট',
      permissions: ['chat:reply', 'orders:read', 'made:up'],
      holders: 0,
    });
    expect(draft.permissions).toEqual(['chat:reply', 'orders:read']);
    expect(team.toggled(draft, 'orders:read').permissions).toEqual(['chat:reply']);
    expect(team.toggled(draft, 'staff:read').permissions).toContain('staff:read');
  });

  it('needs a name, and sends it trimmed', () => {
    expect(team.roleBody({ name: '  ', permissions: [] })).toEqual({ error: 'name' });
    expect(team.roleBody({ name: ' প্যাকার ', permissions: ['orders:read'] })).toEqual({
      body: { name: 'প্যাকার', permissions: ['orders:read'] },
    });
  });

  it('reads how many still hold a role the server would not delete', () => {
    expect(team.heldBy(new ApiClientError('conflict', 'held', { holders: 2 }, 409), 1)).toBe(2);
    expect(team.heldBy(new ApiClientError('conflict', 'held', {}, 409), 1)).toBe(1);
    expect(team.heldBy(new ApiClientError('internal_error', 'boom', {}, 500), 1)).toBeNull();
    expect(team.holdersText(1)).toBe('1 জন');
  });
});

describe('no seat free (F-06, STF-04)', () => {
  const seat = {
    suggestions: {
      first: {
        kind: 'addons' as const,
        items: [
          { addonId: 'a', key: 'seat', name: 'সিট', metric: 'seats', quantity: 2, monthly: 298 },
        ],
        monthly: 298,
      },
      alternative: {
        kind: 'plan' as const,
        planId: 'p',
        name: 'Growth',
        price: 649,
        months: 1,
        monthly: 649,
      },
    },
  };

  it('finds a seat’s monthly price and a plan among the suggestions', () => {
    expect(team.seatWays(seat)).toEqual({
      seat: { key: 'seat', monthly: 149 },
      plan: { planId: 'p', name: 'Growth' },
    });
    expect(team.seatWays(null)).toEqual({ seat: null, plan: null });
    expect(team.seatWays({ suggestions: null })).toEqual({ seat: null, plan: null });
  });

  it('tells a payer the ways out, and anyone else the one they have', () => {
    const ways = team.seatWays(seat);
    expect(team.seatFullText({ kind: 'add' }, { used: 3, total: 3 }, ways, true)).toBe(
      'মালিকসহ 3টা সিটই ব্যবহার হচ্ছে। নতুন কাউকে যোগ করতে কাউকে ইনঅ্যাক্টিভ করুন, একটা সিট কিনুন (৳149/মাস), বা Growth-এ যান।',
    );
    expect(
      team.seatFullText({ kind: 'reactivate', name: 'শিমু' }, { used: 3, total: 3 }, ways, false),
    ).toBe(
      'শিমু-কে আবার অ্যাক্টিভ করতে একটা সিট লাগবে: 3টির মধ্যে 3টিই ব্যবহার হচ্ছে। সিট খালি করতে কাউকে ইনঅ্যাক্টিভ করুন। সিট কেনা বা প্ল্যান বদলানো শুধু মালিক পারেন।',
    );
    expect(
      team.seatFullText({ kind: 'add' }, { used: 1, total: 1 }, { seat: null, plan: null }, true),
    ).toBe('মালিকসহ 1টা সিটই ব্যবহার হচ্ছে। নতুন কাউকে যোগ করতে আগে কাউকে ইনঅ্যাক্টিভ করুন।');
  });

  it('opens the dialog for a refusal for want of a seat, not an error line', () => {
    expect(team.refusedForSeat(new ApiClientError('plan_limit_reached', 'full', {}, 403))).toBe(
      true,
    );
    expect(team.refusedForSeat(new ApiClientError('conflict', 'x', {}, 409))).toBe(false);
    expect(team.refusedForSeat(new Error('offline'))).toBe(false);
  });
});

describe('shop details (F-07, TEN-30)', () => {
  const saved: ShopSettings = {
    shopName: 'মেঘ ফ্যাশন',
    contactPhone: '+8801711234567',
    contactEmail: null,
    businessAddress: 'মিরপুর ১০, ঢাকা',
    whatsapp: null,
    messenger: 'meghfashion',
    facebookPage: 'https://www.facebook.com/meghfashion',
    whatsappOffer: '01711234567',
  };
  const form = shop.formOf(saved);

  it('fills the fields as people write them', () => {
    expect(form).toEqual({
      shopName: 'মেঘ ফ্যাশন',
      phone: '01711234567',
      whatsapp: '',
      messenger: 'meghfashion',
      facebookPage: 'facebook.com/meghfashion',
      email: '',
      address: 'মিরপুর ১০, ঢাকা',
    });
  });

  it('sends every field, a blank one cleared and the phones as +880…', () => {
    expect(shop.shopChange({ ...form, whatsapp: '01811 223344', email: ' ' })).toEqual({
      change: {
        shopName: 'মেঘ ফ্যাশন',
        contactPhone: '+8801711234567',
        contactEmail: null,
        businessAddress: 'মিরপুর ১০, ঢাকা',
        whatsapp: '+8801811223344',
        messenger: 'meghfashion',
        facebookPage: 'facebook.com/meghfashion',
      },
      errors: null,
    });
    expect(shop.shopChange({ ...form, phone: '' }).change?.contactPhone).toBeNull();
  });

  it('finds the web’s problems before sending', () => {
    const wrong = shop.shopChange({
      ...form,
      phone: '017112',
      whatsapp: '12345678901',
      messenger: 'facebook.com/groups/x',
      facebookPage: 'instagram.com/megh',
    });
    expect(wrong.change).toBeNull();
    expect(wrong.errors).toEqual({
      phone: 'সঠিক মোবাইল নম্বর দিন, যেমন 1711 234 567।',
      whatsapp: '01 দিয়ে শুরু 11 সংখ্যার মোবাইল নম্বর দিন।',
      messenger: 'পেজের ইউজারনেম বা m.me লিংক দিন, যেমন m.me/meghfashion',
      facebookPage: 'facebook.com-এর পেজ লিংক দিন, যেমন facebook.com/meghfashion',
    });
    expect(shop.shopChange({ ...form, messenger: 'm.me/meghfashion' }).errors).toBeNull();
    expect(
      shop.shopChange({ ...form, facebookPage: 'https://m.facebook.com/megh' }).errors,
    ).toBeNull();
  });

  it('offers the owner’s phone for WhatsApp only while there is none and the box is empty', () => {
    expect(shop.whatsappOffer(saved, '', false, true)).toBe('01711234567');
    // Put away with "অন্য নম্বর", typed into, set already, no offer, or someone who may not change settings.
    expect(shop.whatsappOffer(saved, '', true, true)).toBeNull();
    expect(shop.whatsappOffer(saved, '018', false, true)).toBeNull();
    expect(shop.whatsappOffer({ ...saved, whatsapp: '01711234567' }, '', false, true)).toBeNull();
    expect(shop.whatsappOffer({ ...saved, whatsappOffer: null }, '', false, true)).toBeNull();
    expect(shop.whatsappOffer(saved, '', false, false)).toBeNull();
    expect(shop.whatsappOffer(null, '', false, true)).toBeNull();
  });
});

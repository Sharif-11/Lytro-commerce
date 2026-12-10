import { ApiClientError } from '@lytronix/api-client';
import { describe, expect, it, vi } from 'vitest';

// The words read the app's language from i18n.ts, which reaches Expo's storage; the tests read Bangla.
vi.mock('../src/i18n', () => ({ currentLanguage: () => 'bn' }));

const rules = await import('../src/customers/rules');
type CustomerSummary = import('../src/customers/model').CustomerSummary;

/** 10:42 in Dhaka on 3 December. */
const NOW = new Date('2026-12-03T04:42:00.000Z');
const OWNER = { isOwner: true, permissions: [] };

function customer(change: Partial<CustomerSummary> = {}): CustomerSummary {
  return {
    id: 'c1',
    name: 'রুমানা আক্তার',
    phone: '01711234567',
    orderCount: 7,
    totalSpent: '11420.00',
    lastOrderAt: '2026-12-03T04:10:00.000Z',
    firstOrderAt: '2026-08-12T06:00:00.000Z',
    hasAccount: true,
    ...change,
  };
}

describe('the search text (name or the phone’s last 4 digits)', () => {
  it('reads Bangla digits as Latin ones', () => {
    expect(rules.searchText('১২৩৪')).toBe('1234');
    expect(rules.searchText(' 1234 ')).toBe('1234');
  });

  it('takes the spaces and dashes out of a phone, and its +88', () => {
    expect(rules.searchText('01711-234567')).toBe('01711234567');
    expect(rules.searchText('০১৭১১ ২৩৪৫৬৭')).toBe('01711234567');
    expect(rules.searchText('+880 1711 234567')).toBe('01711234567');
    expect(rules.searchText('8801711234567')).toBe('01711234567');
  });

  it('keeps an order number’s dash, and joins other digits typed apart', () => {
    expect(rules.searchText('261203-0007')).toBe('261203-0007');
    expect(rules.searchText('২৬১২০৩-০০০৭')).toBe('261203-0007');
    expect(rules.searchText('12 34')).toBe('1234');
  });

  it('sends a name as typed, trimmed', () => {
    expect(rules.searchText('  রুমানা ')).toBe('রুমানা');
    expect(rules.searchText('Rumana 01')).toBe('Rumana 01');
    expect(rules.searchText('')).toBe('');
    expect(rules.searchText('   ')).toBe('');
  });
});

describe('a customer’s row (D-28) and the search’s (D-31)', () => {
  it('says the orders, what they came to and an account', () => {
    expect(rules.rowLine(customer())).toBe('7টি অর্ডার · মোট ৳11,420 · অ্যাকাউন্ট আছে');
    expect(rules.rowLine(customer({ hasAccount: false, orderCount: 1, totalSpent: '0' }))).toBe(
      '1টি অর্ডার · মোট ৳0',
    );
  });

  it('gives the search the phone, digits together, and the orders', () => {
    expect(rules.searchLine(customer())).toBe('01711234567 · 7টি অর্ডার');
    expect(rules.searchLine(customer({ phone: null }))).toBe('7টি অর্ডার');
  });

  it('names a customer, or their phone, and takes the name’s first letter', () => {
    expect(rules.customerName(customer())).toBe('রুমানা আক্তার');
    expect(rules.customerName(customer({ name: null }))).toBe('01711234567');
    expect(rules.initialOf('রুমানা আক্তার')).toBe('র');
    expect(rules.initialOf('arif')).toBe('A');
    expect(rules.initialOf('  ')).toBe('?');
  });

  it('says the last order’s day as the sketch does', () => {
    expect(rules.lastDay('2026-12-03T00:10:00.000Z', NOW)).toBe('আজ');
    // 23:30 in Dhaka on 2 December is yesterday, though fewer than 24 hours ago.
    expect(rules.lastDay('2026-12-02T17:30:00.000Z', NOW)).toBe('গতকাল');
    expect(rules.lastDay('2026-12-01T09:00:00.000Z', NOW)).toBe('2 দিন');
    expect(rules.lastDay('2026-11-28T09:00:00.000Z', NOW)).toBe('5 দিন');
    expect(rules.lastDay('2026-08-12T06:00:00.000Z', NOW)).toBe('12 আগস্ট');
    expect(rules.lastDay(null, NOW)).toBeNull();
  });

  it('says the storefront account in a row', () => {
    expect(rules.storeLine({ account: { createdAt: '2026-08-12T06:00:00.000Z' } })).toBe(
      'আছে · ফোন আর পাসওয়ার্ড',
    );
    expect(rules.storeLine({ account: null })).toBe('নেই · গেস্ট হিসেবে অর্ডার করেন');
  });

  it('names the last address’s thana and district where the places know them', () => {
    const places = {
      zillas: [
        {
          id: 1,
          nameBn: 'ঢাকা',
          nameEn: 'Dhaka',
          thanas: [{ id: 7, nameBn: 'মিরপুর', nameEn: 'Mirpur' }],
        },
      ],
    };
    expect(rules.addressLine({ locationId: 7, deliveryAddress: 'বাসা ১২' }, places, 'bn')).toBe(
      'বাসা ১২ · মিরপুর, ঢাকা',
    );
    expect(rules.addressLine({ locationId: 9, deliveryAddress: 'বাসা ১২' }, places, 'en')).toBe(
      'বাসা ১২',
    );
    expect(rules.addressLine(null, places, 'bn')).toBeNull();
  });
});

describe('erasing a customer (D-30)', () => {
  it('names the open orders a refusal gives', () => {
    const refused = new ApiClientError(
      'conflict',
      'open orders',
      { orders: ['261203-0007', 261201] },
      409,
    );
    expect(rules.openOrdersOf(refused)).toEqual(['261203-0007', '261201']);
  });

  it('reads nothing from any other failure', () => {
    expect(
      rules.openOrdersOf(new ApiClientError('internal_error', 'boom', { orders: ['x'] }, 500)),
    ).toBeNull();
    expect(rules.openOrdersOf(new ApiClientError('conflict', 'no list', {}, 409))).toBeNull();
    expect(rules.openOrdersOf(new Error('offline'))).toBeNull();
  });
});

describe('the one search’s groups (D-31)', () => {
  it('shows what was found in the web’s order, with সব দেখুন past two', () => {
    expect(rules.searchGroups(OWNER, { products: 5, orders: 1, customers: 3 })).toEqual([
      { key: 'orders', total: 1, seeAll: false },
      { key: 'customers', total: 3, seeAll: true },
      { key: 'products', total: 5, seeAll: true },
    ]);
  });

  it('leaves out a group that found nothing, or wasn’t asked', () => {
    expect(rules.searchGroups(OWNER, { orders: 0, customers: null, products: 2 })).toEqual([
      { key: 'products', total: 2, seeAll: false },
    ]);
  });

  it('shows only what the viewer may read', () => {
    const staff = { isOwner: false, permissions: ['orders:read', 'products:read'] };
    expect(rules.searchGroups(staff, { orders: 2, customers: 4, products: 1 })).toEqual([
      { key: 'orders', total: 2, seeAll: false },
      { key: 'products', total: 1, seeAll: false },
    ]);
    expect(rules.mayRead(staff, 'customers')).toBe(false);
    expect(rules.mayRead(staff, 'orders')).toBe(true);
  });
});

describe('a storefront password (CUS-14)', () => {
  it('is two short words and four digits, as the web makes one', () => {
    expect(rules.generatedPassword([29, 45, 6392])).toBe('megh-7392-tara');
    expect(rules.generatedPassword()).toMatch(/^[a-z]+-\d{4}-[a-z]+$/);
    expect(rules.generatedPassword().length).toBeLessThanOrEqual(20);
  });
});

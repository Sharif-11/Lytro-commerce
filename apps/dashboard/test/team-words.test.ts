import { describe, expect, it } from 'vitest';
import { ApiClientError } from '@lytronix/api-client';
import { Permission } from '@lytronix/validators';
import bn from '../src/i18n/locales/menu/bn.json';
import en from '../src/i18n/locales/menu/en.json';
import { FirstPassword, PASSWORD_LETTERS } from '../src/lib/first-password';
import type { StaffMember } from '../src/types/staff';
import {
  EMPTY_ROLE,
  PERMISSION_ROWS,
  personLabel,
  refusedForSeat,
  roleLine,
  seatsFull,
  sortPeople,
  toggled,
} from '../src/views/team/team-words';

// The key and its values, so the wording is checked without the dictionary.
const t = (key: string, options?: Record<string, unknown>): string =>
  options ? `${key} ${JSON.stringify(options)}` : key;

function memberOf(given: Partial<StaffMember>): StaffMember {
  return {
    id: 'u-1',
    phone: '+8801611222333',
    name: 'Kamal',
    isOwner: false,
    active: true,
    createdAt: '2026-10-01T04:00:00.000Z',
    mustSetPassword: false,
    roleIds: [],
    ...given,
  };
}

describe('the role editor', () => {
  it('offers the eighteen permissions of the sections that exist, paying saying it spends the balance', () => {
    expect(PERMISSION_ROWS).toHaveLength(18);
    expect(PERMISSION_ROWS.filter((row) => row.note).map((row) => row.permission)).toEqual([
      Permission.PaymentsManage,
    ]);
    for (const row of PERMISSION_ROWS) {
      expect((bn as Record<string, unknown>)[row.label], row.label).toBeTypeOf('string');
      expect((en as Record<string, unknown>)[row.label], row.label).toBeTypeOf('string');
    }
  });

  it('ticks and unticks one permission at a time', () => {
    const once = toggled(EMPTY_ROLE, Permission.AuditRead);
    expect(once.permissions).toEqual([Permission.AuditRead]);
    expect(toggled(once, Permission.AuditRead).permissions).toEqual([]);
    expect(EMPTY_ROLE.permissions).toEqual([]);
  });
});

describe("a role's line", () => {
  it('says what the role lets someone do, leaving out "see" where it may also change it', () => {
    expect(
      roleLine(['products:read', 'products:manage', 'inventory:read', 'inventory:manage'], t),
    ).toBe('pmProductsManage · pmStockManage');
    expect(roleLine(['inventory:read', 'audit:read'], t)).toBe('pmStockRead · pmAudit');
  });

  it('keeps the editor’s order and ignores what the editor does not offer', () => {
    expect(roleLine(['settings:manage', 'orders:read', 'keys:manage'], t)).toBe(
      'pmOrdersRead · pmKeys · pmSettings',
    );
    expect(roleLine(['orders:manage', 'orders:read', 'orders:delete', 'wallets:manage'], t)).toBe(
      'pmOrdersManage · pmOrdersDelete',
    );
    expect(roleLine([], t)).toBe('');
  });
});

describe('the people', () => {
  it('puts the owner first, then the active, then the inactive', () => {
    const people = sortPeople([
      memberOf({ id: 'off', active: false }),
      memberOf({ id: 'on' }),
      memberOf({ id: 'owner', isOwner: true }),
    ]);
    expect(people.map((each) => each.id)).toEqual(['owner', 'on', 'off']);
  });

  it('names a person by their name, else their phone as the sketch writes it', () => {
    expect(personLabel(memberOf({}))).toBe('Kamal');
    expect(personLabel(memberOf({ name: null }))).toBe('01611222333');
  });
});

describe('the seats', () => {
  it('are full when every one is in use; unlimited never fills', () => {
    expect(seatsFull({ used: 2, total: 2 })).toBe(true);
    expect(seatsFull({ used: 1, total: 2 })).toBe(false);
    expect(seatsFull({ used: 9, total: null })).toBe(false);
    expect(seatsFull(undefined)).toBe(false);
  });

  it('give the seat sheet a refusal past the seats, short credits or a non-payer, and nothing else', () => {
    const past = new ApiClientError(
      'plan_limit_reached',
      'Seats full',
      { credits: 4900, balance: 6350 },
      402,
    );
    expect(refusedForSeat(past)).toBe(true);
    expect(
      refusedForSeat(
        new ApiClientError('conflict', 'More now', { credits: 4900, balance: 1 }, 409),
      ),
    ).toBe(true);
    expect(refusedForSeat(new ApiClientError('forbidden', 'Ask the owner', {}, 403))).toBe(true);
    expect(refusedForSeat(new ApiClientError('quota_exceeded', 'Short', {}, 429))).toBe(true);
    expect(refusedForSeat(new ApiClientError('conflict', 'Taken', {}, 409))).toBe(false);
    expect(refusedForSeat(new Error('offline'))).toBe(false);
  });
});

describe('a first password', () => {
  it('is two groups of four from letters and digits that cannot be taken for one another', () => {
    expect(PASSWORD_LETTERS).not.toMatch(/[0o1li]/);
    const password = new FirstPassword().suggest();
    expect(password).toMatch(/^[a-hjkmnp-z2-9]{4}-[a-hjkmnp-z2-9]{4}$/);
  });

  it('takes each character from the random source', () => {
    const sequence = [9, 28, 10, 25, 12, 30, 13, 20];
    let next = 0;
    expect(new FirstPassword(() => sequence[next++] ?? 0).suggest()).toBe('k7m4-p9qx');
  });
});

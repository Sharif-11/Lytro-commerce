import type { TFunction } from 'i18next';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { PlatformAuditAction } from '@lytronix/validators';
import bn from '../src/i18n/locales/bn.json';
import en from '../src/i18n/locales/en.json';
import { actionWords, lineOf } from '../src/views/audit/summary';
import type { AuditEntry } from '../src/types/records';

// SHOP-LINK-CHANGE-DESIGN SLC-16, SLC-18: the console's audit log names the two new platform actions and writes what
// changed, then the reason.

const t = ((key: string, options?: { defaultValue?: string }) => {
  const [group, kind, action] = key.split('.');
  if (group === 'audit' && kind === 'actions' && action) {
    return (en.audit.actions as Record<string, string>)[action] ?? options?.defaultValue ?? key;
  }
  return options?.defaultValue ?? key;
}) as unknown as TFunction;

const entry = (action: string, summary: Record<string, unknown>): AuditEntry => ({
  id: 1,
  actorType: 'platform_operator',
  actorId: 'op-1',
  actorEmail: 'ops@lytro.app',
  action,
  targetType: 'tenant',
  targetId: 'ten-0001',
  result: 'success',
  summary,
  createdAt: '2026-12-29T06:00:00.000Z',
  shop: { id: 'ten-0001', name: 'Rahim Fashion', slug: 'rahim-fashion' },
});

const line = (each: AuditEntry): string => renderToStaticMarkup(<>{lineOf(each, t)}</>);

describe('the audit log’s link and name changes', () => {
  it('names both actions in both languages', () => {
    for (const action of [PlatformAuditAction.ShopLinkChanged, PlatformAuditAction.ShopRenamed]) {
      expect((en.audit.actions as Record<string, string>)[action]).toBeTruthy();
      expect((bn.audit.actions as Record<string, string>)[action]).toBeTruthy();
    }
    expect(actionWords('shop_link_changed', t)).toBe('Shop link changed');
    expect(actionWords('shop_renamed', t)).toBe('Shop renamed');
  });

  it('writes a link change as whole links, then the reason', () => {
    expect(
      line(
        entry('shop_link_changed', {
          from: 'rahimfashion1987-gmail-com',
          to: 'rahim-fashion',
          reason: 'Owner asked',
        }),
      ),
    ).toBe(
      '<span class="mono">rahimfashion1987-gmail-com.lytro.app → rahim-fashion.lytro.app</span> · Owner asked',
    );
  });

  it('writes a rename as the names, and only the reason when the summary has no names', () => {
    expect(
      line(
        entry('shop_renamed', {
          from: 'Rahim Fashion',
          to: 'Rahim Fashion House',
          reason: 'Asked',
        }),
      ),
    ).toBe('<span>Rahim Fashion → Rahim Fashion House</span> · Asked');
    expect(line(entry('shop_renamed', { reason: 'Asked' }))).toBe('Asked');
  });
});

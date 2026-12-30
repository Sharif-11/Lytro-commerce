import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type pg from 'pg';
import { DatabaseConnector, type DatabaseHandle, SlugRepository } from '../src/index';

import { ADMIN_URL, appDbUrl, testDbUrl } from './config';
import { connect, createTenant, type TenantFixture } from './helpers';

// AUTH-11, TEN-26: one batch query reports which candidate slugs a shop holds or which are reserved.
let admin: pg.Client;
let handle: DatabaseHandle;
let tenant: TenantFixture;
let takenSlug: string;

beforeAll(async () => {
  admin = await connect(testDbUrl(ADMIN_URL));
  handle = new DatabaseConnector().connect(appDbUrl(ADMIN_URL));
  tenant = await createTenant(admin, 'Availability');
  const row = await admin.query<{ slug: string }>(
    'SELECT slug FROM control.tenants WHERE id = $1',
    [tenant.tenantId],
  );
  takenSlug = row.rows[0]?.slug ?? '';
});

afterAll(async () => {
  await handle.close();
  await admin.end();
});

describe('findUnavailableSlugs (AUTH-11, TEN-26)', () => {
  it('reports a slug held by a shop', async () => {
    const unavailable = await new SlugRepository().findUnavailable(handle.db, [
      takenSlug,
      'free-slug-xyz',
    ]);
    expect(unavailable.has(takenSlug)).toBe(true);
    expect(unavailable.has('free-slug-xyz')).toBe(false);
  });

  it('reports reserved labels as unavailable', async () => {
    const unavailable = await new SlugRepository().findUnavailable(handle.db, [
      'admin',
      'www',
      'free-slug-xyz',
    ]);
    expect([...unavailable].sort()).toEqual(['admin', 'www']);
  });

  // SHOP-LINK-CHANGE-DESIGN SLC-4: an old link still working is held for its shop; ended or stopped, it is free.
  it("reports a shop's old link while it still works, and frees it once taken back or stopped", async () => {
    const hold = (slug: string, worksUntil: string, ended: boolean) =>
      admin.query(
        `INSERT INTO control.tenant_slug_history
           (tenant_id, slug, to_slug, kind, changed_by_kind, changed_at, works_until, ended_at)
         VALUES ($1, $2, $3, 'change', 'owner', now(), now() + $4::interval, $5)`,
        [tenant.tenantId, slug, takenSlug, worksUntil, ended ? new Date() : null],
      );
    await hold('held-old-link', '30 days', false);
    await hold('ended-old-link', '30 days', true);
    await hold('stopped-old-link', '-1 second', false);
    const unavailable = await new SlugRepository().findUnavailable(handle.db, [
      'held-old-link',
      'ended-old-link',
      'stopped-old-link',
    ]);
    expect([...unavailable]).toEqual(['held-old-link']);
  });

  it('answers an empty batch without a query', async () => {
    expect((await new SlugRepository().findUnavailable(handle.db, [])).size).toBe(0);
  });
});

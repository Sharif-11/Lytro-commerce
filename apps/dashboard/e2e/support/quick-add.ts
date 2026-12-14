import { expect, type Page } from '@playwright/test';

// Quick add (TENANT-DASHBOARD-DESIGN §7.4b): what a new product's tests share.

/** After a new product's first save (`pq-saved`): its sheet with the landing link; closing it goes to the list. */
export async function closeSaved(page: Page): Promise<void> {
  const saved = page.getByRole('dialog', { name: /Product saved/ });
  await expect(saved).toBeVisible();
  await saved.getByRole('button', { name: 'Close' }).click();
}

/**
 * আরও সেটিংস beside the card, opened: the built short form's fold (a saved combo's), or nothing to open on the product
 * form v2, whose rows are always there (the sketch's `pfw-*`).
 */
export async function openQuickMore(page: Page): Promise<void> {
  const fold = page.getByRole('main').getByRole('button', { name: /^More settings/ });
  if ((await fold.count()) > 0) await fold.click();
}

/** Today's long editor (§7.50a, decision D): আরও সেটিংস, then the quiet "Full editor" at its foot. */
export async function toFullForm(page: Page): Promise<void> {
  await toFullFormIn(page, 'en');
}

/** The same, in the shop's language: আরও সেটিংস, then "পুরো এডিটর". */
export async function toFullFormIn(page: Page, language: 'bn' | 'en'): Promise<void> {
  const main = page.getByRole('main');
  const bn = language === 'bn';
  const full = main.getByRole('button', { name: bn ? 'পুরো এডিটর' : 'Full editor' });
  const fold = main.getByRole('button', { name: bn ? /^আরও সেটিংস/ : /^More settings/ });
  // The product form v2 shows আরও সেটিংস open; a saved combo's short form folds it.
  await full.or(fold).first().waitFor();
  if (!(await full.isVisible())) await fold.click();
  await full.click();
}

/**
 * A new product made a combo: quick add's "Making a combo pack?" link (§7.4b), or the full form's kind radio where the
 * full form opens (a shop type that keeps batches or serials). Either way the combo's form follows.
 */
export async function startComboKind(page: Page, link: string, kind: string): Promise<void> {
  const main = page.getByRole('main');
  const quick = main.getByRole('button', { name: link });
  const radio = main.getByRole('radio', { name: kind });
  await quick.or(radio).first().waitFor();
  if (await quick.isVisible()) await quick.click();
  else await radio.click();
}

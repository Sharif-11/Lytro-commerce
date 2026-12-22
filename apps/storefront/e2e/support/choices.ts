import { expect, type Locator, type Page } from '@playwright/test';

// The owner, 2026-12-21: "initially all variants and design and add on is unselected, customer needs to choose each one
// explicitly so that he knows what he orders". A product page opens with nothing picked, so a test about anything after
// that makes the choices first, as a shopper does. A test about the choices themselves taps them by hand instead.

export interface ChoiceNames {
  /** Which design, by its place among those shown; the first unless said. */
  design?: number;
  /** The values to pick, each by its name, in whichever row offers it ("XL", "Navy"). */
  values?: string[];
}

/** Picked by a tap that took: the page may not have come alive when the first one lands. */
async function tap(choice: Locator, mark: 'aria-pressed' | 'aria-checked'): Promise<void> {
  await expect(async () => {
    if ((await choice.getAttribute(mark)) !== 'true') await choice.click();
    await expect(choice).toHaveAttribute(mark, 'true', { timeout: 1_000 });
  }).toPass({ timeout: 15_000 });
}

/**
 * Every choice still open in `within`: a design, and one value in each row (a size, a colour, a combo's part) -- the one
 * named, else M where a row has it, else its first. What is already picked stays, and an add-on is never ticked.
 */
export async function chooseIn(within: Locator, names: ChoiceNames = {}): Promise<void> {
  const rows = within.locator('.opt .vals');
  for (let at = 0; at < (await rows.count()); at += 1) {
    const row = rows.nth(at);
    const offered = await row.getByRole('button', { disabled: false }).all();
    const labels = await Promise.all(
      offered.map(async (each) => (await each.getAttribute('aria-label')) ?? each.innerText()),
    );
    const named = labels.findIndex((label) => names.values?.includes(label.trim()));
    if (named < 0) {
      const picked = await row.locator('[aria-pressed="true"]').count();
      if (picked > 0) continue;
    }
    const medium = labels.findIndex((label) => label.trim() === 'M');
    const choice = offered[named >= 0 ? named : Math.max(medium, 0)];
    if (choice) await tap(choice, 'aria-pressed');
  }
}

/** The product page's own choices, its design first, as they stand on the page; further lines are `chooseIn`'s. */
export async function makeChoices(page: Page, names: ChoiceNames = {}): Promise<void> {
  await expect(page.locator('.pp .buy')).toBeVisible();
  const designs = page.locator('.pp-drow .pp-dbtn:not(.vid)');
  if (names.design !== undefined || (await designs.and(page.locator('.on')).count()) === 0) {
    const design = designs.nth(names.design ?? 0);
    if ((await designs.count()) > 0) await tap(design, 'aria-checked');
  }
  await chooseIn(page.locator('.pp .buy'), names);
}

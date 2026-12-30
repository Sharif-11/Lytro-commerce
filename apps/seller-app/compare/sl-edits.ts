/**
 * SHOP-LINK-CHANGE-DESIGN's screens as built, made in the sketch before it is drawn (runs in the page):
 * - F-07's WhatsApp card (SL-01, SL-10…SL-17): the sketch draws its title "WhatsApp যোগ", copied from E1's old comparison
 *   edit, which recorded the title with its last word cut (the clipping src/ui/text.tsx's hanging space fixed since);
 *   F-07 as built says the web's "WhatsApp যোগ করুন", and the link change leaves it as it is (only the link block is
 *   asked).
 * - Every label in the app ends in the hanging space (src/ui/text.tsx, the owner's 2026-12-15 fix), so a button or chip
 *   as wide as its words is one space wider than the sketch's: F-07's WhatsApp buttons (built), the link block's
 *   "শপের লিংক পরিবর্তন করুন" and the free link's chip (SL-04, SL-14) get the same space here.
 */
export function slEdit(id: string): void {
  const phone = document.querySelector<HTMLElement>(`.device[data-id="${id}"] .phone`);
  if (!phone) return;
  const title = Array.from(phone.querySelectorAll<HTMLElement>('div')).find(
    (node) => node.children.length > 0 && node.textContent === 'WhatsApp যোগ',
  );
  if (title?.lastChild) title.lastChild.textContent = 'WhatsApp যোগ করুন';
  for (const label of Array.from(phone.querySelectorAll<HTMLElement>('.btn.sm, .chip')))
    if (!label.textContent.endsWith('\u00a0')) label.append('\u00a0');
}

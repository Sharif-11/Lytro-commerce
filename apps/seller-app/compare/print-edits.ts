/**
 * Label printing's changes to the sketch's screens before they are drawn (docs/brand/lytro-seller-app-v2.html, C-23,
 * C-24, C-53…C-57): what is built otherwise on purpose, each named in the PR. Every edit runs in the page (Playwright's
 * evaluate), so it carries everything it uses.
 *
 * - C-23, C-24: the label is the web's Steadfast-style label from #395 (SA-12), not the sketch's outline of one. It is
 *   252dp square at 3 × 3, so its box is made that size and left blank: the comparison leaves the label's band out (the
 *   label itself is checked by the fake printer's bytes). The sizes are the web's two, 2 × 3 and 3 × 3 (the sketch's
 *   "3×4" and its rolls are the paper's, C-55).
 * - C-57: the roll label's box is left blank too, its band left out.
 * - C-56: SA-21's third answer, "কিছুই বের হয়নি", under the lead (the sketch draws two).
 */
export function printEdit(id: string): void {
  const phone = document.querySelector<HTMLElement>(`.device[data-id="${id}"] .phone`);
  if (!phone) return;
  const sketch = (code: string): string =>
    // eslint-disable-next-line @typescript-eslint/no-implied-eval
    (new Function(`return ${code}`) as () => string)();
  const box = (width: string): HTMLElement | undefined =>
    Array.from(phone.querySelectorAll<HTMLElement>('div')).find(
      (each) => each.style.width === width && each.style.background.includes('255, 255, 255'),
    );
  if (id === 'C-23' || id === 'C-24') {
    const label = box('252px');
    if (label) {
      label.innerHTML = '';
      label.style.padding = '0';
      label.style.height = '252px';
    }
    const chips = phone.querySelector<HTMLElement>('.chip')?.parentElement;
    if (chips)
      chips.innerHTML = `<span class="chip"><span class="num">2 × 3</span> ইঞ্চি</span><span class="chip on">${sketch("ic('check', 'xs')")}<span class="num">3 × 3</span> ইঞ্চি</span>`;
  }
  if (id === 'C-57') {
    const label = box('170px');
    if (label) {
      label.innerHTML = '';
      label.style.height = '300px';
    }
  }
  if (id === 'C-56') {
    const lead = Array.from(phone.querySelectorAll<HTMLElement>('div')).find(
      (each) => each.children.length === 0 && each.textContent.startsWith('বাংলা লেখা'),
    );
    lead?.insertAdjacentHTML(
      'afterend',
      '<div style="text-align:center;margin-top:14px"><span class="tbtn" style="display:inline-block">কিছুই বের হয়নি</span></div>',
    );
  }
}

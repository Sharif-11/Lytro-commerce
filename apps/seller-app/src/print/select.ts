import type { OrderSummary } from '../hub/model';

/**
 * C-53: orders picked in the list to print their labels together (the web's `o29-select`). An order still short of
 * stock can't leave, so its label isn't printed (OB-9, the web's obs.cantPrint); one whose address isn't shown yet
 * (pay-as-you-go's locked or phone-only access, PF-29) isn't either. The picks keep the order they were made in, across
 * the list's tabs, and print in it.
 */
export type PickState = 'ok' | 'short' | 'hidden';

export function pickStateOf(order: Pick<OrderSummary, 'short' | 'access'>): PickState {
  if (Number(order.short) > 0) return 'short';
  if (order.access === 'locked' || order.access === 'phone') return 'hidden';
  return 'ok';
}

/** A row tapped: picked if it may be, or let go. */
export function toggled(picked: readonly string[], order: OrderSummary): string[] {
  if (picked.includes(order.id)) return picked.filter((id) => id !== order.id);
  return pickStateOf(order) === 'ok' ? [...picked, order.id] : [...picked];
}

/** "সব": every order in the list that prints, added; tapped again with all of them picked, they are let go. */
export function allOrNone(picked: readonly string[], orders: readonly OrderSummary[]): string[] {
  const printable = orders.filter((order) => pickStateOf(order) === 'ok').map((order) => order.id);
  if (printable.length > 0 && printable.every((id) => picked.includes(id)))
    return picked.filter((id) => !printable.includes(id));
  return [...picked, ...printable.filter((id) => !picked.includes(id))];
}

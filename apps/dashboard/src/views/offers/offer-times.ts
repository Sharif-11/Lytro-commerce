// QUANTITY-DISCOUNT-DESIGN OD-1: an offer's times between the form's datetime-local fields and the server.

/** A datetime-local value ("2026-12-31T23:59") in Dhaka's time, as the field shows it; '' for none. */
export function localOf(iso: string | null | undefined): string {
  if (!iso) return '';
  const dhaka = new Date(new Date(iso).getTime() + 6 * 60 * 60 * 1000);
  return dhaka.toISOString().slice(0, 16);
}

/** The field's Dhaka time as the server takes it (ISO with +06:00); null for an empty field. */
export function isoOf(local: string): string | null {
  return local.trim() === '' ? null : `${local}:00+06:00`;
}

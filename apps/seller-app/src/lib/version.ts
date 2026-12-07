/**
 * SELLER-APP-PLAN SA-16: whether this app is older than the lowest version the server still serves (`/me`'s
 * `sellerApp.minVersion`). Versions are dotted numbers ("1.2.0"); a missing part counts as 0, and anything that isn't a
 * number never blocks the seller.
 */
export function isOlderThan(current: string, lowest: string | null | undefined): boolean {
  if (!lowest) return false;
  const a = parts(current);
  const b = parts(lowest);
  if (a === null || b === null) return false;
  for (let i = 0; i < Math.max(a.length, b.length); i += 1) {
    const x = a[i] ?? 0;
    const y = b[i] ?? 0;
    if (x !== y) return x < y;
  }
  return false;
}

function parts(version: string): number[] | null {
  const pieces = version.trim().split('.');
  const numbers = pieces.map((piece) => (/^\d+$/.test(piece) ? Number(piece) : Number.NaN));
  return numbers.some((n) => Number.isNaN(n)) ? null : numbers;
}

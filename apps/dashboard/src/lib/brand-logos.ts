/**
 * The owner's fixes (2026-12-11, item 19: "use original logo for bkash, nagad, steadfast, pathao, redx", then every
 * service): each service's own mark, the dashboard's ONE lookup (a provider's key → its file under public/third-party,
 * copied unaltered from docs/brand/third-party; see its README: never recoloured, stretched or cropped). A provider with
 * no file (Rocket, Upay) is written by its name, as before.
 */
const LOGOS: Record<string, string> = {
  bkash: '/third-party/bkash.png',
  nagad: '/third-party/nagad.png',
  steadfast: '/third-party/steadfast.svg',
  pathao: '/third-party/pathao.svg',
  redx: '/third-party/redx.svg',
};

/** A wallet's or a courier's mark, by its key in any case; null for one without a file. */
export function logoOf(key: string | null | undefined): string | null {
  return key ? (LOGOS[key.toLowerCase()] ?? null) : null;
}

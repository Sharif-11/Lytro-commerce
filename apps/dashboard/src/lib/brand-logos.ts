/**
 * The owner's fixes (2026-12-11, item 19: "use original logo for bkash, nagad, steadfast, pathao, redx", then every
 * service): each service's own mark, the dashboard's ONE lookup (a provider's key → its file under public/third-party,
 * copied unaltered from docs/brand/third-party; see its README: never recoloured, stretched or cropped). Rocket and
 * Upay have theirs since small-fixes batch 5; a provider with no file is written by its name.
 */
const LOGOS: Record<string, string> = {
  bkash: '/third-party/bkash.png',
  nagad: '/third-party/nagad.png',
  rocket: '/third-party/rocket.png',
  upay: '/third-party/upay.png',
  steadfast: '/third-party/steadfast.svg',
  pathao: '/third-party/pathao.svg',
  redx: '/third-party/redx.svg',
};

/** A wallet's or a courier's mark, by its key in any case; null for one without a file. */
export function logoOf(key: string | null | undefined): string | null {
  return key ? (LOGOS[key.toLowerCase()] ?? null) : null;
}

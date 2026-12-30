import { DASHBOARD_PATHS } from '@lytronix/validators';

/**
 * TEN-31: the shop a dashboard page belongs to -- the first segment of app.lytro.app/<shop>/..., unless that segment
 * is one of the dashboard's own pages (sign-in, checkout, ...), which are never a shop's slug (TEN-26).
 */
export function shopOfPath(pathname: string): string | null {
  const first = pathname.split('/').find((segment) => segment !== '') ?? null;
  if (first === null) return null;
  const pages: readonly string[] = DASHBOARD_PATHS;
  return pages.includes(first) ? null : decodeURIComponent(first);
}

/**
 * TEN-31, SLC-15: the same page under the shop's link now -- for an old link still working, whose path names the shop
 * by the link it left. The first segment is replaced; the rest of the path, the query and the fragment are kept. A path
 * that names no shop is left as it is.
 */
export function withShopInPath(href: string, shop: string): string {
  const match = /^\/([^/?#]+)(.*)$/s.exec(href);
  if (!match || shopOfPath(`/${match[1] ?? ''}`) === null) return href;
  return `/${encodeURIComponent(shop)}${match[2] ?? ''}`;
}

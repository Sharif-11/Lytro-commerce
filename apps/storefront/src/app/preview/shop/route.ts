import { cookies } from 'next/headers';
import {
  PREVIEW_ANSWER_HEADERS,
  PREVIEW_COOKIE,
  previewCookieOptions,
} from '@/lib/samples/preview-cookie';
import { loadShopPage, storefrontApi } from '@/lib/storefront';

// ONBOARDING-FLOW-DESIGN §7.2 (the owner, 2026-11-30): where the dashboard's শপটা দেখুন lands, on the shop's own host,
// with its short signed link (`?t=`). The server trades the link for this browser's preview token, kept in an http-only
// cookie, and the seller is led to the shop's home, which then shows its sample products to them alone. A link that has
// ended, names another shop or was signed out of leads to the shop as every shopper sees it. Kept by no one, never
// indexed.
export const dynamic = 'force-dynamic';

function toHome(): Response {
  return new Response(null, { status: 303, headers: { ...PREVIEW_ANSWER_HEADERS, location: '/' } });
}

export async function GET(request: Request): Promise<Response> {
  const link = new URL(request.url).searchParams.get('t') ?? '';
  let page: Awaited<ReturnType<typeof loadShopPage>>;
  try {
    page = await loadShopPage();
  } catch {
    // A busy or paused shop: its home says so.
    return toHome();
  }
  if (page.state !== 'open' || link.length === 0 || link.length > 1024) return toHome();
  const opened = await storefrontApi.openPreview(page.shop, page.shopper, link).catch(() => null);
  if (opened !== null) {
    (await cookies()).set(
      PREVIEW_COOKIE,
      opened.token,
      previewCookieOptions(page.shopper.host, opened.expiresAt),
    );
  }
  return toHome();
}

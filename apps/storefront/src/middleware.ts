import { NextResponse, type NextRequest } from 'next/server';
import { isFacebookPreviewer } from '@lytronix/validators';
import { STOREFRONT_BUILD_ID } from '@/lib/app/build-id';
import {
  EDGE_HOST_HEADER,
  EDGE_RENDER_HEADER,
  EdgeCachePolicy,
  type EdgeRequest,
} from '@/lib/edge/edge-cache';
import { EdgeRenderer } from '@/lib/edge/edge-renderer';
import { PageKeepPolicy } from '@/lib/edge/page-keep';
import { figuresLine, PageServer } from '@/lib/edge/page-server';
import { connectPageCache, RedisPageStore } from '@/lib/edge/page-store';
import { StorefrontEnvironment } from '@/lib/env';
import { PREVIEW_PATH, STOREFRONT_PATH_HEADER, STOREFRONT_QUERY_HEADER } from '@/lib/request-path';
import { PREVIEW_ANSWER_HEADERS, PREVIEW_COOKIE } from '@/lib/samples/preview-cookie';
import { DIRECT, VISIT_PATH, type VisitBeaconBody } from '@/lib/visits/visit-beacon';

// Puts each request's path and query where the pages can read them (lib/request-path.ts). A page every shopper of its
// shop sees alike is drawn once more inside the storefront instead (lib/edge): kept in the storefront's Redis and
// answered from there while it is fresh (D9-33), with the edge's headers when Cloudflare may keep it too (D9-32), or the
// 503 a busy server's page needs.

const env = StorefrontEnvironment.shared();
const edgePolicy = new EdgeCachePolicy(env.platformDomain);
const keepPolicy = new PageKeepPolicy(STOREFRONT_BUILD_ID);
const renderer = new EdgeRenderer(env.selfUrl);
const pages =
  env.pageCacheRedisUrl === undefined
    ? null
    : new PageServer(new RedisPageStore(connectPageCache(env.pageCacheRedisUrl)), renderer);

// D9-33: how the page cache did, once a minute that it answered any page (deploy/README.md "Redis").
if (pages !== null) {
  setInterval(() => {
    const line = figuresLine(pages.takeFigures());
    if (line !== null) console.log(line);
  }, 60_000).unref();
}

/**
 * VISIT-COUNTER-PLAN VC-7: Facebook fetching a page's preview -- someone pasted its link into Facebook or Messenger -- is
 * counted as "shared on Facebook". It runs no script, so the storefront tells its own visit route here, on the side,
 * before any copy answers it; the page is never held up for it. A copy Cloudflare answers never reaches this.
 */
function countPreview(request: NextRequest, host: string): void {
  const path = request.nextUrl.pathname;
  if (request.method !== 'GET' || path.includes('.') || path === PREVIEW_PATH) return;
  const headers = new Headers({
    'content-type': 'application/json',
    'user-agent': request.headers.get('user-agent') ?? '',
    [EDGE_RENDER_HEADER]: '1',
    [EDGE_HOST_HEADER]: host,
  });
  const address = request.headers.get(env.clientIpHeader);
  if (address !== null) headers.set(env.clientIpHeader, address);
  const body: VisitBeaconBody = { path, signals: DIRECT, preview: true };
  void fetch(`${env.selfUrl}${VISIT_PATH}`, {
    method: 'POST',
    headers,
    body: JSON.stringify(body),
  }).catch(() => undefined);
}

export async function middleware(request: NextRequest): Promise<Response> {
  if (isFacebookPreviewer(request.headers.get('user-agent'))) {
    countPreview(request, (request.headers.get('host') ?? '').toLowerCase());
  }
  const asked: EdgeRequest = {
    method: request.method,
    host: (request.headers.get('host') ?? '').toLowerCase(),
    path: request.nextUrl.pathname,
    header: (name) => request.headers.get(name),
    cookie: (name) => request.cookies.get(name)?.value,
  };
  const edge = edgePolicy.lifetimeOf(asked);
  const keep =
    pages === null ? null : keepPolicy.keepOf({ ...asked, search: request.nextUrl.search });
  const page = { url: request.nextUrl, headers: request.headers };
  const answered =
    pages !== null && keep !== null
      ? await pages.answer(page, keep, edge)
      : edge !== null
        ? await renderer.render(page, edge)
        : null;
  if (answered !== null) return answered;

  const headers = new Headers(request.headers);
  headers.set(STOREFRONT_PATH_HEADER, request.nextUrl.pathname);
  headers.set(STOREFRONT_QUERY_HEADER, request.nextUrl.search);
  const response = NextResponse.next({ request: { headers } });
  // STOREFRONT-BUILDER-PLAN SB-12: a draft's preview is for the one who opened the link, never kept by any cache.
  if (request.nextUrl.pathname === PREVIEW_PATH) response.headers.set('cache-control', 'no-store');
  // ONBOARDING-FLOW-DESIGN §7.2: the seller's preview with its sample products -- drawn for them alone above (never the
  // edge's render or the page cache's copy), kept by no browser, edge or service worker, and never indexed.
  if (request.cookies.get(PREVIEW_COOKIE) !== undefined) {
    for (const [name, value] of Object.entries(PREVIEW_ANSWER_HEADERS)) {
      response.headers.set(name, value);
    }
  }
  return response;
}

// D9-33: Node's runtime, for the page cache's Redis connection (Next 15.5's Node middleware).
export const config = { matcher: ['/((?!_next/|fonts/|api/).*)'], runtime: 'nodejs' };

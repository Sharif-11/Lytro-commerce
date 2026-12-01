// MORE-ORDERS-PLAN MO-1: what the shop's own Meta pixel matches a shopper by, read from their request to the storefront's
// own server and passed on to Lytro's server, whose fetch carries none of the shopper's own: their browser, Meta's
// cookies (`_fbp`, `_fbc`) and the page they were on. The server takes them only from this server (its secret).

export const SHOPPER_AD_HEADERS = {
  userAgent: 'x-lytro-shopper-ua',
  fbp: 'x-lytro-fbp',
  fbc: 'x-lytro-fbc',
  page: 'x-lytro-page',
} as const;

const MOST = 512;

function cookieOf(header: string | null, name: string): string | null {
  for (const part of (header ?? '').split(';')) {
    const at = part.indexOf('=');
    if (at > 0 && part.slice(0, at).trim() === name) return part.slice(at + 1).trim() || null;
  }
  return null;
}

/** The headers to pass on; one with nothing to say is left out. */
export function shopperAdHeaders(request: Request): Record<string, string> {
  const cookies = request.headers.get('cookie');
  const found: Record<string, string | null> = {
    [SHOPPER_AD_HEADERS.userAgent]: request.headers.get('user-agent'),
    [SHOPPER_AD_HEADERS.fbp]: cookieOf(cookies, '_fbp'),
    [SHOPPER_AD_HEADERS.fbc]: cookieOf(cookies, '_fbc'),
    [SHOPPER_AD_HEADERS.page]: request.headers.get('referer'),
  };
  const headers: Record<string, string> = {};
  for (const [name, value] of Object.entries(found)) {
    if (value) headers[name] = value.slice(0, MOST);
  }
  return headers;
}

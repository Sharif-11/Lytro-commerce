import {
  DRAFT_PAGE_KINDS,
  DeliveryChoice,
  INCOMPLETE_MAX_LINES,
  type DraftPageKind,
  type VisitSignals,
} from '@lytronix/validators';

// MORE-ORDERS-PLAN MO-4 (the owner, 2026-12-07): the order form as the shopper left it, sent by their browser to the
// shop's own host (/api/draft), which tells the API with the shop's key. Anything odd in it is dropped, never trusted:
// the server reads the lines again from the shop's catalogue.

/** Where the browser sends it: the shop's own host, never kept by any cache. */
export const DRAFT_PATH = '/api/draft';

/** sessionStorage: the visit's random key, so the visit keeps one draft, updated in place. */
export const DRAFT_KEY = 'lytro-draft-key';

export interface DraftBody {
  visitKey: string;
  /** A valid Bangladeshi mobile, or null when the shopper cleared it (the visit's draft is taken back). */
  phone: string | null;
  name?: string;
  delivery?: DeliveryChoice;
  address?: string;
  items: { variantId: string; quantity: number }[];
  pageKind: DraftPageKind;
  /** The visit's landing signals, as the visit beacon keeps them: the channel is told from them on the shop's host. */
  signals: VisitSignals;
  confirmTapped?: boolean;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const text = (value: unknown, most: number): string | undefined =>
  typeof value === 'string' && value.trim() !== '' ? value.trim().slice(0, most) : undefined;

const nullableText = (value: unknown, most: number): string | null =>
  typeof value === 'string' && value.length > 0 ? value.slice(0, most) : null;

/** The body as the shop's host reads it; null when it isn't one. */
export function readDraftBody(value: unknown): DraftBody | null {
  if (typeof value !== 'object' || value === null) return null;
  const body = value as Record<string, unknown>;
  const visitKey = typeof body['visitKey'] === 'string' ? body['visitKey'] : '';
  if (!UUID.test(visitKey)) return null;
  const pageKind = body['pageKind'];
  if (!(DRAFT_PAGE_KINDS as readonly unknown[]).includes(pageKind)) return null;
  const phone = body['phone'] === null ? null : text(body['phone'], 20);
  if (phone === undefined) return null;
  const rawItems = Array.isArray(body['items']) ? body['items'] : [];
  const items = rawItems.slice(0, INCOMPLETE_MAX_LINES).flatMap((each: unknown) => {
    if (typeof each !== 'object' || each === null) return [];
    const item = each as Record<string, unknown>;
    const variantId = typeof item['variantId'] === 'string' ? item['variantId'] : '';
    const quantity = Number(item['quantity']);
    return UUID.test(variantId) && Number.isInteger(quantity) && quantity >= 1 && quantity <= 999
      ? [{ variantId, quantity }]
      : [];
  });
  const given = (
    typeof body['signals'] === 'object' && body['signals'] !== null ? body['signals'] : {}
  ) as Record<string, unknown>;
  const delivery = Object.values(DeliveryChoice).includes(body['delivery'] as DeliveryChoice)
    ? (body['delivery'] as DeliveryChoice)
    : undefined;
  const name = text(body['name'], 80);
  const address = text(body['address'], 500);
  return {
    visitKey,
    phone,
    ...(name === undefined ? {} : { name }),
    ...(delivery === undefined ? {} : { delivery }),
    ...(address === undefined ? {} : { address }),
    items,
    pageKind: pageKind as DraftPageKind,
    signals: {
      shareTag: nullableText(given['shareTag'], 40),
      utmSource: nullableText(given['utmSource'], 100),
      referrerHost: nullableText(given['referrerHost'], 255),
      hasFbclid: given['hasFbclid'] === true,
    },
    ...(body['confirmTapped'] === true ? { confirmTapped: true } : {}),
  };
}

import { BUILDER_PHOTOS } from './storefront-design';

// MORE-ORDERS-PLAN MO-4 and MO-6 (PR 2): the incomplete orders and Home's funnel as the sketch's `mo2-*` screens draw
// them -- three shoppers who gave a phone and never placed the order, newest first.

type Language = 'bn' | 'en';

export interface IncompleteEntry {
  id: string;
  phone: string;
  name: string | null;
  delivery: 'inside' | 'outside' | null;
  address: string | null;
  lines: {
    variantId: string;
    productId: string;
    productName: string;
    label: string;
    price: string;
    quantity: number;
    image: string | null;
  }[];
  total: string;
  pageKind: 'product' | 'landing' | 'checkout';
  channel: string;
  stoppedAt: 'phone' | 'details' | 'confirm';
  updatedAt: string;
}

export interface IncompleteFixture {
  items: IncompleteEntry[];
}

const MINUTE_MS = 60_000;

/** A guid-shaped id, as the server's are. */
const guid = (n: number): string => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
export const INCOMPLETE_FIRST = guid(9001);

/** Yesterday at 9:20 PM in Dhaka. */
function yesterdayEvening(now: number): string {
  const dhaka = new Date(now + 6 * 60 * MINUTE_MS);
  const day = new Date(
    Date.UTC(dhaka.getUTCFullYear(), dhaka.getUTCMonth(), dhaka.getUTCDate() - 1, 21, 20),
  );
  return new Date(day.getTime() - 6 * 60 * MINUTE_MS).toISOString();
}

const line = (
  n: number,
  productName: string,
  label: string,
  price: string,
  photo: string | null,
): IncompleteEntry['lines'][number] => ({
  variantId: guid(9100 + n),
  productId: guid(9200 + n),
  productName,
  label,
  price,
  quantity: 1,
  image: photo ? `${BUILDER_PHOTOS}${photo}.jpg` : null,
});

/** The sketch's three: Nusrat 15 minutes ago, a phone only an hour ago, Sumaiya yesterday evening. */
export function drawnIncomplete(language: Language, now = Date.now()): IncompleteFixture {
  const bn = language === 'bn';
  return {
    items: [
      {
        id: INCOMPLETE_FIRST,
        phone: '01711234567',
        name: bn ? 'নুসরাত জাহান' : 'Nusrat Jahan',
        delivery: 'inside',
        address: bn ? 'বাসা 5, রোড 10, মিরপুর 11, ঢাকা' : 'House 5, Road 10, Mirpur 11, Dhaka',
        lines: [
          line(
            1,
            bn ? 'পাকিস্তানি থ্রি পিস' : 'Pakistani three-piece',
            bn ? 'মেরুন · M' : 'Maroon · M',
            '620.00',
            'fashion-3',
          ),
        ],
        total: '620.00',
        pageKind: 'product',
        channel: 'facebook',
        stoppedAt: 'details',
        updatedAt: new Date(now - 15 * MINUTE_MS).toISOString(),
      },
      {
        id: guid(9002),
        phone: '01819456320',
        name: null,
        delivery: null,
        address: null,
        lines: [
          line(
            2,
            bn ? 'চিকনকারি কুর্তি' : 'Chikankari kurti',
            bn ? 'গোলাপি · M' : 'Pink · M',
            '1250.00',
            'fashion-5',
          ),
          line(3, bn ? 'জর্জেট ওড়না' : 'Georgette scarf', '', '450.00', null),
        ],
        total: '1700.00',
        pageKind: 'checkout',
        channel: 'messenger',
        stoppedAt: 'phone',
        updatedAt: new Date(now - 60 * MINUTE_MS).toISOString(),
      },
      {
        id: guid(9003),
        phone: '01913772041',
        name: bn ? 'সুমাইয়া' : 'Sumaiya',
        delivery: 'outside',
        address: null,
        lines: [
          line(
            4,
            bn ? 'প্রিন্টেড শাড়ি' : 'Printed saree',
            bn ? 'নীল' : 'Blue',
            '1850.00',
            'fashion-7',
          ),
        ],
        total: '1850.00',
        pageKind: 'product',
        channel: 'direct',
        stoppedAt: 'confirm',
        updatedAt: yesterdayEvening(now),
      },
    ],
  };
}

type Answer =
  { data: unknown } | { refused: { status: number; code: string; message: string } } | undefined;

const ONE = /^\/orders\/incomplete\/([^/]+)$/;

/**
 * GET /orders/incomplete and /orders/incomplete/:id, DELETE /orders/incomplete/:id (every one from that phone, as the
 * server does). A POST /orders settles those from its phone, and the one it was made from; it answers nothing itself.
 */
export function incompleteAnswer(
  method: string,
  path: string,
  body: Record<string, unknown> | null,
  fixture: IncompleteFixture,
): Answer {
  if (method === 'POST' && path === '/orders') {
    const from = typeof body?.fromIncompleteId === 'string' ? body.fromIncompleteId : null;
    // The number's last ten digits: the form sends +880, the list keeps 01.
    const phone = typeof body?.phone === 'string' ? body.phone.slice(-10) : null;
    fixture.items = fixture.items.filter(
      (each) => each.id !== from && each.phone.slice(-10) !== phone,
    );
    return undefined;
  }
  if (method === 'GET' && path === '/orders/incomplete') return { data: { items: fixture.items } };
  const id = ONE.exec(path)?.[1];
  if (!id) return undefined;
  const entry = fixture.items.find((each) => each.id === id);
  if (!entry) {
    return {
      refused: {
        status: 404,
        code: 'IncompleteOrderNotFound',
        message: 'This incomplete order is no longer here.',
      },
    };
  }
  if (method === 'GET') return { data: entry };
  if (method === 'DELETE') {
    fixture.items = fixture.items.filter((each) => each.phone !== entry.phone);
    return { data: { ok: true } };
  }
  return undefined;
}

/** The funnel over one span. */
const figures = ([people, form, phone, confirm, orders]: readonly number[]) => ({
  people: people ?? 0,
  form: form ?? 0,
  phone: phone ?? 0,
  confirm: confirm ?? 0,
  orders: orders ?? 0,
});

/**
 * GET /home's incomplete orders and funnel as the sketch draws them: `forms` (`mo2-home`, few reached the form),
 * `phones` (`mo2-home-phones`), `today` (`mo2-home-today`, the Today tab) and `none` (`mo2-home-none`).
 */
export function homeFunnel(
  kind: 'forms' | 'phones' | 'today' | 'none',
  incomplete = 3,
): Record<string, unknown> {
  const today = figures([21, 6, 2, 1, 1]);
  const week =
    kind === 'forms'
      ? figures([284, 18, 6, 2, 1])
      : kind === 'phones'
        ? figures([120, 40, 12, 4, 1])
        : kind === 'none'
          ? figures([0, 0, 0, 0, 0])
          : figures([140, 36, 9, 4, 3]);
  return {
    incompleteOrders: incomplete,
    funnel: {
      today: kind === 'none' ? figures([0, 0, 0, 0, 0]) : today,
      week,
      topChannel: kind === 'none' ? null : 'facebook',
    },
  };
}

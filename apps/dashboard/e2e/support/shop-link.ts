import { readShopLinkName, type ShopLinkOld, type ShopLinkView } from '@lytronix/validators';

// SHOP-LINK-CHANGE-DESIGN (approved by the owner 2026-12-29): the shop's link as the server answers it (GET /shop/link,
// GET /shop/link/check, PUT /shop/link, and a name saved with its link through PATCH /shop-settings), kept so a read
// after a change shows it. The names taken and reserved are the sketch's (`slc-*`): "Megh" is another shop's (megh-2 is
// free), "support" is Lytro's own.

export interface ShopLinkFixture {
  slug: string;
  nextChangeOn: string | null;
  olds: ShopLinkOld[];
  holdDays: number;
  waitDays: number;
  /** Links other shops hold, each with the ONE free suggestion the server offers (null for none). */
  taken: Record<string, string | null>;
  /** Lytro's own names. */
  reserved: string[];
  /** What a change sets, as the sketch dates it: changed on 29 Dec 2026, the old link works until 28 Jan 2027, the next
      own change from 29 Mar 2027. */
  after: { lastDay: string; nextChangeOn: string };
}

/** The sketch's shop before its change: the junk link from sign-up, no old links, the change open. */
export const SLC_OLD = 'meghfashion981-gmail-com';

export function drawnShopLink(slug: string, given: Partial<ShopLinkFixture> = {}): ShopLinkFixture {
  return {
    slug,
    nextChangeOn: null,
    olds: [],
    holdDays: 30,
    waitDays: 90,
    taken: { megh: 'megh-2' },
    reserved: ['support', 'admin', 'api', 'app', 'www', 'lytro', 'pay', 'staging'],
    after: { lastDay: '2027-01-28', nextChangeOn: '2027-03-29' },
    ...given,
  };
}

function view(link: ShopLinkFixture, owner: boolean): ShopLinkView {
  return {
    slug: link.slug,
    owner,
    nextChangeOn: link.nextChangeOn,
    olds: link.olds,
    holdDays: link.holdDays,
    waitDays: link.waitDays,
  };
}

type Answer =
  | { data: unknown }
  | {
      refused: {
        status: number;
        code: string;
        message: string;
        details?: Record<string, unknown>;
      };
    };

/** The verdict on a typed name for this shop, as the server's check gives it. */
function checkOf(
  link: ShopLinkFixture,
  typed: string,
): { state: string; slug: string | null; suggestion: string | null } {
  const read = readShopLinkName(typed);
  if (read.state === 'empty' || read.state === 'none')
    return { state: 'none', slug: null, suggestion: null };
  if (read.state !== 'ok') return { state: read.state, slug: null, suggestion: null };
  const slug = read.slug;
  if (slug === link.slug) return { state: 'same', slug, suggestion: null };
  if (link.olds.some((old) => old.slug === slug))
    return { state: 'own_old', slug, suggestion: null };
  if (link.reserved.includes(slug)) return { state: 'reserved', slug, suggestion: null };
  if (slug in link.taken) return { state: 'taken', slug, suggestion: link.taken[slug] ?? null };
  return { state: 'free', slug, suggestion: null };
}

const OWNER_ONLY = {
  status: 403,
  code: 'forbidden',
  message: 'লিংক শুধু শপের মালিক বদলাতে পারবেন।',
};

const PROBLEMS: Record<string, { problem: string; message: string }> = {
  taken: { problem: 'taken', message: 'এই নাম আরেকটা শপ নিয়ে নিয়েছে।' },
  reserved: { problem: 'not_allowed', message: 'এই নামটা নেওয়া যাবে না, অন্য নাম দিন।' },
  same: { problem: 'not_allowed', message: 'এটাই এখনকার লিংক।' },
  email: { problem: 'invalid_format', message: 'ইমেইল বা ফেসবুক লিংক নয়, শপের নাম দিন।' },
  none: { problem: 'invalid_format', message: 'অন্য নাম লিখুন।' },
  short: { problem: 'too_short', message: 'কমপক্ষে 3টা অক্ষর দিন।' },
};

/** A change to the link a typed name makes, by the server's rules: refused, or made (the old link kept working). */
function changeTo(link: ShopLinkFixture, typed: string): Answer | null {
  const verdict = checkOf(link, typed);
  if (verdict.state !== 'free' && verdict.state !== 'own_old') {
    const problem = PROBLEMS[verdict.state] ?? PROBLEMS.none;
    return {
      refused: {
        status: 400,
        code: 'validation_error',
        message: problem?.message ?? '',
        details: {
          fields: [{ field: 'address', problem: problem?.problem, message: problem?.message }],
        },
      },
    };
  }
  const takeBack = verdict.state === 'own_old';
  if (link.nextChangeOn !== null && !takeBack) {
    return {
      refused: {
        status: 409,
        code: 'conflict',
        message: 'আবার বদলাতে পারবেন পরে।',
        details: { nextChangeOn: link.nextChangeOn },
      },
    };
  }
  const left = link.slug;
  link.olds = [
    { slug: left, lastDay: link.after.lastDay },
    ...link.olds.filter((old) => old.slug !== verdict.slug),
  ];
  link.slug = verdict.slug ?? left;
  // SLC-11: a take-back inside the wait keeps the wait's date; any other change starts it.
  link.nextChangeOn ??= link.after.nextChangeOn;
  return null;
}

/** GET and PUT /shop/link, GET /shop/link/check; else undefined. */
export function shopLinkAnswer(
  method: string,
  path: string,
  url: URL,
  body: Record<string, unknown> | null,
  link: ShopLinkFixture,
  owner: boolean,
): Answer | undefined {
  if (method === 'GET' && path === '/shop/link') return { data: view(link, owner) };
  if (method === 'GET' && path === '/shop/link/check') {
    if (!owner) return { refused: OWNER_ONLY };
    return { data: checkOf(link, url.searchParams.get('address') ?? '') };
  }
  if (method === 'PUT' && path === '/shop/link') {
    if (!owner) return { refused: OWNER_ONLY };
    const refused = changeTo(link, typeof body?.address === 'string' ? body.address : '');
    return refused ?? { data: view(link, owner) };
  }
  return undefined;
}

/**
 * SLC-19: PATCH /shop-settings with `address` changes the link with the name, by the same rules (the owner only); the
 * rest of the save is Settings' own. Undefined when the save carries no link.
 */
export function shopLinkWithName(
  method: string,
  path: string,
  body: Record<string, unknown> | null,
  link: ShopLinkFixture,
  owner: boolean,
): Answer | undefined {
  if (method !== 'PATCH' || path !== '/shop-settings' || typeof body?.address !== 'string') {
    return undefined;
  }
  if (!owner) return { refused: OWNER_ONLY };
  return changeTo(link, body.address) ?? { data: null };
}

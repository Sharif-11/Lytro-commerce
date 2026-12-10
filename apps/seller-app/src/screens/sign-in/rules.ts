import { t } from '../../i18n';

// E2: the rest of sign-in as plain functions, tested without the screens (test/sign-in.test.ts).

/** GET /setup/welcome (OPERATOR-CREATED-SHOPS-PLAN CS-8): what Lytro set up, for the seller's first sign-in. */
export interface HandoverWelcome {
  shopName: string;
  slug: string;
  logo: { urls: { thumbnail: string } } | null;
  photos: string[];
  productCount: number;
  categoryCount: number;
  termsOwed: boolean;
}

/** C-09: what is ready, in the web's order -- the products, the categories, the design and logo, the delivery charges. */
export function readyLines(welcome: Pick<HandoverWelcome, 'productCount' | 'categoryCount'>): {
  icon: 'inventory-2' | 'category' | 'storefront' | 'local-shipping';
  text: string;
}[] {
  return [
    ...(welcome.productCount > 0
      ? [
          {
            icon: 'inventory-2' as const,
            text: t(welcome.productCount === 1 ? 'takeProductsOne' : 'takeProducts', {
              count: welcome.productCount,
            }),
          },
        ]
      : []),
    ...(welcome.categoryCount > 0
      ? [
          {
            icon: 'category' as const,
            text: t(welcome.categoryCount === 1 ? 'takeCategoriesOne' : 'takeCategories', {
              count: welcome.categoryCount,
            }),
          },
        ]
      : []),
    { icon: 'storefront', text: t('takeDesign') },
    { icon: 'local-shipping', text: t('takeDelivery') },
  ];
}

/** The sketch's shop tiles' colours (C-08), one a shop by its address, so a shop keeps its colour. */
const TILES = ['#0e6b66', '#7a4b9a', '#b5651d', '#1d4ed8', '#8a1c2b', '#1b5e3a'] as const;

/** A shop's tile colour: the same for the same address, every time. */
export function tileColour(slug: string): string {
  let sum = 0;
  for (const character of slug) sum = (sum * 31 + (character.codePointAt(0) ?? 0)) % 9973;
  return TILES[sum % TILES.length] ?? TILES[0];
}

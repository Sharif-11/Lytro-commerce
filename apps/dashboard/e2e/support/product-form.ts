import type { Language, ShopState } from './mock-api';
import { drawnProducts, type ProductFixture } from './products';
import { DESIGN_ATTRIBUTE_ID, drawnLibrary, type AttributeFixture } from './variants';

// The product form v2 (the owner 2026-12-14; the sketch's `pfw-*`): the sketch's hijab set -- three photos as three
// designs, M L XL, black and maroon, 18 items two of them priced apart, the niqab and the pin set as add-ons -- for the
// product form spec and the pictures beside the prototype.

type Words = [string, string];
const say = (words: Words, language: Language): string => (language === 'bn' ? words[0] : words[1]);

export const HIJAB_NAME: Words = ['হিজাব সেট – জর্জেট', 'Hijab set – georgette'];
const NAMES: Words[] = [
  ['গোলাপি', 'Pink'],
  ['নীল', 'Blue'],
  ['সবুজ', 'Green'],
];
const COLOURS: { id: string; words: Words; hex: string }[] = [
  { id: 'o-2-kalo', words: ['কালো', 'Black'], hex: '#1D1D1D' },
  { id: 'o-2-meroon', words: ['মেরুন', 'Maroon'], hex: '#7A1F2B' },
];
const SIZES = ['M', 'L', 'XL'];

/** The library with the shop's own two colours, named in the language drawn. */
function library(language: Language): AttributeFixture[] {
  return drawnLibrary().map((attribute) =>
    attribute.id === 'a-2'
      ? {
          ...attribute,
          options: [
            ...attribute.options,
            ...COLOURS.map((colour) => ({
              id: colour.id,
              value: say(colour.words, language),
              scope: 'shop' as const,
              swatchColor: colour.hex,
            })),
          ],
        }
      : attribute,
  );
}

/**
 * The hijab set: its designs named (`pfw-full`) or as the server keeps unnamed ones (`pfw-nodesign`), each in M, L and
 * XL and in black and maroon; Pink XL and Blue XL maroon at ৳950.
 */
export function hijab(named: boolean, language: Language): ProductFixture {
  const designs = NAMES.map((words, at) => ({
    id: `d-${String(at + 1)}`,
    name: named ? say(words, language) : say(['ডিজাইন', 'Design'], language) + ` ${String(at + 1)}`,
    number: at + 1,
  }));
  const rows = designs.flatMap((design, d) =>
    SIZES.flatMap((size) =>
      COLOURS.map((colour) => ({
        id: `v-${design.id}-${size}-${colour.id}`,
        optionIds: [design.id, `o-1-${size}`, colour.id],
        price:
          (d === 0 && size === 'XL' && colour.id === 'o-2-kalo') ||
          (d === 1 && size === 'XL' && colour.id === 'o-2-meroon')
            ? '950.00'
            : null,
        sku: null,
        onHand: d === 0 ? 4 : 0,
      })),
    ),
  );
  return {
    id: 'p-hijab',
    name: HIJAB_NAME,
    basePrice: '850.00',
    active: true,
    stockState: 'in',
    primaryCategoryId: null,
    variantCount: rows.length,
    description: say(
      [
        'নরম জর্জেট, ২.৫ গজ। নিকাব আলাদা নিতে পারবেন।',
        'Soft georgette, 2.5 yards. The niqab can be added.',
      ],
      language,
    ),
    imageIds: ['m-1', 'm-2', 'm-3'],
    photoDesigns: { 'm-1': 'd-1', 'm-2': 'd-2', 'm-3': 'd-3' },
    designs,
    nextDesignNumber: 4,
    matrix: {
      splits: [
        { attributeId: DESIGN_ATTRIBUTE_ID, optionIds: designs.map((design) => design.id) },
        { attributeId: 'a-1', optionIds: SIZES.map((size) => `o-1-${size}`) },
        { attributeId: 'a-2', optionIds: COLOURS.map((colour) => colour.id) },
      ],
      rows,
    },
    stockTracking: 'tracked',
    settings: { paymentPolicy: 'delivery_charge_only' },
    modifierGroups: [
      {
        name: say(['অ্যাড-অন', 'Add-ons'], language),
        minSelect: 0,
        maxSelect: 2,
        // The sketch draws each add-on with its picture (`pfw-addons`).
        options: [
          { name: say(['নিকাব', 'Niqab'], language), priceChange: '150.00', imageId: 'm-niqab' },
          { name: say(['পিন সেট', 'Pin set'], language), priceChange: '60.00', imageId: 'm-pins' },
        ],
      },
    ],
  };
}

/** The drawn shop with the hijab set first, and its colours in the library. */
export function hijabShop(named: boolean, language: Language): ShopState {
  const products = drawnProducts();
  return {
    products: {
      ...products,
      products: [hijab(named, language), ...products.products],
      library: library(language),
    },
  };
}

/** The drawn shop with the library's colours named in the language drawn, for a new product. */
export function newProductShop(language: Language): ShopState {
  return { products: { ...drawnProducts(), library: library(language) } };
}

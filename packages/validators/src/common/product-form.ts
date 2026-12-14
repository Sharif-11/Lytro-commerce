import { HEX_COLOR_PATTERN, MODIFIER_OPTIONS_MAX } from './limits';

/**
 * The product form v2 (the owner 2026-12-14; the sketches' PF-01…PF-13 and `pfw-*`): the rules the seller app's form,
 * the dashboard's and the storefront share, so each is defined once.
 */

// ---------------------------------------------------------------- design names (PF-13)

/**
 * A design's name the seller never typed: the numbered one a form or the server gave it ("D3", "ডিজাইন 3", "Design 3",
 * Bangla digits too). PD-14's numbers stay behind it for the parcel label and the SKU.
 */
const NUMBERED_DESIGN = /^(?:d|design|ডিজাইন)\s*[0-9০-৯]+$/iu;

/**
 * PF-13 (the owner 2026-12-14): a design's name as the seller and the shopper see it: the name the seller typed, or ''
 * when none was, and then no name shows anywhere ("না দিলে কোনো নাম দেখাবে না").
 */
export function shownDesignName(name: string | null | undefined): string {
  const typed = (name ?? '').trim();
  return NUMBERED_DESIGN.test(typed) ? '' : typed;
}

// ---------------------------------------------------------------- each item's price and stock (PF-06)

/** A price as typed, Latin digits, at most two decimals ("450", "99.5"). */
const PRICE_TYPED = /^\d+(\.\d{1,2})?$/;

/**
 * An item's own price as the server keeps it (PF-06: the boxes start filled with the product's price): null when its box
 * is empty, not a price, or the product's price itself, so the item follows the product's price.
 */
export function ownItemPrice(typed: string, main: string): number | null {
  const text = typed.trim();
  if (text === '' || !PRICE_TYPED.test(text)) return null;
  const mainText = main.trim();
  if (PRICE_TYPED.test(mainText) && Number(text) === Number(mainText)) return null;
  return Number(text);
}

/** How many items have a price of their own ("2টির দাম আলাদা"). */
export function pricesDiffering(typed: readonly string[], main: string): number {
  return typed.filter((price) => ownItemPrice(price, main) !== null).length;
}

/**
 * The items' stock as typed (the owner 2026-12-14, decision 8): every box empty is not counted; any number counts them
 * all, an empty box as 0 (still orderable, the orders-beyond-stock rule). A box that isn't a number counts as 0 too; the
 * form says so before Save.
 */
export function itemStockOf(typed: readonly string[]): { tracked: boolean; counts: number[] } {
  const tracked = typed.some((each) => each.trim() !== '');
  return {
    tracked,
    counts: typed.map((each) => {
      const n = Number(each.trim());
      return tracked && each.trim() !== '' && Number.isFinite(n) && n >= 0 ? n : 0;
    }),
  };
}

// ---------------------------------------------------------------- size and colour (PF-04, PF-09)

/** The ready-made sizes a clothing shop picks from (PF-04), and ফ্রি সাইজ, which is none of them. */
export const READY_SIZES: readonly string[] = ['S', 'M', 'L', 'XL', 'XXL'];

/** One colour of the palette, with its name in both languages. */
export interface PaletteColour {
  hex: string;
  bn: string;
  en: string;
}

/** PF-09's palette, in the order the sketch draws it: twelve colours; any other shade is the seller's own. */
export const SWATCH_PALETTE: readonly PaletteColour[] = [
  { hex: '#1D1D1D', bn: 'কালো', en: 'Black' },
  { hex: '#FFFFFF', bn: 'সাদা', en: 'White' },
  { hex: '#7A1F2B', bn: 'মেরুন', en: 'Maroon' },
  { hex: '#C62828', bn: 'লাল', en: 'Red' },
  { hex: '#E86A92', bn: 'গোলাপি', en: 'Pink' },
  { hex: '#F2A516', bn: 'হলুদ', en: 'Yellow' },
  { hex: '#F4E3C1', bn: 'ক্রিম', en: 'Cream' },
  { hex: '#2E7D32', bn: 'সবুজ', en: 'Green' },
  { hex: '#2F5FB3', bn: 'নীল', en: 'Blue' },
  { hex: '#1F2F5C', bn: 'নেভি', en: 'Navy' },
  { hex: '#6A3FA0', bn: 'বেগুনি', en: 'Purple' },
  { hex: '#8D6E63', bn: 'বাদামি', en: 'Brown' },
];

/** The palette's colours PF-04 offers ready before "অন্য রং", in its order: কালো, মেরুন, সাদা, নীল. */
export const READY_COLOURS: readonly PaletteColour[] = [
  '#1D1D1D',
  '#7A1F2B',
  '#FFFFFF',
  '#2F5FB3',
].flatMap((hex) => SWATCH_PALETTE.filter((colour) => colour.hex === hex));

/**
 * Decision 5: size and colour come ready-made for a clothing shop type (clothing, shoes and bags: the two whose type
 * names both); every other shop type starts with "+ অন্য অপশন".
 */
export function offersReadyOptions(presetKey: string | null | undefined): boolean {
  return presetKey === 'clothing' || presetKey === 'shoes_bags';
}

/** A swatch as the seller chose it (PF-09, PF-10): a colour, a picture, or none. */
export type SwatchPick =
  { kind: 'colour'; hex: string } | { kind: 'picture'; mediaId: string } | { kind: 'none' };

/** The swatch as POST or PATCH attributes/:id/options takes it (ATR-18): one or the other, the other cleared. */
export function swatchBody(pick: SwatchPick): {
  swatchColor: string | null;
  swatchImageId: string | null;
} {
  if (pick.kind === 'colour' && HEX_COLOR_PATTERN.test(pick.hex))
    return { swatchColor: pick.hex.toUpperCase(), swatchImageId: null };
  if (pick.kind === 'picture') return { swatchColor: null, swatchImageId: pick.mediaId };
  return { swatchColor: null, swatchImageId: null };
}

// ---------------------------------------------------------------- add-ons (PF-08)

/**
 * One add-on as the seller types it: its name, the extra price it adds, and its picture (one of the shop's images, a
 * product photo or a new one; the owner approved the column 2026-12-15), or none.
 */
export interface ProductAddOn {
  name: string;
  price: string;
  imageId?: string | null;
}

/** A modifier group as GET /products/:id gives it, and as the product's save takes it (MNU-01). */
export interface AddOnGroupShape {
  name: string;
  minSelect: number;
  maxSelect: number;
  options: {
    name: string;
    priceChange: string | number;
    isDefault?: boolean;
    /** As a save takes it. */
    imageId?: string | null;
    /** As GET /products/:id gives it. */
    image?: { id: string } | null;
  }[];
}

/** An option's picture, by its id, whether it came as a save takes it or as a read gives it. */
const pictureOf = (option: AddOnGroupShape['options'][number]): string | null =>
  option.imageId ?? option.image?.id ?? null;

/** Whether a group is the plain add-ons list: nothing required, the shopper ticks any (PF-08). */
const isFlat = (group: AddOnGroupShape): boolean =>
  group.minSelect === 0 &&
  group.maxSelect === group.options.length &&
  group.options.every((option) => option.isDefault !== true);

/** PF-08's add-ons: the product's plain add-ons group's options, its names and extra prices; none when it has none. */
export function addOnsOf(groups: readonly AddOnGroupShape[]): ProductAddOn[] {
  const flat = groups.find(isFlat);
  return (flat?.options ?? []).map((option) => ({
    name: option.name,
    price: String(Number(option.priceChange)),
    imageId: pictureOf(option),
  }));
}

/**
 * The product's modifier groups with PF-08's add-ons in place (MNU-01): the plain group replaced (or added last, named
 * `name`, or dropped when the list is empty); every other group, a restaurant's "choose 1", kept as it is, pictures
 * too. Each extra price as the server takes it; an add-on with no name is left out.
 */
export function withFlatAddOns(
  groups: readonly AddOnGroupShape[],
  addOns: readonly ProductAddOn[],
  name: string,
): {
  name: string;
  minSelect: number;
  maxSelect: number;
  options: { name: string; priceChange: number; isDefault: boolean; imageId: string | null }[];
}[] {
  const options = addOns
    .filter((addOn) => addOn.name.trim() !== '')
    .slice(0, MODIFIER_OPTIONS_MAX)
    .map((addOn) => ({
      name: addOn.name.trim(),
      priceChange: Number(addOn.price.trim()) || 0,
      isDefault: false,
      imageId: addOn.imageId ?? null,
    }));
  const at = groups.findIndex(isFlat);
  const flat =
    options.length === 0
      ? null
      : {
          name: at >= 0 ? (groups[at]?.name ?? name) : name,
          minSelect: 0,
          maxSelect: options.length,
          options,
        };
  const kept = groups.map((group) => ({
    name: group.name,
    minSelect: group.minSelect,
    maxSelect: group.maxSelect,
    options: group.options.map((option) => ({
      name: option.name,
      priceChange: Number(option.priceChange),
      isDefault: option.isDefault === true,
      imageId: pictureOf(option),
    })),
  }));
  if (at < 0) return flat ? [...kept, flat] : kept;
  return flat
    ? kept.map((group, index) => (index === at ? flat : group))
    : kept.filter((_, index) => index !== at);
}

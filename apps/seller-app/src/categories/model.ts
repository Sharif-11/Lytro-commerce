/**
 * F-29's server shapes: the categories (GET /categories, PRD-03, ATR-02, PST-06, PRD-17), the attributes (GET
 * /attributes, ATL-01, ATR-10, ATR-18) and the option sets (GET /option-sets, ATR-16), as the dashboard reads them
 * (apps/dashboard/src/types/catalogue.ts, attribute.ts).
 */

export interface ImageView {
  id: string;
  urls: { main: string; thumbnail: string };
}

/** GET /categories's row: one category of the tree. */
export interface Category {
  id: string;
  parentId: string | null;
  name: string;
  slug: string;
  /** 1 at the top, 4 at most. */
  depth: number;
  sortOrder: number;
  visible: boolean;
  /** Products not archived filed under it. */
  productCount: number;
  /** ATR-02: the attributes suggested for its new products, in order. */
  suggestedAttributeIds: string[];
  /** PST-06: the shop type its products behave like; null follows its parent, then the shop. */
  behavesLike: string | null;
  /** PRD-03: its picture, shown in its circle on the shop's home. */
  image: ImageView | null;
  /** PRD-17: its own chart, a table or a picture. */
  sizeChart: string[][] | null;
  sizeChartImage: ImageView | null;
}

/** What a category's sheet sends (`createCategorySchema`). */
export interface CategoryFields {
  name: string;
  parentId: string | null;
  visible: boolean;
  behavesLike: string | null;
  imageId: string | null;
}

/** D8-72: where a move puts a category, as POST /categories/:id/move takes it. */
export interface CategoryPlace {
  parentId: string | null;
  afterId: string | null;
}

/** A category's chart as the server takes it: a table, or a picture of the shop's. */
export type CategoryChartBody = { rows: string[][] } | { imageId: string };

/** GET /presets: the shop types (PST-01). */
export interface ShopPreset {
  key: string;
  labelBn: string;
  labelEn: string;
}

/** GET /product-defaults: only what the empty page asks of it (the type's suggested categories). */
export interface CategoryDefaults {
  presetKey: string | null;
  suggestedCategories: string[];
}

export type CatalogueScope = 'platform' | 'shop';

export type AttributeDataType =
  'enum_single' | 'enum_multi' | 'number_with_unit' | 'text' | 'boolean';

export type UnitKind = 'weight' | 'volume' | 'count';

/** One value of an attribute (ATR-18: with its swatch). */
export interface AttributeOption {
  id: string;
  value: string;
  scope: CatalogueScope;
  retired: boolean;
  swatchColor: string | null;
  swatchImage: ImageView | null;
}

/** GET /attributes's row: the library's or the shop's own, with its options. */
export interface Attribute {
  id: string;
  name: string;
  dataType: AttributeDataType;
  unitKind: UnitKind | null;
  scope: CatalogueScope;
  retired: boolean;
  options: AttributeOption[];
}

/** A new attribute as typed (ATR-01, UOM-02). */
export interface AttributeDraft {
  name: string;
  dataType: AttributeDataType;
  unitKind: UnitKind | null;
}

/** What may change on one of the shop's own values: a colour or a picture sets one swatch and clears the other. */
export interface OptionChange {
  value?: string;
  retired?: boolean;
  swatchColor?: string | null;
  swatchImageId?: string | null;
}

/** GET /option-sets's row (ATR-16). */
export interface OptionSet {
  id: string;
  name: string;
  options: string[];
  scope: CatalogueScope;
  presetKey: string | null;
}

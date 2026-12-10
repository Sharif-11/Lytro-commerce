import {
  BRAND_FONTS,
  STOREFRONT_THEMES,
  type BrandColors,
  type BrandFontPair,
} from '@lytronix/validators/common';
import { StockState, type BrandFont } from '@lytronix/validators/enums';
import {
  AnnouncementItemKind,
  BannerLayout,
  bannerLayoutFor,
  CategoryTileStyle,
  HeroDesign,
  ProductRowLayout,
  ProductRowSource,
  STARTING_ANNOUNCEMENT_ITEMS,
  STARTING_BANNER_COLLECTIONS,
  STARTING_HERO_TILES,
  STOREFRONT_SECTIONS_MAX,
  StorefrontCardMode,
  StorefrontFill,
  StorefrontSectionKind,
  storefrontAllProductsAt,
  storefrontGridLines,
  type AnnouncementItem,
  type HeroSource,
  type StorefrontDesign,
  type StorefrontSection,
} from '@lytronix/validators/storefront';
import type { CardOrderBody, SaveBrandBody } from './storefront-api';
import type {
  BrandIdentity,
  DesignTarget,
  DomainState,
  DomainView,
  ShopDomain,
  StorefrontCard,
} from './model';
import { sw, type StorefrontWord } from './words';

// E2: the storefront's screens as plain functions, tested without the screens (test/storefront.test.ts). The design
// editor's are the dashboard's own (apps/dashboard/src/views/design/design-words.ts, card-order.ts; the domain and the
// brand from views/settings/domain.tsx and views/brand/brand-words.ts), kept to the same rules.

// ---- the design's sections (F-24, SB-8, SB-9, SB-12) ----

/** A line to show, by its key and the values it takes, a value itself a line where it is one. */
export interface Words {
  key: StorefrontWord;
  params?: Record<string, string | number | Words>;
}

/** A line in the app's language, its values themselves lines where they are. */
export function wordsText(words: Words): string {
  const params: Record<string, string | number> = {};
  for (const [key, value] of Object.entries(words.params ?? {})) {
    params[key] = typeof value === 'object' ? wordsText(value) : value;
  }
  return sw(words.key, params);
}

/** The sketch's section icons, as Material's glyphs. */
export type SectionIcon =
  | 'campaign'
  | 'view-carousel'
  | 'grid-view'
  | 'auto-awesome'
  | 'local-offer'
  | 'star-outline'
  | 'view-day'
  | 'panorama'
  | 'verified-user'
  | 'format-quote'
  | 'storefront'
  | 'view-column'
  | 'palette';

const ROW_ICONS: Readonly<Record<ProductRowSource, SectionIcon>> = {
  [ProductRowSource.Newest]: 'auto-awesome',
  [ProductRowSource.OnSale]: 'local-offer',
  [ProductRowSource.BestSellers]: 'star-outline',
  [ProductRowSource.Category]: 'grid-view',
  [ProductRowSource.Picked]: 'local-offer',
  [ProductRowSource.Offer]: 'local-offer',
};

export function sectionIcon(section: StorefrontSection): SectionIcon {
  switch (section.kind) {
    case StorefrontSectionKind.Announcement:
      return 'campaign';
    case StorefrontSectionKind.Hero:
      return 'view-carousel';
    case StorefrontSectionKind.Categories:
      return 'grid-view';
    case StorefrontSectionKind.Products:
      return ROW_ICONS[section.source];
    case StorefrontSectionKind.OfferBanners:
      return 'view-day';
    case StorefrontSectionKind.WideBanner:
      return 'panorama';
    case StorefrontSectionKind.Trust:
      return 'verified-user';
    case StorefrontSectionKind.Testimonials:
      return 'format-quote';
    case StorefrontSectionKind.About:
      return 'storefront';
  }
}

const ROW_NAMES: Readonly<Record<ProductRowSource, StorefrontWord>> = {
  [ProductRowSource.Newest]: 'sdRowNewest',
  [ProductRowSource.OnSale]: 'sdRowOnSale',
  [ProductRowSource.BestSellers]: 'sdRowBest',
  [ProductRowSource.Category]: 'sdRowCategory',
  [ProductRowSource.Picked]: 'sdRowPicked',
  [ProductRowSource.Offer]: 'sdRowOffer',
};

const KIND_NAMES: Readonly<Record<StorefrontSectionKind, StorefrontWord>> = {
  [StorefrontSectionKind.Announcement]: 'sdKAnnouncement',
  [StorefrontSectionKind.Hero]: 'sdKHero',
  [StorefrontSectionKind.Categories]: 'sdKCategories',
  [StorefrontSectionKind.Products]: 'sdKProducts',
  [StorefrontSectionKind.OfferBanners]: 'sdKOffers',
  [StorefrontSectionKind.WideBanner]: 'sdKWide',
  [StorefrontSectionKind.Trust]: 'sdKTrust',
  [StorefrontSectionKind.Testimonials]: 'sdKQuotes',
  [StorefrontSectionKind.About]: 'sdKAbout',
};

/** A section's name: a row of products by its own title, else by what it lists. */
export function sectionName(section: StorefrontSection): Words {
  if (section.kind === StorefrontSectionKind.Products) {
    return section.title !== null
      ? { key: 'sdNamed', params: { name: section.title } }
      : { key: ROW_NAMES[section.source] };
  }
  return { key: KIND_NAMES[section.kind] };
}

/** The four category looks, in words. */
export const TILE_WORDS: Readonly<Record<CategoryTileStyle, StorefrontWord>> = {
  [CategoryTileStyle.Circle]: 'sdTileCircle',
  [CategoryTileStyle.Square]: 'sdTileSquare',
  [CategoryTileStyle.Tall]: 'sdTileTall',
  [CategoryTileStyle.Pill]: 'sdTilePill',
};

const HERO_SOURCE_SUMS: Readonly<Record<HeroSource, StorefrontWord>> = {
  [ProductRowSource.OnSale]: 'sdSrcOffers',
  [ProductRowSource.Newest]: 'sdSrcNewest',
  [ProductRowSource.BestSellers]: 'sdSrcBest',
};
const HERO_LOOK_SUMS: Readonly<Record<HeroDesign, StorefrontWord>> = {
  [HeroDesign.Split]: 'sdLookSplit',
  [HeroDesign.Overlay]: 'sdLookOverlay',
  [HeroDesign.SlideTiles]: 'sdLookTiles',
};
const BANNER_LAYOUT_SUMS: Readonly<Record<BannerLayout, StorefrontWord>> = {
  [BannerLayout.Full]: 'sdLayoutFull',
  [BannerLayout.Side]: 'sdLayoutSide',
  [BannerLayout.BigTwo]: 'sdLayoutBigTwo',
};

/** BL-10: whether an item of the bar can show: an automatic one turned on, or a line of the seller's own. */
export function isShown(item: AnnouncementItem): boolean {
  return item.kind === AnnouncementItemKind.Own || item.visible;
}

/** SB-32 as amended: how many a row shows of its count -- a grid whole lines of four (one saved at 6 shows 4). */
export function rowCount(section: { layout: ProductRowLayout; count: number }): number {
  return section.layout === ProductRowLayout.Grid
    ? storefrontGridLines(section.count)
    : section.count;
}

/** The line under a section's name: what it shows, "অটো" where it fills itself; "বন্ধ" when hidden. */
export function sectionSummary(
  section: StorefrontSection,
  context: {
    design: Pick<StorefrontDesign, 'theme'>;
    categories: readonly Pick<DesignTarget, 'id' | 'name'>[];
    /** OFFERS-PLAN: the shop's offers by ID, to name a row of one. */
    offers?: ReadonlyMap<string, string>;
  },
): Words {
  if (!section.visible) return { key: 'sdOff' };
  switch (section.kind) {
    case StorefrontSectionKind.Announcement:
      return { key: 'sdSumBar', params: { count: section.items.filter(isShown).length } };
    case StorefrontSectionKind.Hero: {
      const look = {
        key: HERO_LOOK_SUMS[section.design ?? STOREFRONT_THEMES[context.design.theme].hero],
      };
      return section.fill === StorefrontFill.Auto
        ? {
            key: 'sdSumHeroBy',
            params: { source: { key: HERO_SOURCE_SUMS[section.source] }, look },
          }
        : { key: 'sdSumHeroOwn', params: { count: section.slides.length } };
    }
    case StorefrontSectionKind.Categories: {
      const style = section.style ?? STOREFRONT_THEMES[context.design.theme].categories;
      return { key: 'sdSumCategories', params: { style: { key: TILE_WORDS[style] } } };
    }
    case StorefrontSectionKind.Products: {
      const layout: Words = {
        key: section.layout === ProductRowLayout.Grid ? 'sdGrid' : 'sdCarousel',
      };
      if (section.source === ProductRowSource.Category) {
        const name = context.categories.find((row) => row.id === section.categoryId)?.name ?? '';
        return { key: 'sdSumRowCategory', params: { name, count: rowCount(section), layout } };
      }
      if (section.source === ProductRowSource.Picked) {
        return { key: 'sdSumRowPicked', params: { count: section.productIds.length, layout } };
      }
      if (section.source === ProductRowSource.Offer) {
        const name = (section.offerId ? context.offers?.get(section.offerId) : undefined) ?? '';
        return { key: 'sdSumRowOffer', params: { name, count: rowCount(section), layout } };
      }
      const key: StorefrontWord =
        section.source === ProductRowSource.Newest
          ? 'sdSumNewest'
          : section.source === ProductRowSource.OnSale
            ? 'sdSumOnSale'
            : 'sdSumBest';
      return { key, params: { count: rowCount(section), layout } };
    }
    case StorefrontSectionKind.OfferBanners: {
      const count =
        section.fill === StorefrontFill.Auto ? section.collections.length : section.banners.length;
      const layout = { key: BANNER_LAYOUT_SUMS[bannerLayoutFor(count, section.layout)] };
      return section.fill === StorefrontFill.Auto
        ? { key: 'sdSumOffersAutoAs', params: { count, layout } }
        : { key: 'sdSumOffersOwnAs', params: { count, layout } };
    }
    case StorefrontSectionKind.WideBanner:
      return { key: 'sdQuoted', params: { text: section.banner.headline } };
    case StorefrontSectionKind.Trust:
      return { key: 'sdSumTrust' };
    case StorefrontSectionKind.Testimonials:
      return { key: 'sdSumQuotes', params: { count: section.quotes.length } };
    case StorefrontSectionKind.About:
      return { key: 'sdQuoted', params: { text: section.title } };
  }
}

/** A row of the section list: one of the design's sections, or "সব প্রোডাক্ট" (SB-32), which never moves. */
export type SectionRow =
  { kind: 'all' } | { kind: 'section'; section: StorefrontSection; index: number };

/**
 * The rows as shoppers see the page (SB-32 as amended): "সব প্রোডাক্ট" where the home puts it among the sections shown
 * (`storefrontAllProductsAt`), after the last row of products shown, wherever the rows move to.
 */
export function sectionRows(design: StorefrontDesign): SectionRow[] {
  const rows: SectionRow[] = design.sections.map((section, index) => ({
    kind: 'section',
    section,
    index,
  }));
  const shown = design.sections.filter((section) => section.visible);
  const before = shown[storefrontAllProductsAt(shown)];
  const at = before
    ? rows.findIndex((row) => row.kind === 'section' && row.section === before)
    : -1;
  if (at >= 0) rows.splice(at, 0, { kind: 'all' });
  else rows.push({ kind: 'all' });
  return rows;
}

function replace(design: StorefrontDesign, sections: StorefrontSection[]): StorefrontDesign {
  return { ...design, sections };
}

/**
 * BL-1: a section pressed and dragged to a place in the list; one not found, or a place past either end, leaves the
 * design as it was.
 */
export function moveSectionTo(design: StorefrontDesign, id: string, to: number): StorefrontDesign {
  const at = design.sections.findIndex((section) => section.id === id);
  if (at < 0 || to < 0 || to >= design.sections.length || to === at) return design;
  const sections = [...design.sections];
  const [moving] = sections.splice(at, 1);
  if (!moving) return design;
  sections.splice(to, 0, moving);
  return replace(design, sections);
}

/** A section shown or hidden; hidden, it keeps everything it holds (SB-8). */
export function toggleSection(design: StorefrontDesign, id: string): StorefrontDesign {
  return replace(
    design,
    design.sections.map((section) =>
      section.id === id ? { ...section, visible: !section.visible } : section,
    ),
  );
}

export function removeSection(design: StorefrontDesign, id: string): StorefrontDesign {
  return replace(
    design,
    design.sections.filter((section) => section.id !== id),
  );
}

/** A section saved from its sheet: in its place, or added as a new one goes. */
export function putSection(design: StorefrontDesign, section: StorefrontSection): StorefrontDesign {
  const there = design.sections.some((each) => each.id === section.id);
  return there
    ? replace(
        design,
        design.sections.map((each) => (each.id === section.id ? section : each)),
      )
    : addSection(design, section);
}

/** SB-8: whether another section fits (STOREFRONT_SECTIONS_MAX). */
export function canAddSection(design: StorefrontDesign): boolean {
  return design.sections.length < STOREFRONT_SECTIONS_MAX;
}

/** The kinds that fill themselves, ready the moment they are added. */
export type SelfFillingKind =
  'hero' | 'products' | 'categories' | 'offers' | 'trust' | 'announcement';

/** The kinds that need the seller's own words or photo first: their sheet opens, and they join once they hold them. */
export type WrittenKind = 'wide' | 'quotes' | 'about';

/** What "সেকশন যোগ করুন" offers, in the web's order. */
export type AddableKind = SelfFillingKind | WrittenKind;

export const ADDABLE: readonly {
  kind: AddableKind;
  icon: SectionIcon;
  name: StorefrontWord;
  line: StorefrontWord;
}[] = [
  { kind: 'hero', icon: 'view-carousel', name: 'sdKHero', line: 'sdAddHero' },
  { kind: 'products', icon: 'local-offer', name: 'sdKProducts', line: 'sdAddProducts' },
  { kind: 'categories', icon: 'grid-view', name: 'sdKCategories', line: 'sdAddCategories' },
  { kind: 'offers', icon: 'view-day', name: 'sdKOffers', line: 'sdAddOffers' },
  { kind: 'wide', icon: 'panorama', name: 'sdKWide', line: 'sdAddWide' },
  { kind: 'trust', icon: 'verified-user', name: 'sdKTrust', line: 'sdAddTrust' },
  { kind: 'quotes', icon: 'format-quote', name: 'sdKQuotes', line: 'sdAddQuotes' },
  { kind: 'about', icon: 'storefront', name: 'sdKAbout', line: 'sdAddAbout' },
  { kind: 'announcement', icon: 'campaign', name: 'sdKAnnouncement', line: 'sdAddAnnouncement' },
];

/** Whether a kind is added at once, filling itself, or opens its sheet first. */
export function fillsItself(kind: AddableKind): kind is SelfFillingKind {
  return kind !== 'wide' && kind !== 'quotes' && kind !== 'about';
}

/** SB-9: a new section of this kind, filling itself; product rows start as the newest four in a grid. */
export function newSection(kind: SelfFillingKind, id: string): StorefrontSection {
  const base = { id, visible: true };
  switch (kind) {
    case 'hero':
      return {
        ...base,
        kind: StorefrontSectionKind.Hero,
        fill: StorefrontFill.Auto,
        source: ProductRowSource.OnSale,
        design: null,
        slides: [],
        tiles: [...STARTING_HERO_TILES],
      };
    case 'products':
      return {
        ...base,
        kind: StorefrontSectionKind.Products,
        source: ProductRowSource.Newest,
        categoryId: null,
        productIds: [],
        title: null,
        layout: ProductRowLayout.Grid,
        count: 4,
      };
    case 'categories':
      return { ...base, kind: StorefrontSectionKind.Categories, title: null, style: null };
    case 'offers':
      return {
        ...base,
        kind: StorefrontSectionKind.OfferBanners,
        fill: StorefrontFill.Auto,
        layout: null,
        collections: [...STARTING_BANNER_COLLECTIONS],
        banners: [],
      };
    case 'trust':
      return { ...base, kind: StorefrontSectionKind.Trust };
    case 'announcement':
      return {
        ...base,
        kind: StorefrontSectionKind.Announcement,
        items: [...STARTING_ANNOUNCEMENT_ITEMS],
      };
  }
}

/** A new section goes to the end, above the footer; an announcement goes first, over the header. */
export function addSection(design: StorefrontDesign, section: StorefrontSection): StorefrontDesign {
  return replace(
    design,
    section.kind === StorefrontSectionKind.Announcement
      ? [section, ...design.sections]
      : [...design.sections, section],
  );
}

/** One line of what Publish changes. */
export interface DesignChange {
  icon: SectionIcon;
  words: Words;
}

/**
 * SB-12: what publishing the draft changes against what shoppers see now, in the order a seller reads it; the themes
 * named in the seller's language.
 */
export function changesOf(
  live: StorefrontDesign,
  draft: StorefrontDesign,
  language: 'bn' | 'en',
): DesignChange[] {
  const changes: DesignChange[] = [];
  if (live.theme !== draft.theme) {
    changes.push({
      icon: 'palette',
      words: {
        key: 'sdChTheme',
        params: {
          from: STOREFRONT_THEMES[live.theme].name[language],
          to: STOREFRONT_THEMES[draft.theme].name[language],
        },
      },
    });
  } else if (live.palette !== draft.palette) {
    changes.push({ icon: 'palette', words: { key: 'sdChPalette' } });
  }
  const before = new Map(live.sections.map((section) => [section.id, section]));
  const after = new Map(draft.sections.map((section) => [section.id, section]));
  for (const section of draft.sections) {
    const was = before.get(section.id);
    const name = sectionName(section);
    if (!was) {
      changes.push({ icon: sectionIcon(section), words: { key: 'sdChAdded', params: { name } } });
    } else if (was.visible !== section.visible) {
      changes.push({
        icon: sectionIcon(section),
        words: { key: section.visible ? 'sdChOn' : 'sdChOff', params: { name } },
      });
    } else if (JSON.stringify(was) !== JSON.stringify(section)) {
      changes.push({ icon: sectionIcon(section), words: { key: 'sdChEdited', params: { name } } });
    }
  }
  for (const section of live.sections) {
    if (!after.has(section.id)) {
      changes.push({
        icon: sectionIcon(section),
        words: { key: 'sdChRemoved', params: { name: sectionName(section) } },
      });
    }
  }
  const kept = (ids: string[], other: Map<string, StorefrontSection>): string[] =>
    ids.filter((id) => other.has(id));
  const order = kept(
    live.sections.map((section) => section.id),
    after,
  );
  const now = kept(
    draft.sections.map((section) => section.id),
    before,
  );
  if (order.join() !== now.join())
    changes.push({ icon: 'view-column', words: { key: 'sdChOrder' } });
  return changes;
}

/** F-22's design row: the theme in the seller's language. */
export function themeName(theme: StorefrontDesign['theme'], language: 'bn' | 'en'): string {
  return STOREFRONT_THEMES[theme].name[language];
}

// ---- press-and-drag (F-24, G-37) ----

/** A row's place on the screen while a list is dragged: its top and its height, in dp. */
export interface RowBox {
  y: number;
  height: number;
}

/**
 * Where a row held at `from` lands when dragged by `dy` dp: the place whose middle its own middle has passed, among
 * the rows laid out. Never past either end.
 */
export function dropIndex(boxes: readonly RowBox[], from: number, dy: number): number {
  const held = boxes[from];
  if (!held || boxes.length === 0) return from;
  const middle = held.y + held.height / 2 + dy;
  let to = from;
  if (dy > 0) {
    for (let at = from + 1; at < boxes.length; at += 1) {
      const box = boxes[at];
      if (box && middle > box.y + box.height / 2) to = at;
    }
  } else if (dy < 0) {
    for (let at = from - 1; at >= 0; at -= 1) {
      const box = boxes[at];
      if (box && middle < box.y + box.height / 2) to = at;
    }
  }
  return to;
}

/** An item moved from one place to another in a list; a place past either end leaves the list as it was. */
export function moved<T>(items: readonly T[], from: number, to: number): T[] {
  if (from === to || from < 0 || to < 0 || from >= items.length || to >= items.length)
    return [...items];
  const next = [...items];
  const [item] = next.splice(from, 1);
  if (item === undefined) return [...items];
  next.splice(to, 0, item);
  return next;
}

// ---- the order of products (G-37, DC-6…DC-8) ----

/** A card as one value: its product, and its design or none. */
export function cardKey(card: Pick<StorefrontCard, 'productId' | 'designId'>): string {
  return `${card.productId}:${card.designId ?? ''}`;
}

/** DC-8: each product's way, as the screen holds it while it is changed. */
export type Modes = Readonly<Record<string, StorefrontCardMode>>;

export function modesOf(cards: readonly StorefrontCard[]): Modes {
  const modes: Record<string, StorefrontCardMode> = {};
  for (const card of cards) if (card.mode !== null) modes[card.productId] = card.mode;
  return modes;
}

/**
 * DC-8: whether a card shows under its product's way -- a design's unless the product is one card, a product's own
 * when the product has no way (nothing to spread) or is one card or both. With design cards off, every card shows.
 */
export function isCardShown(card: StorefrontCard, modes: Modes): boolean {
  const mode = modes[card.productId];
  if (mode === undefined) return card.shown;
  if (card.designId === null) return mode !== StorefrontCardMode.Designs;
  return mode !== StorefrontCardMode.Compact;
}

/** DC-8: a product's own card standing for all its designs, drawn on a ground of its own. */
export function isCompact(card: StorefrontCard): boolean {
  return card.designId === null && card.mode !== null;
}

/**
 * DC-6: the order with the shown card at `from` moved to where the shown card at `to` is (among the shown ones); the
 * cards not shown keep their places among the rest.
 */
export function moveShown(
  order: readonly StorefrontCard[],
  modes: Modes,
  from: number,
  to: number,
): StorefrontCard[] {
  const shown = order.filter((card) => isCardShown(card, modes));
  const moving = shown[from];
  const target = shown[to];
  if (!moving || !target || from === to) return [...order];
  const rest = order.filter((card) => card !== moving);
  const at = rest.indexOf(target);
  rest.splice(from < to ? at + 1 : at, 0, moving);
  return rest;
}

/** DC-6: the shown card at `from` moved first (`top`) or last among the shown ones. */
export function moveToEnd(
  order: readonly StorefrontCard[],
  modes: Modes,
  from: number,
  end: 'top' | 'bottom',
): StorefrontCard[] {
  const count = order.filter((card) => isCardShown(card, modes)).length;
  return moveShown(order, modes, from, end === 'top' ? 0 : count - 1);
}

/** How many shown cards are not where they were, and products whose way changed: the "N সরানো হয়েছে" count. */
export function changesFrom(
  before: readonly StorefrontCard[],
  beforeModes: Modes,
  order: readonly StorefrontCard[],
  modes: Modes,
): number {
  const was = before.filter((card) => isCardShown(card, beforeModes)).map(cardKey);
  const now = order.filter((card) => isCardShown(card, modes)).map(cardKey);
  const movedCount = now.filter((key, at) => was[at] !== key).length;
  const ways = Object.keys(modes).filter((id) => modes[id] !== beforeModes[id]).length;
  return movedCount + ways;
}

/** What ক্রম সেভ করুন sends: the shown cards, first to last, and every product's way. */
export function orderInput(order: readonly StorefrontCard[], modes: Modes): CardOrderBody {
  return {
    cards: order
      .filter((card) => isCardShown(card, modes))
      .map((card) => ({ productId: card.productId, designId: card.designId })),
    modes: Object.entries(modes).map(([productId, mode]) => ({ productId, mode })),
  };
}

/** G-37's pill on a card: লুকানো for a hidden product, স্টক শেষ for one sold out, else none. */
export function cardTag(
  card: Pick<StorefrontCard, 'active' | 'stockState'>,
): StorefrontWord | null {
  if (!card.active) return 'plHidden';
  if (card.stockState === StockState.Out) return 'plSoldOut';
  return null;
}

// ---- the own domain (F-30, TEN-09…TEN-14) ----

/** The state's chip on the domain's card, its tone and the line under it. */
export const DOMAIN_HEAD: Readonly<
  Record<
    DomainState,
    { word: StorefrontWord; tone: 'warn' | 'bad' | 'ok' | 'neutral'; hint: StorefrontWord }
  >
> = {
  pending: { word: 'dmWaiting', tone: 'warn', hint: 'dmWaitHint' },
  failed: { word: 'dmFailed', tone: 'bad', hint: 'dmFailedHint' },
  active: { word: 'dmActive', tone: 'ok', hint: 'dmActiveHint' },
  off: { word: 'dmOff', tone: 'neutral', hint: 'dmOffHint' },
};

const DOMAIN_LINE: Readonly<Record<DomainState, StorefrontWord>> = {
  pending: 'dmRowWait',
  active: 'dmRowActive',
  failed: 'dmRowFailed',
  off: 'dmRowOff',
};

/** F-22's domain row: none yet, or the domain with its state. */
export function domainLine(view: DomainView): Words {
  const current = view.domain;
  if (current === null) return { key: 'dmRowNone' };
  return { key: DOMAIN_LINE[current.state], params: { domain: current.hostname } };
}

/**
 * What F-30 shows: the offer (a plan without its own domain), the field to add one, or the domain with its state --
 * its records and এখনই চেক করুন while it waits or failed, only সরিয়ে দিন once active or off.
 */
export type DomainStep =
  | { kind: 'offer' }
  | { kind: 'add' }
  | { kind: 'records'; domain: ShopDomain; lost: boolean }
  | { kind: 'settled'; domain: ShopDomain };

export function domainStep(view: DomainView): DomainStep {
  const current = view.domain;
  if (current === null) return view.allowed ? { kind: 'add' } : { kind: 'offer' };
  if (current.state === 'pending' || current.state === 'failed')
    return { kind: 'records', domain: current, lost: current.lost && current.state === 'pending' };
  return { kind: 'settled', domain: current };
}

/** The line under the domain's name: an active one names the addresses that lead to it. */
export function domainHint(domain: ShopDomain, address: string): Words {
  if (domain.state === 'active')
    return {
      key: domain.twinActive ? 'dmActiveHint' : 'dmActiveHintSolo',
      params: { domain: domain.hostname, address, twin: domain.twin },
    };
  return { key: DOMAIN_HEAD[domain.state].hint };
}

/** After এখনই চেক করুন: chalu, or still waiting (checked again every 10 minutes). */
export function checkedLine(view: DomainView): Words {
  const now = view.domain;
  return now?.state === 'active'
    ? { key: 'dmActiveNow', params: { domain: now.hostname } }
    : { key: 'dmChecked' };
}

// ---- brand identity (F-26, BRN-02…BRN-07) ----

/**
 * Where the shop stands with its identity: on with the add-on, on with a plan that includes it, off, on the trial,
 * without the add-on, or switched on but not showing since the add-on lapsed. The server's `allowed` decides.
 */
export type BrandState = 'on' | 'plan' | 'off' | 'trial' | 'noaddon' | 'lapsed';

export function brandState(
  editor: { useBrand: boolean; allowed: boolean },
  trial: boolean,
  hasAddon: boolean,
): BrandState {
  if (editor.allowed) return editor.useBrand ? (hasAddon ? 'on' : 'plan') : 'off';
  if (trial) return 'trial';
  return editor.useBrand ? 'lapsed' : 'noaddon';
}

/** The identity shows to everyone in these states. */
export function brandIsOn(state: BrandState): boolean {
  return state === 'on' || state === 'plan';
}

/** The three colours in the page's order, each with its words. */
export const COLOURS: readonly {
  colour: keyof BrandColors;
  label: StorefrontWord;
  title: StorefrontWord;
  hint: StorefrontWord;
}[] = [
  { colour: 'mainColor', label: 'brMain', title: 'brColMain', hint: 'brColMainHint' },
  { colour: 'accentColor', label: 'brAccent', title: 'brColAccent', hint: 'brColAccentHint' },
  { colour: 'backgroundColor', label: 'brBg', title: 'brColBg', hint: 'brColBgHint' },
];

/** The colours a sheet offers (the web's Part 23), each passing with Lytro's default others. */
export const BRAND_PALETTES: Readonly<Record<keyof BrandColors, readonly string[]>> = {
  mainColor: [
    '#0f6e6a',
    '#1d4ed8',
    '#6b2d6b',
    '#8a1c2b',
    '#1b5e3a',
    '#2b2b2b',
    '#7a4a1f',
    '#c8323b',
  ],
  accentColor: ['#f2a93b', '#f26b4f', '#e8508a', '#38a3d1', '#8cc63f', '#f5c518'],
  backgroundColor: ['#ffffff', '#f6f4ee', '#fbf7ef', '#f2f6f5', '#fdf3f4', '#f4f1fa'],
};

/** A colour as a field takes it: #rrggbb, in lower case; null when it isn't one. */
export function colourOf(typed: string): string | null {
  const value = typed.trim().toLowerCase();
  const full = value.startsWith('#') ? value : `#${value}`;
  return /^#[0-9a-f]{6}$/.test(full) ? full : null;
}

/** The pairs a font chip offers: Lytro's first; body text leaves out the pairs for headings only (BRN-02). */
export function fontChoices(kind: 'heading' | 'body'): BrandFontPair[] {
  return Object.values(BRAND_FONTS).filter((pair) => kind === 'heading' || !pair.headingsOnly);
}

/** A pair's short name for a chip: its Bangla face. */
export function fontLabel(font: BrandFont): string {
  return BRAND_FONTS[font].bangla;
}

/** Whether the page's identity is the one saved: its tokens and its two images. */
export function sameIdentity(saved: BrandIdentity, form: BrandIdentity): boolean {
  return (
    saved.mainColor === form.mainColor &&
    saved.accentColor === form.accentColor &&
    saved.backgroundColor === form.backgroundColor &&
    saved.headingFont === form.headingFont &&
    saved.bodyFont === form.bodyFont &&
    saved.corners === form.corners &&
    saved.spacing === form.spacing &&
    (saved.darkLogo?.id ?? null) === (form.darkLogo?.id ?? null) &&
    (saved.icon?.id ?? null) === (form.icon?.id ?? null)
  );
}

/** PUT /brand's body: the identity whole; `useBrand: true` is Apply, left out the switch stays as it is. */
export function brandInput(form: BrandIdentity, useBrand?: boolean): SaveBrandBody {
  return {
    mainColor: form.mainColor,
    accentColor: form.accentColor,
    backgroundColor: form.backgroundColor,
    headingFont: form.headingFont,
    bodyFont: form.bodyFont,
    corners: form.corners,
    spacing: form.spacing,
    darkLogoId: form.darkLogo?.id ?? null,
    iconId: form.icon?.id ?? null,
    ...(useBrand === undefined ? {} : { useBrand }),
  };
}

// ---- the shop's link (F-22) ----

/** VISIT-COUNTER-PLAN §5 rule 1: a link with its share button's tag (validators' withShareTag, as the web's copy). */
export function withTag(url: string, tag: 'copy' | 'wa' | 'fb' | 'ms'): string {
  return `${url}${url.includes('?') ? '&' : '?'}s=${tag}`;
}

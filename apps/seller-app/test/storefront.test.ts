import { describe, expect, it, vi } from 'vitest';

// The words read the app's language from i18n.ts, which reaches Expo's storage; the tests read Bangla.
vi.mock('../src/i18n', () => ({ currentLanguage: () => 'bn' }));

const { StockState } = await import('@lytronix/validators/enums');
const {
  AnnouncementItemKind,
  ProductRowLayout,
  ProductRowSource,
  STARTING_ANNOUNCEMENT_ITEMS,
  STARTING_HERO_TILES,
  STOREFRONT_SECTIONS_MAX,
  StorefrontCardMode,
  StorefrontFill,
  StorefrontLinkKind,
  StorefrontSectionKind,
  StorefrontThemeKey,
  storefrontDesignSchema,
} = await import('@lytronix/validators/storefront');
const rules = await import('../src/storefront/rules');
const sections = await import('../src/storefront/sections');
const meta = await import('../src/meta/rules');
const { routeOf } = await import('../src/hub/links');
type StorefrontDesign = import('@lytronix/validators/storefront').StorefrontDesign;
type StorefrontSection = import('@lytronix/validators/storefront').StorefrontSection;
type ProductsSection = Extract<StorefrontSection, { kind: typeof StorefrontSectionKind.Products }>;
type StorefrontCard = import('../src/storefront/model').StorefrontCard;
type DomainView = import('../src/storefront/model').DomainView;
type ShopDomain = import('../src/storefront/model').ShopDomain;
type MetaConnectionView = import('@lytronix/validators').MetaConnectionView;

const ID = (n: number): string => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;

function row(id: number, visible = true): ProductsSection {
  return {
    id: ID(id),
    visible,
    kind: StorefrontSectionKind.Products,
    source: ProductRowSource.Newest,
    categoryId: null,
    productIds: [],
    title: null,
    layout: ProductRowLayout.Grid,
    count: 4,
  };
}

function trust(id: number, visible = true): StorefrontSection {
  return { id: ID(id), visible, kind: StorefrontSectionKind.Trust };
}

function design(list: StorefrontSection[]): StorefrontDesign {
  return { theme: StorefrontThemeKey.Royal, palette: 0, sections: list };
}

const ids = (value: StorefrontDesign): string[] => value.sections.map((each) => each.id);

describe('the design editor: the sections (F-24)', () => {
  it('moves a section dragged to a place, and nothing past either end', () => {
    const start = design([trust(1), row(2), trust(3)]);
    expect(ids(rules.moveSectionTo(start, ID(1), 2))).toEqual([ID(2), ID(3), ID(1)]);
    expect(ids(rules.moveSectionTo(start, ID(3), 0))).toEqual([ID(3), ID(1), ID(2)]);
    expect(rules.moveSectionTo(start, ID(1), 3)).toBe(start);
    expect(rules.moveSectionTo(start, ID(1), -1)).toBe(start);
    expect(rules.moveSectionTo(start, ID(9), 0)).toBe(start);
  });

  it('switches a section off and on, keeping what it holds', () => {
    const start = design([row(1), trust(2)]);
    const off = rules.toggleSection(start, ID(1));
    expect(off.sections[0]?.visible).toBe(false);
    expect(off.sections[0]).toEqual({ ...start.sections[0], visible: false });
    expect(rules.toggleSection(off, ID(1)).sections[0]).toEqual(start.sections[0]);
  });

  it('adds a section at the end, an announcement first, none past twelve', () => {
    const start = design([row(1)]);
    const added = rules.addSection(start, rules.newSection('trust', ID(2)));
    expect(ids(added)).toEqual([ID(1), ID(2)]);
    const bar = rules.addSection(start, rules.newSection('announcement', ID(3)));
    expect(ids(bar)).toEqual([ID(3), ID(1)]);
    expect(rules.canAddSection(start)).toBe(true);
    const full = design(Array.from({ length: STOREFRONT_SECTIONS_MAX }, (_, at) => trust(at + 1)));
    expect(rules.canAddSection(full)).toBe(false);
  });

  it('starts each self-filling kind as the web does, valid for the server', () => {
    for (const kind of [
      'hero',
      'products',
      'categories',
      'offers',
      'trust',
      'announcement',
    ] as const) {
      const one = design([rules.newSection(kind, ID(1))]);
      expect(storefrontDesignSchema.safeParse(one).success).toBe(true);
    }
    expect(rules.fillsItself('wide')).toBe(false);
    expect(rules.fillsItself('hero')).toBe(true);
  });

  it('removes a section, and puts a saved one in its place or at the end', () => {
    const start = design([row(1), trust(2)]);
    expect(ids(rules.removeSection(start, ID(1)))).toEqual([ID(2)]);
    const changed = { ...row(1), count: 8 as const };
    expect(rules.putSection(start, changed).sections[0]).toEqual(changed);
    expect(ids(rules.putSection(start, trust(3)))).toEqual([ID(1), ID(2), ID(3)]);
  });

  it('places "সব প্রোডাক্ট" after the last row of products shown, wherever the rows move', () => {
    const rows = rules.sectionRows(design([row(1), trust(2), row(3), trust(4)]));
    expect(rows.map((each) => (each.kind === 'all' ? 'all' : each.section.id))).toEqual([
      ID(1),
      ID(2),
      ID(3),
      'all',
      ID(4),
    ]);
    // A hidden row doesn't count.
    const hidden = rules.sectionRows(design([row(1), trust(2), row(3, false)]));
    expect(hidden.map((each) => (each.kind === 'all' ? 'all' : each.section.id))).toEqual([
      ID(1),
      'all',
      ID(2),
      ID(3),
    ]);
  });

  it('names a section and says what it shows, "বন্ধ" when it is off', () => {
    const context = { design: design([]), categories: [] };
    expect(rules.wordsText(rules.sectionName(row(1)))).toBe('নতুন এসেছে');
    expect(rules.wordsText(rules.sectionName({ ...row(1), title: 'ঈদ' }))).toBe('ঈদ');
    expect(rules.wordsText(rules.sectionSummary(row(1), context))).toBe(
      'অটো: নতুন 4টি প্রোডাক্ট · গ্রিড',
    );
    expect(rules.wordsText(rules.sectionSummary(row(1, false), context))).toBe('বন্ধ');
    const bar: StorefrontSection = {
      id: ID(5),
      visible: true,
      kind: StorefrontSectionKind.Announcement,
      items: STARTING_ANNOUNCEMENT_ITEMS.map((item) =>
        item.kind === AnnouncementItemKind.Offers ? { ...item, visible: false } : item,
      ),
    };
    expect(rules.wordsText(rules.sectionSummary(bar, context))).toBe('2টি লাইন, দুটো করে ঘোরে');
  });

  it('says what publishing changes: added, switched, edited, removed, the order, the theme', () => {
    const live = design([row(1), trust(2), trust(3)]);
    const draft = {
      ...design([trust(3), { ...row(1), count: 8 as const }, trust(4)]),
      theme: StorefrontThemeKey.Fresh,
    };
    const words = rules.changesOf(live, draft, 'bn').map((change) => rules.wordsText(change.words));
    expect(words).toEqual([
      'থিম: রাজকীয় থেকে সতেজ',
      '“নতুন এসেছে” বদলেছে',
      '“ভরসার কারণ” যোগ হয়েছে',
      '“ভরসার কারণ” সরানো হয়েছে',
      'সেকশনের নতুন ক্রম',
    ]);
    expect(rules.changesOf(live, live, 'bn')).toEqual([]);
    const off = rules.toggleSection(live, ID(2));
    expect(rules.changesOf(live, off, 'bn').map((change) => rules.wordsText(change.words))).toEqual(
      ['“ভরসার কারণ” বন্ধ'],
    );
  });
});

describe('press-and-drag (F-24, G-37)', () => {
  const boxes = [
    { y: 0, height: 56 },
    { y: 56, height: 56 },
    { y: 112, height: 72 },
    { y: 184, height: 56 },
  ];

  it('lands a row where its middle has passed another middle', () => {
    expect(rules.dropIndex(boxes, 0, 10)).toBe(0);
    expect(rules.dropIndex(boxes, 0, 30)).toBe(0);
    expect(rules.dropIndex(boxes, 0, 60)).toBe(1);
    expect(rules.dropIndex(boxes, 0, 130)).toBe(2);
    expect(rules.dropIndex(boxes, 0, 500)).toBe(3);
    expect(rules.dropIndex(boxes, 3, -70)).toBe(2);
    expect(rules.dropIndex(boxes, 3, -500)).toBe(0);
    expect(rules.dropIndex(boxes, 1, 0)).toBe(1);
  });

  it('moves an item in a list, nothing past either end', () => {
    expect(rules.moved(['a', 'b', 'c'], 0, 2)).toEqual(['b', 'c', 'a']);
    expect(rules.moved(['a', 'b', 'c'], 2, 0)).toEqual(['c', 'a', 'b']);
    expect(rules.moved(['a', 'b', 'c'], 0, 5)).toEqual(['a', 'b', 'c']);
  });
});

function card(n: number, extra: Partial<StorefrontCard> = {}): StorefrontCard {
  return {
    productId: `p${String(n)}`,
    designId: null,
    name: `কার্ড ${String(n)}`,
    designName: null,
    designNumber: null,
    price: '1250',
    stockState: StockState.In,
    active: true,
    image: null,
    placed: true,
    shown: true,
    mode: null,
    ...extra,
  };
}

describe('the order of products (G-37)', () => {
  it('moves a shown card among the shown ones, the hidden keeping their places', () => {
    const order = [card(1), card(2, { shown: false }), card(3), card(4)];
    const after = rules.moveShown(order, {}, 0, 2);
    expect(after.map((each) => each.productId)).toEqual(['p2', 'p3', 'p4', 'p1']);
    expect(rules.orderInput(after, {}).cards.map((each) => each.productId)).toEqual([
      'p3',
      'p4',
      'p1',
    ]);
    expect(rules.moveToEnd(order, {}, 2, 'top').map((each) => each.productId)).toEqual([
      'p4',
      'p1',
      'p2',
      'p3',
    ]);
  });

  it('shows a product with designs by its way, and counts what moved', () => {
    const own = card(1, { mode: StorefrontCardMode.Designs });
    const design1 = card(1, { designId: 'd1', designNumber: 1 });
    const modes = { p1: StorefrontCardMode.Designs };
    expect(rules.isCardShown(own, modes)).toBe(false);
    expect(rules.isCardShown(design1, modes)).toBe(true);
    expect(rules.isCardShown(own, { p1: StorefrontCardMode.Compact })).toBe(true);
    expect(rules.isCardShown(design1, { p1: StorefrontCardMode.Compact })).toBe(false);
    expect(rules.isCompact(own)).toBe(true);
    const before = [card(2), card(3)];
    expect(rules.changesFrom(before, {}, [card(3), card(2)], {})).toBe(2);
    expect(rules.changesFrom(before, {}, before, {})).toBe(0);
  });

  it('tags a hidden card লুকানো and a sold out one স্টক শেষ', () => {
    expect(rules.cardTag(card(1, { active: false }))).toBe('plHidden');
    expect(rules.cardTag(card(1, { stockState: StockState.Out }))).toBe('plSoldOut');
    expect(rules.cardTag(card(1))).toBeNull();
  });
});

function domain(change: Partial<ShopDomain> = {}): ShopDomain {
  return {
    hostname: 'meghfashion.com',
    twin: 'www.meghfashion.com',
    state: 'pending',
    lost: false,
    twinActive: false,
    records: [{ type: 'A', name: '@', value: '169.40.116.71' }],
    twinRecords: [{ type: 'A', name: 'www', value: '169.40.116.71' }],
    addedAt: '2026-12-03T04:00:00.000Z',
    checkedAt: null,
    verifiedAt: null,
    ...change,
  };
}

describe('the own domain (F-30)', () => {
  it('offers a plan, the field, the records while it waits or failed, and only remove once settled', () => {
    expect(rules.domainStep({ allowed: false, domain: null }).kind).toBe('offer');
    expect(rules.domainStep({ allowed: true, domain: null }).kind).toBe('add');
    expect(rules.domainStep({ allowed: true, domain: domain() })).toEqual({
      kind: 'records',
      domain: domain(),
      lost: false,
    });
    expect(rules.domainStep({ allowed: true, domain: domain({ state: 'failed' }) }).kind).toBe(
      'records',
    );
    expect(rules.domainStep({ allowed: true, domain: domain({ state: 'active' }) }).kind).toBe(
      'settled',
    );
    expect(rules.domainStep({ allowed: false, domain: domain({ state: 'off' }) }).kind).toBe(
      'settled',
    );
  });

  it('says lost only while it waits again', () => {
    const lost = rules.domainStep({ allowed: true, domain: domain({ lost: true }) });
    expect(lost.kind === 'records' && lost.lost).toBe(true);
    const failed = rules.domainStep({
      allowed: true,
      domain: domain({ lost: true, state: 'failed' }),
    });
    expect(failed.kind === 'records' && failed.lost).toBe(false);
  });

  it('names the domain and its state on the storefront page', () => {
    const line = (view: DomainView): string => rules.wordsText(rules.domainLine(view));
    expect(line({ allowed: true, domain: null })).toBe('এখনো নেই · যেমন megh.com');
    expect(line({ allowed: true, domain: domain() })).toBe('meghfashion.com · রেকর্ডের অপেক্ষায়');
    expect(line({ allowed: true, domain: domain({ state: 'active' }) })).toBe(
      'meghfashion.com · চালু',
    );
    expect(line({ allowed: true, domain: domain({ state: 'failed' }) })).toBe(
      'meghfashion.com · ভেরিফাই করা যায়নি',
    );
  });

  it('says where an active domain leads from, and what a check found', () => {
    const address = 'megh.lytro.app';
    expect(rules.wordsText(rules.domainHint(domain({ state: 'active' }), address))).toBe(
      'meghfashion.com এখন আপনার শপের মূল ঠিকানা। megh.lytro.app খুললেও এখানে আসে।',
    );
    expect(
      rules.wordsText(rules.domainHint(domain({ state: 'active', twinActive: true }), address)),
    ).toContain('www.meghfashion.com');
    expect(rules.wordsText(rules.checkedLine({ allowed: true, domain: domain() }))).toBe(
      'এখনো পাওয়া যায়নি; প্রতি 10 মিনিটে চেক চলবে',
    );
    expect(
      rules.wordsText(rules.checkedLine({ allowed: true, domain: domain({ state: 'active' }) })),
    ).toBe('meghfashion.com চালু হয়েছে');
  });
});

describe('brand identity (F-26)', () => {
  it('tells the identity on, on the plan, off, on the trial, without the add-on, or lapsed', () => {
    expect(rules.brandState({ useBrand: true, allowed: true }, false, true)).toBe('on');
    expect(rules.brandState({ useBrand: true, allowed: true }, false, false)).toBe('plan');
    expect(rules.brandState({ useBrand: false, allowed: true }, false, true)).toBe('off');
    expect(rules.brandState({ useBrand: false, allowed: false }, true, false)).toBe('trial');
    expect(rules.brandState({ useBrand: false, allowed: false }, false, false)).toBe('noaddon');
    expect(rules.brandState({ useBrand: true, allowed: false }, false, false)).toBe('lapsed');
    expect(rules.brandIsOn('plan')).toBe(true);
    expect(rules.brandIsOn('lapsed')).toBe(false);
  });

  it('takes a colour as #rrggbb in lower case, or nothing', () => {
    expect(rules.colourOf('16213E')).toBe('#16213e');
    expect(rules.colourOf(' #0a5953 ')).toBe('#0a5953');
    expect(rules.colourOf('#12345')).toBeNull();
    expect(rules.colourOf('teal')).toBeNull();
  });

  it('leaves the headings-only pair out of the body text', () => {
    expect(rules.fontChoices('heading').some((pair) => pair.headingsOnly)).toBe(true);
    expect(rules.fontChoices('body').some((pair) => pair.headingsOnly)).toBe(false);
  });
});

describe("a section's sheet (F-25)", () => {
  it('holds an item until it has a photo, a headline and its button', () => {
    const draft = sections.newItemDraft('এখনই কিনুন');
    expect(sections.itemProblems(draft)).toEqual(['photo', 'headline']);
    expect(sections.itemOf(draft)).toBeNull();
    const ready = {
      ...draft,
      photo: { mediaId: ID(9), focusX: 50, focusY: 30 },
      headline: '  উৎসবের নতুন পোশাক ',
      kicker: ' ',
    };
    expect(sections.itemOf(ready)).toEqual({
      photo: { mediaId: ID(9), focusX: 50, focusY: 30 },
      kicker: null,
      headline: 'উৎসবের নতুন পোশাক',
      description: null,
      button: 'এখনই কিনুন',
      link: { kind: StorefrontLinkKind.JustIn },
    });
  });

  it('asks a hero of its own for a slide, a row for its category, offer or products', () => {
    const hero: StorefrontSection = {
      id: ID(1),
      visible: true,
      kind: StorefrontSectionKind.Hero,
      fill: StorefrontFill.Own,
      source: ProductRowSource.OnSale,
      design: null,
      slides: [],
      tiles: [...STARTING_HERO_TILES],
    };
    expect(sections.sectionProblems(hero).map((words) => words.key)).toEqual(['ssNeedSlide']);
    const products = row(2);
    const category = sections.withSource(products, ProductRowSource.Category, {
      categoryId: null,
      productIds: [],
    });
    expect(sections.sectionProblems(category).map((words) => words.key)).toEqual([
      'ssNeedCategory',
    ]);
    const picked = sections.withSource(products, ProductRowSource.Picked, {
      categoryId: 'c1',
      productIds: [ID(5)],
    });
    expect(picked.categoryId).toBeNull();
    expect(picked.productIds).toEqual([ID(5)]);
    expect(sections.sectionProblems(picked)).toEqual([]);
  });
});

describe('Facebook ও Meta (F-18…F-21)', () => {
  const connection = (change: Partial<MetaConnectionView> = {}): MetaConnectionView => ({
    status: 'active',
    steps: { pixel: 'done', feed: 'done', link: 'done', page: 'done' },
    pageId: '1',
    pageName: 'মেঘ ফ্যাশন',
    pagePictureUrl: null,
    businessId: null,
    pixelId: '123456',
    catalogId: '9',
    scopes: [],
    endedReason: null,
    connectedAt: null,
    lastCheckedAt: null,
    ...change,
  });

  it('shows the manual page while connect is not offered, as the web does with Meta locked', () => {
    expect(meta.metaStep(null).kind).toBe('manual');
    expect(
      meta.metaStep({ available: false, unavailable: 'off', connection: null, manualPixelId: null })
        .kind,
    ).toBe('manual');
    expect(
      meta.metaStep({ available: true, unavailable: null, connection: null, manualPixelId: '1' })
        .kind,
    ).toBe('connect');
  });

  it('shows the steps while it sets up, and the connection once active or ended', () => {
    const page = (view: MetaConnectionView) => ({
      available: false,
      unavailable: 'off' as const,
      connection: view,
      manualPixelId: null,
    });
    const setting = meta.metaStep(
      page(
        connection({
          status: 'setting_up',
          steps: { pixel: 'done', feed: 'failed', link: 'pending', page: 'pending' },
        }),
      ),
    );
    expect(setting.kind === 'setting-up' && setting.failed).toBe(true);
    expect(meta.metaStep(page(connection())).kind).toBe('connected');
    const ended = meta.metaStep(page(connection({ status: 'ended' })));
    expect(ended.kind === 'connected' && ended.ended).toBe(true);
    expect(meta.connectedRows(connection({ status: 'ended' })).map((each) => each.state)).toEqual([
      'ok',
      'off',
      'ok',
      'off',
    ]);
  });

  it('sends a new token only when one is typed, and the pixel as digits', () => {
    expect(meta.trackingInput('1234 ', '')).toEqual({ metaPixelId: '1234' });
    expect(meta.trackingInput('', ' EAAG1 ')).toEqual({
      metaPixelId: null,
      conversionsApiToken: 'EAAG1',
    });
    expect(meta.pixelDigits('12-34 56')).toBe('123456');
  });
});

describe('E2 links', () => {
  it('opens the storefront, its pages, the brand and Meta natively', () => {
    expect(routeOf('megh', '/megh/settings/storefront')).toEqual({ screen: 'Storefront' });
    expect(routeOf('megh', '/megh/settings/storefront/design')).toEqual({
      screen: 'StorefrontDesign',
    });
    expect(routeOf('megh', '/megh/settings/storefront/design/themes')).toEqual({
      screen: 'StorefrontThemes',
    });
    expect(routeOf('megh', '/megh/settings/storefront/design/products')).toEqual({
      screen: 'StorefrontProductOrder',
    });
    expect(routeOf('megh', '/megh/settings/storefront/domain')).toEqual({
      screen: 'StorefrontDomain',
    });
    expect(routeOf('megh', '/megh/settings/brand')).toEqual({ screen: 'Brand' });
    expect(routeOf('megh', '/megh/settings/meta')).toEqual({ screen: 'Meta' });
  });

  it("keeps the dashboard's logo-and-icon page, and Meta's return with its code", () => {
    expect(routeOf('megh', '/megh/settings/storefront/design/brand')).toEqual({
      screen: 'Web',
      path: '/megh/settings/storefront/design/brand',
    });
    expect(routeOf('megh', '/megh/settings/meta?fbcode=x&fbstate=y').screen).toBe('Web');
  });
});

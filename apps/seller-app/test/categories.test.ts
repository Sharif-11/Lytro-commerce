import { describe, expect, it, vi } from 'vitest';

// The words read the app's language from i18n.ts, which reaches Expo's storage; the tests read Bangla unless told.
const language = { now: 'bn' as 'bn' | 'en' };
vi.mock('../src/i18n', () => ({ currentLanguage: () => language.now }));

const rules = await import('../src/categories/rules');
type Category = import('../src/categories/model').Category;
type Attribute = import('../src/categories/model').Attribute;
type AttributeOption = import('../src/categories/model').AttributeOption;

function category(
  id: string,
  parentId: string | null,
  sortOrder: number,
  change: Partial<Category> = {},
): Category {
  return {
    id,
    parentId,
    name: id,
    slug: id,
    depth: 1,
    sortOrder,
    visible: true,
    productCount: 0,
    suggestedAttributeIds: [],
    behavesLike: null,
    image: null,
    sizeChart: null,
    sizeChartImage: null,
    ...change,
  };
}

function option(id: string, change: Partial<AttributeOption> = {}): AttributeOption {
  return {
    id,
    value: id,
    scope: 'shop',
    retired: false,
    swatchColor: null,
    swatchImage: null,
    ...change,
  };
}

function attribute(change: Partial<Attribute> = {}): Attribute {
  return {
    id: 'a1',
    name: 'সাইজ',
    dataType: 'enum_single',
    unitKind: null,
    scope: 'shop',
    retired: false,
    options: [],
    ...change,
  };
}

/** শাড়ি > (জামদানি > তাঁত), কুর্তি, শার্ট — sort orders out of the list's order on purpose. */
const TREE: Category[] = [
  category('shirt', null, 2),
  category('saree', null, 0),
  category('kurti', null, 1),
  category('tant', 'jamdani', 0),
  category('jamdani', 'saree', 0),
];

describe('the tree', () => {
  it('reads each category under its parent, siblings by their order then by name', () => {
    expect(rules.treeOrder(TREE).map((row) => [row.category.id, row.depth])).toEqual([
      ['saree', 1],
      ['jamdani', 2],
      ['tant', 3],
      ['kurti', 1],
      ['shirt', 1],
    ]);
    const tied = [category('b', null, 0), category('A', null, 0)];
    expect(rules.treeOrder(tied).map((row) => row.category.id)).toEqual(['A', 'b']);
  });

  it('puts one whose parent is gone at the top', () => {
    expect(rules.treeOrder([category('lost', 'nowhere', 0)])[0]?.depth).toBe(1);
  });

  it('knows a subtree, its height and where a category sits now', () => {
    expect([...rules.subtreeOf(TREE, 'saree')].sort()).toEqual(['jamdani', 'saree', 'tant']);
    expect(rules.heightOf(TREE, 'saree')).toBe(3);
    expect(rules.heightOf(TREE, 'shirt')).toBe(1);
    expect(rules.placeOf(TREE, 'kurti')).toEqual({ parentId: null, afterId: 'saree' });
    expect(rules.placeOf(TREE, 'saree')).toEqual({ parentId: null, afterId: null });
  });

  it('refuses a move inside itself or past four levels, never to the top', () => {
    expect(rules.refusalOf(TREE, 'saree', 'tant')).toBe('self');
    expect(rules.refusalOf(TREE, 'saree', null)).toBeNull();
    // শাড়ি spans 3 levels; under কুর্তি (level 1) it reaches 4: allowed.
    expect(rules.refusalOf(TREE, 'saree', 'kurti')).toBeNull();
    // Under তাঁত (level 3) কুর্তি would sit at 4: allowed; শাড়ি's three levels would reach 6.
    expect(rules.refusalOf(TREE, 'kurti', 'tant')).toBeNull();
    const deep = [...TREE, category('four', 'tant', 0)];
    expect(rules.refusalOf(deep, 'kurti', 'four')).toBe('deep');
  });

  it('moves one step up or down among its siblings, nothing past either end', () => {
    expect(rules.stepPlace(TREE, 'kurti', -1)).toEqual({ parentId: null, afterId: null });
    expect(rules.stepPlace(TREE, 'kurti', 1)).toEqual({ parentId: null, afterId: 'shirt' });
    expect(rules.stepPlace(TREE, 'saree', -1)).toBeNull();
    expect(rules.stepPlace(TREE, 'shirt', 1)).toBeNull();
  });

  it("offers the web's phone menu, leaving out what can't be done", () => {
    expect(rules.menuActions(TREE, 'saree')).toEqual([
      'edit',
      'sub',
      'moveTo',
      'down',
      'visibility',
      'delete',
    ]);
    expect(rules.menuActions(TREE, 'kurti')).toContain('up');
    const deep = [...TREE, category('four', 'tant', 0)];
    expect(rules.menuActions(deep, 'four')).not.toContain('sub');
  });

  it('names Move to…’s places: where it is now, the positions and the place they make', () => {
    expect(rules.startOfMove(TREE, 'kurti')).toEqual({
      parentId: null,
      position: 'after:saree',
    });
    expect(rules.startOfMove(TREE, 'shirt')).toEqual({ parentId: null, position: 'last' });
    expect(rules.startOfMove(TREE, 'saree')).toEqual({ parentId: null, position: 'first' });
    expect(rules.startOfMove(TREE, 'tant')).toEqual({ parentId: 'jamdani', position: 'last' });
    expect(rules.positionsUnder(TREE, 'shirt', null).map((each) => each.label)).toEqual([
      'সবার আগে',
      'saree-এর পরে',
      'সবার শেষে',
    ]);
    expect(rules.placeAt(TREE, 'shirt', null, 'first')).toEqual({ parentId: null, afterId: null });
    expect(rules.placeAt(TREE, 'shirt', null, 'last')).toEqual({
      parentId: null,
      afterId: 'kurti',
    });
    expect(rules.placeAt(TREE, 'shirt', 'saree', 'last')).toEqual({
      parentId: 'saree',
      afterId: 'jamdani',
    });
    expect(rules.placeAt(TREE, 'shirt', 'saree', 'after:jamdani').afterId).toBe('jamdani');
    expect(rules.isSamePlace(TREE, 'kurti', { parentId: null, afterId: 'saree' })).toBe(true);
  });

  it('says where a move went: inside another parent, or just moved', () => {
    const shirt = TREE[0] as Category;
    expect(
      rules.movedText(
        TREE,
        shirt,
        { parentId: null, afterId: 'kurti' },
        {
          parentId: 'saree',
          afterId: null,
        },
      ),
    ).toBe('shirt এখন saree-এর ভেতরে');
    expect(
      rules.movedText(
        TREE,
        shirt,
        { parentId: null, afterId: 'kurti' },
        {
          parentId: null,
          afterId: null,
        },
      ),
    ).toBe('shirt সরানো হয়েছে');
  });

  it('greys the parents that cannot take a category, with why', () => {
    const choices = rules.parentChoices(TREE, 'saree');
    expect(choices.find((each) => each.category.id === 'tant')?.why).toBe(
      'নিজের ভেতরে রাখা যায় না',
    );
    expect(choices.find((each) => each.category.id === 'kurti')?.why).toBeNull();
    const deep = [...TREE, category('four', 'tant', 0)];
    expect(
      rules.parentChoices(deep, 'kurti').find((each) => each.category.id === 'four')?.why,
    ).toBe('এখানে নিলে চার লেভেলের বেশি হয়');
    // A new category sits anywhere but under a fourth level.
    expect(rules.parentChoices(deep, null).find((each) => each.category.id === 'four')?.why).toBe(
      'এখানে নিলে চার লেভেলের বেশি হয়',
    );
  });
});

describe("a category's sheet", () => {
  it('starts a new one at the top or under its parent, and an edit from the category', () => {
    expect(rules.draftFor({ kind: 'new', parentId: null })).toEqual(rules.NO_CATEGORY);
    expect(rules.draftFor({ kind: 'new', parentId: 'saree' }).parentId).toBe('saree');
    const saree = category('saree', null, 0, {
      behavesLike: 'fashion',
      image: { id: 'm1', urls: { main: 'm', thumbnail: 't' } },
    });
    expect(rules.draftFor({ kind: 'edit', category: saree })).toEqual({
      name: 'saree',
      parentId: null,
      visible: true,
      behavesLike: 'fashion',
      imageId: 'm1',
    });
    expect(rules.sheetTitle({ kind: 'new', parentId: null })).toBe('নতুন ক্যাটাগরি');
    expect(rules.sheetTitle({ kind: 'new', parentId: 'saree' })).toBe('সাব-ক্যাটাগরি যোগ');
    expect(rules.sheetTitle({ kind: 'edit', category: saree })).toBe('ক্যাটাগরি');
  });

  it('needs a name once Save is tried', () => {
    expect(rules.nameProblem({ ...rules.NO_CATEGORY, name: '  ' }, false)).toBeUndefined();
    expect(rules.nameProblem({ ...rules.NO_CATEGORY, name: '  ' }, true)).toBe('নাম লাগবে');
    expect(rules.nameProblem({ ...rules.NO_CATEGORY, name: 'শার্ট' }, true)).toBeUndefined();
  });

  it('sends only what changed, the name trimmed', () => {
    const before = rules.fieldsOf(category('saree', null, 0));
    expect(rules.changedFields(before, { ...before, name: ' saree ' })).toEqual({});
    expect(rules.changedFields(before, { ...before, name: 'শাড়ি ', visible: false })).toEqual({
      name: 'শাড়ি',
      visible: false,
    });
    expect(rules.changedFields(before, { ...before, imageId: 'm2', parentId: 'kurti' })).toEqual({
      imageId: 'm2',
      parentId: 'kurti',
    });
  });

  it('ticks and unticks suggested attributes, the order kept', () => {
    expect(rules.toggled(['a', 'b'], 'c')).toEqual(['a', 'b', 'c']);
    expect(rules.toggled(['a', 'b', 'c'], 'b')).toEqual(['a', 'c']);
  });

  it("adds the shop type's suggested categories one body each", () => {
    expect(rules.seedBodies(['শাড়ি', 'কুর্তি'])).toEqual([
      { ...rules.NO_CATEGORY, name: 'শাড়ি' },
      { ...rules.NO_CATEGORY, name: 'কুর্তি' },
    ]);
    const presets = [{ key: 'fashion', labelBn: 'পোশাক', labelEn: 'Fashion' }];
    expect(rules.typeName(presets, 'fashion', 'bn')).toBe('পোশাক');
    expect(rules.typeName(presets, 'fashion', 'en')).toBe('Fashion');
    expect(rules.typeName(presets, 'books', 'bn')).toBe('books');
  });

  it('keeps a chart only with something in it, trimmed, and names its size', () => {
    const table = {
      mode: 'table' as const,
      rows: [
        ['', 'বুক'],
        ['M', '38'],
        ['', ''],
      ],
      image: null,
    };
    expect(rules.hasChart(table)).toBe(true);
    expect(rules.chartBody(table, true)).toEqual({
      rows: [
        ['', 'বুক'],
        ['M', '38'],
      ],
    });
    expect(rules.chartBody(table, false)).toBeNull();
    expect(
      rules.chartBody({ mode: 'table', rows: rules.BLANK_CHART, image: null }, true),
    ).toBeNull();
    const picture = {
      mode: 'picture' as const,
      rows: rules.BLANK_CHART,
      image: { id: 'c1', urls: { main: 'm', thumbnail: 't' } },
    };
    expect(rules.chartBody(picture, true)).toEqual({ imageId: 'c1' });
    expect(rules.chartLine(table, false)).toBe('চার্ট নেই');
    expect(rules.chartLine(picture, true)).toBe('ছবি');
    expect(
      rules.chartLine(
        {
          ...table,
          rows: [
            ['', 'a', 'b'],
            ['S', '', ''],
            ['M', '', ''],
          ],
        },
        true,
      ),
    ).toBe('2 সারি × 2 কলাম');
    const saved = category('s', null, 0, {
      sizeChart: [
        ['', 'বুক'],
        ['M', '38'],
      ],
    });
    expect(rules.chartOfCategory(saved).rows).toEqual([
      ['', 'বুক'],
      ['M', '38'],
    ]);
    expect(
      rules.canGrow(
        Array.from({ length: 15 }, () => ['']),
        'row',
      ),
    ).toBe(false);
    expect(rules.canGrow([Array.from({ length: 10 }, () => '')], 'column')).toBe(false);
    expect(rules.canGrow([['', '']], 'row')).toBe(true);
  });
});

describe('the count lines and the delete dialog', () => {
  it('counts products, singular only in English', () => {
    expect(rules.productsLine(8)).toBe('8টি প্রোডাক্ট');
    expect(rules.productsLine(1)).toBe('1টি প্রোডাক্ট');
    language.now = 'en';
    expect(rules.productsLine(1)).toBe('1 product');
    expect(rules.productsLine(0)).toBe('0 products');
    language.now = 'bn';
  });

  it('refuses while sub-categories hold it, moves products, or simply deletes', () => {
    const saree = category('saree', null, 0, { name: 'শাড়ি', productCount: 8 });
    expect(rules.subCount(TREE, 'saree')).toBe(1);
    const children = rules.deleteView(saree, 1);
    expect(children.kind).toBe('children');
    expect(children.title).toBe('"শাড়ি" এখন ডিলিট করা যাচ্ছে না');
    expect(children.body).toBe('1টি সাব-ক্যাটাগরি আছে। আগে সেটা অন্য জায়গায় নিন বা ডিলিট করুন।');
    expect(children.button).toBeNull();
    expect(rules.deleteView(saree, 2).body).toContain('সেগুলো');
    const products = rules.deleteView(saree, 0);
    expect(products.kind).toBe('products');
    expect(products.body).toBe(
      '8টি প্রোডাক্ট আছে। ডিলিট করলে সেগুলো "ক্যাটাগরি ছাড়া"-তে যাবে; কিছু ডিলিট হবে না।',
    );
    expect(products.button).toBe('প্রোডাক্ট সরিয়ে ডিলিট করুন');
    const empty = rules.deleteView({ ...saree, productCount: 0 }, 0);
    expect([empty.kind, empty.body, empty.button]).toEqual([
      'empty',
      'এতে কিছু নেই।',
      'ডিলিট করুন',
    ]);
    expect(rules.deletedText(saree)).toBe('"শাড়ি" ডিলিট হয়েছে · 8টি প্রোডাক্ট ক্যাটাগরি ছাড়া');
    expect(rules.deletedText({ ...saree, productCount: 0 })).toBe('"শাড়ি" ডিলিট হয়েছে');
  });
});

describe('the attributes', () => {
  it('names each type, a number with what it measures', () => {
    expect(rules.typeLabel({ dataType: 'enum_single', unitKind: null })).toBe('অপশন');
    expect(rules.typeLabel({ dataType: 'enum_multi', unitKind: null })).toBe('একাধিক অপশন');
    expect(rules.typeLabel({ dataType: 'number_with_unit', unitKind: 'weight' })).toBe(
      'সংখ্যা (kg)',
    );
    expect(rules.typeLabel({ dataType: 'number_with_unit', unitKind: null })).toBe('সংখ্যা');
    expect(rules.typeLabel({ dataType: 'boolean', unitKind: null })).toBe('হ্যাঁ/না');
    expect(rules.takesOptions('enum_multi')).toBe(true);
    expect(rules.takesOptions('text')).toBe(false);
  });

  it('counts only the options offered on its row', () => {
    const size = attribute({
      options: [option('S'), option('M'), option('XS', { retired: true })],
    });
    expect(rules.kindLine(size)).toBe('অপশন · 2টি অপশন');
    expect(rules.kindLine(attribute({ options: [] }))).toBe('অপশন');
    expect(rules.kindLine(attribute({ dataType: 'text', options: [option('x')] }))).toBe('লেখা');
  });

  it("lists the live ones by name, and only the shop's own retired", () => {
    const all = [
      attribute({ id: 'size', name: 'সাইজ' }),
      attribute({ id: 'fit', name: 'ফিট', retired: true }),
      attribute({ id: 'lib', name: 'ফ্যাব্রিক', scope: 'platform', retired: true }),
    ];
    const lists = rules.attributeLists(all, '');
    expect(lists.live.map((each) => each.id)).toEqual(['size']);
    expect(lists.retired.map((each) => each.id)).toEqual(['fit']);
    expect(rules.attributeLists(all, ' ফি ').retired.map((each) => each.id)).toEqual(['fit']);
    const options = rules.optionLists(
      attribute({
        options: [
          option('S'),
          option('old', { retired: true }),
          option('lib', { retired: true, scope: 'platform' }),
        ],
      }),
    );
    expect(options.live.map((each) => each.id)).toEqual(['S']);
    expect(options.retired.map((each) => each.id)).toEqual(['old']);
  });

  it('sends a new attribute with what a number measures, a weight unless chosen', () => {
    expect(rules.attributeBody({ name: ' ফিট ', dataType: 'enum_single', unitKind: null })).toEqual(
      {
        name: 'ফিট',
        dataType: 'enum_single',
      },
    );
    expect(
      rules.attributeBody({ name: 'ওজন', dataType: 'number_with_unit', unitKind: null }),
    ).toEqual({ name: 'ওজন', dataType: 'number_with_unit', unitKind: 'weight' });
    expect(
      rules.attributeBody({ name: 'আয়তন', dataType: 'number_with_unit', unitKind: 'volume' })
        .unitKind,
    ).toBe('volume');
    const number = rules.withType(rules.BLANK_ATTRIBUTE, 'number_with_unit');
    expect(number.unitKind).toBe('weight');
    expect(rules.withType({ ...number, unitKind: 'count' }, 'number_with_unit').unitKind).toBe(
      'count',
    );
    expect(rules.withType(number, 'text').unitKind).toBeNull();
  });

  it('sends only what changed on an option, a new picture over a colour', () => {
    const red = option('লাল', { swatchColor: '#C8323B' });
    const same = rules.optionDraftOf(red);
    expect(rules.optionChange(red, same)).toEqual({});
    expect(rules.optionChange(red, { ...same, value: ' মেরুন ' })).toEqual({ value: 'মেরুন' });
    expect(rules.optionChange(red, { ...same, swatchColor: '#1D4ED8' })).toEqual({
      swatchColor: '#1D4ED8',
    });
    expect(rules.optionChange(red, { ...same, swatchColor: null })).toEqual({ swatchColor: null });
    const picture = { id: 'p1', urls: { main: 'm', thumbnail: 't' } };
    expect(
      rules.optionChange(red, {
        ...same,
        swatchColor: null,
        swatchImage: picture,
        swatchImageId: 'p1',
      }),
    ).toEqual({ swatchImageId: 'p1' });
    const pictured = option('ছবি', { swatchImage: picture });
    expect(
      rules.optionChange(pictured, { ...rules.optionDraftOf(pictured), swatchImage: null }),
    ).toEqual({ swatchColor: null });
    expect(rules.sameColour('#c8323b', '#C8323B')).toBe(true);
    expect(rules.sameColour(null, '#C8323B')).toBe(false);
  });
});

describe('the option sets', () => {
  it('inserts a typed option once, trimmed, up to the limit', () => {
    expect(rules.insertOption(['S'], ' M ')).toEqual(['S', 'M']);
    expect(rules.insertOption(['S'], 's')).toEqual(['S']);
    expect(rules.insertOption(['S'], '  ')).toEqual(['S']);
    const full = Array.from({ length: 50 }, (_, index) => String(index));
    expect(rules.insertOption(full, 'new')).toHaveLength(50);
  });

  it('needs a name and an option before it saves', () => {
    expect(rules.setProblems('', [])).toEqual({
      name: 'নাম লাগবে',
      options: 'অন্তত একটা অপশন দিন',
    });
    expect(rules.setProblems('বাচ্চাদের সাইজ', ['2-3'])).toEqual({});
    expect(rules.setLine(['S', 'M', 'L'])).toBe('S · M · L');
  });
});

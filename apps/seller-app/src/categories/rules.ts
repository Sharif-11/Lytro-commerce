import {
  CATEGORY_MAX_DEPTH,
  OPTION_SET_MAX_OPTIONS,
  SIZE_CHART_MAX_COLUMNS,
  SIZE_CHART_MAX_ROWS,
} from '@lytronix/validators/common';
import type {
  Attribute,
  AttributeDataType,
  AttributeDraft,
  AttributeOption,
  Category,
  CategoryChartBody,
  CategoryFields,
  CategoryPlace,
  ImageView,
  OptionChange,
  ShopPreset,
} from './model';
import { kw } from './words';

/**
 * F-29's rules, as the web's (apps/dashboard/src/lib/category-tree.ts; views/categories, views/attributes): the tree's
 * order, where a category may move and the place a move names, what a sheet sends, the delete dialog's three cases,
 * the attributes' lines and bodies, and the option sets'.
 */

// ---------------------------------------------------------------- the tree

/** A category with what places it in the tree. */
export interface TreeNode {
  id: string;
  parentId: string | null;
  name: string;
  sortOrder: number;
}

/** One row of the tree as the list shows it: the category, and how deep it sits (1 at the top). */
export interface TreeRow<C extends TreeNode> {
  category: C;
  depth: number;
}

/**
 * ATR-07: each category under its parent, siblings in the shop's own order then by name, as `GET /categories` sorts them
 * within a level. One whose parent is not in the list sits at the top.
 */
export function treeOrder<C extends TreeNode>(categories: readonly C[]): TreeRow<C>[] {
  const ids = new Set(categories.map((each) => each.id));
  const children = new Map<string | null, C[]>();
  for (const category of categories) {
    const parent =
      category.parentId !== null && ids.has(category.parentId) ? category.parentId : null;
    children.set(parent, [...(children.get(parent) ?? []), category]);
  }
  const rows: TreeRow<C>[] = [];
  const visit = (parent: string | null, depth: number): void => {
    const siblings = [...(children.get(parent) ?? [])].sort(
      (a, b) =>
        a.sortOrder - b.sortOrder || a.name.toLowerCase().localeCompare(b.name.toLowerCase()),
    );
    for (const category of siblings) {
      rows.push({ category, depth });
      visit(category.id, depth + 1);
    }
  };
  visit(null, 1);
  return rows;
}

/** A category and everything under it: where it cannot be moved to (PRD-03). */
export function subtreeOf(categories: readonly TreeNode[], id: string): Set<string> {
  const inside = new Set([id]);
  for (const { category } of treeOrder(categories)) {
    if (category.parentId !== null && inside.has(category.parentId)) inside.add(category.id);
  }
  return inside;
}

/** How many levels a category's subtree spans, itself included. */
export function heightOf(categories: readonly TreeNode[], id: string): number {
  const rows = treeOrder(categories);
  const inside = subtreeOf(categories, id);
  const own = rows.find((row) => row.category.id === id)?.depth ?? 1;
  return Math.max(
    1,
    ...rows.filter((row) => inside.has(row.category.id)).map((row) => row.depth - own + 1),
  );
}

/** How deep a category sits (1 at the top). */
export function depthOf(categories: readonly TreeNode[], id: string): number {
  return treeOrder(categories).find((row) => row.category.id === id)?.depth ?? 1;
}

/** A category's siblings in the tree's order, itself among them (Move up and Move down). */
export function siblingsOf<C extends TreeNode>(categories: readonly C[], id: string): C[] {
  const parentId = categories.find((each) => each.id === id)?.parentId ?? null;
  return treeOrder(categories)
    .map((row) => row.category)
    .filter((each) => each.parentId === parentId);
}

/** Where a category sits now: the place a move takes it back to (Undo). */
export function placeOf(categories: readonly TreeNode[], id: string): CategoryPlace {
  const siblings = siblingsOf(categories, id);
  const at = siblings.findIndex((each) => each.id === id);
  return {
    parentId: categories.find((each) => each.id === id)?.parentId ?? null,
    afterId: siblings[at - 1]?.id ?? null,
  };
}

/** Whether a place is the one the category already has, so moving there changes nothing. */
export function isSamePlace(
  categories: readonly TreeNode[],
  id: string,
  place: CategoryPlace,
): boolean {
  const now = placeOf(categories, id);
  return now.parentId === place.parentId && now.afterId === place.afterId;
}

/** Why a category can't go under a parent: inside itself or one of its own, or past four levels. */
export type MoveRefusal = 'self' | 'deep';

/** PRD-03, D8-72: why a category can't go under `parentId`, as the server refuses it; null when it can. */
export function refusalOf(
  categories: readonly TreeNode[],
  id: string,
  parentId: string | null,
): MoveRefusal | null {
  if (parentId === null) return null;
  if (subtreeOf(categories, id).has(parentId)) return 'self';
  return depthOf(categories, parentId) + heightOf(categories, id) > CATEGORY_MAX_DEPTH
    ? 'deep'
    : null;
}

/** Move up (-1) or Move down (1) among its siblings; null at either end. */
export function stepPlace(
  categories: readonly TreeNode[],
  id: string,
  step: -1 | 1,
): CategoryPlace | null {
  const siblings = siblingsOf(categories, id);
  const at = siblings.findIndex((each) => each.id === id);
  const to = at + step;
  if (at < 0 || to < 0 || to >= siblings.length) return null;
  const rest = siblings.filter((each) => each.id !== id);
  return { parentId: siblings[at]?.parentId ?? null, afterId: rest[to - 1]?.id ?? null };
}

// ---------------------------------------------------------------- the ⋯ menu and Move to…

/** What a category's ⋯ menu can do. */
export type MenuAction = 'edit' | 'sub' | 'moveTo' | 'up' | 'down' | 'visibility' | 'delete';

/**
 * The web's phone menu (Part 39's `p88-cat-menu`), in its order, leaving out what can't be done: a fourth level has no
 * sub-category, the first sibling no Move up, the last no Move down.
 */
export function menuActions(categories: readonly TreeNode[], id: string): MenuAction[] {
  const siblings = siblingsOf(categories, id);
  const first = siblings[0]?.id === id;
  const last = siblings.at(-1)?.id === id;
  const canAddSub = depthOf(categories, id) < CATEGORY_MAX_DEPTH;
  return (
    [
      ['edit', true],
      ['sub', canAddSub],
      ['moveTo', true],
      ['up', !first],
      ['down', !last],
      ['visibility', true],
      ['delete', true],
    ] as const
  )
    .filter(([, shown]) => shown)
    .map(([action]) => action);
}

/** Where in the chosen parent's list (Move to…): first, last, or after one of its sub-categories. */
export type Position = 'first' | 'last' | `after:${string}`;

/** A parent's sub-categories in the tree's order, leaving out the one being moved. */
export function childrenUnder<C extends TreeNode>(
  categories: readonly C[],
  parentId: string | null,
  leaving: string,
): C[] {
  return treeOrder(categories)
    .map((row) => row.category)
    .filter((each) => each.parentId === parentId && each.id !== leaving);
}

/** Move to…'s start: the parent it has, and where among that parent's others it sits. */
export function startOfMove(
  categories: readonly TreeNode[],
  id: string,
): { parentId: string | null; position: Position } {
  const now = placeOf(categories, id);
  const siblings = childrenUnder(categories, now.parentId, id);
  if (now.afterId === null)
    return { parentId: now.parentId, position: siblings.length === 0 ? 'last' : 'first' };
  return {
    parentId: now.parentId,
    position: siblings.at(-1)?.id === now.afterId ? 'last' : `after:${now.afterId}`,
  };
}

/** Where in the list, as the web's select offers it: first, after each but the last, last. */
export function positionsUnder(
  categories: readonly TreeNode[],
  id: string,
  parentId: string | null,
): { key: Position; label: string }[] {
  const siblings = childrenUnder(categories, parentId, id);
  return [
    { key: 'first', label: kw('first') },
    ...siblings.slice(0, -1).map((each) => ({
      key: `after:${each.id}` as Position,
      label: kw('after', { name: each.name }),
    })),
    { key: 'last', label: kw('last') },
  ];
}

/** The place Move to… names: under `parentId`, at `position`. */
export function placeAt(
  categories: readonly TreeNode[],
  id: string,
  parentId: string | null,
  position: Position,
): CategoryPlace {
  const siblings = childrenUnder(categories, parentId, id);
  return {
    parentId,
    afterId:
      position === 'first'
        ? null
        : position === 'last'
          ? (siblings.at(-1)?.id ?? null)
          : position.slice('after:'.length),
  };
}

/** A move's toast: where it went (inside another parent), or that it moved. */
export function movedText(
  categories: readonly TreeNode[],
  moved: TreeNode,
  from: CategoryPlace,
  place: CategoryPlace,
): string {
  const parent = categories.find((each) => each.id === place.parentId);
  return parent && place.parentId !== from.parentId
    ? kw('moved', { c: moved.name, p: parent.name })
    : kw('movedHere', { c: moved.name });
}

/** Where it sits (the parent step): each category, indented, with why it can't take this one. */
export function parentChoices<C extends TreeNode>(
  categories: readonly C[],
  self: string | null,
): { category: C; depth: number; why: string | null }[] {
  const inside = self ? subtreeOf(categories, self) : new Set<string>();
  const height = self ? heightOf(categories, self) : 1;
  return treeOrder(categories).map(({ category, depth }) => ({
    category,
    depth,
    why: inside.has(category.id)
      ? kw('catInsideSelf')
      : depth + height > CATEGORY_MAX_DEPTH
        ? kw('catTooDeep')
        : null,
  }));
}

// ---------------------------------------------------------------- a category's sheet

/** A new category's fields before anything is typed: at the top, shown, following the shop's type. */
export const NO_CATEGORY: CategoryFields = {
  name: '',
  parentId: null,
  visible: true,
  behavesLike: null,
  imageId: null,
};

/** What the sheet is open on: a new category (at the top, or under one), or one to edit. */
export type SheetFor =
  { kind: 'new'; parentId: string | null } | { kind: 'edit'; category: Category };

export function fieldsOf(category: Category): CategoryFields {
  return {
    name: category.name,
    parentId: category.parentId,
    visible: category.visible,
    behavesLike: category.behavesLike,
    imageId: category.image?.id ?? null,
  };
}

/** The sheet's first draft. */
export function draftFor(of: SheetFor): CategoryFields {
  return of.kind === 'edit' ? fieldsOf(of.category) : { ...NO_CATEGORY, parentId: of.parentId };
}

/** The name's problem once Save was tried: none, or that one is needed. */
export function nameProblem(draft: CategoryFields, tried: boolean): string | undefined {
  return tried && draft.name.trim() === '' ? kw('errName') : undefined;
}

/** What Save sends for an existing category: only what changed, the name trimmed. */
export function changedFields(
  before: CategoryFields,
  draft: CategoryFields,
): Partial<CategoryFields> {
  const next: CategoryFields = { ...draft, name: draft.name.trim() };
  const changed: Partial<CategoryFields> = {};
  for (const key of Object.keys(next) as (keyof CategoryFields)[]) {
    if (before[key] !== next[key]) Object.assign(changed, { [key]: next[key] });
  }
  return changed;
}

/** The sheet's title: a category's own, Add a sub-category, or New category. */
export function sheetTitle(of: SheetFor): string {
  if (of.kind === 'edit') return kw('catEdit');
  return of.parentId ? kw('catSub') : kw('catNew');
}

/** ATR-02: an attribute ticked or unticked in the suggestions, the order kept. */
export function toggled(ids: readonly string[], id: string): string[] {
  return ids.includes(id) ? ids.filter((each) => each !== id) : [...ids, id];
}

/** A shop type's name in the app's language; its key when the server doesn't know it. */
export function typeName(
  presets: readonly ShopPreset[],
  key: string,
  language: 'bn' | 'en',
): string {
  const preset = presets.find((each) => each.key === key);
  if (!preset) return key;
  return language === 'bn' ? preset.labelBn : preset.labelEn;
}

/** Suggested categories added in one tap (the empty page): one body each, in the preset's order. */
export function seedBodies(names: readonly string[]): CategoryFields[] {
  return names.map((name) => ({ ...NO_CATEGORY, name }));
}

// ---------------------------------------------------------------- its chart (PRD-17)

export const BLANK_CHART: string[][] = [
  ['', ''],
  ['', ''],
];

/** A category's own chart as the chart screen edits it: a table, or a picture of the shop's. */
export interface ChartForm {
  mode: 'table' | 'picture';
  rows: string[][];
  image: ImageView | null;
}

export function chartOfCategory(category: Category | null): ChartForm {
  if (category?.sizeChartImage) {
    return { mode: 'picture', rows: BLANK_CHART, image: category.sizeChartImage };
  }
  return { mode: 'table', rows: category?.sizeChart ?? BLANK_CHART, image: null };
}

/** A chart worth keeping: a picture chosen, or a table with something typed in it. */
export function hasChart(chart: ChartForm): boolean {
  return chart.mode === 'picture'
    ? chart.image !== null
    : chart.rows.some((row) => row.some((cell) => cell.trim() !== ''));
}

/** A table as kept: rows and columns left empty dropped. */
export function trimmedChart(rows: readonly (readonly string[])[]): string[][] {
  const kept = rows.filter((row) => row.some((cell) => cell.trim() !== ''));
  const width = Math.max(1, ...kept.map((row) => row.length));
  const columns = Array.from({ length: width }, (_, index) => index).filter((index) =>
    kept.some((row) => (row[index] ?? '').trim() !== ''),
  );
  const table = kept.map((row) => columns.map((index) => (row[index] ?? '').trim()));
  return table.length > 0 && columns.length > 0 ? table : BLANK_CHART;
}

/** The chart as the server takes it; null for none. */
export function chartBody(chart: ChartForm, keep: boolean): CategoryChartBody | null {
  if (!keep || !hasChart(chart)) return null;
  if (chart.mode === 'picture') return chart.image ? { imageId: chart.image.id } : null;
  return { rows: trimmedChart(chart.rows) };
}

/** The chart's row under its name: none, a picture, or its rows × columns past the headings. */
export function chartLine(chart: ChartForm, kept: boolean): string {
  if (!kept) return kw('chartNone');
  if (chart.mode === 'picture') return kw('chartPicture');
  const width = chart.rows[0]?.length ?? 1;
  return `${kw('chartRows', { n: chart.rows.length - 1 })} × ${kw('chartCols', { n: width - 1 })}`;
}

/** A row or a column more, up to PRD-17's 15 × 10. */
export function canGrow(rows: readonly (readonly string[])[], way: 'row' | 'column'): boolean {
  const width = Math.max(0, ...rows.map((row) => row.length));
  return way === 'row' ? rows.length < SIZE_CHART_MAX_ROWS : width < SIZE_CHART_MAX_COLUMNS;
}

// ---------------------------------------------------------------- the list's lines and the delete dialog

export function productsLine(count: number): string {
  return kw('productsN', { n: count });
}

/** Delete category's three cases (PRD-03): it has sub-categories, it holds products, or it is empty. */
export interface DeleteView {
  kind: 'children' | 'products' | 'empty';
  title: string;
  body: string;
  /** The red button; none while sub-categories hold it. */
  button: string | null;
}

export function deleteView(category: Category, subCount: number): DeleteView {
  const name = category.name;
  if (subCount > 0)
    return {
      kind: 'children',
      title: kw('catDeleteChildrenT', { name }),
      body: kw('catDeleteChildren', { n: subCount }),
      button: null,
    };
  if (category.productCount > 0)
    return {
      kind: 'products',
      title: kw('catDeleteT', { name }),
      body: kw('catDeleteProducts', { n: category.productCount }),
      button: kw('catDeleteMove'),
    };
  return {
    kind: 'empty',
    title: kw('catDeleteT', { name }),
    body: kw('catDeleteEmpty'),
    button: kw('deleteBtn'),
  };
}

/** The toast once it is deleted: with how many products are now uncategorized. */
export function deletedText(category: Category): string {
  return category.productCount > 0
    ? kw('catDeletedToast', { name: category.name, n: category.productCount })
    : kw('catDeletedPlain', { name: category.name });
}

/** How many sub-categories sit right under a category. */
export function subCount(categories: readonly TreeNode[], id: string): number {
  return categories.filter((each) => each.parentId === id).length;
}

// ---------------------------------------------------------------- the attributes

/** Whether an attribute's values are options the shop lists and adds to: one of them, or several. */
export function takesOptions(dataType: AttributeDataType): boolean {
  return dataType === 'enum_single' || dataType === 'enum_multi';
}

/** An attribute's type in a word ("সংখ্যা (kg)" for a number with what it measures). */
export function typeLabel(attribute: Pick<Attribute, 'dataType' | 'unitKind'>): string {
  switch (attribute.dataType) {
    case 'enum_single':
      return kw('typeOptions');
    case 'enum_multi':
      return kw('typeMany');
    case 'number_with_unit':
      return attribute.unitKind
        ? kw('typeNumberUnit', { unit: kw(`unitWord_${attribute.unitKind}`) })
        : kw('typeNumber');
    case 'text':
      return kw('typeText');
    case 'boolean':
      return kw('typeBool');
  }
}

/** A row's line: its type, and how many options it offers now. */
export function kindLine(attribute: Attribute): string {
  const offered = attribute.options.filter((option) => !option.retired).length;
  return takesOptions(attribute.dataType) && offered > 0
    ? `${typeLabel(attribute)} · ${kw('optionsN', { n: offered })}`
    : typeLabel(attribute);
}

/**
 * The page's two lists, by the name searched: the live ones, and the shop's own retired ones (the library's retired
 * are the operator's, never brought back from here).
 */
export function attributeLists(
  all: readonly Attribute[],
  query: string,
): { live: Attribute[]; retired: Attribute[] } {
  const search = query.trim().toLowerCase();
  const found = all.filter((each) => each.name.toLowerCase().includes(search));
  return {
    live: found.filter((each) => !each.retired),
    retired: found.filter((each) => each.retired && each.scope === 'shop'),
  };
}

/** An attribute's options in its sheet: those offered, and the shop's own retired ones. */
export function optionLists(attribute: Attribute): {
  live: AttributeOption[];
  retired: AttributeOption[];
} {
  return {
    live: attribute.options.filter((each) => !each.retired),
    retired: attribute.options.filter((each) => each.retired && each.scope === 'shop'),
  };
}

/** POST /attributes's body: only a number names what it measures (UOM-02), a weight unless chosen. */
export function attributeBody(draft: AttributeDraft): Record<string, string> {
  return {
    name: draft.name.trim(),
    dataType: draft.dataType,
    ...(draft.dataType === 'number_with_unit' ? { unitKind: draft.unitKind ?? 'weight' } : {}),
  };
}

export const BLANK_ATTRIBUTE: AttributeDraft = {
  name: '',
  dataType: 'enum_single',
  unitKind: null,
};

/** A type picked on New attribute: a number keeps (or starts) what it measures, any other measures nothing. */
export function withType(draft: AttributeDraft, dataType: AttributeDataType): AttributeDraft {
  return {
    ...draft,
    dataType,
    unitKind: dataType === 'number_with_unit' ? (draft.unitKind ?? 'weight') : null,
  };
}

/** One option as its step edits it: its name and its swatch, a new picture's id when one was chosen here. */
export interface OptionDraft {
  value: string;
  swatchColor: string | null;
  swatchImage: ImageView | null;
  swatchImageId: string | null;
}

export function optionDraftOf(option: AttributeOption): OptionDraft {
  return {
    value: option.value,
    swatchColor: option.swatchColor,
    swatchImage: option.swatchImage,
    swatchImageId: null,
  };
}

/** What Save sends for an option: only what changed (a new picture, else a colour changed or a picture taken off). */
export function optionChange(option: AttributeOption, draft: OptionDraft): OptionChange {
  const change: OptionChange = {};
  if (draft.value.trim() !== option.value) change.value = draft.value.trim();
  if (draft.swatchImageId !== null) change.swatchImageId = draft.swatchImageId;
  else if (
    draft.swatchColor !== option.swatchColor ||
    (draft.swatchImage === null && option.swatchImage !== null)
  ) {
    change.swatchColor = draft.swatchColor;
  }
  return change;
}

/** The six colours the web's palette draws. */
export const PALETTE: readonly string[] = [
  '#10201F',
  '#1D4ED8',
  '#C8323B',
  '#1B7A43',
  '#F2A516',
  '#FFFFFF',
];

export function sameColour(a: string | null, b: string): boolean {
  return a?.toUpperCase() === b.toUpperCase();
}

// ---------------------------------------------------------------- the option sets

/** A typed option inserted into a new set: trimmed, never twice (any case), at most OPTION_SET_MAX_OPTIONS. */
export function insertOption(options: readonly string[], typed: string): string[] {
  const value = typed.trim();
  if (value === '' || options.length >= OPTION_SET_MAX_OPTIONS) return [...options];
  if (options.some((each) => each.toLowerCase() === value.toLowerCase())) return [...options];
  return [...options, value];
}

/** New set's problems once Save was tried: a name, and at least one option. */
export function setProblems(
  name: string,
  options: readonly string[],
): { name?: string; options?: string } {
  return {
    ...(name.trim() === '' ? { name: kw('errName') } : {}),
    ...(options.length === 0 ? { options: kw('setNeedsOptions') } : {}),
  };
}

/** A set's row line: its options in order. */
export function setLine(options: readonly string[]): string {
  return options.join(' · ');
}

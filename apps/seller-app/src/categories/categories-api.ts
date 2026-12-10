import type { ApiClient } from '@lytronix/api-client';
import type {
  Attribute,
  AttributeDraft,
  AttributeOption,
  Category,
  CategoryChartBody,
  CategoryDefaults,
  CategoryFields,
  CategoryPlace,
  OptionChange,
  OptionSet,
  ShopPreset,
} from './model';
import { attributeBody } from './rules';

/**
 * F-29's calls: every one the dashboard makes for the same page (apps/dashboard/src/api/categories.ts, catalogue.ts,
 * attributes.ts, shop-setup.ts). No route is new.
 */
export class CategoriesApi {
  constructor(private readonly api: ApiClient) {}

  list(): Promise<Category[]> {
    return this.api.get<Category[]>('/categories');
  }

  /** How many products sit in no category (PRD-03's "Uncategorized"). */
  uncategorized(): Promise<number> {
    return this.api
      .get<{ counts: { total: number } }>('/products?categoryId=uncategorized&limit=1')
      .then((page) => page.counts.total);
  }

  presets(): Promise<ShopPreset[]> {
    return this.api.get<ShopPreset[]>('/presets');
  }

  /** The shop type's suggested categories, for a shop with none yet. */
  defaults(): Promise<CategoryDefaults> {
    return this.api.get<CategoryDefaults>('/product-defaults');
  }

  create(body: CategoryFields): Promise<Category> {
    return this.api.post<Category>('/categories', body);
  }

  /** Renamed, moved with everything under it, shown or hidden: only what changed. */
  update(id: string, body: Partial<CategoryFields>): Promise<Category> {
    return this.api.patch<Category>(`/categories/${encodeURIComponent(id)}`, body);
  }

  /** D8-72: one request moves it with everything under it; the answer is the whole list. */
  move(id: string, place: CategoryPlace): Promise<Category[]> {
    return this.api.post<Category[]>(`/categories/${encodeURIComponent(id)}/move`, place);
  }

  /** Refused while it has sub-categories; one holding products goes only with them moved to Uncategorized. */
  remove(id: string, uncategorize: boolean): Promise<unknown> {
    return this.api.delete(
      `/categories/${encodeURIComponent(id)}${uncategorize ? '?products=uncategorize' : ''}`,
    );
  }

  /** ATR-02: the attributes suggested for its new products, in order. */
  suggest(id: string, attributeIds: string[]): Promise<Category> {
    return this.api.put<Category>(`/categories/${encodeURIComponent(id)}/attributes`, {
      attributeIds,
    });
  }

  /** PRD-17: its own chart, or none. */
  chart(id: string, chart: CategoryChartBody | null): Promise<unknown> {
    const path = `/categories/${encodeURIComponent(id)}/size-chart`;
    return chart === null ? this.api.delete(path) : this.api.put(path, chart);
  }

  /** The library's and the shop's own, with the retired ones when asked (the Attributes page asks). */
  attributes(includeRetired: boolean): Promise<Attribute[]> {
    return this.api.get<Attribute[]>(`/attributes${includeRetired ? '?includeRetired=true' : ''}`);
  }

  createAttribute(draft: AttributeDraft): Promise<Attribute> {
    return this.api.post<Attribute>('/attributes', attributeBody(draft));
  }

  updateAttribute(id: string, body: { name?: string; retired?: boolean }): Promise<Attribute> {
    return this.api.patch<Attribute>(`/attributes/${encodeURIComponent(id)}`, body);
  }

  /** ATR-16: values added at once; one the shop already sees comes back as it is. */
  addOptions(attributeId: string, values: string[]): Promise<AttributeOption[]> {
    return this.api.post<AttributeOption[]>(
      `/attributes/${encodeURIComponent(attributeId)}/options/batch`,
      { values },
    );
  }

  updateOption(
    attributeId: string,
    optionId: string,
    body: OptionChange,
  ): Promise<AttributeOption> {
    return this.api.patch<AttributeOption>(
      `/attributes/${encodeURIComponent(attributeId)}/options/${encodeURIComponent(optionId)}`,
      body,
    );
  }

  optionSets(): Promise<OptionSet[]> {
    return this.api.get<OptionSet[]>('/option-sets');
  }

  saveOptionSet(body: { name: string; options: string[] }): Promise<OptionSet> {
    return this.api.post<OptionSet>('/option-sets', body);
  }

  deleteOptionSet(id: string): Promise<unknown> {
    return this.api.delete(`/option-sets/${encodeURIComponent(id)}`);
  }
}

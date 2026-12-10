import type { ApiClient } from '@lytronix/api-client';
import type { ProductStock } from '../catalogue/model';
import type {
  CountedLine,
  InventoryFigures,
  ProductBatches,
  SerialPage,
  StockAddition,
  StockCheck,
  StockCheckPage,
  StockEdit,
  StockPage,
} from './model';

/** The most the server gives in one page, so a category's or the shop's products come in as few reads as can be. */
const WHOLE_PAGE = 100;

/**
 * The dashboard API calls the stock's screens make (C2: D-19…D-25, G-39), through the app's session. Each is the one
 * the dashboard makes for the same screen (apps/dashboard/src/api/stock.ts, stock-checks.ts); no route is new.
 */
export class StockApi {
  constructor(private readonly api: ApiClient) {}

  private path(productId: string, variantId?: string): string {
    const product = `/products/${encodeURIComponent(productId)}`;
    return variantId ? `${product}/variants/${encodeURIComponent(variantId)}` : product;
  }

  /** GET /inventory/stock (INV-08): the products found by name, out and low first, a page at a time. */
  page(query: { search: string; stock: 'low' | 'out' | null; page: number }): Promise<StockPage> {
    const params = new URLSearchParams({
      ...(query.search.trim() ? { search: query.search.trim() } : {}),
      ...(query.stock ? { stock: query.stock } : {}),
      kind: 'standard',
      page: String(query.page),
    });
    return this.api.get<StockPage>(`/inventory/stock?${params.toString()}`);
  }

  /** GET /inventory/stock?short=true (INV-15): the products holding more for orders than is on hand. */
  short(): Promise<StockPage> {
    return this.api.get<StockPage>(`/inventory/stock?short=true&limit=${String(WHOLE_PAGE)}`);
  }

  /** Every page of GET /inventory/stock (a count of the whole shop, or of one category), as many reads as it takes. */
  async every(categoryId: string | null): Promise<StockPage['products']> {
    const products: StockPage['products'] = [];
    for (let page = 1; ; page += 1) {
      const params = new URLSearchParams({
        ...(categoryId ? { categoryId } : {}),
        kind: 'standard',
        page: String(page),
        limit: String(WHOLE_PAGE),
      });
      const read = await this.api.get<StockPage>(`/inventory/stock?${params.toString()}`);
      products.push(...read.products);
      if (read.page >= read.pages) return products;
    }
  }

  /** GET /inventory/figures (INV-18): the stock's value now, for someone who may manage stock. */
  figures(): Promise<InventoryFigures> {
    return this.api.get<InventoryFigures>('/inventory/figures');
  }

  /** POST …/stock-additions (INV-06, INV-10, INV-12, INV-14): stock that arrived for one variant. */
  add(productId: string, variantId: string, body: StockAddition): Promise<ProductStock> {
    return this.api.post<ProductStock>(`${this.path(productId, variantId)}/stock-additions`, body);
  }

  /** POST /products/:id/stock-additions: several variants' stock at once, all or none. */
  addMany(
    productId: string,
    additions: { variantId: string; quantity: number }[],
  ): Promise<ProductStock> {
    return this.api.post<ProductStock>(`${this.path(productId)}/stock-additions`, { additions });
  }

  /** PUT …/stock (INV-06): the stock now held, its difference one movement (D-25's write-off). */
  set(productId: string, variantId: string, body: StockEdit): Promise<ProductStock> {
    return this.api.put<ProductStock>(`${this.path(productId, variantId)}/stock`, body);
  }

  /** PUT …/cost (INV-10): the average cost typed by hand; null is unknown. */
  cost(productId: string, variantId: string, avgCost: number | null): Promise<ProductStock> {
    return this.api.put<ProductStock>(`${this.path(productId, variantId)}/cost`, { avgCost });
  }

  /** GET /products/:id/batches (INV-12): the batches holding stock, in picking order. */
  batches(productId: string): Promise<ProductBatches> {
    return this.api.get<ProductBatches>(`${this.path(productId)}/batches`);
  }

  /** GET …/serials?status=in_stock (INV-14): a variant's units in stock by serial. */
  serials(productId: string, variantId: string): Promise<SerialPage> {
    return this.api.get<SerialPage>(
      `${this.path(productId, variantId)}/serials?status=in_stock&limit=100`,
    );
  }

  /** POST …/serials (INV-14): serials for units already held that have none yet. */
  addSerials(productId: string, variantId: string, serials: string[]): Promise<SerialPage> {
    return this.api.post<SerialPage>(`${this.path(productId, variantId)}/serials`, { serials });
  }

  /** GET /stock-checks: the shop's counts, newest first. */
  checks(page: number): Promise<StockCheckPage> {
    return this.api.get<StockCheckPage>(`/stock-checks?page=${String(page)}`);
  }

  /** GET /stock-checks/:id: one count with its lines. */
  check(id: string): Promise<StockCheck> {
    return this.api.get<StockCheck>(`/stock-checks/${encodeURIComponent(id)}`);
  }

  /** POST /stock-checks (INV-07): each difference recorded as "counted again". */
  record(body: { lines: CountedLine[]; note?: string }): Promise<StockCheck> {
    return this.api.post<StockCheck>('/stock-checks', body);
  }
}

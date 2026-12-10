import type { ApiClient } from '@lytronix/api-client';
import type { TaxClasses } from './model';

/**
 * Settings › Tax (F-17; TAX-01): the calls the dashboard makes (apps/dashboard/src/api/tax-classes.ts). Reading needs
 * products:read or settings:manage, changing settings:manage. Every write answers with the classes as they now are.
 */
export class TaxApi {
  constructor(private readonly api: ApiClient) {}

  classes(): Promise<TaxClasses> {
    return this.api.get<TaxClasses>('/tax-classes');
  }

  create(body: { name: string; rate: number }): Promise<TaxClasses> {
    return this.api.post<TaxClasses>('/tax-classes', body);
  }

  /** A class's name or rate; new orders take the new rate, past ones keep theirs (TAX-02). */
  update(id: string, body: { name?: string; rate?: number }): Promise<TaxClasses> {
    return this.api.patch<TaxClasses>(`/tax-classes/${encodeURIComponent(id)}`, body);
  }

  /** Refused (409) while products use it. */
  remove(id: string): Promise<TaxClasses> {
    return this.api.delete<TaxClasses>(`/tax-classes/${encodeURIComponent(id)}`);
  }

  /** What new products start with; null for no tax. */
  setDefault(taxClassId: string | null): Promise<TaxClasses> {
    return this.api.put<TaxClasses>('/tax-classes/default', { taxClassId });
  }
}

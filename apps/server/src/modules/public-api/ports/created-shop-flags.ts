/** OPERATOR-CREATED-SHOPS-PLAN CS-9 to CS-11: a shop Lytro created, as its public pages see it before hand-over. */
export interface CreatedShopPublicFlags {
  /** CS-10: orders refused; CS-9: hidden from search; CS-11: opens counted. All false for any other shop. */
  flags(
    tenantId: string,
  ): Promise<{ ordersPaused: boolean; hiddenFromSearch: boolean; countsOpens: boolean }>;
  /** CS-11: the storefront was opened once more. */
  countOpen(tenantId: string): Promise<void>;
}

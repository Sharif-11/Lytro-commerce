/** GET /api-keys' key (the server's ApiKeyView, API-01): one of the shop's keys, its value never sent again. */
export interface ApiKey {
  id: string;
  name: string;
  type: 'public';
  /** Slice 12a: `storefront` for the key Lytro keeps for the shop's storefront, which the shop cannot change. */
  purpose: 'storefront' | null;
  /** The key's first characters, to recognise it by (`lytro_pk_7f3a`). */
  prefix: string;
  websites: string[];
  expiresAt: string | null;
  createdAt: string;
  lastUsedAt: string | null;
  revokedAt: string | null;
}

/** POST /api-keys: a key just made, with its value -- the one time it is shown. */
export interface CreatedApiKey extends ApiKey {
  key: string;
}

/** What a new key is made with (API-01, API-08): the expiry an ISO moment, or left out for none. */
export interface NewApiKey {
  name: string;
  websites: string[];
  expiresAt?: string;
}

/** GET /usage's figure for the API's requests this cycle (LIM-02); limit null is unlimited. */
export interface RequestsFigure {
  used: number;
  limit: number | null;
}

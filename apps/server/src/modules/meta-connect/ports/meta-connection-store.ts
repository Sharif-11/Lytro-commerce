import type {
  NewMetaConnection,
  SelectMetaConnection,
  SelectMetaConnectState,
  Transaction,
} from '@lytronix/db';

/** FC-14: what a connection needs to know of its shop. */
export interface MetaShop {
  slug: string;
  state: string;
}

/** FACEBOOK-CONNECT-PLAN §7: a shop's Meta connection and the one-time states Meta's window hands back. */
export interface MetaConnectionStore {
  run<T>(work: (tx: Transaction) => Promise<T>): Promise<T>;
  find(tx: Transaction, tenantId: string): Promise<SelectMetaConnection | null>;
  lock(tx: Transaction, tenantId: string): Promise<SelectMetaConnection | null>;
  livePageElsewhere(
    tx: Transaction,
    pageId: string,
    tenantId: string,
  ): Promise<SelectMetaConnection | null>;
  save(tx: Transaction, row: NewMetaConnection): Promise<SelectMetaConnection>;
  update(
    tx: Transaction,
    tenantId: string,
    values: Partial<NewMetaConnection>,
  ): Promise<SelectMetaConnection | null>;
  listLive(tx: Transaction): Promise<SelectMetaConnection[]>;
  listByFacebookUser(tx: Transaction, fbUserId: string): Promise<SelectMetaConnection[]>;
  keepState(
    tx: Transaction,
    row: { state: string; tenantId: string; userId: string; expiresAt: Date },
  ): Promise<void>;
  spendState(tx: Transaction, state: string, now: Date): Promise<SelectMetaConnectState | null>;
  shopOf(tx: Transaction, tenantId: string): Promise<MetaShop | null>;
}

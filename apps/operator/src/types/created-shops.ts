// OPERATOR-CREATED-SHOPS-PLAN: a shop Lytro created for a seller, as GET /operator/created-shops lists it.
export interface CreatedShop {
  tenantId: string;
  shopName: string;
  slug: string;
  shopUrl: string;
  state: string;
  phone: string | null;
  /** Batch 4: false while no code has reached the owner's phone (a temporary-password sign-in doesn't verify it). */
  phoneVerified: boolean;
  planName: string;
  planDays: number;
  productCount: number;
  createdAt: string;
  createdBy: string;
  createdByEmail: string | null;
  ordersPaused: boolean;
  hiddenFromSearch: boolean;
  sellerSignedInAt: string | null;
  handedOverAt: string | null;
  linkOpens: number;
}

export interface CreatedShopOptions {
  plans: { id: string; name: string }[];
  businessTypes: { key: string; labelEn: string; labelBn: string }[];
}

/** CS-3: the one-time link that opens the shop's dashboard in Lytro setup mode. */
export interface SetupLink {
  url: string;
  expiresAt: string;
}

/** CS-6: the seller's sign-in, made at hand-over. */
export interface Handover {
  password: string;
  phone: string;
  dashboardUrl: string;
  shopUrl: string;
}

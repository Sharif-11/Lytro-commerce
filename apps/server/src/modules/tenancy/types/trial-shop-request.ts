export interface TrialShopRequest {
  identityId: string;
  subscriberId: string;
  shopName: string;
  slug: string;
  // TENANT-DASHBOARD-DESIGN §7.35 (2026-12-03): null for an owner who signed up with Google, Facebook or email.
  ownerPhone: string | null;
  ownerEmail: string | null;
  ownerName: string;
  // SMS-18 (amended 2026-11-12): where the owner runs the shop, which the shop-ready SMS sends.
  dashboardUrl: string;
}

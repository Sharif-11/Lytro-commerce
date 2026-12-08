import type { PlanLimits } from '@lytronix/validators';
import type { ServerApi } from './server-api';

// The public, keyless plan catalogue (API-CONTRACT §8, D2-12): for-sale plans, visible billing terms and the
// price of each plan per term. These are the server's own response shapes; `PlanLimits` is the shared one.
export interface Plan {
  id: string;
  name: string;
  description: string | null;
  rank: number;
  forSale: boolean;
  limits: PlanLimits;
  features?: Record<string, boolean>;
  /** PLN-21: the plan the operator marked for the pricing page to highlight; at most one. Absent from a server
      older than the mark, which reads as not suggested. */
  suggested?: boolean;
  /**
   * PREPAID-PLAN PP-2: Lytro's fee for a month; the plan's monthly credit is its 1-month price less it. Null or absent
   * (a server older than the prepaid plan): the plan gives no credits.
   */
  platformFee?: string | null;
}

export interface BillingTerm {
  id: string;
  labelBn: string;
  labelEn: string;
  months: number;
  visible: boolean;
  displayOrder: number;
}

export interface PlanPrice {
  planId: string;
  billingTermId: string;
  price: string;
}

/** The owner, 2026-12-08: the free trial as the first plan card -- the Trial plan's limits and how many days it runs. */
export interface TrialPlan {
  limits: PlanLimits;
  days: number;
}

export interface PlanCatalogue {
  plans: Plan[];
  terms: BillingTerm[];
  prices: PlanPrice[];
}

/** RAT-01: one of the platform's current rates (`GET /rates`), as stored: `payg_order_fee_pct` "1.50" is 1.5%. */
export interface PlatformRate {
  key: string;
  value: string;
}

/** GET /plans/pay-as-you-go/api-charge: perThousand is null with fair use off. */
export interface PaygApiCharge {
  on: boolean;
  freeRequests: number;
  perThousand: string | null;
}

export class PlansApi {
  constructor(private readonly api: ServerApi) {}

  /** Everything the pricing section needs, or null when the backend cannot be reached. A missing price for
      one plan leaves that plan out rather than failing the whole catalogue. */
  async catalogue(): Promise<PlanCatalogue | null> {
    const [plans, terms] = await Promise.all([
      this.api.get<Plan[]>('/plans'),
      this.api.get<BillingTerm[]>('/billing-terms'),
    ]);
    if (!plans || !terms) return null;
    const forSale = plans.filter((plan) => plan.forSale).sort((a, b) => a.rank - b.rank);
    const priceLists = await Promise.all(
      forSale.map((plan) => this.api.get<PlanPrice[]>(`/plans/${plan.id}/prices`)),
    );
    const prices = priceLists.flatMap((list) => list ?? []);
    return {
      plans: forSale,
      terms: terms.filter((term) => term.visible).sort((a, b) => a.displayOrder - b.displayOrder),
      prices,
    };
  }

  /** The current rates pay-as-you-go and payment verification charge, or null when the backend cannot be reached. */
  rates(): Promise<PlatformRate[] | null> {
    return this.api.get<PlatformRate[]>('/rates');
  }

  /** PYG-01: pay-as-you-go's own limits, for its card, or null when the backend cannot be reached. */
  payAsYouGo(): Promise<Plan | null> {
    return this.api.get<Plan>('/plans/pay-as-you-go');
  }

  /** The free trial's limits and days (GET /plans/trial); null when they can't be read, and the card is left out. */
  trial(): Promise<TrialPlan | null> {
    return this.api.get<TrialPlan>('/plans/trial');
  }

  /** PF-14: pay-as-you-go's API charge while fair use is on (free requests, the rate per 1,000), for the developer docs. */
  paygApiCharge(): Promise<PaygApiCharge | null> {
    return this.api.get<PaygApiCharge>('/plans/pay-as-you-go/api-charge');
  }
}

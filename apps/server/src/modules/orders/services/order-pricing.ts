import { Inject, Injectable } from '@nestjs/common';
import type { Transaction } from '@lytronix/db';
import {
  DeliveryFreeBy,
  DeliveryMode,
  FieldProblemCode,
  type OrderQuantityRule,
  type QuantityRule,
  QuantityRuleKind,
  type DeliveryChoice,
  FulfilmentType,
  PaymentPolicy,
  ProductKind,
  ServerFieldProblemCode,
  StockState,
  type DeliveryEstimateInput,
} from '@lytronix/validators';
import { FieldsError, type InvalidField } from '../../../common/api-error';
import type { ModifierGroupView, OrderableVariant } from '../../catalogue/types/catalogue';
import {
  fromPaisa,
  includedTaxOf,
  quantityTimesCost,
  toPaisa,
  weightExtraPaisa,
} from '../../balance/services/money';
import { ShopDeliveryRateService } from '../../balance/services/shop-delivery-rate.service';
import { ProductService } from '../../catalogue/services/product.service';
import { comboFigures } from '../../inventory/services/combo-figures';
import { DeliveryZoneService } from '../../delivery/services/delivery-zone.service';
import { LocationService } from '../../delivery/services/location.service';
import type { DeliveryPlace, ResolvedZoneView } from '../../delivery/types/delivery';
import type { OfferStore } from '../../catalogue/ports/offer-store';
import { OFFER_STORE } from '../../catalogue/tokens';
import type { OrderStore } from '../ports/order-store';
import { ORDER_STORE } from '../tokens';
import type { LineModifierSnapshot, OrderTaxLine } from '../types/orders';
import { applyQuantityRules } from './quantity-rules';

/** One item as pricing reads it: its price, quantity and discount, and how it delivers and is paid for. */
export interface PricingLine {
  unitPrice: string;
  quantity: string;
  itemDiscount: string;
  /** ATR-13: the effective weight of one unit, in kg. */
  weightKg: string | null;
  /** DLV-03: the variant's or product's own delivery charge; null charges the order's zone. */
  ownDeliveryCharge: string | null;
  deliveryMode: DeliveryMode;
  paymentPolicy: PaymentPolicy;
  /** PRD-08: a partial advance's amount. */
  policyAdvance: string | null;
  /** TAX-02: the line's tax rate (a percent), or null for untaxed. */
  taxRate: string | null;
  /**
   * QUANTITY-DISCOUNT-DESIGN QD-3: the product the line is of (null for none, as a line of a deleted product), its name
   * and stock unit for the rule's copy (QD-12, QD-26), and the rule that prices it: the order's kept copy on an edit
   * (QD-14), else the product's own. Left out, the line has no rule.
   */
  rule?: {
    productId: string | null;
    productName: string;
    stockUnit: string;
    quantityRule: QuantityRule | null;
  };
}

export interface PricingInput {
  fulfilmentType: FulfilmentType;
  /** DLV-02: the charge of the zone the order goes to, for a delivery. */
  zoneCharge: string | null;
  /** RAT-14: the shop's extra charge per kg over 1 kg. */
  extraChargePerKg: string;
  lines: readonly PricingLine[];
  discount: string;
  /** ORD-06: the order's delivery charge set by hand; null works it out. */
  deliveryChargeByHand: string | null;
  /** QD-11: the products whose rule the seller removed on this order. */
  removedRules?: readonly string[];
  /**
   * OD-7, OD-8: a running free delivery offer that covers one of the lines' products (the whole shop's, or one listing
   * it), with its least order; null or left out when none does.
   */
  freeDeliveryOffer?: { minOrder: string | null } | null;
}

export interface PricedLine {
  itemTotal: string;
  /** ORD-06a: what this line itself adds to the delivery charge. */
  deliveryCharge: string;
  /** PRD-08: the advance this line asks before delivery. */
  advance: string;
  /** TAX-02, TAX-03 (agreed 2026-10-30): the tax its total includes, after its share of the order's discount. */
  tax: string;
  /** QD-5, QD-6: its share of its product's rule cut; the item total is after it. */
  ruleDiscount: string;
}

export interface OrderPrice {
  lines: PricedLine[];
  subtotal: string;
  /** ORD-06a: the zone's charge, charged once when any line is a zone line; null when none is. */
  zoneCharged: string | null;
  deliveryCharge: string;
  discount: string;
  grandTotal: string;
  advanceDue: string;
  codAmount: string;
  /** QD-7, OD-7: the delivery charge a rule or a free delivery offer took off; "0.00" when none did. */
  deliveryWaived: string;
  /** QD-20: what made delivery free, the offer named first; null when nothing was waived. */
  deliveryFreeBy: DeliveryFreeBy | null;
  /** QD-12: the copy of each product's rule the order is priced with. */
  quantityRules: OrderQuantityRule[];
}

function max(a: bigint, b: bigint): bigint {
  return a > b ? a : b;
}

function min(a: bigint, b: bigint): bigint {
  return a < b ? a : b;
}

/** TAX-03: an order's tax lines, one per class and rate its lines were taxed at, from what the lines include. */
export function taxesOf(
  lines: readonly { taxClassName: string | null; taxRate: string | null; taxAmount: string }[],
): { name: string; rate: string; amount: string }[] {
  const byClass = new Map<string, { name: string; rate: string; amount: bigint }>();
  for (const line of lines) {
    if (line.taxClassName === null || line.taxRate === null) continue;
    const key = `${line.taxClassName}\u0000${line.taxRate}`;
    const held = byClass.get(key) ?? { name: line.taxClassName, rate: line.taxRate, amount: 0n };
    held.amount += toPaisa(line.taxAmount);
    byClass.set(key, held);
  }
  return [...byClass.values()]
    .sort((a, b) => a.name.localeCompare(b.name) || Number(toPaisa(a.rate) - toPaisa(b.rate)))
    .map((row) => ({ name: row.name, rate: row.rate, amount: fromPaisa(row.amount) }));
}

/**
 * MNU-02: what a group the line does not name takes. Its defaults for staff and for a key the shop made; nothing for a
 * shopper on the Lytro storefront, who ticks every add-on themselves (the owner, 2026-12-21: "so that he knows what he
 * orders") -- a group they were never shown, added after their page opened or their cart was filled, costs them nothing.
 */
export type UnnamedAddOns = 'defaults' | 'none';

/**
 * MNU-02, MNU-03 (Slice 4.6b): the options chosen for a line -- each group named takes the options given, each group
 * not named its defaults, or nothing (`UnnamedAddOns`) -- each group held to its least and most; a group or option not
 * of the product is refused, naming it. The snapshot keeps each option's group, name and price change as they stand now.
 */
export function chooseModifiers(
  groups: readonly ModifierGroupView[],
  chosen: readonly { groupId: string; optionIds: string[] }[],
  at: (field: string) => string,
  problems: InvalidField[],
  unnamed: UnnamedAddOns = 'defaults',
): LineModifierSnapshot[] {
  const byId = new Map(groups.map((group) => [group.id, group]));
  const picked = new Map<string, string[]>();
  chosen.forEach((choice, position) => {
    const group = byId.get(choice.groupId);
    if (!group) {
      problems.push({
        field: at(`modifiers.${String(position)}.groupId`),
        problem: ServerFieldProblemCode.NotFound,
        messageKey: 'ModifierGroupNotFound',
      });
      return;
    }
    if (picked.has(group.id)) {
      problems.push({
        field: at(`modifiers.${String(position)}.groupId`),
        problem: FieldProblemCode.NotAllowed,
      });
      return;
    }
    const known = new Set(group.options.map((option) => option.id));
    const unknown = choice.optionIds.findIndex((id) => !known.has(id));
    if (unknown >= 0) {
      problems.push({
        field: at(`modifiers.${String(position)}.optionIds.${String(unknown)}`),
        problem: ServerFieldProblemCode.NotFound,
        messageKey: 'ModifierOptionNotFound',
      });
      return;
    }
    picked.set(group.id, [...new Set(choice.optionIds)]);
  });
  return groups.flatMap((group) => {
    const ids =
      picked.get(group.id) ??
      (unnamed === 'none'
        ? []
        : group.options.filter((option) => option.isDefault).map((option) => option.id));
    if (ids.length < group.minSelect || ids.length > group.maxSelect) {
      problems.push({
        field: at('modifiers'),
        problem: ServerFieldProblemCode.OutOfRange,
        messageKey: 'ModifierChoiceCount',
        params: { group: group.name, min: group.minSelect, max: group.maxSelect },
      });
      return [];
    }
    return group.options
      .filter((option) => ids.includes(option.id))
      .map((option) => ({
        groupId: group.id,
        groupName: group.name,
        optionId: option.id,
        optionName: option.name,
        priceChange: option.priceChange,
      }));
  });
}

/** MNU-02: a variant's price with its chosen options priced in. */
export function priceWithModifiers(
  base: string,
  modifiers: readonly { priceChange: string }[],
): string {
  return fromPaisa(modifiers.reduce((sum, row) => sum + toPaisa(row.priceChange), toPaisa(base)));
}

/**
 * D4-9, ORD-06, ORD-06a, ORD-16, PRD-08, MNU-04: the one pricing rule, used wherever an order is priced. Each item is its
 * price times its quantity less its own discount; the subtotal adds them. Only a delivery has a delivery charge: a line
 * with its own charge is charged by its own mode -- Default, the charge per unit; Adjustable, the charge once plus the
 * shop's rate per kg over 1 kg of the line's weight -- and every other line is a zone line: the zone's charge once per
 * order, plus that rate on each Adjustable zone line's weight over 1 kg. Staff may set the order's delivery charge by
 * hand instead. The grand total is the subtotal less the order's discount plus the delivery charge. The advance asks
 * each partial-advance line's amount (never more than the line), each prepaid line in full, and the delivery charge
 * once when any line is prepaid or asks its delivery charge first; cash on delivery is the rest. A discount larger than
 * what it comes off is refused, naming its field. TAX-02, TAX-03 (Slice 4.6a, agreed 2026-10-30): prices include the
 * tax, so each taxed line's tax is the part of its total, after its own discount and its share of the order's (by item
 * totals), that its rate makes -- base x rate / (100 + rate), rounded to the paisa; the delivery charge carries none,
 * and no total changes.
 */
export function priceOrder(input: PricingInput): OrderPrice {
  const delivering = input.fulfilmentType === FulfilmentType.Delivery;
  const rate = input.extraChargePerKg;
  const problems: InvalidField[] = [];
  const worked = input.lines.map((line, index) => {
    const amount = quantityTimesCost(line.quantity, line.unitPrice);
    const discount = toPaisa(line.itemDiscount);
    if (discount > amount) {
      problems.push({
        field: `items.${String(index)}.itemDiscount`,
        problem: FieldProblemCode.TooLarge,
        max: Number(fromPaisa(amount)),
      });
    }
    const total = max(amount - discount, 0n);
    const extra =
      line.deliveryMode === DeliveryMode.Adjustable && line.weightKg !== null
        ? weightExtraPaisa(line.weightKg, line.quantity, rate)
        : 0n;
    let delivery = 0n;
    if (delivering) {
      if (line.ownDeliveryCharge === null) {
        delivery = extra;
      } else if (line.deliveryMode === DeliveryMode.Adjustable) {
        delivery = toPaisa(line.ownDeliveryCharge) + extra;
      } else {
        delivery = quantityTimesCost(line.quantity, line.ownDeliveryCharge);
      }
    }
    return { total, delivery };
  });
  // QD-3..QD-13: each product's rule, on its lines' totals after their own discounts.
  const ruled = applyQuantityRules(
    input.lines.map((line, index) => ({
      productId: line.rule?.productId ?? null,
      productName: line.rule?.productName ?? '',
      stockUnit: line.rule?.stockUnit ?? '',
      quantity: line.quantity,
      total: worked[index]?.total ?? 0n,
      rule: line.rule?.quantityRule ?? null,
    })),
    new Set(input.removedRules ?? []),
  );
  const lines = worked.map((line, index) => {
    const source = input.lines[index];
    const ruleCut = ruled.cuts[index] ?? 0n;
    const itemTotal = max(line.total - ruleCut, 0n);
    // PRD-08, QD-29: the advance is the product's, never more than the line after its cut.
    let advance = 0n;
    if (source?.paymentPolicy === PaymentPolicy.PartialAdvance && source.policyAdvance !== null) {
      advance = min(toPaisa(source.policyAdvance), itemTotal);
    } else if (source?.paymentPolicy === PaymentPolicy.FullPrepayment) {
      advance = itemTotal;
    }
    return { itemTotal, ruleCut, delivery: line.delivery, advance };
  });
  const subtotal = lines.reduce((sum, line) => sum + line.itemTotal, 0n);
  const orderDiscount = toPaisa(input.discount);
  if (orderDiscount > subtotal) {
    problems.push({
      field: 'discount',
      problem: FieldProblemCode.TooLarge,
      max: Number(fromPaisa(subtotal)),
    });
  }
  if (problems.length > 0) throw new FieldsError(problems);
  const taxes = input.lines.map((line, index) => {
    const rate = line.taxRate === null ? 0n : toPaisa(line.taxRate);
    const itemTotal = lines[index]?.itemTotal ?? 0n;
    if (rate === 0n || itemTotal === 0n) return 0n;
    const share = subtotal > 0n ? (orderDiscount * itemTotal) / subtotal : 0n;
    const base = max(itemTotal - share, 0n);
    return includedTaxOf(base, line.taxRate ?? '0');
  });
  const anyZoneLine = input.lines.some((line) => line.ownDeliveryCharge === null);
  // PRD-08: a prepaid line, or one asking its delivery charge first, asks the order's delivery charge once.
  const deliveryFirst = asksDeliveryFirst(input.lines);
  const zoneCharged =
    delivering && anyZoneLine && input.zoneCharge !== null ? toPaisa(input.zoneCharge) : null;
  const workedOut = (zoneCharged ?? 0n) + lines.reduce((sum, line) => sum + line.delivery, 0n);
  // OD-7, OD-8, QD-7, QD-19, QD-20: delivery free by a running offer (its least order met by the goods after every cut)
  // or by a met rule -- the offer named first -- unless the charge was set by hand. Nothing to waive at ৳0 (QD-21).
  const byHand = delivering && input.deliveryChargeByHand !== null;
  const offer = input.freeDeliveryOffer ?? null;
  const offerFree =
    offer !== null &&
    (offer.minOrder === null || subtotal - orderDiscount >= toPaisa(offer.minOrder));
  const freeBy = offerFree ? DeliveryFreeBy.Offer : ruled.freeDelivery ? DeliveryFreeBy.Rule : null;
  const waived = delivering && !byHand && freeBy !== null ? workedOut : 0n;
  const deliveryCharge = byHand ? toPaisa(input.deliveryChargeByHand ?? '0') : workedOut - waived;
  const grandTotal = subtotal - orderDiscount + deliveryCharge;
  const advance =
    lines.reduce((sum, line) => sum + line.advance, 0n) + (deliveryFirst ? deliveryCharge : 0n);
  const advanceDue = min(advance, grandTotal);
  return {
    lines: lines.map((line, index) => ({
      itemTotal: fromPaisa(line.itemTotal),
      deliveryCharge: fromPaisa(line.delivery),
      advance: fromPaisa(line.advance),
      tax: fromPaisa(taxes[index] ?? 0n),
      ruleDiscount: fromPaisa(line.ruleCut),
    })),
    subtotal: fromPaisa(subtotal),
    zoneCharged: zoneCharged === null ? null : fromPaisa(zoneCharged),
    deliveryCharge: fromPaisa(deliveryCharge),
    discount: fromPaisa(orderDiscount),
    grandTotal: fromPaisa(grandTotal),
    advanceDue: fromPaisa(advanceDue),
    codAmount: fromPaisa(grandTotal - advanceDue),
    deliveryWaived: fromPaisa(waived),
    deliveryFreeBy: waived > 0n ? freeBy : null,
    quantityRules: ruled.rules,
  };
}

/**
 * D4-9: what pricing reads, inside the order's own transaction -- the variants ordered, the zone a thana falls in and
 * the shop's rate per kg -- so an order, the New order screen's quote and (Slice 4.2) the storefront's estimate are all
 * priced from the same reads by `priceOrder`.
 */
@Injectable()
export class OrderPricing {
  constructor(
    @Inject(ORDER_STORE) private readonly orders: OrderStore,
    @Inject(ProductService) private readonly catalogue: ProductService,
    @Inject(LocationService) private readonly locations: LocationService,
    @Inject(DeliveryZoneService) private readonly zones: DeliveryZoneService,
    @Inject(ShopDeliveryRateService) private readonly rates: ShopDeliveryRateService,
    @Inject(OFFER_STORE) private readonly offers: OfferStore,
  ) {}

  /**
   * OD-7, OD-8: the running free delivery offer covering any of these products (the whole shop's, or one holding one
   * of them), with its least order; null when none does.
   */
  async freeDeliveryOfferWithin(
    tx: Transaction,
    tenantId: string,
    productIds: readonly (string | null | undefined)[],
  ): Promise<{ minOrder: string | null } | null> {
    const ids = [...new Set(productIds.filter((id): id is string => typeof id === 'string'))];
    const found = await this.offers.freeDeliveryCovering(tx, tenantId, ids);
    return found === null ? null : { minOrder: found.minOrder };
  }

  /** The thana delivered to, or a refusal naming `locationId`; read before the order's transaction opens. */
  async thanaOf(locationId: number): Promise<ResolvedZoneView['location']> {
    const location = await this.locations.thana(locationId);
    if (!location) {
      throw new FieldsError([
        {
          field: 'locationId',
          problem: ServerFieldProblemCode.NotFound,
          messageKey: 'LocationNotFound',
        },
      ]);
    }
    return location;
  }

  /**
   * Where a shopper's order or estimate goes: the thana it names (read before the order's transaction opens, refused
   * by `locationId` when unknown), or its inside or outside (ONBOARDING-FLOW-DESIGN §7.2); null when it names neither.
   */
  async placeOf(input: {
    locationId?: number | null;
    deliveryChoice?: DeliveryChoice;
  }): Promise<DeliveryPlace | null> {
    if (input.locationId != null) {
      return { kind: 'thana', location: await this.thanaOf(input.locationId) };
    }
    return input.deliveryChoice !== undefined
      ? { kind: 'choice', choice: input.deliveryChoice }
      : null;
  }

  /** ORD-46: the shop's live, orderable variants among these, by id; a stock holder or a retired one is left out. */
  async variantsWithin(
    tx: Transaction,
    tenantId: string,
    variantIds: readonly string[],
  ): Promise<Map<string, OrderableVariant>> {
    const rows = await this.orders.findVariants(tx, tenantId, [...new Set(variantIds)]);
    const sellable = rows.filter((row) => !row.isStockHolder && !row.retired);
    const read = await this.catalogue.orderableWithin(
      tx,
      tenantId,
      sellable.map((row) => row.productId),
    );
    const wanted = new Set(sellable.map((row) => row.variantId));
    const found = read.filter((variant) => wanted.has(variant.variantId) && !variant.archived);
    // CMB-07: a combo with no weight of its own weighs what its parts do, each choice at its heaviest.
    const unweighed = found.filter(
      (variant) => variant.kind === ProductKind.Combo && variant.weightKg === null,
    );
    if (unweighed.length > 0) {
      const figures = comboFigures(
        await this.orders.listComboPartStock(
          tx,
          tenantId,
          unweighed.map((variant) => variant.productId),
        ),
      );
      for (const variant of unweighed) {
        variant.weightKg = figures.get(variant.productId)?.weightKg ?? null;
      }
    }
    return new Map(found.map((variant) => [variant.variantId, variant]));
  }

  /** DLV-02: the zone the place falls in (a thana's, or the one a shopper chose), and the shop's rate per kg, now. */
  async deliveryWithin(
    tx: Transaction,
    tenantId: string,
    place: DeliveryPlace,
  ): Promise<{ zone: ResolvedZoneView['zone']; extraChargePerKg: string }> {
    const zone = await this.zones.placeWithin(tx, tenantId, place);
    return { zone, extraChargePerKg: await this.rates.within(tx, tenantId) };
  }

  price(input: PricingInput): OrderPrice {
    return priceOrder(input);
  }

  /**
   * SFT-20, LND-08, CUS-08 (D4-9), pulled forward for the storefront: each item as it stands now -- its price, its
   * stock, whether it is still sold (Slice 12b: a cart checks its lines here) -- then what delivering the ones that can
   * be ordered to a thana (or, ONBOARDING-FLOW-DESIGN §7.2, to the zone a shopper chose: inside or outside) would cost,
   * and whether they can go there (DLV-06, DLV-07); before either is chosen, the
   * least and most any zone that delivers would charge. Only what is on sale and not sold out is priced (PRD-06,
   * ATR-07); with none, nothing is. Slice 4.8e: a line's add-ons are priced in, as its order will price them, and the
   * tax its total includes is said, so a cart and a checkout show what the order will. Add-ons that no longer fit --
   * an option since removed, a required group now left empty -- are not refused here, since a cart must still open:
   * the line says so (`choicesFit`), and its order would be refused.
   *
   * ONBOARDING-FLOW-DESIGN §7.2: in the seller's preview, `samples` are its sample products as a variant reads, priced
   * by these same rules; they are never the shop's, so the shop's own variants are read without them.
   */
  async estimate(
    tenantId: string,
    input: DeliveryEstimateInput,
    samples: ReadonlyMap<string, OrderableVariant> = NO_SAMPLES,
    unnamed: UnnamedAddOns = 'defaults',
  ): Promise<DeliveryEstimate> {
    const place = await this.placeOf(input);
    return this.orders.run(tenantId, async (tx) => {
      const variants = await this.variantsWithin(
        tx,
        tenantId,
        input.items.map((item) => item.variantId).filter((id) => !samples.has(id)),
      );
      for (const [id, sample] of samples) variants.set(id, sample);
      const lines: PricingLine[] = [];
      const products: OrderableVariant[] = [];
      const items: EstimateLine[] = input.items.map((item) => {
        const variant = variants.get(item.variantId);
        if (!variant?.active) {
          return {
            variantId: item.variantId,
            onSale: false,
            price: null,
            stockState: null,
            available: false,
            itemTotal: null,
            advance: null,
            paymentPolicy: null,
            choicesFit: true,
            ruleDiscount: null,
          };
        }
        const problems: InvalidField[] = [];
        const modifiers = chooseModifiers(
          variant.modifierGroups,
          item.modifiers ?? [],
          (field) => field,
          problems,
          unnamed,
        );
        const worked = priceWithModifiers(variant.price, modifiers);
        const belowZero = toPaisa(worked) < 0n;
        products.push(variant);
        lines.push({
          taxRate: variant.taxClass?.rate ?? null,
          unitPrice: belowZero ? variant.price : worked,
          quantity: item.quantity.toFixed(3),
          itemDiscount: '0.00',
          weightKg: variant.weightKg,
          ownDeliveryCharge: variant.deliveryCharge,
          deliveryMode: variant.deliveryMode,
          paymentPolicy: variant.paymentPolicy,
          policyAdvance: variant.advanceAmount,
          rule: {
            productId: variant.productId,
            productName: variant.productName,
            stockUnit: variant.stockUnit,
            quantityRule: variant.quantityRule,
          },
        });
        return {
          variantId: item.variantId,
          onSale: true,
          price: variant.price,
          stockState: variant.stockState,
          // INV-25 (ORDERS-BEYOND-STOCK OB-1, OB-17): every active variant can be ordered; a line beyond the free stock
          // waits for it (OB-7), so stock never makes a line unavailable.
          available: true,
          itemTotal: null,
          advance: null,
          paymentPolicy: variant.paymentPolicy,
          choicesFit: problems.length === 0 && !belowZero,
          ruleDiscount: null,
        };
      });
      if (lines.length === 0) {
        return {
          lines: items,
          subtotal: '0.00',
          zone: null,
          deliveryCharge: null,
          range: null,
          deliverable: false,
          notDeliveredHere: [],
          taxes: [],
          advance: null,
          quantityRules: [],
          deliveryWaived: '0.00',
          deliveryFreeBy: null,
          freeDelivery: false,
        };
      }
      // OD-7: a running free delivery offer on any of them (a sample product is never in one).
      const freeDeliveryOffer = await this.freeDeliveryOfferWithin(
        tx,
        tenantId,
        products.map((row) => row.productId),
      );
      // The items' own totals and advances, which no zone changes; each rule's cut is in them (QD-10).
      const itemsOnly = priceOrder({
        fulfilmentType: FulfilmentType.Delivery,
        zoneCharge: null,
        extraChargePerKg: '0.00',
        lines,
        discount: '0.00',
        deliveryChargeByHand: null,
        freeDeliveryOffer,
      });
      const pricedLines = itemsOnly.lines.values();
      for (const item of items) {
        if (!item.available) continue;
        const priced = pricedLines.next().value;
        item.itemTotal = priced?.itemTotal ?? null;
        item.advance = priced?.advance ?? null;
        item.ruleDiscount = priced?.ruleDiscount ?? null;
      }
      // QD-7, OD-7: delivery free whatever the place, by a met rule or a running offer's least order met.
      const freeDelivery =
        itemsOnly.quantityRules.some(
          (rule) => rule.met && !rule.removed && rule.kind === QuantityRuleKind.FreeDelivery,
        ) ||
        (freeDeliveryOffer !== null &&
          (freeDeliveryOffer.minOrder === null ||
            toPaisa(itemsOnly.subtotal) >= toPaisa(freeDeliveryOffer.minOrder)));
      const goods = {
        lines: items,
        subtotal: itemsOnly.subtotal,
        quantityRules: itemsOnly.quantityRules,
        freeDelivery,
        // TAX-03: what the items' total includes, a line per class; the delivery charge carries none.
        taxes: taxesOf(
          products.map((row, index) => ({
            taxClassName: row.taxClass?.name ?? null,
            taxRate: row.taxClass?.rate ?? null,
            taxAmount: itemsOnly.lines[index]?.tax ?? '0.00',
          })),
        ),
      };
      const chargeAt = (zoneCharge: string, extraChargePerKg: string): string =>
        priceOrder({
          fulfilmentType: FulfilmentType.Delivery,
          zoneCharge,
          extraChargePerKg,
          lines,
          discount: '0.00',
          deliveryChargeByHand: null,
          freeDeliveryOffer,
        }).deliveryCharge;
      const limitedAway = (zoneId: string): string[] => [
        ...new Set(
          products
            .filter(
              (row) => row.deliveryZoneIds.length > 0 && !row.deliveryZoneIds.includes(zoneId),
            )
            .map((row) => row.productName),
        ),
      ];
      if (place !== null) {
        const { zone, extraChargePerKg } = await this.deliveryWithin(tx, tenantId, place);
        const notDeliveredHere = limitedAway(zone.id);
        const delivered = priceOrder({
          fulfilmentType: FulfilmentType.Delivery,
          zoneCharge: zone.charge,
          extraChargePerKg,
          lines,
          discount: '0.00',
          deliveryChargeByHand: null,
          freeDeliveryOffer,
        });
        return {
          ...goods,
          deliveryWaived: delivered.deliveryWaived,
          deliveryFreeBy: delivered.deliveryFreeBy,
          zone: { id: zone.id, name: zone.label, charge: zone.charge, noDelivery: zone.noDelivery },
          deliveryCharge: delivered.deliveryCharge,
          range: null,
          deliverable: !zone.noDelivery && notDeliveredHere.length === 0,
          notDeliveredHere,
          advance: delivered.advanceDue,
        };
      }
      const extraChargePerKg = await this.rates.within(tx, tenantId);
      const charges = (await this.zones.zonesWithin(tx, tenantId))
        .filter((zone) => !zone.noDelivery && limitedAway(zone.id).length === 0)
        .map((zone) => chargeAt(zone.charge, extraChargePerKg))
        .sort((a, b) => Number(a) - Number(b));
      const from = charges[0];
      const to = charges.at(-1);
      return {
        ...goods,
        deliveryWaived: '0.00',
        deliveryFreeBy: null,
        zone: null,
        deliveryCharge: null,
        range: from !== undefined && to !== undefined ? { from, to } : null,
        deliverable: charges.length > 0,
        notDeliveredHere: [],
        // PRD-08: an advance holding the delivery charge isn't known until the thana is.
        advance: asksDeliveryFirst(lines) ? null : itemsOnly.advanceDue,
      };
    });
  }
}

// An estimate outside the seller's preview has no sample products.
const NO_SAMPLES: ReadonlyMap<string, OrderableVariant> = new Map();

/** PRD-08: a prepaid line, or one asking its delivery charge first, asks the order's delivery charge first too. */
function asksDeliveryFirst(lines: readonly Pick<PricingLine, 'paymentPolicy'>[]): boolean {
  return lines.some(
    (line) =>
      line.paymentPolicy === PaymentPolicy.FullPrepayment ||
      line.paymentPolicy === PaymentPolicy.DeliveryChargeOnly,
  );
}

/** SFT-20, Slice 12b: one item of an estimate as it stands now. */
export interface EstimateLine {
  variantId: string;
  /** PRD-06: still sold; false for one removed, retired or taken off sale, whose other fields are then null. */
  onSale: boolean;
  /** Its price now, so a cart can show one that changed since it was added. */
  price: string | null;
  stockState: StockState | null;
  /** ATR-07: on sale and not sold out; only these are priced, and only these could be ordered. */
  available: boolean;
  /** Its price times its quantity by the order's own rule; null when it is not available. */
  itemTotal: string | null;
  /** PRD-08: the advance its product asks before delivery; null when it is not available. */
  advance: string | null;
  /** PRD-08 (Slice 4.8e): how its product is paid for; null when it is no longer sold. */
  paymentPolicy: PaymentPolicy | null;
  /** MNU-03 (Slice 4.8e): whether the add-ons asked for would be taken; an order for them is refused otherwise. */
  choicesFit: boolean;
  /** QD-10: its share of its product's rule cut; null when it is not available. */
  ruleDiscount: string | null;
}

/** SFT-20: a cart's items as they stand, and their delivery, to a thana or, before one is chosen, as a range. */
export interface DeliveryEstimate {
  /** PRD-08 (Slice 5.8's part 2): the advance an order of these would owe, by the order's own sum; null until known. */
  advance: string | null;
  lines: EstimateLine[];
  /** The available items' total. */
  subtotal: string;
  zone: {
    id: string;
    name: { en: string; bn: string };
    charge: string;
    noDelivery: boolean;
  } | null;
  deliveryCharge: string | null;
  range: { from: string; to: string } | null;
  /** DLV-06, DLV-07: whether the items can go there; a public order to a place they cannot is refused. */
  deliverable: boolean;
  /** DLV-07: the products limited to other zones. */
  notDeliveredHere: string[];
  /** TAX-03 (Slice 4.8e): what the items' total includes, a line per class and rate. */
  taxes: OrderTaxLine[];
  /** QD-10, QD-35: each product's rule as it applies to these items (met or a piece short, the cut). */
  quantityRules: OrderQuantityRule[];
  /** QD-7, OD-7: delivery is free for these items, wherever they go (a met rule, or a running offer's least order met). */
  freeDelivery: boolean;
  /** At a known place: the charge made free, and by what. */
  deliveryWaived: string;
  deliveryFreeBy: DeliveryFreeBy | null;
}

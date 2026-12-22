'use client';

import { beforeCuts, FreeDeliveryValue, RuleLine, RuleRows } from './quantity-rule';
import { discountPercent } from '@lytronix/validators/common';
import { type DeliveryChoice, type PaymentMethod, PaymentPolicy } from '@lytronix/validators/enums';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type {
  DeliveryEstimate,
  DeliveryZoneView,
  PlacedOrder,
  PublicProduct,
  ShopperPaymentMethod,
} from '@/lib/api/storefront-api';
import { totalWith } from '@/lib/cart/cart-check';
import {
  browserCart,
  CART_OPEN,
  type CartLine,
  type ChoicePart,
  estimateItemOf,
  orderItemOf,
} from '@/lib/cart/cart-store';
import {
  deliveryCookieValue,
  deliveryOptions,
  deliveryShown,
  openingChoice,
} from '@/lib/delivery-choice';
import { type Language, money, plainNumber, Words } from '@/lib/i18n/words';
import {
  ADDRESS_MAX,
  lineQuantityText,
  NAME_MAX,
  NOTE_MAX,
  type OrderFieldName,
  orderFieldProblems,
} from '@/lib/order/order-form';
import {
  keepPlacedLine,
  type PlacedSummary,
  placedLineOnOpen,
  summaryOf,
} from '@/lib/order/placed-line';
import { lineImageOf, linkedDesignOf } from '@/lib/product/designs';
import { quantityRule } from '@/lib/product/quantity';
import { nothingToOrder, type Selection, VariantChoice } from '@/lib/product/variant-choice';
import type { ShopChat } from '@/lib/shop/shop-chat';
import {
  type MetaItem,
  trackAddPaymentInfo,
  trackAddToCart,
  trackCustomize,
  trackInitiateCheckout,
  trackPurchase,
} from '@/lib/meta/shop-events';
import { Icon } from '../icon';
import { OrdersPausedBanner } from '../shell';
import { OrdersSoon } from './orders-soon';
import { ChoiceText } from '../order/choice-text';
import { DeliveryWhere } from '../order/delivery-where';
import { LineExtras, NoticeBanner, TaxRows } from '../order/order-parts';
import { AdvanceRows, PayChooser, PayNextHint } from '../order/pay-chooser';
import { PlacedLine, PlacedSheet } from '../order/placed-sheet';
import { PlacedView } from '../order/placed-view';
import { useOrderPlacing } from '../order/use-order-placing';
import { useOrderDraft } from '@/lib/order/use-order-draft';
import { sendVisitStep } from '@/lib/visits/visit-steps';
import {
  DeliveryLine,
  LimitedLine,
  OptionRows,
  optionText,
  PhotoCards,
  PriceRow,
  Quantity,
} from './buy-parts';
import { Gallery } from './gallery';
import {
  Description,
  Facts,
  HowItWorks,
  MorePhotos,
  PayDeliveryChips,
  payKindOf,
  Questions,
  TrustStrip,
} from './one-page-parts';
import { AddOnGroups, AskedFields, ComboInside, usePicks } from './pickers';
import { DeliveryBanner, ShareLinks, ShareSheet, SizeChartSheet } from './sheets';
import { type BrowserOpening, useBrowserOpening } from './use-browser-opening';
import { useDesignChoice } from './use-design-choice';
import { useSettledEstimate } from './use-delivery';
import { BrandIcon } from '@/components/brand-icon';

export interface OnePageViewProps {
  language: Language;
  shopName: string;
  shopPhone: string | null;
  product: PublicProduct;
  /** The product's primary category, as the chip over its name; its page when the storefront shows it. */
  category: { name: string; href: string | null } | null;
  zones: DeliveryZoneView[];
  /** SFT-21: the shop's WhatsApp and Messenger, beside Add to cart; a pay-as-you-go shop has neither (PF-15). */
  chat: ShopChat;
  linkedVariantId: string | null;
  /** DC-3: the design a design card's link names; null for none. */
  linkedDesignId?: string | null;
  /** ONBOARDING-FLOW-DESIGN §7.2: inside or outside as the page opens (the remembered one, else outside). */
  delivery: DeliveryChoice | null;
  initialEstimate: DeliveryEstimate | null;
  /** Slice 9.10: a page Cloudflare's edge keeps; the browser applies the `?v=` link and the choice after the first paint. */
  openInBrowser?: boolean;
  /** WAL-06, SFT-10: how this shop can be paid first; asked for only when the product needs it. */
  methods: ShopperPaymentMethod[];
  /** LND-09: where the order came from -- the product page, or a landing link (`/l/`) the shop shared. */
  source: 'storefront' | 'landing_page';
  /** SFT-16: with the storefront off, a landing link shows only this product -- no cart, no way into the shop. */
  storefrontOn: boolean;
  shareUrl: string;
  /** OPERATOR-CREATED-SHOPS-PLAN CS-10: a shop Lytro created whose seller has not signed in yet takes no orders. */
  ordersPaused?: boolean;
}

/** The page's own line, beside the `ExtraLine` keys, where each line's left-out choices are kept. */
const MAIN_LINE = 0;

/** One more size or design, in the same order (the owner's "add another"). */
interface ExtraLine {
  key: number;
  selection: Selection;
  quantity: number;
}

/** The box on the order form each field's problem belongs to, for the sticky Order to bring the shopper to it. */
const FIELD_BOX: Record<OrderFieldName, string> = {
  customerName: '#order-name',
  phone: '#order-phone',
  deliveryChoice: '.pp-form .dw-zones',
  deliveryAddress: '#order-address',
};

/**
 * What a line's buyer picked, each option with its name as the seller typed it (the owner, 2026-11-27); PD-6: never a
 * design's name, which its photo shows instead.
 */
function choicePartsOf(product: PublicProduct, selection: Selection, words: Words): ChoicePart[] {
  return product.options
    .filter((option) => !option.designs)
    .flatMap((option) => {
      const value = option.values.find((each) => each.id === selection[option.attributeId]);
      return value ? [{ name: option.name, value: optionText(option, value.value, words) }] : [];
    });
}

/** MO-1: cart lines as the items a Meta event names: their variants, how many, and the price each. */
function metaItemsOf(lines: readonly CartLine[]): MetaItem[] {
  return lines.map((line) => ({
    id: line.variantId,
    quantity: line.quantity,
    price: Number(line.price),
  }));
}

/**
 * The one product page (the owner, 2026-11-24; the builder sketch's `pp-page`): the product and its order form on one
 * page, at /p/ and at the landing links (/l/) alike, in the shop's own frame with its header and categories. Lytro's
 * product page -- the gallery, the choices, Add to cart, sharing -- with the landing page's form (LND-06 to LND-12) under
 * the choices, and Bonik's best parts after it: the saving, another size or design in the same order, the trust strip,
 * the description cut short, more photos, how ordering works, the questions and the product's facts. LND-15's and
 * MO-1's pixel events fire on both (the frame loads the shop's pixel on every page).
 */
export function OnePageView(props: OnePageViewProps) {
  const { product } = props;
  const words = useMemo(() => new Words(props.language), [props.language]);
  const choice = useMemo(
    () => new VariantChoice(product.options, product.variants),
    [product.options, product.variants],
  );
  // The owner, 2026-12-21: nothing is picked when the page opens; a link's design only shows its photo first.
  const [selection, setSelection] = useState(() => choice.opening());
  const designs = useDesignChoice(
    product,
    selection,
    linkedDesignOf(product, {
      variantId: props.linkedVariantId,
      designId: props.linkedDesignId ?? null,
    }),
  );
  // ONE-ROW-DESIGNS: what a shopper must still pick (the design, a size, a colour), each by its attribute.
  const unpicked = choice.unpicked(selection);
  const rule = quantityRule(product.stockUnit, product.sharedStock);
  const [quantity, setQuantity] = useState(() => rule.first);
  const [extras, setExtras] = useState<ExtraLine[]>([]);
  const nextKey = useRef(1);
  const [sheet, setSheet] = useState<'size' | 'share' | null>(null);
  const [noteOpen, setNoteOpen] = useState(false);
  const [toast, setToast] = useState(false);
  // ONE-ROW-DESIGNS (the owner, 2026-12-20): Order or Add to cart tapped with a choice left out; the lines on the page
  // then show their errors until each is picked, and a line added later starts with none.
  const [askedLines, setAskedLines] = useState<ReadonlySet<number>>(() => new Set());
  const [placed, setPlaced] = useState<PlacedOrder | null>(null);
  // STOREFRONT-ORDER-FLOW-FIXES §3 (the owner, 2026-12-16): placed on a computer, the placed page replaces this one,
  // brought to the tracking ID; placed on a phone, this page stays with the order in a sheet over it (`of-sheet`) and,
  // once that is closed, the green line above the bar (`of-sheet-closed`), kept for a reload of this page in the tab.
  const [placedWide, setPlacedWide] = useState(false);
  const [kept, setKept] = useState<PlacedSummary | null>(null);
  const [sheetOpen, setSheetOpen] = useState(false);
  // The sticky Order tapped with every box right while the delivery charge for a just-changed choice is on its way: the
  // order goes once the charge is in, as the form's own button (disabled until then) would.
  const [barWaits, setBarWaits] = useState(false);
  const bar = useRef<HTMLDivElement>(null);
  const form = useRef<HTMLDivElement>(null);
  const formStarted = useRef(false);
  const begun = useRef(false);
  // MO-1: a design, colour or size picked here is told to the shop's pixel once a page.
  const customized = useRef(false);
  const pick = (next: Selection) => {
    setSelection(next);
    if (!customized.current) {
      customized.current = true;
      trackCustomize();
    }
  };
  const closeSheet = useCallback(() => {
    setSheet(null);
  }, []);
  // ONBOARDING-FLOW-DESIGN §7.2: inside or outside, outside unless the product only goes inside (DLV-07).
  const options = useMemo(
    () => deliveryOptions(props.zones, [product.deliveryZoneIds]),
    [props.zones, product.deliveryZoneIds],
  );
  const placing = useOrderPlacing({ initialDelivery: props.delivery, source: props.source });
  const { fields, problems, notice } = placing;
  const router = useRouter();
  // Batch 4: an item switched off as the order was placed -- the page reads the product again, so it is gone from it.
  useEffect(() => {
    if (notice?.kind === 'sold_out') router.refresh();
  }, [notice, router]);
  const picks = usePicks(product);

  const variant = choice.variantFor(selection);
  const soldOut = nothingToOrder(product) || !picks.canBeMade;
  // "Add another": a product with choices to make and nothing more asked of each one (no combo, add-ons or questions).
  const severalLines =
    !soldOut &&
    product.options.length > 0 &&
    product.combo === null &&
    product.modifierGroups.length === 0 &&
    product.asked.length === 0;
  const lineOf = (lineSelection: Selection, lineQuantity: number): CartLine | null => {
    const picked = choice.variantFor(lineSelection);
    if (!picked?.available) return null;
    const parts = choicePartsOf(product, lineSelection, words);
    return {
      variantId: picked.id,
      productId: product.id,
      productSlug: product.slug,
      name: product.name,
      choice: parts.map((part) => part.value).join(' · '),
      choiceParts: parts,
      price: picked.price,
      image: lineImageOf(product, picked),
      quantity: lineQuantity,
      stockUnit: product.stockUnit,
      sharedStock: product.sharedStock,
    };
  };
  const first = variant?.available ? lineOf(selection, quantity) : null;
  const main: CartLine | null = first ? { ...first, ...picks.lineFields } : null;
  const more = extras.map((extra) => ({ extra, line: lineOf(extra.selection, extra.quantity) }));
  const lines = main ? [main, ...more.flatMap(({ line }) => (line ? [line] : []))] : [];
  const extrasReady = more.every(({ line }) => line !== null);
  /** Something is still to pick: a design, a size or colour, a must-pick add-on, a combo's choice, or another line's. */
  const choicesLeft = unpicked.length > 0 || picks.unpicked || !extrasReady;

  // Until everything is picked, the charge is asked for the cheapest that can be bought (`opening.ts` asks the same on
  // the server), so inside and outside, the quantity and the ticked add-ons each show what they come to.
  const standIn = lines.length === 0 ? choice.cheapest() : null;
  const estimated = standIn
    ? [
        estimateItemOf({
          variantId: standIn.id,
          quantity,
          modifiers: picks.lineFields.modifiers,
        }),
      ]
    : lines.map(estimateItemOf);
  const answer = useSettledEstimate(
    props.initialEstimate,
    estimated.length > 0 ? estimated : null,
    fields.delivery,
    product.id,
  );
  const { estimate } = answer;
  // MORE-ORDERS-PLAN MO-4: the form as the shopper leaves it, for the seller's incomplete orders (nothing is shown).
  useOrderDraft({
    fields,
    items: lines,
    pageKind: props.source === 'landing_page' ? 'landing' : 'product',
    confirmTapped: placing.tried,
    done: placed !== null,
  });
  // MO-6: the order form came into view, the funnel's "form opened" step.
  useEffect(() => {
    const node = form.current;
    if (!node || typeof IntersectionObserver === 'undefined') return undefined;
    const seen = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          sendVisitStep('form');
          seen.disconnect();
        }
      },
      { threshold: 0.5 },
    );
    seen.observe(node);
    return () => {
      seen.disconnect();
    };
  }, []);
  const { setDelivery } = placing;
  const { openOn } = designs;
  useBrowserOpening(
    props.openInBrowser === true,
    useCallback(
      (opening: BrowserOpening) => {
        const linked = linkedDesignOf(product, {
          variantId: opening.linkedVariantId,
          designId: opening.linkedDesignId,
        });
        if (linked !== null) openOn(linked);
        if (opening.delivery !== null) setDelivery(openingChoice(options, opening.delivery));
      },
      [openOn, product, setDelivery, options],
    ),
  );

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => {
      setToast(false);
    }, 2500);
    return () => {
      clearTimeout(timer);
    };
  }, [toast]);

  const price = variant?.price ?? product.minPrice;
  const worked = lines.reduce(
    (sum, line, at) =>
      sum + (Number(line.price) + (at === 0 ? picks.addOnsPrice : 0)) * line.quantity,
    0,
  );
  // The server's own sum once it has answered for what is picked now (LND-08), the same sum until then.
  const asked =
    answer.settled && estimate && estimate.lines.length === lines.length
      ? estimate.lines.reduce((sum, line) => sum + Number(line.itemTotal), 0)
      : null;
  const itemTotal = asked ?? worked;
  const delivery = fields.delivery;
  // The owner, 2026-12-19: inside or outside shows its own charge at once, before a design is picked too; the server's
  // answer for the choice on the page takes over when it comes.
  const shown = deliveryShown(options, delivery, estimate, answer.settled);
  const exact = shown.charge;
  const range = delivery === null ? (estimate?.range ?? null) : null;
  const undeliverable = shown.undeliverable;
  // PD-25: with neither inside nor outside open, the shop's highest charge and one total, never a range.
  const highest = range === null ? null : Number(range.to);
  // Small-fixes batch 4 (the owner, 2026-12-02: "YES FIX IT"): before a design or size is picked, the summary never reads
  // ৳0 -- it shows the price the page shows (the one price, or the lowest with "থেকে" when they differ) × the quantity.
  // Once a variant is picked its own price takes over; what is ordered and told to Meta is always the picked one.
  const previewing = lines.length === 0 && product.minPrice !== null;
  const previewFrom =
    previewing && product.maxPrice !== null && product.maxPrice !== product.minPrice;
  const shownItems = previewing
    ? (Number(product.minPrice) + picks.addOnsPrice) * quantity
    : itemTotal;
  const shownTotal = shownItems + (exact ?? highest ?? 0);
  // QD-10: each rule as the server priced these lines, once it has answered for them.
  const ruled = asked === null ? undefined : estimate?.quantityRules;
  // What is due on delivery is known only for one price, exactly charged.
  const total = totalWith(shownItems, exact, range);
  const knownTotal = !previewFrom && total.from === total.to ? total.from : null;
  const shownMoney = (value: number) =>
    previewFrom ? words.t('from', { p: money(value) }) : money(value);
  const paysFirst = product.paymentPolicy !== PaymentPolicy.None;
  const paying = paysFirst && props.methods.length > 0;
  const [method, setMethod] = useState<PaymentMethod | null>(props.methods[0]?.method ?? null);
  // Paid whole, prices that differ are owed at the picked one's price, so no amount is said before it is picked.
  const advance =
    paying &&
    estimate?.advance &&
    !(previewFrom && product.paymentPolicy === PaymentPolicy.FullPrepayment)
      ? Number(estimate.advance)
      : null;

  // LND-15: the purchase, with the same ID the server sends, so Meta counts it once (LND-16).
  useEffect(() => {
    if (!placed) return;
    trackPurchase(placed);
  }, [placed]);

  // `of-sheet-closed`: a reload of this page in the same tab brings the green line back; any other arrival forgets it.
  useEffect(() => {
    try {
      const navigation = performance.getEntriesByType('navigation')[0] as
        PerformanceNavigationTiming | undefined;
      const order = placedLineOnOpen(window.sessionStorage, product.id, navigation?.type);
      if (order) setKept(order);
    } catch {
      // No session store: nothing was kept.
    }
  }, [product.id]);

  // The phone's Back closes the sheet: opening it adds a history entry on this same page, Back takes it away.
  useEffect(() => {
    if (!sheetOpen) return undefined;
    const onBack = () => {
      setSheetOpen(false);
    };
    window.addEventListener('popstate', onBack);
    return () => {
      window.removeEventListener('popstate', onBack);
    };
  }, [sheetOpen]);
  const openSheet = () => {
    const state: unknown = window.history.state;
    window.history.pushState(
      { ...(state && typeof state === 'object' ? state : {}), lytroPlacedSheet: true },
      '',
    );
    setSheetOpen(true);
  };
  const closeSheetOfOrder = useCallback(() => {
    const state: unknown = window.history.state;
    if (state && typeof state === 'object' && 'lytroPlacedSheet' in state) window.history.back();
    else setSheetOpen(false);
  }, []);

  /**
   * MO-1, LND-15: the checkout begun, told once: the shopper has started the form and picked what they order, whichever
   * came first, so its items are always the ones picked. The server copies it under the same event ID.
   */
  const tellCheckout = () => {
    if (begun.current || !formStarted.current || lines.length === 0) return;
    begun.current = true;
    trackInitiateCheckout(metaItemsOf(lines), itemTotal);
  };
  useEffect(tellCheckout);
  /** LND-15: the shopper starts the form. */
  const begin = () => {
    formStarted.current = true;
    tellCheckout();
  };

  /**
   * ONE-ROW-DESIGNS (the owner, 2026-12-20: "inform customer to select a design ... like a validation input error"): every
   * choice still to make -- the design, a size or colour, a must-pick add-on, a combo's, another line's -- shows its
   * error at once, and the page goes to the first.
   */
  const choicesReady = (): boolean => {
    // A must-pick add-on is a choice too (`ao-pp-required-nudge`), and a combo's: their errors show with the others.
    const picksReady = picks.ready();
    if (picksReady && !choicesLeft) return true;
    setAskedLines(new Set([MAIN_LINE, ...extras.map((extra) => extra.key)]));
    // The first left out, top to bottom: the design row under the photo, then the buying column's.
    if (designs.needed) designs.nudge();
    else
      requestAnimationFrame(() => {
        document
          .querySelector('.buy .ao-err, .buy .opt.bad, .buy .cunit.bad')
          ?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      });
    return false;
  };

  /** The choices first (ONE-ROW-DESIGNS); then whether what is picked can be had. */
  const readyToBuy = (): boolean => {
    if (!choicesReady()) return false;
    return main !== null && extrasReady;
  };

  const confirm = async () => {
    if (!readyToBuy()) return;
    const order = await placing.place(
      lines.map(orderItemOf),
      paying && method !== null ? { method } : undefined,
    );
    if (!order) return;
    // SFT-07, LND-10: an advance goes straight to the payment page; MO-1: told to the pixel on the shop's next page.
    if (order.payment) {
      trackAddPaymentInfo(metaItemsOf(lines), Number(order.grandTotal));
      window.location.assign(order.payment.paymentUrl);
      return;
    }
    setPlaced(order);
    // The sticky bar shows on a phone and a tablet only (under the computer layout), so it tells which this is.
    const onPhone = bar.current !== null && window.getComputedStyle(bar.current).display !== 'none';
    if (!onPhone) {
      setPlacedWide(true);
      return;
    }
    const summary = summaryOf(order);
    try {
      keepPlacedLine(window.sessionStorage, product.id, summary);
    } catch {
      // No session store: the line lives as long as the page.
    }
    placing.startAnother();
    setKept(summary);
    openSheet();
  };

  const addToCart = () => {
    if (!readyToBuy()) return;
    const cart = browserCart();
    if (lines.every((line) => cart.add(line))) {
      setToast(true);
      trackAddToCart(metaItemsOf(lines));
    }
  };

  const scrollToForm = () => {
    // PD-4: before a photo is tapped, Order shows the photos to choose from.
    if (designs.needed) {
      designs.nudge();
      return;
    }
    const target = form.current;
    const scroller = target?.closest('.scroll');
    if (target && scroller) scroller.scrollTo({ top: target.offsetTop - 72, behavior: 'smooth' });
    else target?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  // Everything the order needs but the delivery charge's answer, which only takes a moment after a choice changes. With a
  // choice left out the button works too: tapped, it says which.
  const readyButCharge =
    (main !== null || choicesLeft) &&
    !soldOut &&
    (!paysFirst || (paying && method !== null)) &&
    !undeliverable &&
    !placing.placing;
  const canConfirm = readyButCharge && (choicesLeft || answer.settled);

  /**
   * The sticky bar's Order (the owner, 2026-12-16: it took the shopper back to the form even with every box filled). With
   * every field right it orders, as the form's own button does; with one missing it brings the shopper to that box, not
   * to the top of the form; before anything is typed it brings them to the form, with nothing marked red.
   */
  const orderFromBar = () => {
    // The choices sit above the form, so theirs are the first errors (ONE-ROW-DESIGNS).
    if (!choicesReady()) return;
    const wrong = orderFieldProblems(placing.fields);
    if (wrong.length === 0) {
      if (canConfirm) {
        void confirm();
        return;
      }
      // An order already on its way: a second tap sends nothing (SFT-06).
      if (placing.placing) return;
      // Only the delivery charge is still coming: the order goes the moment it is in (below).
      if (readyButCharge) {
        setBarWaits(true);
        return;
      }
      // The fields are right but the order still waits on a choice by the button (the wallet for an advance, a place it
      // can't go): the button and what it waits on.
      document.querySelector('.pp-cta')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      return;
    }
    // Inside or outside Dhaka may come chosen from an earlier visit (SFT-20), so only what was typed counts as started.
    const typed =
      placing.fields.customerName.trim() !== '' ||
      placing.fields.phone.trim() !== '' ||
      placing.fields.deliveryAddress.trim() !== '';
    const missing = wrong[0];
    const first = typed && missing ? document.querySelector<HTMLElement>(FIELD_BOX[missing]) : null;
    if (!first) {
      scrollToForm();
      return;
    }
    first.scrollIntoView({ behavior: 'smooth', block: 'center' });
    if (first instanceof HTMLInputElement || first instanceof HTMLTextAreaElement)
      first.focus({ preventScroll: true });
  };
  const callShop = props.shopPhone ? (
    <a className="btn ghost sm" href={`tel:${props.shopPhone}`}>
      <Icon name="phone" /> {words.t('e48CallShop')}
    </a>
  ) : null;

  let banner = null;
  if (paysFirst && !paying && !soldOut) {
    banner = (
      <>
        <NoticeBanner
          tone="warn"
          title={words.t('pay58NoneT')}
          text={
            product.paymentPolicy === PaymentPolicy.PartialAdvance && product.advanceAmount !== null
              ? words.t('pay58NoneOne', { p: product.name, n: plainNumber(product.advanceAmount) })
              : words.t('pay58NoneOneAny', { p: product.name })
          }
        />
        {callShop ? <div style={{ display: 'flex', gap: 8 }}>{callShop}</div> : null}
      </>
    );
  } else if (notice?.kind === 'sold_out') {
    // Batch 4 (the owner: "no stock info"): what was switched off as the order was placed is gone from the page once
    // it is read again; the shopper is told only that it changed.
    banner = (
      <div className="banner info">
        <span>{words.t('pp_updated')}</span>
      </div>
    );
  } else if (notice?.kind === 'advance') {
    banner = (
      <NoticeBanner tone="warn" title={words.t('e48FailT')} text={words.t('pay58MethodGone')} />
    );
  } else if (notice?.kind === 'no_method' || notice?.kind === 'cap') {
    banner = (
      <>
        <NoticeBanner
          tone="warn"
          title={words.t(notice.kind === 'cap' ? 'pay58CapT' : 'pay58NoneT')}
          text={words.t(notice.kind === 'cap' ? 'pay58CapP' : 'pay58NoneLate')}
        />
        {callShop ? <div style={{ display: 'flex', gap: 8 }}>{callShop}</div> : null}
      </>
    );
  } else if (notice?.kind === 'busy') {
    banner = <NoticeBanner tone="warn" title={words.t('e48BusyT')} text={words.t('e48BusyP')} />;
  } else if (notice?.kind === 'paused') {
    // D9-14 (Slice 9.9): the order was refused because orders can't be saved for a few minutes; trying again later works.
    banner = <OrdersPausedBanner words={words} role="alert" />;
  } else if (notice?.kind === 'failed' || notice?.kind === 'recheck') {
    banner = <NoticeBanner tone="bad" title={words.t('e48FailT')} text={words.t('e48FailP')} />;
  } else if (problems.length > 0) {
    banner = (
      <div className="banner bad" role="alert">
        <Icon name="warn" />
        <span>{words.t('err_fix', { n: problems.length })}</span>
      </div>
    );
  }

  const sizeChartLink = product.sizeChart ? (
    <button
      type="button"
      className="lnk"
      onClick={() => {
        setSheet('size');
      }}
    >
      <Icon name="ruler" /> {words.t('size_chart')}
    </button>
  ) : null;
  const regularPrice = (variant ? variant.regularPrice : product.minRegularPrice) ?? null;
  const shownRegular =
    price !== null && regularPrice !== null && Number(regularPrice) > Number(price)
      ? regularPrice
      : null;
  // SB-21: the saving rounded down, as every card says it; a combo's own saving stays in its price row.
  const off =
    shownRegular !== null && price !== null && product.combo === null
      ? discountPercent(price, shownRegular)
      : 0;
  const cod = payKindOf(product) === 'cod';
  const whatsapp = props.chat.whatsapp;
  const messenger = props.chat.messenger;
  const sideButtons = [
    props.storefrontOn ? (
      <button key="cart" type="button" className="btn ghost" onClick={addToCart}>
        {words.t('add')}
      </button>
    ) : null,
    whatsapp ? (
      <a
        key="wa"
        className="btn ghost pp-wa"
        href={whatsapp.href}
        target="_blank"
        rel="noopener noreferrer"
      >
        <BrandIcon name="whatsapp" />
        {words.t('whatsapp')}
      </a>
    ) : null,
    messenger ? (
      <a
        key="ms"
        className="btn ghost"
        href={messenger.href}
        target="_blank"
        rel="noopener noreferrer"
      >
        <BrandIcon name="messenger" />
        {words.t('messenger')}
      </a>
    ) : null,
  ].filter((button) => button !== null);

  // The sticky Order's wait for the delivery charge: once it is in, the order goes, if it still can.
  useEffect(() => {
    if (!barWaits || !answer.settled) return;
    setBarWaits(false);
    if (canConfirm) void confirm();
  }, [barWaits, answer.settled, canConfirm, confirm]);

  if (placed && placedWide) {
    return (
      <PlacedView
        language={props.language}
        orderNumber={placed.orderNumber}
        trackingId={placed.trackingId}
        codAmount={placed.codAmount}
        items={placed.items}
        landing
        bringToTracking
      />
    );
  }

  return (
    <>
      <div className="pdp pp">
        <Gallery
          product={product}
          words={words}
          index={designs.photoAt}
          onIndex={designs.setPhotoAt}
          badge={off > 0 ? `−${String(off)}%` : null}
          designs={
            designs.cells.length > 0
              ? {
                  cells: designs.cells,
                  pickedId: designs.designId,
                  missing: designs.missing,
                  rowRef: designs.cardsRef,
                  error: words.t('pick_design'),
                  onPick: (cell) => {
                    const card = designs.cards.find((each) => each.at === cell.at);
                    if (card) pick(designs.tap(card, selection));
                  },
                }
              : null
          }
        />
        <div className="buy">
          <div className="top">
            {props.category ? (
              props.category.href ? (
                <a className="pp-cat" href={props.category.href}>
                  {props.category.name}
                </a>
              ) : (
                <span className="pp-cat">{props.category.name}</span>
              )
            ) : null}
            <h1 className="pt">{product.name}</h1>
            <PriceRow product={product} variant={variant} words={words} takaSaving />
            <PayDeliveryChips product={product} zones={props.zones} words={words} />
            {product.quantityRule ? (
              <RuleLine rule={product.quantityRule} unit={product.stockUnit} words={words} />
            ) : null}
          </div>
          {answer.busy ? (
            // Slice 9.10 (`p910-busy-delivery`): a charge the server was too busy to work out says so, with Try again.
            <DeliveryLine
              estimate={estimate}
              areaSet={delivery !== null}
              words={words}
              onArea={scrollToForm}
              busy={{ onRetry: answer.retry }}
            />
          ) : null}
          {/* ONE-ROW-DESIGNS: on a computer the row stands at the photo's left, so its error is said here. */}
          {designs.missing ? (
            <div className="pp-cerr wide" role="alert">
              <Icon name="alert" />
              {words.t('pick_design')}
            </div>
          ) : null}
          {/* The owner, 2026-12-15 (`ao-pp`), ONE-ROW-DESIGNS: the add-ons first in the buying column, before the size. */}
          {soldOut ? null : (
            <AddOnGroups product={product} picks={picks} quantity={quantity} words={words} />
          )}
          <OptionRows
            product={product}
            choice={choice}
            selection={selection}
            words={words}
            onPick={(attributeId, valueId) => {
              pick(choice.pick(selection, attributeId, valueId));
            }}
            sizeChartLink={sizeChartLink}
            missing={askedLines.has(MAIN_LINE) ? unpicked : []}
          />
          <ComboInside product={product} picks={picks} words={words} />
          {product.deliveryZoneIds.length > 0 ? (
            <LimitedLine product={product} zones={props.zones} words={words} />
          ) : null}
          {soldOut ? null : (
            <Quantity
              value={quantity}
              unit={product.stockUnit}
              sharedStock={product.sharedStock}
              words={words}
              onChange={setQuantity}
            />
          )}
          {soldOut ? null : <AskedFields product={product} picks={picks} words={words} />}
          {extras.map((extra) => (
            <ExtraLineBox
              key={extra.key}
              product={product}
              choice={choice}
              extra={extra}
              asked={askedLines.has(extra.key)}
              words={words}
              onChange={(next) => {
                setExtras((all) => all.map((each) => (each.key === next.key ? next : each)));
              }}
              onRemove={() => {
                setExtras((all) => all.filter((each) => each.key !== extra.key));
              }}
            />
          ))}
          {severalLines ? (
            <button
              type="button"
              className="pp-another"
              onClick={() => {
                setExtras((all) => [
                  ...all,
                  { key: nextKey.current++, selection: choice.opening(), quantity: rule.first },
                ]);
              }}
            >
              <Icon name="plus" />
              {words.t('pp_another')}
            </button>
          ) : null}
        </div>
      </div>

      {props.ordersPaused === true ? (
        <OrdersSoon language={props.language} shareUrl={props.shareUrl} />
      ) : soldOut ? null : (
        <div className="two pp-form">
          <div className="ofrm" ref={form} onFocus={begin}>
            <div className="pp-fh">
              <h2>{words.t('pp_form_t')}</h2>
              <p>{words.t(cod ? 'pp_form_s' : 'pp_form_s_adv')}</p>
            </div>
            {banner}
            <div className="card2">
              <div className="field">
                <label htmlFor="order-name">{words.t('name')}</label>
                <input
                  id="order-name"
                  className={problems.includes('customerName') ? 'input bad' : 'input'}
                  autoComplete="name"
                  maxLength={NAME_MAX}
                  placeholder={words.t('name_ph')}
                  value={fields.customerName}
                  onChange={(event) => {
                    placing.setField('customerName', event.target.value);
                  }}
                />
                {problems.includes('customerName') ? (
                  <div className="err">{words.t('err_name')}</div>
                ) : null}
              </div>
              <div className="field">
                <label htmlFor="order-phone">{words.t('phone_')}</label>
                {/* The owner, 2026-11-25: no fixed +88 before the box; the number is typed from 0, as people write it. */}
                <input
                  id="order-phone"
                  className={problems.includes('phone') ? 'input bad' : 'input'}
                  inputMode="tel"
                  autoComplete="tel-national"
                  placeholder="01XXXXXXXXX"
                  value={fields.phone}
                  onChange={(event) => {
                    placing.setField('phone', event.target.value);
                  }}
                />
                {problems.includes('phone') ? (
                  <div className="err">{words.t('err_phone')}</div>
                ) : null}
              </div>
              <DeliveryWhere
                options={options}
                chosen={delivery}
                words={words}
                error={problems.includes('deliveryChoice') ? words.t('dw_err') : null}
                onChoose={(next) => {
                  placing.setDelivery(next);
                  // SFT-20: the choice every product page and the cart price delivery by next.
                  document.cookie = deliveryCookieValue(next);
                }}
              />
              <div className="field">
                <label htmlFor="order-address">{words.t('co_address')}</label>
                <textarea
                  id="order-address"
                  className="textarea"
                  autoComplete="street-address"
                  maxLength={ADDRESS_MAX}
                  placeholder={words.t('dw_address_ph')}
                  value={fields.deliveryAddress}
                  onChange={(event) => {
                    placing.setField('deliveryAddress', event.target.value);
                  }}
                />
                {problems.includes('deliveryAddress') ? (
                  <div className="err">{words.t('err_addr')}</div>
                ) : null}
              </div>
              {noteOpen || fields.shopperNote !== '' ? (
                <div className="field">
                  <label htmlFor="order-comments">{words.t('comments')}</label>
                  <textarea
                    id="order-comments"
                    className="textarea"
                    maxLength={NOTE_MAX}
                    value={fields.shopperNote}
                    onChange={(event) => {
                      placing.setField('shopperNote', event.target.value);
                    }}
                  />
                </div>
              ) : (
                <button
                  type="button"
                  className="lnk pp-note"
                  onClick={() => {
                    setNoteOpen(true);
                  }}
                >
                  {words.t('pp_note')}
                </button>
              )}
            </div>
          </div>
          <div className="side">
            <div className="card2">
              <h3>{words.t('co_summary')}</h3>
              {lines.map((line, at) => (
                <div className="cl" key={at}>
                  {line.image ? (
                    <img className="th photo" src={line.image} alt="" />
                  ) : (
                    <span className="th">{Array.from(product.name.trim())[0]}</span>
                  )}
                  <div className="b">
                    <div className="nm">{product.name}</div>
                    <div className="vr">
                      {line.choice ? (
                        <>
                          <ChoiceText parts={line.choiceParts} text={line.choice} />
                          {` × ${lineQuantityText(line, words)}`}
                        </>
                      ) : (
                        `× ${lineQuantityText(line, words)}`
                      )}
                    </div>
                    {at === 0 ? (
                      <LineExtras
                        parts={picks.lineFields.partsText}
                        addOns={picks.lineFields.addOns?.map((row) => ({
                          name: row.name,
                          price: row.priceChange,
                        }))}
                        count={line.quantity}
                        withMoney={false}
                        answers={picks.lineFields.answers}
                        words={words}
                      />
                    ) : null}
                  </div>
                </div>
              ))}
              <div className="sum">
                <div className="r">
                  <span className="k">{words.t('item_total')}</span>
                  <span>{shownMoney(previewing ? shownItems : beforeCuts(shownItems, ruled))}</span>
                </div>
                {/* QD-10: the nudge while short, the cut as its own line once met. */}
                {previewing ? null : <RuleRows rules={ruled ?? []} words={words} />}
                <div className="r">
                  <span className="k">
                    {words.t('delivery')}
                    {exact !== null && shown.zone ? ` · ${words.pick(shown.zone.name)}` : ''}
                  </span>
                  {estimate?.freeDelivery === true && !previewing ? (
                    <FreeDeliveryValue waived={estimate.deliveryWaived ?? null} words={words} />
                  ) : (
                    <span>
                      {exact !== null ? money(exact) : highest !== null ? money(highest) : '—'}
                    </span>
                  )}
                </div>
                <div className="r total">
                  <span>{words.t('grand_total')}</span>
                  <span className="price">{shownMoney(shownTotal)}</span>
                </div>
                <TaxRows taxes={estimate?.taxes ?? []} words={words} />
                {paying ? <AdvanceRows advance={advance} total={knownTotal} words={words} /> : null}
              </div>
              {undeliverable && estimate ? (
                <DeliveryBanner estimate={estimate} words={words} shopPhone={props.shopPhone} />
              ) : null}
              {paying ? (
                <PayChooser
                  methods={props.methods}
                  chosen={method}
                  advance={advance}
                  words={words}
                  onChoose={setMethod}
                />
              ) : null}
              <button
                type="button"
                className="btn primary lg block pp-cta"
                disabled={!canConfirm}
                aria-busy={placing.placing}
                onClick={() => {
                  void confirm();
                }}
              >
                {!paying
                  ? words.t('confirm_order')
                  : advance === null
                    ? words.t('pay58PlaceAny')
                    : words.t('place_adv', { n: plainNumber(advance) })}
                {!paying && cod ? (
                  <small>{words.t('pp_pay_arrive', { n: shownMoney(shownTotal) })}</small>
                ) : null}
              </button>
              {paying ? <PayNextHint words={words} /> : null}
              <div className="pp-track">
                <Icon name="check" />
                {words.t('pp_track')}
              </div>
              {sideButtons.length > 0 ? (
                <div className={sideButtons.length > 1 ? 'pp-alt' : 'pp-alt one'}>
                  {sideButtons}
                </div>
              ) : null}
            </div>
          </div>
        </div>
      )}

      <TrustStrip product={product} zones={props.zones} words={words} />
      {product.description ? <Description text={product.description} words={words} /> : null}
      <div className="pp-share">
        <button
          type="button"
          className="btn ghost sm"
          onClick={() => {
            setSheet('share');
          }}
        >
          <Icon name="share" />
          {words.t('share')}
        </button>
        <ShareLinks url={props.shareUrl} words={words} small />
      </div>
      <MorePhotos product={product} words={words} />
      <HowItWorks product={product} words={words} />
      {soldOut ? null : (
        <Questions
          product={product}
          zones={props.zones}
          severalLines={severalLines}
          words={words}
        />
      )}
      <Facts
        product={product}
        variant={variant}
        category={props.category?.name ?? null}
        shopName={props.shopName}
        zones={props.zones}
        words={words}
      />

      {soldOut || props.ordersPaused === true ? null : (
        <>
          {kept && !sheetOpen ? (
            <PlacedLine trackingId={kept.trackingId} words={words} onOpen={openSheet} />
          ) : null}
          {/* `of-bar` (the owner, 2026-12-16: "the sticky order button should not render the amount instead give add
              cart button here", "add to cart button with icon and order button in same line"): one row, no amount --
              the total lives on the form's own button. With the storefront off (a /l/ link alone) there is no cart, so
              Order alone, full width (`of-bar-landing`). */}
          <div className="buybar pp-bar" ref={bar}>
            {props.storefrontOn ? (
              <button type="button" className="btn ghost pp-cart" onClick={addToCart}>
                <Icon name="cart" />
                {words.t('add')}
              </button>
            ) : null}
            <button type="button" className="btn primary" onClick={orderFromBar}>
              {words.t('order_now')}
            </button>
          </div>
        </>
      )}
      {kept && sheetOpen ? (
        <PlacedSheet order={kept} words={words} onClose={closeSheetOfOrder} />
      ) : null}

      {toast ? (
        <div className="toast" role="status">
          <Icon name="check" />
          <span>{words.t('added')}</span>
          <button
            type="button"
            className="btn"
            onClick={() => {
              setToast(false);
              window.dispatchEvent(new Event(CART_OPEN));
            }}
          >
            {words.t('view_cart')}
          </button>
        </div>
      ) : null}
      {sheet === 'size' && product.sizeChart ? (
        <SizeChartSheet chart={product.sizeChart} words={words} onClose={closeSheet} />
      ) : null}
      {sheet === 'share' ? (
        <ShareSheet url={props.shareUrl} words={words} onClose={closeSheet} />
      ) : null}
    </>
  );
}

/** One more size or design: its own photos to choose from, its options, its quantity, and Remove. It opens with nothing
    picked, as the page does, and says what is left out the same way (the owner, 2026-12-21). */
function ExtraLineBox({
  product,
  choice,
  extra,
  asked,
  words,
  onChange,
  onRemove,
}: {
  product: PublicProduct;
  choice: VariantChoice;
  extra: ExtraLine;
  /** Order or Add to cart was tapped while this line was on the page. */
  asked: boolean;
  words: Words;
  onChange: (next: ExtraLine) => void;
  onRemove: () => void;
}) {
  const designs = useDesignChoice(product, extra.selection);
  return (
    <div className="pp-line2">
      <div className="pp-line2-hd">
        <span>{words.t('pp_second')}</span>
        <button type="button" className="lnk" onClick={onRemove}>
          {words.t('pp_remove')}
        </button>
      </div>
      <PhotoCards
        product={product}
        cards={designs.cards}
        designId={designs.designId}
        tapped={designs.tapped}
        nudge={designs.nudging}
        missing={asked && designs.needed}
        words={words}
        cardsRef={designs.cardsRef}
        onTap={(card) => {
          onChange({ ...extra, selection: designs.tap(card, extra.selection) });
        }}
      />
      <OptionRows
        product={product}
        choice={choice}
        selection={extra.selection}
        words={words}
        onPick={(attributeId, valueId) => {
          onChange({ ...extra, selection: choice.pick(extra.selection, attributeId, valueId) });
        }}
        missing={asked ? choice.unpicked(extra.selection) : []}
        sizeChartLink={null}
      />
      <Quantity
        value={extra.quantity}
        unit={product.stockUnit}
        sharedStock={product.sharedStock}
        words={words}
        onChange={(value) => {
          onChange({ ...extra, quantity: value });
        }}
      />
    </div>
  );
}

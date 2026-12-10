import {
  code128,
  formatPrintedAt,
  labelCode,
  labelCourier,
  labelId,
  labelItemParts,
  labelWeightKg,
  monogramLetter,
} from '@lytronix/validators/common';
import { currentLanguage } from '../i18n';
import type { Named, Order } from '../hub/model';
import { localPhone, taka } from '../hub/rules';
import { pw, pwCount } from './words';

/** The shop as its label heads it: the logo or its letter, the name and the support phone. */
export interface LabelShop {
  name: string;
  slug: string;
  phone: string | null;
  logo: string | null;
}

/**
 * Everything one label prints, as the web's OrderLabel reads it (TENANT-DASHBOARD-DESIGN §7.47; the rules shared in
 * @lytronix/validators' courier-label): the barcode's and QR's code, the facts beside the QR, the customer, the cash to
 * collect, the items (on the 3 × 3 and the rolls) and when it was printed.
 */
export interface LabelFacts {
  shopName: string;
  shopPhone: string | null;
  logo: string | null;
  letter: string;
  /** What the barcode and the QR hold, and the barcode's modules (1 a bar). */
  code: string;
  modules: string;
  facts: { name: string; value: string }[];
  person: { name: string; value: string }[];
  codLabel: string;
  cod: string;
  /** "2টি আইটেম: …", its items each as a name, its details and "×qty". */
  items: {
    before: string;
    after: string;
    list: { name: string; details: string[]; quantity: string }[];
  };
  printed: string;
}

const named = (place: Named): string => (currentLanguage() === 'bn' ? place.nameBn : place.nameEn);

/** The customer's address on the label: what they wrote, then the area and the district; the counter for a counter sale. */
export function labelAddress(order: Order): string {
  if (order.fulfilmentType !== 'delivery') return pw('atCounter');
  return [
    order.deliveryAddress,
    order.location ? named(order.location) : null,
    order.district ? named(order.district) : null,
  ]
    .filter(Boolean)
    .join(', ');
}

/** A label's facts for one order, printed at `printedAt` (the same on every label of a batch). */
export function labelFactsOf(order: Order, shop: LabelShop, printedAt: string): LabelFacts {
  const code = labelCode(order);
  const weight = labelWeightKg(order);
  const phone = order.customerPhone
    ? (localPhone(order.customerPhone) ?? order.customerPhone)
    : null;
  const shopPhone = shop.phone ? (localPhone(shop.phone) ?? shop.phone) : null;
  // The sentence's own words around the list, as the language puts them.
  const [before = '', after = ''] = pwCount('labelItems', 'labelItemsOne', order.items.length, {
    items: '\u0000',
  }).split('\u0000');
  let modules: string;
  try {
    modules = code128(code);
  } catch {
    // A consignment ID outside Code 128's set B (never seen): the QR still carries it.
    modules = '';
  }
  return {
    shopName: shop.name,
    shopPhone,
    logo: shop.logo,
    letter: monogramLetter(shop.name, shop.slug),
    code,
    modules,
    facts: [
      { name: pw('labelOrder'), value: order.orderNumber },
      { name: pw('labelCourier'), value: labelCourier(order) ?? '—' },
      { name: pw('labelId'), value: labelId(order) ?? '—' },
      { name: pw('labelWeight'), value: weight === null ? '—' : `${String(weight)} kg` },
    ],
    person: [
      {
        name: pw('labelName'),
        value: order.customerErased ? pw('erased') : (order.customerName ?? '—'),
      },
      { name: pw('labelPhone'), value: phone ?? '—' },
      { name: pw('labelAddress'), value: labelAddress(order) || '—' },
    ],
    codLabel: pw('labelCod'),
    cod: taka(order.due),
    items: { before, after, list: order.items.map((item) => labelItemParts(item)) },
    printed: pw('labelPrinted', { at: formatPrintedAt(printedAt) }),
  };
}

import { describe, expect, it } from 'vitest';
import type { Order, OrderSummary } from '../src/hub/model';
import { choicesOf } from '../src/hub/rules';
import {
  blankRaster,
  ESCPOS_BAND_ROWS,
  escposJob,
  fromBase64,
  ink,
  jobOf,
  pictureWidth,
  rowBytes,
  toBase64,
  tsplJob,
} from '../src/print/encode';
import { labelAddress, labelFactsOf } from '../src/print/facts';
import { printFailure } from '../src/print/failure';
import { firstLanguage, otherLanguage, PAPER_SIZES, savedPrinterOf } from '../src/print/paper';
import { kindOf, mayBePrinter, printerLists, type BluetoothDevice } from '../src/print/printers';
import { allOrNone, pickStateOf, toggled } from '../src/print/select';
import { afterTest, firstTest } from '../src/print/setup';

// SELLER-APP-PLAN SA-12, SA-20, SA-21: the label goes as a picture, in TSPL to a sticker printer and ESC/POS to a roll
// printer; a test print that brings nothing tries the other language once.

const text = (bytes: Uint8Array, from = 0, to = bytes.length): string =>
  String.fromCharCode(...bytes.subarray(from, to));

/** Where `needle` (ASCII) first sits in `bytes`. */
function indexOf(bytes: Uint8Array, needle: string, from = 0): number {
  outer: for (let at = from; at <= bytes.length - needle.length; at += 1) {
    for (let i = 0; i < needle.length; i += 1)
      if (bytes[at + i] !== needle.charCodeAt(i)) continue outer;
    return at;
  }
  return -1;
}

describe('the paper (C-55)', () => {
  it('draws a sticker inside its edges and a roll at its printhead: 384 and 576 dots at 203 dpi', () => {
    expect(PAPER_SIZES['23']).toMatchObject({ kind: 'sticker', dotsWide: 384, dotsHigh: 576 });
    expect(PAPER_SIZES['33']).toMatchObject({ kind: 'sticker', dotsWide: 576, dotsHigh: 576 });
    expect(PAPER_SIZES.roll58).toMatchObject({
      kind: 'roll',
      widthMm: 58,
      dotsWide: 384,
      dotsHigh: null,
    });
    expect(PAPER_SIZES.roll80).toMatchObject({
      kind: 'roll',
      widthMm: 80,
      dotsWide: 576,
      dotsHigh: null,
    });
    expect(pictureWidth('roll58', 'escpos')).toBe(384);
    expect(pictureWidth('roll80', 'escpos')).toBe(576);
    expect(pictureWidth('33', 'tspl')).toBe(576);
    expect(pictureWidth('23', 'escpos')).toBe(384);
  });

  it('tries stickers in TSPL and rolls in ESC/POS first', () => {
    expect(firstLanguage('23')).toBe('tspl');
    expect(firstLanguage('33')).toBe('tspl');
    expect(firstLanguage('roll58')).toBe('escpos');
    expect(firstLanguage('roll80')).toBe('escpos');
    expect(otherLanguage('tspl')).toBe('escpos');
  });

  it('reads a remembered printer back, and nothing from a broken one', () => {
    const kept = {
      address: '66:22:B3:01:9C:4F',
      name: 'MPT-II',
      paper: 'roll58',
      language: 'escpos',
    };
    expect(savedPrinterOf(JSON.stringify(kept))).toEqual(kept);
    expect(savedPrinterOf(null)).toBeNull();
    expect(savedPrinterOf('{')).toBeNull();
    expect(savedPrinterOf(JSON.stringify({ ...kept, paper: '44' }))).toBeNull();
    expect(savedPrinterOf(JSON.stringify({ ...kept, language: 'zpl' }))).toBeNull();
  });
});

describe('a picture (one bit a dot)', () => {
  it('packs eight dots a byte from the left, each row padded to a whole byte', () => {
    expect(rowBytes(384)).toBe(48);
    expect(rowBytes(576)).toBe(72);
    expect(rowBytes(609)).toBe(77);
    const picture = blankRaster(10, 2);
    expect(picture.bits).toHaveLength(4);
    ink(picture, 0, 0);
    ink(picture, 9, 0);
    ink(picture, 3, 1);
    expect([...picture.bits]).toEqual([0b10000000, 0b01000000, 0b00010000, 0]);
  });

  it('crosses the bridge as base64 and back unchanged', () => {
    for (const length of [0, 1, 2, 3, 4, 5, 257]) {
      const bytes = Uint8Array.from({ length }, (_, at) => (at * 37 + 11) & 0xff);
      const there = toBase64(bytes);
      expect(there).toBe(Buffer.from(bytes).toString('base64'));
      expect([...fromBase64(there)]).toEqual([...bytes]);
    }
  });
});

describe('TSPL (sticker printers)', () => {
  it('sets a 3 × 3 sticker: SIZE, GAP, one BITMAP centred, then PRINT', () => {
    const picture = blankRaster(576, 576);
    ink(picture, 0, 0);
    const job = tsplJob([picture], '33', 2);
    const head = text(job, 0, indexOf(job, 'BITMAP'));
    expect(head).toBe(
      'SIZE 76.2 mm,76.2 mm\r\nGAP 2 mm,0 mm\r\nDIRECTION 1,0\r\nREFERENCE 0,0\r\nCLS\r\n',
    );
    // 76.2 mm is 609.6 dots: the 576-dot picture sits 17 dots in from each edge, 72 bytes a row, 576 rows.
    const command = 'BITMAP 17,17,72,576,0,';
    const at = indexOf(job, command);
    expect(at).toBeGreaterThan(0);
    const data = job.subarray(at + command.length, at + command.length + 72 * 576);
    // TSPL inks a 0 bit: the inked corner is 0, the paper 1.
    expect(data[0]).toBe(0b01111111);
    expect(data[1]).toBe(0xff);
    expect(text(job, at + command.length + 72 * 576)).toBe('\r\nPRINT 1,2\r\n');
  });

  it('sets a 2 × 3 sticker: 50.8 by 76.2 mm, the 384 × 576 picture centred', () => {
    const job = tsplJob([blankRaster(384, 576)], '23');
    expect(text(job, 0, 22)).toBe('SIZE 50.8 mm,76.2 mm\r\n');
    expect(indexOf(job, 'GAP 2 mm,0 mm\r\n')).toBeGreaterThan(0);
    expect(indexOf(job, 'BITMAP 11,17,48,576,0,')).toBeGreaterThan(0);
    expect(text(job, job.length - 13)).toBe('\r\nPRINT 1,1\r\n');
  });

  it('prints each label of a batch, and a roll (tried in TSPL) as long as its picture, with no gap', () => {
    const job = tsplJob([blankRaster(384, 400), blankRaster(384, 160)], 'roll58');
    expect(indexOf(job, 'SIZE 58 mm,50 mm\r\nGAP 0 mm,0 mm\r\n')).toBe(0);
    const second = indexOf(job, 'SIZE 58 mm,20 mm');
    expect(second).toBeGreaterThan(0);
    // A roll's 384 dots sit in the middle of its 58 mm (464 dots), as a sticker's do.
    expect(indexOf(job, 'BITMAP 40,0,48,160,0,', second)).toBeGreaterThan(second);
  });
});

describe('ESC/POS (roll printers)', () => {
  it('resets, then sends a 58 mm label as GS v 0 bands 48 bytes wide, and feeds it past the tear bar', () => {
    const picture = blankRaster(384, 300);
    ink(picture, 383, 299);
    const job = escposJob([picture]);
    expect([...job.subarray(0, 2)]).toEqual([0x1b, 0x40]);
    // The first band: 128 rows of 48 bytes.
    expect([...job.subarray(2, 10)]).toEqual([0x1d, 0x76, 0x30, 0, 48, 0, ESCPOS_BAND_ROWS, 0]);
    const bands = [128, 128, 44];
    let at = 2;
    for (const rows of bands) {
      expect([...job.subarray(at, at + 8)]).toEqual([0x1d, 0x76, 0x30, 0, 48, 0, rows, 0]);
      at += 8 + rows * 48;
    }
    // The last dot, inked, is the last band's last byte's low bit (ESC/POS inks a 1).
    expect(job[at - 1]).toBe(0b00000001);
    expect([...job.subarray(at)]).toEqual([0x1b, 0x64, 0x04]);
    expect(job).toHaveLength(2 + 3 * 8 + 300 * 48 + 3);
  });

  it('sends an 80 mm label 72 bytes (576 dots) wide, and copies one after another', () => {
    const job = escposJob([blankRaster(576, 100)], 2);
    expect([...job.subarray(2, 10)]).toEqual([0x1d, 0x76, 0x30, 0, 72, 0, 100, 0]);
    const one = 8 + 72 * 100 + 3;
    expect(job).toHaveLength(2 + one * 2);
    expect([...job.subarray(2 + one, 2 + one + 8)]).toEqual([0x1d, 0x76, 0x30, 0, 72, 0, 100, 0]);
  });

  it('is the language a job is made in', () => {
    const picture = blankRaster(384, 8);
    expect(text(jobOf('tspl', [picture], 'roll58'), 0, 4)).toBe('SIZE');
    expect([...jobOf('escpos', [picture], 'roll58').subarray(0, 2)]).toEqual([0x1b, 0x40]);
  });
});

describe('the test print (C-56, SA-21)', () => {
  it('keeps the printer, its paper and the language that printed when it came out right', () => {
    expect(afterTest(firstTest('33'), 'ok')).toEqual({
      kind: 'keep',
      paper: '33',
      language: 'tspl',
    });
  });

  it('goes back to the paper when the words are broken or cut', () => {
    expect(afterTest(firstTest('roll58'), 'broken')).toEqual({ kind: 'paper' });
  });

  it('tries the other language once when nothing comes out, then asks to check the printer', () => {
    const first = firstTest('33');
    const again = afterTest(first, 'nothing');
    expect(again).toEqual({
      kind: 'again',
      run: { paper: '33', language: 'escpos', triedOther: true },
    });
    if (again.kind !== 'again') throw new Error('again');
    // The sticker printer that speaks only ESC/POS: kept in ESC/POS.
    expect(afterTest(again.run, 'ok')).toEqual({ kind: 'keep', paper: '33', language: 'escpos' });
    expect(afterTest(again.run, 'nothing')).toEqual({ kind: 'checkPrinter' });
    // A roll printer that speaks TSPL.
    const roll = afterTest(firstTest('roll80'), 'nothing');
    expect(roll.kind === 'again' && roll.run.language).toBe('tspl');
  });
});

describe('finding a printer (C-54)', () => {
  const device = (
    address: string,
    name: string | null,
    major: number,
    bonded = false,
  ): BluetoothDevice => ({
    address,
    name,
    major,
    bonded,
  });

  it('leaves out phones, earbuds, watches and computers, and keeps a printer that names no class', () => {
    expect(mayBePrinter(device('a', 'Galaxy A15', 0x0200))).toBe(false);
    expect(mayBePrinter(device('a', 'Buds', 0x0400))).toBe(false);
    expect(mayBePrinter(device('a', 'Watch', 0x0700))).toBe(false);
    expect(mayBePrinter(device('a', 'LAPTOP', 0x0100))).toBe(false);
    expect(mayBePrinter(device('a', 'XP-P323B', 0x0600))).toBe(true);
    expect(mayBePrinter(device('a', 'Printer_5C2A', 0x1f00))).toBe(true);
    expect(mayBePrinter(device('a', 'BlueTooth Printer', 0x0000))).toBe(true);
  });

  it('guesses a sticker or a roll printer from its name, or neither', () => {
    expect(kindOf('Xprinter XP-P323B')).toBe('sticker');
    expect(kindOf('XP-365B')).toBe('sticker');
    expect(kindOf('Gprinter GP-1324D')).toBe('sticker');
    expect(kindOf('MPT-II')).toBe('roll');
    expect(kindOf('PT-210')).toBe('roll');
    expect(kindOf('XP-P200')).toBe('roll');
    expect(kindOf('POS58')).toBe('roll');
    expect(kindOf('Printer_5C2A')).toBeNull();
    expect(kindOf(null)).toBeNull();
  });

  it('lists the paired printers, the remembered one first, and each nearby one once', () => {
    const lists = printerLists(
      [
        device('p1', 'MPT-II', 0x0600, true),
        device('p2', 'XP-365B', 0x0600, true),
        device('ph', 'Phone', 0x0200, true),
      ],
      [
        device('n1', 'Printer_5C2A', 0x1f00),
        device('p1', 'MPT-II', 0x0600),
        device('n1', 'Printer_5C2A', 0x1f00),
        device('e', 'Buds', 0x0400),
      ],
      'p2',
    );
    expect(lists.paired.map((each) => each.address)).toEqual(['p2', 'p1']);
    expect(lists.nearby.map((each) => each.address)).toEqual(['n1']);
  });
});

function order(given: Partial<Order> = {}): Order {
  return {
    id: 'o',
    orderNumber: '261203-0007',
    trackingId: 't',
    source: 'storefront',
    access: 'open',
    district: { id: 1, nameEn: 'Dhaka', nameBn: 'ঢাকা' },
    status: 'confirmed',
    fulfillmentStatus: 'processing',
    holdUntil: null,
    confirmedAt: null,
    fulfilmentType: 'delivery',
    customerOrders: null,
    customerErased: false,
    customerName: 'রুমানা আক্তার',
    customerPhone: '+8801711234567',
    location: { id: 7, nameEn: 'Mirpur', nameBn: 'মিরপুর', zillaId: 1 },
    deliveryAddress: 'বাসা ১২, রোড ৪',
    deliveryZone: null,
    cancelReason: null,
    subtotal: '1900',
    deliveryCharge: '70',
    discount: '0',
    grandTotal: '1970',
    advanceDue: '0',
    codAmount: '1970',
    due: '1970',
    courierName: null,
    trackingCode: null,
    trackingLink: null,
    shippedAt: null,
    notes: null,
    createdAt: '2026-12-03T04:40:00.000Z',
    items: [
      {
        id: 'i',
        short: '0',
        productId: 'p',
        variantId: 'v',
        productName: 'Irani burka',
        attributes: [
          { name: 'Design', value: 'Stripe', variantDefining: true, design: true },
          { name: 'Size', value: '54', variantDefining: true },
        ],
        thumbnail: null,
        unitPrice: '1900',
        quantity: '1.000',
        itemDiscount: '0',
        itemTotal: '1900',
        captured: [],
        modifiers: [],
        components: [],
        returnedQuantity: '0',
        weightKg: '0.600',
        sku: 'IB-D2-54',
      },
    ],
    short: '0',
    calls: [],
    payments: [],
    parcel: {
      courierKey: 'steadfast',
      state: 'booked',
      consignmentId: '320306388',
      trackingCode: null,
      courierStatus: null,
      cod: '1970',
      deliveryCharge: '70',
      refusal: null,
      settled: true,
      settleProblem: null,
      createdAt: '2026-12-03T05:05:00.000Z',
      reading: null,
      lastNewsAt: null,
      news: [],
      weightKg: '1.250',
    },
    ...given,
  };
}

describe("the label (C-23, the web's OrderLabel)", () => {
  const shop = { name: 'মেঘ ফ্যাশন', slug: 'megh-fashion', phone: '8801812345678', logo: null };

  it("prints the shared rules' facts: the consignment as the code, the courier, the weight sent", () => {
    const facts = labelFactsOf(order(), shop, '2026-12-03T05:05:00.000Z');
    expect(facts.code).toBe('320306388');
    expect(facts.modules.startsWith('11010010000')).toBe(true);
    expect(facts.facts).toEqual([
      { name: 'অর্ডার', value: '261203-0007' },
      { name: 'কুরিয়ার', value: 'Steadfast' },
      { name: 'আইডি', value: '320306388' },
      { name: 'ওজন', value: '1.25 kg' },
    ]);
    // Phone digits together, as everywhere (the shop's and the customer's).
    expect(facts.person).toEqual([
      { name: 'নাম', value: 'রুমানা আক্তার' },
      { name: 'ফোন', value: '01711234567' },
      { name: 'ঠিকানা', value: 'বাসা ১২, রোড ৪, মিরপুর, ঢাকা' },
    ]);
    expect(facts.shopPhone).toBe('01812345678');
    expect(facts.letter).toBe('ম');
    expect(facts.cod).toBe('৳1,970');
    expect(facts.printed).toBe('প্রিন্ট: 03/12/26 11:05am');
    expect(facts.items).toEqual({
      before: '1টি আইটেম: ',
      after: '',
      list: [{ name: 'Irani burka', details: ['Stripe · 54', 'IB-D2-54'], quantity: '×1' }],
    });
  });

  it('holds the order number before a booking, and keeps an erased customer erased', () => {
    const facts = labelFactsOf(
      order({ parcel: null, customerErased: true, customerName: null, customerPhone: null }),
      shop,
      '2026-12-03T05:05:00.000Z',
    );
    expect(facts.code).toBe('261203-0007');
    expect(facts.facts[1]).toEqual({ name: 'কুরিয়ার', value: '—' });
    expect(facts.person[0]?.value).toBe('কাস্টমারের অনুরোধে ডিলিট করা হয়েছে');
    expect(facts.person[1]?.value).toBe('—');
    expect(labelAddress(order({ fulfilmentType: 'takeaway' }))).toBe('কাউন্টারে');
  });

  it('prints for anyone who may see the order, once its address shows (PF-29)', () => {
    const viewer = { isOwner: false, permissions: [] };
    expect(choicesOf(order(), viewer).print).toBe(true);
    expect(choicesOf(order({ access: 'phone' }), viewer).print).toBe(false);
    expect(choicesOf(order({ access: 'locked' }), viewer).print).toBe(false);
  });
});

describe('picking orders to print (C-53)', () => {
  const row = (id: string, given: Partial<OrderSummary> = {}): OrderSummary =>
    ({ id, short: '0', access: 'open', ...given }) as OrderSummary;

  it("can't pick one short of stock, or one whose address isn't shown yet", () => {
    expect(pickStateOf(row('a'))).toBe('ok');
    expect(pickStateOf(row('a', { short: '1.000' }))).toBe('short');
    expect(pickStateOf(row('a', { access: 'phone' }))).toBe('hidden');
    expect(toggled([], row('a', { short: '2' }))).toEqual([]);
  });

  it('picks and lets go in the order tapped, and সব picks every printable one, then none', () => {
    const rows = [row('a'), row('b', { short: '1' }), row('c')];
    expect(toggled(['c'], row('a'))).toEqual(['c', 'a']);
    expect(toggled(['c', 'a'], row('c'))).toEqual(['a']);
    expect(allOrNone(['x'], rows)).toEqual(['x', 'a', 'c']);
    expect(allOrNone(['x', 'a', 'c'], rows)).toEqual(['x']);
  });
});

describe("the printer's refusals, in the seller's words", () => {
  it('names each by its code', () => {
    expect(printFailure({ code: 'ERR_CONNECT' })).toContain('কানেক্ট হয়নি');
    expect(printFailure({ code: 'ERR_SEND' })).toContain('পুরো পাঠানো যায়নি');
    expect(printFailure({ code: 'ERR_BLUETOOTH_OFF' })).toContain('ব্লুটুথ চালু করুন');
    expect(printFailure({ code: 'ERR_NOT_ALLOWED' })).toContain('Nearby devices');
    expect(printFailure(new Error('ERR_NO_LABEL'))).toContain('লেবেল তৈরি হয়নি');
  });
});

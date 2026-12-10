/**
 * C-54: the phone's Bluetooth devices as printers. Paired ones first, nearby next; phones, earbuds, watches and
 * computers are left out by their Bluetooth class (SELLER-APP-DESIGN §7a), and a cheap printer that names no class stays
 * in. Each row guesses from the name whether it is a sticker or a roll printer; the seller still picks the paper (C-55).
 */
export interface BluetoothDevice {
  address: string;
  name: string | null;
  /** Android's BluetoothClass.Device.Major, 0x1F00 when the device names none. */
  major: number;
  bonded: boolean;
}

/** The major classes that are never a printer: computer, phone, audio and video, wearable, toy, health. */
const NOT_PRINTERS = new Set([0x0100, 0x0200, 0x0400, 0x0700, 0x0800, 0x0900]);

export function mayBePrinter(device: BluetoothDevice): boolean {
  return !NOT_PRINTERS.has(device.major);
}

export type PrinterKind = 'sticker' | 'roll' | null;

// Sticker (label) printers sold in Bangladesh by their names: TSC, Xprinter's label lines (XP-P323B, XP-365B, XP-420B…),
// Gprinter's GP-1x24, HPRT, Zebra, Niimbot; and anything named "label".
const STICKER = /label|tsc|tspl|zebra|niimbot|hprt|xp-?(p32\d|3\d\d|4\d\d|46\d)|gp-?1\d{3}/i;
// Receipt-roll printers: "POS", "receipt", MPT-/MTP-/PT-210, Xprinter's XP-P2xx/XP-58/XP-80, Gprinter's GP-58/80, and
// a 58 or 80 in the name.
const ROLL =
  /pos|receipt|mpt|mtp|pt-?2\d\d|rpp|xp-?(p2\d\d|58|80)|gp-?(58|80)|(^|\D)(58|80)(\D|$)/i;

/** What a printer's name says it is, or null (C-54's "নাম জানা নেই"). */
export function kindOf(name: string | null): PrinterKind {
  if (name === null) return null;
  if (STICKER.test(name)) return 'sticker';
  if (ROLL.test(name)) return 'roll';
  return null;
}

/**
 * C-54's two lists: the paired printers (the one remembered first) and the nearby ones not yet paired, each once, in
 * the order they were found.
 */
export function printerLists(
  paired: readonly BluetoothDevice[],
  nearby: readonly BluetoothDevice[],
  remembered: string | null,
): { paired: BluetoothDevice[]; nearby: BluetoothDevice[] } {
  const mine = paired.filter(mayBePrinter);
  mine.sort((a, b) => Number(b.address === remembered) - Number(a.address === remembered));
  const known = new Set(mine.map((each) => each.address));
  const seen = new Set<string>();
  const near: BluetoothDevice[] = [];
  for (const each of nearby) {
    if (!mayBePrinter(each) || known.has(each.address) || seen.has(each.address)) continue;
    seen.add(each.address);
    near.push(each);
  }
  return { paired: mine, nearby: near };
}

/** The fake printer's address: LYTRO_PREVIEW and development builds only (the emulator has no Bluetooth). */
export const FAKE_PRINTER = 'fake:printer';

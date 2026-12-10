import { DOTS_PER_MM, PAPER_SIZES, type Paper, type PrinterLanguage } from './paper';

/**
 * SA-12: the label goes to the printer as a picture, because a thermal printer has no Bangla font. A picture is one bit
 * a dot, packed eight dots to a byte from the left (the high bit first), each row padded to a whole byte; 1 is a black
 * dot. The phone draws it (modules/lytro-print `raster`); these turn it into a printer's own commands.
 */
export interface Raster {
  width: number;
  height: number;
  /** `height` rows of `rowBytes(width)` bytes. */
  bits: Uint8Array;
}

/** A row's bytes: a picture's width rounded up to whole bytes. */
export function rowBytes(width: number): number {
  return Math.ceil(width / 8);
}

/** A blank picture, `width` × `height` dots (the tests' and the test label's start). */
export function blankRaster(width: number, height: number): Raster {
  return { width, height, bits: new Uint8Array(rowBytes(width) * height) };
}

/** Inks one dot (x from the left, y from the top). */
export function ink(raster: Raster, x: number, y: number): void {
  const at = y * rowBytes(raster.width) + (x >> 3);
  raster.bits[at] = (raster.bits[at] ?? 0) | (0x80 >> (x & 7));
}

function ascii(text: string): Uint8Array {
  const out = new Uint8Array(text.length);
  for (let at = 0; at < text.length; at += 1) out[at] = text.charCodeAt(at) & 0x7f;
  return out;
}

/** The parts of a job, one after another. */
export function joined(parts: readonly Uint8Array[]): Uint8Array {
  const out = new Uint8Array(parts.reduce((sum, part) => sum + part.length, 0));
  let at = 0;
  for (const part of parts) {
    out.set(part, at);
    at += part.length;
  }
  return out;
}

/** A length in millimetres as TSPL writes it: up to one decimal, no trailing zero. */
function mm(value: number): string {
  return String(Math.round(value * 10) / 10);
}

/**
 * TSPL (TSC, Xprinter's and most sticker printers' language): the sticker's size and the gap between stickers, then
 * each label as one BITMAP, printed `copies` times. TSPL's BITMAP inks a 0 bit, so the picture's bits are turned over.
 * A sticker's picture is centred on it; a roll (tried in TSPL when ESC/POS printed nothing) has no gap, and each label
 * is as long as its picture.
 */
export function tsplJob(labels: readonly Raster[], paper: Paper, copies = 1): Uint8Array {
  const size = PAPER_SIZES[paper];
  const parts: Uint8Array[] = [];
  for (const label of labels) {
    const heightMm = size.heightMm ?? Math.ceil(label.height / DOTS_PER_MM);
    const x = Math.max(0, Math.round((size.widthMm * DOTS_PER_MM - label.width) / 2));
    const y =
      size.heightMm === null
        ? 0
        : Math.max(0, Math.round((size.heightMm * DOTS_PER_MM - label.height) / 2));
    const bytes = rowBytes(label.width);
    const data = new Uint8Array(label.bits.length);
    for (let at = 0; at < data.length; at += 1) data[at] = ~(label.bits[at] ?? 0) & 0xff;
    parts.push(
      ascii(
        `SIZE ${mm(size.widthMm)} mm,${mm(heightMm)} mm\r\n` +
          `GAP ${size.kind === 'sticker' ? '2' : '0'} mm,0 mm\r\n` +
          'DIRECTION 1,0\r\nREFERENCE 0,0\r\nCLS\r\n' +
          `BITMAP ${String(x)},${String(y)},${String(bytes)},${String(label.height)},0,`,
      ),
      data,
      ascii(`\r\nPRINT 1,${String(Math.max(1, Math.floor(copies)))}\r\n`),
    );
  }
  return joined(parts);
}

/** ESC/POS sends a picture in bands, so a small printer's buffer never overflows. */
export const ESCPOS_BAND_ROWS = 128;

/**
 * ESC/POS (receipt-roll printers' language): reset, then each label as raster bands (`GS v 0`, normal size), the paper
 * fed past the tear bar after it, `copies` times. A picture wider than the printhead's 576 dots isn't sent: the caller
 * draws it at the roll's own width (paper.ts).
 */
export function escposJob(labels: readonly Raster[], copies = 1): Uint8Array {
  const parts: Uint8Array[] = [Uint8Array.of(0x1b, 0x40)];
  for (let copy = 0; copy < Math.max(1, Math.floor(copies)); copy += 1) {
    for (const label of labels) {
      const bytes = rowBytes(label.width);
      for (let top = 0; top < label.height; top += ESCPOS_BAND_ROWS) {
        const rows = Math.min(ESCPOS_BAND_ROWS, label.height - top);
        parts.push(
          Uint8Array.of(0x1d, 0x76, 0x30, 0x00, bytes & 0xff, bytes >> 8, rows & 0xff, rows >> 8),
          label.bits.subarray(top * bytes, (top + rows) * bytes),
        );
      }
      // ESC d 4: four lines of paper past the printhead, so the label clears the tear bar.
      parts.push(Uint8Array.of(0x1b, 0x64, 0x04));
    }
  }
  return joined(parts);
}

/** A job in the printer's language. */
export function jobOf(
  language: PrinterLanguage,
  labels: readonly Raster[],
  paper: Paper,
  copies = 1,
): Uint8Array {
  return language === 'tspl' ? tsplJob(labels, paper, copies) : escposJob(labels, copies);
}

/**
 * The picture's size for a paper in a language, in dots: the paper's own (paper.ts), except that ESC/POS can't send
 * more than a printhead's 576 dots across.
 */
export function pictureWidth(paper: Paper, language: PrinterLanguage): number {
  const wide = PAPER_SIZES[paper].dotsWide;
  return language === 'escpos' ? Math.min(wide, 576) : wide;
}

const BASE64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

/** Bytes as base64, for the bridge to the native module. */
export function toBase64(bytes: Uint8Array): string {
  let out = '';
  for (let at = 0; at < bytes.length; at += 3) {
    const a = bytes[at] ?? 0;
    const b = bytes[at + 1] ?? 0;
    const c = bytes[at + 2] ?? 0;
    const n = (a << 16) | (b << 8) | c;
    out += BASE64[(n >> 18) & 63] ?? '';
    out += BASE64[(n >> 12) & 63] ?? '';
    out += at + 1 < bytes.length ? (BASE64[(n >> 6) & 63] ?? '') : '=';
    out += at + 2 < bytes.length ? (BASE64[n & 63] ?? '') : '=';
  }
  return out;
}

/** Base64 back to bytes (a picture from the native module). */
export function fromBase64(text: string): Uint8Array {
  const clean = text.replace(/[^A-Za-z0-9+/]/g, '');
  const out = new Uint8Array(Math.floor((clean.length * 3) / 4));
  let at = 0;
  for (let i = 0; i < clean.length; i += 4) {
    const n =
      (BASE64.indexOf(clean[i] ?? 'A') << 18) |
      (BASE64.indexOf(clean[i + 1] ?? 'A') << 12) |
      ((clean[i + 2] === undefined ? 0 : BASE64.indexOf(clean[i + 2] ?? 'A')) << 6) |
      (clean[i + 3] === undefined ? 0 : BASE64.indexOf(clean[i + 3] ?? 'A'));
    if (at < out.length) out[at++] = (n >> 16) & 0xff;
    if (at < out.length) out[at++] = (n >> 8) & 0xff;
    if (at < out.length) out[at++] = n & 0xff;
  }
  return out;
}

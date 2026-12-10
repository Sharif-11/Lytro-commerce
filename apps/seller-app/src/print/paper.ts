/**
 * SELLER-APP-PLAN SA-21 (SELLER-APP-DESIGN §7a, C-55): the paper a seller loads, never the printer's language. A
 * sticker roll is die-cut labels (2 × 3 or 3 × 3 inches) and speaks TSPL first; a paper roll is a receipt roll (58 or
 * 80 mm) and speaks ESC/POS first. If nothing comes out, the other language is tried once (setup.ts).
 */
export type Paper = '23' | '33' | 'roll58' | 'roll80';
export type PrinterLanguage = 'tspl' | 'escpos';

export const PAPERS: readonly Paper[] = ['23', '33', 'roll58', 'roll80'];

/** Thermal printers print at 203 dpi: 8 dots a millimetre. */
export const DOTS_PER_MM = 8;

/**
 * Each paper's size and the picture drawn on it, in dots. A sticker's picture is a little inside the sticker (72 mm of
 * a 3-inch one, 48 mm of a 2-inch one), so a 3-inch printhead's 72 mm prints all of it and a drifting roll keeps its
 * edges; a roll's picture is the printhead's own width (58 mm: 384 dots, 80 mm: 576), as long as the label needs.
 */
export interface PaperSize {
  kind: 'sticker' | 'roll';
  /** The paper's width and, for a sticker, its height, in millimetres. */
  widthMm: number;
  heightMm: number | null;
  /** The picture's width and, for a sticker, its height, in dots. */
  dotsWide: number;
  dotsHigh: number | null;
  /** The label's own size before it is drawn (the web's label, TENANT-DASHBOARD-DESIGN §7.47), in inches. */
  inches: { wide: number; high: number | null };
}

export const PAPER_SIZES: Readonly<Record<Paper, PaperSize>> = {
  '23': {
    kind: 'sticker',
    widthMm: 50.8,
    heightMm: 76.2,
    dotsWide: 384,
    dotsHigh: 576,
    inches: { wide: 2, high: 3 },
  },
  '33': {
    kind: 'sticker',
    widthMm: 76.2,
    heightMm: 76.2,
    dotsWide: 576,
    dotsHigh: 576,
    inches: { wide: 3, high: 3 },
  },
  roll58: {
    kind: 'roll',
    widthMm: 58,
    heightMm: null,
    dotsWide: 384,
    dotsHigh: null,
    inches: { wide: 384 / DOTS_PER_MM / 25.4, high: null },
  },
  roll80: {
    kind: 'roll',
    widthMm: 80,
    heightMm: null,
    dotsWide: 576,
    dotsHigh: null,
    inches: { wide: 576 / DOTS_PER_MM / 25.4, high: null },
  },
};

/** The language a paper is tried in first: stickers TSPL, rolls ESC/POS. */
export function firstLanguage(paper: Paper): PrinterLanguage {
  return PAPER_SIZES[paper].kind === 'sticker' ? 'tspl' : 'escpos';
}

export function otherLanguage(language: PrinterLanguage): PrinterLanguage {
  return language === 'tspl' ? 'escpos' : 'tspl';
}

export function isPaper(value: unknown): value is Paper {
  return typeof value === 'string' && (PAPERS as readonly string[]).includes(value);
}

/** The printer this phone remembers (SA-21: each phone its own, not each shop's). */
export interface SavedPrinter {
  address: string;
  name: string;
  paper: Paper;
  language: PrinterLanguage;
}

/** A remembered printer read back, or null when what was kept isn't one (an older or broken value). */
export function savedPrinterOf(text: string | null): SavedPrinter | null {
  if (text === null) return null;
  try {
    const value = JSON.parse(text) as Partial<SavedPrinter>;
    if (
      typeof value.address !== 'string' ||
      value.address === '' ||
      typeof value.name !== 'string' ||
      !isPaper(value.paper) ||
      (value.language !== 'tspl' && value.language !== 'escpos')
    )
      return null;
    return {
      address: value.address,
      name: value.name,
      paper: value.paper,
      language: value.language,
    };
  } catch {
    return null;
  }
}

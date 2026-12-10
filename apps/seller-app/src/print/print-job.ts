import * as SecureStore from 'expo-secure-store';
import { findNodeHandle } from 'react-native';
import { PREVIEW } from '../config';
import { rasterOf, saveBytes, sendBytes } from '../../modules/lytro-print/src';
import type { LabelView } from './label';
import { fromBase64, jobOf, pictureWidth, toBase64, type Raster } from './encode';
import {
  PAPER_SIZES,
  savedPrinterOf,
  type Paper,
  type PrinterLanguage,
  type SavedPrinter,
} from './paper';
import { FAKE_PRINTER } from './printers';

const PRINTER_KEY = 'lytro.printer';

/** SA-21: the printer this phone remembers, its paper and the language that printed; null before one is set up. */
export async function savedPrinter(): Promise<SavedPrinter | null> {
  try {
    return savedPrinterOf(await SecureStore.getItemAsync(PRINTER_KEY));
  } catch {
    return null;
  }
}

export async function keepPrinter(printer: SavedPrinter): Promise<void> {
  await SecureStore.setItemAsync(PRINTER_KEY, JSON.stringify(printer));
}

/** The fake printer shows only in LYTRO_PREVIEW and development builds, where the emulator has no Bluetooth. */
export const FAKE_PRINTER_ON = PREVIEW || __DEV__;

/** A label on screen's native tag, for the module to draw it as a picture. */
export function tagOf(view: LabelView | null): number | null {
  if (!view) return null;
  const tag = findNodeHandle(view);
  return typeof tag === 'number' ? tag : null;
}

/** The picture's height for a paper: a sticker's own shape, a roll's as long as the label (0: the module measures it). */
function pictureHeight(paper: Paper, width: number): number {
  const size = PAPER_SIZES[paper];
  return size.dotsHigh === null ? 0 : Math.round((width * size.dotsHigh) / size.dotsWide);
}

/**
 * SA-12: the labels on screen drawn as pictures at the paper's size, put in the printer's language and sent over
 * Bluetooth (the fake printer keeps the bytes, and each picture as a PNG, in the app's files). `copies` of each.
 */
export async function printLabels(
  tags: readonly number[],
  printer: { address: string; paper: Paper; language: PrinterLanguage },
  copies = 1,
): Promise<void> {
  const fake = printer.address === FAKE_PRINTER;
  const stamp = String(Date.now());
  const width = pictureWidth(printer.paper, printer.language);
  const height = pictureHeight(printer.paper, width);
  const pictures: Raster[] = [];
  for (const [index, tag] of tags.entries()) {
    const picture = await rasterOf(
      tag,
      width,
      height,
      fake ? `${stamp}-${printer.paper}-${printer.language}-${String(index + 1)}` : '',
    );
    pictures.push({
      width: picture.width,
      height: picture.height,
      bits: fromBase64(picture.bits),
    });
  }
  const data = toBase64(jobOf(printer.language, pictures, printer.paper, copies));
  if (fake) await saveBytes(`${stamp}-${printer.paper}-${printer.language}.bin`, data);
  else await sendBytes(printer.address, data);
}

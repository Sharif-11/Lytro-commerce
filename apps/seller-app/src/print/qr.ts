import { create } from 'qrcode/lib/core/qrcode';

/**
 * The label's QR (C-23, C-57): the dark squares of `text`, row by row, as the web's QrCode draws them
 * (apps/dashboard/src/components/ui/qr-code.tsx: the same encoder, error correction M). Each row's dark squares are
 * joined into runs, so a label draws a few dozen boxes rather than hundreds.
 */
export function qrRuns(text: string): {
  size: number;
  runs: { x: number; y: number; width: number }[];
} {
  const { modules } = create(text, { errorCorrectionLevel: 'M' });
  const runs: { x: number; y: number; width: number }[] = [];
  for (let y = 0; y < modules.size; y += 1) {
    for (let x = 0; x < modules.size; x += 1) {
      if (!modules.get(y, x)) continue;
      const last = runs[runs.length - 1];
      if (last && last.y === y && last.x + last.width === x) last.width += 1;
      else runs.push({ x, y, width: 1 });
    }
  }
  return { size: modules.size, runs };
}

/** Quiet squares around the code, as the web's (its MARGIN): enough for a phone's camera. */
export const QR_MARGIN = 2;

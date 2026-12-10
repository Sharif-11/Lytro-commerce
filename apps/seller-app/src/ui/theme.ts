import { PixelRatio, StyleSheet, type TextStyle, type ViewStyle } from 'react-native';

/**
 * SELLER-APP-DESIGN §2.2: "B with A's calm", the sketch's `.dir-h` tokens (docs/brand/lytro-seller-app-v2.html). One
 * dp here is one CSS px there: the sketch's phone is 360 x 800.
 */
export const color = {
  primary: '#006b63',
  onPrimary: '#ffffff',
  /** The mark's tile and the splash (the sketch's #0e6b66). */
  brand: '#0e6b66',
  headerFrom: '#0a5953',
  headerMid: '#0e7d74',
  headerTo: '#17a89e',
  primaryContainer: '#a6f2e6',
  onPrimaryContainer: '#00201d',
  secondaryContainer: '#cde8e3',
  onSecondaryContainer: '#06201c',
  accent: '#f2a516',
  onAccent: '#10201f',
  surface: '#f4fbf9',
  surfaceLowest: '#ffffff',
  surfaceLow: '#eef5f3',
  surfaceContainer: '#e8efed',
  onSurface: '#161d1c',
  onSurfaceVariant: '#3a4644',
  outline: '#6a7875',
  outlineVariant: '#bcc9c5',
  error: '#ba1a1a',
  errorContainer: '#ffdad6',
  notice: '#fff8e6',
  onNotice: '#4a3200',
} as const;

/**
 * The sketch's type: Roboto, then Hind Siliguri for Bangla. The app carries Hind Siliguri's Bangla letters only
 * (assets/fonts, the web's own files), so Latin letters and digits fall back to the phone's Roboto, as they do in the
 * sketch's font stack. One file per weight, so a style names its weight by family.
 */
export const font = {
  regular: 'HindSiliguri-Regular',
  medium: 'HindSiliguri-Medium',
  semibold: 'HindSiliguri-SemiBold',
  bold: 'HindSiliguri-Bold',
} as const;

export type FontFamily = (typeof font)[keyof typeof font];

/**
 * The web payment page's type (apps/server/assets/pay/page.css): Hind Siliguri for both scripts, Latin letters and
 * digits included. Only the Send Money and bank screens use it (SELLER-APP-DESIGN §7f).
 */
export const pageFont = {
  regular: 'HindSiliguriPage-Regular',
  medium: 'HindSiliguriPage-Medium',
  semibold: 'HindSiliguriPage-SemiBold',
  bold: 'HindSiliguriPage-Bold',
} as const;

/**
 * A hair space to end a short label with. Android may draw a label a pixel narrower than it measured it (seen on the
 * welcome opened a second time: "পাসওয়ার্ড দিয়ে লগইন করুন" lost করুন, "টার্মস" its স); the last word then breaks
 * onto a line that isn't shown. A space at a line's end hangs past it, so the words keep that pixel (as kit.tsx's `clip`
 * does with a whole space). It takes a little room, so it ends centred or left-aligned labels only: C-05's
 * right-aligned link would move.
 */
export const HANG = '\u200a';

/**
 * A line's height on the phone's pixels. Android lays every line on whole pixels and rounds its height UP (React
 * Native's CustomLineHeightSpan), so a 20.25dp line took 61px of 60.75 and a list of them crept down past the sketch's,
 * which Chrome lays out in fractions (S-07's and F-12's rows, about 1dp each: the polish). Rounded here to the nearest
 * pixel instead, a hair under it so the round-up keeps it, the error is half a pixel either way and adds up to nothing.
 */
export function lineOf(size: number, lineHeight: number): number {
  const ratio = PixelRatio.get();
  return (Math.round(size * lineHeight * ratio) - 0.01) / ratio;
}

/** A text style at the sketch's size, weight and line height (the sketch's phone sets 1.45). */
export function typeStyle(
  size: number,
  family: FontFamily = font.regular,
  lineHeight = 1.45,
): TextStyle {
  return {
    fontFamily: family,
    fontSize: size,
    lineHeight: lineOf(size, lineHeight),
    includeFontPadding: false,
    color: color.onSurface,
  };
}

export const ui: {
  screen: ViewStyle;
  pad: ViewStyle;
  title: TextStyle;
  lead: TextStyle;
  label: TextStyle;
  error: TextStyle;
} = StyleSheet.create({
  screen: { flex: 1, backgroundColor: color.surface },
  pad: { paddingHorizontal: 20, paddingTop: 24, gap: 14 },
  /** The sketch's `oHead` title: 24px, 700, line height 1.3. */
  title: typeStyle(24, font.bold, 1.3),
  /** `oHead`'s lead: 14.5px, muted, line height 1.5. */
  lead: { ...typeStyle(14.5, font.regular, 1.5), color: color.onSurfaceVariant },
  label: typeStyle(14, font.semibold),
  error: { ...typeStyle(13), color: color.error },
});

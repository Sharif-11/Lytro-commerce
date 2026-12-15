import { Image } from 'react-native';
import steadfast from '../../assets/couriers/steadfast.png';
import pathao from '../../assets/couriers/pathao.png';
import redx from '../../assets/couriers/redx.png';
import whatsapp from '../../assets/brands/whatsapp.png';
import messenger from '../../assets/brands/messenger.png';
import facebook from '../../assets/sign-in/facebook.png';
import google from '../../assets/sign-in/google.png';
import bkash from '../../assets/wallets/bkash.png';
import nagad from '../../assets/wallets/nagad.png';
import rocket from '../../assets/wallets/rocket.png';
import upay from '../../assets/wallets/upay.png';

/**
 * The owner's fixes (2026-12-11, item 19: "use original logo for bkash, nagad, steadfast, pathao, redx", then every
 * service): each service's own mark, the app's ONE lookup (a provider's key → its picture). From docs/brand/third-party
 * (bKash, Nagad, Rocket, Upay, the couriers, Facebook, Google; see its README) and the storefront's brand-icon.tsx
 * (WhatsApp, Messenger), drawn at 1x/2x/3x from those files, never recoloured, stretched or cropped: each keeps its own
 * shape. A service with no file here (Instagram, YouTube, TikTok, Telegram) is shown by its name.
 */
const LOGOS = {
  bkash: { source: bkash, ratio: 1434 / 624 },
  nagad: { source: nagad, ratio: 2400 / 1086 },
  // Small-fixes batch 5: Rocket's and Upay's own marks, in place of their coloured names.
  rocket: { source: rocket, ratio: 278 / 86 },
  upay: { source: upay, ratio: 450 / 624 },
  steadfast: { source: steadfast, ratio: 1394 / 338 },
  pathao: { source: pathao, ratio: 100 / 29 },
  redx: { source: redx, ratio: 123 / 47 },
  whatsapp: { source: whatsapp, ratio: 1 },
  messenger: { source: messenger, ratio: 1 },
  facebook: { source: facebook, ratio: 1 },
  google: { source: google, ratio: 1 },
} as const;

export type BrandKey = keyof typeof LOGOS;

/** A provider's mark (a wallet's method, a courier's key, a sign-in way), or null for one without a file. */
export function logoOf(key: string | null | undefined): { source: number; ratio: number } | null {
  if (!key || !(key in LOGOS)) return null;
  return LOGOS[key as BrandKey];
}

export function hasLogo(key: string | null | undefined): boolean {
  return logoOf(key) !== null;
}

/**
 * A provider's mark at a height, its width from its own shape (never wider than `maxWidth`, the height then giving
 * way); null for one without a file, for the caller to write its name.
 */
export function BrandLogo(props: {
  brand: string;
  height: number;
  maxWidth?: number;
  /** What a screen reader says; none where the name is written beside it. */
  label?: string;
}): React.JSX.Element | null {
  const logo = logoOf(props.brand);
  if (!logo) return null;
  const width = Math.min(props.maxWidth ?? Number.POSITIVE_INFINITY, props.height * logo.ratio);
  return (
    <Image
      source={logo.source}
      resizeMode="contain"
      accessible={props.label !== undefined}
      {...(props.label !== undefined ? { accessibilityLabel: props.label } : {})}
      accessibilityIgnoresInvertColors
      style={{ width, height: width / logo.ratio }}
    />
  );
}

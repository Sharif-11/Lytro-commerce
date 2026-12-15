import { existsSync } from 'node:fs';
import { env } from 'node:process';
import type { ExpoConfig } from 'expo/config';

// SELLER-APP-PLAN SA-14: the seller app "Lytro", app.lytro.seller. One build per environment: the host it talks to and
// the Turnstile site key come from the build's environment, as the dashboard's do (VITE_*), so a staging build points
// at staging. The Firebase file (SA-8) is the owner's and never committed: without it the app runs without push.
// React Native's own types widen the environment's values to any, so each is read as text or nothing.
function setting(name: string): string | undefined {
  const value: unknown = env[name];
  return typeof value === 'string' && value.trim() !== '' ? value.trim() : undefined;
}

// The app's version, in this one place (deploy/README.md, "The seller app's release"). For each release raise both:
// versionName as major.minor.patch, and versionCode by exactly 1 (Android refuses an update whose code isn't higher). The
// console's lowest version (SA-16) and the download's latest.json read versionName; the Update screen compares it.
const APP_VERSION = '1.0.2';
const APP_VERSION_CODE = 3;

const host = (setting('LYTRO_APP_HOST') ?? 'https://app.lytro.app').replace(/\/+$/, '');
const googleServices = setting('GOOGLE_SERVICES_JSON') ?? './google-services.json';
// SA-33: the downloads bucket's folder for this app (its APKs and latest.json), beside the listener's files at the root.
const downloads = setting('LYTRO_DOWNLOAD_URL') ?? 'https://download.lytro.app/seller';

/** Item 20: the release's manifest never asks for these (test/release.test.ts keeps them out). */
export const BLOCKED_PERMISSIONS = [
  'android.permission.SYSTEM_ALERT_WINDOW',
  'android.permission.USE_BIOMETRIC',
  'android.permission.USE_FINGERPRINT',
  'android.permission.READ_EXTERNAL_STORAGE',
] as const;

const config: ExpoConfig = {
  name: 'Lytro',
  slug: 'lytro-seller',
  version: APP_VERSION,
  orientation: 'portrait',
  scheme: 'lytro',
  icon: './assets/icon.png',
  android: {
    package: 'app.lytro.seller',
    versionCode: APP_VERSION_CODE,
    adaptiveIcon: { foregroundImage: './assets/adaptive-icon.png', backgroundColor: '#0e7d74' },
    permissions: ['POST_NOTIFICATIONS'],
    // The owner's fixes (item 20): Play Protect flagged 1.0.0 as possibly harmful. Its manifest held React Native's and
    // the libraries' defaults the app never uses, so a prebuild removes them (tools:node="remove"):
    // - "draw over other apps" (the template's, for the debug menu; an overlay-malware signal);
    // - fingerprint and biometric (expo-secure-store's; no biometric sign-in);
    // - reading shared storage (photos come from Android's own picker, a share or the camera, which need none).
    // Writing stays: the export's download needs it on Android 7 to 9.
    blockedPermissions: [...BLOCKED_PERMISSIONS],
    ...(existsSync(googleServices) ? { googleServicesFile: googleServices } : {}),
  },
  plugins: [
    'expo-secure-store',
    // The sketch's Bangla type: Hind Siliguri's Bangla letters, one file per weight (src/ui/theme.ts `font`).
    [
      'expo-font',
      {
        fonts: [
          './assets/fonts/HindSiliguri-Regular.ttf',
          './assets/fonts/HindSiliguri-Medium.ttf',
          './assets/fonts/HindSiliguri-SemiBold.ttf',
          './assets/fonts/HindSiliguri-Bold.ttf',
          // PR F: the web payment page's own Hind Siliguri, Latin letters too, for the Send Money screens only
          // (G-46, G-46b, G-47, G-56: "Hind Siliguri for both scripts, as on the page").
          './assets/fonts/HindSiliguriPage-Regular.ttf',
          './assets/fonts/HindSiliguriPage-Medium.ttf',
          './assets/fonts/HindSiliguriPage-SemiBold.ttf',
          './assets/fonts/HindSiliguriPage-Bold.ttf',
        ],
      },
    ],
    // C-01: Android's own splash in the sketch's teal, then the app's.
    './plugins/with-splash',
    [
      'expo-notifications',
      {
        // SELLER-APP-DESIGN §4.2: Lytro's own tones, the sharp one for new orders only.
        sounds: ['./assets/sounds/new_order.wav', './assets/sounds/payment.wav'],
        color: '#0e7d74',
      },
    ],
    // SELLER-APP-DESIGN §7e: shared text and photos, Direct Share, the icon's shortcuts.
    './plugins/with-share-targets',
    // PR C (D-06): the camera first, asked for on the tap that opens it; no microphone (photos only).
    ['expo-camera', { recordAudioAndroid: false, barcodeScannerEnabled: false }],
    // D-07, D-13: more photos from the gallery (Android's own photo picker, no permission), or one more shot.
    ['expo-image-picker', { microphonePermission: false }],
    // SA-19: Android 7 and up, the lowest the SDK allows.
    ['expo-build-properties', { android: { minSdkVersion: 24 } }],
    // The release key from LYTRO_SELLER_KEY's file, read by Gradle; without it the template's debug signing, as CI's.
    './plugins/with-release-signing',
  ],
  extra: {
    apiHost: host,
    turnstileSiteKey: setting('LYTRO_TURNSTILE_SITE_KEY') ?? null,
    downloadUrl: downloads,
    // apps/seller-app/compare: a build that opens a screen with the sketch's values; never set for a release.
    preview: setting('LYTRO_PREVIEW') === '1',
    // PLAY-RELEASE-PLAN §2: LYTRO_CHANNEL=play builds the Google Play bundle, whose money screens show status only;
    // anything else is the download from download.lytro.app, with every buying screen.
    channel: setting('LYTRO_CHANNEL') === 'play' ? 'play' : 'direct',
  },
};

export default config;

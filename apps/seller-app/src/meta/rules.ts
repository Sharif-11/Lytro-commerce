import type { MetaConnectPageView, MetaConnectionView, MetaStepState } from '@lytronix/validators';
import type { MetaWordKey } from './words';

// E2 (F-18…F-21): Facebook ও Meta as plain functions, tested without the screen (test/storefront.test.ts). The web's
// own rules (apps/dashboard/src/views/settings/meta.tsx, facebook-connect.tsx).

/**
 * What the page shows: the manual fields alone while Facebook connect isn't offered (Meta's account locked, the switch
 * off) and the shop has no connection -- the web's page today; else the connect card (F-18), its steps while it sets up
 * (F-19), or the connection (F-20). The manual fields fold under নিজে দিন (অ্যাডভান্সড) (F-21) beside the connect card.
 */
export type MetaStep =
  | { kind: 'manual' }
  | { kind: 'connect'; manualPixelId: string | null }
  | { kind: 'setting-up'; connection: MetaConnectionView; failed: boolean }
  | { kind: 'connected'; connection: MetaConnectionView; ended: boolean };

export function metaStep(page: MetaConnectPageView | null): MetaStep {
  const connection = page?.connection ?? null;
  if (connection === null) {
    return page?.available === true
      ? { kind: 'connect', manualPixelId: page.manualPixelId }
      : { kind: 'manual' };
  }
  if (connection.status === 'setting_up')
    return {
      kind: 'setting-up',
      connection,
      failed: Object.values(connection.steps).some((state) => state === 'failed'),
    };
  return { kind: 'connected', connection, ended: connection.status === 'ended' };
}

/** FC-5: the four steps in order, with their words. */
export const META_STEPS: readonly {
  step: 'pixel' | 'feed' | 'link' | 'page';
  words: MetaWordKey;
}[] = [
  { step: 'pixel', words: 'fcStepPixel' },
  { step: 'feed', words: 'fcStepFeed' },
  { step: 'link', words: 'fcStepLink' },
  { step: 'page', words: 'fcStepPage' },
];

/** A step's mark: ticked once done (or done without what wasn't allowed), turning while it runs, else waiting. */
export function stepMark(state: MetaStepState): 'done' | 'now' | 'failed' {
  if (state === 'done' || state === 'not_allowed') return 'done';
  if (state === 'failed') return 'failed';
  return 'now';
}

/** F-20's rows (the web's connected card): what each part does now, and its tick, বাকি or বন্ধ. */
export function connectedRows(
  connection: MetaConnectionView,
): { label: MetaWordKey; value: MetaWordKey; pixel?: string; state: 'ok' | 'warn' | 'off' }[] {
  const ended = connection.status === 'ended';
  const posts = connection.steps.page === 'done';
  return [
    {
      label: 'fcWPixel',
      value: connection.pixelId ? 'fcPixelGoing' : 'fcMissing',
      ...(connection.pixelId ? { pixel: connection.pixelId } : {}),
      state: connection.pixelId ? 'ok' : 'warn',
    },
    {
      label: 'fcWSrv',
      value: ended ? 'fcSrvStopped' : 'fcSrvGoing',
      state: ended ? 'off' : 'ok',
    },
    {
      label: 'fcWCat',
      value: connection.catalogId ? (ended ? 'fcCatKeeps' : 'fcCatHourly') : 'fcMissing',
      state: connection.catalogId ? 'ok' : 'warn',
    },
    {
      label: 'fcWPosts',
      value: ended ? 'fcPostsOff' : posts ? 'fcPostsReady' : 'fcPostsNotAllowed',
      state: ended ? 'off' : posts ? 'ok' : 'warn',
    },
  ];
}

/**
 * What সেভ করুন sends (LND-15…LND-17): the pixel (empty clears it) and a new token only when one is typed -- left out,
 * the saved token stays. The token is never kept on the phone after this.
 */
export function trackingInput(
  pixel: string,
  token: string,
): { metaPixelId: string | null; conversionsApiToken?: string } {
  const newToken = token.trim();
  return {
    metaPixelId: pixel.trim() === '' ? null : pixel.trim(),
    ...(newToken === '' ? {} : { conversionsApiToken: newToken }),
  };
}

/** A pixel ID as it is typed: digits only (the web's field). */
export function pixelDigits(typed: string): string {
  return typed.replace(/\D/g, '');
}

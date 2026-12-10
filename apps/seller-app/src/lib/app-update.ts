import * as SecureStore from 'expo-secure-store';
import { useCallback, useEffect, useState } from 'react';
import {
  checkUpdate,
  downloadUpdate,
  onUpdateReady,
  restartIntoUpdate,
  type UpdateCheck,
} from '../../modules/lytro-updates/src';

/** The Play version code whose sheet the seller was shown, so each newer version asks once. */
const ASKED_KEY = 'lytro.update-asked';

/** The card's height over the tab bar (C-92), and a gap: a tab's own button above it moves up by this. */
export const UPDATE_CARD_ROOM = 92;

/**
 * C-92: what to do with Play's answer -- show the banner (downloaded already), show Play's own sheet once for a version
 * not offered before, or nothing.
 */
export function updateStep(found: UpdateCheck, asked: string | null): 'ready' | 'ask' | 'none' {
  if (found.state === 'ready') return 'ready';
  if (found.state === 'available' && asked !== String(found.versionCode)) return 'ask';
  return 'none';
}

/**
 * C-92 (the seller app's polish): a newer Lytro on Google Play, one watch for the whole shop. Play's sheet is offered
 * once a version; while the seller keeps working it downloads, and then each tab that shows the card (Home, Orders)
 * says "লিট্রোর নতুন আপডেট রেডি" with আপডেট, which restarts into it. The forced update screen (SA-16) is apart: a
 * version the server no longer serves shows only that.
 */
class UpdateWatch {
  private ready = false;
  private started = false;
  private readonly listeners = new Set<(ready: boolean) => void>();

  start(): void {
    if (this.started) return;
    this.started = true;
    onUpdateReady(() => {
      this.set(true);
    });
    void this.look().catch(() => undefined);
  }

  isReady(): boolean {
    return this.ready;
  }

  subscribe(listener: (ready: boolean) => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private async look(): Promise<void> {
    const found = await checkUpdate();
    const step = updateStep(found, await SecureStore.getItemAsync(ASKED_KEY));
    if (step === 'ready') this.set(true);
    if (step === 'ask' && found.state === 'available') {
      await SecureStore.setItemAsync(ASKED_KEY, String(found.versionCode));
      await downloadUpdate();
    }
  }

  private set(ready: boolean): void {
    this.ready = ready;
    for (const listener of this.listeners) listener(ready);
  }
}

const watch = new UpdateWatch();

/** Starts the one watch (the shop's tabs, once a session). */
export function watchForUpdates(): void {
  watch.start();
}

/** Whether a newer Lytro is downloaded, and the restart into it. */
export function useUpdateReady(): { ready: boolean; restart: () => void } {
  const [ready, setReady] = useState(watch.isReady());
  useEffect(() => watch.subscribe(setReady), []);
  const restart = useCallback(() => {
    void restartIntoUpdate();
  }, []);
  return { ready, restart };
}

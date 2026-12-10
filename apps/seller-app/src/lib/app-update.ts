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
 * C-92 (the seller app's polish): a newer Lytro on Google Play. Play's sheet is offered once a version; while the seller
 * keeps working it downloads, and then "লিট্রোর নতুন আপডেট রেডি" with আপডেট, which restarts into it. The forced update
 * screen (SA-16) is apart: a version the server no longer serves shows only that.
 */
export function useUpdateReady(): { ready: boolean; restart: () => void } {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    let live = true;
    const off = onUpdateReady(() => {
      if (live) setReady(true);
    });
    const look = async (): Promise<void> => {
      const found = await checkUpdate();
      const step = updateStep(found, await SecureStore.getItemAsync(ASKED_KEY));
      if (!live) return;
      if (step === 'ready') setReady(true);
      if (step === 'ask' && found.state === 'available') {
        await SecureStore.setItemAsync(ASKED_KEY, String(found.versionCode));
        await downloadUpdate();
      }
    };
    look().catch(() => undefined);
    return () => {
      live = false;
      off();
    };
  }, []);
  const restart = useCallback(() => {
    void restartIntoUpdate();
  }, []);
  return { ready, restart };
}

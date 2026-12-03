import { useEffect } from 'react';
import { useLocation, useNavigate } from '@tanstack/react-router';
import { usePushKey } from '@/api/notifications';
import { runsInstalled } from '@/lib/install-prompt';

// ONBOARDING-FLOW-DESIGN §7.7, K on an iPhone (the sketch's `oe-app-notify-iphone`, PNG 10): an iPhone shows
// notifications only to an app on its home screen, so the question waits for that app's first opening, after its one
// sign-in. Asked once on the device: answered, or put off, it never comes back (Settings has the switch).
const ASKED_KEY = 'lytro.iphone-app-notify-asked';
const IPHONE = /iPhone|iPad|iPod/;

function asked(): boolean {
  try {
    return window.localStorage.getItem(ASKED_KEY) === '1';
  } catch {
    // A device that keeps nothing never gets asked here: Settings still has the switch.
    return true;
  }
}

/** The question was answered or put off on this device: it never comes back here. */
export function markIphoneAppAsked(): void {
  try {
    window.localStorage.setItem(ASKED_KEY, '1');
  } catch {
    // Nothing kept: see asked().
  }
}

/** Whether this is an iPhone's home-screen app that has never been asked, and whose person can still be. */
function mayAsk(): boolean {
  return (
    IPHONE.test(navigator.userAgent) &&
    runsInstalled() &&
    'Notification' in window &&
    Notification.permission === 'default' &&
    !asked()
  );
}

/** On the shop's pages: an iPhone's home-screen app opening for the first time goes to the question once. */
export function useIphoneAppNotify(slug: string): void {
  const navigate = useNavigate();
  const location = useLocation();
  const key = usePushKey();
  const publicKey = key.data ?? null;
  useEffect(() => {
    if (publicKey === null || !mayAsk() || location.pathname.endsWith('/welcome/notify')) return;
    void navigate({ to: '/$shop/welcome/notify', params: { shop: slug } });
  }, [location.pathname, navigate, publicKey, slug]);
}

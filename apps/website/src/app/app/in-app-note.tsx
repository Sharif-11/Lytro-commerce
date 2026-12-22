'use client';

import { useSyncExternalStore } from 'react';
import { Icon } from '@/components/ui/icon';
import { isInAppBrowser } from '@/lib/downloads/device';

// Nothing to listen to: a browser's user agent doesn't change while the page is open.
const unchanging = () => () => undefined;

/**
 * SITE-PAGES-DESIGN §6b: the note above the download button, only inside the browser of Facebook, Messenger or
 * Instagram, where an APK download fails. The page is cached for every device, so the browser decides, by the same check
 * as the download buttons; the server renders nothing here.
 */
export function InAppNote({ text }: { text: string }) {
  const inApp = useSyncExternalStore(
    unchanging,
    () => isInAppBrowser(navigator.userAgent),
    () => false,
  );
  if (!inApp) return null;
  return (
    <p
      role="note"
      className="mt-5 flex max-w-[560px] items-start gap-2.5 rounded-[12px] border border-accent-300 bg-[rgba(242,165,22,0.16)] px-3.5 py-3 font-semibold text-white"
    >
      <Icon name="notice" size={18} className="mt-[3px] text-accent-300" />
      <span>{text}</span>
    </p>
  );
}

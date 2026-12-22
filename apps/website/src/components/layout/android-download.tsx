'use client';

import { useSyncExternalStore } from 'react';
import { Icon } from '@/components/ui/icon';
import { APP_INSTALL_STEPS, APP_PAGE, downloadAddress } from '@/lib/downloads/device';
import { Copy, type Bilingual } from '@/lib/i18n/copy';
import type { Language } from '@/lib/i18n/language';

const text = {
  download: { bn: 'Android অ্যাপ ডাউনলোড', en: 'Download for Android' },
  how: { bn: 'কীভাবে ইনস্টল করবেন?', en: 'How to install?' },
} satisfies Record<string, Bilingual>;

/** The Android robot, filled (the Icon set is line-drawn). */
function AndroidRobot() {
  return (
    <svg viewBox="0 0 24 24" className="rb" aria-hidden="true">
      <path
        fill="currentColor"
        fillRule="evenodd"
        d="M4 18.5a8 8 0 0 1 16 0zM8.2 15a1.1 1.1 0 1 0 2.2 0a1.1 1.1 0 1 0-2.2 0zM13.6 15a1.1 1.1 0 1 0 2.2 0a1.1 1.1 0 1 0-2.2 0z"
      />
      <path
        d="M7.6 12.1L5.9 9.3M16.4 12.1l1.7-2.8"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
      />
    </svg>
  );
}

// Nothing to listen to: a browser's user agent doesn't change while the page is open.
const unchanging = () => () => undefined;

/**
 * The seller app's download button, ONE component for the landing page's hero and the phone menu (SITE-PAGES-DESIGN
 * §6b; the sketch's `.apk`): bold white, the Android robot and a download arrow, and "How to install?" under it. The
 * server renders it opening the app's page, with the newest file (`file`, from the seller app's latest.json) beside it
 * in `data-apk`; in the browser it opens the file instead on an Android phone's own browser. With no script, or no
 * file, it stays the page.
 */
export function AndroidDownload({ file, language }: { file: string | null; language: Language }) {
  const copy = new Copy(language);
  const href = useSyncExternalStore(
    unchanging,
    () => downloadAddress(navigator.userAgent, file),
    () => APP_PAGE,
  );
  return (
    <div className="apk">
      <a href={href} className="btn btn-bold apk-btn" data-apk={file ?? undefined}>
        <AndroidRobot />
        <span>{copy.of(text.download)}</span>
        <Icon name="download" size={20} />
      </a>
      <a href={APP_INSTALL_STEPS} className="how">
        {copy.of(text.how)}
      </a>
    </div>
  );
}

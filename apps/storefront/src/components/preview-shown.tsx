'use client';

import { useEffect } from 'react';
import { SAMPLE_PREVIEW_SHOWN } from '@lytronix/validators/common';

/**
 * ONBOARDING-FLOW-DESIGN §7.6 (the owner, 2026-12-02): the dashboard's first-visit tour frames the seller's preview and
 * shows it only once a page of it has drawn, so this says so to the page framing it -- and only inside a frame, and only
 * on a preview's page (the layout's choice). Any origin may hear it: it carries nothing but its name, only the dashboard
 * may frame a preview (deploy/Caddyfile), and the dashboard listens to the shop's own address alone.
 */
export function PreviewShown() {
  useEffect(() => {
    if (window.parent === window) return;
    window.parent.postMessage({ type: SAMPLE_PREVIEW_SHOWN }, '*');
  }, []);
  return null;
}

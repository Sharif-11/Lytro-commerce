import { useCallback, useEffect } from 'react';
import { useNavigate } from '@tanstack/react-router';
import { useHelpLine } from '@/api/help-line';
import { installWayOf, runsInstalled, useInstallOffer } from '@/lib/install-prompt';
import { installStepShows, supportStepShows, takesWelcome } from '@/lib/welcome';
import { useShell } from '@/shell/shell-context';

/**
 * ONBOARDING-FLOW-DESIGN §7.6: the tour bar's main button (the sketch's `.go`); §7.8's hello on WhatsApp in its own
 * green (`.wago`).
 */
export function welcomeGoClass(tone: 'main' | 'whatsapp' = 'main'): string {
  const colour = tone === 'whatsapp' ? 'bg-[#128c4a]' : 'bg-[#0e6b66]';
  return `flex h-[50px] flex-none items-center justify-center gap-2 rounded-[12px] border-0 ${colour} px-[26px] text-[17px] font-bold whitespace-nowrap text-white no-underline disabled:opacity-60`;
}

/** The tour bar's quiet button: পরে করব (the sketch's `.skip`). */
export function welcomeSkipClass(): string {
  return 'h-11 flex-none border-0 bg-transparent text-[16px] font-semibold text-[#0e6b66]';
}

/**
 * The tour is its owner's, for a shop that still shows samples. Staff go Home. An owner whose shop no longer shows
 * them goes Home too (§7.10: the add form removed them, so the tour is over -- Back from the form lands there rather than
 * bouncing forward again); set-up only ever sends a shop that shows samples into the tour.
 */
export function useWelcomeGate(): boolean {
  const navigate = useNavigate();
  const { slug, tenant, viewer } = useShell();
  const allowed = takesWelcome(viewer.isOwner, tenant);
  useEffect(() => {
    if (allowed) return;
    void navigate({ to: '/$shop', params: { shop: slug }, replace: true });
  }, [allowed, navigate, slug]);
  return allowed;
}

/** Where the tour goes after a step, by the same rule on every path (§7.7, §7.8). */
export interface TourSteps {
  /** The install step shows for this browser (§7.7, cases A to G). */
  install: boolean;
  /** Lytro's support step shows: the help line has a WhatsApp (§7.8). */
  support: boolean;
  /** Whether `support` is known: the help line has answered (or failed). A step that leaves by itself waits for it. */
  ready: boolean;
  /** After the shop (its logo, or its logo skipped, or a shop that didn't open): the install step, or what follows it. */
  afterShop: (replace?: boolean) => void;
  /** After the install step, in any of its ends: the support step, or the product form. */
  afterInstall: (replace?: boolean) => void;
  /** The tour's end: the product form, as the first landing. */
  toProductForm: (replace?: boolean) => void;
}

export function useTourSteps(): TourSteps {
  const navigate = useNavigate();
  const { slug } = useShell();
  const line = useHelpLine();
  const offered = useInstallOffer();
  const install = installStepShows(installWayOf(navigator.userAgent, runsInstalled(), offered));
  const support = supportStepShows(line.data);

  const toProductForm = useCallback(
    (replace = false) => {
      void navigate({
        to: '/$shop/products/new',
        params: { shop: slug },
        search: { first: 1 },
        replace,
      });
    },
    [navigate, slug],
  );
  const afterInstall = useCallback(
    (replace = false) => {
      if (support) void navigate({ to: '/$shop/welcome/support', params: { shop: slug }, replace });
      else toProductForm(replace);
    },
    [navigate, slug, support, toProductForm],
  );
  const afterShop = useCallback(
    (replace = false) => {
      if (install) void navigate({ to: '/$shop/welcome/app', params: { shop: slug }, replace });
      else afterInstall(replace);
    },
    [afterInstall, install, navigate, slug],
  );
  return { install, support, ready: !line.isPending, afterShop, afterInstall, toProductForm };
}

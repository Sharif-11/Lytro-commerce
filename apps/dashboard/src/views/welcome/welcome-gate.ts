import { useEffect } from 'react';
import { useNavigate } from '@tanstack/react-router';
import { takesWelcome } from '@/lib/welcome';
import { useShell } from '@/shell/shell-context';

/** ONBOARDING-FLOW-DESIGN §7.6: the tour bar's main button (the sketch's `.go`). */
export function welcomeGoClass(): string {
  return 'flex h-[50px] flex-none items-center justify-center gap-2 rounded-[12px] border-0 bg-[#0e6b66] px-[26px] text-[17px] font-bold whitespace-nowrap text-white no-underline disabled:opacity-60';
}

/**
 * The tour is its owner's, for a shop that still shows samples: anyone else, or a shop without them, goes where it
 * would have gone without the tour -- staff Home, the owner the product form, as today's first landing.
 */
export function useWelcomeGate(): boolean {
  const navigate = useNavigate();
  const { slug, tenant, viewer } = useShell();
  const allowed = takesWelcome(viewer.isOwner, tenant);
  useEffect(() => {
    if (allowed) return;
    if (!viewer.isOwner) {
      void navigate({ to: '/$shop', params: { shop: slug }, replace: true });
      return;
    }
    void navigate({
      to: '/$shop/products/new',
      params: { shop: slug },
      search: { first: 1 },
      replace: true,
    });
  }, [allowed, navigate, slug, viewer.isOwner]);
  return allowed;
}

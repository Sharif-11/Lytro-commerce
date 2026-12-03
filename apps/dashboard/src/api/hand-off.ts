import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { HandOffLink, HandOffTarget } from '@lytronix/validators';
import { tenantSession } from '@/session/tenant-session';
import type { SignedInBody } from '@/types/auth';

/** The trade's answer: a sign-in's, with the shop and where Chrome lands. */
export interface HandedOff extends SignedInBody {
  slug: string;
  to: HandOffTarget;
}

/**
 * POST /hand-off (ONBOARDING-FLOW-DESIGN §7.7): a one-time, two-minute link that signs Chrome in as this person, in
 * this shop. Asked for at the tap on Chrome-এ খুলুন, never ahead of it, so it is fresh when Chrome opens.
 */
export function useAskHandOff() {
  return useMutation({
    mutationFn: (to: HandOffTarget) => tenantSession.client.post<HandOffLink>('/hand-off', { to }),
  });
}

/**
 * POST /auth/hand-off: Chrome trades the link for its own session. Whatever this browser held before is let go, as at
 * any sign-in, so the shop it opens answers for this person.
 */
export function useTradeHandOff() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (token: string) =>
      tenantSession.client.post<HandedOff>('/auth/hand-off', { token }),
    onSuccess: (traded) => {
      tenantSession.setSignedIn(traded.csrfToken);
      queryClient.removeQueries();
    },
  });
}

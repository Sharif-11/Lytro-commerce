import { useMutation, useQuery } from '@tanstack/react-query';
import { tenantSession } from '@/session/tenant-session';

/** CS-3: the setup session the console's one-time link opened. */
export interface SetupEntered {
  slug: string;
  csrfToken: string;
  operator: string | null;
  endsAt: string;
}

/** CS-8: what Lytro set up, for the seller's first sign-in. */
export interface HandoverWelcome {
  shopName: string;
  slug: string;
  logo: { urls: { thumbnail: string } } | null;
  photos: string[];
  productCount: number;
  categoryCount: number;
  termsOwed: boolean;
}

// OPERATOR-CREATED-SHOPS-PLAN: setup mode's way in and out, and the seller's welcome at the first sign-in.
export function useEnterSetup() {
  return useMutation({
    mutationFn: (code: string) => tenantSession.client.post<SetupEntered>('/setup/enter', { code }),
    onSuccess: (entered) => {
      tenantSession.enterSetup(entered.csrfToken);
    },
  });
}

export function useLeaveSetup(onDone: () => void) {
  return useMutation({
    mutationFn: () => tenantSession.client.post<{ ok: true }>('/setup/leave', {}),
    onSettled: () => {
      tenantSession.leaveSetup();
      onDone();
    },
  });
}

/** CS-8: null for a shop that signed up by itself (the server answers 404). */
export function useHandoverWelcome(enabled: boolean) {
  return useQuery({
    queryKey: ['setup', 'welcome'],
    enabled,
    retry: false,
    queryFn: async (): Promise<HandoverWelcome | null> => {
      try {
        return await tenantSession.client.get<HandoverWelcome>('/setup/welcome');
      } catch {
        return null;
      }
    },
  });
}

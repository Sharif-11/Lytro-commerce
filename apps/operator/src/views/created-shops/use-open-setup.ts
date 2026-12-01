import { useState } from 'react';
import { useSetupLink } from '@/api/created-shops';

/**
 * CS-3: "শপ সাজান" asks for a one-time link and opens it in a new tab, which a browser allows only when the tab is
 * opened at the tap itself; the address follows once the server has made the link.
 */
export function useOpenSetup(): {
  open: (id: string) => void;
  opening: string | null;
  error: unknown;
} {
  const link = useSetupLink();
  const [opening, setOpening] = useState<string | null>(null);
  return {
    open: (id) => {
      const tab = window.open('', '_blank');
      if (tab) tab.opener = null;
      setOpening(id);
      link.mutate(id, {
        onSuccess: (made) => {
          if (tab) tab.location.href = made.url;
          else window.location.assign(made.url);
        },
        onError: () => {
          tab?.close();
          setOpening(null);
        },
      });
    },
    opening,
    error: link.error,
  };
}

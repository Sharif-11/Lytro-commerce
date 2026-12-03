import { useEffect } from 'react';
import { useNavigate, useSearch } from '@tanstack/react-router';
import { useTranslation } from 'react-i18next';
import { useTradeHandOff } from '@/api/hand-off';
import { OnboardingFrame, Spinner } from '@/components/onboarding/frame';
import { afterSignIn } from '@/session/after-sign-in';

// Each token is spent once server-side. StrictMode mounts twice in development, so a module-level set keyed by the token
// makes the call once per link (as the setup link does with its code).
const spentTokens = new Set<string>();

/**
 * ONBOARDING-FLOW-DESIGN §7.7: Chrome trades the one-time link Facebook's browser opened it on, by a POST, for its own
 * session, and lands on the tour's install step (or Home), signed in. Either way the address with the token is left
 * behind (replaced). A link it can't trade -- used, too old, refused -- leads to the normal sign-in, and after it to the
 * same place.
 */
export function HandOffEnter(): React.JSX.Element {
  const { t } = useTranslation('onboarding');
  const navigate = useNavigate();
  const search = useSearch({ from: '/auth/hand-off' });
  const trade = useTradeHandOff();

  useEffect(() => {
    const toSignIn = (): void => {
      if (search.shop) afterSignIn.remember({ slug: search.shop, to: search.to });
      void navigate({ to: '/sign-in', replace: true });
    };
    if (search.t === '') {
      toSignIn();
      return;
    }
    if (spentTokens.has(search.t)) return;
    spentTokens.add(search.t);
    trade.mutate(search.t, {
      onSuccess: (traded) => {
        if (traded.to === 'install') {
          void navigate({
            to: '/$shop/welcome/app',
            params: { shop: traded.slug },
            search: { handed: 1 },
            replace: true,
          });
        } else {
          void navigate({ to: '/$shop', params: { shop: traded.slug }, replace: true });
        }
      },
      onError: toSignIn,
    });
  }, [navigate, search.shop, search.t, search.to, trade]);

  return (
    <OnboardingFrame title={t('hoTitle')}>
      <Spinner />
    </OnboardingFrame>
  );
}

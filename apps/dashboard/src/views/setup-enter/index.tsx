import { useEffect } from 'react';
import { useNavigate, useSearch } from '@tanstack/react-router';
import { useTranslation } from 'react-i18next';
import { useEnterSetup } from '@/api/setup';
import { ErrorBanner } from '@/components/error-banner';
import { OnboardingFrame, Spinner } from '@/components/onboarding/frame';
import { Notice } from '@/components/onboarding/notice';

// Each code is spent once server-side. StrictMode mounts twice in development, so a module-level set keyed by the code
// makes the call once per link (as the OAuth callback does with its state).
const spentCodes = new Set<string>();

/**
 * OPERATOR-CREATED-SHOPS-PLAN CS-3: the console's one-time link opens a Lytro setup session for one shop, beside
 * any sign-in this browser already has, and lands on its Products.
 */
export function SetupEnter(): React.JSX.Element {
  const { t } = useTranslation('onboarding');
  const navigate = useNavigate();
  const search = useSearch({ from: '/auth/setup' });
  const enter = useEnterSetup();

  useEffect(() => {
    if (search.code === '' || spentCodes.has(search.code)) return;
    spentCodes.add(search.code);
    enter.mutate(search.code, {
      onSuccess: (entered) => {
        void navigate({ to: '/$shop/products', params: { shop: entered.slug }, replace: true });
      },
    });
  }, [enter, navigate, search.code]);

  return (
    <OnboardingFrame title={t('csEnterTitle')} lead={t('csEnterLead')}>
      {search.code === '' ? (
        <Notice tone="warn">{t('csEnterNoCode')}</Notice>
      ) : enter.isError ? (
        <ErrorBanner error={enter.error} />
      ) : (
        <Spinner />
      )}
    </OnboardingFrame>
  );
}

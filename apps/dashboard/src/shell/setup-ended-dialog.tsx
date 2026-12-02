import { useSyncExternalStore } from 'react';
import { useTranslation } from 'react-i18next';
import { SETUP_SESSION_HOURS } from '@lytronix/validators';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { consoleCreatedShopsUrl, setupEndedSignal } from '@/lib/setup-ended';
import { useShell } from './shell-context';

/**
 * OPERATOR-CREATED-SHOPS-PLAN CS-6 (small-fixes batch 4; the sketch's `cs-setup-ended` and `cs-setup-seller-in`): when
 * the server says the Lytro setup session ended, the operator is told why instead of a bare refusal -- its hours ran
 * out (OK, or back to the console), or the seller signed in and the shop is theirs now (back to the console).
 */
export function SetupEndedDialog(): React.JSX.Element | null {
  const { t } = useTranslation('shell');
  const { tenant } = useShell();
  const reason = useSyncExternalStore(setupEndedSignal.subscribe, setupEndedSignal.snapshot);
  if (reason === null) return null;
  const close = (): void => {
    setupEndedSignal.dismiss();
  };
  const toConsole = (
    <Button
      tone="primary"
      onClick={() => {
        window.location.assign(consoleCreatedShopsUrl(window.location));
      }}
    >
      {t('csEndedConsole')}
    </Button>
  );
  return reason === 'expired' ? (
    <Dialog
      open
      title={t('csEndedT')}
      onClose={close}
      actions={
        <>
          <Button tone="outline" onClick={close}>
            {t('csEndedOk')}
          </Button>
          {toConsole}
        </>
      }
    >
      {t('csEndedB', { hours: SETUP_SESSION_HOURS })}
    </Dialog>
  ) : (
    <Dialog open title={t('csSellerInT')} onClose={close} actions={toConsole}>
      {t('csSellerInB', { shop: tenant.shopName })}
    </Dialog>
  );
}

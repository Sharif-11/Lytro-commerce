import { useMemo, useState } from 'react';
import { creditsOf } from '@lytronix/validators/common';
import { credits } from '../billing/rules';
import { failureOf, useHub } from '../hub/hub-context';
import type { Order } from '../hub/model';
import type { OverQuotaView } from './model';
import { OverQuotaApi } from './over-quota-api';
import { unlockAsk, unlockLabel } from './rules';
import { UnlockSheet } from './ui';
import { ow } from './words';

type Asking =
  { kind: 'one'; id: string; view: OverQuotaView } | { kind: 'all'; view: OverQuotaView };

/**
 * OQ-03, OQ-07, OQ-12: unlocking with credits, asked first -- what it takes, what there is, what stays, no refund --
 * then the snackbar with what it took. One unlock opens the order at once (OQ-3); "সব আনলক" opens every locked order for
 * the total the seller saw (409 when it grew: the sheet shows the new figures).
 */
export function useUnlock(props: {
  /** One order opened: the order as it is now. */
  onOpened?: (order: Order) => void;
  /** Every locked order opened (or one), for the screen to read again. */
  onDone: () => void;
}): {
  askOne: (id: string, view: OverQuotaView) => void;
  askAll: (view: OverQuotaView) => void;
  element: React.JSX.Element;
} {
  const hub = useHub();
  const api = useMemo(() => new OverQuotaApi(hub.client), [hub.client]);
  const [asking, setAsking] = useState<Asking | null>(null);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  const close = (): void => {
    setAsking(null);
    setFailure(null);
  };
  const count = asking?.kind === 'all' ? asking.view.orders.locked : 1;
  const ask = asking ? unlockAsk(asking.view.rates.unlock, asking.view.credits, count) : null;
  const unlock = (): void => {
    if (!asking) return;
    setBusy(true);
    setFailure(null);
    const done =
      asking.kind === 'one'
        ? api.unlock(asking.id).then((order) => {
            hub.toast(ow('unlocked', { credits: credits(asking.view.rates.unlock) }));
            props.onOpened?.(order);
          })
        : api
            .unlockAll(creditsOf(asking.view.rates.unlock) * asking.view.orders.locked)
            .then((opened) => {
              hub.toast(
                ow('unlockedAll', { count: opened.unlocked, credits: credits(opened.charged) }),
              );
            });
    done
      .then(() => {
        close();
        hub.reloadHome();
        props.onDone();
      })
      .catch((error: unknown) => {
        setFailure(failureOf(error).text);
        // The credits or the locked orders changed meanwhile: the sheet shows them as they are now.
        void api
          .summary()
          .then((view) => {
            setAsking((was) => (was ? { ...was, view } : was));
          })
          .catch(() => undefined);
      })
      .finally(() => {
        setBusy(false);
      });
  };
  return {
    askOne: (id, view) => {
      setFailure(null);
      setAsking({ kind: 'one', id, view });
    },
    askAll: (view) => {
      setFailure(null);
      setAsking({ kind: 'all', view });
    },
    element: (
      <UnlockSheet
        open={asking !== null}
        ask={ask}
        label={
          asking === null
            ? ''
            : asking.kind === 'one'
              ? unlockLabel(asking.view.rates.unlock)
              : unlockLabel(asking.view.rates.unlock, asking.view.orders.locked)
        }
        busy={busy}
        failure={failure}
        onUnlock={unlock}
        onClose={close}
      />
    ),
  };
}

import { HubContext } from '../hub/hub-context';
import { PREVIEW_HUB } from '../hub/preview-hub';
import type { NotificationSwitch } from './model';
import { PhoneBody } from './screens/phone';
import { PrefsBody } from './screens/prefs';

const nothing = (): void => undefined;

/** F-15's kinds as an owner's shop answers them: orders and stock on, a courier kind off, money and account locked on. */
const KINDS: NotificationSwitch[] = [
  { kind: 'order_placed', group: 'orders', on: true, locked: false },
  { kind: 'payment_to_verify', group: 'payments', on: true, locked: true },
  { kind: 'payment_verified', group: 'payments', on: true, locked: false },
  { kind: 'parcel_attention', group: 'couriers', on: true, locked: false },
  { kind: 'parcel_moved', group: 'couriers', on: false, locked: false },
  { kind: 'low_stock', group: 'stock', on: true, locked: false },
  { kind: 'account_notice', group: 'account', on: true, locked: true },
  { kind: 'lytro_notice', group: 'account', on: true, locked: true },
];

/** LYTRO_PREVIEW builds only: F-15 (which news comes where) and S-07 (this phone's notifications, 3 unread). */
export function NoticesPreview(props: { id: 'F-15' | 'S-07' }): React.JSX.Element {
  return (
    <HubContext.Provider value={PREVIEW_HUB}>
      {props.id === 'F-15' ? (
        <PrefsBody
          kinds={KINDS}
          error={null}
          onRetry={nothing}
          granted
          isOwner
          email="rumana.megh@gmail.com"
          language="bn"
          onFlip={nothing}
          onSound={nothing}
          onAccount={nothing}
        />
      ) : (
        <PhoneBody
          permission="granted"
          unread={3}
          onTurnOn={nothing}
          onTest={nothing}
          onChange={nothing}
          onWhich={nothing}
        />
      )}
    </HubContext.Provider>
  );
}

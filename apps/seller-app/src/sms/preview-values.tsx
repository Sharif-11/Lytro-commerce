import { HubContext } from '../hub/hub-context';
import { PREVIEW_HUB } from '../hub/preview-hub';
import type { SmsEvent, SmsEventSetting, SmsLogRow, SmsSettings } from './model';
import { LogTab, SettingsTab, SmsBody } from './screens/sms';
import { NameSheet } from './sheets';

const nothing = (): void => undefined;
const later = (): Promise<void> => Promise.resolve();

/** The sketch's moment: 3 December, 10:42 in Dhaka (F-13's newest row is 10:41). */
const NOW = new Date('2026-12-03T04:42:00.000Z');

const TEMPLATES: Record<SmsEvent, string> = {
  order_placed: 'অর্ডার {order_number} পেয়েছি, মোট ৳{amount}। ধন্যবাদ!',
  payment_verified: 'অর্ডার {order_number}-এর ৳{amount} পেমেন্ট পেয়েছি।',
  order_shipped: 'অর্ডার {order_number} পাঠানো হয়েছে: {tracking_link}',
  order_delivered: 'অর্ডার {order_number} ডেলিভারি হয়েছে। ধন্যবাদ!',
  order_cancelled: 'অর্ডার {order_number} ক্যানসেল করা হয়েছে।',
  new_order_alert: 'নতুন অর্ডার {order_number}, মোট ৳{amount}।',
  payment_to_verify: 'অর্ডার {order_number}-এর ৳{amount} পেমেন্ট ভেরিফাই করুন।',
};

function event(name: SmsEvent, on: boolean): SmsEventSetting {
  return {
    event: name,
    recipient: name === 'new_order_alert' || name === 'payment_to_verify' ? 'owner' : 'shopper',
    on,
    template: TEMPLATES[name],
    edited: false,
    defaultTemplate: TEMPLATES[name],
    variables: ['order_number', 'amount', 'customer_name', 'tracking_link'],
    sample: '',
    units: 1,
    estimate: { basis: 'per_order', cost: '0.55' },
  };
}

/** F-12 with the sketch's values: মেঘ ফ্যাশন, a ৳300 (30,000 credits) cap with ৳84 spent, the switches as drawn. */
function settings(ownerPhone: string | null): SmsSettings {
  return {
    events: [
      event('order_placed', true),
      event('payment_verified', false),
      event('order_shipped', true),
      event('order_delivered', false),
      event('order_cancelled', false),
      event('new_order_alert', ownerPhone !== null),
      event('payment_to_verify', false),
    ],
    essentials: [
      { kind: 'shopper_code', words: 'মেঘ ফ্যাশন: আপনার কোড 482913', payer: 'balance' },
      {
        kind: 'staff_reset_code',
        words: 'Lytro: আপনার পাসওয়ার্ড রিসেট কোড 482913',
        payer: 'free_then_balance',
      },
      { kind: 'shop_ready', words: 'Lytro: মেঘ ফ্যাশন রেডি।', payer: 'free' },
    ],
    ownerPhone,
    smsName: 'মেঘ ফ্যাশন',
    usesShopName: true,
    shopName: 'মেঘ ফ্যাশন',
    monthlySpendCap: '300',
    spentThisMonth: '84',
    cycleStart: '2026-11-25T00:00:00.000Z',
    cycleEnd: '2026-12-25T00:00:00.000Z',
    unitSize: 67,
    rate: '0.55',
  };
}

function log(
  id: number,
  toPhone: string,
  body: string,
  status: SmsLogRow['status'],
  units: number,
  cost: string,
  createdAt: string,
): SmsLogRow {
  return {
    id,
    kind: 'order_placed',
    toPhone,
    units,
    cost,
    status,
    blockedReason: null,
    orderId: null,
    orderNumber: null,
    body,
    createdAt,
  };
}

/** F-13's three rows: two sent, one the SMS service refused (nothing charged). */
const LOG: SmsLogRow[] = [
  log(
    3,
    '01711234567',
    'মেঘ ফ্যাশন: আপনার অর্ডার #261203-0007 পেয়েছি। মোট ৳1,970।',
    'sent',
    1,
    '0.55',
    '2026-12-03T04:41:00.000Z',
  ),
  log(
    2,
    '01812345678',
    'মেঘ ফ্যাশন: অর্ডার #261202-0018 পাঠানো হয়েছে। ট্র্যাক: …',
    'sent',
    2,
    '1.10',
    '2026-12-02T09:15:00.000Z',
  ),
  log(
    1,
    '01555123456',
    'মেঘ ফ্যাশন: আপনার অর্ডার #261202-0011 পেয়েছি…',
    'failed',
    1,
    '0',
    '2026-12-02T06:20:00.000Z',
  ),
];

function Settings(props: {
  ownerPhone: string | null;
  nameOpen?: boolean;
  /** PL-11: 20 credits left, an SMS needs 55. */
  balance?: { amount: string };
}): React.JSX.Element {
  const shown = settings(props.ownerPhone);
  return (
    <SmsBody
      tab="settings"
      onTab={nothing}
      over={
        props.nameOpen ? (
          <NameSheet
            open
            settings={shown}
            host="megh-fashion.lytro.app"
            typed="মেঘ"
            onClose={nothing}
            onSave={later}
          />
        ) : null
      }
    >
      <SettingsTab
        settings={shown}
        balance={props.balance ?? null}
        isOwner
        readOnly={false}
        canSeeRates
        onSwitch={nothing}
        onOpen={nothing}
        onName={nothing}
        onCap={nothing}
        onPhone={nothing}
        onTopUp={nothing}
        onRates={nothing}
      />
    </SmsBody>
  );
}

/**
 * LYTRO_PREVIEW builds only: F-12, F-13 (the log), F-14 (the name sheet over F-12), O-25 (no phone yet) and PL-11 (the
 * Play build's F-12 short of credits).
 */
export function SmsPreview(props: {
  id: 'F-12' | 'F-13' | 'F-14' | 'O-25' | 'PL-11';
}): React.JSX.Element {
  let screen: React.JSX.Element;
  switch (props.id) {
    case 'F-12':
      screen = <Settings ownerPhone="01711234567" />;
      break;
    case 'PL-11':
      screen = <Settings ownerPhone="01711234567" balance={{ amount: '0.20' }} />;
      break;
    case 'F-14':
      screen = <Settings ownerPhone="01711234567" nameOpen />;
      break;
    case 'O-25':
      screen = <Settings ownerPhone={null} />;
      break;
    case 'F-13':
      screen = (
        <SmsBody tab="log" onTab={nothing}>
          <LogTab
            rows={LOG}
            error={null}
            more={false}
            loadingMore={false}
            now={NOW}
            onMore={nothing}
            onRetry={nothing}
            onOrder={nothing}
          />
        </SmsBody>
      );
      break;
  }
  return <HubContext.Provider value={PREVIEW_HUB}>{screen}</HubContext.Provider>;
}

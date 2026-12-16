import { NavigationContext, NavigationRouteContext } from '@react-navigation/native';
import { View } from 'react-native';
import { AccountDeleteScreen, DeletionWindowCard, type DeletionView } from './account/deletion';
import type { AddonOffer, BillingPayment, UsageFigure } from './billing/model';
import { WalletPreview } from './billing/preview-values';
import { playPlanCardOf, type PlanCardInput } from './billing/rules';
import { BillingBody } from './billing/screens/billing';
import { AddonsBody } from './billing/screens/extras';
import { PlanStatusBody } from './billing/screens/plan-status';
import { FormPreview } from './catalogue/preview-values';
import { HubContext, type Hub } from './hub/hub-context';
import { B2Preview } from './hub/preview-b2';
import { PREVIEW_HUB, PREVIEW_NAVIGATION, PREVIEW_ROUTE } from './hub/preview-hub';
import { HomePreview } from './hub/preview-values';
import { NewOrderScreen } from './hub/screens/new-order';
import { ListenerPreview } from './listener/preview-values';
import { headOf, initialOf, passwordLine, waysLine } from './profile/rules';
import { AccountBody } from './profile/screens/account';
import type { Identity } from './profile/model';
import { UpdateScreen } from './screens/simple-screens';
import { SmsPreview } from './sms/preview-values';
import { DomainBody } from './storefront/screens/domain';
import { color } from './ui/theme';

const nothing = (): void => undefined;

/** The 1.0.2 screens the preview build draws (PLAY-RELEASE-PLAN; the sketch's DL-* and PL-*). */
export const PLAY_PREVIEWS = [
  'DL-01',
  'DL-02',
  'DL-03',
  'DL-04',
  'DL-05',
  'DL-06',
  'DL-07',
  'DL-08',
  'DL-09',
  'DL-10',
  'DL-11',
  'PL-01',
  'PL-02',
  'PL-03',
  'PL-04',
  'PL-05',
  'PL-06',
  'PL-07',
  'PL-08',
  'PL-09',
  'PL-10',
  'PL-11',
  'PL-12',
  'PL-13',
  'PL-14',
  'PL-15',
  'PL-16',
] as const;
export type PlayPreviewId = (typeof PLAY_PREVIEWS)[number];

/** The sketch's owner: রুমানা আক্তার with মেঘ ফ্যাশন and রুমানা কালেকশন, two staff, her phone 017•••••842. */
const OWNER: DeletionView = {
  role: 'owner',
  deletesAt: null,
  shops: [
    { name: 'মেঘ ফ্যাশন', slug: 'megh-fashion' },
    { name: 'রুমানা কালেকশন', slug: 'rumana-collection' },
  ],
  staffCount: 2,
  to: '017•••••842',
};

/** DL-05…DL-07: deleted on 22 December (midnight in Dhaka, as the server keeps it). */
const DELETES_AT = '2026-12-21T19:00:00.000Z';

/** The sketch's staff login: সাকিব হাসান at মেঘ ফ্যাশন, the phone the shop gave it. */
const STAFF: DeletionView = {
  role: 'staff',
  deletesAt: null,
  shops: [],
  staffCount: 0,
  to: '018•••••320',
};

/** The shop a deletion screen reads its name from (a staff login's), archived while its owner's deletion waits. */
const DELETION_HUB: Hub = {
  ...PREVIEW_HUB,
  me: {
    tenant: { shopName: 'মেঘ ফ্যাশন', state: 'archived' },
  } as unknown as Hub['me'],
};

/** DL-03's owner before the deletion: 1,240 credits, Basic to 3 January (19 days from DL_NOW). */
const OWNER_HUB: Hub = {
  ...PREVIEW_HUB,
  home: { balance: { amount: '12.40', low: false } } as unknown as Hub['home'],
  me: {
    tenant: {
      shopName: 'মেঘ ফ্যাশন',
      state: 'active',
      planName: 'বেসিক',
      periodEnd: '2027-01-02T18:00:00.000Z',
    },
  } as unknown as Hub['me'],
};

/** The sketch's day for the deletion screens: 15 December, so the 7 days end on the 22nd. */
const DL_NOW = '2026-12-15T06:00:00.000Z';

/** The sketch's credits on 1.0.2's Homes: 1,240 (taka 12.40). */
const CREDITS = '12.40';

/** F-36's person (DL-01): her phone, her email and her Google account. */
const OWN: Identity[] = [
  { id: 'i1', kind: 'phone', value: '01711234567' },
  { id: 'i3', kind: 'google', value: 'rumana.megh@gmail.com' },
];

/** The Play build's Homes on Basic (PL-01, PL-07, DL-06…DL-08). */
const BASIC = { kind: 'basic', name: 'বেসিক', days: 0 } as const;

function card(input: Partial<PlanCardInput> & { state: string }, now: string) {
  return playPlanCardOf(
    {
      planName: 'বেসিক',
      periodEnd: null,
      lapseStages: null,
      onTrialPlan: false,
      prepaid: null,
      renewal: null,
      cheapest: null,
      ...input,
    },
    new Date(now),
  );
}

/** PL-02's month: 86 orders (no limit), 21 of 25 products, 180 MB of 250 MB. */
const MB = 1024 * 1024;
const USAGE: UsageFigure[] = [
  { metric: 'orders', used: 86, limit: null, unit: 'count', perCycle: true },
  { metric: 'products', used: 21, limit: 25, unit: 'count', perCycle: false },
  { metric: 'storage', used: 180 * MB, limit: 250 * MB, unit: 'bytes', perCycle: false },
];

/** E-04's payments (PL-05): Growth for 3 months being checked, an add-on, two earlier ones. */
function payment(
  id: string,
  kind: BillingPayment['kind'],
  amount: string,
  state: BillingPayment['state'],
  quotedAt: string,
  extra: Partial<BillingPayment> = {},
): BillingPayment {
  return {
    id,
    kind,
    planId: null,
    billingTermId: null,
    amount,
    state,
    method: null,
    transactionId: null,
    senderNumber: null,
    quotedAt,
    planName: null,
    billingTerm: null,
    invoice: null,
    addons: [],
    earlierShop: false,
    ...extra,
  };
}
const THREE = { labelBn: '3 মাস', labelEn: '3 months', months: 3 };
const ONE = { labelBn: '1 মাস', labelEn: '1 month', months: 1 };
const E04_NOW = '2026-12-04T05:20:00.000Z';
const E04_PAYMENTS: BillingPayment[] = [
  payment('e1', 'renewal', '1947', 'checking', E04_NOW, {
    planName: 'Growth',
    billingTerm: THREE,
    method: 'bkash',
  }),
  payment('e2', 'addon', '99', 'paid', '2026-12-02T05:00:00.000Z', {
    method: 'balance',
    addons: [{ labelBn: '5 GB স্টোরেজ', labelEn: '5 GB storage', quantity: 1 }],
  }),
  payment('e3', 'purchase', '649', 'paid', '2026-11-12T05:00:00.000Z', {
    planName: 'Growth',
    billingTerm: ONE,
    method: 'nagad',
  }),
  payment('e4', 'purchase', '349', 'cancelled', '2026-10-14T05:00:00.000Z', {
    planName: 'Starter',
    billingTerm: ONE,
    method: 'bkash',
  }),
];

/** PL-10's add-ons already on: one more staff to 31 December, 5 GB of storage to 9 January. */
function addon(id: string, limitKey: string, unitSize: number, expiresAt: string): AddonOffer {
  return {
    addon: {
      id,
      key: limitKey,
      kind: 'limit',
      limitKey,
      unitSize,
      price: '99',
      labelEn: '',
      labelBn: '',
    },
    price: null,
    expiresAt,
    blockedBy: 'AddonAlreadyActive',
    amounts: [],
    daysLeft: null,
    renewalPrice: null,
  };
}

/** SH-07's message (the sketch's SH_MSG), already in New order. */
const MESSAGE =
  'নাম রুমানা আক্তার, 01711234567, বাসা ১২, রোড ৩, মিরপুর ১০, ঢাকা। নীল কুর্তি M সাইজ।';

/**
 * LYTRO_PREVIEW builds only (compare/): 1.0.2's screens with the sketch's values. DL-* delete the account (any build);
 * PL-* are the Google Play build's money screens, status only (screens/preview.tsx draws them as the Play channel).
 */
export function PlayPreview(props: { id: PlayPreviewId }): React.JSX.Element | null {
  switch (props.id) {
    case 'DL-01':
    case 'DL-02': {
      const staff = props.id === 'DL-02';
      return (
        <AccountBody
          view={
            staff
              ? {
                  head: {
                    ...headOf('সাকিব হাসান', [], '01819456320'),
                    initial: initialOf('সাকিব হাসান'),
                  },
                  staffOf: 'মেঘ ফ্যাশন',
                  password: passwordLine([], true),
                  ways: waysLine([]),
                  email: { value: null, bounced: false },
                }
              : {
                  head: {
                    ...headOf('রুমানা আক্তার', OWN, null),
                    initial: initialOf('রুমানা আক্তার'),
                  },
                  staffOf: null,
                  password: passwordLine(OWN, false),
                  ways: waysLine(OWN),
                  email: { value: 'rumana.megh@gmail.com', bounced: false },
                }
          }
          language="bn"
          onName={nothing}
          onPassword={nothing}
          onWays={nothing}
          onEmail={nothing}
          onLanguage={nothing}
          onSignOut={nothing}
          onSignOutEverywhere={nothing}
          onDelete={nothing}
        />
      );
    }
    case 'DL-03':
    case 'DL-04':
    case 'DL-05':
    case 'DL-09':
    case 'DL-10':
    case 'DL-11': {
      const owner = ['DL-03', 'DL-04', 'DL-05'].includes(props.id);
      const step = (['DL-03', 'DL-09'] as string[]).includes(props.id)
        ? 'explain'
        : (['DL-04', 'DL-10'] as string[]).includes(props.id)
          ? 'code'
          : 'done';
      return (
        <HubContext.Provider value={owner ? OWNER_HUB : DELETION_HUB}>
          <AccountDeleteScreen
            preset={{
              view: owner ? OWNER : STAFF,
              step,
              agreed: true,
              code: '482913',
              deletesAt: owner ? DELETES_AT : null,
              minutes: 10,
              resendIn: 42,
              now: DL_NOW,
            }}
          />
        </HubContext.Provider>
      );
    }
    case 'DL-06':
    case 'DL-07':
      return (
        <HubContext.Provider value={DELETION_HUB}>
          <HomePreview
            pill={BASIC}
            balance={CREDITS}
            noOrder
            offline
            deletion={
              <DeletionWindowCard
                preset={{
                  view: { ...OWNER, deletesAt: DELETES_AT },
                  asking: props.id === 'DL-07',
                }}
              />
            }
          />
        </HubContext.Provider>
      );
    case 'DL-08':
      return (
        <HomePreview
          pill={BASIC}
          balance={CREDITS}
          noOrder
          toast="ডিলিট বাতিল হয়েছে। দুটো শপ আবার অনলাইন।"
        />
      );
    case 'PL-01':
      return <HomePreview pill={BASIC} balance={CREDITS} />;
    case 'PL-02':
    case 'PL-08': {
      const readOnly = props.id === 'PL-08';
      return (
        <PlanStatusBody
          tenant={
            readOnly
              ? { state: 'read_only', periodEnd: '2027-01-05T18:00:00.000Z', planName: 'বেসিক' }
              : {
                  state: 'active',
                  periodEnd: '2027-01-02T18:00:00.000Z',
                  planName: 'বেসিক',
                  billingTerm: { labelBn: 'মাসিক', labelEn: 'Monthly' },
                }
          }
          metrics={USAGE}
          balance={{ amount: CREDITS }}
          monthlyCredit="50.00"
          now={new Date('2026-12-15T06:00:00.000Z')}
          onSupport={nothing}
        />
      );
    }
    case 'PL-03':
      return <WalletPreview />;
    case 'PL-04':
      return <WalletPreview cancelled />;
    case 'PL-05':
      return (
        <View style={{ flex: 1, backgroundColor: color.surface }}>
          <BillingBody
            state="active"
            planName="Growth"
            termLabel="3 মাস"
            periodEnd="2027-02-11T18:00:00.000Z"
            payments={E04_PAYMENTS}
            creditOf={() => null}
            manage={false}
            cancelledAt={null}
            hasMore={false}
            now={new Date(E04_NOW)}
            onMore={nothing}
            onPayment={nothing}
            onRenew={nothing}
            onPlans={nothing}
            onStop={nothing}
            onUndo={nothing}
          />
        </View>
      );
    case 'PL-06':
      return (
        <HomePreview
          noOrder
          balance={CREDITS}
          planCard={card(
            // 17 December, 11:00 in Dhaka: 2 days from the 15th's noon, as the pill says.
            { state: 'trial', periodEnd: '2026-12-17T05:00:00.000Z', onTrialPlan: true },
            '2026-12-15T06:00:00.000Z',
          )}
        />
      );
    case 'PL-07':
      return (
        <HomePreview
          pill={BASIC}
          balance={CREDITS}
          noOrder
          planCard={card(
            {
              state: 'grace',
              periodEnd: '2027-01-02T18:00:00.000Z',
              prepaid: '17.95',
              renewal: '149',
            },
            '2027-01-04T06:00:00.000Z',
          )}
        />
      );
    case 'PL-09':
      return <B2Preview id="PL-09" />;
    case 'PL-10':
      return (
        <AddonsBody
          offers={[
            addon('a1', 'staff', 1, '2026-12-31T17:59:00.000Z'),
            addon('a2', 'storage_mb', 5120, '2027-01-09T17:59:00.000Z'),
          ]}
          wallets={[]}
          trial={false}
          manage={false}
          notice={null}
          onBuy={nothing}
          onMore={nothing}
        />
      );
    case 'PL-11':
      return <SmsPreview id="PL-11" />;
    case 'PL-12':
      return <ListenerPreview full />;
    case 'PL-13':
      return (
        <DomainBody
          view={{ allowed: false, domain: null }}
          address="megh-fashion.lytro.app"
          typed=""
          problem={null}
          busy={null}
          manage
          onTyped={nothing}
          onAdd={nothing}
          onCheck={nothing}
          onRemove={nothing}
          onCopy={nothing}
          onPlans={nothing}
        />
      );
    case 'PL-14':
      return <FormPreview storageFull />;
    case 'PL-15':
      return (
        <HubContext.Provider value={PREVIEW_HUB}>
          <NavigationContext.Provider value={PREVIEW_NAVIGATION as never}>
            <NavigationRouteContext.Provider value={PREVIEW_ROUTE}>
              <NewOrderScreen preset={{ parts: [MESSAGE], outcome: { kind: 'nobal' } }} />
            </NavigationRouteContext.Provider>
          </NavigationContext.Provider>
        </HubContext.Provider>
      );
    case 'PL-16':
      return <UpdateScreen />;
  }
}

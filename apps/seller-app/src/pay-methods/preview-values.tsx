import { HubContext } from '../hub/hub-context';
import { PREVIEW_HUB } from '../hub/preview-hub';
import type { AccountMethod, PaymentAccount, PaymentMethodRow, PaymentMethodsView } from './model';
import { PhoneSheetBody } from './phone-sheet';
import { PaymentMethodsBody } from './screens/payment-methods';
import { WalletSheet } from './screens/sheets';

const nothing = (): void => undefined;

/** An account with the sketch's number (01711234567), personal, active. */
function account(id: string, change: Partial<PaymentAccount> = {}): PaymentAccount {
  return {
    id,
    accountName: 'রুমানা আক্তার',
    number: '01711234567',
    accountType: 'personal',
    note: null,
    bankName: null,
    accountNumber: null,
    branch: null,
    routingNumber: null,
    swiftCode: null,
    instructions: null,
    active: true,
    hasCredentials: false,
    credentialsUnreadable: false,
    sandbox: false,
    automated: false,
    ...change,
  };
}

function method(key: AccountMethod, change: Partial<PaymentMethodRow> = {}): PaymentMethodRow {
  return {
    method: key,
    kind: key === 'bank' ? 'bank' : 'wallet',
    enabled: false,
    levels: ['manual'],
    way: 'manual',
    ways: ['manual'],
    accounts: [],
    ...change,
  };
}

/** F-10: no verified owner phone, so bKash, Nagad and the bank wait for it. */
const NO_PHONE: PaymentMethodsView = {
  ownerPhoneVerified: false,
  methods: [method('bkash'), method('nagad'), method('bank')],
};

/**
 * F-37: bKash taken by the listener phone and Nagad checked by hand, each with the owner's personal number active; the
 * bank with no account yet. Rocket and Upay aren't set up, so they are F-38's chips only.
 */
const WITH_PHONE: PaymentMethodsView = {
  ownerPhoneVerified: true,
  methods: [
    method('bkash', {
      enabled: true,
      levels: ['manual', 'listener', 'gateway'],
      way: 'listener',
      ways: ['automated', 'listener', 'manual'],
      accounts: [account('a1')],
    }),
    method('nagad', { enabled: true, accounts: [account('a2')] }),
    method('rocket'),
    method('upay'),
    method('bank'),
  ],
};

function Page(props: { view: PaymentMethodsView; over?: React.ReactNode }): React.JSX.Element {
  return (
    <PaymentMethodsBody
      view={props.view}
      loadFailure={null}
      onRetry={nothing}
      owner
      phones={1}
      failure={null}
      onVerify={nothing}
      onOpen={nothing}
      onAddTo={nothing}
      onAddAccount={nothing}
      onPair={nothing}
      over={props.over}
    />
  );
}

/**
 * LYTRO_PREVIEW builds only: payment methods with the sketch's values (F-10b, F-37b and F-38b draw the wallets' marks;
 * the `b` ids open the same screens). Nothing here talks to a server.
 */
export function PayMethodsPreview(props: {
  id: 'F-10' | 'F-11' | 'F-37' | 'F-38' | 'F-10b' | 'F-37b' | 'F-38b';
}): React.JSX.Element {
  let screen: React.JSX.Element;
  switch (props.id) {
    case 'F-10':
    case 'F-10b':
      screen = <Page view={NO_PHONE} />;
      break;
    case 'F-11':
      screen = (
        <Page
          view={NO_PHONE}
          over={
            <PhoneSheetBody
              open
              onClose={nothing}
              step={{ kind: 'phone' }}
              typed="01711234567"
              typedError={null}
              onTyped={nothing}
              code=""
              onCode={nothing}
              codeError={null}
              resendIn={0}
              busy={false}
              failure={null}
              onSend={nothing}
              onVerify={nothing}
              onResend={nothing}
              onOther={nothing}
              focusLook
            />
          }
        />
      );
      break;
    case 'F-37':
    case 'F-37b':
      screen = <Page view={WITH_PHONE} />;
      break;
    case 'F-38':
    case 'F-38b':
      screen = (
        <Page
          view={WITH_PHONE}
          over={
            <WalletSheet
              open
              onClose={nothing}
              choices={['bkash', 'nagad', 'rocket', 'upay']}
              method="rocket"
              onMethod={nothing}
              editing={false}
              typed={{
                number: '01711234567',
                accountName: 'রুমানা আক্তার',
                type: 'personal',
                note: '',
              }}
              onTyped={nothing}
              numberError={null}
              problems={{}}
              failure={null}
              busy={false}
              ready
              locked={false}
              onSave={nothing}
              focusLook
            />
          }
        />
      );
      break;
  }
  return <HubContext.Provider value={PREVIEW_HUB}>{screen}</HubContext.Provider>;
}

import type { Identity } from './model';
import { headOf, initialOf, passwordLine, waysLine, wayRows } from './rules';
import { AccountBody } from './screens/account';
import { OnlyWayDialog, SignInWaysBody } from './screens/sign-in-ways';

const nothing = (): void => undefined;

/** F-36's person: রুমানা আক্তার, her phone, her email and her Google account (the sketch's rumana.megh@gmail.com). */
const OWN: Identity[] = [
  { id: 'i1', kind: 'phone', value: '01711234567' },
  { id: 'i2', kind: 'email', value: 'rumana.megh@gmail.com' },
  { id: 'i3', kind: 'google', value: 'rumana.megh@gmail.com' },
];

/** O-26's: no phone, no email, Google only; Google and Facebook both switched on. */
const NO_PHONE: Identity[] = [{ id: 'i3', kind: 'google', value: 'rumana.megh@gmail.com' }];

/**
 * LYTRO_PREVIEW builds only (compare/): F-36 with the sketch's person, O-26 for an account with only Google, and O-27,
 * its last way asked to go.
 */
export function ProfilePreview(props: { id: 'F-36' | 'O-26' | 'O-27' }): React.JSX.Element {
  if (props.id === 'F-36')
    return (
      <AccountBody
        view={{
          head: { ...headOf('রুমানা আক্তার', OWN, null), initial: initialOf('রুমানা আক্তার') },
          staffOf: null,
          password: passwordLine(OWN, false),
          ways: waysLine(OWN),
          email: { value: 'rumana.megh@gmail.com', bounced: false },
        }}
        language="bn"
        onName={nothing}
        onPassword={nothing}
        onWays={nothing}
        onEmail={nothing}
        onLanguage={nothing}
        onSignOut={nothing}
        onSignOutEverywhere={nothing}
      />
    );
  return (
    <SignInWaysBody
      rows={wayRows(NO_PHONE, ['google', 'facebook'])}
      password={passwordLine(NO_PHONE, false)}
      recovery={false}
      onAdd={nothing}
      onRemove={nothing}
      onPassword={nothing}
      {...(props.id === 'O-27'
        ? { over: <OnlyWayDialog open onAdd={nothing} onClose={nothing} /> }
        : {})}
    />
  );
}

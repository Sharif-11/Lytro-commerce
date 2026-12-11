import { ApiClientError } from '@lytronix/api-client';
import { useMemo, useState } from 'react';
import { Modal, Pressable, StyleSheet, View } from 'react-native';
import { googleOnPhone, signInWithGoogle } from '../../../modules/lytro-google/src';
import { APP_HOST } from '../../config';
import { openInTab } from '../../lib/custom-tab';
import { t } from '../../i18n';
import { failureOf, useHub, useLoad } from '../../hub/hub-context';
import { Dialog, DialogText } from '../../hub/ui/dialog';
import { ErrorNote, LoadFailed } from '../../hub/ui/failure';
import { Btn, Icon, SkeletonRows, T } from '../../hub/ui/kit';
import { PhoneSheet } from '../../pay-methods/phone-sheet';
import { Page } from '../../settings/kit';
import { color } from '../../ui/theme';
import type { Identity } from '../model';
import { ProfileApi } from '../profile-api';
import {
  addFirst,
  heldOf,
  passwordLine,
  providerName,
  removeStep,
  wayRows,
  type WayRow,
} from '../rules';
import { EmailSheet, PasswordSheet } from '../sheets';
import { WayRowView } from '../ui';
import { pw } from '../words';

/**
 * O-26 (the web's Account identities, AUTH-26; SELLER-APP-DESIGN §3.5): the phone, the email, Google and Facebook,
 * each with its add or সরান, then the password. A phone is added from the phone sheet, an email with its code. Google's
 * কানেক্ট is native (the polish): Android's account sheet, then the server adds the account it chose (as #486's sign-in
 * does), while the app's Google sign-in is on; until then, and for Facebook, it opens the dashboard's account page in
 * the phone's browser.
 */
export function SignInWaysBody(props: {
  rows: WayRow[] | null;
  password: string;
  /** The web's "পাসওয়ার্ড ভুলে গেলে এই ফোনে কোড যাবে।", under the ways while a phone is on the account. */
  recovery: boolean;
  onAdd: (row: WayRow) => void;
  onRemove: (row: WayRow) => void;
  onPassword: () => void;
  failure?: React.ReactNode;
  over?: React.ReactNode;
}): React.JSX.Element {
  return (
    <Page title={pw('identities')} {...(props.over ? { over: props.over } : {})}>
      <View style={styles.lead}>
        <T size={13.5} color={color.onSurfaceVariant} line={1.5}>
          {pw('waysLead')}
        </T>
      </View>
      {props.failure}
      {props.rows === null ? (
        props.failure ? null : (
          <SkeletonRows rows={4} />
        )
      ) : (
        <>
          <View style={styles.card}>
            {props.rows.map((row, index) => (
              <View key={row.kind}>
                {index > 0 ? <View style={styles.divider} /> : null}
                <WayRowView
                  row={row}
                  onAdd={() => {
                    props.onAdd(row);
                  }}
                  onRemove={() => {
                    props.onRemove(row);
                  }}
                />
              </View>
            ))}
          </View>
          {props.recovery ? (
            <View style={styles.note}>
              <T size={13} color={color.onSurfaceVariant} line={1.45}>
                {pw('recoveryNote')}
              </T>
            </View>
          ) : null}
          <Pressable
            accessibilityRole="button"
            onPress={props.onPassword}
            android_ripple={{ color: 'rgba(22,29,28,0.08)' }}
            style={styles.password}
          >
            <View style={{ flex: 1 }}>
              <T size={15} weight={500} line={1.35}>
                {pw('password')}
              </T>
              <T size={13} color={color.onSurfaceVariant} line={1.4}>
                {props.password}
              </T>
            </View>
            <Icon name="chev" size={20} color={color.onSurfaceVariant} />
          </Pressable>
        </>
      )}
    </Page>
  );
}

/**
 * O-27 (the web's idLast dialog, as the sketch places it): the last way can't go; আগে আরেকটা যোগ করুন opens the sheet
 * to add one, ঠিক আছে closes it.
 */
export function OnlyWayDialog(props: {
  open: boolean;
  onAdd: () => void;
  onClose: () => void;
}): React.JSX.Element {
  return (
    <Modal
      visible={props.open}
      transparent
      animationType="fade"
      onRequestClose={props.onClose}
      statusBarTranslucent
    >
      <Pressable style={styles.scrim} onPress={props.onClose} accessibilityLabel="close" />
      <View style={styles.dialog}>
        <T size={20} weight={700}>
          {pw('lastTitle')}
        </T>
        <T size={14.5} color={color.onSurfaceVariant} line={1.5} style={{ marginTop: 10 }}>
          {pw('lastCons')}
        </T>
        <View style={styles.buttons}>
          <Btn tone="filled" label={pw('addFirst')} onPress={props.onAdd} />
          <Btn tone="text" label={pw('ok')} onPress={props.onClose} />
        </View>
      </View>
    </Modal>
  );
}

/** O-26 on a shop: the ways, their sheets, the remove dialog and O-27. */
export function SignInWaysScreen(): React.JSX.Element {
  const hub = useHub();
  const api = useMemo(() => new ProfileApi(hub.client), [hub.client]);
  const load = useLoad(async () => {
    const [identities, offered] = await Promise.all([
      api.identities(),
      api.signInProviders().catch(() => ({ providers: [], appGoogleClientId: null })),
    ]);
    return { identities, providers: offered.providers, googleClientId: offered.appGoogleClientId };
  }, [api]);
  const { reload } = load;
  const [sheet, setSheet] = useState<'email' | 'phone' | 'password' | null>(null);
  const [removing, setRemoving] = useState<Identity | null>(null);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<ReturnType<typeof failureOf> | null>(null);
  const [onlyWay, setOnlyWay] = useState(false);
  const identities = load.data?.identities ?? [];
  const rows = load.data ? wayRows(identities, load.data.providers) : null;
  const phone = heldOf(identities, 'phone');
  const close = (): void => {
    setSheet(null);
  };

  /**
   * Google's own account sheet for a nonce issued to this account, then the server adds the account chosen: "Google
   * কানেক্ট হয়েছে" (the web's idConnected). One someone else holds is refused in AUTH-26's words, the server's own;
   * the seller's own cancel says nothing.
   */
  const connectGoogle = async (clientId: string): Promise<void> => {
    setBusy(true);
    try {
      const { nonce } = await api.googleNonce();
      const answer = await signInWithGoogle(clientId, nonce);
      if (answer.outcome === 'cancelled') return;
      if (answer.outcome !== 'token') {
        hub.toast(t('googleNotConfirmed'));
        return;
      }
      await api.linkGoogle(answer.idToken);
      hub.toast(pw('connected', { provider: providerName('google') }));
      reload();
    } catch (error: unknown) {
      hub.toast(failureOf(error).text);
    } finally {
      setBusy(false);
    }
  };

  const remove = (): void => {
    if (!removing) return;
    const name = providerName(removing.kind);
    setBusy(true);
    setFailure(null);
    api
      .remove(removing.id)
      .then(() => {
        setRemoving(null);
        hub.toast(pw('removed', { provider: name }));
        reload();
      })
      .catch((error: unknown) => {
        // The server's own word that it is the only way in (or owns a shop), raced or not: as the web, O-27.
        if (error instanceof ApiClientError && error.code === 'conflict') {
          setRemoving(null);
          setOnlyWay(true);
        } else setFailure(failureOf(error));
      })
      .finally(() => {
        setBusy(false);
      });
  };

  return (
    <SignInWaysBody
      rows={rows}
      password={passwordLine(identities, false)}
      recovery={phone !== null}
      onAdd={(row) => {
        const googleClientId = load.data?.googleClientId ?? null;
        if (row.kind === 'phone') setSheet('phone');
        else if (row.kind === 'email') setSheet('email');
        else if (row.kind === 'google' && googleClientId !== null && googleOnPhone) {
          if (!busy) void connectGoogle(googleClientId);
        } else openInTab(`${APP_HOST}/${encodeURIComponent(hub.slug)}/account`);
      }}
      onRemove={(row) => {
        if (!row.held) return;
        if (removeStep(identities) === 'only-way') setOnlyWay(true);
        else {
          setFailure(null);
          setRemoving(row.held);
        }
      }}
      onPassword={() => {
        setSheet(phone ? 'password' : 'phone');
      }}
      failure={
        load.error && !load.data ? (
          <LoadFailed title={pw('loadFailed')} failure={failureOf(load.error)} onRetry={reload} />
        ) : null
      }
      over={
        <>
          <Dialog
            open={removing !== null}
            onClose={() => {
              setRemoving(null);
            }}
            title={pw('removeTitle', { provider: removing ? providerName(removing.kind) : '' })}
            buttons={
              <>
                <Btn tone="danger" label={pw('remove')} busy={busy} onPress={remove} />
                <Btn
                  tone="text"
                  label={pw('keep')}
                  onPress={() => {
                    setRemoving(null);
                  }}
                />
              </>
            }
          >
            <DialogText>
              {pw('removeCons', { provider: removing ? providerName(removing.kind) : '' })}
            </DialogText>
            <ErrorNote failure={failure} saving={false} />
          </Dialog>
          <OnlyWayDialog
            open={onlyWay}
            onClose={() => {
              setOnlyWay(false);
            }}
            onAdd={() => {
              setOnlyWay(false);
              setSheet(addFirst(identities));
            }}
          />
          <EmailSheet
            open={sheet === 'email'}
            api={api}
            onClose={close}
            onAdded={(address) => {
              close();
              hub.toast(pw('emailAdded', { email: address }));
              reload();
            }}
          />
          <PasswordSheet
            open={sheet === 'password'}
            staff={false}
            api={api}
            onClose={close}
            onChanged={() => {
              close();
              hub.toast(pw('pwChanged'));
            }}
          />
          {sheet === 'phone' ? (
            <PhoneSheet
              open
              title={pw('phoneTitle')}
              onClose={close}
              onAdded={() => {
                close();
                hub.toast(hub.viewer.isOwner ? pw('phoneAdded') : pw('phoneAddedStaff'));
                reload();
              }}
            />
          ) : null}
        </>
      }
    />
  );
}

const styles = StyleSheet.create({
  lead: { paddingHorizontal: 16, paddingBottom: 10 },
  card: {
    marginHorizontal: 16,
    paddingVertical: 4,
    borderRadius: 16,
    backgroundColor: color.surfaceLowest,
  },
  note: { paddingHorizontal: 20, paddingTop: 8 },
  // The sketch's `.divider`: the outline's variant at 70%, 16dp in from the sides.
  divider: {
    height: 1,
    marginHorizontal: 16,
    backgroundColor: color.outlineVariant,
    opacity: 0.7,
  },
  password: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    marginTop: 12,
    marginHorizontal: 16,
    paddingVertical: 10,
    paddingHorizontal: 14,
    borderRadius: 16,
    backgroundColor: color.surfaceLow,
    minHeight: 56,
    overflow: 'hidden',
  },
  scrim: { ...StyleSheet.absoluteFill, backgroundColor: 'rgba(4,20,19,0.42)' },
  dialog: {
    position: 'absolute',
    left: 28,
    right: 28,
    top: 270,
    backgroundColor: color.surface,
    borderRadius: 28,
    paddingTop: 24,
    paddingHorizontal: 22,
    paddingBottom: 12,
    elevation: 12,
  },
  buttons: { marginTop: 18, gap: 4 },
});

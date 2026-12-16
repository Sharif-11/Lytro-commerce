import { MaterialIcons } from '@expo/vector-icons';
import { useIsFocused, useNavigation, type NavigationProp } from '@react-navigation/native';
import * as SecureStore from 'expo-secure-store';
import { useEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Text } from '../../ui/text';
import { DeleteRow } from '../../account/deletion';
import { failureOf, useHub, useLoad, type RootParams } from '../../hub/hub-context';
import { Dialog, DialogText } from '../../hub/ui/dialog';
import { ErrorNote, LoadFailed } from '../../hub/ui/failure';
import { Btn, Icon, SkeletonRows, T } from '../../hub/ui/kit';
import { useLanguage, words } from '../../i18n';
import { PhoneSheet } from '../../pay-methods/phone-sheet';
import { Lead, Page, SetRow } from '../../settings/kit';
import { LANGUAGE_KEY } from '../../ui/brand-bar';
import { color } from '../../ui/theme';
import { ProfileApi } from '../profile-api';
import { headOf, heldOf, initialOf, languageName, passwordLine, waysLine } from '../rules';
import { EmailSheet, LanguageSheet, NameSheet, PasswordSheet } from '../sheets';
import { pw, pwIn } from '../words';

/** F-36's figures, read from GET /me and GET /me/identities. */
export interface AccountView {
  head: { initial: string | null; title: string; line: string | null };
  /** TEN-31: a sign-in on the staff page, with the shop's name; null for the person's own. */
  staffOf: string | null;
  password: string;
  ways: string;
  email: { value: string | null; bounced: boolean };
}

/**
 * F-36 (the web's Account, TENANT-DASHBOARD-DESIGN §7.17): the round mark and name with the phone, then the name, the
 * password, the ways to sign in (O-26), the email, the language, and সব ডিভাইস থেকে লগআউট (the polish: PUT /me/name and
 * POST /me/signout-everywhere; the menu keeps লগআউট for this phone). A sign-in made on the staff page shows only its
 * password and the language, how to reach the person's own account (TEN-31), and লগআউট.
 */
export function AccountBody(props: {
  view: AccountView | null;
  language: 'bn' | 'en';
  onName: () => void;
  onPassword: () => void;
  onWays: () => void;
  onEmail: () => void;
  onLanguage: () => void;
  onSignOut: () => void;
  onSignOutEverywhere: () => void;
  /** DL-01, DL-02 (PLAY-RELEASE-PLAN §1): the last row, deleting the account or a staff sign-in's own login. */
  onDelete?: () => void;
  failure?: React.ReactNode;
  over?: React.ReactNode;
}): React.JSX.Element {
  const { view } = props;
  return (
    <Page title={pw('title')} {...(props.over ? { over: props.over } : {})}>
      {props.failure}
      {view === null ? (
        props.failure ? null : (
          <SkeletonRows rows={4} />
        )
      ) : (
        <>
          <View style={styles.head}>
            {/* DL-02: a staff login's circle is the shop's teal; the owner's own stays F-36's purple. */}
            <View
              style={[styles.avatar, view.staffOf !== null ? { backgroundColor: '#0e7d74' } : null]}
            >
              {view.head.initial ? (
                <T size={22} weight={700} color="#ffffff" line={1.3}>
                  {view.head.initial}
                </T>
              ) : (
                <Icon name="person" size={28} color="#ffffff" />
              )}
            </View>
            <View style={{ flex: 1 }}>
              <T size={18} weight={700}>
                {view.head.title}
              </T>
              {view.head.line ? (
                <T size={13} color={color.onSurfaceVariant} style={styles.latin}>
                  {view.head.line}
                </T>
              ) : null}
            </View>
          </View>
          {view.staffOf !== null ? (
            // DL-02: the shop's line under the head, 14/700 (the sketch's 4 20 6).
            <View style={styles.staffOf}>
              <T size={14} weight={700}>
                {pw('staffTitle', { shop: view.staffOf })}
              </T>
            </View>
          ) : (
            <SetRow
              icon={<MaterialIcons name="edit" size={20} color={color.primary} />}
              title={pw('name')}
              onPress={props.onName}
            />
          )}
          <SetRow
            icon={<MaterialIcons name="lock" size={20} color={color.primary} />}
            title={pw('password')}
            sub={view.password}
            onPress={props.onPassword}
          />
          {view.staffOf === null ? (
            <>
              <SetRow
                icon={<MaterialIcons name="person" size={20} color={color.primary} />}
                title={pw('identities')}
                sub={view.ways}
                onPress={props.onWays}
              />
              <SetRow
                icon="sms"
                title={pw('email')}
                sub={
                  view.email.value === null ? (
                    pw('none')
                  ) : view.email.bounced ? (
                    <Text style={{ color: color.error }}>{pw('bounceRow')}</Text>
                  ) : (
                    <Text style={styles.latin}>{view.email.value}</Text>
                  )
                }
                onPress={props.onEmail}
              />
            </>
          ) : null}
          <SetRow
            icon="apps"
            title={pw('language')}
            sub={languageName(props.language)}
            onPress={props.onLanguage}
          />
          {view.staffOf !== null ? (
            // DL-02: the note as drawn, 13/1.5, 8dp under the rows.
            <View style={styles.staffNote}>
              <Lead size={13} line={1.5} bottom={4}>
                {pw('staffNote')}
              </Lead>
            </View>
          ) : null}
          <View style={styles.out}>
            {view.staffOf === null ? (
              <Btn tone="outline" label={pw('outEverywhere')} onPress={props.onSignOutEverywhere} />
            ) : (
              <Btn tone="outline" label={pw('signOut')} onPress={props.onSignOut} />
            )}
          </View>
          {props.onDelete ? (
            <DeleteRow staff={view.staffOf !== null} onPress={props.onDelete} />
          ) : null}
        </>
      )}
    </Page>
  );
}

/** F-36 on a shop: the reads, the sheets and the language kept on the phone and on the server. */
export function AccountScreen(): React.JSX.Element {
  const hub = useHub();
  const language = useLanguage();
  const navigation = useNavigation<NavigationProp<RootParams>>();
  const api = useMemo(() => new ProfileApi(hub.client), [hub.client]);
  const focused = useIsFocused();
  const load = useLoad(async () => {
    const me = await api.me();
    const identities = me.signIn === 'staff' ? [] : await api.identities();
    return { me, identities };
  }, [api]);
  const { reload } = load;
  // Back from the ways to sign in, read them again (the first read is the load's own).
  const shown = useRef(false);
  useEffect(() => {
    if (!focused) return;
    if (shown.current) reload();
    shown.current = true;
  }, [focused, reload]);
  const [sheet, setSheet] = useState<
    'name' | 'password' | 'email' | 'phone' | 'language' | 'out' | null
  >(null);
  const [leaving, setLeaving] = useState(false);
  const [outFailure, setOutFailure] = useState<ReturnType<typeof failureOf> | null>(null);
  const data = load.data;
  const staff = data?.me.signIn === 'staff';
  const identities = data?.identities ?? [];
  const email = heldOf(identities, 'email');
  const bounced = data?.me.emailBounced === true;
  const view: AccountView | null = data
    ? {
        head: {
          ...headOf(data.me.name, identities, staff ? data.me.phone : null),
          initial: initialOf(data.me.name),
        },
        staffOf: staff ? (data.me.tenant?.shopName ?? '') : null,
        password: passwordLine(identities, staff),
        ways: waysLine(identities),
        email: { value: email?.value ?? null, bounced: email !== null && bounced },
      }
    : null;
  const close = (): void => {
    setSheet(null);
  };
  const signOutEverywhere = (): void => {
    setLeaving(true);
    setOutFailure(null);
    api
      .signOutEverywhere()
      .then(() => {
        close();
        hub.toast(pw('outDone'));
      })
      .catch((error: unknown) => {
        setOutFailure(failureOf(error));
      })
      .finally(() => {
        setLeaving(false);
      });
  };
  return (
    <AccountBody
      view={view}
      language={language}
      onName={() => {
        setSheet('name');
      }}
      onPassword={() => {
        // Without a phone there is no password sign-in yet: adding one turns it on (O-26's line).
        setSheet(staff || heldOf(identities, 'phone') !== null ? 'password' : 'phone');
      }}
      onWays={() => {
        navigation.navigate('SignInWays');
      }}
      onEmail={() => {
        if (email === null || bounced) setSheet('email');
        else navigation.navigate('SignInWays');
      }}
      onLanguage={() => {
        setSheet('language');
      }}
      onSignOut={hub.signOut}
      onDelete={() => {
        navigation.navigate('AccountDelete');
      }}
      onSignOutEverywhere={() => {
        setOutFailure(null);
        setSheet('out');
      }}
      failure={
        load.error && !data ? (
          <LoadFailed title={pw('loadFailed')} failure={failureOf(load.error)} onRetry={reload} />
        ) : null
      }
      over={
        <>
          <NameSheet
            open={sheet === 'name'}
            name={data?.me.name ?? null}
            api={api}
            onClose={close}
            onSaved={() => {
              close();
              hub.toast(pw('nameSaved'));
              reload();
              void hub.reloadMe();
            }}
          />
          <Dialog
            open={sheet === 'out'}
            onClose={close}
            title={pw('outTitle')}
            buttons={
              <>
                <Btn
                  tone="danger"
                  label={pw('outBtn')}
                  busy={leaving}
                  onPress={signOutEverywhere}
                />
                <Btn tone="text" label={pw('cancel')} onPress={close} />
              </>
            }
          >
            <DialogText>{pw('outCons')}</DialogText>
            <ErrorNote failure={outFailure} saving={false} />
          </Dialog>
          <PasswordSheet
            open={sheet === 'password'}
            staff={staff}
            api={api}
            onClose={close}
            onChanged={() => {
              close();
              hub.toast(pw('pwChanged'));
            }}
          />
          <EmailSheet
            open={sheet === 'email'}
            api={api}
            onClose={close}
            onAdded={(address) => {
              close();
              hub.toast(bounced ? pw('bounceFixed') : pw('emailAdded', { email: address }));
              reload();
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
          <LanguageSheet
            open={sheet === 'language'}
            language={language}
            onClose={close}
            onPick={(next) => {
              close();
              if (next === language) return;
              words.set(next);
              void SecureStore.setItemAsync(LANGUAGE_KEY, next);
              // I18N-01: email and push follow the choice; said once the server kept it for this shop.
              api
                .saveLanguage(next)
                .then((saved) => {
                  if (saved.kept)
                    hub.toast(
                      pwIn(saved.language === 'bn' ? 'langSavedBn' : 'langSavedEn', saved.language),
                    );
                })
                .catch(() => undefined);
            }}
          />
        </>
      }
    />
  );
}

const styles = StyleSheet.create({
  head: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 20,
    paddingBottom: 12,
  },
  avatar: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: '#7a5af5',
    alignItems: 'center',
    justifyContent: 'center',
  },
  latin: { fontFamily: 'sans-serif' },
  out: { paddingVertical: 12, paddingHorizontal: 16 },
  staffOf: { paddingTop: 4, paddingHorizontal: 20, paddingBottom: 6 },
  staffNote: { paddingTop: 8 },
});

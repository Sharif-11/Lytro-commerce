import { useFocusEffect, useNavigation, type NavigationProp } from '@react-navigation/native';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { failureOf, useHub, type RootParams } from '../../hub/hub-context';
import { LoadFailed } from '../../hub/ui/failure';
import { Icon, Note, SkeletonRows, T } from '../../hub/ui/kit';
import { pushPermission } from '../../push/push';
import { Group, Heading, Lead, Page, SetRow, SwitchRow } from '../../settings/kit';
import { color } from '../../ui/theme';
import type { NotificationSwitch } from '../model';
import { NoticesApi } from '../notices-api';
import { flipped, languageLine, mailLine, offAfter, prefGroups, soundLine } from '../rules';
import { nw } from '../words';

type Nav = NavigationProp<RootParams>;

/**
 * Settings › Notifications (F-15; the web's settings/notifications, NTF-02, NTF-04, D7-40): the sound row into this
 * phone's own settings (S-07), then the kinds the person can hear, grouped, each one switch covering the bell and push,
 * money and account kinds locked on; for the owner, what email carries; and the language they come in. Each person's
 * own, so nothing asks a permission.
 */
export function NotificationPrefsScreen(): React.JSX.Element {
  const hub = useHub();
  const navigation = useNavigation<Nav>();
  const api = useMemo(() => new NoticesApi(hub.client), [hub.client]);
  const [kinds, setKinds] = useState<NotificationSwitch[] | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [granted, setGranted] = useState(false);
  const [email, setEmail] = useState<string | null>(null);
  const [language, setLanguage] = useState<'bn' | 'en' | null>(null);
  const read = useCallback(() => {
    setError(null);
    api
      .preferences()
      .then(setKinds)
      .catch((failure: unknown) => {
        setError(failure);
      });
  }, [api]);
  useEffect(() => {
    read();
    api
      .language()
      .then(setLanguage)
      .catch(() => undefined);
    if (hub.viewer.isOwner)
      api
        .email()
        .then(setEmail)
        .catch(() => undefined);
  }, [api, read, hub.viewer.isOwner]);
  // Back from S-07 or the phone's settings, the permission may have changed.
  useFocusEffect(
    useCallback(() => {
      void pushPermission().then((state) => {
        setGranted(state === 'granted');
      });
    }, []),
  );
  return (
    <PrefsBody
      kinds={kinds}
      error={error}
      onRetry={read}
      granted={granted}
      isOwner={hub.viewer.isOwner}
      email={email}
      language={language}
      onFlip={(kind, on) => {
        if (!kinds) return;
        const before = kinds;
        setKinds(flipped(before, kind, on));
        api
          .save(offAfter(before, kind, on))
          .then((saved) => {
            setKinds(saved);
            hub.toast(nw('saved'));
          })
          .catch((failure: unknown) => {
            setKinds(before);
            hub.toast(failureOf(failure).text);
          });
      }}
      onSound={() => {
        navigation.navigate('PhoneNotifications');
      }}
      onAccount={() => {
        navigation.navigate('Account');
      }}
    />
  );
}

/** F-15's page, from its values (the preview draws the sketch's). */
export function PrefsBody(props: {
  kinds: NotificationSwitch[] | null;
  error: unknown;
  onRetry: () => void;
  granted: boolean;
  isOwner: boolean;
  email: string | null;
  language: 'bn' | 'en' | null;
  onFlip: (kind: string, on: boolean) => void;
  onSound: () => void;
  onAccount: () => void;
}): React.JSX.Element {
  return (
    <Page title={nw('title')}>
      <SetRow
        icon="bell"
        title={nw('soundRow')}
        sub={soundLine(props.granted)}
        onPress={props.onSound}
      />
      <Lead bottom={4}>{nw('lead')}</Lead>
      {props.isOwner ? null : (
        <Note kind="grey" style={{ marginTop: 6 }}>
          {nw('staffD')}
        </Note>
      )}
      {props.kinds === null ? (
        props.error ? (
          <LoadFailed
            title={nw('loadFailed')}
            failure={failureOf(props.error)}
            onRetry={props.onRetry}
          />
        ) : (
          <SkeletonRows rows={5} />
        )
      ) : (
        prefGroups(props.kinds).map((group) => (
          <View key={group.group}>
            <Group title={group.title} />
            {group.rows.map((row) =>
              row.locked ? (
                <View key={row.kind} style={styles.locked}>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <T size={15} weight={500} line={1.35}>
                      {row.name}
                    </T>
                    {row.line ? (
                      <T size={13} color={color.onSurfaceVariant} line={1.4}>
                        {row.line}
                      </T>
                    ) : null}
                  </View>
                  <View style={styles.lock}>
                    <Icon name="lock" size={14} color={color.onSurfaceVariant} />
                    <T size={12} weight={600} color={color.onSurfaceVariant} clip>
                      {nw('locked')}
                    </T>
                  </View>
                </View>
              ) : (
                <SwitchRow
                  key={row.kind}
                  title={row.name}
                  {...(row.line ? { sub: row.line } : {})}
                  on={row.on}
                  onChange={(on) => {
                    props.onFlip(row.kind, on);
                  }}
                />
              ),
            )}
          </View>
        ))
      )}
      {props.isOwner ? (
        <>
          <Heading title={nw('mailT')} />
          <Lead>{mailLine(props.email)}</Lead>
        </>
      ) : null}
      {props.language ? (
        <>
          <Heading title={nw('language')} />
          <Lead>{languageLine(props.language)}</Lead>
          <Pressable accessibilityRole="link" onPress={props.onAccount} style={styles.link}>
            <T size={14} weight={600} color={color.primary}>
              {nw('account')}
            </T>
          </Pressable>
        </>
      ) : null}
    </Page>
  );
}

const styles = StyleSheet.create({
  locked: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingVertical: 9,
    paddingHorizontal: 20,
    minHeight: 56,
  },
  lock: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  link: { paddingHorizontal: 20, paddingVertical: 6, alignSelf: 'flex-start' },
});

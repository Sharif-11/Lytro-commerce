import {
  useFocusEffect,
  useNavigation,
  useRoute,
  type NavigationProp,
  type RouteProp,
} from '@react-navigation/native';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { failureOf, useHub, useLoad, type Failure, type RootParams } from '../../hub/hub-context';
import { ErrorNote, LoadFailed } from '../../hub/ui/failure';
import { Icon, Note, SkeletonRows, T } from '../../hub/ui/kit';
import { Card, Divider, Page, SwitchRow } from '../../settings/kit';
import { color } from '../../ui/theme';
import { CouriersApi } from '../couriers-api';
import type { CourierAdapter, CourierConnection, MessageAddress } from '../model';
import {
  COURIER_NAME,
  courierKeyOf,
  defaultChange,
  messageLine,
  pageTags,
  retiringText,
  storeSub,
  type ConnectMode,
} from '../rules';
import { CourierName, CourierTile, lineColor, SmallButton } from '../ui';
import { crw } from '../words';
import { ConnectSheet, DisconnectDialog, NewAddressDialog, PasteSheet, StoreSheet } from './sheets';

type Nav = NavigationProp<RootParams>;

type Open =
  | { kind: 'keys'; mode: ConnectMode }
  | { kind: 'paste' }
  | { kind: 'newPair' }
  | { kind: 'store' }
  | { kind: 'disconnect' };

/**
 * One connection (the web's settings/couriers/$courierKey, CourierView; CRR-02…CRR-05, CRR-20): its messages, with
 * what to do while none have come; ডিফল্ট as a switch; the pickup store where the courier has stores; the paste steps
 * again with a new address; new keys, a blank field keeping what is saved; Pathao's login again; ডিসকানেক্ট, asked first.
 */
export function CourierScreen(): React.JSX.Element {
  const hub = useHub();
  const navigation = useNavigation<Nav>();
  const raw = useRoute<RouteProp<RootParams, 'Courier'>>().params.key;
  const known = courierKeyOf(raw);
  const key = known ?? 'steadfast';
  const api = useMemo(() => new CouriersApi(hub.client), [hub.client]);
  const connections = useLoad(() => api.connections(), [api]);
  const adapters = useLoad(() => api.adapters(), [api]);
  const [open, setOpen] = useState<Open | null>(null);
  const [address, setAddress] = useState<MessageAddress | null>(null);
  const [defaultBusy, setDefaultBusy] = useState(false);
  const [defaultFailure, setDefaultFailure] = useState<Failure | null>(null);
  const [leaving, setLeaving] = useState(false);
  const [leaveFailure, setLeaveFailure] = useState<Failure | null>(null);
  const connection = connections.data?.find((each) => each.courierKey === known) ?? null;
  const adapter = adapters.data?.find((each) => each.key === known) ?? null;
  const inSetup = Boolean(hub.me?.setup);

  useFocusEffect(
    useCallback(() => {
      connections.reload();
    }, []),
  );

  // A courier this shop isn't connected to (disconnected, or never): its list, where it can be connected.
  const missing =
    known === null ||
    (connections.data !== null && adapters.data !== null && (!connection || !adapter));
  useEffect(() => {
    if (!missing) return;
    if (navigation.canGoBack()) navigation.goBack();
    else navigation.navigate('Couriers');
  }, [missing, navigation]);

  const close = (): void => {
    setOpen(null);
  };
  const showPaste = (): void => {
    setAddress(null);
    setOpen({ kind: 'paste' });
    api
      .address(key)
      .then(setAddress)
      .catch((error: unknown) => {
        hub.toast(failureOf(error).text);
      });
  };

  if (!connection || !adapter) {
    const failure = connections.error ?? adapters.error;
    return (
      <Page title={COURIER_NAME[key]}>
        {failure ? (
          <LoadFailed
            title={crw('loadFailed')}
            failure={failureOf(failure)}
            onRetry={() => {
              connections.reload();
              adapters.reload();
            }}
          />
        ) : (
          <SkeletonRows rows={3} />
        )}
      </Page>
    );
  }

  return (
    <CourierBody
      connection={connection}
      adapter={adapter}
      connections={connections.data ?? []}
      now={new Date()}
      defaultBusy={defaultBusy}
      defaultFailure={defaultFailure}
      onDefault={(on) => {
        if (!defaultChange(connection, on)) return;
        setDefaultBusy(true);
        setDefaultFailure(null);
        api
          .setDefault(key)
          .then(() => {
            connections.reload();
          })
          .catch((error: unknown) => {
            setDefaultFailure(failureOf(error));
          })
          .finally(() => {
            setDefaultBusy(false);
          });
      }}
      onStore={() => {
        setOpen({ kind: 'store' });
      }}
      onPaste={showPaste}
      onKeys={(mode) => {
        setOpen({ kind: 'keys', mode });
      }}
      onDisconnect={() => {
        setLeaveFailure(null);
        setOpen({ kind: 'disconnect' });
      }}
      sheets={
        <>
          {open?.kind === 'keys' ? (
            <ConnectSheet
              api={api}
              adapter={adapter}
              mode={open.mode}
              inSetup={inSetup}
              onClose={close}
              onConnected={() => {
                connections.reload();
                close();
              }}
            />
          ) : null}
          {open?.kind === 'paste' ? (
            <PasteSheet
              courier={key}
              name={connection.name}
              address={address}
              again
              onClose={close}
              onNewPair={() => {
                setOpen({ kind: 'newPair' });
              }}
            />
          ) : null}
          {open?.kind === 'newPair' ? (
            <NewAddressDialog
              api={api}
              courier={key}
              onClose={close}
              onMade={(made) => {
                setAddress(made);
                connections.reload();
                setOpen({ kind: 'paste' });
              }}
            />
          ) : null}
          {open?.kind === 'store' ? (
            <StoreSheet
              api={api}
              courier={key}
              name={connection.name}
              canAdd={adapter.addsStores}
              onClose={close}
              onSaved={() => {
                connections.reload();
                hub.reloadHome();
                close();
              }}
              onToast={hub.toast}
            />
          ) : null}
          <DisconnectDialog
            open={open?.kind === 'disconnect'}
            name={connection.name}
            retiring={connection.retiring}
            busy={leaving}
            failure={leaveFailure}
            onClose={close}
            onDisconnect={() => {
              setLeaving(true);
              api
                .disconnect(key)
                .then(() => {
                  hub.reloadHome();
                  setOpen(null);
                  navigation.navigate('Couriers');
                })
                .catch((error: unknown) => {
                  setLeaveFailure(failureOf(error));
                })
                .finally(() => {
                  setLeaving(false);
                });
            }}
          />
        </>
      }
    />
  );
}

/** One of the connection's rows (the web's SettingRow): its title, what it says, and the chevron or a button. */
function SettingRow(props: {
  title: string;
  sub: string;
  onPress: () => void;
  trail?: React.ReactNode;
}): React.JSX.Element {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={props.onPress}
      android_ripple={{ color: 'rgba(22,29,28,0.08)' }}
      style={styles.row}
    >
      <View style={{ flex: 1, minWidth: 0 }}>
        <T size={15} weight={500} line={1.35}>
          {props.title}
        </T>
        <T size={13} color={color.onSurfaceVariant} line={1.4}>
          {props.sub}
        </T>
      </View>
      {props.trail ?? <Icon name="chev" size={20} color={color.onSurfaceVariant} />}
    </Pressable>
  );
}

/** The courier's page as drawn, from what the screen holds. */
export function CourierBody(props: {
  connection: CourierConnection;
  adapter: CourierAdapter;
  connections: readonly CourierConnection[];
  now: Date;
  defaultBusy: boolean;
  defaultFailure: Failure | null;
  onDefault: (on: boolean) => void;
  onStore: () => void;
  onPaste: () => void;
  onKeys: (mode: ConnectMode) => void;
  onDisconnect: () => void;
  sheets?: React.ReactNode;
}): React.JSX.Element {
  const { connection, adapter } = props;
  const loginEnded = connection.state === 'login_refused';
  const line = messageLine(connection, props.now);
  return (
    <Page title={connection.name} over={props.sheets}>
      {connection.retiring ? (
        <Note kind="info" icon="warn">
          {retiringText(connection, props.connections, COURIER_NAME, true)}
        </Note>
      ) : null}
      {props.defaultFailure ? <ErrorNote failure={props.defaultFailure} /> : null}
      <Card style={{ marginBottom: 12, overflow: 'hidden' }}>
        <View style={styles.head}>
          <CourierTile courierKey={connection.courierKey} />
          <View style={{ flex: 1, minWidth: 0 }}>
            <CourierName name={connection.name} tags={pageTags(connection)} />
            {loginEnded ? null : (
              <T size={13} color={lineColor(line.tone)} line={1.4}>
                {line.text}
              </T>
            )}
          </View>
        </View>
        {!loginEnded && connection.messages === 'none_yet' ? (
          <Note kind="calm">{crw('crMsgNoneD')}</Note>
        ) : null}
        {loginEnded ? (
          <Note
            kind="err"
            icon="warn"
            below={
              <Pressable
                accessibilityRole="button"
                hitSlop={8}
                onPress={() => {
                  props.onKeys('login');
                }}
                style={{ marginTop: 6 }}
              >
                <T size={14} weight={700} color={color.primary}>
                  {crw('crLogInAgain')}
                </T>
              </Pressable>
            }
          >
            {crw('crLoginEnded')}
          </Note>
        ) : null}
        <Divider />
        <SwitchRow
          title={crw('crDefault')}
          sub={crw('crDefaultD')}
          on={connection.isDefault}
          disabled={props.defaultBusy}
          onChange={props.onDefault}
        />
        {adapter.hasStores ? (
          <SettingRow title={crw('crStore')} sub={storeSub(connection)} onPress={props.onStore} />
        ) : null}
        <SettingRow title={crw('crPaste')} sub={crw('crShowAddr')} onPress={props.onPaste} />
        <SettingRow
          title={crw('crKeys')}
          sub={crw('crKeysSaved')}
          onPress={() => {
            props.onKeys('replace');
          }}
          trail={
            <SmallButton
              tone="outline"
              label={crw('crReplace')}
              onPress={() => {
                props.onKeys('replace');
              }}
            />
          }
        />
      </Card>
      <Pressable
        accessibilityRole="button"
        onPress={props.onDisconnect}
        hitSlop={6}
        style={styles.disconnect}
      >
        <T size={14.5} weight={600} color={color.error}>
          {crw('crDisconnect')}
        </T>
      </Pressable>
    </Page>
  );
}

const styles = StyleSheet.create({
  head: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 12,
    paddingHorizontal: 14,
    minHeight: 64,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minHeight: 56,
    paddingVertical: 9,
    paddingHorizontal: 20,
  },
  disconnect: {
    alignSelf: 'flex-start',
    marginHorizontal: 16,
    paddingVertical: 10,
    paddingHorizontal: 4,
  },
});

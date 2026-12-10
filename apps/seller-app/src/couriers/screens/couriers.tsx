import { useFocusEffect, useNavigation, type NavigationProp } from '@react-navigation/native';
import { useCallback, useMemo, useState } from 'react';
import { View } from 'react-native';
import { failureOf, useHub, useLoad, type Failure, type RootParams } from '../../hub/hub-context';
import { LoadFailed } from '../../hub/ui/failure';
import { Note, SkeletonRows } from '../../hub/ui/kit';
import { Lead, Page } from '../../settings/kit';
import { CouriersApi } from '../couriers-api';
import type { CourierAdapter, CourierConnected, CourierConnection } from '../model';
import {
  backTexts,
  COURIER_NAME,
  courierCards,
  managesCouriers,
  retiringText,
  type CourierCard,
} from '../rules';
import { CourierCardView } from '../ui';
import { crw } from '../words';
import { ConnectSheet, PasteSheet } from './sheets';

type Nav = NavigationProp<RootParams>;

type Open =
  { kind: 'connect'; adapter: CourierAdapter } | { kind: 'paste'; connected: CourierConnected };

/**
 * F-08, Settings › Couriers (the web's CouriersView, CRR-01…CRR-05, CRR-20, CRR-23): the shop's own courier accounts,
 * connected first with the default marked, a retiring one marked, the pickup store where its courier has stores and
 * whether its messages arrive; then the couriers still to connect, each with what it asks for and কানেক্ট করুন (F-09).
 * Staff who may book but not manage see the list with no actions.
 */
export function CouriersScreen(): React.JSX.Element {
  const hub = useHub();
  const navigation = useNavigation<Nav>();
  const api = useMemo(() => new CouriersApi(hub.client), [hub.client]);
  const manage = managesCouriers(hub.viewer);
  const connections = useLoad(() => api.connections(), [api]);
  const adapters = useLoad(() => api.adapters(), [api]);
  const [open, setOpen] = useState<Open | null>(null);
  const inSetup = Boolean(hub.me?.setup);

  useFocusEffect(
    useCallback(() => {
      connections.reload();
    }, []),
  );

  const failure = connections.error ?? adapters.error;
  const close = (): void => {
    setOpen(null);
  };
  return (
    <CouriersBody
      connections={connections.data}
      adapters={adapters.data}
      loading={connections.loading && !connections.data}
      failure={failure && !connections.data ? failureOf(failure) : null}
      manage={manage}
      inSetup={inSetup}
      now={new Date()}
      onRetry={() => {
        connections.reload();
        adapters.reload();
      }}
      onOpen={(key) => {
        navigation.navigate('Courier', { key });
      }}
      onConnect={(adapter) => {
        setOpen({ kind: 'connect', adapter });
      }}
      sheets={
        <>
          {open?.kind === 'connect' ? (
            <ConnectSheet
              api={api}
              adapter={open.adapter}
              mode="connect"
              inSetup={inSetup}
              onClose={close}
              onConnected={(connected) => {
                connections.reload();
                hub.reloadHome();
                setOpen({ kind: 'paste', connected });
              }}
            />
          ) : null}
          {open?.kind === 'paste' ? (
            <PasteSheet
              courier={open.connected.courierKey}
              name={open.connected.name}
              address={open.connected.message}
              again={false}
              onClose={close}
            />
          ) : null}
        </>
      }
    />
  );
}

/** F-08 as drawn, from what the screen holds (the preview build draws it with the sketch's values). */
export function CouriersBody(props: {
  connections: readonly CourierConnection[] | null;
  adapters: readonly CourierAdapter[] | null;
  loading: boolean;
  failure: Failure | null;
  manage: boolean;
  inSetup: boolean;
  now: Date;
  onRetry: () => void;
  onOpen: (key: CourierCard['key']) => void;
  onConnect: (adapter: CourierAdapter) => void;
  sheets?: React.ReactNode;
}): React.JSX.Element {
  const connected = props.connections ?? [];
  const cards = courierCards(connected, props.adapters ?? [], props.manage, props.now);
  return (
    <Page title={crw('title')} over={props.sheets}>
      <Lead bottom={10}>{crw('crLead')}</Lead>
      {props.manage ? null : <Note kind="calm">{crw('crStaffNote')}</Note>}
      {connected
        .filter((each) => each.retiring)
        .map((each) => (
          <Note key={`retiring-${each.courierKey}`} kind="info" icon="warn">
            {retiringText(each, connected, COURIER_NAME)}
          </Note>
        ))}
      {backTexts(connected).map((text) => (
        <Note key={text} kind="blue">
          {text}
        </Note>
      ))}
      {props.failure ? (
        <LoadFailed title={crw('loadFailed')} failure={props.failure} onRetry={props.onRetry} />
      ) : props.loading ? (
        <SkeletonRows rows={3} />
      ) : (
        <View>
          {cards.map((card) => (
            <CourierCardView
              key={card.key}
              card={card}
              connectOff={props.inSetup}
              onOpen={() => {
                props.onOpen(card.key);
              }}
              onConnect={() => {
                if (card.kind === 'offered') props.onConnect(card.adapter);
              }}
            />
          ))}
        </View>
      )}
    </Page>
  );
}

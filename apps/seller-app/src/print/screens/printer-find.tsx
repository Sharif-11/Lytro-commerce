import { useFocusEffect, useNavigation, type NavigationProp } from '@react-navigation/native';
import { useCallback, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  askBluetoothOn,
  askNearby,
  bluetoothState,
  openAppSettings,
  pairDevice,
  pairedDevices,
  scanNearby,
} from '../../../modules/lytro-print/src';
import type { RootParams } from '../../hub/hub-context';
import { AppBar, Btn, Icon, Note, T } from '../../hub/ui/kit';
import { color, HANG } from '../../ui/theme';
import { FAKE_PRINTER_ON, savedPrinter } from '../print-job';
import { FAKE_PRINTER, kindOf, printerLists, type BluetoothDevice } from '../printers';
import { pw } from '../words';

/** Where finding a printer stands (C-54). */
export type FindState = 'searching' | 'done' | 'noBluetooth' | 'off' | 'refused';

const FAKE: BluetoothDevice = { address: FAKE_PRINTER, name: null, major: 0x0600, bonded: true };

/**
 * C-54: finding a printer. Android's "Nearby devices" is asked on arriving here (the seller tapped to get here), once;
 * then the paired printers, the remembered one first, and a scan for nearby ones. Phones, earbuds and watches are
 * left out. A paired one goes straight to its paper (C-55); a nearby one is paired first.
 */
export function PrinterFindScreen(): React.JSX.Element {
  const navigation = useNavigation<NavigationProp<RootParams>>();
  const [state, setState] = useState<FindState>('searching');
  const [paired, setPaired] = useState<BluetoothDevice[]>([]);
  const [nearby, setNearby] = useState<BluetoothDevice[]>([]);
  const [remembered, setRemembered] = useState<string | null>(null);
  const [pairing, setPairing] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [canAskAgain, setCanAskAgain] = useState(true);
  const stop = useRef<(() => void) | null>(null);

  const look = useCallback(() => {
    stop.current?.();
    const phone = bluetoothState();
    if (!phone.bluetooth) {
      setState('noBluetooth');
      return;
    }
    if (!phone.on) {
      setState('off');
      return;
    }
    setPaired(pairedDevices());
    setNearby([]);
    setState('searching');
    stop.current = scanNearby(
      (device) => {
        setNearby((before) => [...before, device]);
      },
      () => {
        setState('done');
      },
    );
  }, []);

  const start = useCallback(() => {
    const phone = bluetoothState();
    if (phone.bluetooth && (!phone.mayConnect || !phone.mayScan)) {
      void askNearby().then((answer) => {
        setCanAskAgain(answer.canAskAgain);
        if (bluetoothState().mayConnect) look();
        else setState('refused');
      });
      return;
    }
    look();
  }, [look]);

  useFocusEffect(
    useCallback(() => {
      void savedPrinter().then((saved) => {
        setRemembered(saved?.address ?? null);
      });
      start();
      return () => {
        stop.current?.();
        stop.current = null;
      };
    }, [start]),
  );

  const lists = printerLists(paired, nearby, remembered);
  const choose = (device: BluetoothDevice): void => {
    const name =
      device.address === FAKE_PRINTER ? pw('fakePrinter') : (device.name ?? device.address);
    if (device.bonded) {
      stop.current?.();
      navigation.navigate('PrinterPaper', { address: device.address, name });
      return;
    }
    setPairing(device.address);
    setError(null);
    pairDevice(device.address)
      .then((ok) => {
        if (ok) {
          stop.current?.();
          navigation.navigate('PrinterPaper', { address: device.address, name });
        } else setError(pw('pairFailed'));
      })
      .catch(() => {
        setError(pw('pairFailed'));
      })
      .finally(() => {
        setPairing(null);
      });
  };

  return (
    <FindBody
      state={state}
      paired={FAKE_PRINTER_ON ? [...lists.paired, FAKE] : lists.paired}
      nearby={lists.nearby}
      pairing={pairing}
      error={error}
      onBack={() => {
        navigation.goBack();
      }}
      onChoose={choose}
      onAgain={look}
      onTurnOn={() => {
        askBluetoothOn();
        setTimeout(look, 4000);
      }}
      onAllow={() => {
        if (canAskAgain) start();
        else openAppSettings();
      }}
      canAskAgain={canAskAgain}
    />
  );
}

/** C-54 as drawn, from its values alone (the preview build shows it with the sketch's printers). */
export function FindBody(props: {
  state: FindState;
  paired: BluetoothDevice[];
  nearby: BluetoothDevice[];
  pairing: string | null;
  error: string | null;
  canAskAgain: boolean;
  onBack: () => void;
  onChoose: (device: BluetoothDevice) => void;
  onAgain: () => void;
  onTurnOn: () => void;
  onAllow: () => void;
}): React.JSX.Element {
  const insets = useSafeAreaInsets();
  const { state } = props;
  const [title, line] =
    state === 'noBluetooth'
      ? [pw('noBluetooth'), pw('noBluetoothLine')]
      : state === 'off'
        ? [pw('bluetoothOff'), pw('bluetoothOffLine')]
        : state === 'refused'
          ? [pw('nearbyRefused'), pw('searchLine')]
          : [state === 'searching' ? pw('searching') : pw('searchDone'), pw('searchLine')];
  const lists = state === 'searching' || state === 'done';
  return (
    <View style={styles.screen}>
      <AppBar title={pw('printerTitle')} onBack={props.onBack} />
      <ScrollView contentContainerStyle={{ paddingBottom: 24 + insets.bottom }}>
        <View style={styles.head}>
          <View style={styles.circle}>
            <Icon name="bluetooth" size={28} color={color.primary} />
          </View>
          <T size={18} weight={700} line={1.45} style={styles.center}>
            {`${title}${HANG}`}
          </T>
          <T size={13.5} color={color.onSurfaceVariant} style={[styles.center, { marginTop: 4 }]}>
            {`${line}${HANG}`}
          </T>
          {state === 'done' ? (
            <Btn
              tone="text"
              small
              label={pw('searchAgain')}
              icon="refresh"
              onPress={props.onAgain}
            />
          ) : state === 'off' ? (
            <Btn
              small
              tone="filled"
              label={pw('turnOn')}
              onPress={props.onTurnOn}
              style={styles.headBtn}
            />
          ) : state === 'refused' ? (
            <Btn
              small
              tone="filled"
              label={props.canAskAgain ? pw('askNearby') : pw('openSettings')}
              onPress={props.onAllow}
              style={styles.headBtn}
            />
          ) : null}
        </View>
        {props.error ? (
          <Note kind="err" icon="warn">
            {props.error}
          </Note>
        ) : null}
        {props.paired.length > 0 ? (
          <>
            <T size={13} weight={700} color={color.onSurfaceVariant} style={styles.group} clip>
              {pw('pairedGroup')}
            </T>
            {props.paired.map((device) => (
              <PrinterRow
                key={device.address}
                device={device}
                on
                busy={props.pairing === device.address}
                onPress={() => {
                  props.onChoose(device);
                }}
              />
            ))}
          </>
        ) : null}
        {lists ? (
          <>
            <T
              size={13}
              weight={700}
              color={color.onSurfaceVariant}
              style={[styles.group, { paddingTop: 10 }]}
              clip
            >
              {pw('nearbyGroup')}
            </T>
            {props.nearby.map((device) => (
              <PrinterRow
                key={device.address}
                device={device}
                on={false}
                busy={props.pairing === device.address}
                onPress={() => {
                  props.onChoose(device);
                }}
              />
            ))}
            {state === 'done' && props.nearby.length === 0 ? (
              <T size={13.5} color={color.onSurfaceVariant} style={styles.nothing}>
                {pw('nothingNear')}
              </T>
            ) : null}
          </>
        ) : null}
        <Note kind="calm" icon="infoFilled" style={{ marginTop: 0 }}>
          {pw('leftOut')}
        </Note>
      </ScrollView>
    </View>
  );
}

/** A printer's row (the sketch's `.li` with its `.lead`): its name, what kind its name says, and কানেক্ট when paired. */
function PrinterRow(props: {
  device: BluetoothDevice;
  on: boolean;
  busy: boolean;
  onPress: () => void;
}): React.JSX.Element {
  const { device } = props;
  const fake = device.address === FAKE_PRINTER;
  const kind = kindOf(device.name);
  return (
    <Pressable
      accessibilityRole="button"
      onPress={props.onPress}
      disabled={props.busy}
      android_ripple={{ color: 'rgba(22,29,28,0.08)' }}
      style={styles.row}
    >
      <View style={[styles.lead, { backgroundColor: props.on ? '#d3f2ee' : color.surfaceLow }]}>
        <Icon name="print" size={20} color="#043b36" />
      </View>
      <View style={{ flex: 1, minWidth: 0 }}>
        <T size={15.5} weight={500} line={1.35} clip>
          {fake ? pw('fakePrinter') : (device.name ?? device.address)}
        </T>
        <T size={13} color={color.onSurfaceVariant} line={1.4} clip>
          {fake
            ? pw('fakePrinterLine')
            : props.busy
              ? pw('pairing')
              : kind === 'sticker'
                ? pw('kindSticker')
                : kind === 'roll'
                  ? pw('kindRoll')
                  : pw('kindUnknown')}
        </T>
      </View>
      {props.busy ? (
        <ActivityIndicator color={color.primary} />
      ) : props.on ? (
        <Btn small tone="filled" label={pw('connect')} onPress={props.onPress} />
      ) : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: color.surface },
  head: { alignItems: 'center', paddingTop: 8, paddingHorizontal: 24, paddingBottom: 14 },
  circle: {
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: '#d3f2ee',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 10,
  },
  center: { textAlign: 'center' },
  headBtn: { marginTop: 12 },
  group: { paddingTop: 4, paddingHorizontal: 20, paddingBottom: 4 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingVertical: 10,
    paddingHorizontal: 16,
    minHeight: 56,
  },
  lead: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  nothing: { paddingHorizontal: 20, paddingVertical: 8 },
});

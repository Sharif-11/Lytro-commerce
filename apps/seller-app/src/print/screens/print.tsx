import {
  useFocusEffect,
  useNavigation,
  useRoute,
  type NavigationProp,
  type RouteProp,
} from '@react-navigation/native';
import { useCallback, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { askBluetoothOn, bluetoothState, pdfOf, sharePdf } from '../../../modules/lytro-print/src';
import { ShopDetailsApi } from '../../shop-details/shop-details-api';
import { color } from '../../ui/theme';
import { failureOf, useHub, useLoad, type Failure, type RootParams } from '../../hub/hub-context';
import { choicesOf } from '../../hub/rules';
import { LoadFailed } from '../../hub/ui/failure';
import { AppBar, Btn, Chip, Icon, MenuRow, Note, Sheet, SkeletonRows, T } from '../../hub/ui/kit';
import { labelFactsOf, type LabelFacts } from '../facts';
import { printFailure } from '../failure';
import { ShippingLabel, type LabelView } from '../label';
import { PAPER_SIZES, type Paper, type SavedPrinter } from '../paper';
import { FAKE_PRINTER } from '../printers';
import { keepPrinter, printLabels, savedPrinter, tagOf } from '../print-job';
import { LabelFrame, PrintedSnack, PrinterCard, previewWidth } from '../ui';
import { pw, pwCount } from '../words';

/**
 * C-23, C-24, C-57: the labels of one order (from its page) or of the orders picked in the list (C-53), as they will
 * print; the printer this phone remembers; the sticker's size and the copies; Print. After a print, C-24's snackbar
 * (আবার prints again) and the order's next step. With no printer yet, the card offers one (C-54…C-56), and ⋮ shares the
 * labels as a PDF for any printer (SA plan item 9).
 */
export function PrintScreen(): React.JSX.Element {
  const hub = useHub();
  const navigation = useNavigation<NavigationProp<RootParams>>();
  const route = useRoute<RouteProp<RootParams, 'Print'>>();
  const ids = route.params.ids;
  const orders = useLoad(() => Promise.all(ids.map((id) => hub.api.order(id))), [ids.join(',')]);
  const settings = useLoad(() => new ShopDetailsApi(hub.client).settings(), []);
  const [printer, setPrinter] = useState<SavedPrinter | null>(null);
  const [paper, setPaper] = useState<Paper>('33');
  const [off, setOff] = useState(false);
  const [copies, setCopies] = useState(1);
  const [busy, setBusy] = useState(false);
  const [printed, setPrinted] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [menu, setMenu] = useState(false);
  // When the page opened: the label's "Printed:" time, the same on every label of the batch.
  const [printedAt] = useState(() => new Date().toISOString());
  const views = useRef<(LabelView | null)[]>([]);

  // The remembered printer is read each time the page comes back (from setting one up, C-54…C-56).
  useFocusEffect(
    useCallback(() => {
      void savedPrinter().then((saved) => {
        setPrinter(saved);
        if (saved) setPaper(saved.paper);
        setOff(saved !== null && saved.address !== FAKE_PRINTER && !bluetoothState().on);
      });
    }, []),
  );

  const tenant = hub.me?.tenant;
  const shop = {
    name: tenant?.shopName ?? '',
    slug: hub.slug,
    phone: settings.data?.contactPhone ?? null,
    logo: tenant?.logo?.urls.thumbnail ?? null,
  };
  const list = orders.data ?? [];
  const facts = list.map((order) => labelFactsOf(order, shop, printedAt));
  const single = list.length === 1 ? list[0] : undefined;
  // C-24: after a print, the order's next step: shipping it by hand while it can be (else back to it).
  const next: 'ship' | 'done' =
    single !== undefined && choicesOf(single, hub.viewer).book ? 'ship' : 'done';

  const tags = (): number[] =>
    views.current.slice(0, list.length).flatMap((view) => {
      const tag = tagOf(view);
      return tag === null ? [] : [tag];
    });

  const print = (): void => {
    if (!printer) {
      navigation.navigate('PrinterFind');
      return;
    }
    setBusy(true);
    setError(null);
    printLabels(tags(), { ...printer, paper }, copies)
      .then(() => {
        setPrinted(list.length * copies);
      })
      .catch((failure: unknown) => {
        setError(printFailure(failure));
      })
      .finally(() => {
        setBusy(false);
      });
  };

  const share = (): void => {
    setMenu(false);
    const size = PAPER_SIZES[paper];
    const name = single
      ? `lytro-label-${single.orderNumber}`
      : `lytro-labels-${String(list.length)}`;
    pdfOf(tags(), size.inches.wide * 72, (size.inches.high ?? 0) * 72, name)
      .then((path) => sharePdf(path, pw('shareTitle')))
      .catch((failure: unknown) => {
        setError(printFailure(failure));
      });
  };

  return (
    <PrintBody
      facts={facts}
      loading={orders.loading && orders.data === null}
      failed={orders.error !== null && orders.data === null ? failureOf(orders.error) : null}
      onRetry={orders.reload}
      printer={printer?.name ?? null}
      paper={paper}
      off={off}
      copies={copies}
      busy={busy}
      printed={printed}
      error={error}
      next={next}
      menu={menu}
      viewRef={(index, view) => {
        views.current[index] = view;
      }}
      onBack={() => {
        navigation.goBack();
      }}
      onMenu={() => {
        setMenu(true);
      }}
      onCloseMenu={() => {
        setMenu(false);
      }}
      onShare={share}
      onChangePaper={() => {
        setMenu(false);
        if (printer)
          navigation.navigate('PrinterPaper', { address: printer.address, name: printer.name });
        else navigation.navigate('PrinterFind');
      }}
      onChangePrinter={() => {
        navigation.navigate('PrinterFind');
      }}
      onTurnOn={() => {
        askBluetoothOn();
        setTimeout(() => {
          setOff(!bluetoothState().on);
        }, 4000);
      }}
      onPaper={(next) => {
        setPaper(next);
        setPrinted(null);
        if (printer) {
          const kept = { ...printer, paper: next };
          setPrinter(kept);
          void keepPrinter(kept);
        }
      }}
      onCopies={setCopies}
      onPrint={print}
      onNext={() => {
        if (next === 'ship' && single)
          navigation.navigate('Order', { id: single.id, ship: true }, { pop: true });
        else navigation.goBack();
      }}
    />
  );
}

/** The print page as drawn, from its values alone (the preview build shows it with the sketch's). */
export function PrintBody(props: {
  facts: LabelFacts[];
  loading: boolean;
  failed: Failure | null;
  onRetry: () => void;
  printer: string | null;
  paper: Paper;
  off: boolean;
  copies: number;
  busy: boolean;
  printed: number | null;
  error: string | null;
  next: 'ship' | 'done';
  menu: boolean;
  viewRef?: (index: number, view: LabelView | null) => void;
  onBack: () => void;
  onMenu: () => void;
  onCloseMenu: () => void;
  onShare: () => void;
  onChangePaper: () => void;
  onChangePrinter: () => void;
  onTurnOn: () => void;
  onPaper: (paper: Paper) => void;
  onCopies: (copies: number) => void;
  onPrint: () => void;
  onNext: () => void;
}): React.JSX.Element {
  const insets = useSafeAreaInsets();
  const sticker = PAPER_SIZES[props.paper].kind === 'sticker';
  const count = props.facts.length;
  // The sketch's foot stands 34dp over the bottom, its 20dp gesture bar included.
  const footBottom = 34 + insets.bottom - Math.min(insets.bottom, 20);
  return (
    <View style={styles.screen}>
      <AppBar
        title={pw('printTitle')}
        onBack={props.onBack}
        actions={[{ icon: 'more', label: 'more', onPress: props.onMenu }]}
      />
      <ScrollView contentContainerStyle={{ paddingBottom: 120 + insets.bottom }}>
        <PrinterCard
          name={props.printer}
          paper={props.paper}
          off={props.off}
          onChange={props.onChangePrinter}
          onTurnOn={props.onTurnOn}
        />
        {props.failed ? (
          <View style={{ marginTop: 12 }}>
            <LoadFailed title={pw('loadFailed')} failure={props.failed} onRetry={props.onRetry} />
          </View>
        ) : props.loading ? (
          <SkeletonRows rows={2} />
        ) : (
          <View
            style={[
              styles.labels,
              { marginTop: sticker ? 18 : 14, marginBottom: sticker ? 12 : 14 },
            ]}
          >
            {props.facts.map((facts, index) => (
              <LabelFrame key={`${facts.code}-${String(index)}`}>
                <ShippingLabel
                  facts={facts}
                  paper={props.paper}
                  width={previewWidth(props.paper)}
                  viewRef={(view) => {
                    props.viewRef?.(index, view);
                  }}
                />
              </LabelFrame>
            ))}
          </View>
        )}
        {sticker ? (
          <>
            <View style={{ paddingHorizontal: 16 }}>
              <T size={14} weight={600} style={{ marginBottom: 8 }} clip>
                {pw('labelSize')}
              </T>
              <View style={styles.chips}>
                {(['23', '33'] as const).map((each) => (
                  <Chip
                    key={each}
                    label={pw(each === '23' ? 'size23' : 'size33')}
                    on={props.paper === each}
                    onPress={() => {
                      props.onPaper(each);
                    }}
                  />
                ))}
              </View>
            </View>
            <View style={styles.copies}>
              <T size={14} weight={600} clip>
                {pw('copies')}
              </T>
              <Copies value={props.copies} onChange={props.onCopies} />
            </View>
          </>
        ) : null}
        {props.error ? (
          <Note kind="err" icon="warn" style={{ marginTop: 16 }}>
            {props.error}
          </Note>
        ) : null}
      </ScrollView>
      {props.printed !== null ? (
        <PrintedSnack
          text={pwCount('printed', 'printedOne', props.printed)}
          action={pw('again')}
          onAction={props.onPrint}
          bottom={100 + insets.bottom - Math.min(insets.bottom, 20)}
        />
      ) : null}
      <View style={[styles.foot, { bottom: footBottom }]}>
        {props.printed !== null ? (
          props.next === 'ship' ? (
            <Btn icon="truck" label={pw('markShipped')} onPress={props.onNext} />
          ) : (
            <Btn label={pw('done')} onPress={props.onNext} />
          )
        ) : props.printer === null ? (
          <Btn icon="print" label={pw('addPrinter')} onPress={props.onChangePrinter} />
        ) : (
          <Btn
            icon="print"
            label={count > 1 ? pwCount('printN', 'printNOne', count) : pw('printIt')}
            busy={props.busy}
            disabled={props.loading || props.failed !== null || count === 0 || props.off}
            onPress={props.onPrint}
          />
        )}
      </View>
      <Sheet open={props.menu} onClose={props.onCloseMenu}>
        <MenuRow
          icon="share"
          label={pw('sharePdf')}
          sub={pw('sharePdfD')}
          onPress={props.onShare}
        />
        <MenuRow icon="print" label={pw('changePaper')} onPress={props.onChangePaper} />
      </Sheet>
    </View>
  );
}

/** C-23's copies: − n + in a 38dp outlined pill, 1 to 20. */
function Copies(props: { value: number; onChange: (value: number) => void }): React.JSX.Element {
  return (
    <View style={styles.stepper}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="−"
        hitSlop={8}
        onPress={() => {
          props.onChange(Math.max(1, props.value - 1));
        }}
        style={styles.stepperSide}
      >
        <Icon name="minus" size={20} color={color.onSurfaceVariant} />
      </Pressable>
      <T size={14} weight={600} style={{ width: 18, textAlign: 'center' }}>
        {String(props.value)}
      </T>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="+"
        hitSlop={8}
        onPress={() => {
          props.onChange(Math.min(20, props.value + 1));
        }}
        style={styles.stepperSide}
      >
        <Icon name="add" size={20} color={color.primary} />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  stepper: {
    flexDirection: 'row',
    alignItems: 'center',
    height: 38,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: color.outlineVariant,
  },
  stepperSide: { height: 36, justifyContent: 'center', paddingHorizontal: 10 },
  screen: { flex: 1, backgroundColor: color.surface },
  labels: { alignItems: 'center', gap: 12 },
  chips: { flexDirection: 'row', gap: 8 },
  copies: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 16,
    marginHorizontal: 16,
  },
  foot: { position: 'absolute', left: 16, right: 16 },
});

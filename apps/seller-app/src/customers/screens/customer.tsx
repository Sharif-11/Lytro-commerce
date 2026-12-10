import { ApiClientError } from '@lytronix/api-client';
import { PASSWORD_MAX_LENGTH, PASSWORD_MIN_LENGTH } from '@lytronix/validators/common';
import {
  useFocusEffect,
  useNavigation,
  useRoute,
  type NavigationProp,
  type RouteProp,
} from '@react-navigation/native';
import { useCallback, useEffect, useState } from 'react';
import { Linking, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { copyText } from '../../../modules/lytro-share/src';
import { DialogButton, Section } from '../../catalogue/ui';
import { failureOf, useHub, useLoad, type Failure, type RootParams } from '../../hub/hub-context';
import type { OrderPage, OrderSummary } from '../../hub/model';
import { allows, dayWord, taka, whatsappLink } from '../../hub/rules';
import { Dialog, DialogText } from '../../hub/ui/dialog';
import { Field } from '../../hub/ui/field';
import { ErrorNote, LoadFailed } from '../../hub/ui/failure';
import {
  AppBar,
  Btn,
  Icon,
  MenuRow,
  Sheet,
  SkeletonRows,
  T,
  styles as kit,
} from '../../hub/ui/kit';
import { hwOf } from '../../hub/words';
import { currentLanguage } from '../../i18n';
import { color } from '../../ui/theme';
import type { Customer } from '../model';
import {
  addressLine,
  customerName,
  dayOf,
  generatedPassword,
  lastDay,
  openOrdersOf,
  storeLine,
} from '../rules';
import { OrderLine, QuietLine } from '../ui';
import { pw } from '../words';

type Nav = NavigationProp<RootParams>;

/**
 * D-29, D-30: one customer -- call and WhatsApp, their orders and spend, phone, last address, first order and
 * storefront account, then their orders, each opening the order. Its ⋮ copies the number and, for whoever may manage
 * customers, sets a storefront password (CUS-14) or erases their details at a privacy request (CUS-09, D-30).
 */
export function CustomerScreen(): React.JSX.Element {
  const hub = useHub();
  const navigation = useNavigation<Nav>();
  const { id } = useRoute<RouteProp<RootParams, 'Customer'>>().params;
  const loaded = useLoad(() => hub.people.customer(id), [id]);
  const customer = loaded.data;
  const manage = allows(hub.viewer, 'customers:manage');
  const readOrders = allows(hub.viewer, 'orders:read');
  const [orders, setOrders] = useState<OrderSummary[]>([]);
  const [ordersPage, setOrdersPage] = useState<Pick<OrderPage, 'page' | 'pages'> | null>(null);
  const [ordersLoading, setOrdersLoading] = useState(readOrders);
  const [open, setOpen] = useState<'menu' | 'password' | 'erase' | null>(null);
  const [erasing, setErasing] = useState(false);
  const [eraseError, setEraseError] = useState<unknown>(null);
  const locationId = customer?.lastAddress?.locationId ?? null;
  const locations = useLoad(
    () => (locationId === null ? Promise.resolve(null) : hub.api.locations()),
    [locationId],
  );

  const loadOrders = useCallback(
    (at: number) => {
      if (!readOrders) return;
      setOrdersLoading(true);
      hub.people
        .ordersOf(id, at)
        .then((found) => {
          setOrders((before) => (at === 1 ? found.orders : [...before, ...found.orders]));
          setOrdersPage(found);
        })
        .catch(() => undefined)
        .finally(() => {
          setOrdersLoading(false);
        });
    },
    [hub.people, id, readOrders],
  );

  useFocusEffect(
    useCallback(() => {
      loadOrders(1);
    }, [loadOrders]),
  );

  const back = (): void => {
    navigation.goBack();
  };

  if (!customer) {
    const gone = loaded.error instanceof ApiClientError && loaded.error.status === 404;
    return (
      <View style={styles.screen}>
        <AppBar title={pw('title')} onBack={back} />
        {gone ? (
          <QuietLine>{pw('custGone')}</QuietLine>
        ) : loaded.error ? (
          <LoadFailed
            title={pw('customerDidntLoad')}
            failure={failureOf(loaded.error)}
            onRetry={loaded.reload}
          />
        ) : (
          <SkeletonRows rows={3} />
        )}
      </View>
    );
  }

  const name = customerName(customer);
  const phone = customer.phone;
  const erase = (): void => {
    setErasing(true);
    setEraseError(null);
    hub.people
      .erase(customer.id)
      .then(() => {
        setOpen(null);
        hub.toast(pw('customerDeleted'));
        navigation.goBack();
      })
      .catch((error: unknown) => {
        setEraseError(error);
      })
      .finally(() => {
        setErasing(false);
      });
  };

  return (
    <View style={styles.screen}>
      <CustomerBody
        customer={customer}
        address={addressLine(customer.lastAddress, locations.data ?? null, currentLanguage())}
        orders={readOrders ? orders : null}
        ordersLoading={ordersLoading}
        moreOrders={ordersPage !== null && ordersPage.page < ordersPage.pages}
        now={new Date()}
        onBack={back}
        onMenu={
          phone || manage
            ? () => {
                setOpen('menu');
              }
            : null
        }
        onCall={() => {
          if (phone) void Linking.openURL(`tel:${phone}`);
        }}
        onWhatsapp={() => {
          if (phone) void Linking.openURL(whatsappLink(phone, ''));
        }}
        onOrder={(order) => {
          navigation.navigate('Order', { id: order.id });
        }}
        onMoreOrders={() => {
          if (!ordersLoading && ordersPage) loadOrders(ordersPage.page + 1);
        }}
      />
      <Sheet
        open={open === 'menu'}
        onClose={() => {
          setOpen(null);
        }}
        title={name}
      >
        {phone ? (
          <MenuRow
            icon="copy"
            label={pw('copyPhone')}
            onPress={() => {
              setOpen(null);
              if (copyText(phone)) hub.toast(pw('phoneCopied'));
            }}
          />
        ) : null}
        {manage && customer.account ? (
          <MenuRow
            icon="lock"
            label={pw('setPassword')}
            onPress={() => {
              setOpen('password');
            }}
          />
        ) : null}
        {manage ? (
          <MenuRow
            icon="delete"
            red
            label={pw('privacyDelete')}
            sub={pw('privacyNote')}
            onPress={() => {
              setEraseError(null);
              setOpen('erase');
            }}
          />
        ) : null}
      </Sheet>
      <PasswordSheet
        open={open === 'password'}
        customer={customer}
        onClose={() => {
          setOpen(null);
        }}
      />
      <EraseDialog
        open={open === 'erase'}
        name={name}
        busy={erasing}
        error={eraseError}
        onErase={erase}
        onClose={() => {
          setOpen(null);
        }}
      />
    </View>
  );
}

/** D-29 as drawn, from what the screen holds (the preview build draws it with the sketch's values). */
export function CustomerBody(props: {
  customer: Customer;
  address: string | null;
  /** Null for someone who may not read orders: the section isn't shown. */
  orders: readonly OrderSummary[] | null;
  ordersLoading: boolean;
  moreOrders: boolean;
  now: Date;
  onBack: () => void;
  onMenu: (() => void) | null;
  onCall: () => void;
  onWhatsapp: () => void;
  onOrder: (order: OrderSummary) => void;
  onMoreOrders: () => void;
}): React.JSX.Element {
  const { customer } = props;
  const name = customerName(customer);
  // The sketch's three boxes, from what the server gives: how many orders, what they came to (the web's খরচ, on
  // delivered orders), and the last order's day.
  const boxes: [string, string][] = [
    [pw('statOrders'), String(customer.orderCount)],
    [pw('statSpent'), taka(customer.totalSpent)],
    [pw('statLast'), lastDay(customer.lastOrderAt, props.now) ?? '—'],
  ];
  const facts: [string, string | null][] = [
    [pw('phone'), customer.phone],
    [pw('lastAddress'), props.address],
    [pw('firstOrder'), dayOf(customer.firstOrderAt)],
    [pw('storeAccount'), storeLine(customer)],
  ];
  return (
    <View style={styles.screen}>
      <AppBar
        title={name}
        onBack={props.onBack}
        actions={
          props.onMenu ? [{ icon: 'more', label: pw('more'), onPress: props.onMenu }] : undefined
        }
      />
      <ScrollView contentContainerStyle={{ paddingBottom: 24 }}>
        {customer.phone ? (
          <View style={styles.buttons}>
            <Btn
              tone="filled"
              icon="call"
              label={pw('call')}
              onPress={props.onCall}
              style={{ flex: 1 }}
            />
            <Pressable
              accessibilityRole="button"
              onPress={props.onWhatsapp}
              android_ripple={{ color: 'rgba(16,32,31,0.12)' }}
              style={[kit.btn, styles.whatsapp]}
            >
              <Icon name="whatsapp" size={20} />
              <T size={15} weight={600} lines={1}>
                {pw('whatsapp')}
              </T>
            </Pressable>
          </View>
        ) : null}
        <View style={styles.boxes}>
          {boxes.map(([label, value]) => (
            <View key={label} style={styles.box}>
              <T size={12} color={color.onSurfaceVariant} lines={1}>
                {label}
              </T>
              <T weight={700} lines={1}>
                {value}
              </T>
            </View>
          ))}
        </View>
        <View style={{ paddingHorizontal: 20 }}>
          {facts
            .filter((fact): fact is [string, string] => fact[1] !== null && fact[1] !== '')
            .map(([key, value]) => (
              <View key={key} style={styles.kv}>
                <T size={14.5} color={color.onSurfaceVariant}>
                  {key}
                </T>
                <T size={14.5} weight={600} style={styles.kvValue}>
                  {value}
                </T>
              </View>
            ))}
        </View>
        {props.orders ? (
          <>
            <Section title={pw('customerOrders')} />
            {props.orders.map((order) => (
              <OrderLine
                key={order.id}
                order={order}
                title={`#${order.orderNumber}`}
                sub={`${hwOf('st_', order.status)} · ${dayWord(order.createdAt, props.now)}`}
                onOpen={() => {
                  props.onOrder(order);
                }}
              />
            ))}
            {props.ordersLoading && props.orders.length === 0 ? <SkeletonRows rows={2} /> : null}
            {props.moreOrders ? (
              <View style={{ paddingHorizontal: 16, paddingTop: 8 }}>
                <Btn
                  tone="outline"
                  label={pw('showMore')}
                  busy={props.ordersLoading}
                  onPress={props.onMoreOrders}
                />
              </View>
            ) : null}
          </>
        ) : null}
      </ScrollView>
    </View>
  );
}

/**
 * D-30: erasing a customer's details at a privacy request (CUS-09): what goes and what stays, then ডিলিট or ক্যানসেল.
 * Refused while an order of theirs is still open, it names those orders (the web's "এখনো ডিলিট করা যাবে না").
 */
export function EraseDialog(props: {
  open: boolean;
  name: string;
  busy: boolean;
  error: unknown;
  onErase: () => void;
  onClose: () => void;
}): React.JSX.Element {
  const open = openOrdersOf(props.error);
  if (open) {
    return (
      <Dialog
        open={props.open}
        onClose={props.onClose}
        title={pw('cantDeleteT')}
        buttons={<DialogButton label={pw('ok')} tone="filled" onPress={props.onClose} />}
      >
        <DialogText>
          {pw('cantDeleteP', {
            name: props.name,
            count: open.length,
            orders: open.map((number) => `#${number}`).join(', '),
          })}
        </DialogText>
      </Dialog>
    );
  }
  const failure: Failure | null = props.error ? failureOf(props.error) : null;
  return (
    <Dialog
      open={props.open}
      onClose={props.onClose}
      title={pw('deleteDetailsT', { name: props.name })}
      buttons={
        <>
          <DialogButton
            label={pw('deleteDetails')}
            tone="danger"
            busy={props.busy}
            onPress={props.onErase}
          />
          <DialogButton label={pw('cancel')} tone="text" onPress={props.onClose} />
        </>
      }
    >
      <DialogText>{pw('deleteDetailsP')}</DialogText>
      {failure ? (
        <View style={{ marginTop: 10, marginHorizontal: -16 }}>
          <ErrorNote failure={failure} saving={false} />
        </View>
      ) : null}
    </Dialog>
  );
}

/**
 * CUS-14: a storefront password for a customer who forgot theirs, made up as the web makes one (or typed), saved and
 * copied for the shop to send them; all their sign-ins end.
 */
function PasswordSheet(props: {
  open: boolean;
  customer: Customer;
  onClose: () => void;
}): React.JSX.Element {
  const hub = useHub();
  const name = customerName(props.customer);
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<Failure | null>(null);
  useEffect(() => {
    if (!props.open) return;
    setPassword(generatedPassword());
    setFailure(null);
  }, [props.open]);
  const typed = password.trim();
  const fits = typed.length >= PASSWORD_MIN_LENGTH && typed.length <= PASSWORD_MAX_LENGTH;
  const save = (): void => {
    setBusy(true);
    setFailure(null);
    hub.people
      .setPassword(props.customer.id, typed)
      .then(() => {
        hub.toast(
          copyText(typed) ? pw('passwordSet', { name }) : pw('passwordNotCopied', { name }),
        );
        props.onClose();
      })
      .catch((error: unknown) => {
        setFailure(failureOf(error));
      })
      .finally(() => {
        setBusy(false);
      });
  };
  return (
    <Sheet
      open={props.open}
      onClose={props.onClose}
      title={pw('passwordFor', { name })}
      sub={pw('passwordHelp')}
    >
      <Field
        label={pw('passwordLabel')}
        value={password}
        onChange={setPassword}
        max={PASSWORD_MAX_LENGTH}
        help={pw('passwordRule', { min: PASSWORD_MIN_LENGTH, max: PASSWORD_MAX_LENGTH })}
        style={{ marginTop: 8 }}
      />
      <ErrorNote failure={failure} />
      <View style={{ paddingHorizontal: 16 }}>
        <Btn label={pw('saveCopy')} busy={busy} disabled={!fits} onPress={save} />
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: color.surface },
  buttons: { flexDirection: 'row', gap: 10, paddingHorizontal: 16, paddingBottom: 12 },
  whatsapp: { flex: 1, backgroundColor: '#dcf7e6' },
  boxes: { flexDirection: 'row', gap: 8, paddingHorizontal: 16, paddingBottom: 12 },
  box: {
    flex: 1,
    paddingVertical: 8,
    paddingHorizontal: 10,
    borderRadius: 12,
    backgroundColor: color.surfaceLow,
  },
  kv: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 12,
    paddingVertical: 9,
    borderBottomWidth: 1,
    borderBottomColor: color.outlineVariant,
  },
  kvValue: { textAlign: 'right', flexShrink: 1 },
});

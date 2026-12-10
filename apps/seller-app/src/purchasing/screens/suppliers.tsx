import { useFocusEffect, useNavigation, type NavigationProp } from '@react-navigation/native';
import { useCallback, useState } from 'react';
import { FlatList, Linking, Pressable, StyleSheet, View } from 'react-native';
import { dayMonth } from '../../billing/rules';
import { failureOf, useHub, type Failure, type RootParams } from '../../hub/hub-context';
import { allows } from '../../hub/rules';
import { LoadFailed } from '../../hub/ui/failure';
import { Field } from '../../hub/ui/field';
import { AppBar, Btn, Icon, Note, Sheet, SkeletonRows, T } from '../../hub/ui/kit';
import { color } from '../../ui/theme';
import type { Supplier } from '../model';
import { uw } from '../words';

type Nav = NavigationProp<RootParams>;

/**
 * E-20: the suppliers (the web's /purchases/suppliers; PUR-01), A to Z: each with its first letter, its phone and its
 * last purchase, and a call. সাপ্লায়ার যোগ for whoever may change stock; a supplier is never deleted.
 */
export function SuppliersScreen(): React.JSX.Element {
  const hub = useHub();
  const navigation = useNavigation<Nav>();
  const [rows, setRows] = useState<Supplier[] | null>(null);
  const [failure, setFailure] = useState<Failure | null>(null);
  const [adding, setAdding] = useState(false);
  const load = useCallback(() => {
    hub.purchasing
      .suppliers({})
      .then((page) => {
        setRows(page.suppliers);
        setFailure(null);
      })
      .catch((error: unknown) => {
        setFailure(failureOf(error));
      });
  }, [hub.purchasing]);
  useFocusEffect(load);
  return (
    <>
      <SuppliersBody
        rows={rows}
        failure={failure}
        onBack={() => {
          navigation.goBack();
        }}
        onCall={(phone) => {
          void Linking.openURL(`tel:${phone}`);
        }}
        onAdd={
          allows(hub.viewer, 'inventory:manage')
            ? () => {
                setAdding(true);
              }
            : null
        }
        onRetry={load}
      />
      <AddSupplierSheet
        open={adding}
        onClose={() => {
          setAdding(false);
        }}
        onAdd={async (name, phone) => {
          await hub.purchasing.addSupplier({ name, phone: phone || null });
          setAdding(false);
          hub.toast(uw('supAdded'));
          load();
        }}
      />
    </>
  );
}

export function SuppliersBody(props: {
  rows: readonly Supplier[] | null;
  failure: Failure | null;
  onBack: () => void;
  onCall: (phone: string) => void;
  onAdd: (() => void) | null;
  onRetry: () => void;
}): React.JSX.Element {
  return (
    <View style={styles.screen}>
      <AppBar title={uw('suppliers')} onBack={props.onBack} />
      {props.failure && !props.rows ? (
        <LoadFailed title={uw('didntLoad')} failure={props.failure} onRetry={props.onRetry} />
      ) : (
        <FlatList
          data={props.rows ?? []}
          keyExtractor={(row) => row.id}
          ListEmptyComponent={
            props.rows === null ? (
              <SkeletonRows rows={3} />
            ) : (
              <T size={14.5} color={color.onSurfaceVariant} line={1.5} style={styles.quiet}>
                {uw('supNone')}
              </T>
            )
          }
          ListFooterComponent={<View style={{ height: 96 }} />}
          renderItem={({ item }) => (
            <View style={styles.row}>
              <View style={styles.lead}>
                <T size={14} weight={700} color="#043b36">
                  {item.name.slice(0, 1)}
                </T>
              </View>
              <View style={{ flex: 1, minWidth: 0 }}>
                <T size={15.5} weight={500} line={1.35} lines={1}>
                  {item.name}
                </T>
                <T size={13} color={color.onSurfaceVariant} line={1.4} lines={1}>
                  {[
                    item.phone ?? uw('supNoPhone'),
                    item.lastPurchaseAt
                      ? uw('supLast', { date: dayMonth(item.lastPurchaseAt) })
                      : null,
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </T>
              </View>
              {item.phone ? (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={uw('call')}
                  hitSlop={8}
                  onPress={() => {
                    if (item.phone) props.onCall(item.phone);
                  }}
                >
                  <Icon name="call" size={20} color={color.primary} />
                </Pressable>
              ) : null}
            </View>
          )}
        />
      )}
      {props.onAdd ? (
        <Pressable accessibilityRole="button" style={styles.fab} onPress={props.onAdd}>
          <Icon name="add" color={color.onAccent} />
          <T size={15} weight={600} color={color.onAccent} clip>
            {uw('supAdd')}
          </T>
        </Pressable>
      ) : null}
    </View>
  );
}

/** A new supplier (the web's SupplierSheet): its name, and its phone (digits together). */
function AddSupplierSheet(props: {
  open: boolean;
  onClose: () => void;
  onAdd: (name: string, phone: string) => Promise<void>;
}): React.JSX.Element {
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  return (
    <Sheet open={props.open} onClose={props.onClose} title={uw('supNew')}>
      <Field label={uw('supName')} value={name} labelBg="#fff" max={120} onChange={setName} />
      <Field
        label={uw('supPhone')}
        value={phone}
        keyboard="phone-pad"
        labelBg="#fff"
        max={20}
        onChange={(text) => {
          setPhone(text.replace(/[^\d+]/g, ''));
        }}
      />
      {error ? (
        <Note kind="err" icon="warn" style={{ marginHorizontal: 16, marginBottom: 12 }}>
          {error}
        </Note>
      ) : null}
      <View style={{ paddingHorizontal: 16 }}>
        <Btn
          label={uw('supAdd')}
          busy={busy}
          disabled={name.trim() === ''}
          onPress={() => {
            setBusy(true);
            setError(null);
            props
              .onAdd(name.trim(), phone)
              .then(() => {
                setName('');
                setPhone('');
              })
              .catch((failure: unknown) => {
                setError(failureOf(failure).text);
              })
              .finally(() => {
                setBusy(false);
              });
          }}
        />
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: color.surface },
  quiet: { paddingHorizontal: 24, paddingTop: 24, textAlign: 'center' },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingVertical: 10,
    paddingHorizontal: 16,
    minHeight: 56,
  },
  lead: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#d3f2ee',
    alignItems: 'center',
    justifyContent: 'center',
  },
  fab: {
    position: 'absolute',
    right: 16,
    bottom: 24,
    height: 56,
    paddingLeft: 16,
    paddingRight: 20,
    borderRadius: 16,
    backgroundColor: color.accent,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    elevation: 6,
  },
});

import { useNavigation, type NavigationProp } from '@react-navigation/native';
import { useEffect, useState } from 'react';
import { FlatList, Pressable, StyleSheet, View } from 'react-native';
import { color } from '../../ui/theme';
import { useHub, type RootParams } from '../hub-context';
import type { NotificationView } from '../model';
import { ago, dayWord } from '../rules';
import { AppBar, Chip, Icon, SkeletonRows, T, type IconName } from '../ui/kit';
import { hw } from '../words';
import { goTo } from '../go';
import { routeOf } from '../links';

type Group = 'all' | 'orders' | 'payments' | 'courier';

/** Which chip a kind sits under, and its lead's icon and colours (C-30). */
function lookOf(kind: string): { group: Group; icon: IconName; bg: string; fg: string } {
  if (kind === 'order_placed' || kind === 'held_stock_expired')
    return { group: 'orders', icon: 'orders', bg: '#ffefcc', fg: '#5a3c00' };
  if (
    kind.startsWith('payment') ||
    kind === 'money_for_closed_order' ||
    kind === 'gateway_attention' ||
    kind === 'listener_phone'
  )
    return { group: 'payments', icon: 'pay', bg: '#fde3ee', fg: '#8a1d4a' };
  if (kind.startsWith('parcel') || kind.startsWith('courier'))
    return { group: 'courier', icon: 'truck', bg: '#dcf2dc', fg: '#14521a' };
  if (kind === 'low_stock' || kind === 'batch_expiring')
    return { group: 'all', icon: 'box', bg: '#ffdad6', fg: '#7a1a12' };
  if (kind === 'new_feature') return { group: 'all', icon: 'play', bg: '#cde8e3', fg: '#06201c' };
  return { group: 'all', icon: 'bell', bg: '#e8efed', fg: '#3a4644' };
}

/** C-30: the bell, newest first, by day; a chip for orders, payments and the courier. A tap opens where it leads. */
export function BellScreen(): React.JSX.Element {
  const hub = useHub();
  const navigation = useNavigation<NavigationProp<RootParams>>();
  const [items, setItems] = useState<NotificationView[]>([]);
  const [next, setNext] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [group, setGroup] = useState<Group>('all');
  const now = new Date();

  const load = (before: string | null): void => {
    setLoading(true);
    hub.api
      .notifications(before)
      .then((page) => {
        setItems((kept) => (before === null ? page.items : [...kept, ...page.items]));
        setNext(page.next);
      })
      .catch(() => undefined)
      .finally(() => {
        setLoading(false);
      });
  };
  useEffect(() => {
    load(null);
  }, []);

  const open = (item: NotificationView): void => {
    if (!item.read) {
      setItems(items.map((each) => (each.id === item.id ? { ...each, read: true } : each)));
      void hub.api.readNotifications([item.id]);
    }
    if (item.link === null) return;
    goTo(navigation, routeOf(hub.slug, item.link));
  };

  const shown = items.filter((item) => group === 'all' || lookOf(item.kind).group === group);
  const rows: ({ day: string } | NotificationView)[] = [];
  let lastDay = '';
  for (const item of shown) {
    const day = dayWord(item.createdAt, now);
    const label = day.includes('/') ? hw('earlier') : day;
    if (label !== lastDay) {
      rows.push({ day: label });
      lastDay = label;
    }
    rows.push(item);
  }

  return (
    <View style={styles.screen}>
      <AppBar
        title={hw('bell')}
        onBack={() => {
          navigation.goBack();
        }}
        actions={
          items.some((item) => !item.read)
            ? [
                {
                  icon: 'check',
                  label: hw('markAllRead'),
                  onPress: () => {
                    setItems(items.map((item) => ({ ...item, read: true })));
                    void hub.api.readNotifications('all');
                  },
                },
              ]
            : []
        }
      />
      <View style={styles.chips}>
        {(
          [
            ['all', hw('all')],
            ['orders', hw('bellOrders')],
            ['payments', hw('bellPayments')],
            ['courier', hw('bellCourier')],
          ] as const
        ).map(([key, label]) => (
          <Chip
            key={key}
            label={label}
            on={group === key}
            onPress={() => {
              setGroup(key);
            }}
          />
        ))}
      </View>
      <FlatList
        data={rows}
        keyExtractor={(row) => ('day' in row ? `day-${row.day}` : row.id)}
        onEndReachedThreshold={0.4}
        onEndReached={() => {
          if (!loading && next !== null) load(next);
        }}
        ListEmptyComponent={
          loading ? (
            <SkeletonRows />
          ) : (
            <T
              size={14.5}
              color={color.onSurfaceVariant}
              style={{ textAlign: 'center', paddingTop: 44 }}
            >
              {hw('bellEmpty')}
            </T>
          )
        }
        renderItem={({ item: row }) => {
          if ('day' in row) {
            return (
              <T size={13} weight={600} color={color.onSurfaceVariant} style={styles.day}>
                {row.day}
              </T>
            );
          }
          const look = row.kind === 'lytro_notice' ? null : lookOf(row.kind);
          return (
            <Pressable
              style={[styles.row, !row.read && styles.unread]}
              onPress={() => {
                open(row);
              }}
            >
              {look ? (
                <View style={[styles.lead, { backgroundColor: look.bg }]}>
                  <Icon name={look.icon} size={20} color={look.fg} />
                </View>
              ) : (
                <View style={[styles.lead, { backgroundColor: '#0e6b66' }]}>
                  <Icon name="check" size={18} color="#fff" />
                </View>
              )}
              <View style={{ flex: 1 }}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8 }}>
                  <T size={15} weight={500} line={1.35} style={{ flex: 1 }}>
                    {row.title}
                  </T>
                  <T size={12} color={color.onSurfaceVariant}>
                    {ago(row.createdAt, now)}
                  </T>
                </View>
                <T size={13.5} color={color.onSurfaceVariant}>
                  {row.body}
                </T>
              </View>
              {!row.read ? <View style={styles.dot} /> : null}
            </Pressable>
          );
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: color.surface },
  chips: { flexDirection: 'row', gap: 8, paddingHorizontal: 16, marginBottom: 6 },
  day: { paddingTop: 8, paddingHorizontal: 16, paddingBottom: 2 },
  row: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 14,
    paddingVertical: 12,
    paddingHorizontal: 16,
    minHeight: 56,
  },
  unread: { backgroundColor: '#eef8f6' },
  lead: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: color.primary, marginTop: 8 },
});

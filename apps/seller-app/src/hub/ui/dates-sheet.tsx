import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { color } from '../../ui/theme';
import { dayKey, dayName, dhaka, monthGrid, pickDay } from '../rules';
import { hw, type HubWordKey } from '../words';
import { Btn, Icon, Sheet, T } from './kit';

/**
 * C-68: অর্ডারের তারিখ. থেকে and পর্যন্ত (the one being picked ringed), a month of days, Sunday first, the days between
 * tinted; ‹ › move a month (the sketch shows one month). ক্লিয়ার drops the dates; অর্ডার দেখুন lists them.
 */
export function DatesSheet(props: {
  open: boolean;
  from: string | null;
  to: string | null;
  now: Date;
  onClose: () => void;
  onApply: (range: { from: string | null; to: string | null }) => void;
}): React.JSX.Element {
  const today = dhaka(props.now);
  const [range, setRange] = useState<{ from: string | null; to: string | null }>({
    from: props.from,
    to: props.to,
  });
  const [picking, setPicking] = useState<'from' | 'to'>('from');
  const [month, setMonth] = useState({ y: today.y, m: today.m });
  useEffect(() => {
    if (!props.open) return;
    setRange({ from: props.from, to: props.to });
    setPicking(props.from === null ? 'from' : 'to');
    const [y, m] = (props.from ?? '').split('-').map(Number);
    setMonth(y && m ? { y, m } : { y: today.y, m: today.m });
  }, [props.open]);
  const move = (step: number): void => {
    const index = month.y * 12 + (month.m - 1) + step;
    setMonth({ y: Math.floor(index / 12), m: (index % 12) + 1 });
  };
  const box = (which: 'from' | 'to', label: string, value: string | null): React.JSX.Element => (
    <Pressable
      onPress={() => {
        setPicking(which);
      }}
      style={[styles.box, picking === which ? styles.boxOn : null]}
    >
      <T size={12} color={color.onSurfaceVariant}>
        {label}
      </T>
      <T size={14} weight={600}>
        {value ? dayName(value) : ' '}
      </T>
    </Pressable>
  );
  const end = range.to ?? range.from;
  return (
    <Sheet open={props.open} onClose={props.onClose} title={hw('datesTitle')}>
      <View style={styles.boxes}>
        {box('from', hw('datesFrom'), range.from)}
        {box('to', hw('datesTo'), range.to)}
      </View>
      <View style={styles.monthRow}>
        <T size={14} weight={700} style={{ flex: 1 }}>
          {`${hw(`month_${String(month.m)}` as HubWordKey)} ${String(month.y)}`}
        </T>
        <Pressable
          accessibilityLabel="previous"
          hitSlop={8}
          onPress={() => {
            move(-1);
          }}
          style={{ transform: [{ rotate: '180deg' }] }}
        >
          <Icon name="chev" size={20} />
        </Pressable>
        <Pressable
          accessibilityLabel="next"
          hitSlop={8}
          onPress={() => {
            move(1);
          }}
        >
          <Icon name="chev" size={20} />
        </Pressable>
      </View>
      <View style={styles.grid}>
        {hw('weekdays')
          .split(',')
          .map((name, index) => (
            <View key={`w${String(index)}`} style={styles.weekday}>
              <T size={12} color={color.onSurfaceVariant}>
                {name}
              </T>
            </View>
          ))}
        {monthGrid(month.y, month.m).map((day, index) => {
          if (day === null) return <View key={`b${String(index)}`} style={styles.cell} />;
          const key = dayKey(month.y, month.m, day);
          const end2 = key === range.from || key === range.to;
          const between = range.from !== null && end !== null && key > range.from && key < end;
          return (
            <View key={key} style={styles.cell}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={dayName(key)}
                onPress={() => {
                  const next = pickDay(range, picking, key);
                  setRange({ from: next.from, to: next.to });
                  setPicking(next.picking);
                }}
                style={[styles.day, end2 ? styles.dayEnd : between ? styles.dayBetween : null]}
              >
                <T size={14} color={end2 ? '#fff' : color.onSurface}>
                  {String(day)}
                </T>
              </Pressable>
            </View>
          );
        })}
      </View>
      <View style={styles.buttons}>
        <Btn
          tone="outline"
          label={hw('datesClear')}
          onPress={() => {
            props.onApply({ from: null, to: null });
          }}
          style={{ flex: 1 }}
        />
        <Btn
          label={hw('datesShow')}
          disabled={range.from === null}
          onPress={() => {
            props.onApply(range);
          }}
          style={{ flex: 1.5 }}
        />
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  boxes: { flexDirection: 'row', gap: 10, paddingHorizontal: 16, paddingBottom: 10 },
  box: {
    flex: 1,
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 12,
    backgroundColor: color.surfaceLow,
  },
  boxOn: {
    backgroundColor: '#fff',
    borderWidth: 2,
    borderColor: color.primary,
    paddingVertical: 6,
    paddingHorizontal: 10,
  },
  monthRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
    paddingHorizontal: 20,
    paddingBottom: 4,
  },
  grid: { flexDirection: 'row', flexWrap: 'wrap', paddingHorizontal: 12, paddingBottom: 8 },
  weekday: { width: `${String(100 / 7)}%`, height: 24, alignItems: 'center' },
  cell: { width: `${String(100 / 7)}%`, alignItems: 'center' },
  day: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
  dayEnd: { backgroundColor: color.primary, borderRadius: 20 },
  dayBetween: { backgroundColor: color.secondaryContainer },
  buttons: { flexDirection: 'row', gap: 10, paddingHorizontal: 16 },
});

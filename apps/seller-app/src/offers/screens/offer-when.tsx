import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { DateTimePickerAndroid } from '@react-native-community/datetimepicker';
import { offerTimeText } from '@lytronix/validators';
import { Field } from '../../hub/ui/field';
import { Btn, Icon, Sheet, T } from '../../hub/ui/kit';
import { currentLanguage } from '../../i18n';
import { color } from '../../ui/theme';
import { timeText } from '../rules';
import { ow } from '../words';

// QUANTITY-DISCOUNT-DESIGN QD-09..QD-11: an offer's times (a row each, opening the date sheet, QD-10), the note that it
// starts and ends by itself, and the switch for the shop's অফার page. Times are Dhaka's (UTC+6 all year).

const DAY = 24 * 60 * 60 * 1000;
const SHIFT = 6 * 60 * 60 * 1000;
const WEEK = ['শনি', 'রবি', 'সোম', 'মঙ্গল', 'বুধ', 'বৃহ', 'শুক্র'];
const WEEK_EN = ['Sat', 'Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri'];
const MONTHS = [
  'জানুয়ারি',
  'ফেব্রুয়ারি',
  'মার্চ',
  'এপ্রিল',
  'মে',
  'জুন',
  'জুলাই',
  'আগস্ট',
  'সেপ্টেম্বর',
  'অক্টোবর',
  'নভেম্বর',
  'ডিসেম্বর',
];
const MONTHS_EN = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

/** A Dhaka day and time as the server takes it ("2026-12-31T23:59:00+06:00"). */
export function isoAt(year: number, month: number, day: number, time: string): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${String(year)}-${pad(month + 1)}-${pad(day)}T${time}:00+06:00`;
}

function partsOf(iso: string): { year: number; month: number; day: number; time: string } {
  const dhaka = new Date(Date.parse(iso) + SHIFT);
  const pad = (n: number) => String(n).padStart(2, '0');
  return {
    year: dhaka.getUTCFullYear(),
    month: dhaka.getUTCMonth(),
    day: dhaka.getUTCDate(),
    time: `${pad(dhaka.getUTCHours())}:${pad(dhaka.getUTCMinutes())}`,
  };
}

/** QD-09: a time's row -- its name, the time or what none means, the calendar mark. */
export function WhenRow(props: {
  title: string;
  value: string | null | undefined;
  none: string;
  readOnly?: boolean;
  onPress: () => void;
}): React.JSX.Element {
  return (
    <Pressable
      accessibilityRole="button"
      disabled={props.readOnly}
      onPress={props.onPress}
      android_ripple={{ color: 'rgba(22,29,28,0.08)' }}
      style={styles.row}
    >
      <View style={{ flex: 1, minWidth: 0 }}>
        <T size={15.5} weight={500} line={1.35}>
          {props.title}
        </T>
        <T size={13} color={color.onSurfaceVariant} line={1.4}>
          {props.value ? offerTimeText(props.value, currentLanguage()) : props.none}
        </T>
      </View>
      <Icon name="cal" size={20} color="#3a4644" />
    </Pressable>
  );
}

/** QD-09: the অফার page switch, with what off means. */
export function ShopSwitchRow(props: {
  on: boolean;
  readOnly?: boolean;
  onChange: (on: boolean) => void;
}): React.JSX.Element {
  return (
    <Pressable
      accessibilityRole="switch"
      accessibilityState={{ checked: props.on }}
      disabled={props.readOnly}
      onPress={() => {
        props.onChange(!props.on);
      }}
      style={styles.row}
    >
      <View style={{ flex: 1, minWidth: 0 }}>
        <T size={15.5} weight={500} line={1.35}>
          {ow('qdShopSwitch')}
        </T>
        <T size={13} color={color.onSurfaceVariant} line={1.4}>
          {ow('qdShopSwitchSub')}
        </T>
      </View>
      <View style={[styles.track, props.on ? styles.trackOn : null]}>
        <View style={[styles.thumb, props.on ? styles.thumbOn : null]} />
      </View>
    </Pressable>
  );
}

/** QD-10: the date sheet -- the month's days (the week starts on Saturday), the time, removing the time, ঠিক আছে. */
export function WhenSheet(props: {
  open: boolean;
  title: string;
  value: string | null;
  /** The time a day picked with no time takes: 12:00 am for a start, 11:59 pm for an end (OD-1). */
  defaultTime: string;
  clearLabel: string;
  onClose: () => void;
  onDone: (iso: string | null) => void;
  /** The preview build opens on the sketch's own day. */
  today?: Date;
}): React.JSX.Element {
  const now = props.today ?? new Date();
  const [month, setMonth] = useState({ year: 0, month: 0 });
  const [day, setDay] = useState<number | null>(null);
  const [time, setTime] = useState(props.defaultTime);
  const [wasOpen, setWasOpen] = useState(false);
  if (props.open !== wasOpen) {
    setWasOpen(props.open);
    if (props.open) {
      const at = partsOf(props.value ?? new Date(now.getTime()).toISOString());
      setMonth({ year: at.year, month: at.month });
      setDay(props.value ? at.day : null);
      setTime(props.value ? at.time : props.defaultTime);
    }
  }
  const en = currentLanguage() === 'en';
  const first = new Date(Date.UTC(month.year, month.month, 1));
  // Saturday first: JavaScript's Sunday is 0, Saturday 6.
  const lead = (first.getUTCDay() + 1) % 7;
  const days = Math.round((Date.UTC(month.year, month.month + 1, 1) - first.getTime()) / DAY);
  const today = partsOf(now.toISOString());
  const past = (d: number) =>
    Date.UTC(month.year, month.month, d) < Date.UTC(today.year, today.month, today.day);
  // The sketch rings today (its 15 December), the picked day filled over it.
  const isToday = (d: number) =>
    month.year === today.year && month.month === today.month && d === today.day;
  // The phone's own clock, opened on the time the field shows; a time it sets replaces it.
  const openClock = () => {
    const [hour = 0, minute = 0] = time.split(':').map(Number);
    const at = new Date();
    at.setHours(hour, minute, 0, 0);
    DateTimePickerAndroid.open({
      value: at,
      mode: 'time',
      is24Hour: false,
      onChange: (event, picked) => {
        if (event.type !== 'set' || !picked) return;
        const pad = (n: number) => String(n).padStart(2, '0');
        setTime(`${pad(picked.getHours())}:${pad(picked.getMinutes())}`);
      },
    });
  };
  const cells = [
    ...Array.from({ length: lead }, () => 0),
    ...Array.from({ length: days }, (_, i) => i + 1),
  ];
  const step = (by: number) => {
    const next = new Date(Date.UTC(month.year, month.month + by, 1));
    setMonth({ year: next.getUTCFullYear(), month: next.getUTCMonth() });
    setDay(null);
  };
  return (
    <Sheet open={props.open} onClose={props.onClose} title={props.title}>
      <View style={styles.monthRow}>
        <T size={15.5} weight={700} style={{ flex: 1 }}>
          {`${(en ? MONTHS_EN : MONTHS)[month.month] ?? ''} ${String(month.year)}`}
        </T>
        <Pressable
          accessibilityRole="button"
          onPress={() => {
            step(-1);
          }}
          style={styles.nav}
        >
          <Icon name="back" size={20} color={color.onSurface} />
        </Pressable>
        <Pressable
          accessibilityRole="button"
          onPress={() => {
            step(1);
          }}
          style={[styles.nav, { transform: [{ scaleX: -1 }] }]}
        >
          <Icon name="back" size={20} color={color.onSurface} />
        </Pressable>
      </View>
      <View style={styles.grid}>
        {(en ? WEEK_EN : WEEK).map((name) => (
          <View key={name} style={styles.cell}>
            <T size={12} color="#3a4644">
              {name}
            </T>
          </View>
        ))}
        {cells.map((d, at) =>
          d === 0 ? (
            <View key={`b${String(at)}`} style={styles.cell} />
          ) : (
            <Pressable
              key={d}
              accessibilityRole="button"
              disabled={past(d)}
              onPress={() => {
                setDay(d);
              }}
              style={[
                styles.cell,
                styles.day,
                d === day ? styles.dayOn : isToday(d) ? styles.dayToday : null,
              ]}
            >
              <T
                size={14}
                weight={d === day || isToday(d) ? 700 : 400}
                color={
                  d === day
                    ? '#fff'
                    : isToday(d)
                      ? color.primary
                      : past(d)
                        ? '#a9b4b2'
                        : color.onSurface
                }
              >
                {String(d)}
              </T>
            </Pressable>
          ),
        )}
      </View>
      <View style={styles.timeRow}>
        <Field
          label={ow('qdTime')}
          value={timeText(time, en)}
          onPress={openClock}
          noMark
          style={{ flex: 1, margin: 0 }}
        />
        {props.value ? (
          <Pressable
            accessibilityRole="button"
            onPress={() => {
              props.onDone(null);
            }}
          >
            <T size={14} weight={600} color="#b3261e">
              {props.clearLabel}
            </T>
          </Pressable>
        ) : null}
      </View>
      <View style={{ paddingHorizontal: 16, paddingTop: 8 }}>
        <Btn
          label={ow('ok')}
          disabled={day === null || !/^\d{2}:\d{2}$/.test(time)}
          onPress={() => {
            if (day !== null) props.onDone(isoAt(month.year, month.month, day, time));
          }}
        />
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 20,
    paddingVertical: 10,
  },
  track: {
    width: 52,
    height: 32,
    borderRadius: 16,
    borderWidth: 2,
    borderColor: '#6a7875',
    backgroundColor: '#dbe4e1',
    justifyContent: 'center',
  },
  trackOn: { backgroundColor: '#006b63', borderColor: '#006b63' },
  thumb: { width: 16, height: 16, borderRadius: 8, backgroundColor: '#6a7875', marginLeft: 6 },
  thumbOn: { width: 24, height: 24, borderRadius: 12, backgroundColor: '#fff', marginLeft: 22 },
  monthRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingLeft: 20,
    paddingRight: 12,
    paddingBottom: 6,
  },
  nav: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', paddingHorizontal: 14 },
  cell: {
    width: `${String(100 / 7)}%`,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
  },
  day: { borderRadius: 18 },
  dayOn: { backgroundColor: '#006b63' },
  dayToday: { borderWidth: 1.5, borderColor: '#006b63' },
  timeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 16,
    paddingTop: 10,
  },
});

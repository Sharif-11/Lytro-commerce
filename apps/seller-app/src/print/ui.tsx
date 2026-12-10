import { Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { Icon, T, styles as kit } from '../hub/ui/kit';
import { color } from '../ui/theme';
import { PAPER_SIZES, type Paper } from './paper';
import { pw, type PrintWordKey } from './words';

/** A paper's name and line on C-55 (the sketch's opt titles, digits in Latin). */
export const PAPER_WORDS: Record<Paper, [PrintWordKey, PrintWordKey]> = {
  '23': ['paper23', 'paper23D'],
  '33': ['paper33', 'paper33D'],
  roll58: ['paperRoll58', 'paperRoll58D'],
  roll80: ['paperRoll80', 'paperRoll80D'],
};

/** The width a label is shown at (C-23's 3 × 3 at 252dp, C-57's 58 mm roll at 170dp; the rest to scale). */
export function previewWidth(paper: Paper): number {
  if (paper === 'roll58') return 170;
  if (paper === 'roll80') return 252;
  return (252 / 3) * PAPER_SIZES[paper].inches.wide;
}

/**
 * C-23, C-57: the printer card. A sticker printer (C-23) sits on a rounded tile with "ব্লুটুথে কানেক্টেড" and its green
 * dot; a roll printer (C-57) on a round one, its roll named ("রোল 58 mm · কানেক্টেড"). With none yet, the card says so
 * and offers যোগ করুন.
 */
export function PrinterCard(props: {
  name: string | null;
  paper: Paper;
  /** Bluetooth off: the line says so and the button turns it on. */
  off: boolean;
  onChange: () => void;
  onTurnOn: () => void;
}): React.JSX.Element {
  const roll = PAPER_SIZES[props.paper].kind === 'roll';
  const action = props.name === null ? pw('add') : props.off ? pw('turnOn') : pw('change');
  return (
    <View style={styles.card}>
      <View style={[styles.tile, roll ? { borderRadius: 20 } : null]}>
        <Icon name="print" size={20} color={color.onSecondaryContainer} />
      </View>
      <View style={{ flex: 1, minWidth: 0 }}>
        <T size={14.5} weight={600} clip>
          {props.name ?? pw('noPrinter')}
        </T>
        {props.name === null ? (
          <T size={12.5} color={color.onSurfaceVariant} line={1.45}>
            {pw('noPrinterLine')}
          </T>
        ) : props.off ? (
          <T size={12.5} color={color.error} clip>
            {pw('bluetoothOff')}
          </T>
        ) : roll ? (
          <T size={12.5} color="#14521a" clip>
            {pw('rollConnected', { mm: props.paper === 'roll58' ? 58 : 80 })}
          </T>
        ) : (
          <View style={styles.status}>
            <View style={styles.dot} />
            <T size={12.5} color="#14521a" clip>
              {pw('connected')}
            </T>
          </View>
        )}
      </View>
      <Pressable
        accessibilityRole="button"
        onPress={props.name !== null && props.off ? props.onTurnOn : props.onChange}
        hitSlop={6}
        style={styles.tbtn}
      >
        <T size={14} weight={600} color={color.primary} clip>
          {action}
        </T>
      </Pressable>
    </View>
  );
}

/** The sketch's `opt()` (C-55): a radio row at 15/600 with its 12.5 line, teal-edged when chosen. */
export function PaperChoice(props: {
  on: boolean;
  title: string;
  sub: string;
  onPress: () => void;
}): React.JSX.Element {
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityState={{ checked: props.on }}
      onPress={props.onPress}
      style={[kit.choice, props.on ? kit.choiceOn : null]}
    >
      <View style={[kit.radio, props.on ? kit.radioOn : null]} />
      <View style={{ flex: 1 }}>
        <T size={15} weight={600} clip>
          {props.title}
        </T>
        <T size={12.5} color={color.onSurfaceVariant} line={1.4} clip>
          {props.sub}
        </T>
      </View>
    </Pressable>
  );
}

/** A label on screen as the sketch shows it: on white, its corners a little round, lifted by a soft shadow. */
export function LabelFrame(props: {
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
}): React.JSX.Element {
  return <View style={[styles.frame, props.style]}>{props.children}</View>;
}

/** C-24's snackbar: the tick, "Nটি লেবেল প্রিন্ট হয়েছে" and আবার. */
export function PrintedSnack(props: {
  text: string;
  action: string;
  onAction: () => void;
  bottom: number;
}): React.JSX.Element {
  return (
    <View style={[styles.snack, { bottom: props.bottom }]}>
      <Icon name="check" size={20} color="#86d6cc" />
      <T size={14} color="#eef3f2" line={22 / 14} style={{ flex: 1, marginLeft: 6 }} clip>
        {props.text}
      </T>
      <Pressable accessibilityRole="button" onPress={props.onAction} hitSlop={8}>
        <T size={14} weight={600} color="#86d6cc" style={{ paddingHorizontal: 10 }} clip>
          {props.action}
        </T>
      </Pressable>
    </View>
  );
}

export const styles = StyleSheet.create({
  card: {
    marginHorizontal: 16,
    paddingVertical: 10,
    paddingHorizontal: 14,
    borderRadius: 16,
    backgroundColor: color.surfaceLow,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  tile: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: color.secondaryContainer,
    alignItems: 'center',
    justifyContent: 'center',
  },
  status: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  dot: { width: 7, height: 7, borderRadius: 3.5, backgroundColor: '#2e8b57' },
  tbtn: { paddingVertical: 8, paddingHorizontal: 10 },
  frame: {
    backgroundColor: '#fff',
    borderRadius: 6,
    overflow: 'hidden',
    elevation: 6,
    shadowColor: '#000',
    shadowOpacity: 0.16,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 4 },
  },
  snack: {
    position: 'absolute',
    left: 16,
    right: 16,
    paddingTop: 12,
    paddingBottom: 12,
    paddingLeft: 16,
    paddingRight: 8,
    borderRadius: 8,
    backgroundColor: '#2b3231',
    flexDirection: 'row',
    alignItems: 'center',
    elevation: 8,
    zIndex: 33,
  },
});

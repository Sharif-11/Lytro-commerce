import { Modal, Pressable, StyleSheet, View } from 'react-native';
import { color } from '../../ui/theme';
import { Icon, T } from './kit';

/**
 * The sketch's `dlgOn`: a dialog over a scrim, 24dp from the sides, its title, its words and its buttons one under the
 * other (C-48, C-58, C-59, C-64…C-66). Back closes it.
 */
export function Dialog(props: {
  open: boolean;
  onClose: () => void;
  title: string;
  children?: React.ReactNode;
  buttons: React.ReactNode;
}): React.JSX.Element {
  return (
    <Modal
      visible={props.open}
      transparent
      animationType="fade"
      onRequestClose={props.onClose}
      statusBarTranslucent
    >
      <View style={styles.center}>
        <Pressable style={styles.scrim} onPress={props.onClose} accessibilityLabel="close" />
        <View style={styles.card}>
          <T size={20} weight={700} line={1.35}>
            {props.title}
          </T>
          {props.children ? <View style={{ marginTop: 10 }}>{props.children}</View> : null}
          <View style={styles.buttons}>{props.buttons}</View>
        </View>
      </View>
    </Modal>
  );
}

/** A dialog's words, as the sketch writes them (14.5, #3a4644, line 1.55). */
export function DialogText(props: { children: React.ReactNode }): React.JSX.Element {
  return (
    <T size={14.5} color={color.onSurfaceVariant} line={1.55}>
      {props.children}
    </T>
  );
}

/** The sketch's `cbx`: a 20dp tick box, teal and ticked when on. */
export function CheckBox(props: { on: boolean }): React.JSX.Element {
  return (
    <View style={[styles.box, props.on ? styles.boxOn : null]}>
      {props.on ? <Icon name="check" size={16} color="#fff" /> : null}
    </View>
  );
}

/** The sketch's `segs`: a two- or three-way switch, the chosen one tonal with its tick. */
export function Segments<K extends string>(props: {
  options: readonly { key: K; label: string }[];
  value: K;
  onChange: (key: K) => void;
}): React.JSX.Element {
  return (
    <View style={styles.segs}>
      {props.options.map((option) => {
        const on = option.key === props.value;
        return (
          <Pressable
            key={option.key}
            accessibilityRole="radio"
            accessibilityState={{ checked: on }}
            onPress={() => {
              props.onChange(option.key);
            }}
            style={[styles.seg, on ? styles.segOn : null]}
          >
            <T size={14} weight={600} color={on ? color.onSecondaryContainer : color.onSurface}>
              {on ? `✓ ${option.label}` : option.label}
            </T>
          </Pressable>
        );
      })}
    </View>
  );
}

/** The sketch's `.tbtn`: a teal text button. */
export function TextButton(props: {
  label: string;
  onPress: () => void;
  icon?: string;
  style?: object;
}): React.JSX.Element {
  return (
    <Pressable
      accessibilityRole="button"
      hitSlop={6}
      onPress={props.onPress}
      style={[styles.tbtn, props.style]}
    >
      {props.icon ? <Icon name={props.icon} size={16} color={color.primary} /> : null}
      {/* One line, kept whole: Android dropped the last word of F-14's "শপের নাম ব্যবহার করুন" (T's clip). */}
      <T size={14} weight={600} color={color.primary} clip>
        {props.label}
      </T>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, justifyContent: 'center' },
  scrim: { ...StyleSheet.absoluteFill, backgroundColor: 'rgba(4,20,19,0.42)' },
  card: {
    marginHorizontal: 24,
    backgroundColor: '#f4fbf9',
    borderRadius: 28,
    paddingTop: 24,
    paddingHorizontal: 22,
    paddingBottom: 14,
    elevation: 12,
  },
  buttons: { marginTop: 18, gap: 4 },
  box: {
    width: 20,
    height: 20,
    borderRadius: 4,
    borderWidth: 2,
    borderColor: color.outline,
    alignItems: 'center',
    justifyContent: 'center',
  },
  boxOn: { backgroundColor: color.primary, borderWidth: 0 },
  segs: {
    flexDirection: 'row',
    marginHorizontal: 16,
    marginBottom: 14,
    borderWidth: 1,
    borderColor: color.outline,
    borderRadius: 20,
    overflow: 'hidden',
  },
  seg: { flex: 1, alignItems: 'center', paddingVertical: 9 },
  segOn: { backgroundColor: color.secondaryContainer },
  tbtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingVertical: 8,
    paddingHorizontal: 10,
    alignSelf: 'flex-start',
  },
});

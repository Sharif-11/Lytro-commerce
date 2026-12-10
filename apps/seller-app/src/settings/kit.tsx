import { NavigationContext } from '@react-navigation/native';
import { useContext } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { FootBar } from '../billing/ui';
import { AppBar, Icon, SaveScope, T, useSaveScope, type IconName } from '../hub/ui/kit';
import { color } from '../ui/theme';

export { FootBar } from '../billing/ui';
export { Switch } from '../catalogue/ui';

/**
 * E1's pieces for the menu and the settings (F-01…F-38), from the sketch's own helpers (docs/brand/lytro-seller-app-v2.html:
 * setRow, grp, swRow, tagS, efab and the muted lead under a page's bar). One dp is one CSS px there.
 */

/**
 * The sketch's `menuPage(title, body, foot)`: the 64dp bar with back, the page scrolling under it, and either a foot
 * bar (`footBar`) or an extended FAB (`efab(label, 40)`). Outside a navigator (the preview build) back goes nowhere.
 * `bare` leaves the scrolling to the page (a list of its own).
 */
export function Page(props: {
  title: string;
  sub?: React.ReactNode;
  children: React.ReactNode;
  foot?: React.ReactNode;
  fab?: React.ReactNode;
  /** Drawn over everything else: the page's sheets and dialogs. */
  over?: React.ReactNode;
  onBack?: () => void;
  actions?: { icon: IconName; label: string; onPress: () => void }[];
  bare?: boolean;
}): React.JSX.Element {
  const navigation = useContext(NavigationContext);
  const insets = useSafeAreaInsets();
  const scope = useSaveScope();
  const room = props.foot ? 96 : props.fab ? 96 : 24;
  return (
    <SaveScope.Provider value={scope}>
      <View style={styles.page}>
        <AppBar
          title={props.title}
          {...(props.sub !== undefined ? { sub: props.sub } : {})}
          onBack={props.onBack ?? (() => navigation?.goBack())}
          {...(props.actions ? { actions: props.actions } : {})}
        />
        {props.bare ? (
          props.children
        ) : (
          <ScrollView
            contentContainerStyle={{ paddingBottom: room + insets.bottom }}
            keyboardShouldPersistTaps="handled"
          >
            {props.children}
          </ScrollView>
        )}
        {props.foot ? <FootBar>{props.foot}</FootBar> : null}
        {props.fab}
        {props.over}
      </View>
    </SaveScope.Provider>
  );
}

/** The sketch's `.lead`: a 40dp round tile with its icon (setRow's is surface-low with a teal icon). */
export function LeadTile(props: {
  icon?: string;
  bg?: string;
  fg?: string;
  /** A letter or a mark in place of an icon (the team's initial). */
  children?: React.ReactNode;
}): React.JSX.Element {
  return (
    <View style={[styles.lead, { backgroundColor: props.bg ?? color.surfaceLow }]}>
      {props.children ??
        (props.icon ? (
          <Icon name={props.icon} size={20} color={props.fg ?? color.primary} />
        ) : null)}
    </View>
  );
}

/**
 * The sketch's `setRow`: the lead tile, the title (15) and its line, and the chevron or what sits on the right. `lead`
 * may be a node of its own (Facebook's mark).
 */
export function SetRow(props: {
  icon: string | React.ReactNode;
  title: string;
  sub?: React.ReactNode;
  right?: React.ReactNode;
  /** No chevron and nothing else on the right (the menu's লগআউট). */
  bare?: boolean;
  red?: boolean;
  onPress?: () => void;
}): React.JSX.Element {
  const lead =
    typeof props.icon === 'string' ? (
      <LeadTile icon={props.icon} {...(props.red ? { fg: color.error } : {})} />
    ) : (
      <LeadTile>{props.icon}</LeadTile>
    );
  const body = (
    <>
      {lead}
      <View style={styles.tx}>
        <T size={15} weight={500} line={1.35} {...(props.red ? { color: color.error } : {})}>
          {props.title}
        </T>
        {props.sub !== undefined && props.sub !== '' ? (
          <T size={13} color={color.onSurfaceVariant} line={1.4}>
            {props.sub}
          </T>
        ) : null}
      </View>
      {props.right ??
        (props.bare ? null : <Icon name="chev" size={20} color={color.onSurfaceVariant} />)}
    </>
  );
  return props.onPress ? (
    <Pressable
      accessibilityRole="button"
      onPress={props.onPress}
      android_ripple={{ color: 'rgba(22,29,28,0.08)' }}
      style={styles.setRow}
    >
      {body}
    </Pressable>
  ) : (
    <View style={styles.setRow}>{body}</View>
  );
}

/** The sketch's `grp`: a group's small heading over its rows. */
export function Group(props: { title: string; style?: StyleProp<ViewStyle> }): React.JSX.Element {
  return (
    <View style={[styles.group, props.style]}>
      <T size={13} weight={700} color={color.onSurfaceVariant}>
        {props.title}
      </T>
    </View>
  );
}

/** A section's bigger heading inside a page (F-12's কাস্টমারকে / আপনাকে: 16, 700). */
export function Heading(props: { title: string; style?: StyleProp<ViewStyle> }): React.JSX.Element {
  return (
    <View style={[styles.heading, props.style]}>
      <T size={16} weight={700}>
        {props.title}
      </T>
    </View>
  );
}

/** The muted line under a page's bar (13.5, the page's lead): `padding: 0 20px 8px` unless told otherwise. */
export function Lead(props: {
  children: React.ReactNode;
  size?: number;
  line?: number;
  bottom?: number;
  /** The right padding where a line must wrap where the sketch's does (20 unless told otherwise). */
  right?: number;
}): React.JSX.Element {
  return (
    <View
      style={[
        styles.leadLine,
        { paddingBottom: props.bottom ?? 8 },
        props.right === undefined ? null : { paddingRight: props.right },
      ]}
    >
      <T size={props.size ?? 13.5} color={color.onSurfaceVariant} line={props.line ?? 1.45}>
        {props.children}
      </T>
    </View>
  );
}

/** The sketch's `swRow`: a title, its line and the switch (`msw`), 20dp from the sides. */
export function SwitchRow(props: {
  title: string;
  sub?: React.ReactNode;
  on: boolean;
  onChange: (on: boolean) => void;
  disabled?: boolean;
}): React.JSX.Element {
  return (
    <Pressable
      accessibilityRole="switch"
      accessibilityLabel={props.title}
      accessibilityState={{ checked: props.on, disabled: props.disabled === true }}
      disabled={props.disabled}
      onPress={() => {
        props.onChange(!props.on);
      }}
      style={[styles.swRow, props.disabled ? { opacity: 0.45 } : null]}
    >
      <View style={styles.tx}>
        <T size={15} weight={500} line={1.35}>
          {props.title}
        </T>
        {props.sub !== undefined && props.sub !== '' ? (
          <T size={13} color={color.onSurfaceVariant} line={1.4}>
            {props.sub}
          </T>
        ) : null}
      </View>
      <View
        style={[styles.switch, props.on ? styles.switchOn : styles.switchOff]}
        pointerEvents="none"
      >
        <View style={props.on ? styles.knobOn : styles.knobOff} />
      </View>
    </Pressable>
  );
}

/** The sketch's `tagS`: a `.st` chip in the colours given (green by default: চালু, অ্যাক্টিভ, কানেক্টেড). */
export function Tag(props: { label: string; bg?: string; fg?: string }): React.JSX.Element {
  return (
    <View style={[styles.tag, { backgroundColor: props.bg ?? '#dcf2dc' }]}>
      <T size={12} weight={600} color={props.fg ?? '#14521a'} line={1.2} clip>
        {props.label}
      </T>
    </View>
  );
}

/** The sketch's `efab(label, 40)` on a page: amber, 20dp over Android's gesture bar. */
export function EFab(props: {
  label: string;
  icon?: string;
  onPress: () => void;
  disabled?: boolean;
}): React.JSX.Element {
  const insets = useSafeAreaInsets();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: props.disabled === true }}
      disabled={props.disabled}
      onPress={props.onPress}
      style={[
        styles.fab,
        { bottom: 20 + insets.bottom },
        props.disabled ? { opacity: 0.45 } : null,
      ]}
    >
      <Icon name={props.icon ?? 'add'} color={color.onAccent} />
      <T size={15} weight={600} color={color.onAccent} clip>
        {props.label}
      </T>
    </Pressable>
  );
}

/** A card (`.card`): white, 16dp corners, 16dp from the sides. */
export function Card(props: {
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  onPress?: () => void;
}): React.JSX.Element {
  return props.onPress ? (
    <Pressable
      accessibilityRole="button"
      onPress={props.onPress}
      android_ripple={{ color: 'rgba(22,29,28,0.08)' }}
      style={[styles.card, props.style]}
    >
      {props.children}
    </Pressable>
  ) : (
    <View style={[styles.card, props.style]}>{props.children}</View>
  );
}

/** The sketch's `.divider` between rows, 16dp in from the sides. */
export function Divider(): React.JSX.Element {
  return <View style={styles.divider} />;
}

export const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: color.surface },
  lead: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  tx: { flex: 1, minWidth: 0 },
  setRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingVertical: 9,
    paddingHorizontal: 16,
    minHeight: 56,
  },
  group: { paddingTop: 14, paddingHorizontal: 20, paddingBottom: 4 },
  heading: { paddingTop: 12, paddingHorizontal: 16, paddingBottom: 2 },
  leadLine: { paddingHorizontal: 20 },
  swRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingVertical: 9,
    paddingHorizontal: 20,
    minHeight: 56,
  },
  switch: { width: 52, height: 32, borderRadius: 16, justifyContent: 'center', flexShrink: 0 },
  switchOn: { backgroundColor: color.primary, alignItems: 'flex-end', paddingRight: 4 },
  switchOff: {
    backgroundColor: color.surfaceContainer,
    borderWidth: 2,
    borderColor: color.outline,
    alignItems: 'flex-start',
    paddingLeft: 6,
  },
  knobOn: { width: 24, height: 24, borderRadius: 12, backgroundColor: '#fff' },
  knobOff: { width: 16, height: 16, borderRadius: 8, backgroundColor: color.outline },
  tag: {
    flexShrink: 0,
    height: 24,
    paddingHorizontal: 9,
    borderRadius: 12,
    justifyContent: 'center',
    alignSelf: 'center',
  },
  fab: {
    position: 'absolute',
    right: 16,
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
  card: { marginHorizontal: 16, backgroundColor: color.surfaceLowest, borderRadius: 16 },
  divider: { height: 1, backgroundColor: color.outlineVariant, marginHorizontal: 16 },
});

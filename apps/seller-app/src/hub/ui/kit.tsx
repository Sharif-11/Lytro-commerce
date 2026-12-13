import { FontAwesome, MaterialCommunityIcons, MaterialIcons } from '@expo/vector-icons';
import { NavigationContext } from '@react-navigation/native';
import { StatusBar } from 'expo-status-bar';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  ActivityIndicator,
  Animated,
  Image,
  KeyboardAvoidingView,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  type StyleProp,
  type TextStyle,
  type ViewStyle,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useNet } from '../../lib/net';
import { NetBar } from '../../ui/net-bar';
import { BrandLogo } from '../../ui/brand-logos';
import { color, font, typeStyle } from '../../ui/theme';
import type { Tone } from '../rules';

/** The sketch's icon names (its `P` paths), drawn with Material's own glyphs. */
const GLYPH = {
  add: 'add',
  camera: 'photo-camera',
  box: 'inventory-2',
  wallet: 'account-balance-wallet',
  search: 'search',
  chat: 'chat',
  bell: 'notifications',
  tune: 'tune',
  check: 'check',
  truck: 'local-shipping',
  pay: 'payments',
  call: 'call',
  // The sketch's own `info` and `warn` are Material's filled marks (C-29b, C-72: the polish).
  info: 'info',
  /** C2: the sketch's filled info mark (D-20's note). */
  infoFilled: 'info',
  back: 'arrow-back',
  print: 'print',
  more: 'more-vert',
  pin: 'place',
  shield: 'verified-user',
  chev: 'chevron-right',
  edit: 'edit',
  lock: 'lock',
  close: 'close',
  person: 'person-outline',
  clock: 'schedule',
  cal: 'event',
  share: 'share',
  refresh: 'refresh',
  copy: 'content-copy',
  warn: 'warning',
  cloudoff: 'cloud-off',
  sms: 'sms',
  orders: 'receipt-long',
  play: 'play-circle-filled',
  minus: 'remove',
  link: 'link',
  send: 'send',
  web: 'open-in-new',
  group: 'group',
  event: 'event',
  payments: 'payments',
  warning: 'warning-amber',
  'inventory-2': 'inventory-2',
  'local-shipping': 'local-shipping',
  schedule: 'schedule',
  whatsapp: 'chat',
  // PR F: the suspended shop's sign-out, a notice's megaphone.
  logout: 'logout',
  campaign: 'campaign',
  // PR C: the camera (D-06), the photos and the product's menu (D-05).
  image: 'image',
  gallery: 'photo-library',
  flip: 'switch-camera',
  flashOn: 'flash-on',
  flashOff: 'flash-off',
  layers: 'layers',
  delete: 'delete-outline',
  unarchive: 'unarchive',
  // E1: the menu's and the settings' rows (the sketch's receipt, flash, spark, apps, download, cash, expand).
  receipt: 'receipt',
  flash: 'flash-on',
  spark: 'auto-awesome',
  apps: 'apps',
  download: 'file-download',
  cash: 'attach-money',
  expand: 'expand-more',
  store: 'store',
} as const;
export type IconName = keyof typeof GLYPH;

/** The brands' own colours, and their one-colour forms for a coloured button. */
const BRAND_GLYPH: Record<
  string,
  { colour: string; glyph: (size: number, tint: string) => React.JSX.Element }
> = {
  whatsapp: {
    colour: '#25D366',
    glyph: (size, tint) => <FontAwesome name="whatsapp" size={size} color={tint} />,
  },
  facebook: {
    colour: '#0866FF',
    glyph: (size, tint) => <MaterialCommunityIcons name="facebook" size={size} color={tint} />,
  },
  messenger: {
    colour: '#0866FF',
    glyph: (size, tint) => (
      <MaterialCommunityIcons name="facebook-messenger" size={size} color={tint} />
    ),
  },
};

/** `name`: one of the sketch's names (IconName), or Material's own. */
export function Icon(props: { name: string; size?: number; color?: string }): React.JSX.Element {
  // The owner's fixes (item 19): WhatsApp, Messenger and Facebook in their own colours are their original marks (the
  // app's one brand lookup); asked in another colour (white on a WhatsApp-green button), the brand's one-colour form.
  const brand = BRAND_GLYPH[props.name];
  if (brand) {
    if (props.color === undefined || props.color.toLowerCase() === brand.colour.toLowerCase())
      return <BrandLogo brand={props.name} height={props.size ?? 24} />;
    return brand.glyph(props.size ?? 24, props.color);
  }
  const glyph = (GLYPH as Record<string, string>)[props.name] ?? props.name;
  return (
    <MaterialIcons
      name={glyph as React.ComponentProps<typeof MaterialIcons>['name']}
      size={props.size ?? 24}
      color={props.color ?? color.onSurfaceVariant}
    />
  );
}

/** The `.num` digits and every other line: the sketch's sizes, weights and colours. */
export function T(props: {
  size?: number;
  weight?: 400 | 500 | 600 | 700;
  color?: string;
  line?: number;
  style?: StyleProp<TextStyle>;
  lines?: number;
  /**
   * One line at its whole width, cut at its edge rather than ended with "…". Android lays a label out a pixel narrower
   * than it measured it, and the last word ("কনফার্ম বাকি"'s বাকি) breaks onto a line that isn't shown: a trailing space
   * is measured but hangs past the line's end, so the words keep that pixel. A whole space: a hair space (HANG) was
   * too little for F-15's "সবসময় চালু", which lost চালু (the polish), though C-15's pill is 3dp wider for it.
   */
  clip?: boolean;
  /** One line that shrinks (to 70%) rather than be cut: Home's sales amount beside the plan pill. */
  fit?: boolean;
  children: React.ReactNode;
}): React.JSX.Element {
  const family =
    props.weight === 700
      ? font.bold
      : props.weight === 600
        ? font.semibold
        : props.weight === 500
          ? font.medium
          : font.regular;
  return (
    <Text
      textBreakStrategy="simple"
      numberOfLines={props.clip || props.fit ? 1 : props.lines}
      {...(props.clip ? { ellipsizeMode: 'clip' as const } : {})}
      {...(props.fit ? { adjustsFontSizeToFit: true, minimumFontScale: 0.7 } : {})}
      style={[
        typeStyle(props.size ?? 14, family, props.line ?? 1.45),
        props.color ? { color: props.color } : null,
        props.style,
      ]}
    >
      {withTaka(
        // Every one-line text keeps clip's trailing space, not only clipped ones: Android lays a single line out a pixel
        // narrower than it measured it, so without the space the last Bangla word ends in "…" (the owner's phone,
        // 2026-12-11: "আগের ..." for আগের ধাপ, "কাস্টমা" for কাস্টমার).
        (props.clip || props.lines === 1) && typeof props.children === 'string'
          ? `${props.children} `
          : props.children,
        props.weight,
      )}
    </Text>
  );
}

/**
 * The sketch draws amounts in `.num` (Roboto, then the phone's own sans-serif), so ৳ comes from the system's Bangla
 * font, not Hind Siliguri: drawn here the same way, at the line's weight.
 */
function withTaka(
  children: React.ReactNode,
  weight: 400 | 500 | 600 | 700 | undefined,
): React.ReactNode {
  if (typeof children !== 'string' || !children.includes('৳')) return children;
  const bold = weight === 700 ? '700' : weight === 600 ? '600' : weight === 500 ? '500' : '400';
  return children.split(/(৳)/).map((part, index) =>
    part === '৳' ? (
      <Text key={index} style={{ fontFamily: 'sans-serif', fontWeight: bold }}>
        ৳
      </Text>
    ) : (
      part
    ),
  );
}

/** The status bar's icons for the screen in front: light over the teal header, dark elsewhere. */
export function Bar(props: { light?: boolean }): React.JSX.Element | null {
  // Outside a navigator (the preview build's screens) the screen is always in front.
  const navigation = useContext(NavigationContext);
  const [focused, setFocused] = useState(() => navigation?.isFocused() ?? true);
  useEffect(() => {
    if (!navigation) return undefined;
    const shown = navigation.addListener('focus', () => {
      setFocused(true);
    });
    const hidden = navigation.addListener('blur', () => {
      setFocused(false);
    });
    return () => {
      shown();
      hidden();
    };
  }, [navigation]);
  return focused ? <StatusBar style={props.light ? 'light' : 'dark'} /> : null;
}

/**
 * The sketch's `hdr()`: the teal gradient at 155°, with the two soft circles (white top right, amber bottom left at
 * 12%), from the top of the screen under the status bar.
 */
export function TealHeader(props: {
  height: number;
  /**
   * C-11c (the owner 2026-12-12): the teal follows the page's scroll, `by` dp shorter once the page has moved that far,
   * so no teal is left behind cards that scrolled away; the content at its top stays put.
   */
  shrink?: { scrollY: Animated.Value; by: number };
  children: React.ReactNode;
}): React.JSX.Element {
  const insets = useSafeAreaInsets();
  const height = props.height - 32 + insets.top;
  const shown = props.shrink
    ? Animated.subtract(
        height,
        props.shrink.scrollY.interpolate({
          inputRange: [0, props.shrink.by],
          outputRange: [0, props.shrink.by],
          extrapolate: 'clamp',
        }),
      )
    : height;
  return (
    <Animated.View style={[styles.header, { height: shown }]}>
      <View style={[styles.circleWhite]} />
      {/* The sketch's amber circle is centred on the header's bottom edge, wherever that edge is. */}
      <View style={[styles.circleAmber, { bottom: -90 }]} />
      {/* Under the status bar: the header's own content, its absolute parts placed from here as the sketch's are. */}
      <View style={{ marginTop: insets.top, flex: 1 }}>{props.children}</View>
      <Bar light />
    </Animated.View>
  );
}

/** The sketch's `.tab`: a 64dp app bar with back, the title and its actions; no internet's bar under it (C-94). */
export function AppBar(props: {
  title: string;
  sub?: React.ReactNode;
  onBack?: () => void;
  actions?: { icon: IconName; label: string; onPress: () => void }[];
  style?: StyleProp<ViewStyle>;
}): React.JSX.Element {
  const insets = useSafeAreaInsets();
  return (
    <View style={[{ paddingTop: insets.top, backgroundColor: color.surface }, props.style]}>
      <Bar />
      <View style={[styles.appBar, { paddingLeft: props.onBack ? 4 : 16 }]}>
        {props.onBack ? (
          <IconButton icon="back" label="back" onPress={props.onBack} tint={color.onSurface} />
        ) : null}
        <View style={{ flex: 1 }}>
          <T size={20} weight={500} line={1.4} lines={1}>
            {props.title}
          </T>
          {props.sub ? (
            <T size={12.5} weight={500} color={color.onSurfaceVariant} line={1.3}>
              {props.sub}
            </T>
          ) : null}
        </View>
        {props.actions?.map((action) => (
          <IconButton
            key={action.icon}
            icon={action.icon}
            label={action.label}
            onPress={action.onPress}
          />
        ))}
      </View>
      <NetBar />
    </View>
  );
}

/** The sketch's `.ibtn`: a 48dp round touch target, with a dot or a count. */
export function IconButton(props: {
  icon: IconName;
  label: string;
  onPress: () => void;
  tint?: string;
  badge?: number;
  dot?: boolean;
  style?: StyleProp<ViewStyle>;
  size?: number;
}): React.JSX.Element {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={props.label}
      onPress={props.onPress}
      android_ripple={{ color: 'rgba(22,29,28,0.12)', borderless: true, radius: 24 }}
      style={[styles.iconButton, props.style]}
    >
      <Icon
        name={props.icon}
        size={props.size ?? 24}
        color={props.tint ?? color.onSurfaceVariant}
      />
      {props.badge !== undefined && props.badge > 0 ? (
        <View style={styles.badge}>
          <Text style={styles.badgeText}>{props.badge > 99 ? '99+' : String(props.badge)}</Text>
        </View>
      ) : props.dot ? (
        <View style={styles.dot} />
      ) : null}
    </Pressable>
  );
}

/** The sketch's `.btn` family at its sizes: amber (the one main action), teal, outlined, tonal and text. */
export function Btn(props: {
  label: string;
  onPress: () => void;
  tone?: 'amber' | 'filled' | 'outline' | 'tonal' | 'text' | 'danger' | 'grey';
  icon?: IconName;
  small?: boolean;
  busy?: boolean;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
  textColor?: string;
  /** Drawn after the label (the credit coin and its number, item 16); the label then says the whole line aloud. */
  tail?: React.ReactNode;
  accessibilityLabel?: string;
}): React.JSX.Element {
  const tone = props.tone ?? 'amber';
  // C-97: in a sheet or page that saves, its main button waits while there is no internet; what's typed stays.
  const saving = useContext(SaveScope)?.saves === true;
  const { online } = useNet();
  const waits = saving && !online && (tone === 'amber' || tone === 'filled' || tone === 'danger');
  const off = props.disabled === true || props.busy === true || waits;
  const fg =
    props.textColor ??
    (tone === 'amber'
      ? color.onAccent
      : tone === 'filled' || tone === 'danger'
        ? color.onPrimary
        : tone === 'tonal'
          ? color.onSecondaryContainer
          : tone === 'grey'
            ? color.outline
            : color.primary);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: off, busy: props.busy === true }}
      {...(props.accessibilityLabel ? { accessibilityLabel: props.accessibilityLabel } : {})}
      disabled={off}
      onPress={props.onPress}
      android_ripple={{ color: 'rgba(16,32,31,0.12)' }}
      style={[
        styles.btn,
        props.small && styles.btnSmall,
        tone === 'amber' && { backgroundColor: color.accent },
        tone === 'filled' && { backgroundColor: color.primary },
        tone === 'danger' && { backgroundColor: color.error },
        tone === 'tonal' && { backgroundColor: color.secondaryContainer },
        tone === 'grey' && { backgroundColor: '#dce4e1' },
        tone === 'outline' && styles.btnOutline,
        off && styles.off,
        props.style,
      ]}
    >
      {props.busy ? (
        <ActivityIndicator color={fg} />
      ) : (
        <>
          {props.icon ? <Icon name={props.icon} size={props.small ? 16 : 20} color={fg} /> : null}
          <T size={props.small ? 13.5 : 15} weight={600} color={fg} clip>
            {props.label}
          </T>
          {props.tail ?? null}
        </>
      )}
    </Pressable>
  );
}

const TONES: Record<Tone, [string, string]> = {
  p: ['#ffefcc', '#5a3c00'],
  c: ['#d3f2ee', '#043f3a'],
  s: ['#dde8ff', '#0b3a7a'],
  d: ['#dcf2dc', '#14521a'],
  x: ['#ececec', '#3d3d3d'],
  h: ['#efe3ff', '#3a1f66'],
};

/** The sketch's `.st` chip, by tone. */
export function StatusChip(props: { tone: Tone | 'short'; label: string }): React.JSX.Element {
  const [bg, fg] = props.tone === 'short' ? ['#ffdad6', '#7a1a12'] : TONES[props.tone];
  return (
    <View style={[styles.st, { backgroundColor: bg }]}>
      <T size={12} weight={600} color={fg} line={1.2} clip>
        {props.label}
      </T>
    </View>
  );
}

/** The sketch's `.chip`: outlined, or tonal with a tick when on. */
export function Chip(props: {
  label: string;
  on?: boolean;
  onPress?: () => void;
  height?: number;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
}): React.JSX.Element {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: props.on === true, disabled: props.disabled === true }}
      disabled={props.disabled}
      onPress={props.onPress}
      style={[
        styles.chip,
        { height: props.height ?? 32 },
        props.on && styles.chipOn,
        props.disabled && styles.off,
        props.style,
      ]}
    >
      {props.on ? <Icon name="check" size={16} color={color.onSecondaryContainer} /> : null}
      <T
        size={13.5}
        weight={500}
        color={props.on ? color.onSecondaryContainer : color.onSurfaceVariant}
        lines={1}
      >
        {props.label}
      </T>
    </Pressable>
  );
}

/** A photo from the server (or the sketch's grey tile when there is none). */
export function Thumb(props: {
  uri: string | null | undefined;
  size: number;
  radius?: number;
}): React.JSX.Element {
  const box = { width: props.size, height: props.size, borderRadius: props.radius ?? 12 };
  return props.uri ? (
    <Image source={{ uri: props.uri }} style={[box, styles.thumb]} />
  ) : (
    <View style={[box, styles.thumb]} />
  );
}

/** The sketch's `nt()`: a calm, ok, error, marigold or blue note with its icon. */
export function Note(props: {
  kind?: 'info' | 'ok' | 'err' | 'calm' | 'blue' | 'grey';
  icon?: IconName;
  /** A note the sketch writes at 13 on its own line height (C-29's), not nt()'s 13.5 at 1.5. */
  small?: boolean;
  /**
   * A one-line note the sketch fits to the dp (F-09's RedX line): Android measures Hind Siliguri a few dp wider than
   * Chrome, so the words may run into the padding rather than wrap their last word.
   */
  fit?: boolean;
  children: React.ReactNode;
  sub?: React.ReactNode;
  /** Under the words: a button or a bold line (C-42's address, C-49's ঠিক করুন). */
  below?: React.ReactNode;
  style?: StyleProp<ViewStyle>;
}): React.JSX.Element {
  const [bg, fg] = {
    info: ['#fff8e6', '#4a3200'],
    ok: ['#eef8f1', '#14521a'],
    err: ['#ffdad6', '#410002'],
    calm: [color.surfaceLow, color.onSurface],
    blue: ['#e8f0ff', '#0b2a63'],
    grey: ['#eef1f0', '#24302e'],
  }[props.kind ?? 'info'] as [string, string];
  return (
    <View style={[styles.note, { backgroundColor: bg }, props.style]}>
      <Icon name={props.icon ?? 'info'} size={20} color={fg} />
      <View style={props.fit ? { flex: 1, marginRight: -8 } : { flex: 1 }}>
        <T size={props.small ? 13 : 13.5} color={fg} line={props.small ? 1.45 : 1.5}>
          {props.children}
        </T>
        {props.sub ? (
          <T size={12.5} color={fg} line={1.45} style={{ marginTop: 2 }}>
            {props.sub}
          </T>
        ) : null}
        {props.below}
      </View>
    </View>
  );
}

/**
 * C-97 (the polish): a sheet or page that saves -- one holding an ErrorNote, which marks it -- so its main button waits
 * while the phone has no internet.
 */
export const SaveScope = createContext<{ saves: boolean; mark: (on: boolean) => void } | null>(
  null,
);

/** The scope a sheet or page gives its children (SaveScope): it saves while any ErrorNote in it is shown. */
export function useSaveScope(): { saves: boolean; mark: (on: boolean) => void } {
  const [notes, setNotes] = useState(0);
  const mark = useCallback((on: boolean) => {
    setNotes((n) => Math.max(0, n + (on ? 1 : -1)));
  }, []);
  return useMemo(() => ({ saves: notes > 0, mark }), [notes, mark]);
}

/**
 * The sketch's `.sheet`: a bottom sheet over a scrim, its handle on top, 28dp corners. Back closes it. The keyboard
 * pushes it up so a field inside stays in sight.
 */
export function Sheet(props: {
  open: boolean;
  onClose: () => void;
  title?: string;
  sub?: React.ReactNode;
  children: React.ReactNode;
  scroll?: boolean;
}): React.JSX.Element {
  const insets = useSafeAreaInsets();
  const scope = useSaveScope();
  return (
    <Modal
      visible={props.open}
      transparent
      animationType="slide"
      onRequestClose={props.onClose}
      statusBarTranslucent
    >
      <SaveScope.Provider value={scope}>
        <KeyboardAvoidingView behavior="height" style={{ flex: 1 }}>
          <Pressable style={styles.scrim} onPress={props.onClose} accessibilityLabel="close" />
          {/* The sketch's 28 under the sheet holds its 20dp gesture bar, as the order page's foot does (C-15). */}
          <View
            style={[
              styles.sheet,
              { paddingBottom: 28 + insets.bottom - Math.min(insets.bottom, 20) },
            ]}
          >
            <View style={styles.handle} />
            {props.title ? (
              <View>
                <T
                  size={20}
                  weight={700}
                  line={1.3}
                  style={[styles.sheetTitle, { paddingBottom: props.sub ? 4 : 12 }]}
                >
                  {props.title}
                </T>
                {props.sub ? (
                  <T size={13.5} color={color.onSurfaceVariant} line={1.5} style={styles.sheetSub}>
                    {props.sub}
                  </T>
                ) : null}
              </View>
            ) : null}
            {props.scroll ? (
              // A first field's label sits above its box, as the sketch's does: room for it inside the scroll.
              <ScrollView
                keyboardShouldPersistTaps="handled"
                style={{ maxHeight: 520, marginTop: -10 }}
                contentContainerStyle={{ paddingTop: 10 }}
              >
                {props.children}
              </ScrollView>
            ) : (
              props.children
            )}
          </View>
        </KeyboardAvoidingView>
      </SaveScope.Provider>
    </Modal>
  );
}

/** The sketch's `menuRow`: an icon, a line and its note, greyed when it can't be done. */
export function MenuRow(props: {
  icon: React.ReactNode;
  label: string;
  sub?: string;
  red?: boolean;
  /** Greyed: shown, can't be done yet (C-46's hold and cancel while booked). */
  dim?: boolean;
  onPress: () => void;
}): React.JSX.Element {
  const tint = props.red ? color.error : color.onSurfaceVariant;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: props.dim === true }}
      disabled={props.dim}
      onPress={props.onPress}
      android_ripple={{ color: 'rgba(22,29,28,0.08)' }}
      style={[styles.menuRow, props.dim ? { opacity: 0.42 } : null]}
    >
      {typeof props.icon === 'string' ? <Icon name={props.icon} color={tint} /> : props.icon}
      <View style={{ flex: 1, marginLeft: 6 }}>
        <T size={15.5} weight={500} line={1.35} color={props.red ? color.error : color.onSurface}>
          {props.label}
        </T>
        {props.sub ? (
          <T size={12.5} color={color.onSurfaceVariant}>
            {props.sub}
          </T>
        ) : null}
      </View>
    </Pressable>
  );
}

/** The sketch's `opt()`: a radio row, teal-edged when chosen. */
export function Choice(props: {
  on: boolean;
  title: string;
  sub?: string;
  right?: React.ReactNode;
  onPress: () => void;
  extra?: React.ReactNode;
}): React.JSX.Element {
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityState={{ checked: props.on }}
      onPress={props.onPress}
      style={[styles.choice, props.on ? styles.choiceOn : null]}
    >
      <View style={[styles.radio, props.on ? styles.radioOn : null]} />
      <View style={{ flex: 1 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <T size={15.5} weight={700}>
            {props.title}
          </T>
          {props.extra}
        </View>
        {props.sub ? (
          <T size={13} color={color.onSurfaceVariant} line={1.4}>
            {props.sub}
          </T>
        ) : null}
      </View>
      {props.right}
    </Pressable>
  );
}

/** The sketch's `stp()`: − n +. */
export function Stepper(props: {
  value: number;
  onChange: (value: number) => void;
  min?: number;
  max?: number;
}): React.JSX.Element {
  const min = props.min ?? 1;
  const max = props.max ?? Number.POSITIVE_INFINITY;
  return (
    <View style={styles.stepper}>
      <Pressable
        accessibilityLabel="−"
        hitSlop={8}
        onPress={() => {
          props.onChange(Math.max(min, props.value - 1));
        }}
        style={styles.stepperSide}
      >
        <Icon name="minus" size={20} color={color.onSurfaceVariant} />
      </Pressable>
      <T size={14} weight={600} style={{ minWidth: 18, textAlign: 'center' }}>
        {String(props.value)}
      </T>
      <Pressable
        accessibilityLabel="+"
        hitSlop={8}
        onPress={() => {
          props.onChange(Math.min(max, props.value + 1));
        }}
        style={styles.stepperSide}
      >
        <Icon name="add" size={20} color={color.primary} />
      </Pressable>
    </View>
  );
}

/** C-93: the page's own shape while it loads. */
export function SkeletonRows(props: { rows?: number }): React.JSX.Element {
  return (
    <View>
      {Array.from({ length: props.rows ?? 4 }, (_, index) => (
        <View key={index} style={styles.skRow}>
          <View style={styles.skThumb} />
          <View style={{ flex: 1, gap: 8 }}>
            <View style={[styles.skLine, { width: '70%', height: 16 }]} />
            <View style={[styles.skLine, { width: '45%' }]} />
            <View style={[styles.skLine, { width: '30%', height: 20, borderRadius: 10 }]} />
          </View>
        </View>
      ))}
    </View>
  );
}

/** A toast (C-101), C-98's snackbar with its action. Shown for four seconds. */
export interface ToastLine {
  text: string;
  action?: { label: string; onPress: () => void };
  at: number;
}

export function Toast(props: {
  toast: ToastLine | null;
  bottom: number;
}): React.JSX.Element | null {
  const [shown, setShown] = useState<ToastLine | null>(props.toast);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => {
    setShown(props.toast);
    if (timer.current) clearTimeout(timer.current);
    if (props.toast)
      timer.current = setTimeout(() => {
        setShown(null);
      }, 4000);
    return () => {
      if (timer.current) clearTimeout(timer.current);
    };
  }, [props.toast]);
  if (!shown) return null;
  return (
    <View style={[styles.snack, { bottom: props.bottom }]} pointerEvents="box-none">
      <T size={14} color="#eef3f2" line={1.4} style={{ flex: 1 }}>
        {shown.text}
      </T>
      {shown.action ? (
        <Pressable
          onPress={() => {
            shown.action?.onPress();
            setShown(null);
          }}
        >
          <T size={14} weight={700} color="#a6f2e6">
            {shown.action.label}
          </T>
        </Pressable>
      ) : null}
    </View>
  );
}

export const styles = StyleSheet.create({
  header: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    overflow: 'hidden',
    // The gradient's middle under it, should a phone not draw the gradient.
    backgroundColor: '#0e7d74',
    backgroundImage: 'linear-gradient(155deg, #0a5953 0%, #0e7d74 45%, #17a89e 100%)',
  },
  circleWhite: {
    position: 'absolute',
    left: 210,
    top: -90,
    width: 240,
    height: 240,
    borderRadius: 120,
    backgroundColor: '#ffffff',
    opacity: 0.12,
  },
  circleAmber: {
    position: 'absolute',
    left: -70,
    width: 180,
    height: 180,
    borderRadius: 90,
    backgroundColor: color.accent,
    opacity: 0.12,
  },
  appBar: { height: 64, flexDirection: 'row', alignItems: 'center', gap: 4, paddingRight: 4 },
  iconButton: {
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badge: {
    position: 'absolute',
    top: 6,
    right: 5,
    minWidth: 16,
    height: 16,
    paddingHorizontal: 4,
    borderRadius: 8,
    backgroundColor: color.error,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeText: {
    color: '#fff',
    fontSize: 11,
    lineHeight: 16,
    fontWeight: '500',
    includeFontPadding: false,
  },
  dot: {
    position: 'absolute',
    top: 11,
    right: 11,
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: color.error,
  },
  btn: {
    height: 48,
    borderRadius: 24,
    paddingHorizontal: 22,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    overflow: 'hidden',
  },
  btnSmall: { height: 36, paddingHorizontal: 14, borderRadius: 18, gap: 6 },
  btnOutline: { borderWidth: 1, borderColor: color.outline },
  off: { opacity: 0.45 },
  st: {
    flexShrink: 0,
    height: 24,
    paddingHorizontal: 9,
    borderRadius: 12,
    justifyContent: 'center',
    alignSelf: 'flex-start',
  },
  chip: {
    paddingHorizontal: 12,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: color.outlineVariant,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: color.surface,
  },
  chipOn: { backgroundColor: color.secondaryContainer, borderColor: 'transparent', paddingLeft: 8 },
  thumb: { backgroundColor: color.surfaceContainer },
  note: {
    marginHorizontal: 16,
    marginBottom: 12,
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 12,
    flexDirection: 'row',
    gap: 8,
    alignItems: 'flex-start',
  },
  scrim: { ...StyleSheet.absoluteFill, backgroundColor: 'rgba(4,20,19,0.42)' },
  sheet: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: color.surfaceLowest,
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    elevation: 12,
  },
  handle: {
    width: 32,
    height: 4,
    borderRadius: 2,
    backgroundColor: color.outline,
    opacity: 0.5,
    marginTop: 14,
    marginBottom: 6,
    alignSelf: 'center',
  },
  sheetTitle: { paddingTop: 6, paddingHorizontal: 20 },
  sheetSub: { paddingHorizontal: 20, paddingBottom: 12 },
  menuRow: {
    minHeight: 56,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingHorizontal: 16,
    paddingVertical: 8,
  },
  choice: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderRadius: 16,
    marginHorizontal: 16,
    marginBottom: 8,
    backgroundColor: color.surfaceLow,
  },
  choiceOn: {
    backgroundColor: '#e6f4f1',
    borderWidth: 2,
    borderColor: color.primary,
    paddingVertical: 10,
    paddingHorizontal: 12,
  },
  radio: { width: 22, height: 22, borderRadius: 11, borderWidth: 2, borderColor: color.outline },
  radioOn: { borderWidth: 6, borderColor: color.primary, backgroundColor: '#fff' },
  stepper: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: color.outlineVariant,
    borderRadius: 20,
    height: 36,
    backgroundColor: '#fff',
  },
  stepperSide: { paddingHorizontal: 8, height: 36, justifyContent: 'center' },
  skRow: { flexDirection: 'row', gap: 14, paddingVertical: 12, paddingHorizontal: 16 },
  skThumb: { width: 60, height: 60, borderRadius: 14, backgroundColor: '#e3ebe9' },
  skLine: { height: 14, borderRadius: 7, backgroundColor: '#e3ebe9' },
  snack: {
    position: 'absolute',
    left: 12,
    right: 12,
    borderRadius: 8,
    backgroundColor: '#2b3231',
    paddingVertical: 14,
    paddingHorizontal: 16,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    elevation: 8,
    zIndex: 70,
  },
});

import { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  Keyboard,
  Pressable,
  ScrollView,
  StyleSheet,
  useWindowDimensions,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { Text } from '../../ui/text';
import { SafeAreaView } from 'react-native-safe-area-context';
import facebookMark from '../../../assets/sign-in/facebook.png';
import googleMark from '../../../assets/sign-in/google.png';
import kurti from '../../../assets/welcome/fashion-5-tall.jpg';
import saree from '../../../assets/welcome/fashion-6.jpg';
import shirt from '../../../assets/welcome/fashion-7.jpg';
import { t, useLanguage } from '../../i18n';
import { LanguageChip, Mark } from '../../ui/brand-bar';
import { FilledButton, TextButton } from '../../ui/buttons';
import { OutlinedField } from '../../ui/outlined-field';
import { TermsBox } from '../../ui/terms-box';
import { color, font, HANG, typeStyle, ui } from '../../ui/theme';
import {
  foldedAfter,
  PHOTO_GAP,
  PHOTO_ROWS,
  photoHeight,
  photoRows,
  shownWays,
  type KeyboardEvent,
  type LiveWays,
} from './welcome-layout';

/**
 * Sketch O-01b, O-01c and O-01d (SELLER-APP-DESIGN §3.6, the owner 2026-12-08: "merge login screen with welcome
 * screen"): C-02's photos, the order card and the words, with the phone under them. Everything from the phone box down
 * is #478's O-01: এগিয়ে যান (teal: this screen has no amber), a password instead, the terms ticked as it opens, the
 * staff link. While the number is typed the photos and the line fold away (O-01c), so the box and এগিয়ে যান sit above
 * the keyboard. Google and Facebook (O-01d) each show only once live (`live`), and the screen closes up around them.
 */
export function WelcomeScreen(props: {
  phone: string;
  onPhone: (phone: string) => void;
  agreed: boolean;
  onAgreed: (agreed: boolean) => void;
  busy: boolean;
  /** The Google row's own wait, while Google's sheet and then the server answer. */
  googleBusy?: boolean;
  error: string | null;
  phoneInvalid: boolean;
  onGoOn: () => void;
  onUsePassword: () => void;
  onStaff: () => void;
  /** The ways in besides the phone that are live (welcome-layout.ts liveWays); none: O-01b. */
  live?: LiveWays;
  onGoogle?: () => void;
  onFacebook?: () => void;
  /** Cloudflare's check (SA-38): out of sight until it wants a tap. */
  humanCheck?: React.ReactNode;
  /** The comparison's O-01c: the screen as it is while the number is typed, with no keyboard drawn. */
  typing?: boolean;
}): React.JSX.Element {
  useLanguage();
  const [focused, setFocused] = useState(props.typing === true);
  const [folded, setFolded] = useState(props.typing === true);
  // The keyboard's edge: how much of the screen stays in sight over it, and how far it reaches into the screen.
  const [keyboard, setKeyboard] = useState<{ inSight: number; under: number } | null>(null);
  const [space, setSpace] = useState<number | null>(null);
  const [rest, setRest] = useState<number | null>(null);
  const frame = useRef<React.ComponentRef<typeof View>>(null);
  const { width } = useWindowDimensions();
  const ways = shownWays(props.live ?? { google: false, facebook: false }, folded);
  const rows = ways.compact ? PHOTO_ROWS.compact : PHOTO_ROWS.full;
  const drawnCompact = ways.compact && !folded;

  const fold = (event: KeyboardEvent): void => {
    if (props.typing !== true) setFolded(foldedAfter(event));
  };
  const foldRef = useRef(fold);
  foldRef.current = fold;

  useEffect(() => {
    const shown = Keyboard.addListener('keyboardDidShow', (event) => {
      foldRef.current('shown');
      const top = event.endCoordinates.screenY;
      frame.current?.measureInWindow((_x, y, _width, height) => {
        setKeyboard({
          inSight: Math.max(0, Math.min(y + height, top) - y),
          under: Math.max(0, y + height - top),
        });
      });
    });
    const hidden = Keyboard.addListener('keyboardDidHide', () => {
      foldRef.current('hidden');
      setKeyboard(null);
    });
    return () => {
      shown.remove();
      hidden.remove();
    };
  }, []);

  // A short phone or a large display size: the photos give up height first, then the screen scrolls (§3.6).
  const room =
    space === null || rest === null
      ? Number.POSITIVE_INFINITY
      : space - PHOTOS_TOP - rows.under - rest - FOOT;
  const photos = photoHeight(room, ways.compact);

  return (
    <SafeAreaView style={ui.screen} edges={['top', 'bottom']}>
      <View
        ref={frame}
        style={styles.frame}
        onLayout={(event) => {
          setSpace(event.nativeEvent.layout.height);
        }}
      >
        <ScrollView
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={[
            styles.content,
            keyboard ? { paddingBottom: FOOT + keyboard.under } : null,
          ]}
        >
          {folded ? null : (
            <Photos width={width} height={photos} compact={ways.compact} under={rows.under} />
          )}
          <View
            onLayout={(event) => {
              if (!folded) setRest(event.nativeEvent.layout.height);
            }}
          >
            {/* O-01c: the words and the box fill what the keyboard leaves; the terms and the staff link wait under it. */}
            <View style={folded && keyboard ? { minHeight: keyboard.inSight } : null}>
              <View style={[styles.words, folded && styles.wordsTyping]}>
                <View style={styles.brandRow}>
                  <View style={styles.tile}>
                    <Mark size={18} />
                  </View>
                  <Text textBreakStrategy="simple" style={styles.brandName}>
                    {t('brand')}
                  </Text>
                  <LanguageChip style={styles.chip} />
                </View>
                <Text textBreakStrategy="simple" style={styles.head}>
                  {t('welcomeHead')}
                </Text>
                {ways.compact || folded ? null : (
                  <Text textBreakStrategy="simple" style={styles.line}>
                    {t('welcomeLine')}
                  </Text>
                )}
              </View>
              <View
                style={
                  folded ? styles.phoneTyping : ways.compact ? styles.phoneCompact : styles.phone
                }
              >
                {ways.google && props.onGoogle ? (
                  <>
                    <WayButton
                      tone="google"
                      label={t('google')}
                      onPress={props.onGoogle}
                      disabled={!props.agreed || props.busy}
                      busy={props.googleBusy === true}
                    />
                    <OrLine label={t('orPhone')} style={styles.orPhone} />
                  </>
                ) : null}
                <OutlinedField
                  label={t('phone')}
                  focused={focused}
                  invalid={props.phoneInvalid}
                  size={17}
                  value={props.phone}
                  onChangeText={props.onPhone}
                  onFocus={() => {
                    setFocused(true);
                    fold('focus');
                  }}
                  onBlur={() => {
                    setFocused(false);
                    fold('blur');
                  }}
                  onSubmitEditing={props.onGoOn}
                  placeholder="01XXXXXXXXX"
                  keyboardType="phone-pad"
                  autoComplete="tel"
                  textContentType="telephoneNumber"
                  returnKeyType="go"
                  maxLength={14}
                  boxStyle={drawnCompact ? styles.fieldCompact : null}
                />
                {props.error ? (
                  <Text textBreakStrategy="simple" style={styles.error}>
                    {props.error}
                  </Text>
                ) : null}
                <View style={styles.side}>
                  <FilledButton
                    label={t('goOn')}
                    busy={props.busy}
                    disabled={!props.agreed || props.googleBusy === true}
                    onPress={props.onGoOn}
                  />
                </View>
                <View style={drawnCompact ? styles.usePasswordCompact : styles.usePassword}>
                  <TextButton label={t('usePassword') + HANG} onPress={props.onUsePassword} />
                </View>
                {props.humanCheck}
              </View>
            </View>
            {ways.facebook && props.onFacebook ? (
              <>
                <OrLine label={t('or')} style={styles.orFacebook} />
                <WayButton
                  tone="facebook"
                  label={t('facebook')}
                  onPress={props.onFacebook}
                  disabled={!props.agreed || props.busy}
                />
              </>
            ) : null}
            <TermsBox agreed={props.agreed} onChange={props.onAgreed} top={drawnCompact ? 10 : 8} />
            <View style={drawnCompact ? styles.staffCompact : styles.staff}>
              <TextButton
                label={t('staffLink') + HANG}
                onPress={props.onStaff}
                style={styles.staffText}
              />
            </View>
          </View>
        </ScrollView>
      </View>
    </SafeAreaView>
  );
}

/** A bundled photo and its own size in pixels (assets/welcome: the sketch's sample-photos/builder files, unaltered). */
interface Photo {
  source: number;
  width: number;
  height: number;
}

const KURTI: Photo = { source: kurti, width: 480, height: 640 };
const SAREE: Photo = { source: saree, width: 480, height: 480 };
const SHIRT: Photo = { source: shirt, width: 480, height: 480 };

/**
 * CSS's `background: url(…) center <y>/cover`: the photo fills its tile, cut evenly at the sides and at `y` (0 the top,
 * 1 the bottom) up and down, as the sketch draws each one.
 */
function CoverPhoto(props: {
  photo: Photo;
  width: number;
  height: number;
  y: number;
  radius: number;
}): React.JSX.Element {
  const { photo, width, height, y } = props;
  const scale = Math.max(width / photo.width, height / photo.height);
  const drawnWidth = photo.width * scale;
  const drawnHeight = photo.height * scale;
  return (
    <View style={{ width, height, borderRadius: props.radius, overflow: 'hidden' }}>
      <Image
        source={photo.source}
        accessibilityIgnoresInvertColors
        style={{
          position: 'absolute',
          left: (width - drawnWidth) / 2,
          top: (height - drawnHeight) * y,
          width: drawnWidth,
          height: drawnHeight,
        }}
      />
    </View>
  );
}

/**
 * The photo row (C-02's, with fashion-7's palm-print shirt in place of the red polo, whose label shows another brand's
 * logo): the kurti tall on the left, the saree and the shirt on the right, and the order card over its foot.
 */
function Photos(props: {
  width: number;
  height: number;
  compact: boolean;
  under: number;
}): React.JSX.Element {
  const { height, compact } = props;
  const rows = compact ? PHOTO_ROWS.compact : PHOTO_ROWS.full;
  const inner = props.width - 32 - PHOTO_GAP;
  // The sketch's columns, 1.15fr and 1fr.
  const left = (inner * 1.15) / 2.15;
  const right = inner - left;
  const split = photoRows(height, compact);
  return (
    <View style={[styles.photos, { height, marginBottom: props.under }]}>
      <CoverPhoto
        photo={KURTI}
        width={left}
        height={height}
        y={compact ? 0.2 : 0.5}
        radius={rows.radius}
      />
      <View style={styles.photoColumn}>
        <CoverPhoto
          photo={SAREE}
          width={right}
          height={split.top}
          y={compact ? 0.3 : 0.5}
          radius={rows.radius}
        />
        <CoverPhoto
          photo={SHIRT}
          width={right}
          height={split.bottom}
          y={0.3}
          radius={rows.radius}
        />
      </View>
      <OrderCard compact={compact} top={height - 52} rowWidth={props.width - 32} />
    </View>
  );
}

/**
 * The sample new order over the photos' foot: the mark, "নতুন অর্ডার · এইমাত্র", and রুমানা's ৳1,320. It is drawn 208dp
 * wide from 8dp in (the sketch's left 24, right 128); on a narrower screen it keeps that width as long as the row
 * allows, and its words wrap inside it rather than run past its edge.
 */
function OrderCard(props: { compact: boolean; top: number; rowWidth: number }): React.JSX.Element {
  const small = props.compact;
  const right = Math.max(8, props.rowWidth - 8 - CARD_WIDTH);
  return (
    <View style={[styles.card, small ? styles.cardCompact : null, { top: props.top, right }]}>
      <View style={[styles.cardMark, small ? styles.cardMarkCompact : null]}>
        <Mark size={small ? 13 : 15} />
      </View>
      <View style={styles.cardWords}>
        <Text textBreakStrategy="simple" style={small ? styles.cardWhenCompact : styles.cardWhen}>
          {t('sampleOrder') + HANG}
        </Text>
        <Text textBreakStrategy="simple" style={small ? styles.cardWhoCompact : styles.cardWho}>
          {`${t('sampleCustomer')} · ৳1,320${HANG}`}
        </Text>
      </View>
    </View>
  );
}

/** O-01d's `orLine`: a rule, the word, a rule. */
function OrLine(props: { label: string; style: StyleProp<ViewStyle> }): React.JSX.Element {
  return (
    <View style={[styles.orLine, props.style]}>
      <View style={styles.rule} />
      <Text textBreakStrategy="simple" style={styles.orText}>
        {props.label + HANG}
      </Text>
      <View style={styles.rule} />
    </View>
  );
}

/**
 * O-01d's two other ways: Google's white button with its ring and soft shadow, Facebook's outlined one, each with its
 * own mark. The ring sits outside the button, so the button's ripple is clipped by an inner layer.
 */
function WayButton(props: {
  tone: 'google' | 'facebook';
  label: string;
  onPress: () => void;
  disabled: boolean;
  busy?: boolean;
}): React.JSX.Element {
  const google = props.tone === 'google';
  const busy = props.busy === true;
  return (
    <View
      style={[
        styles.wayOuter,
        google ? styles.google : styles.facebook,
        props.disabled && !busy && styles.wayOff,
      ]}
    >
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ disabled: props.disabled || busy, busy }}
        disabled={props.disabled || busy}
        onPress={props.onPress}
        android_ripple={{ color: 'rgba(22,29,28,0.12)' }}
        style={styles.way}
      >
        {busy ? (
          <ActivityIndicator color={color.primary} />
        ) : (
          <>
            <Image
              source={google ? googleMark : facebookMark}
              style={styles.wayMark}
              accessibilityIgnoresInvertColors
            />
            <Text textBreakStrategy="simple" style={styles.wayText}>
              {props.label + HANG}
            </Text>
          </>
        )}
      </Pressable>
    </View>
  );
}

/** The photo row's room above it (the sketch's 44, under its 32dp status bar), and the screen's own room at its foot. */
const PHOTOS_TOP = 12;
const FOOT = 16;
/** The order card's width as drawn. */
const CARD_WIDTH = 208;

const styles = StyleSheet.create({
  frame: { flex: 1 },
  content: { paddingBottom: FOOT },
  photos: {
    flexDirection: 'row',
    gap: PHOTO_GAP,
    marginTop: PHOTOS_TOP,
    marginHorizontal: 16,
  },
  photoColumn: { gap: PHOTO_GAP },
  card: {
    position: 'absolute',
    left: 8,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 16,
    backgroundColor: color.surfaceLowest,
    boxShadow: '0px 6px 20px rgba(0, 0, 0, 0.14)',
  },
  cardCompact: { gap: 8, paddingVertical: 6, paddingHorizontal: 10, borderRadius: 14 },
  cardMark: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: color.brand,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardMarkCompact: { width: 26, height: 26, borderRadius: 13 },
  cardWords: { flexShrink: 1 },
  cardWhen: { ...typeStyle(12), color: color.onSurfaceVariant },
  cardWhenCompact: { ...typeStyle(11.5), color: color.onSurfaceVariant },
  cardWho: typeStyle(14, font.bold),
  cardWhoCompact: typeStyle(13, font.bold),
  words: { paddingLeft: 24, paddingRight: 16 },
  // O-01c: the words alone at the top, 20dp under the status bar.
  wordsTyping: { paddingTop: 20 },
  brandRow: { height: 32, flexDirection: 'row', alignItems: 'center', gap: 10 },
  tile: {
    width: 32,
    height: 32,
    borderRadius: 9,
    backgroundColor: color.brand,
    alignItems: 'center',
    justifyContent: 'center',
  },
  brandName: { ...typeStyle(19, font.bold), flex: 1 },
  chip: { marginRight: 0 },
  head: { ...typeStyle(24, font.bold, 1.3), marginTop: 12 },
  line: { ...typeStyle(14.5), color: color.onSurfaceVariant, marginTop: 6 },
  // Where the sketch places what comes under the words: O-01b's box under the line, O-01d's Google row and O-01c's box
  // under the heading.
  phone: { marginTop: 22.61 },
  phoneCompact: { marginTop: 15.62 },
  phoneTyping: { marginTop: 29.62 },
  orPhone: { paddingTop: 10, paddingBottom: 14 },
  orFacebook: { paddingTop: 8, paddingBottom: 12 },
  orLine: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 24 },
  rule: { flex: 1, height: 1, backgroundColor: color.outlineVariant },
  orText: { ...typeStyle(13), color: color.onSurfaceVariant },
  fieldCompact: { marginBottom: 10 },
  error: {
    ...typeStyle(13),
    color: color.error,
    paddingHorizontal: 30,
    marginTop: -8,
    marginBottom: 10,
  },
  side: { paddingHorizontal: 16 },
  usePassword: { marginTop: 6, alignItems: 'center' },
  usePasswordCompact: { marginTop: 2, alignItems: 'center' },
  staff: { marginTop: 4, alignItems: 'center' },
  staffCompact: { alignItems: 'center' },
  // The sketch's 13.5px link in a 14px line.
  staffText: { ...typeStyle(13.5, font.semibold), lineHeight: 20.3, color: color.primary },
  wayOuter: { height: 48, borderRadius: 24, marginHorizontal: 16 },
  way: {
    flex: 1,
    borderRadius: 24,
    paddingHorizontal: 22,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
    overflow: 'hidden',
  },
  // Google's own white button: a 1px ring outside it and a soft shadow, as the sketch draws it.
  google: {
    backgroundColor: color.surfaceLowest,
    boxShadow: '0px 0px 0px 1px #c4ccc9, 0px 1px 3px rgba(0, 0, 0, 0.08)',
  },
  facebook: { borderWidth: 1, borderColor: color.outline },
  wayOff: { opacity: 0.55 },
  wayMark: { width: 20, height: 20 },
  wayText: { ...typeStyle(15, font.semibold), color: '#1f1f1f' },
});

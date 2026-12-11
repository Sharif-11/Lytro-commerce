import { useState } from 'react';
import { Modal, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { SITE_URL } from '../config';
import { openLink } from '../lib/custom-tab';
import { Btn, Icon, T } from '../hub/ui/kit';
import { color } from '../ui/theme';
import { bw, bwOf } from '../billing/words';
import type { HelpLine, NoticeBrief } from './account-api';
import type { Banner, BannerTone, SetupItem } from './rules';

/** The sketch's `BN` tones (C-88). */
const TONES: Record<BannerTone, [string, string]> = {
  urgent: ['#c8323b', '#ffffff'],
  dark: ['#2b3231', '#eef3f2'],
  blue: ['#e8f0ff', '#0b2a63'],
  red: ['#ffdad6', '#410002'],
  amber: ['#fff8e6', '#4a3200'],
  orange: ['#ffe2cc', '#5a2a00'],
};

/** C-88: the bands, one under another, in the order they win (`bannersOf`). */
export function BannerStack(props: {
  banners: readonly Banner[];
  onAction: (to: string) => void;
}): React.JSX.Element | null {
  if (props.banners.length === 0) return null;
  return (
    <View>
      {props.banners.map((banner) => {
        const [bg, fg] = TONES[banner.tone];
        return (
          <View key={banner.key} style={[styles.banner, { backgroundColor: bg }]}>
            <Icon name={banner.icon} size={20} color={fg} />
            <T size={13} color={fg} line={1.4} style={{ flex: 1 }}>
              {banner.lead ? (
                <T size={13} weight={700} color={fg} line={1.4}>
                  {`${banner.lead} `}
                </T>
              ) : null}
              {`${banner.text} `}
            </T>
            {banner.action ? (
              <Pressable
                accessibilityRole="link"
                hitSlop={8}
                onPress={() => {
                  if (banner.action) props.onAction(banner.action.to);
                }}
              >
                <T size={13} weight={700} color={fg} line={1.4} style={styles.underline}>
                  {banner.action.label}
                </T>
              </Pressable>
            ) : null}
          </View>
        );
      })}
    </View>
  );
}

/** C-84: শপ প্রস্তুত করুন, the web Home's checklist drawn as the sketch's W84. */
export function SetupCard(props: {
  done: number;
  total: number;
  items: SetupItem[];
  later: SetupItem[];
  onItem: (item: SetupItem) => void;
}): React.JSX.Element {
  const row = (item: SetupItem): React.JSX.Element => (
    <Pressable
      key={item.key}
      accessibilityRole="button"
      accessibilityState={{ checked: item.done }}
      disabled={item.done || item.to === null}
      onPress={() => {
        props.onItem(item);
      }}
      style={styles.step}
    >
      <View style={[styles.tick, item.done ? styles.tickOn : null]}>
        {item.done ? <Icon name="check" size={16} color="#fff" /> : null}
      </View>
      <View style={{ flex: 1 }}>
        <T
          size={14.5}
          weight={600}
          color={item.done ? color.onSurfaceVariant : color.onSurface}
          style={item.done ? { textDecorationLine: 'line-through' } : null}
        >
          {item.title}
        </T>
        {item.sub ? (
          <T size={12.5} color={color.onSurfaceVariant}>
            {item.sub}
          </T>
        ) : null}
      </View>
      {item.done || item.to === null ? null : (
        <Icon name="chev" size={20} color={color.onSurfaceVariant} />
      )}
    </Pressable>
  );
  const later = props.later.filter((item) => !item.done);
  return (
    <View>
      <View style={styles.setupHead}>
        <T size={16} weight={700}>
          {bw('setupTitle')}
        </T>
        <T size={13} color={color.onSurfaceVariant}>
          {bw('setupDone', { done: props.done, total: props.total })}
        </T>
      </View>
      <View style={styles.card}>{props.items.map(row)}</View>
      {later.length > 0 ? (
        <>
          <T size={13} color={color.onSurfaceVariant} style={styles.laterHead}>
            {bw('setupLater')}
          </T>
          <View style={styles.card}>{later.map(row)}</View>
        </>
      ) : null}
    </View>
  );
}

/**
 * C-90: a suspended shop. Never why: only Lytro সাপোর্ট (the help line's WhatsApp, else lytro.app's contact page), the
 * credits (a suspended owner may still top up) and লগআউট.
 */
export function SuspendedScreen(props: {
  help: HelpLine | null;
  onCredits: () => void;
  onSignOut: () => void;
}): React.JSX.Element {
  const insets = useSafeAreaInsets();
  const support = (): void => {
    const number = props.help?.whatsapp ?? props.help?.phone ?? null;
    openLink(
      number !== null ? `https://wa.me/88${number.replace(/^\+?88/, '')}` : `${SITE_URL}/contact`,
    );
  };
  return (
    <View style={[styles.suspended, { paddingTop: insets.top }]}>
      <View style={styles.suspendedBody}>
        <View style={styles.lockCircle}>
          <Icon name="lock" size={50} color={color.onSurfaceVariant} />
        </View>
        <T size={21} weight={700} line={1.35} style={{ marginTop: 18, textAlign: 'center' }}>
          {bw('unavTitle')}
        </T>
        <T
          size={14.5}
          color={color.onSurfaceVariant}
          line={1.5}
          style={{ marginTop: 8, textAlign: 'center' }}
        >
          {bw('unavNote')}
        </T>
      </View>
      <View style={[styles.suspendedFoot, { bottom: 10 + insets.bottom }]}>
        <Btn
          label={bw('lytroSupport')}
          icon="whatsapp"
          tone="filled"
          textColor="#fff"
          style={{ backgroundColor: '#25D366' }}
          onPress={support}
        />
        <Btn label={bw('seeCredits')} tone="outline" onPress={props.onCredits} />
        <Btn label={bw('signOut')} tone="text" icon="logout" onPress={props.onSignOut} />
      </View>
    </View>
  );
}

/** C-91: an important notice, once a sign-in; পড়ুন opens it (its বুঝেছি is there), পরে puts it away. */
export function NoticePrompt(props: {
  notice: NoticeBrief;
  n: number;
  t: number;
  onRead: () => void;
  onLater: () => void;
}): React.JSX.Element {
  const [busy, setBusy] = useState(false);
  const category = bwOf('cat.', props.notice.category);
  return (
    <Modal
      visible
      transparent
      animationType="fade"
      onRequestClose={props.onLater}
      statusBarTranslucent
    >
      <View style={styles.scrim} />
      <View style={styles.dialog}>
        <View style={styles.promptHead}>
          <View style={{ flexDirection: 'row', gap: 6 }}>
            <View style={[styles.chip, { backgroundColor: '#ffdad6' }]}>
              <T size={12} weight={600} color="#7a1a12" line={1.2} clip>
                {bw('sevImportant')}
              </T>
            </View>
            {category ? (
              <View style={[styles.chip, { backgroundColor: '#dde8ff' }]}>
                <T size={12} weight={600} color="#0b3a7a" line={1.2} clip>
                  {category}
                </T>
              </View>
            ) : null}
          </View>
          {props.t > 1 ? (
            <T size={13} weight={500} color={color.onSurfaceVariant}>
              {bw('promptOf', { n: props.n, t: props.t })}
            </T>
          ) : null}
        </View>
        <T size={20} weight={700} line={1.35}>
          {props.notice.title}
        </T>
        <View style={{ gap: 4, marginTop: 18 }}>
          <Btn label={bw('promptRead')} tone="filled" onPress={props.onRead} />
          <Btn
            label={bw('promptLater')}
            tone="text"
            busy={busy}
            onPress={() => {
              setBusy(true);
              props.onLater();
            }}
          />
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  banner: {
    paddingVertical: 7,
    paddingHorizontal: 14,
    flexDirection: 'row',
    gap: 10,
    alignItems: 'flex-start',
  },
  underline: { textDecorationLine: 'underline' },
  setupHead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 14,
    paddingHorizontal: 16,
    paddingBottom: 8,
  },
  card: {
    marginHorizontal: 16,
    paddingVertical: 4,
    borderRadius: 16,
    backgroundColor: color.surfaceLowest,
  },
  laterHead: { paddingTop: 10, paddingHorizontal: 20, paddingBottom: 6 },
  step: {
    flexDirection: 'row',
    gap: 12,
    paddingVertical: 10,
    paddingHorizontal: 14,
    alignItems: 'center',
  },
  tick: {
    width: 24,
    height: 24,
    borderRadius: 12,
    borderWidth: 2,
    borderColor: color.outline,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tickOn: { backgroundColor: color.primary, borderColor: color.primary },
  suspended: { flex: 1, backgroundColor: color.surface },
  suspendedBody: { alignItems: 'center', paddingTop: 90, paddingHorizontal: 28 },
  lockCircle: {
    width: 110,
    height: 110,
    borderRadius: 55,
    backgroundColor: color.surfaceContainer,
    alignItems: 'center',
    justifyContent: 'center',
  },
  suspendedFoot: { position: 'absolute', left: 16, right: 16, gap: 6 },
  scrim: { ...StyleSheet.absoluteFill, backgroundColor: 'rgba(4,20,19,0.42)' },
  dialog: {
    position: 'absolute',
    left: 24,
    right: 24,
    top: '30%',
    backgroundColor: color.surface,
    borderRadius: 28,
    paddingTop: 24,
    paddingHorizontal: 22,
    paddingBottom: 14,
    elevation: 12,
  },
  promptHead: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  chip: { height: 24, paddingHorizontal: 9, borderRadius: 12, justifyContent: 'center' },
});

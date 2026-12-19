import { Linking, Modal, Pressable, Share, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { copyText } from '../../modules/lytro-share/src';
import { useHub } from '../hub/hub-context';
import { Btn, Icon, T } from '../hub/ui/kit';
import { color } from '../ui/theme';
import { cw } from './words';

/** The sketch's `dlgOn()`: a dialog over a scrim, its title, its words, its buttons stacked. */
export function Dialog(props: {
  open: boolean;
  title: string;
  body: string;
  onClose: () => void;
  children: React.ReactNode;
}): React.JSX.Element {
  return (
    <Modal
      visible={props.open}
      transparent
      animationType="fade"
      onRequestClose={props.onClose}
      statusBarTranslucent
    >
      <Pressable style={styles.scrim} onPress={props.onClose} accessibilityLabel="close" />
      <View style={styles.dialogWrap} pointerEvents="box-none">
        <View style={styles.dialog}>
          <T size={20} weight={700} line={1.35}>
            {props.title}
          </T>
          <T size={14.5} color={color.onSurfaceVariant} line={1.55} style={{ marginTop: 10 }}>
            {props.body}
          </T>
          <View style={{ gap: 4, marginTop: 18 }}>{props.children}</View>
        </View>
      </View>
    </Modal>
  );
}

/** The dialog's buttons: teal filled (`fB`), red (`redB`) and text (`tB`), full width. */
export function DialogButton(props: {
  label: string;
  tone: 'filled' | 'text' | 'danger';
  busy?: boolean;
  onPress: () => void;
}): React.JSX.Element {
  return (
    <Btn
      label={props.label}
      tone={props.tone}
      busy={props.busy}
      onPress={props.onPress}
      style={{ alignSelf: 'stretch' }}
    />
  );
}

/** The sketch's `msw()`: Material's switch, on in teal. */
export function Switch(props: { on: boolean; onChange: (on: boolean) => void; label: string }) {
  return (
    <Pressable
      accessibilityRole="switch"
      accessibilityLabel={props.label}
      accessibilityState={{ checked: props.on }}
      hitSlop={8}
      onPress={() => {
        props.onChange(!props.on);
      }}
      style={[styles.switch, props.on ? styles.switchOn : styles.switchOff]}
    >
      <View style={props.on ? styles.knobOn : styles.knobOff} />
    </Pressable>
  );
}

/** The sketch's `footBar()`: the screen's one action at its foot, over Android's gesture bar. */
export function FootBar(props: { children: React.ReactNode }): React.JSX.Element {
  const insets = useSafeAreaInsets();
  return (
    <View
      style={[styles.foot, { paddingBottom: 30 + insets.bottom - Math.min(insets.bottom, 20) }]}
    >
      {props.children}
    </View>
  );
}

/** A list row (`.li`) that opens what it names: its title, a line under it, and the chevron. */
export function OpenRow(props: {
  title: string;
  sub: string;
  onPress: () => void;
  subColor?: string;
  /** QD-07: a set rule reads bold. */
  subWeight?: 400 | 500 | 600 | 700;
}): React.JSX.Element {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={props.onPress}
      android_ripple={{ color: 'rgba(22,29,28,0.08)' }}
      style={styles.openRow}
    >
      <View style={{ flex: 1 }}>
        <T size={15} weight={500} line={1.35}>
          {props.title}
        </T>
        <T
          size={13}
          weight={props.subWeight}
          color={props.subColor ?? color.onSurfaceVariant}
          line={1.4}
          lines={2}
        >
          {props.sub}
        </T>
      </View>
      <Icon name="chev" size={20} color={color.onSurfaceVariant} />
    </Pressable>
  );
}

/** A section heading (`sec()`): its title, and a text button on its right. */
export function Section(props: {
  title: string;
  action?: { label: string; onPress: () => void } | null;
}): React.JSX.Element {
  return (
    <View style={styles.sec}>
      <T size={16} weight={700}>
        {props.title}
      </T>
      {props.action ? (
        <Pressable accessibilityRole="button" hitSlop={8} onPress={props.action.onPress}>
          <T size={13} weight={600} color={color.primary}>
            {props.action.label}
          </T>
        </Pressable>
      ) : null}
    </View>
  );
}

/**
 * D-14's share row: WhatsApp, Messenger, Facebook and Android's own sheet, each link carrying its share button's tag
 * (VISIT-COUNTER-PLAN §5), as the dashboard's product share sheet sends them.
 */
export function ShareGrid(props: { url: string; title: string }): React.JSX.Element {
  const tagged = (tag: string): string => {
    try {
      const link = new URL(props.url);
      link.searchParams.set('s', tag);
      return link.toString();
    } catch {
      return props.url;
    }
  };
  const items: {
    key: string;
    label: string;
    bg: string;
    glyph: React.ReactNode;
    open: () => void;
  }[] = [
    {
      key: 'wa',
      label: 'WhatsApp',
      bg: '#dcf7e6',
      glyph: <Icon name="whatsapp" size={26} />,
      open: () => {
        void Linking.openURL(`https://wa.me/?text=${encodeURIComponent(tagged('wa'))}`);
      },
    },
    {
      key: 'ms',
      label: 'Messenger',
      bg: '#ffffff',
      glyph: <Icon name="messenger" size={26} />,
      open: () => {
        void Linking.openURL(
          `fb-messenger://share/?link=${encodeURIComponent(tagged('ms'))}`,
        ).catch(() => undefined);
      },
    },
    {
      key: 'fb',
      label: 'Facebook',
      bg: '#e8f1ff',
      glyph: <Icon name="facebook" size={24} />,
      open: () => {
        void Linking.openURL(
          `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(tagged('fb'))}`,
        );
      },
    },
    {
      key: 'more',
      label: cw('more'),
      bg: color.surfaceLow,
      glyph: <Icon name="share" size={24} />,
      open: () => {
        void Share.share({ message: tagged('copy'), title: props.title });
      },
    },
  ];
  return (
    <View style={styles.shareGrid}>
      {items.map((item) => (
        <Pressable
          key={item.key}
          accessibilityRole="button"
          accessibilityLabel={item.label}
          onPress={item.open}
          style={styles.shareItem}
        >
          <View style={[styles.shareCircle, { backgroundColor: item.bg }]}>{item.glyph}</View>
          <T size={12}>{item.label}</T>
        </Pressable>
      ))}
    </View>
  );
}

/** D-14's link line with কপি. */
export function LinkLine(props: { url: string }): React.JSX.Element {
  const hub = useHub();
  const shown = props.url.replace(/^https?:\/\//, '');
  return (
    <View style={styles.linkLine}>
      <T size={14} lines={1} style={{ flex: 1, fontFamily: 'sans-serif' }}>
        {shown}
      </T>
      <Pressable
        accessibilityRole="button"
        hitSlop={8}
        onPress={() => {
          let tagged = props.url;
          try {
            const link = new URL(props.url);
            link.searchParams.set('s', 'copy');
            tagged = link.toString();
          } catch {
            // The link as it is.
          }
          if (copyText(tagged)) hub.toast(cw('linkCopied'));
        }}
        style={{ paddingHorizontal: 10, paddingVertical: 8 }}
      >
        <T size={14} weight={600} color={color.primary}>
          {cw('copyLink')}
        </T>
      </Pressable>
    </View>
  );
}

/** Bytes as the storage line says them: GB from 1,000 MB, else MB. */
export function sizeText(bytes: number): string {
  const mb = bytes / (1024 * 1024);
  if (mb >= 1000) {
    const gb = mb / 1024;
    return `${gb >= 10 || Number.isInteger(Math.round(gb * 10) / 10) ? String(Math.round(gb)) : gb.toFixed(1)} GB`;
  }
  return `${String(Math.round(mb))} MB`;
}

const styles = StyleSheet.create({
  scrim: { ...StyleSheet.absoluteFill, backgroundColor: 'rgba(4,20,19,0.42)' },
  dialogWrap: { ...StyleSheet.absoluteFill, justifyContent: 'center', paddingHorizontal: 24 },
  dialog: {
    backgroundColor: color.surface,
    borderRadius: 28,
    paddingTop: 24,
    paddingHorizontal: 22,
    paddingBottom: 14,
    elevation: 12,
  },
  switch: { width: 52, height: 32, borderRadius: 16, justifyContent: 'center' },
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
  foot: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    paddingTop: 12,
    paddingHorizontal: 16,
    backgroundColor: color.surfaceContainer,
    flexDirection: 'row',
    gap: 10,
    alignItems: 'center',
  },
  openRow: {
    minHeight: 56,
    paddingVertical: 8,
    paddingHorizontal: 20,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  sec: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 12,
    paddingHorizontal: 16,
    paddingBottom: 8,
  },
  shareGrid: { flexDirection: 'row', paddingHorizontal: 16, paddingBottom: 12, gap: 8 },
  shareItem: { flex: 1, alignItems: 'center', gap: 6 },
  shareCircle: {
    width: 52,
    height: 52,
    borderRadius: 26,
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 2,
  },
  linkLine: {
    marginHorizontal: 16,
    marginBottom: 12,
    paddingVertical: 10,
    paddingLeft: 12,
    paddingRight: 2,
    borderRadius: 12,
    backgroundColor: color.surfaceLow,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
});

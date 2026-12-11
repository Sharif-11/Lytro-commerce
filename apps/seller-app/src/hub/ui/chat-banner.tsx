import { useEffect, useRef, useState } from 'react';
import { Image, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { ChatAlert } from '../../push/chat-alerts';
import { MARK_PNG } from '../../ui/mark-image';
import { color } from '../../ui/theme';
import { hw } from '../words';
import { Icon, T } from './kit';

/** How long Lytro's answer stays over the app before it goes by itself (it stays in the phone's list). */
export const CHAT_BANNER_MS = 6000;

/**
 * The owner's fixes (2026-12-11, item 3): Lytro answered in the chat while the seller is elsewhere in the app. A card
 * at the top, as C-31's bar draws Lytro (the mark on teal, লিট্রো সাপোর্ট) with the answer's first line; a tap opens
 * the chat, ✕ closes it. The channel's message sound plays with it (push.ts).
 */
export function ChatBanner(props: {
  alert: ChatAlert | null;
  onOpen: (alert: ChatAlert) => void;
}): React.JSX.Element | null {
  const insets = useSafeAreaInsets();
  const [shown, setShown] = useState<ChatAlert | null>(props.alert);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => {
    setShown(props.alert);
    if (timer.current) clearTimeout(timer.current);
    if (props.alert)
      timer.current = setTimeout(() => {
        setShown(null);
      }, CHAT_BANNER_MS);
    return () => {
      if (timer.current) clearTimeout(timer.current);
    };
  }, [props.alert]);
  if (!shown) return null;
  return (
    <View style={[styles.place, { top: insets.top + 8 }]} pointerEvents="box-none">
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${hw('chatLytro')}: ${shown.body}. ${hw('chatOpenIt')}`}
        android_ripple={{ color: 'rgba(22,29,28,0.08)' }}
        style={styles.card}
        onPress={() => {
          setShown(null);
          props.onOpen(shown);
        }}
      >
        <View style={styles.avatar}>
          <Image source={{ uri: MARK_PNG }} style={styles.mark} accessibilityIgnoresInvertColors />
        </View>
        <View style={{ flex: 1 }}>
          <T size={13} weight={700} color={color.brand} line={1.3}>
            {hw('chatLytro')}
          </T>
          <T size={14.5} line={1.4} lines={2}>
            {shown.body}
          </T>
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={hw('close')}
          hitSlop={10}
          onPress={() => {
            setShown(null);
          }}
          style={styles.close}
        >
          <Icon name="close" size={18} color={color.onSurfaceVariant} />
        </Pressable>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  place: { position: 'absolute', left: 12, right: 12, zIndex: 50 },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 12,
    paddingLeft: 12,
    paddingRight: 8,
    borderRadius: 16,
    backgroundColor: color.surfaceLowest,
    elevation: 8,
    overflow: 'hidden',
  },
  avatar: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: color.brand,
    alignItems: 'center',
    justifyContent: 'center',
  },
  mark: { width: 18, height: 18 },
  close: { width: 32, height: 32, alignItems: 'center', justifyContent: 'center' },
});

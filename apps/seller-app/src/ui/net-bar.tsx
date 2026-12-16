import { MaterialIcons } from '@expo/vector-icons';
import { NavigationRouteContext } from '@react-navigation/native';
import { useContext } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Text } from './text';
import { hw } from '../hub/words';
import { useNet } from '../lib/net';
import { font, typeStyle } from './theme';

/** The key a screen's bar and its never-loaded page share (C-96), or the preview's one screen. */
export function useScreenKey(): string {
  return useContext(NavigationRouteContext)?.key ?? 'preview';
}

/**
 * C-94, C-95 (the sketch's `netBar`): under a page's own header, while the phone has no connection, the dark bar --
 * "ইন্টারনেট নেই", what is shown was loaded before, and আবার চেষ্টা করুন; for a moment after it returns, the green
 * "আবার অনলাইন". Not on a page that never loaded (C-96 says it there), nor outside a shop (the app's bar at the top).
 */
export function NetBar(): React.JSX.Element | null {
  const net = useNet();
  const key = useScreenKey();
  if (!net.pageBars) return null;
  if (!net.online) {
    if (net.blank.has(key)) return null;
    return (
      <View style={[styles.bar, styles.offline]} accessibilityLiveRegion="polite">
        <MaterialIcons name="cloud-off" size={20} color={OFF_FG} />
        <View style={styles.words}>
          <Text style={[styles.title, { color: OFF_FG }]}>{hw('netOffT')}</Text>
          <Text style={[styles.sub, { color: OFF_FG }]}>{hw('netOffD')}</Text>
        </View>
        <Pressable
          accessibilityRole="button"
          onPress={net.retry}
          android_ripple={{ color: 'rgba(255,255,255,0.16)' }}
          style={styles.retry}
        >
          <Text numberOfLines={1} style={[styles.button, { color: OFF_FG }]}>
            {hw('netRetry')}
          </Text>
        </Pressable>
      </View>
    );
  }
  if (!net.back) return null;
  return (
    <View style={[styles.bar, styles.back]} accessibilityLiveRegion="polite">
      <MaterialIcons name="wifi" size={20} color="#ffffff" />
      <View style={styles.words}>
        <Text style={[styles.title, { color: '#ffffff' }]}>{hw('netBackT')}</Text>
        <Text style={[styles.sub, { color: '#ffffff' }]}>{hw('netBackD')}</Text>
      </View>
    </View>
  );
}

const OFF_FG = '#eef3f2';

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 10,
    paddingHorizontal: 16,
  },
  offline: { backgroundColor: '#2b3231' },
  back: { backgroundColor: '#2e8b57' },
  words: { flex: 1, minWidth: 0 },
  // The hub kit's T, written out: the kit draws this bar under its app bar (no import back to it).
  title: typeStyle(14, font.bold),
  sub: { ...typeStyle(12.5), opacity: 0.9 },
  button: typeStyle(13.5, font.semibold),
  retry: {
    height: 36,
    borderRadius: 18,
    paddingHorizontal: 14,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255,255,255,0.16)',
    overflow: 'hidden',
  },
});

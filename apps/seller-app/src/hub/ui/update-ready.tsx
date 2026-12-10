import { StyleSheet, View } from 'react-native';
import { hw } from '../words';
import { Btn, Icon, T } from './kit';

/**
 * C-92 (the sketch's W92): over Home, just above the tab bar, the dark card -- the download mark, "লিট্রোর নতুন আপডেট
 * রেডি", that the app reopens in a second losing nothing, and আপডেট (amber, small). `bottom`: dp above the screen's foot.
 */
export function UpdateReady(props: { bottom: number; onUpdate: () => void }): React.JSX.Element {
  return (
    <View style={[styles.card, { bottom: props.bottom }]} accessibilityLiveRegion="polite">
      <Icon name="download" size={20} color="#a6f2e6" />
      <View style={{ flex: 1, minWidth: 0 }}>
        <T size={14.5} weight={700} color="#ffffff" line={1.45}>
          {hw('updateReadyT')}
        </T>
        <T size={12.5} color="#ffffff" line={1.45} style={{ opacity: 0.85 }}>
          {hw('updateReadyD')}
        </T>
      </View>
      <Btn small label={hw('updateBtn')} onPress={props.onUpdate} />
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    position: 'absolute',
    left: 12,
    right: 12,
    zIndex: 40,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderRadius: 16,
    backgroundColor: '#10201f',
    elevation: 8,
  },
});

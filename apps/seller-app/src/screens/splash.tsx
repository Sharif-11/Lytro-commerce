import { StatusBar } from 'expo-status-bar';
import { StyleSheet, View } from 'react-native';
import { Text } from '../ui/text';
import { t, useLanguage } from '../i18n';
import { Mark } from '../ui/brand-bar';
import { color, font, typeStyle } from '../ui/theme';

/**
 * Sketch C-01 (S-02): the splash while the app opens and checks the session. Android's own splash (plugins/with-splash)
 * shows the same teal and mark first, so the change to this one is only the name appearing under it.
 */
export function SplashScreen(): React.JSX.Element {
  useLanguage();
  return (
    <View style={styles.screen}>
      <StatusBar style="light" />
      <View style={styles.circle}>
        <Mark size={72} />
      </View>
      <View style={styles.words}>
        <Text textBreakStrategy="simple" style={styles.name}>
          {t('brand')}
        </Text>
        <Text textBreakStrategy="simple" style={styles.line}>
          {t('brandLine')}
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: color.brand },
  // The sketch's translate(-50%, -60%): the circle sits 12px above the middle.
  circle: {
    position: 'absolute',
    top: '50%',
    left: '50%',
    marginTop: -72,
    marginLeft: -60,
    width: 120,
    height: 120,
    borderRadius: 60,
    backgroundColor: 'rgba(255,255,255,0.12)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  words: { position: 'absolute', left: 0, right: 0, bottom: 64, alignItems: 'center' },
  name: { ...typeStyle(22, font.bold), color: '#ffffff', letterSpacing: 0.5 },
  line: { ...typeStyle(13), color: '#ffffff', opacity: 0.85, marginTop: 2 },
});

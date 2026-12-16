import { Linking, StyleSheet, View } from 'react-native';
import { Text } from '../ui/text';
import { SafeAreaView } from 'react-native-safe-area-context';
import { channelNow, DOWNLOAD_URL, PLAY_LISTING_URL } from '../config';
import { t } from '../i18n';
import { newestAppUrl } from '../lib/app-download';
import { AmberButton, TextButton } from '../ui/buttons';
import { color, font, typeStyle, ui } from '../ui/theme';

/** SELLER-APP-PLAN SA-16: a too-old app sees one Update screen, and nothing else works until it updates. */
export function UpdateScreen(): React.JSX.Element {
  return (
    <SafeAreaView style={ui.screen}>
      <View style={styles.update}>
        <Text textBreakStrategy="simple" style={ui.title}>
          {t('updateTitle')}
        </Text>
        <Text textBreakStrategy="simple" style={styles.updateLead}>
          {t(channelNow() === 'play' ? 'updateLeadPlay' : 'updateLead')}
        </Text>
        <AmberButton
          style={{ marginTop: 8 }}
          label={t('update')}
          onPress={() => {
            // PL-16 (PLAY-RELEASE-PLAN §2): the Play build updates from its Play listing, never an APK.
            if (channelNow() === 'play') {
              void Linking.openURL(PLAY_LISTING_URL);
              return;
            }
            // SA-16, SA-33: the newest APK on the downloads bucket.
            void newestAppUrl(DOWNLOAD_URL, (url) => fetch(url)).then((url) =>
              Linking.openURL(url),
            );
          }}
        />
      </View>
    </SafeAreaView>
  );
}

/** O-11 (SELLER-APP-DESIGN §3.4): the order alert's question, asked once, in the tour's words. */
export function NotifyScreen(props: {
  onTurnOn: () => void;
  onLater: () => void;
}): React.JSX.Element {
  return (
    <SafeAreaView style={ui.screen}>
      <View style={[ui.pad, styles.grow]}>
        <Text textBreakStrategy="simple" style={ui.title}>
          {t('notifyTitle')}
        </Text>
        <Text textBreakStrategy="simple" style={ui.lead}>
          {t('notifyLead')}
        </Text>
      </View>
      <View style={styles.bar}>
        <AmberButton label={t('turnOn')} onPress={props.onTurnOn} />
        <View style={styles.later}>
          <TextButton label={t('later')} onPress={props.onLater} />
        </View>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  // PL-16 (the Update screen as drawn): 12dp under the status bar then 24dp in, 12dp between, the words 15/1.55.
  update: { paddingHorizontal: 20, paddingTop: 36, gap: 12 },
  updateLead: { ...typeStyle(15, font.regular, 1.55), color: color.onSurfaceVariant },
  grow: { flex: 1 },
  bar: { padding: 20, gap: 4 },
  later: { alignItems: 'center', paddingVertical: 14 },
});

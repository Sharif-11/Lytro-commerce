import { Linking, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { t } from '../i18n';
import { AmberButton, TextButton } from '../ui/buttons';
import { ui } from '../ui/theme';

/** Where a too-old app sends the seller (SA-16, SA-33): the download page until the Play listing exists. */
const UPDATE_URL = 'https://download.lytro.app';

/** SELLER-APP-PLAN SA-16: a too-old app sees one Update screen, and nothing else works until it updates. */
export function UpdateScreen(): React.JSX.Element {
  return (
    <SafeAreaView style={ui.screen}>
      <View style={ui.pad}>
        <Text textBreakStrategy="simple" style={ui.title}>
          {t('updateTitle')}
        </Text>
        <Text textBreakStrategy="simple" style={ui.lead}>
          {t('updateLead')}
        </Text>
        <AmberButton
          label={t('update')}
          onPress={() => {
            void Linking.openURL(UPDATE_URL);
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
  grow: { flex: 1 },
  bar: { padding: 20, gap: 4 },
  later: { alignItems: 'center', paddingVertical: 14 },
});

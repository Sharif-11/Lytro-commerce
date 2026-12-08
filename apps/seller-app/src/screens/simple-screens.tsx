import { Linking, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { t } from '../i18n';
import type { Me } from '../session/app-session';
import { MainButton, QuietButton } from '../ui/buttons';
import { color, ui } from '../ui/theme';

/** Where a too-old app sends the seller (SA-16, SA-33): the download page until the Play listing exists. */
const UPDATE_URL = 'https://download.lytro.app';

/** SELLER-APP-PLAN SA-16: a too-old app sees one Update screen, and nothing else works until it updates. */
export function UpdateScreen(): React.JSX.Element {
  return (
    <SafeAreaView style={ui.screen}>
      <View style={ui.pad}>
        <Text style={ui.title}>{t('updateTitle')}</Text>
        <Text style={ui.lead}>{t('updateLead')}</Text>
        <MainButton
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
        <Text style={ui.title}>{t('notifyTitle')}</Text>
        <Text style={ui.lead}>{t('notifyLead')}</Text>
      </View>
      <View style={styles.bar}>
        <MainButton label={t('turnOn')} onPress={props.onTurnOn} />
        <QuietButton label={t('later')} onPress={props.onLater} />
      </View>
    </SafeAreaView>
  );
}

/** TEN-31: someone in several shops picks one, as on the web's /shops. */
export function ShopPickerScreen(props: {
  shops: Me['shops'];
  onPick: (slug: string) => void;
}): React.JSX.Element {
  return (
    <SafeAreaView style={ui.screen}>
      <ScrollView contentContainerStyle={ui.pad}>
        <Text style={ui.title}>{t('pickShop')}</Text>
        {props.shops.map((shop) => (
          <Pressable
            key={shop.slug}
            accessibilityRole="button"
            style={styles.shop}
            onPress={() => {
              props.onPick(shop.slug);
            }}
          >
            <Text style={styles.shopName}>{shop.shopName}</Text>
            <Text style={styles.role}>{shop.role === 'owner' ? t('owner') : t('staff')}</Text>
          </Pressable>
        ))}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  grow: { flex: 1 },
  bar: { padding: 20, gap: 4 },
  shop: {
    backgroundColor: color.surfaceLowest,
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: color.outlineVariant,
  },
  shopName: { fontSize: 17, fontWeight: '600', color: color.onSurface },
  role: { fontSize: 14, color: color.onSurfaceVariant, marginTop: 2 },
});

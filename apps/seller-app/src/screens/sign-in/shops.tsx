import { MaterialIcons } from '@expo/vector-icons';
import { monogramLetter } from '@lytronix/validators/common';
import { Fragment } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Text } from '../../ui/text';
import { SafeAreaView } from 'react-native-safe-area-context';
import { shopHost } from '../../catalogue/rules';
import { SITE_URL } from '../../config';
import { t, useLanguage } from '../../i18n';
import type { Me } from '../../session/app-session';
import { AppBar } from '../../ui/brand-bar';
import { color, font, typeStyle, ui } from '../../ui/theme';
import { tileColour } from './rules';
import { useBack } from './staff';

/**
 * C-08 (the web's /shops, TEN-31): someone in several shops picks one -- each with its letter, its name, its address and
 * the person's role there. As on the web there is no "new shop" here (TEN-15); a shop can be changed later from the
 * menu.
 */
export function ShopPickerScreen(props: {
  shops: Me['shops'];
  onPick: (slug: string) => void;
  /** From the menu's বদলান: back to the shop it was opened in (the first launch has none, as drawn). */
  onBack?: () => void;
  /** The site the shops' addresses are on (the preview build draws the sketch's lytro.app). */
  site?: string;
}): React.JSX.Element {
  useLanguage();
  useBack(props.onBack);
  return (
    <SafeAreaView style={ui.screen} edges={['top', 'bottom']}>
      <ScrollView contentContainerStyle={styles.content}>
        <AppBar title="" {...(props.onBack ? { onBack: props.onBack } : {})} />
        <Text textBreakStrategy="simple" style={[ui.title, styles.title]}>
          {t('pickShop')}
        </Text>
        <View style={styles.card}>
          {props.shops.map((shop, at) => (
            <Fragment key={shop.slug}>
              {at > 0 ? <View style={styles.divider} /> : null}
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={shop.shopName}
                android_ripple={{ color: 'rgba(22,29,28,0.08)' }}
                onPress={() => {
                  props.onPick(shop.slug);
                }}
                style={styles.row}
              >
                <View style={[styles.tile, { backgroundColor: tileColour(shop.slug) }]}>
                  <Text textBreakStrategy="simple" style={styles.letter}>
                    {monogramLetter(shop.shopName, shop.slug)}
                  </Text>
                </View>
                <View style={styles.words}>
                  <Text textBreakStrategy="simple" style={styles.name} numberOfLines={1}>
                    {shop.shopName}
                  </Text>
                  <Text textBreakStrategy="simple" style={styles.sub} numberOfLines={1}>
                    {`${shopHost(shop.slug, null, props.site ?? SITE_URL)} · ${shop.role === 'owner' ? t('owner') : t('staff')}`}
                  </Text>
                </View>
                <MaterialIcons name="chevron-right" size={20} color={color.onSurfaceVariant} />
              </Pressable>
            </Fragment>
          ))}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  content: { paddingBottom: 24 },
  title: { paddingHorizontal: 20, paddingBottom: 14 },
  card: { marginHorizontal: 16, borderRadius: 16, backgroundColor: color.surfaceLow },
  divider: {
    height: 1,
    backgroundColor: color.outlineVariant,
    marginHorizontal: 16,
    opacity: 0.7,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingVertical: 14,
    paddingHorizontal: 16,
    minHeight: 56,
  },
  tile: {
    width: 48,
    height: 48,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  letter: { ...typeStyle(20, font.bold, 1.2), color: '#fff' },
  words: { flex: 1, minWidth: 0 },
  name: { ...typeStyle(16, font.medium, 1.35) },
  sub: { ...typeStyle(13, font.regular, 1.4), color: color.onSurfaceVariant },
});

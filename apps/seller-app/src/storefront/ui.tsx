import { MaterialIcons } from '@expo/vector-icons';
import { STOREFRONT_THEMES } from '@lytronix/validators/common';
import type { StorefrontThemeKey } from '@lytronix/validators/storefront';
import { ActivityIndicator, Image, Modal, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { FootBar } from '../billing/ui';
import { IconButton, T } from '../hub/ui/kit';
import { openLink } from '../lib/custom-tab';
import { color } from '../ui/theme';
import { WebView } from '../web/webview';
import type { SectionIcon } from './rules';
import { sw } from './words';

/** A section's icon (F-24's rows, the add sheet, Publish's changes), in Material's glyphs. */
export function SectionGlyph(props: {
  icon: SectionIcon;
  size?: number;
  tint?: string;
}): React.JSX.Element {
  return (
    <MaterialIcons name={props.icon} size={props.size ?? 20} color={props.tint ?? color.primary} />
  );
}

/**
 * SB-12 (F-23's প্রিভিউ, F-24's প্রিভিউ): the shop drawn from the draft, through its short-lived signed link, over the
 * whole screen inside the app, as the web's FullPreview on a phone. Its foot carries what the screen offers there.
 */
export function ShopPreview(props: {
  open: boolean;
  url: string | null;
  heading?: string;
  foot?: React.ReactNode;
  onClose: () => void;
}): React.JSX.Element {
  return (
    <Modal visible={props.open} animationType="slide" onRequestClose={props.onClose}>
      <SafeAreaView style={styles.preview} edges={['top']}>
        <View style={styles.previewBar}>
          <IconButton icon="close" label={sw('sdClosePreview')} onPress={props.onClose} />
          <T size={16} weight={600} lines={1} style={{ flex: 1 }}>
            {props.heading ?? sw('sdLiveDraft')}
          </T>
        </View>
        {props.url ? (
          <WebView
            source={{ uri: props.url }}
            style={{ flex: 1 }}
            // Item 4: a link the shop opens in a new window (its WhatsApp, its page) leaves by linkWay, not the browser app.
            onOpenWindow={(event) => {
              openLink(event.nativeEvent.targetUrl);
            }}
          />
        ) : (
          <View style={styles.waiting}>
            <ActivityIndicator color={color.primary} />
          </View>
        )}
        {props.foot ? <FootBar>{props.foot}</FootBar> : null}
      </SafeAreaView>
    </Modal>
  );
}

/** SB-12: the preview's address on the shop's Lytro address; `theme` shows a theme over the draft without saving it. */
export function previewUrl(
  shopHostName: string,
  token: string,
  version: number,
  theme?: StorefrontThemeKey | null,
): string {
  const tried = theme ? `&theme=${theme}` : '';
  return `https://${shopHostName}/preview?t=${encodeURIComponent(token)}&v=${String(version)}${tried}`;
}

/**
 * F-23: a theme's picture -- the top of its sample shop on a phone, as the web's gallery shows it (the dashboard's
 * storefront-themes pictures), over the theme's own hero colour; with no picture (the preview build), the sketch's
 * drawing of it: its colour, a light bar and its accent's pill.
 */
export function ThemePicture(props: {
  theme: StorefrontThemeKey;
  uri: string | null;
  height: number;
}): React.JSX.Element {
  const tokens = STOREFRONT_THEMES[props.theme].tokens;
  const ground = solidOf(tokens['hero-bg']) ?? color.surfaceContainer;
  return (
    <View style={[styles.picture, { height: props.height, backgroundColor: ground }]}>
      {props.uri ? (
        <Image source={{ uri: props.uri }} style={StyleSheet.absoluteFill} resizeMode="cover" />
      ) : (
        <>
          <View style={styles.pictureBar} />
          <View
            style={[
              styles.picturePill,
              { backgroundColor: solidOf(tokens['accent']) ?? color.accent },
            ]}
          />
        </>
      )}
    </View>
  );
}

/** A theme token as one colour: itself, or a gradient's first colour (React Native draws no CSS gradient). */
export function solidOf(css: string | undefined): string | null {
  if (!css) return null;
  return /#[0-9a-f]{6}\b/i.exec(css)?.[0] ?? null;
}

const styles = StyleSheet.create({
  preview: { flex: 1, backgroundColor: color.surface },
  previewBar: { height: 56, flexDirection: 'row', alignItems: 'center', gap: 4, paddingLeft: 4 },
  waiting: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  picture: { overflow: 'hidden' },
  pictureBar: {
    position: 'absolute',
    left: 10,
    right: 10,
    top: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: 'rgba(255,255,255,0.6)',
  },
  picturePill: {
    position: 'absolute',
    left: 10,
    bottom: 10,
    width: 60,
    height: 18,
    borderRadius: 9,
  },
});

import { STOREFRONT_THEMES } from '@lytronix/validators/common';
import type { StorefrontThemeKey } from '@lytronix/validators/storefront';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { shopHost } from '../../catalogue/rules';
import { APP_HOST, SITE_URL } from '../../config';
import { failureOf, useHub, useLoad } from '../../hub/hub-context';
import { allows } from '../../hub/rules';
import { ErrorNote, LoadFailed } from '../../hub/ui/failure';
import { Btn, Icon, SkeletonRows, T } from '../../hub/ui/kit';
import { currentLanguage, useLanguage } from '../../i18n';
import { Lead, Page } from '../../settings/kit';
import { color } from '../../ui/theme';
import { usePreviewToken, useDraftDesign } from '../draft';
import type { StorefrontEditor } from '../model';
import { themeName } from '../rules';
import { ShopPreview, ThemePicture, previewUrl } from '../ui';
import { sw } from '../words';

const THEMES = Object.values(STOREFRONT_THEMES);

/**
 * F-23: the themes (the web's settings/storefront/design/themes, SB-7): the five, each as its sample shop looks. A tap
 * picks one, প্রিভিউ shows the shop in it without touching the draft, and "{{name}} থিম নিন" puts it in the draft on the
 * colour set chosen under the gallery, keeping the words, photos and sections. Shoppers see it once it is published.
 */
export function ThemesScreen(): React.JSX.Element {
  const hub = useHub();
  const read = useLoad(() => hub.storefront.editor(), []);
  if (!read.data) {
    return (
      <Page title={sw('sThemes')}>
        {read.error ? (
          <LoadFailed
            title={sw('loadFailed')}
            failure={failureOf(read.error)}
            onRetry={read.reload}
          />
        ) : (
          <SkeletonRows rows={4} />
        )}
      </Page>
    );
  }
  return <Themes editor={read.data} />;
}

function Themes(props: { editor: StorefrontEditor }): React.JSX.Element {
  const hub = useHub();
  const language = useLanguage();
  const draft = useDraftDesign(hub.storefront, props.editor);
  const [picked, setPicked] = useState<StorefrontThemeKey>(props.editor.design.theme);
  const [palette, setPalette] = useState(props.editor.design.palette);
  const [previewing, setPreviewing] = useState(false);
  const token = usePreviewToken(hub.storefront, previewing);
  const host = shopHost(hub.slug, null, SITE_URL);
  const current = draft.design.theme;

  const use = (): void => {
    draft.change({ ...draft.design, theme: picked, palette });
    setPreviewing(false);
    hub.toast(sw('sdThemeUsed', { name: themeName(picked, currentLanguage()) }));
  };

  return (
    <ThemesBody
      current={current}
      currentPalette={draft.design.palette}
      picked={picked}
      palette={palette}
      pictures={(theme) => `${APP_HOST}/storefront-themes/${theme}-${language}.jpg`}
      manage={allows(hub.viewer, 'settings:manage')}
      failure={draft.error ? failureOf(draft.error) : null}
      onPick={(theme) => {
        setPicked(theme);
        setPalette(theme === current ? draft.design.palette : 0);
      }}
      onPalette={(at) => {
        setPalette(at);
        if (picked === current && at !== draft.design.palette)
          draft.change({ ...draft.design, palette: at });
      }}
      onPreview={() => {
        setPreviewing(true);
      }}
      onUse={use}
      over={
        <ShopPreview
          open={previewing}
          url={token ? previewUrl(host, token, draft.saved, picked) : null}
          heading={sw('sdTrying', { name: themeName(picked, language) })}
          onClose={() => {
            setPreviewing(false);
          }}
          foot={
            picked === current ? null : (
              <>
                <Btn
                  tone="outline"
                  label={sw('cancel')}
                  onPress={() => {
                    setPreviewing(false);
                  }}
                  style={{ flex: 1 }}
                />
                <Btn
                  label={sw('sdUseTheme', { name: themeName(picked, language) })}
                  onPress={use}
                  style={{ flex: 1.3 }}
                />
              </>
            )
          }
        />
      }
    />
  );
}

/** F-23 as drawn (the preview build draws it with the sketch's values and no pictures). */
export function ThemesBody(props: {
  current: StorefrontThemeKey;
  currentPalette: number;
  picked: StorefrontThemeKey;
  palette: number;
  pictures: ((theme: StorefrontThemeKey) => string) | null;
  manage: boolean;
  failure: ReturnType<typeof failureOf> | null;
  onPick: (theme: StorefrontThemeKey) => void;
  onPalette: (palette: number) => void;
  onPreview: () => void;
  onUse: () => void;
  over?: React.ReactNode;
}): React.JSX.Element {
  const language = useLanguage();
  const chosen = STOREFRONT_THEMES[props.picked];
  return (
    <Page
      title={sw('sThemes')}
      over={props.over}
      foot={
        <>
          <Btn
            tone="outline"
            label={sw('sdPreview')}
            onPress={props.onPreview}
            style={{ flex: 1 }}
          />
          <Btn
            label={sw('sdUseTheme', { name: chosen.name[language] })}
            disabled={!props.manage || props.picked === props.current}
            onPress={props.onUse}
            style={{ flex: 1.3 }}
          />
        </>
      }
    >
      <ErrorNote failure={props.failure} />
      <View style={styles.grid}>
        {THEMES.map((theme) => {
          const on = theme.key === props.picked;
          return (
            <Pressable
              key={theme.key}
              accessibilityRole="radio"
              accessibilityState={{ selected: on }}
              accessibilityLabel={theme.name[language]}
              onPress={() => {
                props.onPick(theme.key);
              }}
              style={styles.card}
            >
              <View style={[styles.cardInside, on ? null : styles.cardOff]}>
                <ThemePicture
                  theme={theme.key}
                  uri={props.pictures ? props.pictures(theme.key) : null}
                  height={120}
                />
                <View style={styles.name}>
                  <T size={13.5} weight={700} line={1.45} style={{ flex: 1 }} lines={1}>
                    {theme.name[language]}
                  </T>
                  {on ? <Icon name="check" size={20} color={color.primary} /> : null}
                </View>
              </View>
              {/* The sketch's ring sits outside the card (a box shadow), taking no room. */}
              {on ? <View style={styles.ring} pointerEvents="none" /> : null}
            </Pressable>
          );
        })}
      </View>
      <View style={styles.palettes}>
        <T size={13} weight={700} color={color.onSurfaceVariant} style={{ flex: 1 }}>
          {`${chosen.name[language]} · ${sw('sdPaletteN', { n: props.palette + 1 })}`}
        </T>
        {chosen.swatches.map((swatch, at) => (
          <Pressable
            key={swatch}
            accessibilityRole="radio"
            accessibilityLabel={sw('sdPaletteN', { n: at + 1 })}
            accessibilityState={{ selected: at === props.palette }}
            disabled={!props.manage}
            hitSlop={6}
            onPress={() => {
              props.onPalette(at);
            }}
            style={[styles.dot, at === props.palette ? styles.dotOn : null]}
          >
            <View style={[styles.dotFill, { backgroundColor: swatch }]} />
          </Pressable>
        ))}
      </View>
      <Lead size={12.5} line={1.45}>
        {sw('sdThemesNote')}
      </Lead>
    </Page>
  );
}

const styles = StyleSheet.create({
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    paddingHorizontal: 16,
  },
  card: { width: 159 },
  cardInside: { borderRadius: 16, overflow: 'hidden', backgroundColor: color.surfaceLowest },
  cardOff: { elevation: 1 },
  ring: {
    position: 'absolute',
    top: -2.5,
    left: -2.5,
    right: -2.5,
    bottom: -2.5,
    borderRadius: 18.5,
    borderWidth: 2.5,
    borderColor: color.primary,
  },
  name: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 8,
    paddingHorizontal: 10,
  },
  palettes: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingTop: 14,
    paddingHorizontal: 20,
    paddingBottom: 6,
  },
  dot: { width: 30, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center' },
  dotOn: { borderWidth: 2, borderColor: color.primary },
  dotFill: { width: 22, height: 22, borderRadius: 11 },
});

import { useFocusEffect, useNavigation, type NavigationProp } from '@react-navigation/native';
import { useCallback, useState } from 'react';
import { Linking, Share, StyleSheet, View } from 'react-native';
import { copyText } from '../../../modules/lytro-share/src';
import { shopHost } from '../../catalogue/rules';
import { Dialog, DialogButton } from '../../catalogue/ui';
import { SITE_URL } from '../../config';
import { failureOf, useHub, useLoad, type RootParams } from '../../hub/hub-context';
import { allows } from '../../hub/rules';
import { LoadFailed } from '../../hub/ui/failure';
import { Btn, SkeletonRows, T } from '../../hub/ui/kit';
import { currentLanguage } from '../../i18n';
import { Page, SetRow, SwitchRow } from '../../settings/kit';
import { HANG, color } from '../../ui/theme';
import type { DomainView, StorefrontSettings } from '../model';
import { domainLine, themeName, withTag, wordsText } from '../rules';
import type { StorefrontThemeKey } from '@lytronix/validators/storefront';
import { sw } from '../words';

type Nav = NavigationProp<RootParams>;

/**
 * F-22: the storefront (the web's settings/storefront, §7.29): the shop's link with কপি, শেয়ার and খুলুন, the switch
 * (SFT-16: off, the link shows "এখানে কিছু নেই", asked first; on at once), and the rows to the design, its themes and
 * the shop's own domain.
 */
export function StorefrontScreen(): React.JSX.Element {
  const hub = useHub();
  const navigation = useNavigation<Nav>();
  const settings = useLoad(() => hub.storefront.settings(), []);
  const domain = useLoad(() => hub.storefront.domain(), []);
  const editor = useLoad(() => hub.storefront.editor(), []);
  const [on, setOn] = useState<boolean | null>(null);
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const host = shopHost(hub.slug, hub.me?.tenant?.ownDomain ?? null, SITE_URL);
  const manage = allows(hub.viewer, 'settings:manage');

  useFocusEffect(
    useCallback(() => {
      domain.reload();
      editor.reload();
    }, []),
  );

  const turn = (next: boolean): void => {
    setBusy(true);
    hub.storefront
      .turn(next)
      .then((saved) => {
        setOn(saved.storefrontEnabled);
        setAsking(false);
        hub.toast(sw(next ? 'sfOned' : 'sfOffed'));
      })
      .catch((error: unknown) => {
        hub.toast(failureOf(error).text);
      })
      .finally(() => {
        setBusy(false);
      });
  };

  if (!settings.data) {
    return (
      <Page title={sw('sStore')}>
        {settings.error ? (
          <LoadFailed
            title={sw('loadFailed')}
            failure={failureOf(settings.error)}
            onRetry={settings.reload}
          />
        ) : (
          <SkeletonRows rows={4} />
        )}
      </Page>
    );
  }

  return (
    <StorefrontBody
      host={host}
      settings={{ ...settings.data, storefrontEnabled: on ?? settings.data.storefrontEnabled }}
      domain={domain.data}
      theme={editor.data?.design.theme ?? null}
      busy={busy || !manage}
      onCopy={() => {
        if (copyText(withTag(`https://${host}`, 'copy'))) hub.toast(sw('sfCopied'));
      }}
      onShare={() => {
        void Share.share({ message: withTag(`https://${host}`, 'copy') });
      }}
      onOpen={() => {
        // VISIT-COUNTER-PLAN §4: the seller's own visit carries the marker, so it isn't counted.
        hub.storefront
          .openMarker()
          .then((marker) => withParam(`https://${host}`, 'lt', marker))
          .catch(() => `https://${host}`)
          .then((url) => Linking.openURL(url))
          .catch(() => undefined);
      }}
      onSwitch={(next) => {
        if (next) turn(true);
        else setAsking(true);
      }}
      onDesign={() => {
        navigation.navigate('StorefrontDesign');
      }}
      onThemes={() => {
        navigation.navigate('StorefrontThemes');
      }}
      onDomain={() => {
        navigation.navigate('StorefrontDomain');
      }}
      over={
        <Dialog
          open={asking}
          title={sw('sfOffTitle')}
          body={sw('sfOffCons', { address: host })}
          onClose={() => {
            setAsking(false);
          }}
        >
          <DialogButton
            label={sw('sfTurnOff')}
            tone="danger"
            busy={busy}
            onPress={() => {
              turn(false);
            }}
          />
          <DialogButton
            label={sw('cancel')}
            tone="text"
            onPress={() => {
              setAsking(false);
            }}
          />
        </Dialog>
      }
    />
  );
}

/** A link with one more query word. */
function withParam(url: string, name: string, value: string): string {
  return `${url}${url.includes('?') ? '&' : '?'}${name}=${encodeURIComponent(value)}`;
}

/** F-22 as drawn, from what the screen read (the preview build draws it with the sketch's values). */
export function StorefrontBody(props: {
  host: string;
  settings: StorefrontSettings;
  domain: DomainView | null;
  theme: StorefrontThemeKey | null;
  busy: boolean;
  onCopy: () => void;
  onShare: () => void;
  onOpen: () => void;
  onSwitch: (on: boolean) => void;
  onDesign: () => void;
  onThemes: () => void;
  onDomain: () => void;
  over?: React.ReactNode;
}): React.JSX.Element {
  const on = props.settings.storefrontEnabled;
  return (
    <Page title={sw('sStore')} over={props.over}>
      <View style={styles.card}>
        <View style={styles.cardHead}>
          {/* Kept whole: Android dropped its স্টোরফ্রন্ট (the polish, F-22). */}
          <T size={12} color={color.onSurfaceVariant} line={1.45} clip>
            {sw('sfLink')}
          </T>
          {on ? null : (
            <T size={12} weight={600} color={color.onSurfaceVariant}>
              {sw('sfOffTag')}
            </T>
          )}
        </View>
        <T size={16} weight={600} line={1.17} style={styles.host}>
          {props.host}
        </T>
        <View style={styles.buttons}>
          <Btn small tone="outline" label={`${sw('copy')}${HANG}`} onPress={props.onCopy} />
          <Btn small tone="outline" label={`${sw('sfShare')}${HANG}`} onPress={props.onShare} />
          <Btn small tone="outline" label={`${sw('sfOpen')}${HANG}`} onPress={props.onOpen} />
        </View>
      </View>
      <SwitchRow
        title={sw('sfSwitch')}
        sub={sw(on ? 'sfSwitchOn' : 'sfSwitchOff')}
        on={on}
        disabled={props.busy}
        onChange={props.onSwitch}
      />
      <SetRow
        icon="auto-awesome"
        title={sw('sDesign')}
        sub={sw('sdRowLine')}
        onPress={props.onDesign}
      />
      <SetRow
        icon="image"
        title={sw('sThemes')}
        sub={props.theme ? sw('sdTheme', { name: themeName(props.theme, currentLanguage()) }) : ' '}
        onPress={props.onThemes}
      />
      <SetRow
        icon="link"
        title={sw('sDomain')}
        sub={props.domain ? wordsText(domainLine(props.domain)) : ' '}
        onPress={props.onDomain}
      />
    </Page>
  );
}

const styles = StyleSheet.create({
  card: {
    marginHorizontal: 16,
    marginBottom: 10,
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderRadius: 16,
    backgroundColor: color.surfaceLowest,
  },
  cardHead: { flexDirection: 'row', justifyContent: 'space-between' },
  // The sketch's `font: 600 16px Roboto`: the shorthand sets Roboto's own line height (1.17), not the page's 1.45, and
  // Android draws Roboto's 600 as its regular, so bold (the polish, F-22).
  host: { fontFamily: 'sans-serif', fontWeight: '700' },
  buttons: { flexDirection: 'row', gap: 8, marginTop: 8 },
});

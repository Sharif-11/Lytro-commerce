import { MaterialIcons } from '@expo/vector-icons';
import { Pressable, StyleSheet, View } from 'react-native';
import { Text } from './text';
import { SITE_URL } from '../config';
import { openInTab } from '../lib/custom-tab';
import { richParts, t, useLanguage } from '../i18n';
import { color, HANG, typeStyle } from './theme';

/**
 * A line's words, each with the space after it, so the words can sit side by side and wrap like text; a word with no
 * space after it (a link's last, the line's last) ends with a hair space, so Android never drops its last letter (HANG).
 */
function wordsOf(text: string): string[] {
  return (text.match(/\S+\s*|\s+/g) ?? []).map((word) => (/\s$/.test(word) ? word : word + HANG));
}

const LINKS: Record<string, string> = {
  terms: `${SITE_URL}/terms`,
  privacy: `${SITE_URL}/privacy`,
};

/**
 * SELLER-APP-PLAN SA-18, the web's LEG-01 (the owner, 2026-11-17): accepting the terms and the privacy policy is a box,
 * ticked as the screen opens (sketch O-01). Nothing goes on while it's unticked, and a line under it says why. The two
 * names open the site's pages.
 */
export function TermsBox(props: {
  agreed: boolean;
  onChange: (agreed: boolean) => void;
  /** The room above the box: 18 under O-01's Facebook row, 8 on O-01b and 10 on O-01d. */
  top?: number;
  /** E2 (C-10): the words, the welcome's by default. */
  words?: 'terms' | 'takeTerms';
  /** E2 (C-10): the box drawn as its tonal card, 14 inside, the words at 14. */
  card?: boolean;
}): React.JSX.Element {
  useLanguage();
  const toggle = (): void => {
    props.onChange(!props.agreed);
  };
  return (
    <View>
      <Pressable
        accessibilityRole="checkbox"
        accessibilityState={{ checked: props.agreed }}
        onPress={toggle}
        style={[
          styles.row,
          props.top === undefined ? null : { paddingTop: props.top },
          props.card ? styles.card : null,
        ]}
      >
        <View style={[styles.box, props.agreed ? styles.ticked : styles.empty]}>
          {props.agreed ? <MaterialIcons name="check" size={16} color={color.onPrimary} /> : null}
        </View>
        {/* Words, not nested spans: on Android (React Native 0.88) a pressable span inside a Text loses the underline the
            sketch draws, so each word is its own Text and the line wraps between words. */}
        <View style={styles.words}>
          {richParts(t(props.words ?? 'terms')).flatMap((part, index) =>
            wordsOf(part.text).map((word, at) =>
              part.link === null ? (
                <Text
                  textBreakStrategy="simple"
                  key={`${String(index)}-${String(at)}`}
                  style={[styles.text, props.card ? styles.cardText : null]}
                >
                  {word}
                </Text>
              ) : (
                <Text
                  textBreakStrategy="simple"
                  key={`${String(index)}-${String(at)}`}
                  style={[styles.text, props.card ? styles.cardText : null, styles.link]}
                  onPress={() => {
                    const url = part.link === null ? undefined : LINKS[part.link];
                    if (url) openInTab(url);
                  }}
                >
                  {word}
                </Text>
              ),
            ),
          )}
        </View>
      </Pressable>
      {props.agreed ? null : (
        <Text textBreakStrategy="simple" style={styles.needed} accessibilityRole="alert">
          {t('termsNeeded')}
        </Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    paddingTop: 18,
    paddingHorizontal: 24,
  },
  box: {
    width: 20,
    height: 20,
    borderRadius: 4,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ticked: { backgroundColor: color.primary },
  card: {
    marginHorizontal: 16,
    paddingTop: 14,
    paddingBottom: 14,
    paddingHorizontal: 14,
    borderRadius: 16,
    backgroundColor: color.surfaceLow,
    gap: 12,
  },
  cardText: { fontSize: 14, lineHeight: 21 },
  empty: { borderWidth: 2, borderColor: color.onSurfaceVariant },
  words: { flex: 1, flexDirection: 'row', flexWrap: 'wrap' },
  text: typeStyle(13, undefined, 1.5),
  link: { color: color.primary, textDecorationLine: 'underline' },
  needed: { ...typeStyle(13), color: color.error, paddingHorizontal: 24, paddingTop: 6 },
});

import { MaterialIcons } from '@expo/vector-icons';
import * as SecureStore from 'expo-secure-store';
import { Image, Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { Text } from './text';
import { t, useLanguage, words, type Language } from '../i18n';
import { MARK_PNG } from './mark-image';
import { color, font, typeStyle } from './theme';

/** Where the seller's language choice is kept (Bangla until the EN chip is tapped). */
export const LANGUAGE_KEY = 'lytro.language';

/** The kept choice, read once as the app opens. */
export async function loadLanguage(): Promise<void> {
  const kept = await SecureStore.getItemAsync(LANGUAGE_KEY);
  if (kept === 'en' || kept === 'bn') words.set(kept);
}

/** The sketch's `mark()`: Lytro's tick, white, on the brand's tile or the splash. */
export function Mark(props: { size: number }): React.JSX.Element {
  return (
    <Image
      source={{ uri: MARK_PNG }}
      style={{ width: props.size, height: props.size }}
      accessibilityIgnoresInvertColors
    />
  );
}

/** The `.chip` with EN (or বাং): the language switch, drawn on the sign-in screens' bar and O-01b's brand line. */
export function LanguageChip(props: { style?: StyleProp<ViewStyle> } = {}): React.JSX.Element {
  const language = useLanguage();
  const next: Language = language === 'bn' ? 'en' : 'bn';
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={t('languageChipLabel')}
      hitSlop={{ top: 9, bottom: 9 }}
      onPress={() => {
        words.set(next);
        void SecureStore.setItemAsync(LANGUAGE_KEY, next);
      }}
      style={[styles.chip, props.style]}
    >
      <Text textBreakStrategy="simple" style={styles.chipText}>
        {t('languageChip')}
      </Text>
    </Pressable>
  );
}

/**
 * The sketch's `oTop(step, total, back)`, the sign-in and sign-up screens' bar: back (or none on the first screen),
 * the mark's tile with লিট্রো, the language chip, and under it the steps' bar when a step is given.
 */
export function BrandBar(props: {
  onBack?: () => void;
  step?: number;
  total?: number;
}): React.JSX.Element {
  useLanguage();
  const { step = 0, total = 4 } = props;
  return (
    <>
      <View style={styles.bar}>
        {props.onBack ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('back')}
            onPress={props.onBack}
            style={styles.back}
            android_ripple={{ color: 'rgba(22,29,28,0.12)', borderless: true, radius: 24 }}
          >
            <MaterialIcons name="arrow-back" size={24} color={color.onSurface} />
          </Pressable>
        ) : (
          <View style={styles.noBack} />
        )}
        <View style={styles.brand}>
          <View style={styles.tile}>
            <Mark size={16} />
          </View>
          <Text textBreakStrategy="simple" style={styles.name}>
            {t('brand')}
          </Text>
        </View>
        <LanguageChip />
      </View>
      {step > 0 ? (
        <View style={styles.steps}>
          {Array.from({ length: total }, (_, index) => (
            <View key={index} style={[styles.stepBar, index < step && styles.stepDone]} />
          ))}
        </View>
      ) : null}
    </>
  );
}

/**
 * The sketch's `bar(title)`: the plain top app bar with back and a title (C-05); without back (`bar(t, { back: false })`,
 * G-35 and C-08), the title stands 16 from the edge.
 */
export function AppBar(props: { title: string; onBack?: () => void }): React.JSX.Element {
  return (
    <View style={[styles.appBar, props.onBack ? null : { paddingLeft: 16 }]}>
      {props.onBack ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('back')}
          onPress={props.onBack}
          style={styles.back}
          android_ripple={{ color: 'rgba(22,29,28,0.12)', borderless: true, radius: 24 }}
        >
          <MaterialIcons name="arrow-back" size={24} color={color.onSurface} />
        </Pressable>
      ) : null}
      <Text textBreakStrategy="simple" style={styles.appBarTitle} numberOfLines={1}>
        {props.title}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    height: 56,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingLeft: 4,
    paddingRight: 4,
  },
  back: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center' },
  noBack: { width: 12 },
  brand: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8 },
  tile: {
    width: 28,
    height: 28,
    borderRadius: 8,
    backgroundColor: color.brand,
    alignItems: 'center',
    justifyContent: 'center',
  },
  name: typeStyle(17, font.bold),
  chip: {
    height: 30,
    paddingHorizontal: 12,
    marginRight: 12,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: color.outlineVariant,
    backgroundColor: color.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  chipText: { ...typeStyle(13.5, font.medium), color: color.onSurfaceVariant },
  steps: { flexDirection: 'row', gap: 6, paddingHorizontal: 20, paddingBottom: 6 },
  stepBar: { flex: 1, height: 4, borderRadius: 2, backgroundColor: color.secondaryContainer },
  stepDone: { backgroundColor: color.primary },
  appBar: {
    height: 64,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingLeft: 4,
    paddingRight: 4,
  },
  appBarTitle: { ...typeStyle(20, font.medium), lineHeight: 28, flex: 1 },
});

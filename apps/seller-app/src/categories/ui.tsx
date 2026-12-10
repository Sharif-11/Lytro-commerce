import { Pressable, StyleSheet, TextInput, View } from 'react-native';
import { IconButton, Icon, T } from '../hub/ui/kit';
import { Switch, Tag } from '../settings/kit';
import { color, font } from '../ui/theme';
import type { AttributeDataType, CatalogueScope, Category } from './model';
import { productsLine } from './rules';
import { kw } from './words';

/** The web's StatusTag tones as the sketch's `.st` draws them. */
const TONE = {
  neutral: ['#ececec', '#3d3d3d'],
  info: ['#dde8ff', '#0b3a7a'],
  ok: ['#dcf2dc', '#14521a'],
} as const;

export function ToneTag(props: { label: string; tone: keyof typeof TONE }): React.JSX.Element {
  const [bg, fg] = TONE[props.tone];
  return <Tag label={props.label} bg={bg} fg={fg} />;
}

/** ATL-01: the library's (shared by every shop) or the shop's own, as a row's tag says it. */
export function ScopeTag(props: { scope: CatalogueScope }): React.JSX.Element {
  return props.scope === 'shop' ? (
    <ToneTag label={kw('own')} tone="info" />
  ) : (
    <ToneTag label={kw('library')} tone="neutral" />
  );
}

/** Each attribute type's icon (the web's ATTRIBUTE_ICONS, in Material's glyphs). */
export const ATTRIBUTE_ICONS: Record<AttributeDataType, string> = {
  enum_single: 'radio-button-checked',
  enum_multi: 'checklist',
  number_with_unit: 'straighten',
  text: 'short-text',
  boolean: 'toggle-on',
};

/**
 * One category of the tree (F-29's `c()`, the web's phone row): indented by its level with └ under its parent, its name
 * with Hidden, the shop type it behaves like and New, its products; the switch that shows or hides it at once, and its
 * ⋯ menu for whoever may change products. The row opens its sheet.
 */
export function CategoryRow(props: {
  category: Category;
  depth: number;
  behaves: string | null;
  fresh: boolean;
  manage: boolean;
  onOpen: () => void;
  onVisible: (visible: boolean) => void;
  onMenu: () => void;
}): React.JSX.Element {
  const category = props.category;
  return (
    <Pressable
      accessibilityRole="button"
      disabled={!props.manage}
      onPress={props.onOpen}
      android_ripple={{ color: 'rgba(22,29,28,0.08)' }}
      style={[
        styles.row,
        { paddingLeft: 16 + (props.depth - 1) * 28 },
        props.fresh ? { backgroundColor: '#e6f4f1' } : null,
      ]}
    >
      {props.depth > 1 ? (
        <T size={15} color={color.outlineVariant}>
          └
        </T>
      ) : null}
      <View style={styles.tx}>
        <View style={styles.titleLine}>
          <T size={15} weight={500} line={1.35}>
            {category.name}
          </T>
          {category.visible ? null : <ToneTag label={kw('hidden')} tone="neutral" />}
          {props.behaves ? (
            <ToneTag label={kw('behaves', { type: props.behaves })} tone="info" />
          ) : null}
          {props.fresh ? <ToneTag label={kw('freshTag')} tone="ok" /> : null}
        </View>
        <T size={13} color={color.onSurfaceVariant} line={1.4}>
          {productsLine(category.productCount)}
        </T>
      </View>
      <View style={styles.switch} pointerEvents={props.manage ? 'auto' : 'none'}>
        <Switch
          on={category.visible}
          label={kw('catVisible')}
          onChange={(visible) => {
            if (props.manage) props.onVisible(visible);
          }}
        />
      </View>
      {props.manage ? (
        <IconButton
          icon="more"
          label={kw('more', { name: category.name })}
          onPress={props.onMenu}
        />
      ) : null}
    </Pressable>
  );
}

/** The last row: the products filed in no category. It neither moves nor takes one. */
export function UncategorizedRow(props: { count: number }): React.JSX.Element {
  return (
    <View style={[styles.row, { paddingLeft: 16 }]}>
      <View style={styles.tx}>
        <T size={15} weight={500} line={1.35}>
          {kw('uncategorized')}
        </T>
        <T size={13} color={color.onSurfaceVariant} line={1.4}>
          {productsLine(props.count)}
        </T>
      </View>
    </View>
  );
}

/**
 * A choice in a list (the web's ChoiceRow): a radio, its title and why it can't be chosen, indented by its level, greyed
 * when it can't.
 */
export function ChoiceRow(props: {
  on: boolean;
  title: string;
  sub?: string | null;
  indent?: number;
  disabled?: boolean;
  onPress: () => void;
}): React.JSX.Element {
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityState={{ checked: props.on, disabled: props.disabled === true }}
      disabled={props.disabled}
      onPress={props.onPress}
      style={[
        styles.choice,
        { paddingLeft: 20 + (props.indent ?? 0) },
        props.disabled ? { opacity: 0.45 } : null,
      ]}
    >
      <View style={[styles.radio, props.on ? styles.radioOn : null]} />
      <View style={styles.tx}>
        <T size={15} weight={500} line={1.35}>
          {props.title}
        </T>
        {props.sub ? (
          <T size={12.5} color={color.onSurfaceVariant}>
            {props.sub}
          </T>
        ) : null}
      </View>
    </Pressable>
  );
}

/** The attributes' search box: a rounded field with the search glyph, 16dp from the sides. */
export function SearchBox(props: {
  value: string;
  placeholder: string;
  onChange: (text: string) => void;
}): React.JSX.Element {
  return (
    <View style={styles.search}>
      <Icon name="search" size={20} color={color.onSurfaceVariant} />
      <TextInput
        value={props.value}
        onChangeText={props.onChange}
        placeholder={props.placeholder}
        placeholderTextColor={color.onSurfaceVariant}
        returnKeyType="search"
        style={styles.searchInput}
      />
      {props.value !== '' ? (
        <Pressable
          accessibilityLabel="clear"
          hitSlop={8}
          onPress={() => {
            props.onChange('');
          }}
        >
          <Icon name="close" size={20} color={color.onSurfaceVariant} />
        </Pressable>
      ) : null}
    </View>
  );
}

/** A removable value (a set's option, a suggested attribute): its name and ×. */
export function ValueChip(props: { label: string; onRemove: () => void }): React.JSX.Element {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={props.label}
      onPress={props.onRemove}
      style={styles.valueChip}
    >
      <T size={13.5} weight={500} color={color.onSecondaryContainer} lines={1}>
        {props.label}
      </T>
      <Icon name="close" size={14} color={color.onSecondaryContainer} />
    </Pressable>
  );
}

/** A small heading inside a sheet (the web's field labels and Eyebrow). */
export function SheetLabel(props: { children: string }): React.JSX.Element {
  return (
    <T size={14} weight={500} color={color.onSurfaceVariant} style={styles.label}>
      {props.children}
    </T>
  );
}

export const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingVertical: 9,
    paddingRight: 16,
    minHeight: 56,
  },
  tx: { flex: 1, minWidth: 0 },
  titleLine: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6 },
  switch: { transform: [{ scale: 0.85 }] },
  choice: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingVertical: 10,
    paddingRight: 20,
    minHeight: 48,
  },
  radio: { width: 20, height: 20, borderRadius: 10, borderWidth: 2, borderColor: color.outline },
  radioOn: { borderWidth: 6, borderColor: color.primary, backgroundColor: '#fff' },
  search: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    height: 48,
    marginHorizontal: 16,
    marginBottom: 8,
    paddingHorizontal: 14,
    borderRadius: 24,
    backgroundColor: color.surfaceContainer,
  },
  searchInput: {
    flex: 1,
    fontFamily: font.regular,
    fontSize: 15,
    color: color.onSurface,
    padding: 0,
    includeFontPadding: false,
  },
  valueChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    height: 32,
    paddingHorizontal: 12,
    borderRadius: 8,
    backgroundColor: color.secondaryContainer,
  },
  label: { paddingHorizontal: 20, paddingTop: 4, paddingBottom: 8 },
});

import { useState } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';
import { copyText } from '../../modules/lytro-share/src';
import { useHub } from '../hub/hub-context';
import { Icon, T } from '../hub/ui/kit';
import { Card, LeadTile, Tag } from '../settings/kit';
import { BrandLogo, hasLogo } from '../ui/brand-logos';
import { color, font } from '../ui/theme';
import type { CardTag, CourierCard, LineTone } from './rules';
import { crw } from './words';

/**
 * F-08's pieces (the sketch's `c()` card, its blue truck tile and tags), the connect sheet's masked field and the paste
 * step's copy boxes. One dp is one CSS px in the sketch.
 */

/** A line's colour by its tone: the web's success, warning and error words; plain is the sketch's `.s`. */
export function lineColor(tone: LineTone): string {
  return tone === 'ok'
    ? '#14521a'
    : tone === 'warn'
      ? '#6b4a00'
      : tone === 'bad'
        ? color.error
        : color.onSurfaceVariant;
}

const TAG_COLORS: Record<CardTag['tone'], [string, string]> = {
  default: ['#cde8e3', '#06201c'],
  ok: ['#dcf2dc', '#14521a'],
  warn: ['#ffefcc', '#5a3c00'],
};

/**
 * A courier's tile. The owner's fixes (item 19, "use original logo for … steadfast, pathao, redx"): the courier's own
 * mark on white with a hairline, contained at its shape (the sketch drew every courier as a blue truck by its name);
 * a courier with no file keeps the truck.
 */
export function CourierTile(props: { courierKey?: string }): React.JSX.Element {
  if (props.courierKey && hasLogo(props.courierKey)) {
    return (
      <View style={styles.logoTile}>
        <BrandLogo brand={props.courierKey} height={24} maxWidth={54} />
      </View>
    );
  }
  return <LeadTile icon="truck" bg="#dde8ff" fg="#0b3a7a" />;
}

/** A courier's name (15.5, 700) and its tags, in one row. */
export function CourierName(props: { name: string; tags: readonly CardTag[] }): React.JSX.Element {
  return (
    <View style={styles.nameRow}>
      <T size={15.5} weight={700} line={1.35}>
        {props.name}
      </T>
      {props.tags.map((tag) => {
        const [bg, fg] = TAG_COLORS[tag.tone];
        return <Tag key={tag.label} label={tag.label} bg={bg} fg={fg} />;
      })}
    </View>
  );
}

/** The sketch's `btn sm am`: a small amber button that keeps its last word (clip). */
export function SmallButton(props: {
  label: string;
  onPress: () => void;
  tone?: 'amber' | 'outline';
  disabled?: boolean;
}): React.JSX.Element {
  const outline = props.tone === 'outline';
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: props.disabled === true }}
      disabled={props.disabled}
      onPress={props.onPress}
      android_ripple={{ color: 'rgba(16,32,31,0.12)' }}
      style={[
        styles.small,
        outline ? styles.smallOutline : { backgroundColor: color.accent },
        props.disabled ? { opacity: 0.45 } : null,
      ]}
    >
      <T size={13.5} weight={600} color={outline ? color.primary : color.onAccent} clip>
        {props.label}
      </T>
    </Pressable>
  );
}

/** F-08's card: the tile, the name with its tags, its lines, and the chevron or কানেক্ট করুন. */
export function CourierCardView(props: {
  card: CourierCard;
  onOpen: () => void;
  onConnect: () => void;
  connectOff?: boolean;
}): React.JSX.Element {
  const card = props.card;
  const body = (
    <>
      <CourierTile courierKey={card.key} />
      <View style={{ flex: 1, minWidth: 0 }}>
        <CourierName name={card.name} tags={card.kind === 'connected' ? card.tags : []} />
        {card.kind === 'connected' ? (
          card.lines.map((line) => (
            <T key={line.text} size={12.5} color={lineColor(line.tone)} line={1.4}>
              {line.text}
            </T>
          ))
        ) : (
          <T size={12.5} color={color.onSurfaceVariant} line={1.4}>
            {card.asks}
          </T>
        )}
      </View>
      {card.kind === 'connected' ? (
        card.opens ? (
          <Icon name="chev" size={20} color={color.onSurfaceVariant} />
        ) : null
      ) : (
        <SmallButton
          label={crw('crConnectBtn')}
          onPress={props.onConnect}
          {...(props.connectOff ? { disabled: true } : {})}
        />
      )}
    </>
  );
  return (
    <Card
      style={styles.card}
      {...(card.kind === 'connected' && card.opens ? { onPress: props.onOpen } : {})}
    >
      {body}
    </Card>
  );
}

/**
 * The sketch's `.tf` with a key typed into it (SEC-08): masked as it is typed, except the login's email and Pathao's
 * client ID. Drawn as the kit's Field (its label in the border), `focusLook` drawing it focused without the keyboard.
 */
export function KeyField(props: {
  label: string;
  value: string;
  onChange: (text: string) => void;
  secret: boolean;
  email?: boolean;
  placeholder?: string;
  help?: string;
  focusLook?: boolean;
}): React.JSX.Element {
  const [typing, setTyping] = useState(false);
  const focused = typing || props.focusLook === true;
  return (
    <View style={[styles.fieldWrap, props.help ? { marginBottom: 28 } : null]}>
      <View style={[styles.box, focused ? styles.focus : null]}>
        <View style={styles.labelRow} pointerEvents="none">
          <View style={styles.label}>
            <T size={12} color={focused ? color.primary : color.onSurfaceVariant} line={1.3}>
              {props.label}
            </T>
          </View>
        </View>
        <TextInput
          value={props.value}
          onChangeText={props.onChange}
          onFocus={() => {
            setTyping(true);
          }}
          onBlur={() => {
            setTyping(false);
          }}
          secureTextEntry={props.secret}
          autoCapitalize="none"
          autoCorrect={false}
          autoComplete={props.secret ? 'off' : props.email ? 'email' : 'off'}
          importantForAutofill={props.email ? 'auto' : 'no'}
          keyboardType={props.email ? 'email-address' : 'default'}
          placeholder={props.placeholder}
          placeholderTextColor={color.onSurfaceVariant}
          maxLength={255}
          style={styles.input}
        />
      </View>
      {props.help ? (
        <T size={12} color={color.onSurfaceVariant} style={styles.help}>
          {props.help}
        </T>
      ) : null}
    </View>
  );
}

/** A value to paste, with কপি at its end (the web's CopyField). */
export function CopyField(props: { label: string; value: string }): React.JSX.Element {
  const hub = useHub();
  return (
    <View style={styles.copyWrap}>
      <T size={13} weight={500} color={color.onSurfaceVariant}>
        {props.label}
      </T>
      <View style={styles.copyBox}>
        <T size={15} lines={1} style={{ flex: 1 }}>
          {props.value}
        </T>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={crw('copy')}
          hitSlop={8}
          onPress={() => {
            if (copyText(props.value)) hub.toast(crw('copied'));
          }}
          style={styles.copyButton}
        >
          <Icon name="copy" size={16} color={color.primary} />
          <T size={14} weight={600} color={color.primary}>
            {crw('copy')}
          </T>
        </Pressable>
      </View>
    </View>
  );
}

/** The paste steps, numbered, on the low surface (the web's list in a rounded box). */
export function StepsBox(props: { steps: readonly string[] }): React.JSX.Element {
  return (
    <View style={styles.steps}>
      {props.steps.map((step, index) => (
        <View key={step} style={styles.step}>
          <T size={14} weight={600} style={{ width: 18 }}>
            {`${String(index + 1)}.`}
          </T>
          <T size={14} line={1.5} style={{ flex: 1 }}>
            {step}
          </T>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  logoTile: {
    width: 64,
    height: 40,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: color.outlineVariant,
    backgroundColor: '#fff',
    alignItems: 'center',
    justifyContent: 'center',
  },
  card: {
    marginBottom: 10,
    paddingVertical: 12,
    paddingHorizontal: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' },
  small: {
    height: 36,
    paddingHorizontal: 14,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    flexShrink: 0,
  },
  smallOutline: { borderWidth: 1, borderColor: color.outline },
  fieldWrap: { marginHorizontal: 16, marginBottom: 14 },
  box: {
    minHeight: 56,
    borderWidth: 1,
    borderColor: color.outline,
    borderRadius: 8,
    paddingHorizontal: 14,
    paddingTop: 12,
    paddingBottom: 10,
    flexDirection: 'row',
    alignItems: 'center',
  },
  focus: { borderWidth: 2, borderColor: color.primary, paddingHorizontal: 13 },
  labelRow: { position: 'absolute', top: -10, left: 10, right: 10, flexDirection: 'row' },
  label: { paddingHorizontal: 4, backgroundColor: color.surfaceLowest },
  input: {
    flex: 1,
    fontFamily: font.regular,
    fontSize: 16,
    color: color.onSurface,
    padding: 0,
    includeFontPadding: false,
  },
  help: { position: 'absolute', left: 14, bottom: -19 },
  copyWrap: { marginHorizontal: 16, marginBottom: 12, gap: 6 },
  copyBox: {
    height: 48,
    borderWidth: 1,
    borderColor: color.outline,
    borderRadius: 8,
    paddingLeft: 12,
    paddingRight: 6,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  copyButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 6,
  },
  steps: {
    marginHorizontal: 16,
    marginBottom: 12,
    padding: 14,
    borderRadius: 16,
    backgroundColor: color.surfaceLow,
    gap: 8,
  },
  step: { flexDirection: 'row', gap: 6 },
});

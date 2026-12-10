import { Image, StyleSheet, Text, View, type TextStyle } from 'react-native';
import { barsOf, code128 } from '@lytronix/validators/common';
import { currentLanguage } from '../i18n';
import type { LabelFacts } from './facts';
import { PAPER_SIZES, type Paper } from './paper';
import { QR_MARGIN, qrRuns } from './qr';

/** A label's native view, which the printing module draws as a picture. */
export type LabelView = React.ComponentRef<typeof View>;

/**
 * SA-12 (C-23, C-57): the courier label, drawn as the web draws it (apps/dashboard/src/views/orders/labels.tsx
 * `OrderLabel`, TENANT-DASHBOARD-DESIGN §7.47) and sent to the printer as the picture this view makes. Its sizes are the
 * web's own CSS pixels (96 an inch), scaled to `width`. Black on white, with no outer border (a thermal roll's edge
 * drifts). The phone's own sans-serif draws it, bold where the web is bold, so Bangla and Latin both print heavy.
 *
 * A sticker (2 × 3, 3 × 3) is the web's label; a roll (58, 80 mm) is the same label redrawn narrow and as long as it
 * needs (SA-21), its QR above the facts.
 */
export function ShippingLabel(props: {
  facts: LabelFacts;
  paper: Paper;
  /** The label's width on screen, dp. */
  width: number;
  viewRef?: React.Ref<LabelView>;
}): React.JSX.Element {
  const size = PAPER_SIZES[props.paper];
  const roll = size.kind === 'roll';
  const cssWide = size.inches.wide * 96;
  const k = props.width / cssWide;
  const u = (px: number): number => px * k;
  // The 2 × 3 sticker and the 58 mm roll take the web's small sizes.
  const small = props.paper === '23' || props.paper === 'roll58';
  const bn = currentLanguage() === 'bn';
  const { facts } = props;
  const text = (px: number, bold = false, extra: TextStyle = {}): TextStyle => ({
    fontSize: u(px),
    lineHeight: u(px) * 1.2,
    fontWeight: bold ? '700' : '400',
    color: '#000',
    includeFontPadding: false,
    ...extra,
  });
  const cap = (smallPx: number, bigPx: number): TextStyle =>
    text(bn ? (small ? 8 : 8.5) : small ? smallPx : bigPx, false, {
      fontWeight: '600',
      color: '#333',
      ...(bn
        ? {}
        : { textTransform: 'uppercase', letterSpacing: u(small ? smallPx : bigPx) * 0.08 }),
    });
  const hair = { borderColor: '#999', borderBottomWidth: Math.max(u(1), 0.5) };

  const header = (
    <View
      style={[
        styles.row,
        {
          justifyContent: 'space-between',
          gap: u(8),
          borderBottomWidth: u(1.5),
          borderColor: '#000',
          paddingHorizontal: u(small ? 6 : 8),
          paddingVertical: u(small ? 4 : 5),
        },
      ]}
    >
      <Mark facts={facts} size={u(small ? 26 : 32)} letterSize={u(small ? 12 : 15)} />
      <View style={{ flexShrink: 1, minWidth: 0, alignItems: 'flex-end' }}>
        <Text numberOfLines={1} style={text(small ? 9.5 : 11.5, true)}>
          {facts.shopName}
        </Text>
        {facts.shopPhone ? <Text style={text(small ? 7 : 8)}>{facts.shopPhone}</Text> : null}
      </View>
    </View>
  );

  const barcode = (
    <View
      style={[
        hair,
        {
          paddingHorizontal: u(small ? 8 : 10),
          paddingTop: u(small ? 4 : 5),
          paddingBottom: u(small ? 2 : 3),
        },
      ]}
    >
      <Bars modules={facts.modules} height={u(small ? 22 : 26)} />
      <Text
        style={text(small ? 7 : 8, true, {
          textAlign: 'center',
          marginTop: u(2),
          letterSpacing: u(small ? 7 : 8) * 0.18,
        })}
      >
        {facts.code}
      </Text>
    </View>
  );

  const factRows = (
    <View
      style={{
        flex: roll ? undefined : 1,
        minWidth: 0,
        justifyContent: 'space-between',
        paddingHorizontal: u(small ? 6 : 8),
        paddingVertical: u(small ? 4 : 5),
        gap: roll ? u(2) : 0,
      }}
    >
      {facts.facts.map((fact) => (
        <View key={fact.name} style={[styles.row, { justifyContent: 'space-between', gap: u(6) }]}>
          <Text numberOfLines={1} style={cap(6.5, 7)}>
            {fact.name}
          </Text>
          <Text style={text(small ? 8 : 9.5, true, { textAlign: 'right', flexShrink: 1 })}>
            {fact.value}
          </Text>
        </View>
      ))}
    </View>
  );

  const qrSize = roll ? cssWide * 0.46 : small ? 52 : 62;
  const qr = (
    <Qr
      text={facts.code}
      size={u(qrSize)}
      style={
        roll
          ? { alignSelf: 'center', marginVertical: u(4) }
          : {
              borderRightWidth: Math.max(u(1), 0.5),
              borderColor: '#999',
              paddingHorizontal: u(small ? 4 : 6),
              paddingVertical: u(small ? 3 : 4),
            }
      }
    />
  );

  const person = (
    <View
      style={{
        gap: u(3),
        paddingHorizontal: u(small ? 6 : 8),
        paddingVertical: u(small ? 5 : 6),
      }}
    >
      {facts.person.map((row) => (
        <View key={row.name} style={[styles.row, { alignItems: 'flex-start', gap: u(4) }]}>
          <Text style={[cap(6.5, 7), { width: u(small ? 36 : 44), marginTop: u(1) }]}>
            {row.name}
          </Text>
          <Text
            style={text(small ? 9 : 10.5, true, {
              flex: 1,
              lineHeight: u(small ? 9 : 10.5) * 1.25,
            })}
          >
            {row.value}
          </Text>
        </View>
      ))}
    </View>
  );

  const cod = (
    <View
      style={[
        styles.row,
        {
          justifyContent: 'space-between',
          gap: u(6),
          borderWidth: Math.max(u(1), 0.5),
          borderColor: '#000',
          marginHorizontal: u(small ? 6 : 8),
          paddingHorizontal: u(small ? 6 : 8),
          paddingVertical: u(small ? 3 : 4),
        },
      ]}
    >
      <Text
        numberOfLines={1}
        style={text(bn ? (small ? 8 : 9) : small ? 6.5 : 7.5, true, {
          ...(bn ? {} : { textTransform: 'uppercase', letterSpacing: u(small ? 6.5 : 7.5) * 0.08 }),
        })}
      >
        {facts.codLabel}
      </Text>
      <Text style={text(small ? 12 : 14, true)}>{facts.cod}</Text>
    </View>
  );

  const items = (
    <View
      style={{
        flex: roll ? undefined : 1,
        minHeight: 0,
        overflow: 'hidden',
        paddingHorizontal: u(8),
        paddingTop: u(5),
        paddingBottom: roll ? u(5) : 0,
      }}
    >
      <Text style={text(8.5, false, { lineHeight: u(8.5) * 1.3 })}>
        {facts.items.before}
        {facts.items.list.map((item, index) => (
          <Text key={String(index)}>
            {index > 0 ? ', ' : ''}
            {item.name}
            {item.details.length > 0 ? ` (${item.details.join(' · ')})` : ''} {item.quantity}
          </Text>
        ))}
        {facts.items.after}
      </Text>
    </View>
  );

  const foot = (
    <View
      style={[
        styles.row,
        {
          marginTop: roll ? 0 : 'auto',
          justifyContent: 'space-between',
          gap: u(6),
          borderTopWidth: Math.max(u(1), 0.5),
          borderColor: '#999',
          paddingVertical: u(3),
          paddingHorizontal: u(small ? 6 : 8),
        },
      ]}
    >
      <Text numberOfLines={1} style={text(small ? 6 : 7, false, { color: '#333' })}>
        {facts.printed}
      </Text>
      <Text numberOfLines={1} style={text(small ? 6 : 7, false, { color: '#333' })}>
        <Text style={{ fontWeight: '700', color: '#000' }}>Lytro</Text> · lytro.app
      </Text>
    </View>
  );

  return (
    <View
      ref={props.viewRef}
      collapsable={false}
      style={{
        width: props.width,
        ...(roll ? {} : { height: u((size.inches.high ?? 3) * 96) }),
        backgroundColor: '#fff',
        overflow: 'hidden',
      }}
    >
      {header}
      {barcode}
      {roll ? (
        <>
          {qr}
          <View style={hair}>{factRows}</View>
        </>
      ) : (
        <View style={[styles.row, hair, { alignItems: 'stretch' }]}>
          {qr}
          {factRows}
        </View>
      )}
      {person}
      {cod}
      {props.paper === '23' ? null : items}
      {foot}
    </View>
  );
}

/** The shop's logo in a circle, or its letter white on black (Steadfast's head). */
function Mark(props: { facts: LabelFacts; size: number; letterSize: number }): React.JSX.Element {
  const box = { width: props.size, height: props.size, borderRadius: props.size / 2 };
  if (props.facts.logo)
    return (
      <Image
        source={{ uri: props.facts.logo }}
        resizeMode="contain"
        style={[box, { backgroundColor: '#fff' }]}
      />
    );
  return (
    <View style={[box, styles.center, { backgroundColor: '#000' }]}>
      <Text
        style={{
          color: '#fff',
          fontWeight: '700',
          fontSize: props.letterSize,
          includeFontPadding: false,
        }}
      >
        {props.facts.letter}
      </Text>
    </View>
  );
}

/** The code as Code 128 bars across the width it is given. */
export function Bars(props: { modules: string; height: number }): React.JSX.Element {
  const total = props.modules.length;
  return (
    <View style={{ height: props.height, flexDirection: 'row' }}>
      {total === 0
        ? null
        : barsOf(props.modules).map((bar) => (
            <View
              key={bar.at}
              style={{
                position: 'absolute',
                top: 0,
                bottom: 0,
                left: `${String((bar.at / total) * 100)}%`,
                width: `${String((bar.width / total) * 100)}%`,
                backgroundColor: '#000',
              }}
            />
          ))}
    </View>
  );
}

/** The QR of `text`, `size` across with its quiet squares, black on white. */
function Qr(props: {
  text: string;
  size: number;
  style?: React.ComponentProps<typeof View>['style'];
}): React.JSX.Element {
  const code = qrRuns(props.text);
  const cell = props.size / (code.size + QR_MARGIN * 2);
  return (
    <View style={props.style}>
      <View style={{ width: props.size, height: props.size, backgroundColor: '#fff' }}>
        {code.runs.map((run) => (
          <View
            key={`${String(run.x)}-${String(run.y)}`}
            style={{
              position: 'absolute',
              left: (run.x + QR_MARGIN) * cell,
              top: (run.y + QR_MARGIN) * cell,
              width: run.width * cell,
              height: cell,
              backgroundColor: '#000',
            }}
          />
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center' },
  center: { alignItems: 'center', justifyContent: 'center' },
  testBox: {
    flex: 1,
    borderWidth: 2,
    borderColor: '#111',
    borderRadius: 4,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 6,
  },
});

/** The test label's barcode: any code scans the same; this one names it. */
const TEST_MODULES = code128('LYTRO-TEST');

/**
 * C-56: the test label, drawn as the sketch draws it and printed as a picture like any label: Lytro's name, the shop
 * and the paper, a frame that shows whether the whole width prints, and a barcode.
 */
export function TestLabel(props: {
  title: string;
  boxLine: string;
  shopName: string;
  paperName: string;
  width: number;
  height: number;
  viewRef?: React.Ref<LabelView>;
}): React.JSX.Element {
  return (
    <View
      ref={props.viewRef}
      collapsable={false}
      style={{
        width: props.width,
        height: props.height,
        backgroundColor: '#fff',
        padding: 12,
        gap: 6,
      }}
    >
      <Text style={{ fontSize: 14, lineHeight: 18, fontWeight: '700', color: '#111' }}>
        {props.title}
      </Text>
      <Text style={{ fontSize: 12, lineHeight: 17, color: '#111' }}>
        {props.shopName} · {props.paperName}
      </Text>
      <View style={styles.testBox}>
        <Text style={{ fontSize: 11, lineHeight: 15, color: '#111', textAlign: 'center' }}>
          {props.boxLine}
        </Text>
      </View>
      <Bars modules={TEST_MODULES} height={26} />
    </View>
  );
}

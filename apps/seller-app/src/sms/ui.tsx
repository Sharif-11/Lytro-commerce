import { Pressable, StyleSheet, View } from 'react-native';
import { T } from '../hub/ui/kit';
import { Tag } from '../settings/kit';
import { color } from '../ui/theme';
import type { SmsEventSetting } from './model';
import { eventWords } from './rules';
import { sw } from './words';

export type SmsTab = 'settings' | 'log' | 'report';

/** F-12's three tabs (the web's p37SmsTabs), drawn as the sketch's underlined row. */
export function SmsTabs(props: { tab: SmsTab; onTab: (tab: SmsTab) => void }): React.JSX.Element {
  const tabs: [SmsTab, string][] = [
    ['settings', sw('tabSettings')],
    ['log', sw('tabLog')],
    ['report', sw('tabReport')],
  ];
  return (
    <View style={styles.tabs}>
      {tabs.map(([key, label]) => {
        const on = key === props.tab;
        return (
          <Pressable
            key={key}
            accessibilityRole="tab"
            accessibilityState={{ selected: on }}
            onPress={() => {
              props.onTab(key);
            }}
            style={[styles.tab, on ? styles.tabOn : null]}
          >
            <T size={14.5} weight={600} color={on ? color.primary : color.onSurfaceVariant} clip>
              {label}
            </T>
          </Pressable>
        );
      })}
    </View>
  );
}

/** The sketch's `msw()`, drawn alone (the row around it decides what a tap does). */
export function SwitchMark(props: { on: boolean }): React.JSX.Element {
  return (
    <View style={[styles.switch, props.on ? styles.switchOn : styles.switchOff]}>
      <View style={props.on ? styles.knobOn : styles.knobOff} />
    </View>
  );
}

/**
 * One SMS (the sketch's `swRow`, the web's EventRow): its name and when it goes. The words open its sheet (the sample,
 * parts and cost, the editor); the switch turns it on or off. Read-only, the switch is the web's চালু / বন্ধ chip.
 */
export function EventRow(props: {
  setting: SmsEventSetting;
  readOnly: boolean;
  onOpen: () => void;
  onSwitch: (on: boolean) => void;
}): React.JSX.Element {
  const { name, when } = eventWords(props.setting.event);
  return (
    <View style={styles.row}>
      <Pressable
        accessibilityRole="button"
        onPress={props.onOpen}
        style={styles.rowText}
        android_ripple={{ color: 'rgba(22,29,28,0.08)' }}
      >
        <View style={styles.titleLine}>
          {/* One line, cut at its edge: in a wrapping row Android dropped the last word ("অর্ডার পেয়েছি"). */}
          <T size={15} weight={500} line={1.35} clip>
            {name}
          </T>
          {props.setting.edited ? (
            <Tag label={sw('edited')} bg={color.surfaceContainer} fg={color.onSurfaceVariant} />
          ) : null}
        </View>
        <T size={13} color={color.onSurfaceVariant} line={1.4}>
          {when}
        </T>
      </Pressable>
      {props.readOnly ? (
        props.setting.on ? (
          <Tag label={sw('on')} />
        ) : (
          <Tag label={sw('off')} bg={color.surfaceContainer} fg={color.onSurfaceVariant} />
        )
      ) : (
        <Pressable
          accessibilityRole="switch"
          accessibilityLabel={name}
          accessibilityState={{ checked: props.setting.on }}
          hitSlop={8}
          onPress={() => {
            props.onSwitch(!props.setting.on);
          }}
        >
          <SwitchMark on={props.setting.on} />
        </Pressable>
      )}
    </View>
  );
}

/** A sample SMS as a customer (or the owner) reads it (F-14's box, the web's SmsSample). */
export function SmsSample(props: {
  text: string;
  line?: string;
  large?: boolean;
}): React.JSX.Element {
  return (
    <View style={styles.sample}>
      <T size={props.large ? 15 : 13.5} line={1.5}>
        {props.text}
      </T>
      {props.line ? (
        <T size={12} color={color.onSurfaceVariant} style={{ marginTop: 2 }}>
          {props.line}
        </T>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  tabs: {
    flexDirection: 'row',
    gap: 4,
    paddingHorizontal: 16,
    paddingBottom: 8,
    borderBottomWidth: 1,
    borderBottomColor: color.outlineVariant,
  },
  tab: { flex: 1, alignItems: 'center', paddingVertical: 10 },
  tabOn: { borderBottomWidth: 3, borderBottomColor: color.primary, paddingBottom: 7 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingRight: 20,
    minHeight: 56,
  },
  rowText: { flex: 1, minWidth: 0, paddingVertical: 9, paddingLeft: 20 },
  titleLine: { flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' },
  switch: { width: 52, height: 32, borderRadius: 16, justifyContent: 'center', flexShrink: 0 },
  switchOn: { backgroundColor: color.primary, alignItems: 'flex-end', paddingRight: 4 },
  switchOff: {
    backgroundColor: color.surfaceContainer,
    borderWidth: 2,
    borderColor: color.outline,
    alignItems: 'flex-start',
    paddingLeft: 6,
  },
  knobOn: { width: 24, height: 24, borderRadius: 12, backgroundColor: '#fff' },
  knobOff: { width: 16, height: 16, borderRadius: 8, backgroundColor: color.outline },
  sample: {
    marginHorizontal: 16,
    marginBottom: 12,
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 12,
    backgroundColor: color.surfaceLow,
  },
});

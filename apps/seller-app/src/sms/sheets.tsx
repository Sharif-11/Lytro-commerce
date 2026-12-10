import { ApiClientError } from '@lytronix/api-client';
import { SMS_TEMPLATE_MAX_LENGTH } from '@lytronix/validators/common';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';
import { failureOf, type Failure } from '../hub/hub-context';
import { TextButton } from '../hub/ui/dialog';
import { ErrorNote } from '../hub/ui/failure';
import { Field } from '../hub/ui/field';
import { Btn, Chip, Note, Sheet, T } from '../hub/ui/kit';
import { color, font } from '../ui/theme';
import type { SmsEventSetting, SmsSettings, SmsSettingsChange } from './model';
import {
  capOf,
  capTyped,
  costOf,
  eventWords,
  fromEditor,
  insertAt,
  namePreview,
  nameBody,
  sampleOf,
  templateProblem,
  toEditor,
  VARIABLES,
} from './rules';
import { SmsSample, SwitchMark } from './ui';
import { sw, swOf } from './words';

/** A save's failure: the field's own problem when the server names one (fieldProblems), else the whole failure. */
function problemOf(
  error: unknown,
  field: string,
): { field: string | null; failure: Failure | null } {
  if (error instanceof ApiClientError) {
    const fields = error.fieldProblems();
    const own = fields[field] ?? null;
    if (own) return { field: own, failure: null };
  }
  return { field: null, failure: failureOf(error) };
}

/**
 * F-14, the SMS name (the web's NameSheet, SMS-16): a shorter name fits more into one part; empty for the shop's name.
 * The order-placed SMS shows as it will read, with its characters, parts and what each costs.
 */
export function NameSheet(props: {
  open: boolean;
  settings: SmsSettings;
  host: string;
  onClose: () => void;
  onSave: (change: SmsSettingsChange) => Promise<void>;
  /** The preview build: the name typed already, the field drawn focused. */
  typed?: string;
}): React.JSX.Element {
  const start = props.settings.usesShopName ? '' : props.settings.smsName;
  const [name, setName] = useState(props.typed ?? start);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<{ field: string | null; failure: Failure | null }>({
    field: null,
    failure: null,
  });
  useEffect(() => {
    if (props.open) {
      setName(props.typed ?? start);
      setProblem({ field: null, failure: null });
    }
  }, [props.open]);
  const preview = namePreview(props.settings, name, props.host);
  return (
    <Sheet open={props.open} onClose={props.onClose} title={sw('smsName')} sub={sw('smsNameHelp')}>
      <Field
        label={sw('smsName')}
        value={name}
        onChange={(text) => {
          setName(text);
          setProblem({ field: null, failure: null });
        }}
        placeholder={props.settings.shopName}
        max={40}
        {...(props.typed !== undefined ? { focusLook: true } : {})}
        {...(problem.field ? { error: problem.field } : {})}
      />
      <SmsSample text={preview.text} line={preview.line} />
      {name !== '' ? (
        <TextButton
          label={sw('smsNameBack')}
          onPress={() => {
            setName('');
          }}
          style={{ marginLeft: 6, marginTop: -6, marginBottom: 6 }}
        />
      ) : null}
      <ErrorNote failure={problem.failure} />
      <View style={styles.pad}>
        <Btn
          label={sw('save')}
          busy={busy}
          onPress={() => {
            setBusy(true);
            props
              .onSave(nameBody(name))
              .then(props.onClose)
              .catch((error: unknown) => {
                setProblem(problemOf(error, 'smsName'));
              })
              .finally(() => {
                setBusy(false);
              });
          }}
        />
      </View>
    </Sheet>
  );
}

/**
 * The monthly cap (the web's CapSheet, SMS-13): at least 100 credits, typed in whole credits and sent in taka, the rule
 * written out, and লিমিট তুলে দিন when there is one.
 */
export function CapSheet(props: {
  open: boolean;
  settings: SmsSettings;
  cycleEnd: string;
  onClose: () => void;
  onSave: (change: SmsSettingsChange) => Promise<void>;
}): React.JSX.Element {
  const [cap, setCap] = useState(capTyped(props.settings.monthlySpendCap));
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<{ field: string | null; failure: Failure | null }>({
    field: null,
    failure: null,
  });
  useEffect(() => {
    if (props.open) {
      setCap(capTyped(props.settings.monthlySpendCap));
      setProblem({ field: null, failure: null });
    }
  }, [props.open]);
  const send = (value: number | null): void => {
    setBusy(true);
    props
      .onSave({ monthlySpendCap: value })
      .then(props.onClose)
      .catch((error: unknown) => {
        setProblem(problemOf(error, 'monthlySpendCap'));
      })
      .finally(() => {
        setBusy(false);
      });
  };
  return (
    <Sheet open={props.open} onClose={props.onClose} title={sw('monthlyCap')}>
      <Field
        label={`${sw('monthlyCap')} (${sw('capUnit')})`}
        value={cap}
        keyboard="number-pad"
        onChange={(text) => {
          setCap(text);
          setProblem({ field: null, failure: null });
        }}
        help={sw('capHelp')}
        {...(problem.field ? { error: problem.field } : {})}
      />
      <T size={13.5} color={color.onSurfaceVariant} line={1.5} style={styles.rule}>
        {sw('capRule', { d: props.cycleEnd })}
      </T>
      {props.settings.monthlySpendCap ? (
        <TextButton
          label={sw('capRemove')}
          onPress={() => {
            send(null);
          }}
          style={{ marginLeft: 6, marginBottom: 6 }}
        />
      ) : null}
      <ErrorNote failure={problem.failure} />
      <View style={styles.pad}>
        <Btn
          label={sw('save')}
          busy={busy}
          onPress={() => {
            const value = capOf(cap);
            if (!value.ok) {
              setProblem({ field: sw('capMin'), failure: null });
              return;
            }
            send(value.taka);
          }}
        />
      </View>
    </Sheet>
  );
}

/**
 * One SMS's words (the web's TemplateSheet, SMS-10, SMS-19): its switch, the words with each variable named rather than
 * braced, the ones it may insert, what the customer (or the owner) gets with a sample order, its characters, parts and
 * cost, and Lytro's words back once edited. Read-only for staff without sms:manage.
 */
export function TemplateSheet(props: {
  open: boolean;
  setting: SmsEventSetting;
  settings: SmsSettings;
  host: string;
  readOnly: boolean;
  onClose: () => void;
  onSave: (change: SmsSettingsChange) => Promise<void>;
  onReset: () => Promise<void>;
}): React.JSX.Element {
  const { setting } = props;
  const [words, setWords] = useState(() => toEditor(setting.template));
  const [on, setOn] = useState(setting.on);
  const [selection, setSelection] = useState({ start: words.length, end: words.length });
  const [busy, setBusy] = useState<'save' | 'reset' | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [failure, setFailure] = useState<Failure | null>(null);
  useEffect(() => {
    if (props.open) {
      const start = toEditor(setting.template);
      setWords(start);
      setOn(setting.on);
      setSelection({ start: start.length, end: start.length });
      setProblem(null);
      setFailure(null);
    }
  }, [props.open, setting.event]);
  const template = fromEditor(words);
  const cost = costOf(sampleOf(template, props.settings.smsName, props.host), props.settings);
  const { name, when } = eventWords(setting.event);
  const save = (): void => {
    setProblem(null);
    setFailure(null);
    const said = templateProblem(template, setting);
    if (said) {
      setProblem(said);
      return;
    }
    setBusy('save');
    props
      .onSave({
        events: { [setting.event]: on },
        ...(template !== setting.template ? { templates: { [setting.event]: template } } : {}),
      })
      .then(props.onClose)
      .catch((error: unknown) => {
        const own = problemOf(error, `templates.${setting.event}`);
        if (own.field) setProblem(own.field);
        else setFailure(own.failure);
      })
      .finally(() => {
        setBusy(null);
      });
  };
  return (
    <Sheet
      open={props.open}
      onClose={props.onClose}
      title={sw('tplT', { e: name })}
      sub={when}
      scroll
    >
      <View style={styles.switchRow}>
        <T size={15} weight={500} style={{ flex: 1 }}>
          {sw('tplSwitch')}
        </T>
        {props.readOnly ? null : (
          <Pressable
            accessibilityRole="switch"
            accessibilityLabel={sw('tplSwitch')}
            accessibilityState={{ checked: on }}
            hitSlop={8}
            onPress={() => {
              setOn(!on);
            }}
          >
            <SwitchMark on={on} />
          </Pressable>
        )}
      </View>
      <View style={styles.wordsBox}>
        <T size={12} color={color.onSurfaceVariant} style={styles.wordsLabel}>
          {sw('tplWords')}
        </T>
        <TextInput
          value={words}
          editable={!props.readOnly}
          multiline
          maxLength={SMS_TEMPLATE_MAX_LENGTH + 60}
          selection={selection}
          onSelectionChange={(event) => {
            setSelection(event.nativeEvent.selection);
          }}
          onChangeText={(text) => {
            setWords(text);
            setProblem(null);
          }}
          style={[styles.words, problem ? { borderColor: color.error, borderWidth: 2 } : null]}
        />
        <View style={styles.countRow}>
          <T size={12.5} color={color.onSurfaceVariant}>
            {sw('tplMax')}
          </T>
          <T size={12.5} color={color.onSurfaceVariant}>
            {`${String(Array.from(template).length)} / ${String(SMS_TEMPLATE_MAX_LENGTH)}`}
          </T>
        </View>
        {problem ? (
          <T size={13} weight={500} color={color.error}>
            {problem}
          </T>
        ) : null}
      </View>
      {props.readOnly ? null : (
        <View style={styles.insert}>
          <T size={13.5} weight={500} color={color.onSurfaceVariant}>
            {sw('tplInsert')}
          </T>
          <View style={styles.chips}>
            {VARIABLES.filter((variable) => setting.variables.includes(variable)).map(
              (variable) => (
                <Chip
                  key={variable}
                  label={swOf('var', variable)}
                  height={30}
                  onPress={() => {
                    const next = insertAt(words, selection, variable);
                    setWords(next.words);
                    setSelection({ start: next.cursor, end: next.cursor });
                    setProblem(null);
                  }}
                />
              ),
            )}
          </View>
        </View>
      )}
      <T size={13.5} weight={500} color={color.onSurfaceVariant} style={styles.previewLabel}>
        {setting.recipient === 'owner' ? sw('tplPreviewYou') : sw('tplPreview')}
      </T>
      <SmsSample text={cost.text} line={`${sw('tplSample')} · ${cost.line}`} large />
      {setting.event === 'order_shipped' ? (
        <T size={13} color={color.onSurfaceVariant} style={styles.rule}>
          {sw('tplLink')}
        </T>
      ) : cost.parts > 1 ? (
        <Note kind="info" icon="warn">
          {sw('tplTwo', { n: props.settings.unitSize })}
        </Note>
      ) : null}
      {setting.edited && !props.readOnly ? (
        <TextButton
          label={sw('tplReset')}
          icon="undo"
          onPress={() => {
            setBusy('reset');
            props
              .onReset()
              .then(props.onClose)
              .catch((error: unknown) => {
                setFailure(failureOf(error));
              })
              .finally(() => {
                setBusy(null);
              });
          }}
          style={{ marginLeft: 6, marginBottom: 6 }}
        />
      ) : null}
      <ErrorNote failure={failure} />
      {props.readOnly ? null : (
        <View style={styles.pad}>
          <Btn label={sw('save')} busy={busy === 'save'} disabled={busy !== null} onPress={save} />
        </View>
      )}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  pad: { paddingHorizontal: 16 },
  rule: { paddingHorizontal: 20, paddingBottom: 10 },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minHeight: 44,
    paddingHorizontal: 20,
    marginBottom: 8,
  },
  wordsBox: { marginHorizontal: 16, marginBottom: 12, gap: 6 },
  wordsLabel: { marginLeft: 4 },
  words: {
    minHeight: 84,
    borderWidth: 1,
    borderColor: color.outline,
    borderRadius: 8,
    padding: 12,
    fontFamily: font.regular,
    fontSize: 16,
    lineHeight: 25,
    color: color.onSurface,
    textAlignVertical: 'top',
  },
  countRow: { flexDirection: 'row', justifyContent: 'space-between', gap: 8 },
  insert: { marginHorizontal: 16, marginBottom: 12, gap: 6 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  previewLabel: { paddingHorizontal: 20, paddingBottom: 6 },
});

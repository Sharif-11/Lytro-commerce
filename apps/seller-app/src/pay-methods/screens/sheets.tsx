import { useState } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';
import { Segs } from '../../billing/ui';
import type { Failure } from '../../hub/hub-context';
import { Dialog, DialogText } from '../../hub/ui/dialog';
import { ErrorNote } from '../../hub/ui/failure';
import { Field } from '../../hub/ui/field';
import { Btn, Note, Sheet, T } from '../../hub/ui/kit';
import { Switch } from '../../settings/kit';
import { color, font } from '../../ui/theme';
import type {
  AccountMethod,
  GatewayTest,
  PaymentAccount,
  PaymentMethodRow,
  PaymentWay,
  WalletType,
} from '../model';
import {
  accountChips,
  accountLine,
  accountNumberOf,
  cardSubOf,
  gatewayAnswer,
  keyedAccount,
  methodName,
  retiringTag,
  typeHint,
  typeWord,
  WALLET_TYPES,
  warningOf,
  wayWord,
  type BankTyped,
  type WalletTyped,
} from '../rules';
import { MethodTile, Radio, TagChip, WalletChoice } from '../ui';
import { pw } from '../words';

/**
 * Payment methods' sheets and dialogs (E1): F-38's account (the web's sh-pm33-account, with F-38b's wallet chips when
 * the wallet is still to be picked), a bank's (sh-pm33-bank), one method's card as a sheet (pm33Card: on and off, its
 * accounts, how its money is taken), bKash's keys (sh-pm33-gw) and the dialogs that delete an account or its keys.
 */

const SHEET_BG = color.surfaceLowest;

/**
 * A wallet's account. From অ্যাকাউন্ট যোগ (F-38) the wallets come first as chips; from a method's sheet the wallet is
 * known. The type is the sketch's switch (পার্সোনাল, মার্চেন্ট, এজেন্ট) with what the customer will do under it, then the
 * number, the account's name and the note, as the web asks them.
 */
export function WalletSheet(props: {
  open: boolean;
  onClose: () => void;
  /** F-38: the wallets to pick from; absent once the wallet is known. */
  choices?: readonly AccountMethod[];
  method: AccountMethod;
  onMethod?: (method: AccountMethod) => void;
  /** The account being changed; none for a new one. */
  editing: boolean;
  typed: WalletTyped;
  onTyped: (typed: WalletTyped) => void;
  numberError: string | null;
  problems: Record<string, string>;
  failure: Failure | null;
  busy: boolean;
  ready: boolean;
  /** A Lytro setup session: where the money goes is the owner's alone (CS-4). */
  locked: boolean;
  onSave: () => void;
  onDelete?: () => void;
  /** The preview build: the number drawn focused, as the sketch draws it. */
  focusLook?: boolean;
}): React.JSX.Element {
  const name = methodName(props.method);
  const { typed } = props;
  const title = props.choices
    ? pw('addShort')
    : props.editing
      ? pw('accEdit', { wallet: name })
      : pw('accAdd', { wallet: name });
  const set = (change: Partial<WalletTyped>): void => {
    props.onTyped({ ...typed, ...change });
  };
  return (
    <Sheet open={props.open} onClose={props.onClose} title={title} scroll>
      {props.choices ? (
        <View style={styles.chips}>
          {props.choices.map((method) => (
            <WalletChoice
              key={method}
              method={method}
              on={method === props.method}
              onPress={() => {
                props.onMethod?.(method);
              }}
            />
          ))}
        </View>
      ) : null}
      {props.locked ? <Note icon="lock">{pw('lockedMoney')}</Note> : null}
      <Segs
        items={WALLET_TYPES.map((type) => ({ key: type, label: typeWord(type) }))}
        on={typed.type}
        onPick={(key) => {
          set({ type: key as WalletType });
        }}
      />
      <T size={13.5} color={color.onSurfaceVariant} style={styles.hint}>
        {typeHint(typed.type)}
      </T>
      <Field
        label={pw('number', { wallet: name })}
        value={typed.number}
        onChange={(number) => {
          set({ number });
        }}
        keyboard="phone-pad"
        placeholder="01XXXXXXXXX"
        labelBg={SHEET_BG}
        {...(props.focusLook ? { focusLook: true } : {})}
        {...(props.numberError || props.problems.number
          ? { error: props.numberError ?? props.problems.number }
          : {})}
      />
      <Field
        label={pw('accountName')}
        value={typed.accountName}
        onChange={(accountName) => {
          set({ accountName });
        }}
        labelBg={SHEET_BG}
        {...(props.problems.accountName ? { error: props.problems.accountName } : {})}
      />
      <Field
        label={pw('note')}
        value={typed.note}
        onChange={(note) => {
          set({ note });
        }}
        multiline
        labelBg={SHEET_BG}
        {...(props.problems.note ? { error: props.problems.note } : {})}
      />
      <ErrorNote failure={props.failure} />
      <SheetFoot
        label={props.choices ? pw('addDo') : pw('save')}
        busy={props.busy}
        disabled={!props.ready || props.locked}
        onSave={props.onSave}
        {...(props.onDelete ? { onDelete: props.onDelete } : {})}
      />
    </Sheet>
  );
}

/** A bank account (WAL-14): its bank, name and number, and what's optional. */
export function BankSheet(props: {
  open: boolean;
  onClose: () => void;
  editing: boolean;
  typed: BankTyped;
  onTyped: (typed: BankTyped) => void;
  problems: Record<string, string>;
  failure: Failure | null;
  busy: boolean;
  ready: boolean;
  locked: boolean;
  onSave: () => void;
  onDelete?: () => void;
}): React.JSX.Element {
  const { typed } = props;
  const field = (key: keyof BankTyped, label: string, multiline = false): React.JSX.Element => (
    <Field
      label={label}
      value={typed[key]}
      onChange={(value) => {
        props.onTyped({ ...typed, [key]: value });
      }}
      labelBg={SHEET_BG}
      {...(multiline ? { multiline: true } : {})}
      {...(props.problems[key] ? { error: props.problems[key] } : {})}
    />
  );
  return (
    <Sheet
      open={props.open}
      onClose={props.onClose}
      title={props.editing ? pw('bankEdit') : pw('bankAdd')}
      scroll
    >
      {props.locked ? <Note icon="lock">{pw('lockedMoney')}</Note> : null}
      <View style={{ height: 8 }} />
      {field('bankName', pw('bankName'))}
      {field('accountName', pw('accountName'))}
      {field('accountNumber', pw('bankNo'))}
      {field('branch', pw('branch'))}
      {field('routingNumber', pw('routing'))}
      {field('swiftCode', pw('swift'))}
      {field('instructions', pw('instr'), true)}
      <ErrorNote failure={props.failure} />
      <SheetFoot
        label={pw('save')}
        busy={props.busy}
        disabled={!props.ready || props.locked}
        onSave={props.onSave}
        {...(props.onDelete ? { onDelete: props.onDelete } : {})}
      />
    </Sheet>
  );
}

/** A sheet's foot: ডিলিট করুন in red beside the save when the account exists, else the save alone, full width. */
function SheetFoot(props: {
  label: string;
  busy: boolean;
  disabled: boolean;
  onSave: () => void;
  onDelete?: () => void;
}): React.JSX.Element {
  return (
    <View style={styles.foot}>
      {props.onDelete ? (
        <Btn tone="text" label={pw('del')} textColor={color.error} onPress={props.onDelete} />
      ) : null}
      <Btn
        label={props.label}
        busy={props.busy}
        disabled={props.disabled}
        onPress={props.onSave}
        style={{ flex: 1 }}
      />
    </View>
  );
}

/**
 * One method as a sheet (the web's pm33Card), opened from its row: its mark, name and line with the on/off switch;
 * Lytro retiring it; its accounts, one active, each with এডিট; a warning when customers can't pay by it yet; how its
 * money is taken where there is more than one way (the fees, bKash's keys, the listener phones); and Add account.
 * Staff read the same with no controls.
 */
export function MethodSheet(props: {
  open: boolean;
  onClose: () => void;
  row: PaymentMethodRow;
  owner: boolean;
  busy: boolean;
  failure: Failure | null;
  fees: { automated: string; listener: string };
  phones: number;
  onSwitch: (on: boolean) => void;
  onMakeActive: (account: PaymentAccount) => void;
  onEdit: (account: PaymentAccount) => void;
  onAdd: () => void;
  onWay: (way: PaymentWay) => void;
  onKeys: () => void;
  onPair: () => void;
}): React.JSX.Element {
  const { row, owner } = props;
  const name = methodName(row.method);
  const warning = warningOf(row, owner);
  const severalWays = row.ways.length > 1;
  const unreadable = row.accounts.some((account) => account.credentialsUnreadable);
  const hasKeys = unreadable || row.accounts.some((account) => account.hasCredentials);
  const way = (
    each: PaymentWay,
    title: string,
    about: string,
    below: React.ReactNode = null,
  ): React.JSX.Element => (
    <View key={each} style={styles.way}>
      <Pressable
        accessibilityRole="radio"
        accessibilityState={{ checked: row.way === each, disabled: props.busy }}
        disabled={props.busy}
        onPress={() => {
          props.onWay(each);
        }}
        style={styles.wayRow}
      >
        <View style={{ marginTop: 1 }}>
          <Radio on={row.way === each} />
        </View>
        <View style={{ flex: 1 }}>
          <T size={15} weight={500}>
            {title}
          </T>
          <T size={13.5} color={color.onSurfaceVariant} line={1.45}>
            {about}
          </T>
        </View>
      </Pressable>
      {below ? <View style={{ paddingLeft: 34 }}>{below}</View> : null}
    </View>
  );
  const link = (label: string, onPress: () => void): React.JSX.Element => (
    <Pressable accessibilityRole="button" hitSlop={8} onPress={onPress} style={{ marginTop: 6 }}>
      <T size={14} weight={600} color={color.primary}>
        {label}
      </T>
    </Pressable>
  );
  return (
    <Sheet open={props.open} onClose={props.onClose} scroll>
      <View style={styles.head}>
        <MethodTile method={row.method} />
        <View style={{ flex: 1, minWidth: 0 }}>
          <View style={styles.titleLine}>
            <T size={16} weight={500} lines={1}>
              {name}
            </T>
            {row.retiring ? <TagChip tag={retiringTag()} /> : null}
          </View>
          <T size={13.5} color={color.onSurfaceVariant} lines={1}>
            {cardSubOf(row)}
          </T>
        </View>
        {owner ? (
          <Switch
            on={row.enabled}
            label={pw('switchOf', { wallet: name })}
            onChange={(on) => {
              if (!props.busy) props.onSwitch(on);
            }}
          />
        ) : (
          <TagChip
            tag={
              row.enabled
                ? { label: pw('on'), bg: '#dcf2dc', fg: '#14521a' }
                : { label: pw('off'), bg: '#e8efed', fg: '#3a4644' }
            }
          />
        )}
      </View>
      {row.retiring ? (
        <Note icon="warn">{pw(row.enabled ? 'retiringOn' : 'retiringOff', { name })}</Note>
      ) : null}
      {row.enabled && row.accounts.length > 0 ? (
        <View style={styles.accounts}>
          {row.accounts.map((account) => (
            <View key={account.id} style={styles.account}>
              <Pressable
                accessibilityRole={owner ? 'radio' : 'text'}
                accessibilityLabel={pw('makeActive', { number: accountNumberOf(account) })}
                accessibilityState={{ checked: account.active, disabled: !owner || props.busy }}
                disabled={!owner || props.busy}
                onPress={() => {
                  if (!account.active) props.onMakeActive(account);
                }}
                style={styles.accountMain}
              >
                {owner ? <Radio on={account.active} /> : null}
                <View style={{ flex: 1, minWidth: 0 }}>
                  <T size={15} weight={500} lines={1}>
                    {accountNumberOf(account)}
                  </T>
                  <T size={13.5} color={color.onSurfaceVariant} lines={1}>
                    {accountLine(account)}
                  </T>
                  <View style={styles.accountChips}>
                    {accountChips(account).map((chip) => (
                      <TagChip key={chip.label} tag={chip} />
                    ))}
                  </View>
                </View>
              </Pressable>
              {owner ? (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`${pw('edit')} ${accountNumberOf(account)}`}
                  hitSlop={8}
                  onPress={() => {
                    props.onEdit(account);
                  }}
                >
                  <T size={14} weight={600} color={color.primary}>
                    {pw('edit')}
                  </T>
                </Pressable>
              ) : null}
            </View>
          ))}
        </View>
      ) : null}
      {warning ? <Note icon="warn">{warning}</Note> : null}
      {row.enabled && owner && unreadable ? (
        <Note icon="warn" below={link(pw('reEnter'), props.onKeys)}>
          {pw('unreadable')}
        </Note>
      ) : null}
      {row.enabled && severalWays && owner ? (
        <View style={styles.ways}>
          <T size={14} weight={600}>
            {pw('wayTitle')}
          </T>
          {row.ways.includes('automated')
            ? way(
                'automated',
                pw('wayAuto'),
                pw('wayAutoD', { fee: props.fees.automated }),
                <>
                  {link(hasKeys ? pw('manageKeys') : pw('connect'), props.onKeys)}
                  {row.way === 'automated' ? (
                    <T size={13.5} color={color.onSurfaceVariant} style={{ marginTop: 6 }}>
                      {pw('autoNote')}
                    </T>
                  ) : null}
                </>,
              )
            : null}
          {row.ways.includes('listener')
            ? way(
                'listener',
                pw('wayListener'),
                pw('wayListenerD', { fee: props.fees.listener }),
                row.way === 'listener' ? (
                  <>
                    <T size={13.5} color={color.onSurfaceVariant} style={{ marginTop: 6 }}>
                      {props.phones > 0
                        ? pw(props.phones === 1 ? 'pairedOne' : 'paired', { count: props.phones })
                        : pw('noPaired')}
                    </T>
                    {link(pw('pair'), props.onPair)}
                  </>
                ) : null,
              )
            : null}
          {way('manual', pw('wayManual'), pw('wayManualD'))}
        </View>
      ) : null}
      {row.enabled && severalWays && !owner ? (
        <T size={13.5} color={color.onSurfaceVariant} style={styles.plain}>
          {pw('wayIs', { way: wayWord(row.way) })}
        </T>
      ) : null}
      {row.enabled && !severalWays ? (
        <T size={13.5} color={color.onSurfaceVariant} style={styles.plain}>
          {pw('manualOnly')}
        </T>
      ) : null}
      <ErrorNote failure={props.failure} />
      {row.enabled && owner ? (
        <View style={styles.addRow}>
          <Btn tone="outline" small icon="add" label={pw('add')} onPress={props.onAdd} />
        </View>
      ) : null}
    </Sheet>
  );
}

/** A secret typed and masked as it is (SEC-08): never filled in, kept or shown again. */
function SecretField(props: {
  label: string;
  value: string;
  onChange: (text: string) => void;
  secret?: boolean;
}): React.JSX.Element {
  const [focused, setFocused] = useState(false);
  return (
    <View style={styles.secretWrap}>
      <View style={[styles.secretBox, focused ? styles.secretFocus : null]}>
        <View style={styles.secretLabel} pointerEvents="none">
          <T size={12} color={focused ? color.primary : color.onSurfaceVariant} line={1.3}>
            {props.label}
          </T>
        </View>
        <TextInput
          accessibilityLabel={props.label}
          value={props.value}
          onChangeText={props.onChange}
          onFocus={() => {
            setFocused(true);
          }}
          onBlur={() => {
            setFocused(false);
          }}
          secureTextEntry={props.secret === true}
          autoCapitalize="none"
          autoCorrect={false}
          autoComplete="off"
          importantForAutofill="no"
          maxLength={500}
          style={styles.secretInput}
        />
      </View>
    </View>
  );
}

/** What the keys' sheet holds while it is open: the four keys stay here, and go with the sheet. */
export interface KeysTyped {
  accountId: string;
  appKey: string;
  appSecret: string;
  username: string;
  password: string;
  sandbox: boolean;
}

/**
 * bKash's keys (WAL-09, WAL-10): the account the money comes to, the four fields, test mode, and Save and test. They are
 * never shown again, so changing them means entering all four. Saved and tested, it asks separately whether to turn
 * automated checkout on, so connecting never changes how money is taken by itself.
 */
export function GatewaySheet(props: {
  open: boolean;
  onClose: () => void;
  row: PaymentMethodRow;
  fee: string;
  typed: KeysTyped;
  onTyped: (typed: KeysTyped) => void;
  /** Keys were saved before this sheet opened. */
  saved: PaymentAccount | undefined;
  answer: GatewayTest | null;
  connected: boolean;
  busy: boolean;
  failure: Failure | null;
  onSave: () => void;
  onTest: () => void;
  onRemove: () => void;
  onTurnOn: () => void;
}): React.JSX.Element {
  const { typed } = props;
  const set = (change: Partial<KeysTyped>): void => {
    props.onTyped({ ...typed, ...change });
  };
  const filled = [typed.appKey, typed.appSecret, typed.username, typed.password].every(
    (value) => value.trim() !== '',
  );
  if (props.connected) {
    return (
      <Sheet open={props.open} onClose={props.onClose} title={pw('gwTitle')}>
        <Note kind="ok" icon="check">
          {pw('gwOk')}
        </Note>
        <T size={13.5} color={color.onSurfaceVariant} style={styles.plain}>
          {pw('wayAutoD', { fee: props.fee })}
        </T>
        <T size={13.5} color={color.onSurfaceVariant} style={styles.plain}>
          {pw('autoNote')}
        </T>
        <ErrorNote failure={props.failure} />
        <View style={styles.foot}>
          <Btn tone="outline" label={pw('gwLater')} onPress={props.onClose} style={{ flex: 1 }} />
          <Btn label={pw('gwOn')} busy={props.busy} onPress={props.onTurnOn} style={{ flex: 1 }} />
        </View>
      </Sheet>
    );
  }
  const answer = props.answer ? gatewayAnswer(props.answer) : null;
  return (
    <Sheet open={props.open} onClose={props.onClose} title={pw('gwTitle')} scroll>
      {answer ? (
        <Note
          kind={answer.tone === 'ok' ? 'ok' : answer.tone === 'bad' ? 'err' : 'info'}
          icon={answer.tone === 'ok' ? 'check' : 'warn'}
        >
          {answer.text}
        </Note>
      ) : null}
      {props.row.accounts.length === 0 ? <Note icon="warn">{pw('gwNoAccount')}</Note> : null}
      {props.saved ? (
        <Note kind="grey" icon="lock">
          {pw('gwSaved')}
        </Note>
      ) : (
        <T size={13.5} color={color.onSurfaceVariant} style={styles.plain}>
          {pw('gwLead')}
        </T>
      )}
      <T size={14} weight={600} style={styles.label}>
        {pw('gwAccount')}
      </T>
      {props.row.accounts.map((account) => (
        <Pressable
          key={account.id}
          accessibilityRole="radio"
          accessibilityState={{ checked: typed.accountId === account.id }}
          onPress={() => {
            set({ accountId: account.id });
          }}
          style={[styles.pick, typed.accountId === account.id ? styles.pickOn : null]}
        >
          <Radio on={typed.accountId === account.id} />
          <T size={15} weight={500}>
            {`${accountNumberOf(account)} · ${typeWord(account.accountType)}`}
          </T>
        </Pressable>
      ))}
      <SecretField
        label={pw('gwKey')}
        value={typed.appKey}
        secret
        onChange={(appKey) => {
          set({ appKey });
        }}
      />
      <SecretField
        label={pw('gwSecret')}
        value={typed.appSecret}
        secret
        onChange={(appSecret) => {
          set({ appSecret });
        }}
      />
      <SecretField
        label={pw('gwUser')}
        value={typed.username}
        onChange={(username) => {
          set({ username });
        }}
      />
      <SecretField
        label={pw('gwPass')}
        value={typed.password}
        secret
        onChange={(password) => {
          set({ password });
        }}
      />
      <View style={styles.testRow}>
        <View style={{ flex: 1 }}>
          <T size={15} weight={500}>
            {pw('gwTest')}
          </T>
          <T size={13.5} color={color.onSurfaceVariant}>
            {pw('gwTestD')}
          </T>
        </View>
        <Switch
          on={typed.sandbox}
          label={pw('gwTest')}
          onChange={(sandbox) => {
            set({ sandbox });
          }}
        />
      </View>
      {props.saved ? (
        <View style={styles.savedRow}>
          <Btn
            tone="outline"
            small
            label={pw('gwTestBtn')}
            disabled={props.busy}
            onPress={props.onTest}
          />
          <Btn
            tone="text"
            small
            label={pw('gwRemove')}
            textColor={color.error}
            disabled={props.busy}
            onPress={props.onRemove}
          />
        </View>
      ) : null}
      <ErrorNote failure={props.failure} />
      <View style={styles.foot}>
        <Btn
          label={props.saved ? pw('gwChange') : pw('gwSave')}
          busy={props.busy}
          disabled={!filled || typed.accountId === ''}
          onPress={props.onSave}
          style={{ flex: 1 }}
        />
      </View>
    </Sheet>
  );
}

/** The keys' sheet starting state: the account it starts on, nothing typed, test mode as saved. */
export function keysTypedOf(row: PaymentMethodRow, start: string): KeysTyped {
  return {
    accountId: start,
    appKey: '',
    appSecret: '',
    username: '',
    password: '',
    sandbox: keyedAccount(row)?.sandbox ?? false,
  };
}

/**
 * Deleting an account (the web's dlg-pm33-delete): the active one says customers can't pay by the wallet until another
 * is active (WAL-04).
 */
export function DeleteDialog(props: {
  open: boolean;
  onClose: () => void;
  method: AccountMethod;
  account: PaymentAccount;
  busy: boolean;
  failure: Failure | null;
  onDelete: () => void;
}): React.JSX.Element {
  const name = methodName(props.method);
  return (
    <Dialog
      open={props.open}
      onClose={props.onClose}
      title={pw('delTitle')}
      buttons={
        <>
          <Btn tone="danger" label={pw('del')} busy={props.busy} onPress={props.onDelete} />
          <Btn tone="text" label={pw('keep')} onPress={props.onClose} />
        </>
      }
    >
      <DialogText>
        {props.account.active ? pw('delActive', { wallet: name }) : pw('delPlain')}
      </DialogText>
      {props.failure ? (
        <View style={{ marginTop: 12, marginHorizontal: -16 }}>
          <ErrorNote failure={props.failure} />
        </View>
      ) : null}
    </Dialog>
  );
}

/** Removing bKash's keys (the web's dlg-pm33-gw-remove): automated checkout stops, the wallet goes back to the listener. */
export function RemoveKeysDialog(props: {
  open: boolean;
  onClose: () => void;
  busy: boolean;
  failure: Failure | null;
  onRemove: () => void;
}): React.JSX.Element {
  return (
    <Dialog
      open={props.open}
      onClose={props.onClose}
      title={pw('gwRmTitle')}
      buttons={
        <>
          <Btn tone="danger" label={pw('gwRemove')} busy={props.busy} onPress={props.onRemove} />
          <Btn tone="text" label={pw('keep')} onPress={props.onClose} />
        </>
      }
    >
      <DialogText>{pw('gwRmText')}</DialogText>
      {props.failure ? (
        <View style={{ marginTop: 12, marginHorizontal: -16 }}>
          <ErrorNote failure={props.failure} />
        </View>
      ) : null}
    </Dialog>
  );
}

const styles = StyleSheet.create({
  chips: { flexDirection: 'row', gap: 8, paddingHorizontal: 16, paddingBottom: 12 },
  // F-38b: under the segments' own 12dp, 13.5 as the sketch writes it (the polish).
  hint: { paddingHorizontal: 20, marginBottom: 14 },
  // Right under the last field's own 14dp, as the sketch's `padding:0 16px` draws the button.
  foot: { flexDirection: 'row', gap: 10, paddingHorizontal: 16 },
  head: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 20,
    paddingTop: 4,
    paddingBottom: 12,
  },
  titleLine: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  accounts: {
    borderTopWidth: 1,
    borderTopColor: color.outlineVariant,
    marginBottom: 12,
  },
  account: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 20,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: color.outlineVariant,
  },
  accountMain: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 12, minWidth: 0 },
  accountChips: { flexDirection: 'row', flexWrap: 'wrap', gap: 4, marginTop: 6 },
  ways: {
    borderTopWidth: 1,
    borderTopColor: color.outlineVariant,
    paddingHorizontal: 20,
    paddingTop: 12,
    paddingBottom: 4,
  },
  way: { paddingVertical: 10 },
  wayRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 12, minHeight: 44 },
  plain: { paddingHorizontal: 20, paddingBottom: 12 },
  addRow: { flexDirection: 'row', paddingHorizontal: 20, paddingTop: 4 },
  label: { paddingHorizontal: 20, paddingBottom: 8 },
  pick: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginHorizontal: 16,
    marginBottom: 8,
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderRadius: 16,
    backgroundColor: color.surfaceLow,
    borderWidth: 2,
    borderColor: 'transparent',
  },
  pickOn: { backgroundColor: '#e6f4f1', borderColor: color.primary },
  secretWrap: { marginHorizontal: 16, marginBottom: 14, marginTop: 6 },
  secretBox: {
    minHeight: 56,
    borderWidth: 1,
    borderColor: color.outline,
    borderRadius: 8,
    paddingHorizontal: 14,
    paddingTop: 12,
    paddingBottom: 10,
    justifyContent: 'center',
  },
  secretFocus: { borderWidth: 2, borderColor: color.primary, paddingHorizontal: 13 },
  secretLabel: {
    position: 'absolute',
    top: -10,
    left: 10,
    paddingHorizontal: 4,
    backgroundColor: SHEET_BG,
  },
  secretInput: {
    fontFamily: font.regular,
    fontSize: 16,
    color: color.onSurface,
    padding: 0,
    includeFontPadding: false,
  },
  testRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 20,
    paddingVertical: 10,
  },
  savedRow: { flexDirection: 'row', gap: 8, paddingHorizontal: 20, paddingBottom: 8 },
});

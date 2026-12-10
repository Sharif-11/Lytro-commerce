import { useNavigation, type NavigationProp } from '@react-navigation/native';
import { useCallback, useMemo, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { failureOf, useHub, useLoad, type Failure, type RootParams } from '../../hub/hub-context';
import { ErrorNote, LoadFailed } from '../../hub/ui/failure';
import { Btn, Icon, Note, SkeletonRows, T } from '../../hub/ui/kit';
import { EFab, Lead, Page } from '../../settings/kit';
import { color } from '../../ui/theme';
import type {
  AccountMethod,
  GatewayTest,
  PaymentAccount,
  PaymentMethodRow,
  PaymentMethodsView,
  PaymentWay,
} from '../model';
import { PayMethodsApi } from '../pay-methods-api';
import { PhoneSheet } from '../phone-sheet';
import {
  bankBody,
  bankReady,
  bankTypedOf,
  feesOf,
  firstTime,
  gatewayStart,
  keyedAccount,
  linesOf,
  listActive,
  listenerNote,
  listSwitched,
  listWith,
  listWithout,
  noPhone,
  problemsAt,
  retiringTag,
  walletBody,
  walletReady,
  walletsOf,
  type BankTyped,
  type MethodLine,
  type WalletTyped,
} from '../rules';
import { MethodTile, TagChip } from '../ui';
import { pw } from '../words';
import {
  BankSheet,
  DeleteDialog,
  GatewaySheet,
  keysTypedOf,
  MethodSheet,
  RemoveKeysDialog,
  WalletSheet,
  type KeysTyped,
} from './sheets';

/**
 * Settings > Payment methods (E1: F-10, F-37; the web's settings/payment-methods, WAL-01…WAL-21). With no verified
 * owner phone (TVR-01) the shop takes cash on delivery only: the built line with ভেরিফাই করুন (F-11's sheet), cash on
 * delivery on, and the methods greyed (F-10). With one: the web's lead, a row for each wallet set up and the bank, the
 * listener's note, and অ্যাকাউন্ট যোগ (F-38). A row opens its method as a sheet. Only the owner changes anything (WAL-07);
 * staff who can view read the same with no controls.
 */
export function PaymentMethodsBody(props: {
  view: PaymentMethodsView | null;
  loadFailure: Failure | null;
  onRetry: () => void;
  owner: boolean;
  /** The listener phones working now; null until read (or for staff). */
  phones: number | null;
  failure: Failure | null;
  onVerify: () => void;
  onOpen: (method: AccountMethod) => void;
  onAddTo: (method: AccountMethod) => void;
  onAddAccount: () => void;
  onPair: () => void;
  over?: React.ReactNode;
}): React.JSX.Element {
  const { view, owner } = props;
  const locked = view !== null && noPhone(view);
  const lines = view ? linesOf(view, owner) : [];
  const note = view && !locked ? listenerNote(view, props.phones) : null;
  const fab =
    view && !locked && owner && walletsOf(view).length > 0 ? (
      <EFab label={pw('addShort')} onPress={props.onAddAccount} />
    ) : null;
  return (
    <Page title={pw('title')} fab={fab} over={props.over}>
      {view === null ? (
        props.loadFailure ? (
          <LoadFailed
            title={pw('loadFailed')}
            failure={props.loadFailure}
            onRetry={props.onRetry}
          />
        ) : (
          <SkeletonRows rows={5} />
        )
      ) : locked ? (
        <>
          <Note
            icon="lock"
            below={
              owner ? (
                <View style={styles.noteAction}>
                  <Btn small label={pw('verifyNow')} onPress={props.onVerify} />
                </View>
              ) : null
            }
          >
            {pw('noPhone')}
          </Note>
          <ErrorNote failure={props.failure} />
          <View style={styles.row}>
            <View style={styles.cod}>
              <Icon name="cash" size={20} color="#14521a" />
            </View>
            <View style={styles.tx}>
              <T size={15.5} weight={500} line={1.35}>
                {pw('codName')}
              </T>
              <T size={13} color={color.onSurfaceVariant} line={1.4}>
                {pw('cod')}
              </T>
            </View>
            <TagChip tag={{ label: pw('on'), bg: '#dcf2dc', fg: '#14521a' }} />
          </View>
          {lines.map((line) => (
            <MethodRow
              key={line.method}
              line={line}
              onPress={owner ? props.onVerify : null}
              onAdd={null}
            />
          ))}
        </>
      ) : (
        <>
          <Lead>{pw('lead')}</Lead>
          {owner ? null : <Note kind="grey">{pw('staff')}</Note>}
          {owner && firstTime(view) ? <Note>{pw('first')}</Note> : null}
          <ErrorNote failure={props.failure} />
          {lines.map((line) => (
            <MethodRow
              key={line.method}
              line={line}
              onPress={() => {
                props.onOpen(line.method);
              }}
              onAdd={
                line.add
                  ? () => {
                      props.onAddTo(line.method);
                    }
                  : null
              }
            />
          ))}
          {note ? (
            <Note
              kind={note.ok ? 'ok' : 'info'}
              icon={note.ok ? 'check' : 'info'}
              below={
                note.ok || !owner ? null : (
                  <View style={styles.noteAction}>
                    <Btn small tone="outline" label={pw('pair')} onPress={props.onPair} />
                  </View>
                )
              }
            >
              {note.text}
            </Note>
          ) : null}
          <Lead>{pw('cod')}</Lead>
        </>
      )}
    </Page>
  );
}

/** One method's row (the sketch's `p()`): its tile, name and line, and its state, যোগ or the lock on the right. */
function MethodRow(props: {
  line: MethodLine;
  onPress: (() => void) | null;
  onAdd: (() => void) | null;
}): React.JSX.Element {
  const { line } = props;
  return (
    <Pressable
      accessibilityRole="button"
      disabled={props.onPress === null}
      onPress={props.onPress ?? undefined}
      android_ripple={{ color: 'rgba(22,29,28,0.08)' }}
      style={[styles.row, line.locked ? { opacity: 0.45 } : null]}
    >
      <MethodTile method={line.method} />
      <View style={styles.tx}>
        <View style={styles.titleLine}>
          <T size={15.5} weight={500} line={1.35} lines={1}>
            {line.title}
          </T>
          {line.retiring && !line.locked ? <TagChip tag={retiringTag()} /> : null}
        </View>
        <T size={13} color={color.onSurfaceVariant} line={1.4}>
          {line.sub}
        </T>
      </View>
      {line.locked ? (
        <Icon name="lock" size={20} color={color.onSurfaceVariant} />
      ) : line.tag ? (
        <TagChip tag={line.tag} />
      ) : props.onAdd ? (
        <Btn small tone="outline" label={pw('addRow')} onPress={props.onAdd} />
      ) : null}
    </Pressable>
  );
}

/** What is open over the page; each names its method, read fresh from the page's own answer. */
type Open =
  | { kind: 'method'; method: AccountMethod }
  | { kind: 'add' }
  | { kind: 'account'; method: AccountMethod; accountId: string | null; back: boolean }
  | { kind: 'delete'; method: AccountMethod; accountId: string; back: boolean }
  | { kind: 'keys'; method: AccountMethod }
  | { kind: 'removeKeys'; method: AccountMethod; accountId: string }
  | { kind: 'phone' };

const EMPTY_WALLET: WalletTyped = { number: '', accountName: '', type: 'personal', note: '' };

/** The page with its calls: the methods, the fees and the listener phones for the owner, and every change. */
export function PaymentMethodsScreen(): React.JSX.Element {
  const hub = useHub();
  const navigation = useNavigation<NavigationProp<RootParams>>();
  const api = useMemo(() => new PayMethodsApi(hub.client), [hub.client]);
  const owner = hub.viewer.isOwner;
  const load = useLoad(() => api.view(), [api]);
  const rates = useLoad(() => (owner ? api.rates() : Promise.resolve(null)), [api, owner]);
  const phonesLoad = useLoad(
    () => (owner ? api.listenerPhones() : Promise.resolve(null)),
    [api, owner],
  );
  const [fresh, setFresh] = useState<PaymentMethodsView | null>(null);
  const view = fresh ?? load.data;
  const [open, setOpen] = useState<Open | null>(null);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<Failure | null>(null);
  // An account's sheet.
  const [wallet, setWallet] = useState<WalletTyped>(EMPTY_WALLET);
  const [picked, setPicked] = useState<AccountMethod>('bkash');
  const [numberError, setNumberError] = useState<string | null>(null);
  const [problems, setProblems] = useState<Record<string, string>>({});
  const [bank, setBank] = useState<BankTyped>(() => bankTypedOf(null));
  // bKash's keys: typed here while the sheet is open, dropped when it closes.
  const [keys, setKeys] = useState<KeysTyped | null>(null);
  const [answer, setAnswer] = useState<GatewayTest | null>(null);
  const [connected, setConnected] = useState(false);
  const [savedKeys, setSavedKeys] = useState<PaymentAccount | undefined>(undefined);
  const fees = feesOf(rates.data);
  const phones = phonesLoad.data?.active ?? null;
  const locked = Boolean(hub.me?.setup);

  const rowOf = useCallback(
    (method: AccountMethod): PaymentMethodRow | undefined =>
      view?.methods.find((row) => row.method === method),
    [view],
  );
  const accountOf = (row: PaymentMethodRow | undefined, id: string | null): PaymentAccount | null =>
    row?.accounts.find((account) => account.id === id) ?? null;

  const close = (): void => {
    setOpen(null);
    setFailure(null);
    setKeys(null);
    setAnswer(null);
    setConnected(false);
  };
  /** Back to the method's sheet the account was opened from, else closed. */
  const back = (method: AccountMethod, from: boolean): void => {
    setFailure(null);
    setOpen(from ? { kind: 'method', method } : null);
  };

  /** A write: its answer is the page now (and Home's checklist may tick). */
  const run = async (work: () => Promise<PaymentMethodsView | null>): Promise<boolean> => {
    setBusy(true);
    setFailure(null);
    try {
      const answered = await work();
      if (answered) setFresh(answered);
      else {
        setFresh(await api.view());
      }
      hub.reloadHome();
      return true;
    } catch (error: unknown) {
      setFailure(failureOf(error));
      return false;
    } finally {
      setBusy(false);
    }
  };

  const openAccount = (
    method: AccountMethod,
    account: PaymentAccount | null,
    from: boolean,
  ): void => {
    setFailure(null);
    setNumberError(null);
    setProblems({});
    setWallet(
      account
        ? {
            number: account.number ?? '',
            accountName: account.accountName,
            type: account.accountType ?? 'personal',
            note: account.note ?? '',
          }
        : EMPTY_WALLET,
    );
    setBank(bankTypedOf(account));
    setOpen({ kind: 'account', method, accountId: account?.id ?? null, back: from });
  };

  const openKeys = (row: PaymentMethodRow): void => {
    setFailure(null);
    setAnswer(null);
    setConnected(false);
    setSavedKeys(keyedAccount(row));
    setKeys(keysTypedOf(row, gatewayStart(row)));
    setOpen({ kind: 'keys', method: row.method });
  };

  /** Saves the method's list with this account in it; a new one comes back not active (WAL-04). */
  const submitWallet = (
    row: PaymentMethodRow,
    account: PaymentAccount | null,
    body: Parameters<typeof listWith>[2],
    from: boolean,
  ): void => {
    const index = account ? row.accounts.indexOf(account) : row.accounts.length;
    setProblems({});
    setBusy(true);
    setFailure(null);
    api
      .save(row.method, listWith(row, account, body))
      .then((answered) => {
        setFresh(answered);
        hub.reloadHome();
        if (!account) hub.toast(pw('added'));
        back(row.method, from);
      })
      .catch((error: unknown) => {
        const failed = failureOf(error);
        const fields = problemsAt(fieldsOf(failed), index);
        setProblems(fields);
        // A word on a field is said under it; anything else in the sheet's note.
        setFailure(Object.keys(fields).length > 0 ? null : failed);
      })
      .finally(() => {
        setBusy(false);
      });
  };

  // Automated needs keys, and an account chosen to run on (WAL-10); with no keys it opens their sheet.
  const chooseWay = (row: PaymentMethodRow, next: PaymentWay): void => {
    if (next === row.way) return;
    if (next === 'automated') {
      const keyed = keyedAccount(row);
      if (!keyed) {
        openKeys(row);
        return;
      }
      void run(async () => {
        if (!keyed.automated) await api.selectAutomated(keyed.id);
        return api.way(row.method, next);
      });
      return;
    }
    void run(() => api.way(row.method, next));
  };

  let over: React.ReactNode = null;
  if (open?.kind === 'phone') {
    over = (
      <PhoneSheet
        open
        onClose={close}
        onAdded={() => {
          close();
          setFresh(null);
          load.reload();
          hub.reloadHome();
        }}
      />
    );
  } else if (open?.kind === 'method') {
    const row = rowOf(open.method);
    if (row)
      over = (
        <MethodSheet
          open
          onClose={close}
          row={row}
          owner={owner}
          busy={busy}
          failure={failure}
          fees={fees}
          phones={phones ?? 0}
          onSwitch={(on) => {
            void run(() => api.save(row.method, listSwitched(row, on)));
          }}
          onMakeActive={(account) => {
            void run(() => api.save(row.method, listActive(row, account)));
          }}
          onEdit={(account) => {
            openAccount(row.method, account, true);
          }}
          onAdd={() => {
            openAccount(row.method, null, true);
          }}
          onWay={(next) => {
            chooseWay(row, next);
          }}
          onKeys={() => {
            openKeys(row);
          }}
          onPair={() => {
            close();
            navigation.navigate('Listener');
          }}
        />
      );
  } else if (open?.kind === 'add' && view) {
    const choices = walletsOf(view).map((row) => row.method);
    const row = rowOf(picked) ?? walletsOf(view)[0];
    if (row)
      over = (
        <WalletSheet
          open
          onClose={close}
          choices={choices}
          method={row.method}
          onMethod={(method) => {
            setPicked(method);
            setNumberError(null);
          }}
          editing={false}
          typed={wallet}
          onTyped={(typed) => {
            setWallet(typed);
            setNumberError(null);
          }}
          numberError={numberError}
          problems={problems}
          failure={failure}
          busy={busy}
          ready={walletReady(wallet)}
          locked={locked}
          onSave={() => {
            const checked = walletBody(row, null, wallet);
            if ('error' in checked) {
              setNumberError(checked.error);
              return;
            }
            submitWallet(row, null, checked.body, false);
          }}
        />
      );
  } else if (open?.kind === 'account') {
    const row = rowOf(open.method);
    const account = accountOf(row, open.accountId);
    const from = open.back;
    if (row && row.kind === 'bank')
      over = (
        <BankSheet
          open
          onClose={() => {
            back(row.method, from);
          }}
          editing={account !== null}
          typed={bank}
          onTyped={setBank}
          problems={problems}
          failure={failure}
          busy={busy}
          ready={bankReady(bank)}
          locked={locked}
          onSave={() => {
            submitWallet(row, account, bankBody(account, bank), from);
          }}
          {...(account
            ? {
                onDelete: () => {
                  setOpen({
                    kind: 'delete',
                    method: row.method,
                    accountId: account.id,
                    back: from,
                  });
                },
              }
            : {})}
        />
      );
    else if (row)
      over = (
        <WalletSheet
          open
          onClose={() => {
            back(row.method, from);
          }}
          method={row.method}
          editing={account !== null}
          typed={wallet}
          onTyped={(typed) => {
            setWallet(typed);
            setNumberError(null);
          }}
          numberError={numberError}
          problems={problems}
          failure={failure}
          busy={busy}
          ready={walletReady(wallet)}
          locked={locked}
          onSave={() => {
            const checked = walletBody(row, account, wallet);
            if ('error' in checked) {
              setNumberError(checked.error);
              return;
            }
            submitWallet(row, account, checked.body, from);
          }}
          {...(account
            ? {
                onDelete: () => {
                  setOpen({
                    kind: 'delete',
                    method: row.method,
                    accountId: account.id,
                    back: from,
                  });
                },
              }
            : {})}
        />
      );
  } else if (open?.kind === 'delete') {
    const row = rowOf(open.method);
    const account = accountOf(row, open.accountId);
    const from = open.back;
    if (row && account)
      over = (
        <DeleteDialog
          open
          onClose={() => {
            back(row.method, from);
          }}
          method={row.method}
          account={account}
          busy={busy}
          failure={failure}
          onDelete={() => {
            // One taking automated payments returns the wallet to the listener first, as removing keys does.
            void run(async () => {
              if (account.automated && row.way === 'automated')
                await api.way(row.method, 'listener');
              return api.save(row.method, listWithout(row, account));
            }).then((ok) => {
              if (ok) back(row.method, from);
            });
          }}
        />
      );
  } else if (open?.kind === 'keys' && keys) {
    const row = rowOf(open.method);
    if (row)
      over = (
        <GatewaySheet
          open
          onClose={close}
          row={row}
          fee={fees.automated}
          typed={keys}
          onTyped={setKeys}
          saved={savedKeys}
          answer={answer}
          connected={connected}
          busy={busy}
          failure={failure}
          onSave={() => {
            const typed = keys;
            setAnswer(null);
            void run(async () => {
              await api.saveKeys(typed.accountId, {
                appKey: typed.appKey.trim(),
                appSecret: typed.appSecret.trim(),
                username: typed.username.trim(),
                password: typed.password.trim(),
                sandbox: typed.sandbox,
              });
              const tested = await api.testKeys(typed.accountId);
              if (!tested.ok) {
                setAnswer(tested);
                return null;
              }
              if (row.way !== 'automated') {
                setConnected(true);
                return null;
              }
              // Already on automated: the keys just moved or changed, so there's nothing more to ask.
              const chosen = row.accounts.find((account) => account.id === typed.accountId);
              const answered =
                chosen && !chosen.automated ? await api.selectAutomated(typed.accountId) : null;
              close();
              return answered;
            });
          }}
          onTest={() => {
            if (!savedKeys) return;
            setAnswer(null);
            setBusy(true);
            setFailure(null);
            api
              .testKeys(savedKeys.id)
              .then(setAnswer)
              .catch((error: unknown) => {
                setFailure(failureOf(error));
              })
              .finally(() => {
                setBusy(false);
              });
          }}
          onRemove={() => {
            if (savedKeys)
              setOpen({ kind: 'removeKeys', method: row.method, accountId: savedKeys.id });
          }}
          onTurnOn={() => {
            const accountId = keys.accountId;
            void run(async () => {
              await api.selectAutomated(accountId);
              return api.way(row.method, 'automated');
            }).then((ok) => {
              if (ok) close();
            });
          }}
        />
      );
  } else if (open?.kind === 'removeKeys') {
    const row = rowOf(open.method);
    const accountId = open.accountId;
    if (row)
      over = (
        <RemoveKeysDialog
          open
          onClose={() => {
            setFailure(null);
            setOpen({ kind: 'keys', method: row.method });
          }}
          busy={busy}
          failure={failure}
          onRemove={() => {
            // The way goes first: the server won't leave a wallet choosing automated with nothing to run it on.
            void run(async () => {
              if (row.way === 'automated') await api.way(row.method, 'listener');
              await api.removeKeys(accountId);
              return null;
            }).then((ok) => {
              if (ok) close();
            });
          }}
        />
      );
  }

  return (
    <PaymentMethodsBody
      view={view}
      loadFailure={load.error ? failureOf(load.error) : null}
      onRetry={() => {
        setFresh(null);
        load.reload();
      }}
      owner={owner}
      phones={phones}
      failure={open === null ? failure : null}
      onVerify={() => {
        setOpen({ kind: 'phone' });
      }}
      onOpen={(method) => {
        setFailure(null);
        setOpen({ kind: 'method', method });
      }}
      onAddTo={(method) => {
        openAccount(method, null, false);
      }}
      onAddAccount={() => {
        setFailure(null);
        setNumberError(null);
        setProblems({});
        setWallet(EMPTY_WALLET);
        const first = view ? walletsOf(view)[0] : undefined;
        if (first && !rowOf(picked)) setPicked(first.method);
        setOpen({ kind: 'add' });
      }}
      onPair={() => {
        navigation.navigate('Listener');
      }}
      over={over}
    />
  );
}

/** The server's word on each field it refused (API-16's `details.fields`), from a failure. */
function fieldsOf(failure: Failure): Record<string, string> {
  const fields = failure.details.fields;
  if (!Array.isArray(fields)) return {};
  const out: Record<string, string> = {};
  for (const entry of fields as unknown[]) {
    if (typeof entry !== 'object' || entry === null) continue;
    const { field, message } = entry as { field?: unknown; message?: unknown };
    if (typeof field === 'string' && typeof message === 'string') out[field] = message;
  }
  return out;
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingVertical: 10,
    paddingHorizontal: 16,
    minHeight: 56,
  },
  tx: { flex: 1, minWidth: 0 },
  titleLine: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  cod: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#dcf2dc',
    alignItems: 'center',
    justifyContent: 'center',
  },
  noteAction: { flexDirection: 'row', marginTop: 8 },
});

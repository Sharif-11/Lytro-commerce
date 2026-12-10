import { ApiClientError } from '@lytronix/api-client';
import { useFocusEffect } from '@react-navigation/native';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Linking, Pressable, StyleSheet, View } from 'react-native';
import { copyText } from '../../../modules/lytro-share/src';
import { SITE_URL } from '../../config';
import { failureOf, useHub, type Failure } from '../../hub/hub-context';
import { dayKey, dayName, dhaka, isoDay, monthGrid } from '../../hub/rules';
import { ErrorNote, LoadFailed } from '../../hub/ui/failure';
import { Field } from '../../hub/ui/field';
import { Btn, Icon, Note, Sheet, SkeletonRows, T } from '../../hub/ui/kit';
import { hw, type HubWordKey } from '../../hub/words';
import { Card, EFab, LeadTile, Page, SetRow } from '../../settings/kit';
import { color } from '../../ui/theme';
import { ApiKeysApi } from '../api-keys-api';
import type { ApiKey, CreatedApiKey, RequestsFigure } from '../model';
import {
  dayYear,
  isLytros,
  keyLine,
  listed,
  mayReadRequests,
  newKeyBody,
  noOwnKey,
  requestsLine,
  websitesOf,
  websitesProblem,
} from '../rules';
import { kw } from '../words';

/** The developer docs (§7.48, SELLER-APP-DESIGN §7f "web-only on purpose"): lytro.app's own page, outside the app. */
const DOCS_URL = `${SITE_URL}/developers`;
/** API-01: a key's name at most (the validators' API_KEY_NAME_MAX_LENGTH). */
const NAME_MAX = 60;

const problemsOf = (error: unknown): Record<string, string> =>
  error instanceof ApiClientError ? error.fieldProblems() : {};

/**
 * F-32, API keys (the web's settings/api-keys, §7.26, API-01…API-08): what a key is for, the developer docs, the keys
 * with their first characters, websites, last use and expiry, Lytro's storefront key first and a revoked one greyed;
 * this cycle's requests for whoever may read the shop's payments; নতুন কী, a live key's edit and its revoke. A new
 * key's value is shown once, in its own sheet, and gone when the sheet closes.
 */
export function ApiKeysScreen(): React.JSX.Element {
  const hub = useHub();
  const api = useMemo(() => new ApiKeysApi(hub.client), [hub.client]);
  const [keys, setKeys] = useState<ApiKey[] | null>(null);
  const [requests, setRequests] = useState<RequestsFigure | null>(null);
  const [failure, setFailure] = useState<Failure | null>(null);
  const [adding, setAdding] = useState(false);
  const [created, setCreated] = useState<CreatedApiKey | null>(null);
  const [editing, setEditing] = useState<ApiKey | null>(null);
  const [revoking, setRevoking] = useState<ApiKey | null>(null);
  const readRequests = mayReadRequests(hub.viewer);

  const load = useCallback(() => {
    api
      .keys()
      .then((answer) => {
        setKeys(answer);
        setFailure(null);
      })
      .catch((error: unknown) => {
        setFailure(failureOf(error));
      });
    if (readRequests)
      api
        .requests()
        .then(setRequests)
        .catch(() => undefined);
  }, [api, readRequests]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  return (
    <ApiKeysBody
      keys={keys}
      requests={requests}
      failure={failure}
      now={new Date()}
      onRetry={load}
      onNew={() => {
        setAdding(true);
      }}
      onEdit={setEditing}
      onRevoke={setRevoking}
      onDocs={() => {
        void Linking.openURL(DOCS_URL).catch(() => undefined);
      }}
      sheets={
        <>
          <NewKeySheet
            open={adding}
            onClose={() => {
              setAdding(false);
            }}
            onCreate={(body) => api.create(body)}
            onCreated={(key) => {
              setAdding(false);
              setCreated(key);
              load();
            }}
          />
          <CreatedKeySheet
            created={created}
            onCopied={() => {
              hub.toast(kw('copied'));
            }}
            onClose={() => {
              setCreated(null);
            }}
          />
          <EditKeySheet
            editing={editing}
            onClose={() => {
              setEditing(null);
            }}
            onSave={(id, body) =>
              api.update(id, body).then(() => {
                setEditing(null);
                hub.toast(kw('saved'));
                load();
              })
            }
          />
          <RevokeSheet
            revoking={revoking}
            onClose={() => {
              setRevoking(null);
            }}
            onRevoke={(id) =>
              api.revoke(id).then(() => {
                setRevoking(null);
                hub.toast(kw('revokedToast'));
                load();
              })
            }
          />
        </>
      }
    />
  );
}

/** F-32 as drawn, from what the screen holds (the preview build draws it with the sketch's values). */
export function ApiKeysBody(props: {
  keys: readonly ApiKey[] | null;
  requests: RequestsFigure | null;
  failure: Failure | null;
  now: Date;
  onRetry: () => void;
  onNew: () => void;
  onEdit: (key: ApiKey) => void;
  onRevoke: (key: ApiKey) => void;
  onDocs: () => void;
  sheets?: React.ReactNode;
}): React.JSX.Element {
  const rows = props.keys ? listed(props.keys) : null;
  return (
    <Page
      title={kw('title')}
      fab={<EFab label={kw('newKey')} onPress={props.onNew} />}
      over={props.sheets}
    >
      <View style={styles.lead}>
        <T size={13.5} color={color.onSurfaceVariant}>
          {kw('lead')}
        </T>
      </View>
      <SetRow icon="code" title={kw('docsTitle')} sub={kw('docsBody')} onPress={props.onDocs} />
      {props.failure && !rows ? (
        <LoadFailed title={kw('loadFailed')} failure={props.failure} onRetry={props.onRetry} />
      ) : null}
      {!rows && !props.failure ? <SkeletonRows rows={2} /> : null}
      {rows && rows.length === 0 ? (
        <View style={styles.quiet}>
          <T size={14} color={color.onSurfaceVariant} line={1.5}>
            {kw('empty')}
          </T>
        </View>
      ) : null}
      {rows?.map((key) => (
        <KeyRow
          key={key.id}
          apiKey={key}
          now={props.now}
          onEdit={() => {
            props.onEdit(key);
          }}
          onRevoke={() => {
            props.onRevoke(key);
          }}
        />
      ))}
      {rows?.some(isLytros) ? (
        <View style={styles.quiet}>
          <T size={13} color={color.onSurfaceVariant} line={1.45}>
            {kw('storefrontNote')}
          </T>
        </View>
      ) : null}
      {rows && noOwnKey(rows) ? (
        <Card style={styles.noKey}>
          <T size={14} color={color.onSurfaceVariant} line={1.5}>
            {kw('noOwnKey')}
          </T>
          <View style={{ flexDirection: 'row', marginTop: 10 }}>
            <Btn small icon="add" label={kw('newKey')} onPress={props.onNew} />
          </View>
        </Card>
      ) : null}
      {props.requests ? (
        <Note kind="calm" icon="flash">
          {requestsLine(props.requests)}
        </Note>
      ) : null}
    </Page>
  );
}

/**
 * A key's row (the sketch's `k()`): the lock, its name with Lytro's or the revoked tag, the web's line, and ক্যানসেল
 * for a live key of the shop's own. A live one opens its edit; Lytro's and a revoked one open nothing.
 */
function KeyRow(props: {
  apiKey: ApiKey;
  now: Date;
  onEdit: () => void;
  onRevoke: () => void;
}): React.JSX.Element {
  const key = props.apiKey;
  const lytros = isLytros(key);
  const revoked = key.revokedAt !== null;
  const live = !lytros && !revoked;
  const body = (
    <>
      <LeadTile icon={lytros ? 'public' : 'lock'} />
      <View style={{ flex: 1, minWidth: 0 }}>
        <View style={styles.nameRow}>
          <T size={15} weight={500} line={1.35} lines={1} style={{ flexShrink: 1 }}>
            {lytros ? kw('storefront') : key.name}
          </T>
          {lytros ? <Chip label={kw('lytros')} bg="#dde8ff" fg="#0b3a7a" /> : null}
          {revoked ? <Chip label={kw('revoked')} bg="#ececec" fg="#3d3d3d" /> : null}
        </View>
        <T size={13} color={color.onSurfaceVariant} line={1.4} lines={1}>
          {keyLine(key, props.now)}
        </T>
      </View>
      {live ? (
        <Pressable
          accessibilityRole="button"
          hitSlop={4}
          onPress={props.onRevoke}
          style={styles.tbtn}
        >
          <T size={14} weight={600} color={color.primary}>
            {kw('revoke')}
          </T>
        </Pressable>
      ) : null}
    </>
  );
  return live ? (
    <Pressable
      accessibilityRole="button"
      onPress={props.onEdit}
      android_ripple={{ color: 'rgba(22,29,28,0.08)' }}
      style={styles.row}
    >
      {body}
    </Pressable>
  ) : (
    <View style={[styles.row, revoked ? { opacity: 0.55 } : null]}>{body}</View>
  );
}

/** A small `.st` tag beside the key's name. */
function Chip(props: { label: string; bg: string; fg: string }): React.JSX.Element {
  return (
    <View style={[styles.tag, { backgroundColor: props.bg }]}>
      <T size={12} weight={600} color={props.fg} line={1.2} clip>
        {props.label}
      </T>
    </View>
  );
}

/**
 * A new key (API-01, the web's sh-key-new): its name, the websites it may be used from, one a line (API-08), and the
 * day it stops working, if ever. The server makes the key and answers its value once.
 */
function NewKeySheet(props: {
  open: boolean;
  onClose: () => void;
  onCreate: (body: ReturnType<typeof newKeyBody>) => Promise<CreatedApiKey>;
  onCreated: (key: CreatedApiKey) => void;
}): React.JSX.Element {
  const [name, setName] = useState('');
  const [websites, setWebsites] = useState('');
  const [expiry, setExpiry] = useState<string | null>(null);
  const [picking, setPicking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  useEffect(() => {
    if (!props.open) return;
    setName('');
    setWebsites('');
    setExpiry(null);
    setError(null);
  }, [props.open]);
  const problems = problemsOf(error);
  return (
    <>
      <Sheet open={props.open && !picking} onClose={props.onClose} title={kw('newKey')} scroll>
        <Field
          label={kw('name')}
          value={name}
          onChange={setName}
          placeholder={kw('namePh')}
          max={NAME_MAX}
          {...(problems.name ? { error: problems.name } : {})}
        />
        <SitesField value={websites} onChange={setWebsites} error={websitesProblem(problems)} />
        <Field
          label={kw('expiry')}
          value={expiry ? `${dayName(expiry)} ${expiry.slice(0, 4)}` : kw('noExpiry')}
          onPress={() => {
            setPicking(true);
          }}
          {...(problems.expiresAt ? { error: problems.expiresAt } : {})}
        />
        {error !== null && Object.keys(problems).length === 0 ? (
          <ErrorNote failure={failureOf(error)} saving={false} />
        ) : null}
        <View style={styles.sheetFoot}>
          <Btn
            label={kw('create')}
            busy={busy}
            onPress={() => {
              setBusy(true);
              setError(null);
              props
                .onCreate(newKeyBody({ name, websites, expiry }))
                .then(props.onCreated)
                .catch(setError)
                .finally(() => {
                  setBusy(false);
                });
            }}
            style={{ flex: 1 }}
          />
        </View>
      </Sheet>
      <DaySheet
        open={props.open && picking}
        value={expiry}
        onClose={() => {
          setPicking(false);
        }}
        onPick={(day) => {
          setExpiry(day);
          setPicking(false);
        }}
      />
    </>
  );
}

/** The websites, one a line, with the web's help under the box (two lines, so not the field's one-line help). */
function SitesField(props: {
  value: string;
  onChange: (text: string) => void;
  error: string | undefined;
}): React.JSX.Element {
  return (
    <View style={{ marginBottom: 14 }}>
      <Field
        label={kw('sites')}
        value={props.value}
        onChange={props.onChange}
        placeholder="https://"
        multiline
        keyboard="url"
        max={2000}
        style={{ marginBottom: 4 }}
      />
      <T
        size={12}
        color={props.error ? color.error : color.onSurfaceVariant}
        line={1.4}
        style={{ paddingHorizontal: 30 }}
      >
        {props.error ?? kw('sitesHelp')}
      </T>
    </View>
  );
}

/** The expiry's day from a month's calendar, today or later; মেয়াদ নেই takes it off (as stock's D-21 picks a day). */
function DaySheet(props: {
  open: boolean;
  value: string | null;
  onClose: () => void;
  onPick: (day: string | null) => void;
}): React.JSX.Element {
  const now = new Date();
  const today = dhaka(now);
  const [month, setMonth] = useState({ y: today.y, m: today.m });
  const [day, setDay] = useState<string | null>(props.value);
  useEffect(() => {
    if (!props.open) return;
    setDay(props.value);
    const [y, m] = (props.value ?? '').split('-').map(Number);
    setMonth(y && m ? { y, m } : { y: today.y, m: today.m });
  }, [props.open]);
  const move = (step: number): void => {
    const index = month.y * 12 + (month.m - 1) + step;
    setMonth({ y: Math.floor(index / 12), m: (index % 12) + 1 });
  };
  const first = isoDay(now);
  return (
    <Sheet open={props.open} onClose={props.onClose} title={kw('expiry')}>
      <View style={styles.monthRow}>
        <T size={14} weight={700} style={{ flex: 1 }}>
          {`${hw(`month_${String(month.m)}` as HubWordKey)} ${String(month.y)}`}
        </T>
        <Pressable
          accessibilityLabel="previous"
          hitSlop={8}
          onPress={() => {
            move(-1);
          }}
          style={{ transform: [{ rotate: '180deg' }] }}
        >
          <Icon name="chev" size={20} />
        </Pressable>
        <Pressable
          accessibilityLabel="next"
          hitSlop={8}
          onPress={() => {
            move(1);
          }}
        >
          <Icon name="chev" size={20} />
        </Pressable>
      </View>
      <View style={styles.grid}>
        {hw('weekdays')
          .split(',')
          .map((weekday, index) => (
            <View key={`w${String(index)}`} style={styles.weekday}>
              <T size={12} color={color.onSurfaceVariant}>
                {weekday}
              </T>
            </View>
          ))}
        {monthGrid(month.y, month.m).map((date, index) => {
          if (date === null) return <View key={`b${String(index)}`} style={styles.cell} />;
          const key = dayKey(month.y, month.m, date);
          const gone = key < first;
          const on = key === day;
          return (
            <View key={key} style={styles.cell}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={dayName(key)}
                disabled={gone}
                onPress={() => {
                  setDay(key);
                }}
                style={[styles.day, on ? styles.dayOn : null]}
              >
                <T size={14} color={on ? '#fff' : gone ? color.outlineVariant : color.onSurface}>
                  {String(date)}
                </T>
              </Pressable>
            </View>
          );
        })}
      </View>
      <View style={styles.sheetFoot}>
        <Btn
          tone="outline"
          label={kw('noExpiry')}
          onPress={() => {
            props.onPick(null);
          }}
          style={{ flex: 1 }}
        />
        <Btn
          label={kw('pickDay')}
          disabled={day === null}
          onPress={() => {
            props.onPick(day);
          }}
          style={{ flex: 1.5 }}
        />
      </View>
    </Sheet>
  );
}

/**
 * API-01 (the web's sh-key-created): the key's value, this one time, with কপি. It lives only in this sheet's props:
 * closing drops it, and it is never logged or kept.
 */
export function CreatedKeySheet(props: {
  created: CreatedApiKey | null;
  onCopied: () => void;
  onClose: () => void;
}): React.JSX.Element {
  const value = props.created?.key ?? '';
  return (
    <Sheet open={props.created !== null} onClose={props.onClose} title={kw('createdTitle')}>
      <View style={styles.sheetBody}>
        <T size={13.5} color={color.onSurfaceVariant} line={1.5}>
          {kw('createdLead')}
        </T>
        <View style={styles.secret}>
          <T size={13} line={1.5} style={{ fontFamily: 'monospace' }}>
            {value}
          </T>
        </View>
        <View style={{ flexDirection: 'row' }}>
          <Btn
            small
            tone="outline"
            icon="copy"
            label={kw('copy')}
            onPress={() => {
              if (copyText(value)) props.onCopied();
            }}
          />
        </View>
      </View>
      <View style={styles.sheetFoot}>
        <Btn label={kw('done')} onPress={props.onClose} style={{ flex: 1 }} />
      </View>
    </Sheet>
  );
}

/**
 * A live key's name and websites (API-01, API-08, the web's sh-key-edit); its expiry is shown, set when it was made,
 * and its value is never shown again.
 */
function EditKeySheet(props: {
  editing: ApiKey | null;
  onClose: () => void;
  onSave: (id: string, body: { name: string; websites: string[] }) => Promise<void>;
}): React.JSX.Element {
  const [name, setName] = useState('');
  const [websites, setWebsites] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  useEffect(() => {
    if (!props.editing) return;
    setName(props.editing.name);
    setWebsites(props.editing.websites.join('\n'));
    setError(null);
  }, [props.editing]);
  const problems = problemsOf(error);
  const expiresAt = props.editing?.expiresAt ?? null;
  return (
    <Sheet open={props.editing !== null} onClose={props.onClose} title={kw('editTitle')} scroll>
      <Field
        label={kw('name')}
        value={name}
        onChange={setName}
        max={NAME_MAX}
        {...(problems.name ? { error: problems.name } : {})}
      />
      <SitesField value={websites} onChange={setWebsites} error={websitesProblem(problems)} />
      <Field label={kw('expiry')} value={expiresAt ? dayYear(expiresAt) : '—'} readOnly />
      <View style={styles.sheetBody}>
        <T size={13.5} color={color.onSurfaceVariant} line={1.5}>
          {kw('valueNever')}
        </T>
      </View>
      {error !== null && Object.keys(problems).length === 0 ? (
        <ErrorNote failure={failureOf(error)} saving={false} />
      ) : null}
      <View style={styles.sheetFoot}>
        <Btn
          label={kw('save')}
          busy={busy}
          onPress={() => {
            if (!props.editing) return;
            setBusy(true);
            setError(null);
            props
              .onSave(props.editing.id, { name: name.trim(), websites: websitesOf(websites) })
              .catch(setError)
              .finally(() => {
                setBusy(false);
              });
          }}
          style={{ flex: 1 }}
        />
      </View>
    </Sheet>
  );
}

/** API-03 (the web's sh-key-revoke): what revoking does, at once, and how to change keys without a break. */
function RevokeSheet(props: {
  revoking: ApiKey | null;
  onClose: () => void;
  onRevoke: (id: string) => Promise<void>;
}): React.JSX.Element {
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<Failure | null>(null);
  useEffect(() => {
    setFailure(null);
  }, [props.revoking]);
  return (
    <Sheet open={props.revoking !== null} onClose={props.onClose} title={kw('revokeTitle')}>
      <View style={styles.sheetBody}>
        <T size={15} line={1.5}>
          {kw('revokeCons')}
        </T>
      </View>
      <ErrorNote failure={failure} saving={false} />
      <View style={styles.sheetFoot}>
        <Btn
          tone="danger"
          label={kw('revoke')}
          busy={busy}
          onPress={() => {
            if (!props.revoking) return;
            setBusy(true);
            setFailure(null);
            props
              .onRevoke(props.revoking.id)
              .catch((error: unknown) => {
                setFailure(failureOf(error));
              })
              .finally(() => {
                setBusy(false);
              });
          }}
          style={{ flex: 1 }}
        />
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  lead: { paddingHorizontal: 20, paddingBottom: 8 },
  quiet: { paddingHorizontal: 20, paddingVertical: 8 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingVertical: 10,
    paddingHorizontal: 16,
    minHeight: 56,
  },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  tag: { height: 24, paddingHorizontal: 9, borderRadius: 12, justifyContent: 'center' },
  tbtn: { paddingVertical: 8, paddingHorizontal: 10 },
  noKey: { marginTop: 8, marginBottom: 12, padding: 16 },
  sheetBody: { paddingHorizontal: 20, paddingBottom: 12, gap: 10 },
  sheetFoot: { flexDirection: 'row', gap: 10, paddingHorizontal: 16, paddingTop: 4 },
  secret: {
    borderWidth: 1,
    borderColor: color.outlineVariant,
    borderRadius: 8,
    backgroundColor: color.surfaceLow,
    paddingVertical: 10,
    paddingHorizontal: 12,
  },
  monthRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
    paddingHorizontal: 20,
    paddingBottom: 4,
  },
  grid: { flexDirection: 'row', flexWrap: 'wrap', paddingHorizontal: 12, paddingBottom: 8 },
  weekday: { width: `${String(100 / 7)}%`, height: 24, alignItems: 'center' },
  cell: { width: `${String(100 / 7)}%`, alignItems: 'center' },
  day: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
  dayOn: { backgroundColor: color.primary, borderRadius: 20 },
});

import { MaterialIcons } from '@expo/vector-icons';
import type { ApiClient } from '@lytronix/api-client';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { failureOf, useHub, useLoad } from '../hub/hub-context';
import { Dialog, DialogText } from '../hub/ui/dialog';
import { ErrorNote, LoadFailed } from '../hub/ui/failure';
import { Btn, Note, SkeletonRows, T } from '../hub/ui/kit';
import { useCountdown } from '../lib/countdown';
import { TextButton } from '../ui/buttons';
import { Page } from '../settings/kit';
import { CodeBoxes, CODE_LENGTH } from '../ui/code-boxes';
import { color } from '../ui/theme';
import { deletionDay, deletionMoneyOf, shopsLine } from './deletion-rules';

export { deletionDay, shopsLine };

// PLAY-RELEASE-PLAN §1 (the owner, 2026-12-14/15; DL-01 to DL-11): deleting the account from the app, which Google Play
// asks for. An owner's shops go offline at once and everything goes after 7 days unless they sign in and cancel; a staff
// login (the shop's own, TEN-31) or an account with no shop goes at once. A code to the account's phone confirms it.

/** GET /me/deletion. */
export interface DeletionView {
  role: 'owner' | 'staff' | 'none';
  deletesAt: string | null;
  shops: { name: string; slug: string }[];
  staffCount: number;
  to: string | null;
}

/** POST /me/deletion/code: where the code went, how long it works and when another may be sent (CodeIssuedDto). */
export interface DeletionCodeSent {
  to: string;
  expiresInSeconds: number;
  resendAfterSeconds: number;
}

/** The account's deletion calls (apps/server account-deletion, the web's lytro.app/delete-account is its twin). */
export class DeletionApi {
  constructor(private readonly api: ApiClient) {}

  view(): Promise<DeletionView> {
    return this.api.get<DeletionView>('/me/deletion');
  }

  sendCode(): Promise<DeletionCodeSent> {
    return this.api.post<DeletionCodeSent>('/me/deletion/code');
  }

  confirm(code: string): Promise<{ role: DeletionView['role']; deletesAt: string | null }> {
    return this.api.post('/me/deletion', { code });
  }

  cancel(): Promise<{ ok: true }> {
    return this.api.post<{ ok: true }>('/me/deletion/cancel');
  }
}

const RED = '#ba1a1a';
const RED_SOFT = '#ffdad6';
/** DL-01, DL-02: the Account page's last row, red. */
export function DeleteRow(props: { staff: boolean; onPress: () => void }): React.JSX.Element {
  return (
    <Pressable onPress={props.onPress} accessibilityRole="button" style={styles.row}>
      <View style={[styles.lead, { backgroundColor: RED_SOFT }]}>
        <MaterialIcons name="delete" size={20} color={RED} />
      </View>
      <View style={{ flex: 1 }}>
        <T size={15} weight={600} color={RED}>
          {props.staff ? 'আমার লগইন ডিলিট করুন' : 'অ্যাকাউন্ট ডিলিট করুন'}
        </T>
        <T size={13} color={color.onSurfaceVariant}>
          {props.staff
            ? 'শুধু আপনার লগইন মুছবে; শপ যেমন আছে থাকবে'
            : 'আপনার শপ আর অ্যাকাউন্ট মুছে যাবে'}
        </T>
      </View>
      <MaterialIcons name="chevron-right" size={20} color={color.onSurfaceVariant} />
    </Pressable>
  );
}

function What(props: {
  icon: string;
  title: string;
  text: string;
  red?: boolean;
}): React.JSX.Element {
  return (
    <View style={styles.what}>
      <View style={[styles.lead, { backgroundColor: props.red ? RED_SOFT : color.surfaceLow }]}>
        <MaterialIcons
          name={props.icon as 'delete'}
          size={20}
          color={props.red ? RED : color.primary}
        />
      </View>
      <View style={{ flex: 1 }}>
        <T size={15} weight={700} line={1.4}>
          {props.title}
        </T>
        <T size={13} color={color.onSurfaceVariant} line={1.5} style={{ marginTop: 2 }}>
          {props.text}
        </T>
      </View>
    </View>
  );
}

function Agree(props: { text: string; on: boolean; onToggle: () => void }): React.JSX.Element {
  return (
    <Pressable
      onPress={props.onToggle}
      accessibilityRole="checkbox"
      accessibilityState={{ checked: props.on }}
      style={styles.agree}
    >
      <View style={[styles.tick, props.on ? styles.tickOn : null]}>
        {props.on ? <MaterialIcons name="check" size={16} color="#ffffff" /> : null}
      </View>
      <T size={14} line={1.5} style={{ flex: 1 }}>
        {props.text}
      </T>
    </Pressable>
  );
}

/** LYTRO_PREVIEW builds only (compare/): one step drawn with the sketch's values, with no server. */
export interface DeletionPreset {
  view: DeletionView;
  step: 'explain' | 'code' | 'done';
  agreed?: boolean;
  code?: string;
  deletesAt?: string | null;
  /** DL-04, DL-10: the code's minutes and the seconds left before another may be sent (the sketch's 10 and 42). */
  minutes?: number;
  resendIn?: number;
  /** DL-03: the moment the explainer is drawn at (its "22 ডিসেম্বর" and the plan's days left). */
  now?: string;
}

/**
 * DL-03 to DL-05 (an owner), DL-09 to DL-11 (a staff login): the explainer with its tick, the code, and done. Done signs
 * the phone out, since every session of the account (or the login) ended on the server.
 */
export function AccountDeleteScreen(props: { preset?: DeletionPreset }): React.JSX.Element {
  const { preset } = props;
  const hub = useHub();
  const api = new DeletionApi(hub.client);
  const load = useLoad(() => (preset ? Promise.resolve(preset.view) : api.view()), []);
  const [agreed, setAgreed] = useState(preset?.agreed ?? false);
  const [step, setStep] = useState<'explain' | 'code' | 'done'>(preset?.step ?? 'explain');
  const [to, setTo] = useState<string | null>(preset?.view.to ?? null);
  const [code, setCode] = useState(preset?.code ?? '');
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<ReturnType<typeof failureOf> | null>(null);
  const [deletesAt, setDeletesAt] = useState<string | null>(preset?.deletesAt ?? null);
  const [minutes, setMinutes] = useState(preset?.minutes ?? 10);
  const [wait, setWait] = useState({ seconds: preset?.resendIn ?? 0, round: 0 });
  const resendIn = useCountdown(wait.seconds, wait.round);
  const view = load.data;
  const staff = view?.role === 'staff';
  const title = staff ? 'লগইন ডিলিট' : 'অ্যাকাউন্ট ডিলিট';
  const now = preset?.now ? new Date(preset.now) : new Date();
  const money = deletionMoneyOf(
    { balance: hub.home?.balance?.amount ?? null, tenant: hub.me?.tenant ?? null },
    now,
  );

  const send = (): void => {
    setBusy(true);
    setFailure(null);
    api
      .sendCode()
      .then((sent) => {
        setTo(sent.to);
        setCode('');
        setMinutes(Math.max(1, Math.round(sent.expiresInSeconds / 60)));
        setWait((last) => ({ seconds: sent.resendAfterSeconds, round: last.round + 1 }));
        setStep('code');
      })
      .catch((error: unknown) => {
        setFailure(failureOf(error));
      })
      .finally(() => {
        setBusy(false);
      });
  };
  const confirm = (): void => {
    setBusy(true);
    setFailure(null);
    api
      .confirm(code)
      .then((done) => {
        setDeletesAt(done.deletesAt);
        setStep('done');
      })
      .catch((error: unknown) => {
        setFailure(failureOf(error));
      })
      .finally(() => {
        setBusy(false);
      });
  };

  if (step === 'done') {
    const owner = deletesAt !== null && view !== null && view.role === 'owner';
    return (
      <View style={styles.done}>
        <View style={styles.doneMiddle}>
          <View style={[styles.doneMark, { backgroundColor: owner ? RED_SOFT : '#d3f2ee' }]}>
            <MaterialIcons
              name={owner ? 'schedule' : 'check'}
              size={28}
              color={owner ? RED : '#043b36'}
            />
          </View>
          <T size={22} weight={700} line={1.3} style={{ textAlign: 'center' }}>
            {owner ? 'ডিলিট শুরু হয়েছে' : staff ? 'আপনার লগইন মুছে গেছে' : 'অ্যাকাউন্ট মুছে গেছে'}
          </T>
          {owner ? (
            <>
              {/* The date stays on one line (a no-break space), as the sketch's nowrap keeps it. */}
              <T size={14.5} line={1.6} color={color.onSurfaceVariant} style={styles.center}>
                {`${shopsLine(view.shops)} এখন অফলাইন। ${deletionDay(deletesAt).replace(' ', '\u00a0')} সব মুছে যাবে।`}
              </T>
              <T size={14.5} line={1.6} color={color.onSurfaceVariant} style={styles.center}>
                {`মত বদলালে এর আগে এই নম্বরে লগইন করে বাতিল করুন। সব ডিভাইস থেকে লগআউট হয়েছে; ${to ?? ''}-এ একটা SMS-ও গেছে।`}
              </T>
            </>
          ) : (
            <T size={14.5} line={1.6} color={color.onSurfaceVariant} style={styles.center}>
              {staff
                ? `${hub.me?.tenant?.shopName ?? ''}-এ এই লগইন দিয়ে আর ঢোকা যাবে না। শপ যেমন ছিল তেমন আছে।`
                : 'এই নম্বরে আর কোনো লিট্রো অ্যাকাউন্ট নেই।'}
            </T>
          )}
        </View>
        <View style={styles.doneFoot}>
          <Btn label="ঠিক আছে" onPress={hub.signOut} />
        </View>
      </View>
    );
  }

  if (step === 'code') {
    return (
      <Page
        title={title}
        onBack={() => {
          setStep('explain');
        }}
        foot={
          <Btn
            tone="danger"
            label={staff ? 'লগইন ডিলিট করুন' : 'অ্যাকাউন্ট ডিলিট করুন'}
            disabled={code.length < CODE_LENGTH}
            busy={busy}
            onPress={confirm}
            style={{ flex: 1, backgroundColor: RED }}
          />
        }
      >
        <View style={styles.pad}>
          <T size={22} weight={700} line={1.3}>
            কোডটা দিন
          </T>
          <T size={14.5} color={color.onSurfaceVariant} line={1.5} style={{ marginTop: 6 }}>
            {`${to ?? ''} নম্বরে 6 সংখ্যার একটি কোড পাঠানো হয়েছে। কোড দিয়ে নিচের বোতাম চাপলেই ${staff ? 'লগইন মুছে যাবে' : 'ডিলিট শুরু হবে'}।`}
          </T>
        </View>
        <View style={{ marginTop: 26 }}>
          {/* A preview draws no keyboard, as the sketch doesn't. */}
          <CodeBoxes value={code} onChange={setCode} label="কোড" autoFocus={preset === undefined} />
        </View>
        <T size={13} color={color.onSurfaceVariant} style={styles.valid}>
          {`কোডটি ${String(minutes)} মিনিট পর্যন্ত কাজ করবে।`}
        </T>
        <View style={styles.resend}>
          {resendIn > 0 ? (
            <T size={13.5} color={color.onSurfaceVariant}>
              {`${String(resendIn)} সেকেন্ড পর আবার পাঠানো যাবে`}
            </T>
          ) : (
            <TextButton label="আবার কোড পাঠান" disabled={busy} onPress={send} />
          )}
        </View>
        {failure ? <ErrorNote failure={failure} /> : null}
      </Page>
    );
  }

  const ownerFoot = (
    <Btn
      tone="danger"
      label={`${view?.to ?? ''}-এ কোড পাঠান`}
      disabled={!agreed || view === null || view.to === null}
      busy={busy}
      onPress={send}
      style={{ flex: 1, backgroundColor: RED }}
    />
  );
  return (
    <Page title={title} foot={ownerFoot}>
      {load.error ? (
        <LoadFailed title={title} failure={failureOf(load.error)} onRetry={load.reload} />
      ) : null}
      {view === null ? (
        load.error ? null : (
          <SkeletonRows rows={4} />
        )
      ) : staff ? (
        <>
          <T size={14.5} line={1.5} style={styles.lead2}>
            {`${hub.me?.tenant?.shopName ?? ''}-এ আপনার স্টাফ লগইন মুছে যাবে।`}
          </T>
          <What
            icon="person"
            title="শুধু আপনার লগইন মুছবে"
            text={`${hub.me?.tenant?.shopName ?? ''} যেমন আছে তেমন থাকবে। আপনার করা অর্ডার আর কাজের হিসাব শপেই থাকবে।`}
          />
          <What
            icon="logout"
            title="এখনই সব ডিভাইস থেকে লগআউট"
            text="এই লগইন দিয়ে আর ঢোকা যাবে না। আবার কাজ করতে হলে মালিককে নতুন করে যোগ করতে বলুন।"
            red
          />
          <Agree
            text="বুঝেছি, আমার লগইন এখনই মুছে যাবে।"
            on={agreed}
            onToggle={() => {
              setAgreed(!agreed);
            }}
          />
        </>
      ) : view.role === 'none' ? (
        <>
          <What
            icon="delete"
            title="অ্যাকাউন্ট এখনই মুছে যাবে"
            text="এই অ্যাকাউন্টে কোনো শপ নেই। ডিলিট করলে সব ডিভাইস থেকে লগআউট হবে, আর এই নম্বরে লিট্রো অ্যাকাউন্ট থাকবে না।"
            red
          />
          <Agree
            text="বুঝেছি, অ্যাকাউন্ট এখনই মুছে যাবে।"
            on={agreed}
            onToggle={() => {
              setAgreed(!agreed);
            }}
          />
        </>
      ) : (
        <>
          <T size={14.5} line={1.5} style={styles.lead2}>
            অ্যাকাউন্টের সাথে আপনার এই শপগুলোও মুছে যাবে:
          </T>
          <View style={styles.card}>
            {view.shops.map((shop) => (
              <View key={shop.slug} style={styles.shop}>
                <View style={[styles.lead, { backgroundColor: '#d3f2ee' }]}>
                  <MaterialIcons name="store" size={20} color="#043b36" />
                </View>
                <View style={{ flex: 1 }}>
                  <T size={15} weight={600} line={1.35}>
                    {shop.name}
                  </T>
                  <T size={13} color={color.onSurfaceVariant} line={1.4} style={styles.latin}>
                    {`${shop.slug}.lytro.app`}
                  </T>
                </View>
              </View>
            ))}
          </View>
          <What
            icon="cloud-off"
            title="শপ এখনই অফলাইন হবে"
            text={
              view.staffCount > 0
                ? `কাস্টমার অর্ডার দিতে পারবেন না। আপনার ${String(view.staffCount)} জন স্টাফও আর লগইন করতে পারবেন না।`
                : 'কাস্টমার অর্ডার দিতে পারবেন না।'
            }
            red
          />
          <What
            icon="delete"
            title="7 দিন পর সব মুছে যাবে"
            text={`${deletionDay(new Date(now.getTime() + 7 * 86_400_000).toISOString())}: প্রোডাক্ট, ছবি, অর্ডার, কাস্টমার, সেটিংস, সব। তারপর আর ফেরত আনা যাবে না।`}
            red
          />
          <What
            icon="refresh"
            title="এর মধ্যে মত বদলালে বাতিল করুন"
            text={'এই নম্বরে আবার লগইন করে "ডিলিট বাতিল করুন" চাপলেই সব আগের মতো।'}
          />
          <What
            icon="account-balance-wallet"
            title="বাকি ক্রেডিট আর প্ল্যানের দিন ফেরত হবে না"
            text={
              money.credits !== null
                ? `এখন আছে ${money.credits} ক্রেডিট${money.planLine ? `, ${money.planLine}` : ''}।`
                : 'যা বাকি আছে তা আর ব্যবহার করা যাবে না।'
            }
          />
          <What
            icon="receipt"
            title="লিট্রোকে করা পেমেন্টের হিসাব থেকে যাবে"
            text="ইনভয়েস আর পেমেন্টের রেকর্ড আইন মেনে রাখতে হয়।"
          />
          <Note kind="calm" icon="download" style={{ marginHorizontal: 16, marginTop: 8 }}>
            আগে মেনু › সেটিংস › ডেটা এক্সপোর্ট থেকে অর্ডার আর কাস্টমারের তালিকা নামিয়ে নিন।
          </Note>
          <Agree
            text="বুঝেছি, 7 দিন পর সব মুছে যাবে।"
            on={agreed}
            onToggle={() => {
              setAgreed(!agreed);
            }}
          />
        </>
      )}
      {failure ? <ErrorNote failure={failure} /> : null}
    </Page>
  );
}

/**
 * DL-06 to DL-08: signing in within the 7 days, Home shows the deletion with its cancel. Read only for an owner whose
 * shop is archived (the deletion takes it there), so every other Home asks nothing more.
 */
export function DeletionWindowCard(props: {
  /** LYTRO_PREVIEW builds only (compare/): the card with the sketch's values, and DL-07's question open. */
  preset?: { view: DeletionView; asking: boolean };
}): React.JSX.Element | null {
  const { preset } = props;
  const hub = useHub();
  const owner = hub.viewer.isOwner;
  const archived = hub.me?.tenant?.state === 'archived';
  const api = new DeletionApi(hub.client);
  const load = useLoad(
    async () => (preset ? preset.view : owner && archived ? api.view() : null),
    [owner, archived],
  );
  const [asking, setAsking] = useState(preset?.asking ?? false);
  const [busy, setBusy] = useState(false);
  const view = load.data;
  if (!view || view.deletesAt === null) return null;
  const cancel = (): void => {
    setBusy(true);
    api
      .cancel()
      .then(async () => {
        setAsking(false);
        await hub.reloadMe();
        hub.reloadHome();
        load.reload();
        hub.toast(
          view.shops.length > 1
            ? 'ডিলিট বাতিল হয়েছে। দুটো শপ আবার অনলাইন।'
            : 'ডিলিট বাতিল হয়েছে। শপ আবার অনলাইন।',
        );
      })
      .catch((error: unknown) => {
        setAsking(false);
        hub.toast(failureOf(error).text);
      })
      .finally(() => {
        setBusy(false);
      });
  };
  return (
    <View style={styles.window}>
      <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
        <MaterialIcons name="delete" size={20} color="#410002" />
        <T size={16} weight={700} color="#410002">
          {`অ্যাকাউন্ট ডিলিট হচ্ছে · ${deletionDay(view.deletesAt)}`}
        </T>
      </View>
      <T size={13.5} line={1.5} color="#410002" style={{ marginTop: 4 }}>
        {`${view.shops.length > 1 ? 'দুটো শপই' : 'শপ'} অফলাইন, কাস্টমার অর্ডার দিতে পারছেন না। বাতিল করলে সব আগের মতো চালু হবে।`}
      </T>
      <View style={{ flexDirection: 'row', marginTop: 10 }}>
        <Btn
          small
          tone="danger"
          label="ডিলিট বাতিল করুন"
          onPress={() => {
            setAsking(true);
          }}
          style={{ backgroundColor: RED }}
        />
      </View>
      <Dialog
        open={asking}
        onClose={() => {
          setAsking(false);
        }}
        title="ডিলিট বাতিল করবেন?"
        buttons={
          <>
            <Btn tone="filled" label="ডিলিট বাতিল করুন" busy={busy} onPress={cancel} />
            <Btn
              tone="text"
              label="এখন না"
              onPress={() => {
                setAsking(false);
              }}
            />
          </>
        }
      >
        <DialogText>
          {`${shopsLine(view.shops)} আবার অনলাইন হবে, স্টাফরা আবার লগইন করতে পারবেন। কিছুই মুছবে না।`}
        </DialogText>
      </Dialog>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingHorizontal: 16,
    paddingVertical: 9,
  },
  lead: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  what: {
    flexDirection: 'row',
    gap: 12,
    paddingHorizontal: 20,
    paddingVertical: 7,
    alignItems: 'flex-start',
  },
  agree: {
    flexDirection: 'row',
    gap: 10,
    alignItems: 'flex-start',
    paddingHorizontal: 20,
    paddingTop: 8,
    paddingBottom: 4,
  },
  tick: {
    width: 22,
    height: 22,
    borderRadius: 4,
    borderWidth: 2,
    borderColor: color.onSurfaceVariant,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 2,
  },
  tickOn: { backgroundColor: color.primary, borderColor: color.primary },
  lead2: { paddingHorizontal: 20, paddingBottom: 8 },
  card: {
    marginHorizontal: 16,
    marginBottom: 8,
    paddingVertical: 4,
    borderRadius: 16,
    backgroundColor: '#ffffff',
  },
  shop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingHorizontal: 14,
    paddingVertical: 7,
  },
  latin: { fontFamily: 'Roboto' },
  pad: { paddingHorizontal: 20, paddingTop: 6 },
  valid: { textAlign: 'center', marginTop: 14 },
  resend: { alignItems: 'center', marginTop: 8 },
  done: { flex: 1, backgroundColor: color.surface },
  // dlDone: the words sit between 44dp from the phone's top and 110dp from its bottom (28dp over the button's top).
  doneMiddle: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 28,
    paddingTop: 44,
    paddingBottom: 28,
    gap: 12,
  },
  doneMark: {
    width: 72,
    height: 72,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
  doneFoot: { paddingHorizontal: 16, paddingBottom: 34 },
  center: { textAlign: 'center' },
  window: {
    marginHorizontal: 16,
    marginTop: 12,
    padding: 14,
    borderRadius: 18,
    backgroundColor: RED_SOFT,
  },
});

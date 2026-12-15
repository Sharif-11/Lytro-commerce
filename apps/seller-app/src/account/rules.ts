import { currentLanguage } from '../i18n';
import { taka } from '../hub/rules';
import { dayMonth } from '../billing/rules';
import { bw, type BillingWordKey } from '../billing/words';
import type { NoticeBrief, NoticeSummary } from './account-api';

const MINUTE = 60 * 1000;
const DAY = 24 * 60 * MINUTE;
/** The shell's TRIAL_WARNING_DAYS: the trial's banner turns to "ends soon". */
const TRIAL_WARNING_DAYS = 3;

export type BannerTone = 'urgent' | 'dark' | 'blue' | 'red' | 'amber' | 'orange';

/** One band across a page (C-88), the sketch's `bnr`, with its action. */
export interface Banner {
  key: string;
  tone: BannerTone;
  icon: string;
  /** A bold lead before the text ("সেভ এখন বন্ধ।"). */
  lead?: string;
  text: string;
  action: { label: string; to: string } | null;
}

export interface BannerInput {
  summary: NoticeSummary | null;
  state: string | null;
  periodEnd: string | null;
  emailBounced: boolean;
  isOwner: boolean;
  /** `payments:read`: the plan link on the lifecycle banners. */
  plans: boolean;
  /** False where a page draws the trial's or the plan's end itself (Home's G-16…G-21 card). */
  lifecycle: boolean;
  /** PLAY-RELEASE-PLAN §2: the Google Play build, whose banners state the position and never point at buying. */
  play?: boolean;
}

function hhmm(iso: string): string {
  const at = new Date(new Date(iso).getTime() + 6 * 60 * MINUTE);
  return `${String(at.getUTCHours()).padStart(2, '0')}:${String(at.getUTCMinutes()).padStart(2, '0')}`;
}

/** "2 ঘণ্টা 30 মিনিট": a span's two largest parts, as the web's maintenance countdown. */
export function spanOf(ms: number): string {
  const days = Math.floor(ms / DAY);
  const hours = Math.floor((ms % DAY) / (60 * MINUTE));
  const minutes = Math.max(1, Math.ceil((ms % (60 * MINUTE)) / MINUTE));
  const parts: string[] = [];
  if (days > 0) parts.push(bw('durDays', { count: days }));
  if (hours > 0) parts.push(bw('durHours', { count: hours }));
  if (days === 0) parts.push(bw('durMins', { count: minutes }));
  return parts.slice(0, 2).join(' ');
}

/**
 * C-88: the bands a page shows, in the order they win, as the web's shell draws them: an urgent notice from Lytro, the
 * save pause, limited mode, maintenance, then ONE of the shop's own (the email bounce over the trial, grace and
 * read-only). There is no support-session band: Lytro's own set-up mode lives only in an operator's session.
 */
export function bannersOf(input: BannerInput, now: Date): Banner[] {
  const out: Banner[] = [];
  const summary = input.summary;
  const urgent = summary?.banners[0];
  if (urgent)
    out.push({
      key: 'urgent',
      tone: 'urgent',
      icon: 'campaign',
      lead: `${bw('urgent')} ·`,
      text: urgent.title,
      action: { label: bw('details'), to: `/notices/${urgent.id}` },
    });
  if (summary?.savingPaused === true)
    out.push({
      key: 'save',
      tone: 'dark',
      icon: 'warn',
      lead: bw('savePaused'),
      text: bw('cantSave'),
      action: null,
    });
  if (summary?.limitedMode === true)
    out.push({ key: 'limited', tone: 'blue', icon: 'info', text: bw('limited'), action: null });
  const maintenance = summary?.maintenance;
  if (maintenance) {
    const started =
      maintenance.underWay || new Date(maintenance.startsAt).getTime() <= now.getTime();
    out.push({
      key: 'maintenance',
      tone: 'blue',
      icon: 'schedule',
      text: started
        ? bw('maintNow', { e: hhmm(maintenance.endsAt) })
        : bw('maintIn', {
            t: spanOf(new Date(maintenance.startsAt).getTime() - now.getTime()),
            w: `${dayMonth(maintenance.startsAt)}, ${hhmm(maintenance.startsAt)}–${hhmm(maintenance.endsAt)}`,
          }),
      action: { label: bw('details'), to: `/notices/${maintenance.id}` },
    });
  }
  const shop = shopBannerOf(input, now);
  if (shop) out.push(shop);
  return out;
}

function shopBannerOf(input: BannerInput, now: Date): Banner | null {
  if (input.emailBounced && input.isOwner)
    return {
      key: 'bounce',
      tone: 'red',
      icon: 'sms',
      text: bw('bounce'),
      action: { label: bw('bounceFix'), to: '/account' },
    };
  if (!input.lifecycle) return null;
  const end = input.periodEnd === null ? null : new Date(input.periodEnd).getTime();
  // PLAY-RELEASE-PLAN §2: the Play build's banners state the plan's position and never point at buying.
  const play = input.play === true;
  const toPlans = (label: BillingWordKey): Banner['action'] =>
    input.plans && !play ? { label: bw(label), to: '/plan' } : null;
  if (input.state === 'trial' && end !== null) {
    const left = Math.max(0, Math.ceil((end - now.getTime()) / DAY));
    return left <= TRIAL_WARNING_DAYS
      ? {
          key: 'trial',
          tone: 'amber',
          icon: 'schedule',
          text: bw('bTrialSoon', { n: left }),
          action: toPlans('seePlans'),
        }
      : {
          key: 'trial',
          tone: 'amber',
          icon: 'schedule',
          text: play ? bw('bTrialSoon', { n: left }) : bw('bTrial', { n: left }),
          action: toPlans('seePlans'),
        };
  }
  if (input.state === 'grace' && end !== null) {
    const since = Math.max(0, Math.floor((now.getTime() - end) / DAY));
    return {
      key: 'grace',
      tone: 'orange',
      icon: 'warn',
      text: play ? bw('bGracePlay', { n: since }) : bw('bGrace', { n: since }),
      action: toPlans('renew'),
    };
  }
  if (input.state === 'read_only')
    return {
      key: 'read-only',
      tone: 'red',
      icon: 'lock',
      text: play ? 'শপ এখন শুধু দেখা যাবে। স্টোরফ্রন্ট অফলাইন।' : bw('readOnlyBar'),
      action: toPlans('renew'),
    };
  return null;
}

/** GET /home's set-up facts (the owner's only; staff get none). */
export interface SetupFacts {
  firstProduct?: boolean;
  logo?: boolean;
  linkShared?: boolean;
  wallet?: boolean;
  smsEvents?: boolean;
  listenerPhone?: boolean;
  apiKey?: boolean;
  ownerPhone?: boolean;
  deliveryCharges?: { area: { en: string; bn: string }; inside: string; outside: string } | null;
}

export interface SetupItem {
  key: string;
  title: string;
  sub: string | null;
  done: boolean;
  /** The dashboard path it opens ("share": the shop link, shared from the phone), null when nothing is left to do. */
  to: string | null;
}

/**
 * C-84: the web Home's set-up checklist. The count is the web's: the shop and its delivery charges are always done, then
 * the first product, the shared link, the logo and a wallet; a phone-less owner has one more (the phone, which leaves the
 * list once added). The later ones (a courier, SMS events, a listener, an API key) never count; WhatsApp is Home's own
 * row. Shown until all counted ones are done.
 */
export function setupOf(
  facts: SetupFacts,
  couriers: number,
): { done: number; total: number; items: SetupItem[]; later: SetupItem[] } | null {
  const bn = currentLanguage() === 'bn';
  const charges = facts.deliveryCharges ?? null;
  const counted: SetupItem[] = [
    { key: 'shop', title: bw('ckShop'), sub: null, done: true, to: null },
    {
      key: 'delivery',
      title: bw('ckDelivery'),
      sub: charges
        ? bw('ckDeliveryD', {
            area: bn ? charges.area.bn : charges.area.en,
            inside: taka(charges.inside),
            outside: taka(charges.outside),
          })
        : null,
      done: true,
      to: null,
    },
    {
      key: 'product',
      title: bw('ckProduct'),
      sub: null,
      done: facts.firstProduct === true,
      to: '/products/new',
    },
    { key: 'share', title: bw('ckShare'), sub: null, done: facts.linkShared === true, to: 'share' },
    {
      key: 'logo',
      title: bw('ckLogo'),
      sub: null,
      done: facts.logo === true,
      to: '/settings/shop',
    },
    {
      key: 'wallet',
      title: bw('ckWallet'),
      sub: null,
      done: facts.wallet === true,
      to: '/settings/payment-methods',
    },
  ];
  if (facts.ownerPhone !== true)
    counted.push({
      key: 'phone',
      title: bw('ckPhone'),
      sub: bw('ckPhoneD'),
      done: false,
      to: '/account',
    });
  const done = counted.filter((item) => item.done).length;
  if (done === counted.length) return null;
  const later: SetupItem[] = [
    {
      key: 'courier',
      title: bw('ckCourier'),
      sub: bw('ckCourierD'),
      done: couriers > 0,
      to: '/settings/couriers',
    },
    {
      key: 'sms',
      title: bw('ckSms'),
      sub: null,
      done: facts.smsEvents === true,
      to: '/settings/sms',
    },
    {
      key: 'listener',
      title: bw('ckListener'),
      sub: null,
      done: facts.listenerPhone === true,
      to: '/settings/listener',
    },
    {
      key: 'api',
      title: bw('ckApi'),
      sub: null,
      done: facts.apiKey === true,
      to: '/settings/api-keys',
    },
  ];
  return { done, total: counted.length, items: counted, later };
}

/** C-91: the important notices not yet prompted this session, and where the counter stands ("1/2"). */
export function promptsLeft(
  summary: NoticeSummary | null,
  shown: ReadonlySet<string>,
): { notice: NoticeBrief; n: number; t: number } | null {
  const prompts = summary?.prompts ?? [];
  const left = prompts.filter((notice) => !shown.has(notice.id));
  const notice = left[0];
  if (!notice) return null;
  return { notice, n: prompts.length - left.length + 1, t: prompts.length };
}

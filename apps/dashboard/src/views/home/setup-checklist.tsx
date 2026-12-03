import { useState, type ReactNode } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Link, useNavigate } from '@tanstack/react-router';
import { useTranslation } from 'react-i18next';
import { formatTaka } from '@lytronix/ui';
import { TUTORIAL_HOME_STEPS, type TutorialKey } from '@lytronix/validators';
import { useCourierConnections } from '@/api/couriers';
import { HOME_QUERY_KEY } from '@/api/home';
import { useMetaConnection } from '@/api/meta';
import { SMS_QUERY_KEY } from '@/api/sms';
import { Icon } from '@/components/icon';
import { Card } from '@/components/ui/card';
import { WhatsAppAsk } from '@/components/whatsapp-ask';
import { useShell } from '@/shell/shell-context';
import { PhoneSheet } from '@/views/payment-methods/phone-sheet';
import { HomeVideosHead, StepVideoChip } from '@/views/tutorials/home-videos';
import { useHomeVideos } from '@/views/tutorials/home-videos-data';
import { doneOf, FIRST_GROUP, totalOf, type Checklist } from './checklist';

/** The prototype's `.checkbox`: 22 px, ticked in the primary colour. */
function Tick({ done }: { done: boolean }): React.JSX.Element {
  return (
    <span
      className={[
        'inline-flex size-[22px] flex-none items-center justify-center rounded-control border-2 text-on-primary [&_svg]:stroke-3',
        done ? 'border-primary bg-primary' : 'border-neutral-300',
      ].join(' ')}
    >
      {done ? <Icon name="check" size={14} /> : null}
    </span>
  );
}

const ROW = 'flex min-h-[52px] w-full items-center gap-3 px-4 py-3 text-left no-underline';
// The prototype's `.row .l1` and `.l2`: one line each, cut with an ellipsis.
const LINE = 'overflow-hidden text-ellipsis whitespace-nowrap';

interface ItemProps {
  done: boolean;
  label: string;
  detail?: string;
  /** Where the item is done, while it is not; none for an item whose screen is not built yet. */
  to?:
    | '/$shop/products/new'
    | '/$shop/settings/shop'
    | '/$shop/settings/payment-methods'
    | '/$shop/settings/listener'
    | '/$shop/settings/sms'
    | '/$shop/settings/api-keys'
    | '/$shop/settings/couriers'
    | '/$shop/settings/meta';
  /** A place on this page instead (the link card). */
  href?: string;
  /** §7.49a: the video that explains the step, its chip shown while it is open and Home has its videos. */
  video?: TutorialKey;
  videos?: ReturnType<typeof useHomeVideos>;
  /** A mark before the arrow (Facebook's f on its step). */
  mark?: ReactNode;
}

/** One item (the prototype's `ck`): its tick, its name (muted once done) and what it says; a way there while open. */
function Item({
  done,
  label,
  detail,
  to,
  href,
  video,
  videos = null,
  mark,
}: ItemProps): React.JSX.Element {
  const { slug } = useShell();
  const open = !done && (to !== undefined || href !== undefined);
  const content: ReactNode = (
    <>
      <Tick done={done} />
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className={[LINE, 'text-[15px] font-medium', done ? 'text-fg-muted' : ''].join(' ')}>
          {label}
        </span>
        {detail ? <span className={`${LINE} text-[14px] text-fg-muted`}>{detail}</span> : null}
        {!done && video ? <StepVideoChip tutorialKey={video} four={videos} /> : null}
      </span>
      {mark}
      {open ? <Icon name="right" /> : null}
    </>
  );
  if (open && to) {
    return (
      <Link to={to} params={{ shop: slug }} className={`${ROW} hover:bg-neutral-50`}>
        {content}
      </Link>
    );
  }
  if (open && href) {
    return (
      <a href={href} className={`${ROW} hover:bg-neutral-50`}>
        {content}
      </a>
    );
  }
  return <div className={ROW}>{content}</div>;
}

/**
 * FACEBOOK-CONNECT-PLAN FC-1 (sketch `fc-home`): "Facebook কানেক্ট করুন" while it is offered to the shop and the shop
 * has no connection yet, last of the first group with Facebook's f; it opens Settings › Facebook ও Meta.
 */
function FacebookStep(): React.JSX.Element | null {
  const { t } = useTranslation('home');
  const meta = useMetaConnection();
  if (!meta.data?.available || meta.data.connection !== null) return null;
  return (
    <Item
      done={false}
      label={t('ckFacebook')}
      detail={t('ckFacebookD')}
      to="/$shop/settings/meta"
      mark={
        <span
          aria-hidden="true"
          className="flex size-6 flex-none items-center justify-center rounded-[7px] bg-[#1877F2] text-white"
        >
          <svg viewBox="0 0 24 24" width={16} height={16} fill="currentColor">
            <path d="M13.6 21v-7.2h2.5l.4-3h-2.9V9c0-.9.3-1.5 1.5-1.5h1.5V4.9c-.3 0-1.2-.1-2.2-.1-2.2 0-3.7 1.3-3.7 3.8v2.2H8.2v3h2.5V21z" />
          </svg>
        </span>
      }
    />
  );
}

/**
 * TENANT-DASHBOARD-DESIGN §7.35 (the owner, 2026-12-03; sketch `np-home`): an owner who signed up with Google, Facebook
 * or email has no phone, so the first group's last item asks for it, for the order SMS and the shop's online payments
 * (TVR-01). It opens Payment methods' phone sheet (`np-home-phone`, `np-home-code`, `np-home-taken`); once added a
 * toast says so (`np-home-done`) and the item is gone. Never blocking: the rest of the card works without it.
 */
function PhoneStep({ checklist }: { checklist: Checklist }): React.JSX.Element | null {
  const { t } = useTranslation('home');
  const { t: menu } = useTranslation('menu');
  const { showToast } = useShell();
  const queryClient = useQueryClient();
  const [asking, setAsking] = useState(false);
  if (checklist.ownerPhone) return null;
  return (
    <>
      <button
        type="button"
        className={`${ROW} hover:bg-neutral-50`}
        onClick={() => {
          setAsking(true);
        }}
      >
        <Tick done={false} />
        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span className="text-[15px] font-medium">{t('ckPhone')}</span>
          <span className="text-[14px] text-fg-muted">{t('ckPhoneD')}</span>
        </span>
        <Icon name="right" />
      </button>
      {asking ? (
        <PhoneSheet
          title={menu('npPhoneTitle')}
          lead={menu('npPhoneLead')}
          onClose={() => {
            setAsking(false);
          }}
          onAdded={() => {
            void queryClient.invalidateQueries({ queryKey: HOME_QUERY_KEY });
            void queryClient.invalidateQueries({ queryKey: SMS_QUERY_KEY });
            showToast(t('ckPhoneAdded'));
          }}
        />
      ) : null}
    </>
  );
}

/**
 * Small-fixes batch 4 (the owner, 2026-12-02; sketch `wa-home-step`): "WhatsApp যোগ করুন", first of the later group.
 * While the shop has none, the owner's own phone is offered with one tap; "অন্য নম্বর" opens Shop details to type it.
 * Gone once the shop has a WhatsApp. The checklist is the owner's, who may manage settings.
 */
function WhatsAppStep({ checklist }: { checklist: Checklist }): React.JSX.Element | null {
  const { t } = useTranslation('home');
  const { slug } = useShell();
  const navigate = useNavigate();
  // Once the shop has its WhatsApp the step has done its job and leaves the list, as the sketch's Home draws it.
  if (checklist.whatsapp) return null;
  if (!checklist.whatsappOffer) {
    return (
      <Item
        done={false}
        label={t('ckWhatsapp')}
        detail={t('ckWhatsappD')}
        to="/$shop/settings/shop"
      />
    );
  }
  return (
    <div className={`${ROW} items-start py-3`}>
      <Tick done={false} />
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className={`${LINE} text-[15px] font-medium`}>{t('ckWhatsapp')}</span>
        <span className="text-[14px] text-fg-muted">{t('ckWhatsappD')}</span>
        <span className="mt-2">
          <WhatsAppAsk
            offer={checklist.whatsappOffer}
            onOther={() => {
              void navigate({ to: '/$shop/settings/shop', params: { shop: slug } });
            }}
          />
        </span>
      </span>
    </div>
  );
}

/**
 * SUP-01's set-up checklist (TENANT-DASHBOARD-DESIGN §7.1), the owner's alone, each item ticked by the server: the
 * shop and its delivery done from the start, a first product, the link shared, the logo and a wallet number; then "later, when you need them": a courier (Phase 6), SMS events greyed with their
 * phase, a listener phone and an API key. The logo opens Shop details, where it is uploaded, and the API key its page (Slice 11.6).
 */
export function SetupChecklist({
  checklist,
  shareTarget,
  tutorialsHead = null,
}: {
  checklist: Checklist;
  /** The link card's id, which "share your shop link" scrolls to. */
  shareTarget: string;
  /** §7.49a: whether the card opens with the videos (GET /home's `tutorialsHead`). */
  tutorialsHead?: string | null;
}): React.JSX.Element {
  const { t, i18n } = useTranslation('home');
  // Phase 6 (Part 36's `c36-home`): Connect a courier is a live step, done once one is connected.
  const couriers = useCourierConnections();
  const done = doneOf(checklist);
  const total = totalOf(checklist);
  const charges = checklist.deliveryCharges;
  const area = i18n.language === 'bn' ? charges.area.bn : charges.area.en;
  const videos = useHomeVideos(tutorialsHead);

  return (
    <Card flush>
      {videos ? <HomeVideosHead four={videos} /> : null}
      <div className="px-4 pt-4 pb-2">
        <div className="flex items-baseline justify-between gap-3">
          <h2 className="text-[17px] font-semibold">{t('setupTitle')}</h2>
          <span className="num text-[14px] text-fg-muted">{t('setupDone', { done, total })}</span>
        </div>
        <div className="mt-2.5 h-2 overflow-hidden rounded-full bg-neutral-100">
          <i
            className="block h-full rounded-full bg-primary"
            style={{ width: `${String((done / total) * 100)}%` }}
          />
        </div>
      </div>
      <div className="flex flex-col [&>*+*]:border-t [&>*+*]:border-line">
        <Item done label={t('ckShop')} />
        <Item
          done
          label={t('ckDelivery')}
          detail={t('ckDeliveryD', {
            area,
            inside: formatTaka(charges.inside),
            outside: formatTaka(charges.outside),
          })}
        />
        <Item
          done={checklist.firstProduct}
          label={t('ckProduct')}
          to="/$shop/products/new"
          video={TUTORIAL_HOME_STEPS.product}
          videos={videos}
        />
        <Item
          done={checklist.linkShared}
          label={t('ckShare')}
          href={`#${shareTarget}`}
          video={TUTORIAL_HOME_STEPS.share}
          videos={videos}
        />
        <Item
          done={checklist.logo}
          label={t('ckLogo')}
          to="/$shop/settings/shop"
          video={TUTORIAL_HOME_STEPS.logo}
          videos={videos}
        />
        <Item done={checklist.wallet} label={t('ckWallet')} to="/$shop/settings/payment-methods" />
        <FacebookStep />
        <PhoneStep checklist={checklist} />
        <div className="bg-neutral-50 px-4 pt-3 pb-1 text-[13px] font-semibold text-fg-muted">
          {t('setupLater')}
        </div>
        <WhatsAppStep checklist={checklist} />
        <Item
          done={(couriers.data?.length ?? 0) > 0}
          label={t('ckCourier')}
          detail={t('ckCourierD')}
          to="/$shop/settings/couriers"
          video={TUTORIAL_HOME_STEPS.courier}
          videos={videos}
        />
        <Item done={checklist.smsEvents} label={t('ckSms')} to="/$shop/settings/sms" />
        <Item
          done={checklist.listenerPhone}
          label={t('ckListener')}
          to="/$shop/settings/listener"
        />
        <Item done={checklist.apiKey} label={t('ckApi')} to="/$shop/settings/api-keys" />
      </div>
    </Card>
  );
}

/**
 * The checklist once its first group is done (the prototype's folded card): one row saying so and naming what is
 * left for later; tapping it opens the list again for this visit (decided 2026-10-23).
 */
export function SetupDone({ onOpen }: { onOpen: () => void }): React.JSX.Element {
  const { t } = useTranslation('home');
  return (
    <button
      type="button"
      onClick={onOpen}
      className="flex min-h-14 w-full items-center gap-3 rounded-card border border-line bg-surface px-4 py-3 text-left"
    >
      <span className="flex size-10 flex-none items-center justify-center rounded-button bg-success-soft text-success">
        <Icon name="check" />
      </span>
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="overflow-hidden text-[16px] font-medium text-ellipsis whitespace-nowrap">
          {t('setupTitle')} · {t('setupDone', { done: FIRST_GROUP, total: FIRST_GROUP })}
        </span>
        <span className="overflow-hidden text-[14px] text-ellipsis whitespace-nowrap text-fg-muted">
          {t('setupLater')}: {t('ckSms')}, {t('ckListener')}
        </span>
      </span>
      <Icon name="right" />
    </button>
  );
}

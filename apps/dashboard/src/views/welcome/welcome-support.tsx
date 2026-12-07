import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useHelpLine } from '@/api/help-line';
import { markTourStep, useTourMark } from '@/api/tour-steps';
import { useShopAddress } from '@/hooks/use-shop-address';
import { appConfig } from '@/lib/app-config';
import { inAppBrowser } from '@/lib/install-prompt';
import { bangladeshiPhone } from '@/lib/phone';
import { supportContactCard } from '@/lib/welcome';
import { useShell } from '@/shell/shell-context';
import { useTourSteps, useWelcomeGate, welcomeGoClass, welcomeSkipClass } from './welcome-gate';
import {
  WelcomeLine,
  WelcomeScreen,
  WelcomeState,
  WelcomeSub,
  WelcomeTitle,
} from './welcome-parts';

const CHAT = (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    className="size-full"
    aria-hidden="true"
  >
    <path d="M20 12a8 8 0 0 1-11.6 7.1L4 20l1-4.2A8 8 0 1 1 20 12z" />
    <path d="M9 10.5c.5 1.8 2 3.3 3.8 3.8l1.2-1.1 1.8.8" />
  </svg>
);

const CARD = (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    className="size-5"
    aria-hidden="true"
  >
    <circle cx="12" cy="8" r="3.5" />
    <path d="M5 20c.8-3.5 3.6-5.5 7-5.5s6.2 2 7 5.5" />
    <path d="M19 4v4M17 6h4" />
  </svg>
);

/** A phone (any that isn't one is a computer here, as the sketch draws it). */
const PHONE = /Android|iPhone|iPad|iPod/;

/** §7.8: the contact card, made in the browser; the phone opens its own add-contact screen from it. */
function saveContact(whatsapp: string): void {
  const phone = bangladeshiPhone.read(whatsapp) ?? `+${bangladeshiPhone.forWhatsapp(whatsapp)}`;
  const card = supportContactCard(phone, appConfig.siteUrl);
  const url = URL.createObjectURL(new Blob([card], { type: 'text/vcard;charset=utf-8' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = 'Lytro-support.vcf';
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => {
    URL.revokeObjectURL(url);
  }, 60_000);
}

/**
 * ONBOARDING-FLOW-DESIGN §7.8 (the owner, 2026-12-03: "i want my seller save my whatsapp number to reach me"; the
 * sketch's `oe-support*`, PNGs 14 to 17): the tour's last small step before the product form, on every path. Lytro's
 * help line WhatsApp -- the number the Menu's Help shows -- with a hello on WhatsApp naming the shop, and the number
 * saved as a contact. No contact card inside Facebook's own browser (its downloads don't open reliably) or on a
 * computer, where hello opens WhatsApp Web. With no WhatsApp set, the step isn't shown.
 */
export function WelcomeSupport(): React.JSX.Element | null {
  const { t } = useTranslation('onboarding');
  const allowed = useWelcomeGate();
  const tour = useTourSteps();
  const line = useHelpLine();
  const { tenant } = useShell();
  const { host } = useShopAddress();
  const [said, setSaid] = useState(false);
  const [saved, setSaved] = useState(false);
  const whatsapp = line.data?.whatsapp ?? null;
  const missing = !line.isPending && whatsapp === null;

  // No WhatsApp set (or the help line can't be read): straight on to the product form, once.
  const { toProductForm } = tour;
  const left = useRef(false);
  useEffect(() => {
    if (left.current || !allowed || !missing) return;
    left.current = true;
    markTourStep('support', 'skipped_no_number');
    toProductForm(true);
  }, [allowed, missing, toProductForm]);
  // §7.11: the support number shown.
  useTourMark('support', 'shown', allowed && whatsapp !== null);

  if (!allowed || whatsapp === null) return null;
  const computer = !PHONE.test(navigator.userAgent);
  const card = !computer && !inAppBrowser(navigator.userAgent);
  const words = t('wsHello', { shop: tenant.shopName, address: host });
  const hello = (
    <a
      href={`https://wa.me/${bangladeshiPhone.forWhatsapp(whatsapp)}?text=${encodeURIComponent(words)}`}
      target="_blank"
      rel="noopener noreferrer"
      className={welcomeGoClass('whatsapp')}
      onClick={() => {
        markTourStep('support', 'hello');
        setSaid(true);
      }}
    >
      <span className="size-[22px]">{CHAT}</span>
      {t('wsHelloGo')}
    </a>
  );
  const add = (
    <button
      type="button"
      className={welcomeGoClass()}
      onClick={() => {
        tour.toProductForm();
      }}
    >
      {t('wcAdd')}
    </button>
  );
  const later = (
    <button
      type="button"
      className={welcomeSkipClass()}
      onClick={() => {
        markTourStep('support', 'later');
        tour.toProductForm();
      }}
    >
      {t('wcLater')}
    </button>
  );
  const bar = computer ? (
    said ? (
      <>
        <WelcomeLine lead={t('wsDeskDone')} line={t('wcDoneLine')} />
        {add}
      </>
    ) : (
      <>
        <WelcomeLine lead={t('wsDeskLead')} line={t('wsDeskLine')} />
        <span className="flex items-center gap-4">
          {later}
          {hello}
        </span>
      </>
    )
  ) : said || saved ? (
    add
  ) : (
    <>
      {hello}
      {later}
    </>
  );

  return (
    <WelcomeScreen testId="welcome-support" bar={bar}>
      <WelcomeTitle>{t('wsTitle')}</WelcomeTitle>
      <WelcomeSub>{t('wsLine')}</WelcomeSub>
      <div className="mt-1.5 box-border flex w-full items-center gap-3.5 rounded-[16px] border border-[#d5dedd] bg-white px-4 py-3.5 text-left">
        <span className="grid size-12 flex-none place-items-center rounded-full bg-[#e7f8ee] p-[11px] text-[#128c4a]">
          {CHAT}
        </span>
        <span className="flex min-w-0 flex-col gap-0.5">
          <span className="text-[14px] text-[#2c3f3e]">{t('wsWho')}</span>
          <b className="font-['Inter',sans-serif] text-[24px] leading-[1.2] font-bold tracking-[.3px] text-[#122b2a]">
            {bangladeshiPhone.display(whatsapp)}
          </b>
        </span>
      </div>
      {said ? <WelcomeState tone="ok">{t('wsSaid')}</WelcomeState> : null}
      {card ? (
        <button
          type="button"
          className={`box-border flex h-12 w-full items-center justify-center gap-2 rounded-[12px] border-[1.5px] bg-white text-[16px] font-semibold ${
            saved ? 'border-[#15803d] text-[#15803d]' : 'border-[#b9c6c5] text-[#122b2a]'
          }`}
          onClick={() => {
            saveContact(whatsapp);
            markTourStep('support', 'contact');
            setSaved(true);
          }}
        >
          {CARD}
          {saved ? t('wsSaved') : t('wsSave')}
        </button>
      ) : null}
      <div className="box-border w-full text-left">
        <small className="mb-1.5 block text-[13.5px] text-[#2c3f3e]">{t('wsWillSend')}</small>
        <p className="m-0 max-w-[90%] rounded-[12px_12px_12px_4px] bg-[#dcf8c6] px-3 py-2.5 text-[14.5px] leading-[1.5] text-[#122b2a]">
          {words}
        </p>
      </div>
    </WelcomeScreen>
  );
}

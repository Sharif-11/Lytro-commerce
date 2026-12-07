import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate } from '@tanstack/react-router';
import { useTranslation } from 'react-i18next';
import { SAMPLE_PREVIEW_SHOWN } from '@lytronix/validators';
import { useSamplePreviewLink } from '@/api/samples';
import { markTourStep, useTourMark } from '@/api/tour-steps';
import { appConfig } from '@/lib/app-config';
import { initialOf } from '@/lib/initial';
import { samplePreviewHref } from '@/lib/sample-preview';
import { WELCOME_LOAD_MS } from '@/lib/welcome';
import { useShell } from '@/shell/shell-context';
import { useTourSteps, useWelcomeGate, welcomeGoClass } from './welcome-gate';
import { WelcomeBar, WelcomeLine } from './welcome-parts';

/**
 * ONBOARDING-FLOW-DESIGN §7.6 (the owner, 2026-12-02; the sketch's `oe-first-shop` and `oe-first-shop-2`, PNGs 03a and
 * 03c): the seller's own shop, full screen inside the dashboard, as only they see it -- the samples drawn in, the
 * theme its type starts on -- with a bar fixed at the bottom. First (`logo` false) it leads to the logo; after the logo
 * (`logo` true) the same shop, now wearing it, leads to the install step (§7.7), Lytro's support step (§7.8) or the
 * product form, whichever comes next for this browser. On a computer the shop shows inside a phone,
 * as most shoppers see it (the owner, 2026-12-02).
 *
 * The shop is the storefront's own signed preview, framed from the shop's Lytro address. It shows its name until the
 * preview says it has drawn (SAMPLE_PREVIEW_SHOWN, from the shop's own address and this frame only): a frame's load
 * alone proves nothing, since an error page loads too. One that can't be opened, or hasn't drawn within
 * WELCOME_LOAD_MS, sends the seller on through the tour's next step, saying nothing (§7.7 case I).
 */
export function WelcomeShop({ logo }: { logo: boolean }): React.JSX.Element | null {
  const { t } = useTranslation('onboarding');
  const navigate = useNavigate();
  const { slug, tenant } = useShell();
  const allowed = useWelcomeGate();
  const link = useSamplePreviewLink(slug, allowed);
  // The frame's address is fixed once known: the link read again later must never reload the shop under the seller.
  const [src, setSrc] = useState<string | null>(null);
  const [drawn, setDrawn] = useState(false);
  const frame = useRef<HTMLIFrameElement>(null);

  const tour = useTourSteps();
  const { afterShop, ready } = tour;
  const left = useRef(false);
  // §7.7, §7.8: a shop that can't be shown goes on as the logo skipped would: the install step, then support, then add.
  const toProductForm = useCallback(() => {
    if (left.current) return;
    left.current = true;
    if (!logo) markTourStep('shop', 'preview_failed');
    afterShop(true);
  }, [afterShop, logo]);
  // §7.11: the shop seen, first with its samples, then wearing its logo.
  useTourMark(logo ? 'done' : 'shop', 'shown', allowed && drawn);

  useEffect(() => {
    if (src === null && link.data) {
      setSrc(samplePreviewHref(appConfig.shopUrl(slug), link.data.token));
    }
  }, [link.data, slug, src]);
  useEffect(() => {
    if (src === null) return undefined;
    const shop = new URL(src).origin;
    function heard(event: MessageEvent): void {
      if (event.origin !== shop || event.source !== frame.current?.contentWindow) return;
      if ((event.data as { type?: unknown } | null)?.type === SAMPLE_PREVIEW_SHOWN) setDrawn(true);
    }
    window.addEventListener('message', heard);
    return () => {
      window.removeEventListener('message', heard);
    };
  }, [src]);
  useEffect(() => {
    if (allowed && ready && link.isError) toProductForm();
  }, [allowed, link.isError, ready, toProductForm]);
  useEffect(() => {
    if (!allowed || drawn) return undefined;
    const wait = window.setTimeout(toProductForm, WELCOME_LOAD_MS);
    return () => {
      window.clearTimeout(wait);
    };
  }, [allowed, drawn, toProductForm]);

  if (!allowed) return null;
  const mark = initialOf(tenant.shopName);

  return (
    <div
      className="fixed inset-0 flex flex-col bg-white font-ui text-fg"
      data-testid="welcome-shop"
    >
      <div className="relative min-h-0 flex-1 overflow-hidden lg:flex lg:flex-col lg:items-center lg:justify-center lg:bg-[#e9ecef] lg:py-6">
        <div className="relative size-full overflow-hidden lg:h-auto lg:max-h-[864px] lg:min-h-0 lg:w-[410px] lg:flex-1 lg:rounded-[42px] lg:border-[10px] lg:border-[#111] lg:bg-white lg:shadow-[0_10px_40px_rgba(15,23,42,.18)]">
          {src ? (
            <iframe
              ref={frame}
              title={t('wcShopFrame')}
              src={src}
              className="block size-full border-0"
            />
          ) : null}
          {drawn ? null : (
            <div
              className="absolute inset-0 flex flex-col items-center justify-center gap-3.5 bg-[#f7f5f1] text-[#13213c]"
              role="status"
            >
              <span className="grid size-16 place-items-center rounded-[16px] bg-[#13213c] text-[28px] font-bold text-white">
                {mark}
              </span>
              <b className="text-[20px]">{tenant.shopName}</b>
              <i className="size-[26px] animate-spin rounded-full border-[3px] border-[#d5dedd] border-t-[#0e6b66]" />
              <span className="text-[15px] text-[#2c3f3e]">{t('wcOpening')}</span>
            </div>
          )}
        </div>
      </div>
      <WelcomeBar>
        {logo ? (
          <>
            {/* §7.7, §7.8 (`oe-app-done`, PNGs 01 and 13): on to the install step where it shows, else Lytro's
                support step, else (no support number) the product form as before. */}
            <WelcomeLine
              lead={t('wcDoneLead')}
              line={tour.install ? t('wcDoneApp') : tour.support ? t('wcOneMore') : t('wcDoneLine')}
            />
            <button
              type="button"
              className={welcomeGoClass()}
              onClick={() => {
                tour.afterShop();
              }}
            >
              {tour.install ? t('wcInstallGo') : tour.support ? t('wcOn') : t('wcAdd')}
            </button>
          </>
        ) : (
          <>
            <WelcomeLine lead={t('wcShopLead')} line={t('wcShopLine')} />
            <button
              type="button"
              className={welcomeGoClass()}
              onClick={() => {
                void navigate({ to: '/$shop/welcome/logo', params: { shop: slug } });
              }}
            >
              {t('wcLogoGo')}
            </button>
          </>
        )}
      </WelcomeBar>
    </div>
  );
}

import { useRef, useState } from 'react';
import { useNavigate } from '@tanstack/react-router';
import { useTranslation } from 'react-i18next';
import { useSetLogo } from '@/api/shop-settings';
import { markTourStep, useTourMark } from '@/api/tour-steps';
import { Icon } from '@/components/icon';
import { useErrorText } from '@/hooks/use-error-text';
import { isImageFile, UploadRefused } from '@/lib/media-upload';
import { useShell } from '@/shell/shell-context';
import { useTourSteps, useWelcomeGate, welcomeGoClass } from './welcome-gate';
import { WelcomeBar } from './welcome-parts';

/**
 * ONBOARDING-FLOW-DESIGN §7.6 (the owner, 2026-12-02: "only logo upload only for now"; the sketch's `oe-first-logo` and
 * `oe-first-logo-set`, PNG 03b): the shop's logo, uploaded right here by the same rules as Settings and Home's card (a
 * JPEG, PNG or WebP picture, the operator's size limit; the shop's app icon follows it while it has none of its own).
 * Optional: পরে করব skips the shop-with-logo step (nothing to show yet) for the install step, the support step or the
 * product form (§7.7 case H; the owner's answer was the product form, before those steps). Once there is a
 * logo, the one button shows the shop wearing it. On a computer the step is a card in the middle.
 */
export function WelcomeLogo(): React.JSX.Element | null {
  const { t } = useTranslation('onboarding');
  const { t: menu } = useTranslation('menu');
  const errorText = useErrorText();
  const navigate = useNavigate();
  const { slug, tenant } = useShell();
  const allowed = useWelcomeGate();
  const tour = useTourSteps();
  const setLogo = useSetLogo();
  const picker = useRef<HTMLInputElement>(null);
  const [error, setError] = useState<string | null>(null);
  useTourMark('logo', 'shown', allowed);

  if (!allowed) return null;
  const logo = tenant.logo;
  const uploading = setLogo.isPending;

  function pick(file: File | undefined): void {
    if (!file) return;
    if (!isImageFile(file)) {
      setError(menu('logoBadType'));
      return;
    }
    setError(null);
    setLogo.mutate(file, {
      onSuccess: () => {
        markTourStep('logo', 'saved');
      },
      onError: (failure) => {
        setError(failure instanceof UploadRefused ? menu('logoFailed') : errorText(failure));
      },
    });
  }

  function choose(): void {
    picker.current?.click();
  }

  return (
    <div
      className="fixed inset-0 flex flex-col bg-white font-ui text-fg"
      data-testid="welcome-logo"
    >
      <div className="flex min-h-0 flex-1 justify-center overflow-auto bg-[#f6f8f8]">
        <div className="flex h-max w-full max-w-[440px] flex-col items-center gap-3 px-5 py-7 text-center lg:mt-[60px] lg:rounded-[16px] lg:border lg:border-[#d5dedd] lg:bg-white lg:px-9 lg:py-10">
          <span className="text-[15px] font-semibold text-[#2c3f3e]">{tenant.shopName}</span>
          <h1 className="mt-1.5 text-[24px] leading-[1.3] font-bold text-[#122b2a]">
            {t('wcLogoTitle')}
          </h1>
          <p className="m-0 text-[15px] leading-[1.5] text-[#2c3f3e]">{t('wcLogoNote')}</p>
          <button
            type="button"
            aria-label={logo ? t('wcLogoChange') : t('wcLogoTile')}
            aria-busy={uploading || undefined}
            disabled={uploading}
            onClick={choose}
            className={`relative mt-3 flex size-[168px] flex-col items-center justify-center gap-2 rounded-[20px] bg-white text-[16px] font-semibold text-[#2c3f3e] ${
              logo ? 'border border-[#d5dedd] p-3.5' : 'border-2 border-dashed border-[#9aaeac]'
            }`}
          >
            {uploading ? (
              <i className="size-[26px] animate-spin rounded-full border-[3px] border-[#d5dedd] border-t-[#0e6b66]" />
            ) : logo ? (
              <>
                <img src={logo.urls.thumbnail} alt="" className="size-[120px] object-contain" />
                <span className="absolute -bottom-3.5 rounded-full border-[1.5px] border-[#b9c6c5] bg-white px-3.5 py-1 text-[14px] text-[#122b2a]">
                  {t('wcLogoChange')}
                </span>
              </>
            ) : (
              <>
                <Icon name="camera" className="size-[34px]" />
                <span>{t('wcLogoTile')}</span>
              </>
            )}
          </button>
          <input
            ref={picker}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            className="hidden"
            data-testid="welcome-logo-file"
            onChange={(event) => {
              pick(event.target.files?.[0]);
              event.target.value = '';
            }}
          />
          <p className="mt-3.5 mb-0 text-[14px] text-[#2c3f3e]">{t('wcLogoHint')}</p>
          {error ? (
            <p className="m-0 text-[14px] font-medium text-danger" role="alert">
              {error}
            </p>
          ) : null}
        </div>
      </div>
      <WelcomeBar>
        {logo ? (
          <button
            type="button"
            className={welcomeGoClass()}
            disabled={uploading}
            onClick={() => {
              void navigate({ to: '/$shop/welcome/done', params: { shop: slug } });
            }}
          >
            {t('wcLogoSee')}
          </button>
        ) : (
          <>
            <button
              type="button"
              className={welcomeGoClass()}
              disabled={uploading}
              onClick={choose}
            >
              {t('wcLogoPick')}
            </button>
            <button
              type="button"
              className="h-11 flex-none border-0 bg-transparent text-[16px] font-semibold text-[#0e6b66]"
              onClick={() => {
                // §7.7, §7.8 (case H): with no logo there's nothing new to see, so on to the install step, the
                // support step or the product form.
                markTourStep('logo', 'later');
                tour.afterShop();
              }}
            >
              {t('wcLater')}
            </button>
          </>
        )}
      </WelcomeBar>
    </div>
  );
}

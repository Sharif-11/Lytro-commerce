import { useEffect, useRef, useState } from 'react';
import { useNavigate } from '@tanstack/react-router';
import { useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { ApiClientError } from '@lytronix/api-client';
import { facebookPageUrlOf } from '@lytronix/validators';
import { HOME_QUERY_KEY } from '@/api/home';
import { useSetLogo, useShopSettings, useUpdateShopSettings } from '@/api/shop-settings';
import { Icon } from '@/components/icon';
import { Button } from '@/components/ui/button';
import { buttonClass } from '@/components/ui/classes';
import { Card } from '@/components/ui/card';
import { Field } from '@/components/ui/field';
import { useErrorText } from '@/hooks/use-error-text';
import { useShopPreview } from '@/hooks/use-shop-preview';
import { isImageFile, UploadRefused } from '@/lib/media-upload';
import { useShell } from '@/shell/shell-context';

/** The width from which the design editor opens beside its preview; below it a phone starts at the theme list. */
const DESKTOP = '(min-width: 1024px)';

/** A Facebook link as the box shows it, without the scheme (the settings page's rule). */
const shortPageLink = (url: string): string => url.replace(/^https:\/\/(www\.)?/i, '');

/**
 * Home's "আপনার শপ আপনার মতো সাজান" (ONBOARDING-FLOW-DESIGN §7.2, the sketch's `oe-home`, the owner 2026-11-30): the
 * logo uploaded in place (Settings' rules; the checklist's logo step ticks), the shop's Facebook page link typed in
 * place and saved as the shop's Facebook page, ডিজাইন বদলান (on a phone the theme list first, the editor from there) and
 * শপটা দেখুন. With the logo and the link both set, the card is one row. For whoever may change the shop's settings.
 */
export function OwnShopCard(): React.JSX.Element | null {
  const { t } = useTranslation('home');
  const { t: menu } = useTranslation('menu');
  const errorText = useErrorText();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { slug, tenant, showToast } = useShell();
  const settings = useShopSettings();
  const update = useUpdateShopSettings();
  const setLogo = useSetLogo();
  const preview = useShopPreview();
  const picker = useRef<HTMLInputElement>(null);
  const [page, setPage] = useState('');
  const [pageError, setPageError] = useState<string | null>(null);
  const [logoError, setLogoError] = useState<string | null>(null);
  const saved = settings.data?.facebookPage ?? null;

  useEffect(() => {
    setPage(saved ? shortPageLink(saved) : '');
  }, [saved]);

  if (!settings.data) return null;

  function changeDesign(): void {
    void navigate({
      to: window.matchMedia(DESKTOP).matches
        ? '/$shop/settings/storefront/design'
        : '/$shop/settings/storefront/design/themes',
      params: { shop: slug },
    });
  }

  const designButton = (
    <Button size="sm" onClick={changeDesign}>
      <Icon name="layers" />
      {t('omDesign')}
    </Button>
  );

  // Both set: the card is one row (§7.2).
  if (tenant.logo && saved) {
    return (
      <Card className="flex flex-wrap items-center gap-3">
        <span className="flex min-w-0 flex-1 items-center gap-2 text-[15px] font-semibold">
          <Icon name="check" className="flex-none text-success" />
          {t('omDone')}
        </span>
        {designButton}
      </Card>
    );
  }

  function pickLogo(file: File | undefined): void {
    if (!file) return;
    if (!isImageFile(file)) {
      setLogoError(menu('logoBadType'));
      return;
    }
    setLogoError(null);
    setLogo.mutate(file, {
      onSuccess: () => {
        showToast(menu('logoSaved'));
        void queryClient.invalidateQueries({ queryKey: HOME_QUERY_KEY });
      },
      onError: (error) => {
        setLogoError(error instanceof UploadRefused ? menu('logoFailed') : errorText(error));
      },
    });
  }

  function savePage(): void {
    const typed = page.trim();
    if (typed !== '' && facebookPageUrlOf(typed) === null) {
      setPageError(t('omFbE'));
      return;
    }
    setPageError(null);
    update.mutate(
      { facebookPage: typed === '' ? null : typed },
      {
        onSuccess: () => {
          showToast(t('omFbSaved'));
        },
        onError: (error) => {
          const problems = error instanceof ApiClientError ? error.fieldProblems() : {};
          setPageError(problems.facebookPage ? t('omFbE') : errorText(error));
        },
      },
    );
  }

  return (
    <Card className="flex flex-col gap-3">
      <div>
        <h3 className="text-[17px] font-semibold">{t('omTitle')}</h3>
        <p className="mt-1 text-[14px] text-fg-muted">{t('omLead')}</p>
      </div>
      <div className="flex items-center gap-3">
        <button
          type="button"
          aria-label={tenant.logo ? t('omLogoChange') : t('omLogoAdd')}
          aria-busy={setLogo.isPending || undefined}
          disabled={setLogo.isPending}
          className="relative flex size-16 flex-none flex-col items-center justify-center gap-0.5 overflow-hidden rounded-[14px] border-[1.5px] border-dashed border-line-strong bg-neutral-50 text-[12px] text-fg-muted"
          onClick={() => {
            picker.current?.click();
          }}
        >
          {tenant.logo ? (
            <>
              <img src={tenant.logo.urls.thumbnail} alt="" className="size-full object-contain" />
              <span className="absolute inset-x-0 bottom-0 bg-black/55 py-0.5 text-center text-[11px] font-semibold text-white">
                {t('omLogoChange')}
              </span>
            </>
          ) : (
            <>
              <Icon name="camera" />
              <span>{t('omLogo')}</span>
            </>
          )}
        </button>
        <input
          ref={picker}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          className="hidden"
          tabIndex={-1}
          aria-hidden="true"
          onChange={(event) => {
            pickLogo(event.target.files?.[0]);
            event.target.value = '';
          }}
        />
        <span className="flex min-w-0 flex-col gap-0.5">
          <b className="text-[15px]">{t('omLogoAdd')}</b>
          <span className="text-[13px] text-fg-muted">{t('omLogoNote')}</span>
        </span>
      </div>
      {logoError ? <p className="text-[13px] font-medium text-danger">{logoError}</p> : null}
      <div className="flex items-end gap-2">
        <div className="min-w-0 flex-1">
          <Field
            label={
              <>
                {t('omFb')} <span className="font-normal text-fg-muted">{t('omOptional')}</span>
              </>
            }
            name="facebookPage"
            inputMode="url"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            placeholder="facebook.com/megh.fashion"
            value={page}
            invalid={pageError !== null}
            onChange={(event) => {
              setPage(event.target.value);
              setPageError(null);
            }}
          />
        </div>
        <Button tone="outline" busy={update.isPending} onClick={savePage}>
          {t('omFbSave')}
        </Button>
      </div>
      {pageError ? <p className="-mt-1 text-[13px] font-medium text-danger">{pageError}</p> : null}
      <div className="flex flex-wrap gap-2">
        {designButton}
        <a
          href={preview.href}
          target="_blank"
          rel="noopener noreferrer"
          className={`${buttonClass('outline', 'sm')} no-underline`}
        >
          <Icon name="shop" />
          {t('olSee')}
        </a>
      </div>
    </Card>
  );
}

import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { errorMessage } from '@lytronix/api-client';
import { phoneShown } from '@lytronix/validators';
import { Button, ErrorBanner, TextField } from '@lytronix/ui';
import { useChangeSellerPhone, useHandover } from '@/api/created-shops';
import { ConsoleIcon } from '@/components/ui/console-icon';
import { Panel } from '@/components/ui/panel';
import { useToast } from '@/components/ui/use-toast';
import { problemsOf } from '@/lib/form-problems';
import { handoverMessage } from '@/lib/handover-message';
import { useCopy } from '@/lib/use-copy';
import type { Handover } from '@/types/created-shops';

const PHONE_FIELD = ['phone'] as const;

/**
 * OPERATOR-CREATED-SHOPS-PLAN CS-6 (the sketch's `cs-handover`, `cs-handover-again`): the seller's temporary password,
 * made when this opens, and the Bangla message to send them; a new one may be made until their first sign-in.
 * CS-13 (the sketch's `np-handover-phone`, `np-handover-taken`, `np-handover-done`): a shop created without its
 * seller's phone asks for it first (step 1), saved with the password; step 2's "বদলান" changes it, keeping the password.
 */
export function HandoverPanel({
  shopId,
  shopName,
  phone,
  onClose,
}: {
  shopId: string;
  shopName: string;
  phone: string | null;
  onClose: () => void;
}): React.JSX.Element {
  const { t } = useTranslation();
  const toast = useToast();
  const handover = useHandover();
  const change = useChangeSellerPhone();
  const [, copy] = useCopy();
  // A shop with no phone at open makes its password in step 1, never again when the refetched phone arrives.
  const made = useRef(phone === null);
  // CS-13: the two steps are only for a shop that had no phone when the sheet opened.
  const [stepped] = useState(phone === null);
  const [askingPhone, setAskingPhone] = useState(phone === null);
  const [typed, setTyped] = useState('');
  const [again, setAgain] = useState(false);
  const [sheet, setSheet] = useState<Handover | null>(null);
  const { mutate } = handover;

  useEffect(() => {
    if (made.current || phone === null) return;
    made.current = true;
    mutate({ id: shopId }, { onSuccess: setSheet });
  }, [mutate, phone, shopId]);

  const pending = handover.isPending || change.isPending;
  const askError = sheet ? change.error : handover.error;
  const problems = problemsOf(askError, t, PHONE_FIELD);

  const nextStep = (): void => {
    if (sheet) {
      change.mutate(
        { id: shopId, phone: typed },
        {
          onSuccess: (shop) => {
            setSheet({ ...sheet, phone: shop.phone ?? sheet.phone });
            setAskingPhone(false);
          },
        },
      );
      return;
    }
    mutate(
      { id: shopId, phone: typed },
      {
        onSuccess: (data) => {
          setSheet(data);
          setAskingPhone(false);
        },
      },
    );
  };

  const message = sheet ? handoverMessage(sheet) : '';
  return (
    <Panel
      open
      title={t('cs.handTitle', { name: shopName })}
      onClose={onClose}
      dismissable={!pending}
      footer={
        askingPhone ? (
          <Button
            type="button"
            small
            fit
            disabled={typed.trim() === '' || pending}
            onClick={nextStep}
          >
            {t('cs.nextSignIn')}
          </Button>
        ) : (
          <Button
            type="button"
            small
            fit
            disabled={!sheet}
            onClick={() => {
              copy(message);
              toast(t('common.copied'));
            }}
          >
            <ConsoleIcon name="copy" size={18} />
            {t('cs.copyMessage')}
          </Button>
        )
      }
    >
      {askingPhone ? (
        <>
          <StepChip step={1} />
          <p className="m-0 text-[13px] text-fg-muted">{t('cs.phoneFirstHint')}</p>
          {problems.banner ? <ErrorBanner message={problems.banner} /> : null}
          <TextField
            label={t('cs.sellerPhone')}
            name="phone"
            mono
            inputMode="tel"
            placeholder="01XXXXXXXXX"
            value={typed}
            error={problems.field('phone')}
            hint={problems.field('phone') ? undefined : t('cs.phoneCodeHint')}
            onChange={(event) => {
              setTyped(event.target.value);
            }}
          />
        </>
      ) : (
        <>
          <p className="m-0 text-[13px] text-fg-muted">{t('cs.handHint')}</p>
          {stepped ? <StepChip step={2} /> : null}
          {handover.isError ? <ErrorBanner message={errorMessage(handover.error, t)} /> : null}
          {sheet ? (
            <>
              {stepped ? (
                <div className="mt-2.5 flex items-center gap-3 text-[14px]">
                  <span className="flex-[0_0_140px] text-fg-muted">{t('cs.sellerPhone')}</span>
                  <span className="mono">{phoneShown(sheet.phone)}</span>
                  <button
                    type="button"
                    disabled={pending}
                    onClick={() => {
                      setTyped(sheet.phone);
                      change.reset();
                      setAskingPhone(true);
                    }}
                    className="ml-auto inline-flex items-center gap-1.5 text-[14px] font-semibold text-primary"
                  >
                    {t('cs.change')}
                  </button>
                </div>
              ) : null}
              <div className="my-2.5 flex flex-col gap-1.5">
                <span className="text-[13px] text-fg-muted">
                  {t('cs.tempPassword')}
                  {again ? ` · ${t('cs.oldStops')}` : ''}
                </span>
                <div className="flex items-center gap-2.5 rounded-[10px] border border-dashed border-line-strong bg-neutral-50 px-3 py-2.5">
                  <span className="mono flex-1 text-[20px] font-bold tracking-[.5px]">
                    {sheet.password}
                  </span>
                  <Button
                    type="button"
                    tone="ghost"
                    small
                    fit
                    onClick={() => {
                      copy(sheet.password);
                      toast(t('common.copied'));
                    }}
                  >
                    <ConsoleIcon name="copy" size={18} />
                    {t('common.copy')}
                  </Button>
                </div>
              </div>
              <div
                lang="bn"
                className="my-2.5 rounded-[12px] rounded-tl-[4px] border border-line bg-neutral-50 px-3.5 py-3 text-[15px] leading-[1.6] whitespace-pre-line"
              >
                {message}
              </div>
              <p className="m-0 text-[13px] text-fg-muted">{t('cs.handOnlyUntil')}</p>
              <button
                type="button"
                disabled={pending}
                onClick={() => {
                  setAgain(true);
                  mutate({ id: shopId }, { onSuccess: setSheet });
                }}
                className="mt-1 inline-flex items-center gap-1.5 self-start text-[14px] font-semibold text-primary"
              >
                <ConsoleIcon name="refresh" size={16} />
                {t('cs.again')}
              </button>
            </>
          ) : null}
        </>
      )}
    </Panel>
  );
}

/** CS-13: "ধাপ ১/২ · সেলারের ফোন", "ধাপ ২/২ · সাইন-ইন". */
function StepChip({ step }: { step: 1 | 2 }): React.JSX.Element {
  const { t } = useTranslation();
  return (
    <span className="my-2 block rounded-full bg-primary-soft px-2.5 py-[3px] text-[12px] font-bold text-primary">
      {t(step === 1 ? 'cs.step1' : 'cs.step2')}
    </span>
  );
}

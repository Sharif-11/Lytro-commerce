import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { errorMessage } from '@lytronix/api-client';
import { Button, ErrorBanner } from '@lytronix/ui';
import { useHandover } from '@/api/created-shops';
import { ConsoleIcon } from '@/components/ui/console-icon';
import { Panel } from '@/components/ui/panel';
import { useToast } from '@/components/ui/use-toast';
import { handoverMessage } from '@/lib/handover-message';
import { useCopy } from '@/lib/use-copy';

/**
 * OPERATOR-CREATED-SHOPS-PLAN CS-6 (the sketch's `cs-handover`, `cs-handover-again`): the seller's temporary password,
 * made when this opens, and the Bangla message to send them; a new one may be made until their first sign-in.
 */
export function HandoverPanel({
  shopId,
  shopName,
  onClose,
}: {
  shopId: string;
  shopName: string;
  onClose: () => void;
}): React.JSX.Element {
  const { t } = useTranslation();
  const toast = useToast();
  const handover = useHandover();
  const [, copy] = useCopy();
  const made = useRef(false);
  const [again, setAgain] = useState(false);
  const { mutate } = handover;

  useEffect(() => {
    if (made.current) return;
    made.current = true;
    mutate(shopId);
  }, [mutate, shopId]);

  const data = handover.data;
  const message = data ? handoverMessage(data) : '';
  return (
    <Panel
      open
      title={t('cs.handTitle', { name: shopName })}
      onClose={onClose}
      dismissable={!handover.isPending}
      footer={
        <Button
          type="button"
          small
          fit
          disabled={!data}
          onClick={() => {
            copy(message);
            toast(t('common.copied'));
          }}
        >
          <ConsoleIcon name="copy" size={18} />
          {t('cs.copyMessage')}
        </Button>
      }
    >
      <p className="m-0 text-[13px] text-fg-muted">{t('cs.handHint')}</p>
      {handover.isError ? <ErrorBanner message={errorMessage(handover.error, t)} /> : null}
      {data ? (
        <>
          <div className="my-2.5 flex flex-col gap-1.5">
            <span className="text-[13px] text-fg-muted">
              {t('cs.tempPassword')}
              {again ? ` · ${t('cs.oldStops')}` : ''}
            </span>
            <div className="flex items-center gap-2.5 rounded-[10px] border border-dashed border-line-strong bg-neutral-50 px-3 py-2.5">
              <span className="mono flex-1 text-[20px] font-bold tracking-[.5px]">
                {data.password}
              </span>
              <Button
                type="button"
                tone="ghost"
                small
                fit
                onClick={() => {
                  copy(data.password);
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
            disabled={handover.isPending}
            onClick={() => {
              setAgain(true);
              mutate(shopId);
            }}
            className="mt-1 inline-flex items-center gap-1.5 self-start text-[14px] font-semibold text-primary"
          >
            <ConsoleIcon name="refresh" size={16} />
            {t('cs.again')}
          </button>
        </>
      ) : null}
    </Panel>
  );
}

import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Permission } from '@lytronix/validators';
import { useRemoveSamples } from '@/api/samples';
import { ErrorBanner } from '@/components/error-banner';
import { Icon } from '@/components/icon';
import { Button } from '@/components/ui/button';
import { Sheet } from '@/components/ui/sheet';
import { allows } from '@/shell/hubs';
import { useShell } from '@/shell/shell-context';

/**
 * The sample products said once, in plain words (ONBOARDING-FLOW-DESIGN §7.2, the sketch's `oe-home` and `oe-products`,
 * the owner 2026-11-30): only the seller sees them, in the preview of their own shop, and they are never in the product
 * list. The same card on Home and Products, until the samples are removed; স্যাম্পল প্রোডাক্ট সরান, for whoever may
 * manage products, asks once (`oe-samples-remove`) and takes them away for good.
 */
export function SamplesCard(): React.JSX.Element | null {
  const { t } = useTranslation('home');
  const { slug, tenant, viewer } = useShell();
  const remove = useRemoveSamples(slug);
  const [asking, setAsking] = useState(false);
  if (tenant.sampleProducts !== true) return null;
  const mayRemove = allows(viewer, [Permission.ProductsManage]);

  function close(): void {
    setAsking(false);
    remove.reset();
  }

  return (
    <div className="flex items-start gap-3 rounded-card border border-brand-200 bg-info-soft p-card">
      <Icon name="info" className="mt-0.5 flex-none text-info" />
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <b className="text-[14px] font-bold">{t('spTitle')}</b>
        <span className="text-[13px] text-fg-muted">{t('spLine')}</span>
        {mayRemove ? (
          <Button
            tone="outline"
            size="sm"
            className="mt-1.5 self-start"
            onClick={() => {
              setAsking(true);
            }}
          >
            {t('spRemove')}
          </Button>
        ) : null}
      </div>
      {mayRemove ? (
        <Sheet
          open={asking}
          title={t('spSheetTitle')}
          onClose={close}
          footer={
            <>
              <Button tone="outline" onClick={close}>
                {t('spKeep')}
              </Button>
              <Button
                busy={remove.isPending}
                onClick={() => {
                  remove.mutate(undefined, {
                    onSuccess: () => {
                      setAsking(false);
                    },
                  });
                }}
              >
                {t('spRemoveDo')}
              </Button>
            </>
          }
        >
          {remove.isError ? <ErrorBanner error={remove.error} /> : null}
          <p className="text-[14px]">{t('spSheetBody')}</p>
        </Sheet>
      ) : null}
    </div>
  );
}

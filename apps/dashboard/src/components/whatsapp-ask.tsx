import { useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { HOME_QUERY_KEY } from '@/api/home';
import { useUpdateShopSettings } from '@/api/shop-settings';
import { ErrorBanner } from '@/components/error-banner';
import { Button } from '@/components/ui/button';

/**
 * Small-fixes batch 4 (the owner, 2026-12-02; sketch `wa-prefill`, `wa-home-step`): while the shop has no WhatsApp,
 * the owner's own phone offered for it -- "এই নম্বরেই কি WhatsApp?" -- saved only on "হ্যাঁ, এটাই"; "অন্য নম্বর" hands
 * over to the caller (the field on Shop details, the Shop details page from Home). The number is the server's
 * `whatsappOffer`, digits together; only someone who may manage settings is shown it.
 */
export function WhatsAppAsk({
  offer,
  onOther,
  onSaved,
}: {
  offer: string;
  onOther: () => void;
  onSaved?: () => void;
}): React.JSX.Element {
  const { t } = useTranslation('shell');
  const update = useUpdateShopSettings();
  const queryClient = useQueryClient();
  return (
    <div className="flex flex-col gap-2.5 rounded-card bg-info-soft px-3.5 py-3">
      <span className="text-[15px]">
        {t('waAskQ')} <b className="num">{offer}</b>
      </span>
      {update.error ? <ErrorBanner error={update.error} /> : null}
      <div className="flex flex-wrap gap-2">
        <Button
          tone="primary"
          size="sm"
          busy={update.isPending}
          onClick={() => {
            update.mutate(
              { whatsapp: offer },
              {
                onSuccess: () => {
                  void queryClient.invalidateQueries({ queryKey: HOME_QUERY_KEY });
                  onSaved?.();
                },
              },
            );
          }}
        >
          {t('waAskYes')}
        </Button>
        <Button tone="outline" size="sm" disabled={update.isPending} onClick={onOther}>
          {t('waAskOther')}
        </Button>
      </div>
    </div>
  );
}

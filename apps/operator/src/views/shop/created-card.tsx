import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { errorMessage } from '@lytronix/api-client';
import { Button, ErrorBanner } from '@lytronix/ui';
import { useCreatedShop } from '@/api/created-shops';
import { ConsoleIcon } from '@/components/ui/console-icon';
import { ConsoleCard } from '@/components/ui/console-page';
import { SMALL_BUTTON } from '@/components/ui/sizes';
import { StatusChip } from '@/components/ui/status-chip';
import { daysFromNow, formatDay } from '@/lib/format';
import { KeyValue, SafeguardsText } from '@/views/created-shops/created-words';
import { HandoverPanel } from '@/views/created-shops/handover-panel';
import { useOpenSetup } from '@/views/created-shops/use-open-setup';

/** Who made it: the operator's name as their address begins ("sharif" of sharif.islam@…), else their account. */
function makerOf(email: string | null, fallback: string): string {
  const name = email?.split('@')[0]?.split('.')[0] ?? '';
  return name === '' ? fallback : name.charAt(0).toUpperCase() + name.slice(1);
}

/**
 * OPERATOR-CREATED-SHOPS-PLAN CS-3, CS-6, CS-9 (the sketch's `cs-shop`, `cs-setup-link`): on the shop page of a shop
 * Lytro created, until its seller first signs in -- set it up, hand it over, delete it -- and its safeguards.
 */
export function CreatedCard({
  shopId,
  onDelete,
}: {
  shopId: string;
  onDelete: () => void;
}): React.JSX.Element | null {
  const { t } = useTranslation();
  const created = useCreatedShop(shopId);
  const setup = useOpenSetup();
  const [handing, setHanding] = useState(false);
  const shop = created.data;
  if (!shop) return null;
  const signed = shop.sellerSignedInAt !== null;
  const linking = setup.opening === shop.tenantId;

  return (
    <ConsoleCard className={`flex flex-col gap-2 ${linking ? 'border-primary!' : ''}`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="m-0 flex items-center gap-2 text-[16px] font-bold">
          <span className="text-primary">
            <ConsoleIcon name="shield" size={18} />
          </span>
          {t('cs.createdBy')}
        </h3>
        {signed ? (
          <StatusChip tone="ok">{t('cs.signedIn')}</StatusChip>
        ) : (
          <StatusChip tone="mute">{t('cs.notSignedIn')}</StatusChip>
        )}
      </div>
      <KeyValue label={t('cs.created')}>
        {t('cs.createdAgo', {
          n: Math.max(0, -daysFromNow(shop.createdAt)),
          who: makerOf(shop.createdByEmail, shop.createdBy),
        })}
      </KeyValue>
      {signed && shop.sellerSignedInAt ? (
        <KeyValue label={t('cs.sellerSignedIn')}>{formatDay(shop.sellerSignedInAt)}</KeyValue>
      ) : (
        <KeyValue label={t('cs.untilSignedIn')}>
          <SafeguardsText shop={shop} />
        </KeyValue>
      )}
      {shop.phone === null && !signed ? (
        <KeyValue label={t('cs.sellerPhone')}>
          <StatusChip tone="warn">{t('cs.phoneNotGiven')}</StatusChip>
          <span className="ml-1.5 text-[13px] text-fg-muted">{t('cs.phoneBeforeHandover')}</span>
        </KeyValue>
      ) : null}
      <KeyValue label={t('cs.linkOpened')}>{t('cs.times', { n: shop.linkOpens })}</KeyValue>
      {linking ? (
        <div className="flex items-center gap-2 rounded-[8px] bg-info-soft px-2.5 py-2 text-[13px]">
          <ConsoleIcon name="clock" size={16} />
          <span>{t('cs.opening')}</span>
        </div>
      ) : null}
      {setup.error ? <ErrorBanner message={errorMessage(setup.error, t)} /> : null}
      {signed ? null : (
        <>
          <div className="mt-1 flex flex-wrap gap-2">
            <Button
              type="button"
              small
              fit
              className={SMALL_BUTTON}
              onClick={() => {
                setup.open(shop.tenantId);
              }}
            >
              <ConsoleIcon name="edit" size={18} />
              {t('cs.setUp')}
            </Button>
            <Button
              type="button"
              tone="outline"
              small
              fit
              className={SMALL_BUTTON}
              onClick={() => {
                setHanding(true);
              }}
            >
              {t('cs.handOver')}
            </Button>
            <Button
              type="button"
              tone="ghost"
              small
              fit
              className={`${SMALL_BUTTON} text-danger!`}
              onClick={onDelete}
            >
              <ConsoleIcon name="trash" size={18} />
              {t('cs.delete')}
            </Button>
          </div>
          <p className="m-0 text-[13px] text-fg-muted">{t('cs.setupOnlyUntil')}</p>
        </>
      )}
      {handing ? (
        <HandoverPanel
          shopId={shop.tenantId}
          shopName={shop.shopName}
          phone={shop.phone}
          onClose={() => {
            setHanding(false);
          }}
        />
      ) : null}
    </ConsoleCard>
  );
}

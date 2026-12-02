import { useState } from 'react';
import { useNavigate } from '@tanstack/react-router';
import { useTranslation } from 'react-i18next';
import { errorMessage } from '@lytronix/api-client';
import { Button, ErrorBanner } from '@lytronix/ui';
import { useCreatedShops } from '@/api/created-shops';
import { ConsoleIcon } from '@/components/ui/console-icon';
import { ConsoleCard, ConsolePage, PageTitle } from '@/components/ui/console-page';
import { EmptyBox } from '@/components/ui/data-table';
import { LoadFailed } from '@/components/ui/load-failed';
import { SMALL_BUTTON } from '@/components/ui/sizes';
import { StatusChip } from '@/components/ui/status-chip';
import { daysFromNow } from '@/lib/format';
import { phoneMasked } from '@/lib/handover-message';
import type { CreatedShop } from '@/types/created-shops';
import { HandoverPanel } from './handover-panel';
import { MadePanel, NewShopPanel } from './new-shop-panel';
import { useOpenSetup } from './use-open-setup';

type Open =
  { kind: 'new' } | { kind: 'made'; shop: CreatedShop } | { kind: 'handover'; shop: CreatedShop };

/** One shop: who it is for, how far along, and what Lytro may still do (the sketch's `.cs-row`). */
function Row({
  shop,
  onSetUp,
  onHandover,
}: {
  shop: CreatedShop;
  onSetUp: () => void;
  onHandover: () => void;
}): React.JSX.Element {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const signed = shop.sellerSignedInAt !== null;
  const toShop = (): void => {
    void navigate({ to: '/shops/$id', params: { id: shop.tenantId } });
  };
  return (
    <div className="flex flex-wrap items-center gap-3 border-b border-line px-4 py-3 last:border-b-0">
      <span className="flex min-w-0 flex-[1_1_320px] flex-col gap-0.5">
        <span>
          <b>{shop.shopName}</b>{' '}
          <span className="mono text-[12px] text-fg-muted">{shop.slug}.lytro.app</span>
        </span>
        <span className="text-[13px] text-fg-muted">
          {[
            ...(shop.phone ? [phoneMasked(shop.phone)] : []),
            shop.planName,
            t('cs.products', { n: shop.productCount }),
            t('cs.daysAgo', { n: Math.max(0, -daysFromNow(shop.createdAt)) }),
            t('cs.opened', { n: shop.linkOpens }),
          ].join(' · ')}
        </span>
        <span className="mt-1 flex flex-wrap gap-1.5">
          {/* CS-13: a shop made without its seller's phone; the hand-over asks for it first. */}
          {shop.phone ? null : <StatusChip tone="warn">{t('cs.noPhone')}</StatusChip>}
          {signed ? (
            <StatusChip tone="ok">{t('cs.signedIn')}</StatusChip>
          ) : (
            <StatusChip tone="mute">{t('cs.notSignedIn')}</StatusChip>
          )}
          {/* Batch 4 (plan §5): shown once the seller is in, while no code has reached their phone. */}
          {signed && !shop.phoneVerified ? (
            <StatusChip tone="warn">{t('cs.phoneNotVerified')}</StatusChip>
          ) : null}
          {shop.ordersPaused ? <StatusChip tone="warn">{t('cs.pausedChip')}</StatusChip> : null}
        </span>
      </span>
      <span className="flex flex-wrap items-center gap-2">
        {signed ? (
          <Button type="button" tone="outline" small fit className={SMALL_BUTTON} onClick={toShop}>
            {t('cs.shopPage')}
          </Button>
        ) : (
          <>
            <Button type="button" small fit className={SMALL_BUTTON} onClick={onSetUp}>
              <ConsoleIcon name="edit" size={18} />
              {t('cs.setUp')}
            </Button>
            <Button
              type="button"
              tone="outline"
              small
              fit
              className={SMALL_BUTTON}
              onClick={onHandover}
            >
              {t('cs.handOver')}
            </Button>
          </>
        )}
        <Button
          type="button"
          tone="ghost"
          small
          fit
          className={`${SMALL_BUTTON} text-danger!`}
          onClick={() => {
            // Delete by hand only (decided): the shop page's own ADM-13 deletion, with its reason and confirmation.
            void navigate({
              to: '/shops/$id',
              params: { id: shop.tenantId },
              search: { open: 'delete' },
            });
          }}
        >
          <ConsoleIcon name="trash" size={18} />
          {t('cs.delete')}
        </Button>
      </span>
    </div>
  );
}

/**
 * OPERATOR-CREATED-SHOPS-PLAN CS-1, CS-11 (the sketch's `cs-list`): every shop Lytro created for a seller -- whether the
 * seller has signed in, how long ago, how often its link was opened -- and a new one.
 */
export function CreatedShops(): React.JSX.Element {
  const { t } = useTranslation();
  const shops = useCreatedShops();
  const setup = useOpenSetup();
  const [open, setOpen] = useState<Open | null>(null);
  const close = (): void => {
    setOpen(null);
  };

  return (
    <ConsolePage>
      <PageTitle
        title={t('cs.listTitle')}
        lead={t('cs.listLead')}
        actions={
          <Button
            type="button"
            small
            fit
            onClick={() => {
              setOpen({ kind: 'new' });
            }}
          >
            <ConsoleIcon name="plus" size={18} />
            {t('cs.new')}
          </Button>
        }
      />
      {setup.error ? <ErrorBanner message={errorMessage(setup.error, t)} /> : null}
      {shops.isError ? (
        <LoadFailed
          onRetry={() => {
            void shops.refetch();
          }}
        />
      ) : (
        <ConsoleCard className="p-0!">
          {shops.data && shops.data.length === 0 ? (
            <EmptyBox icon="store" title={t('cs.none')} hint={t('cs.noneHint')} />
          ) : null}
          {shops.data?.map((shop) => (
            <Row
              key={shop.tenantId}
              shop={shop}
              onSetUp={() => {
                setup.open(shop.tenantId);
              }}
              onHandover={() => {
                setOpen({ kind: 'handover', shop });
              }}
            />
          ))}
        </ConsoleCard>
      )}
      <p className="m-0 text-[13px] text-fg-muted">{t('cs.listHint')}</p>
      <p className="m-0 text-[13px] text-fg-muted">{t('cs.phoneHint')}</p>
      {open?.kind === 'new' ? (
        <NewShopPanel
          onClose={close}
          onMade={(shop) => {
            setOpen({ kind: 'made', shop });
          }}
        />
      ) : null}
      {open?.kind === 'made' ? (
        <MadePanel
          shop={open.shop}
          onClose={close}
          onSetUp={() => {
            setup.open(open.shop.tenantId);
            close();
          }}
        />
      ) : null}
      {open?.kind === 'handover' ? (
        <HandoverPanel
          shopId={open.shop.tenantId}
          shopName={open.shop.shopName}
          phone={open.shop.phone}
          onClose={close}
        />
      ) : null}
    </ConsolePage>
  );
}

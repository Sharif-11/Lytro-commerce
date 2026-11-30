import { useTranslation } from 'react-i18next';
import { BatchState, OfferState, ProductKind } from '@lytronix/validators';
import { useProductBatches } from '@/api/stock';
import { Button } from '@/components/ui/button';
import { formatDayMonthYear } from '@/lib/dates';
import type { ProductForm } from '@/lib/product-form';
import { ownPrices, stockChips, stockTotal } from '@/lib/short-edit';
import type { SplitAttribute } from '@/lib/variant-matrix';
import type { ProductStock } from '@/types/attribute';
import type { ProductDetail } from '@/types/product';
import { MoreGroup, MoreRow, MoreRows } from './quick-add';
import type { StockSheet } from './stock-card';
import { useCountedText } from './stock-holders';
import type { StockKind } from './variants-card';
import { useVariantWords } from './variant-words';

// Edit is the short form too (TENANT-DASHBOARD-DESIGN §7.50a, the sketch's `oe-edit-more`; the owner, 2026-11-30:
// "every time product edit or create screen is the shorter one we pick"): what the card can't hold sits in আরও সেটিংস,
// each row opening its own sheet -- never the long editor by default.

/**
 * The স্টক group's own part for a saved, counted product (§7.50a): what it holds -- as chips by design and size, its
 * batches as rows (the nearest expiry first, an expired one red) with ব্যাচ যোগ করুন, or its serials' count with
 * সিরিয়াল দেখুন and সিরিয়াল যোগ করুন -- then স্টক বদলান, স্টকের হিস্ট্রি and নষ্ট বা হারানো বাদ দিন, each opening the
 * sheet the Stock page uses.
 */
export function SavedStock({
  product,
  stock,
  kind,
  splits,
  mayManage,
  onSheet,
  onChange,
  onWriteOff,
}: {
  product: ProductDetail;
  stock: ProductStock | undefined;
  kind: StockKind;
  splits: readonly SplitAttribute[];
  mayManage: boolean;
  onSheet: (sheet: StockSheet) => void;
  onChange: () => void;
  onWriteOff: () => void;
}): React.JSX.Element {
  const { t } = useTranslation('shop');
  const words = useVariantWords();
  const counted = useCountedText();
  const batches = useProductBatches(product.id, { enabled: kind.batch });
  const optionOf = (id: string): string => {
    for (const split of splits) {
      const found = split.options.find((each) => each.id === id);
      if (found) return words.option(found, split);
    }
    return '';
  };
  const chips = stock
    ? stock.shared
      ? [`${t('sharedStockName')} ${String(Number(stock.shared.available))}`]
      : stockChips(splits, stock.variants, optionOf)
    : [];
  const total = stock ? stockTotal(stock) : null;
  const held = [...(batches.data?.batches ?? [])].sort((a, b) =>
    (a.expiresOn ?? '9999-12-31').localeCompare(b.expiresOn ?? '9999-12-31'),
  );
  return (
    <>
      {kind.batch ? (
        <div className="flex flex-col divide-y divide-line">
          {held.map((batch) => (
            <span
              key={batch.id}
              className={`num py-2 text-[14px] ${batch.state === BatchState.Expired ? 'text-danger-text' : 'text-fg'}`}
            >
              {[
                batch.batchCode ?? '—',
                counted(batch.quantity, kind.unit),
                batch.expiresOn
                  ? `${t('expShort')} ${formatDayMonthYear(batch.expiresOn)}`
                  : t('batchNoExpiry'),
              ].join(' · ')}
            </span>
          ))}
        </div>
      ) : chips.length > 0 ? (
        <div className="flex flex-wrap gap-1.5">
          {chips.map((chip) => (
            <span
              key={chip}
              className="num rounded-[6px] border border-line bg-neutral-50 px-2 py-1 text-[14px]"
            >
              {chip}
            </span>
          ))}
        </div>
      ) : null}
      {total !== null ? (
        <p className="num text-[14px] text-fg-muted">
          {t('oeStockTotal', { n: total, unit: t(`su_${kind.unit}`) })}
        </p>
      ) : null}
      {mayManage && (kind.batch || kind.serial) ? (
        <div className="flex flex-wrap gap-2">
          <Button
            tone="outline"
            size="sm"
            onClick={() => {
              onSheet({ kind: 'add', variantId: null });
            }}
          >
            {kind.batch ? t('oeAddBatch') : t('oeAddSerials')}
          </Button>
        </div>
      ) : null}
      <MoreRows>
        {kind.serial ? (
          <MoreRow
            title={t('oeSeeSerials')}
            onOpen={() => {
              onSheet({ kind: 'serials', variantId: null });
            }}
          />
        ) : null}
        {mayManage && !kind.batch && !kind.serial ? (
          <MoreRow title={t('oeChange')} sub={t('oeChangeSub')} onOpen={onChange} />
        ) : null}
        <MoreRow
          title={t('oeHistory')}
          sub={t('oeHistorySub')}
          onOpen={() => {
            onSheet({ kind: kind.batch ? 'batches' : 'history', variantId: null });
          }}
        />
        {mayManage && !kind.batch && !kind.serial ? (
          <MoreRow title={t('oeWriteOff')} onOpen={onWriteOff} />
        ) : null}
      </MoreRows>
    </>
  );
}

/**
 * The groups at the top of আরও সেটিংস on edit (`oe-edit-more`): দাম আর অপশন (more option types; a price by size or
 * design), অফার আর অ্যাড-অন; a combo's কম্বোর অংশ instead, its parts each with how many go in one.
 */
export function EditLead({
  form,
  product,
  extraTypes,
  onOptions,
  onOffers,
  onAddOns,
  onParts,
  combos,
}: {
  form: ProductForm;
  product: ProductDetail;
  /** Option types the card doesn't show as chips. */
  extraTypes: number;
  onOptions: () => void;
  onOffers: () => void;
  onAddOns: () => void;
  onParts: () => void;
  /** CMB-08 (`oe-edit-more`'s কম্বো): how many combos the product is in, and what opens them; null for none. */
  combos: { count: number; onOpen: () => void } | null;
}): React.JSX.Element {
  const { t } = useTranslation('shop');
  if (form.parts.length > 0 || product.kind === ProductKind.Combo) {
    return (
      <MoreGroup title={t('oeComboParts')}>
        <MoreRows>
          {form.parts.map((part, at) => (
            <MoreRow
              key={`${part.productId}-${String(at)}`}
              title={part.productName}
              value={t('comboEach', { count: Number(part.quantity) })}
              onOpen={onParts}
            />
          ))}
          {form.parts.length === 0 ? <MoreRow title={t('comboAddPart')} onOpen={onParts} /> : null}
        </MoreRows>
      </MoreGroup>
    );
  }
  const running = (product.offers ?? []).filter(
    (offer) => offer.state === OfferState.Running,
  ).length;
  const own = ownPrices(form);
  return (
    <>
      <MoreGroup title={t('qaPricesOptions')}>
        <MoreRows>
          <MoreRow
            title={t('oeMoreOpts')}
            sub={t('oeMoreOptsSub')}
            value={extraTypes > 0 ? t('oeMoreOptsN', { count: extraTypes }) : null}
            onOpen={onOptions}
          />
          <MoreRow
            title={t('oeOwnPrice')}
            sub={t('oeOwnPriceSub')}
            value={own > 0 ? t('oeOwnPriceN', { count: own }) : t('oeOnePrice')}
            onOpen={onOptions}
          />
        </MoreRows>
      </MoreGroup>
      <MoreGroup title={t('oeOffersAddOns')}>
        <MoreRows>
          <MoreRow
            title={t('oeOffers')}
            sub={t('oeOffersSub')}
            value={running > 0 ? t('oeRunningN', { count: running }) : t('oeNone')}
            onOpen={onOffers}
          />
          <MoreRow
            title={t('oeAddOns')}
            sub={t('oeAddOnsSub')}
            value={
              form.addOns.length > 0 ? t('oeAddOnsN', { count: form.addOns.length }) : t('oeNone')
            }
            onOpen={onAddOns}
          />
        </MoreRows>
      </MoreGroup>
      {combos ? (
        <MoreGroup title={t('oeCombos')}>
          <MoreRows>
            <MoreRow
              title={t('oeInCombos')}
              value={t('oeInCombosN', { count: combos.count })}
              onOpen={combos.onOpen}
            />
          </MoreRows>
        </MoreGroup>
      ) : null}
    </>
  );
}

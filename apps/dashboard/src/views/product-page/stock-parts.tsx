import { useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { BatchState, StockState } from '@lytronix/validators';
import { formatTaka } from '@lytronix/ui';
import { useProductBatches } from '@/api/stock';
import { Icon } from '@/components/icon';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { RowList, rowClass } from '@/components/ui/list-row';
import { formatDayMonthYear } from '@/lib/dates';
import { stockRowsOf, type StockChip, type StockRow } from '@/lib/stock-rows';
import type { StockTotals } from '@/lib/stock-totals';
import type { ProductStock } from '@/types/attribute';
import type { ProductDetail } from '@/types/product';
import { isMeasured } from '@/views/product/stock-words';
import { useAmountText, useCountedText } from '@/views/product/stock-holders';

/** After five designs the rest wait behind "সব ডিজাইন দেখুন" (§7.50b, many variants). */
const ROWS_SHOWN = 5;

/** One fact of the key facts card (the sketch's `oe-fact`): its icon, its name, what it says, and an action. */
export function Fact({
  icon,
  label,
  children,
  action,
}: {
  icon: 'box' | 'share';
  label: string;
  children: ReactNode;
  action?: ReactNode;
}): React.JSX.Element {
  return (
    <div className="flex items-start gap-3 border-t border-line px-4 py-3.5 first:border-t-0">
      <span className="grid size-10 flex-none place-items-center rounded-[10px] bg-primary-soft text-primary">
        <Icon name={icon} size={20} />
      </span>
      <span className="flex min-w-0 flex-1 flex-col gap-1">
        <span className="text-[13px] text-fg-muted">{label}</span>
        {children}
      </span>
      {action}
    </div>
  );
}

/** A fact's main line, 17 px bold, and the line under it. */
export function FactValue({ value, note }: { value: string; note?: string | null }) {
  return (
    <>
      <span className="text-[17px] leading-[1.35] font-bold">{value}</span>
      {note ? <span className="text-[14px] text-fg-muted">{note}</span> : null}
    </>
  );
}

/**
 * The stock as the key facts card says it (§7.50b): what can be sold, what waits to ship and what is in hand; a combo,
 * how many can be made; a product that counts no stock, that it takes every order.
 */
export function StockFact({
  product,
  stock,
  combo,
  tracked,
  totals,
  onAdd,
  missing,
}: {
  product: ProductDetail;
  stock: ProductStock | undefined;
  combo: boolean;
  tracked: boolean;
  totals: StockTotals | null;
  onAdd: (() => void) | null;
  missing: ReactNode;
}): React.JSX.Element {
  const { t } = useTranslation('shop');
  const counted = useCountedText();
  const amount = useAmountText();
  const unit = product.stockUnit;
  const canMake = combo ? (stock?.combo?.canMake ?? null) : null;
  const limited = combo ? (stock?.combo?.limitedBy ?? null) : null;
  return (
    <Fact
      icon="box"
      label={t('stockCardTitle')}
      action={
        onAdd ? (
          <Button tone="outline" size="sm" aria-label={t('addStockBtn')} onClick={onAdd}>
            <Icon name="plus" size={16} />
            {t('stockCardTitle')}
          </Button>
        ) : null
      }
    >
      {combo && canMake !== null ? (
        <FactValue
          value={t('ppCombosCanMake', { count: canMake })}
          note={
            limited
              ? t('comboLimited', {
                  part: limited.productName,
                  count: Number(limited.available),
                })
              : null
          }
        />
      ) : !combo && tracked && totals ? (
        <FactValue
          value={t('ppCanSellN', { amount: counted(String(totals.canSell), unit) })}
          note={t('ppWaitingHand', {
            waiting: counted(String(totals.waiting), unit),
            hand: amount(String(totals.onHand), unit),
          })}
        />
      ) : !tracked || (combo && stock !== undefined) ? (
        <FactValue value={t('ppNoCount')} note={t('ppNoCountNote')} />
      ) : (
        <span className="h-6 w-40 animate-pulse rounded bg-neutral-100" />
      )}
      {missing}
    </Fact>
  );
}

/** A size chip: the size (and its own price), then its count; red none left, yellow low. */
function Chip({ chip }: { chip: StockChip }): React.JSX.Element {
  const { t: orders } = useTranslation('orders');
  const tone =
    chip.state === StockState.Out
      ? 'border-[#f0b4b8] bg-danger-soft text-danger-text'
      : chip.state === StockState.Low
        ? 'border-accent-300 bg-warning-soft'
        : 'border-line bg-surface';
  return (
    <span
      data-tone={chip.state}
      className={`inline-flex h-10 min-w-[60px] items-center justify-center gap-1.5 rounded-[8px] border px-2.5 text-[15px] ${tone}`}
    >
      {chip.label !== null ? (
        <i
          className={`text-[13px] not-italic ${chip.state === StockState.Out ? '' : 'text-fg-muted'}`}
        >
          {chip.price !== null ? `${chip.label} ${formatTaka(chip.price)}` : chip.label}
        </i>
      ) : null}
      <b className="num font-bold">{chip.count}</b>
      {chip.short > 0 ? (
        <span className="text-[12px] font-medium text-danger">
          {orders('obs.short', { count: chip.short })}
        </span>
      ) : null}
    </span>
  );
}

/**
 * The stock by design and size as stacked rows (§7.50b, `oe-pd`): a design's photo and name, its sizes as chips that
 * wrap; never a table, so many sizes never scroll the page sideways. After five rows, the rest behind one button.
 */
export function StockRows({
  product,
  stock,
}: {
  product: ProductDetail;
  stock: ProductStock;
}): React.JSX.Element | null {
  const { t } = useTranslation('shop');
  const [all, setAll] = useState(false);
  const rows = stockRowsOf(product, stock);
  // One row of one unnamed count says nothing the facts card hasn't.
  if (rows.length === 0 || (rows.length === 1 && rows[0]?.chips.every((c) => c.label === null)))
    return null;
  const designs = product.designs.length > 0;
  const shown = all ? rows : rows.slice(0, ROWS_SHOWN);
  const short = rows.some((row) => row.chips.some((chip) => chip.short > 0));
  return (
    <Card data-testid="pd-stock-rows">
      <h2 className="border-b border-line pb-2.5 text-[17px] font-semibold">
        {designs ? t('ppStockByDesign') : t('ppStockByOption')}
      </h2>
      <ul className="flex flex-col">
        {shown.map((row) => (
          <RowItem key={row.key} row={row} product={product} />
        ))}
      </ul>
      {rows.length > ROWS_SHOWN && !all ? (
        <Button
          tone="outline"
          size="sm"
          className="mt-1"
          onClick={() => {
            setAll(true);
          }}
        >
          {designs ? t('ppAllDesigns', { n: rows.length }) : t('ppAllRows', { n: rows.length })}
        </Button>
      ) : null}
      <p className="mt-2 text-[14px] text-fg-muted">
        {t('ppRowsNote')}
        {short ? ` ${t('ppShortNote')}` : ''}
      </p>
    </Card>
  );
}

function RowItem({ row, product }: { row: StockRow; product: ProductDetail }): React.JSX.Element {
  const { t } = useTranslation('shop');
  const cover = row.design
    ? product.images.find((image) => image.id === row.design?.photoIds[0])?.urls.thumbnail
    : (row.swatch?.image ?? undefined);
  const name = [
    ...(row.design ? [row.design.name || t('psDesignN', { n: row.design.number })] : []),
    ...row.values,
  ].join(' · ');
  return (
    <li className="flex items-center gap-3 border-t border-line py-3 first:border-t-0">
      {cover ? (
        <img src={cover} alt="" className="size-14 flex-none rounded-[10px] object-cover" />
      ) : row.swatch?.color ? (
        <span
          aria-hidden="true"
          className="size-14 flex-none rounded-[10px] border border-line"
          style={{ background: row.swatch.color }}
        />
      ) : null}
      <span className="flex min-w-0 flex-1 flex-col gap-2">
        {name !== '' ? <b className="text-[16px] font-semibold break-words">{name}</b> : null}
        <span className="flex flex-wrap gap-1.5">
          {row.chips.map((chip) => (
            <Chip key={chip.variantId} chip={chip} />
          ))}
        </span>
      </span>
    </li>
  );
}

/** A batch-counted product's batches as rows (§7.50b): code, count, expiry; the nearest expiry first, an expired one red. */
export function BatchRows({
  product,
  onOpen,
}: {
  product: ProductDetail;
  onOpen: () => void;
}): React.JSX.Element | null {
  const { t } = useTranslation('shop');
  const counted = useCountedText();
  const batches = useProductBatches(product.id, { enabled: true });
  const list = [...(batches.data?.batches ?? [])].sort((a, b) =>
    a.expiresOn === b.expiresOn
      ? 0
      : a.expiresOn === null
        ? 1
        : b.expiresOn === null
          ? -1
          : a.expiresOn.localeCompare(b.expiresOn),
  );
  if (list.length === 0) return null;
  return (
    <Card flush data-testid="pd-batches">
      <h2 className="px-4 pt-4 pb-1 text-[17px] font-semibold">{t('batchesTitle')}</h2>
      <RowList>
        {list.map((batch) => {
          const expired = batch.state === BatchState.Expired;
          return (
            <button key={batch.id} type="button" className={rowClass} onClick={onOpen}>
              <span className="flex min-w-0 flex-1 flex-col text-left">
                <span className="num text-[16px] font-medium">{batch.batchCode ?? '—'}</span>
                <span className={`text-[14px] ${expired ? 'text-danger' : 'text-fg-muted'}`}>
                  {batch.expiresOn
                    ? t(expired ? 'ppBatchExpired' : 'ppBatchExpires', {
                        date: formatDayMonthYear(batch.expiresOn),
                      })
                    : t('ppBatchNoExpiry')}
                </span>
              </span>
              <span className="num text-[16px] font-semibold">
                {counted(batch.quantity, product.stockUnit)}
              </span>
              <Icon name="right" />
            </button>
          );
        })}
      </RowList>
    </Card>
  );
}

/** A combo's parts as rows (§7.50b): each part's name, how many go in each combo, and whether it is in stock. */
export function ComboParts({ product }: { product: ProductDetail }): React.JSX.Element | null {
  const { t } = useTranslation('shop');
  if (product.parts.length === 0) return null;
  return (
    <Card flush data-testid="pd-parts">
      <h2 className="px-4 pt-4 pb-1 text-[17px] font-semibold">{t('comboInside')}</h2>
      <RowList>
        {product.parts.map((part) => {
          const only = part.variants.length === 1 ? part.variants[0] : undefined;
          const unit = part.variants[0]?.stockUnit;
          const inStock = part.variants.some((each) => each.available);
          return (
            <div key={part.position} className="flex min-h-16 items-center gap-3 px-4 py-3">
              <span className="grid size-12 flex-none place-items-center rounded-[10px] bg-neutral-100 text-neutral-400">
                <Icon name="box" />
              </span>
              <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                <span className="text-[16px] font-medium break-words">
                  {only?.label
                    ? `${only.productName} · ${only.label.split(' / ').join(' · ')}`
                    : (part.variants[0]?.productName ?? '')}
                </span>
                <span className="text-[14px] text-fg-muted">
                  {unit && isMeasured(unit)
                    ? t('comboEachUnit', { n: Number(part.quantity), unit: t(`su_${unit}`) })
                    : t('comboEach', { count: Number(part.quantity) })}
                </span>
              </span>
              <span className={`text-[14px] ${inStock ? 'text-fg-muted' : 'text-danger'}`}>
                {inStock ? t('ppPartIn') : t('ppPartOut')}
              </span>
            </div>
          );
        })}
      </RowList>
    </Card>
  );
}

/** The page's rows at its end (§7.50b): Stock history, and a serial-counted product's serials. */
export function PageRows({
  history,
  serials,
  combos,
}: {
  history: (() => void) | null;
  serials: (() => void) | null;
  /** CMB-08 (§7.50b, PNG 13): the combos the product is in, by name, and what opens them; null for none. */
  combos: { names: readonly string[]; onOpen: () => void } | null;
}): React.JSX.Element | null {
  const { t } = useTranslation('shop');
  if (!history && !serials && !combos) return null;
  return (
    <Card flush>
      <RowList>
        {history ? (
          <button type="button" className={rowClass} onClick={history}>
            <span className="grid size-10 flex-none place-items-center rounded-[10px] bg-neutral-100 text-fg-muted">
              <Icon name="list" />
            </span>
            <span className="flex min-w-0 flex-1 flex-col text-left">
              <span className="text-[16px] font-medium">{t('historyBtn')}</span>
              <span className="text-[14px] text-fg-muted">{t('ppHistoryNote')}</span>
            </span>
            <Icon name="right" />
          </button>
        ) : null}
        {serials ? (
          <button type="button" className={rowClass} onClick={serials}>
            <span className="grid size-10 flex-none place-items-center rounded-[10px] bg-neutral-100 text-fg-muted">
              <Icon name="scan" />
            </span>
            <span className="flex min-w-0 flex-1 flex-col text-left">
              <span className="text-[16px] font-medium">{t('ppSeeSerials')}</span>
            </span>
            <Icon name="right" />
          </button>
        ) : null}
        {combos ? (
          <button type="button" className={rowClass} onClick={combos.onOpen}>
            <span className="grid size-10 flex-none place-items-center rounded-[10px] bg-neutral-100 text-fg-muted">
              <Icon name="layers" />
            </span>
            <span className="flex min-w-0 flex-1 flex-col text-left">
              <span className="text-[16px] font-medium">{t('ppInCombos')}</span>
              <span className="text-[14px] text-fg-muted">
                {t('ppInCombosN', { count: combos.names.length, names: combos.names.join(', ') })}
              </span>
            </span>
            <Icon name="right" />
          </button>
        ) : null}
      </RowList>
    </Card>
  );
}

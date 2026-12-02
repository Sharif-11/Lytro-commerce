import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { StockEditReason } from '@lytronix/validators';
import { Icon } from '@/components/icon';
import { Sheet } from '@/components/ui/sheet';
import type { ProductStock } from '@/types/attribute';
import type { ProductDetail } from '@/types/product';
import type { StockPageProduct } from '@/types/stock';
import { EditStockSheet } from '@/views/stock/edit-stock-sheet';
import { useStockLines, type StockLine } from '@/views/stock/stock-lines';
import { useAmountText } from './stock-holders';

/** What the short form's স্টক বদলান and নষ্ট বা হারানো বাদ দিন open: which reason the edit starts on, if any. */
export interface StockChange {
  reason: StockEditReason | null;
}

/** A saved product and its stock as the Stock page's sheets read them. */
function stockPageOf(product: ProductDetail, stock: ProductStock): StockPageProduct {
  return {
    ...stock,
    name: product.name,
    active: product.active,
    batchTracked: product.batchTracked,
    // The product screen turns a count on with its own save.
    batchesOnCount: false,
    serialTracked: product.serialTracked,
    serialFormat: product.serialFormat,
    splits: product.variantAttributes,
  };
}

/**
 * স্টক বদলান and নষ্ট বা হারানো বাদ দিন on a saved product's short form (§7.50a, `oe-edit-more`): Edit stock, the sheet
 * the Stock page opens (INV-06) -- the number held now and why it changed -- straight away for a product with one stock,
 * else after picking which design and size from a list of what each holds.
 */
export function StockChangeSheets({
  product,
  stock,
  change,
  onClose,
}: {
  product: ProductDetail;
  stock: ProductStock | undefined;
  change: StockChange | null;
  onClose: () => void;
}): React.JSX.Element | null {
  const { t } = useTranslation('shop');
  const linesOf = useStockLines();
  const amount = useAmountText();
  const [picked, setPicked] = useState<StockLine | null>(null);
  if (!stock || change === null) return null;
  const shown = stockPageOf(product, stock);
  const lines = linesOf(shown);
  const line = lines.length === 1 ? (lines[0] ?? null) : picked;
  const close = () => {
    setPicked(null);
    onClose();
  };
  return (
    <>
      <Sheet open={line === null} title={t('oeChange')} onClose={close}>
        <div className="flex flex-col divide-y divide-line">
          {lines.map((each) => (
            <button
              key={each.variantId}
              type="button"
              className="flex min-h-12 items-center gap-3 py-2.5 text-left text-[15px]"
              onClick={() => {
                setPicked(each);
              }}
            >
              <span className="flex-1">{each.name}</span>
              <span className="num text-[14px] text-fg-muted">
                {amount(each.onHand, stock.stockUnit)}
              </span>
              <span className="text-fg-muted">
                <Icon name="right" size={16} />
              </span>
            </button>
          ))}
        </div>
      </Sheet>
      <EditStockSheet
        product={line ? shown : null}
        line={line}
        reason={change.reason ?? undefined}
        onClose={close}
      />
    </>
  );
}

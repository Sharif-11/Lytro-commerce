import { useState } from 'react';
import { useLimitSpent } from '@/api/over-quota';
import { useDuplicateProduct } from '@/api/products';
import {
  balanceAfterShort,
  creditsFellShort,
  limitSheetOf,
  ownerOnly,
  ownerOnlyLimit,
  trialLimitOf,
} from '@/lib/over-limit';
import type { ProductDetail } from '@/types/product';
import { ProductLimitSheet, type ProductAsk } from './over-limit-sheet';

/**
 * OQ-P3 (a duplicate counts as adding): a copy made from the product's page, asking with the same sheet past the
 * plan's products; its yes makes the copy with the credits the sheet showed.
 */
export function useAskingCopy(
  productId: string,
  onCopied: (made: ProductDetail) => void,
  onFailed: (error: unknown) => void,
): { copy: () => void; busy: boolean; sheet: React.JSX.Element | null } {
  const duplicate = useDuplicateProduct(productId);
  const spent = useLimitSpent();
  const [ask, setAsk] = useState<ProductAsk | null>(null);
  const [failure, setFailure] = useState<unknown>(null);
  const run = (yes?: { credits: number }): void => {
    duplicate.mutate(yes ? { overLimit: yes } : {}, {
      onSuccess: (made) => {
        if (yes) spent();
        setAsk(null);
        onCopied(made);
      },
      onError: (error) => {
        const figures = limitSheetOf(error);
        const trial = trialLimitOf(error);
        if (trial) {
          // The owner, 2026-12-25: a trial takes a plan, no credits.
          setAsk({ kind: 'trial', trial });
        } else if (figures?.kind === 'product') {
          setFailure(null);
          setAsk({ kind: 'new', figures });
        } else if (ownerOnly(error)) {
          // A copy is a new product: past the products unless the refusal says it is the storage.
          const said = ownerOnlyLimit(error);
          setAsk({
            kind: 'staff',
            products: said?.limit !== 'storage',
            limit: said?.products ?? null,
          });
        } else if (yes && creditsFellShort(error)) {
          const balance = balanceAfterShort(error);
          setAsk((open) =>
            open && (open.kind === 'new' || open.kind === 'edit') && balance !== null
              ? { ...open, figures: { ...open.figures, balance } }
              : open,
          );
        } else if (yes) {
          setFailure(error);
        } else {
          onFailed(error);
        }
      },
    });
  };
  return {
    copy: () => {
      run();
    },
    busy: duplicate.isPending,
    sheet: ask ? (
      <ProductLimitSheet
        ask={ask}
        busy={duplicate.isPending}
        failure={failure}
        onYes={(credits) => {
          run({ credits });
        }}
        onClose={() => {
          setAsk(null);
        }}
      />
    ) : null,
  };
}

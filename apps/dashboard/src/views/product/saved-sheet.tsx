import { useTranslation } from 'react-i18next';
import { Icon } from '@/components/icon';
import { InstallRow } from '@/components/install-row';
import { ProductShareBody } from '@/components/product-share/product-share';
import { Button } from '@/components/ui/button';
import { Sheet } from '@/components/ui/sheet';
import { useShell } from '@/shell/shell-context';
import type { ProductDetail } from '@/types/product';

/**
 * After a new product's first save (the owner, 2026-11-25: "after saving a product we want the seller share the
 * product"; the sketch's `pq-saved`): the product's share sheet body, the same one the products list and the product's
 * page open (§7.4c), under "Product saved", then Add another product or Go to the product. After the shop's first
 * product (`oe-saved`; ONBOARDING-FLOW-DESIGN §7.2) the app's install push comes first, right under the product: orders
 * reaching the seller is the point. Editing a saved product shows no sheet.
 */
export function SavedSheet({
  product,
  first,
  onAnother,
  onProduct,
  onClose,
}: {
  product: ProductDetail | null;
  /** The shop's first product: the install push shows. */
  first: boolean;
  onAnother: () => void;
  onProduct: () => void;
  onClose: () => void;
}): React.JSX.Element {
  const { t } = useTranslation('shop');
  const { slug, tenant } = useShell();
  return (
    <Sheet
      open={product !== null}
      title={t('qsTitle')}
      onClose={onClose}
      footer={
        <div className="flex flex-col gap-2">
          <Button wide tone="outline" onClick={onAnother}>
            <Icon name="plus" />
            {t('qsAnother')}
          </Button>
          <Button wide tone="ghost" onClick={onProduct}>
            {t('qsToProduct')}
          </Button>
        </div>
      }
    >
      {product ? (
        <ProductShareBody
          product={product}
          afterProduct={
            first ? (
              <InstallRow
                shopName={tenant.shopName}
                slug={slug}
                push={{ title: t('oePushTitle'), why: t('oePushWhy') }}
              />
            ) : undefined
          }
        />
      ) : null}
    </Sheet>
  );
}

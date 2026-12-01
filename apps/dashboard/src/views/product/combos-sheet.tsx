import { Link } from '@tanstack/react-router';
import { useTranslation } from 'react-i18next';
import { Icon } from '@/components/icon';
import { RowList, rowClass } from '@/components/ui/list-row';
import { Sheet } from '@/components/ui/sheet';
import { useShell } from '@/shell/shell-context';
import type { InCombo } from './in-combos';

/**
 * The combos a product is a part of (CMB-08; TENANT-DASHBOARD-DESIGN §7.50a's যে কম্বোতে আছে, §7.50b's কম্বোতে আছে): each
 * a row opening its own page, where the combo's parts are changed.
 */
export function CombosSheet({
  open,
  combos,
  onClose,
}: {
  open: boolean;
  combos: readonly InCombo[];
  onClose: () => void;
}): React.JSX.Element {
  const { t } = useTranslation('shop');
  const { slug } = useShell();
  return (
    <Sheet open={open} title={t('ppInCombos')} onClose={onClose}>
      <RowList>
        {combos.map((combo) => (
          <Link
            key={combo.id}
            to="/$shop/products/$productId"
            params={{ shop: slug, productId: combo.id }}
            className={rowClass}
            onClick={onClose}
          >
            <span className="grid size-10 flex-none place-items-center rounded-[10px] bg-neutral-100 text-fg-muted">
              <Icon name="layers" />
            </span>
            <span className="min-w-0 flex-1 text-[16px] font-medium">{combo.name}</span>
            <Icon name="right" />
          </Link>
        ))}
      </RowList>
    </Sheet>
  );
}

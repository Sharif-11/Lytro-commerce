import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import type { CreatedShop } from '@/types/created-shops';

/** The sketch's `.cs-kv`: a label 140 px wide, then its value. */
export function KeyValue({
  label,
  children,
}: {
  label: string;
  children: ReactNode;
}): React.JSX.Element {
  return (
    <div className="mb-1.5 flex gap-3 text-[14px]">
      <span className="flex-[0_0_140px] text-fg-muted">{label}</span>
      <span>{children}</span>
    </div>
  );
}

/** "Orders paused · hidden from search", as far as each still holds. */
export function SafeguardsText({
  shop,
}: {
  shop: Pick<CreatedShop, 'ordersPaused' | 'hiddenFromSearch'>;
}): React.JSX.Element {
  const { t } = useTranslation();
  const held = [
    ...(shop.ordersPaused ? [t('cs.pausedShort')] : []),
    ...(shop.hiddenFromSearch ? [t('cs.hiddenShort')] : []),
  ];
  return <>{held.length > 0 ? held.join(' · ') : t('cs.noSafeguards')}</>;
}

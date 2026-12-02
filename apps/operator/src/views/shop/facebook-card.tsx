import { useTranslation } from 'react-i18next';
import { useShopMetaConnection } from '@/api/meta';
import { ConsoleCard, SectionTitle } from '@/components/ui/console-page';

/**
 * FACEBOOK-CONNECT-PLAN FC-41 (sketch `fcc-shop`): the shop's Facebook connection, read-only -- the page, when it was
 * connected, the Pixel and catalogue, and the key's status. Support explains; it never acts in the seller's Facebook,
 * and only the seller disconnects. Nothing shows for a shop with no connection.
 */
export function FacebookCard({ shopId }: { shopId: string }): React.JSX.Element | null {
  const { t } = useTranslation();
  const meta = useShopMetaConnection(shopId);
  const connection = meta.data?.connection ?? null;
  if (!connection) return null;
  const facts: [string, string][] = [
    [t('shopFacebook.page'), connection.pageName ?? connection.pageId ?? '—'],
    [t('shopFacebook.connectedAt'), connection.connectedAt?.slice(0, 10) ?? '—'],
    [t('shopFacebook.pixel'), connection.pixelId ?? '—'],
    [t('shopFacebook.catalogue'), connection.catalogId ?? '—'],
    [t('shopFacebook.status'), t(`shopFacebook.st.${connection.status}`)],
    [t('shopFacebook.checked'), connection.lastCheckedAt?.slice(0, 10) ?? '—'],
  ];
  return (
    <ConsoleCard>
      <SectionTitle>{t('shopFacebook.title')}</SectionTitle>
      <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-[14px]">
        {facts.map(([label, value]) => (
          <div key={label} className="contents">
            <dt className="text-fg-muted">{label}</dt>
            <dd className="min-w-0 truncate font-mono text-[13px]">{value}</dd>
          </div>
        ))}
      </dl>
      <p className="mt-3 text-[13px] text-fg-muted">{t('shopFacebook.readOnly')}</p>
    </ConsoleCard>
  );
}

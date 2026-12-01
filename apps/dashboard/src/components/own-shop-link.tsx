import { useTranslation } from 'react-i18next';
import { withShareTag } from '@lytronix/validators';
import { useMarkLinkShared } from '@/api/home';
import { Icon } from '@/components/icon';
import { InstallRow } from '@/components/install-row';
import { Button } from '@/components/ui/button';
import { buttonClass } from '@/components/ui/classes';
import { Card } from '@/components/ui/card';
import { useCopyToClipboard } from '@/hooks/use-copy-to-clipboard';
import { useShopAddress } from '@/hooks/use-shop-address';
import { useShopPreview } from '@/hooks/use-shop-preview';
import { useShell } from '@/shell/shell-context';

/**
 * The shop's link in bold (ONBOARDING-FLOW-DESIGN §7.2, the sketch's `oe-first` and `oe-home`): the address, কপি and
 * শপটা দেখুন, then, right after শপটা দেখুন and inside the card, the app's install row (the owner, 2026-11-30). It heads
 * the first landing (the product form) and Home, where it replaces the old link card. A copy counts as the link shared
 * (SUP-01's tick); the install row is the owner's, as it was on Home.
 */
export function OwnShopLinkCard({ id }: { id?: string }): React.JSX.Element {
  const { t } = useTranslation('home');
  const { t: shell } = useTranslation('shell');
  const { slug, tenant, viewer, showToast } = useShell();
  const { host, url } = useShopAddress();
  const preview = useShopPreview();
  const shared = useMarkLinkShared();
  const { copy } = useCopyToClipboard();
  return (
    <Card id={id} className="flex scroll-mt-4 flex-col gap-2.5">
      <span className="text-[14px] text-fg-muted">{t('olYourShop')}</span>
      <span className="text-[19px] leading-[1.3] font-bold break-all text-fg">{host}</span>
      <div className="flex flex-wrap gap-2">
        <Button
          tone="outline"
          size="sm"
          onClick={() => {
            // VISIT-COUNTER-PLAN §5: a copied link carries Lytro's copy tag.
            void copy(withShareTag(url, 'copy')).then((ok) => {
              if (!ok) return;
              showToast(shell('copied'));
              shared.mutate();
            });
          }}
        >
          {shell('copy')}
        </Button>
        <a
          href={preview.href}
          target="_blank"
          rel="noopener noreferrer"
          className={`${buttonClass('primary', 'sm')} no-underline`}
        >
          <Icon name="shop" />
          {t('olSee')}
        </a>
      </div>
      {viewer.isOwner ? <InstallRow shopName={tenant.shopName} slug={slug} /> : null}
    </Card>
  );
}

import { useTranslation } from 'react-i18next';
import { formatTaka } from '@lytronix/ui';
import type { FacebookImportOverLimit } from '@lytronix/validators';
import { useAddonOffers } from '@/api/addons';
import { ErrorBanner } from '@/components/error-banner';
import { AskOwnerSheet, LimitSheet, Unlocking, type LimitAddon } from '@/components/over-limit';
import { credits } from '@/lib/money';
import { creditsFellShort, ownerOnly, takaOfCredits } from '@/lib/over-limit';
import { productsAddonOf, storageAddonOf, storageAddonWords } from '@/views/usage/over-quota-words';

// OVER-QUOTA-ORDERS-DESIGN OQ-P3, §4 (the sketch's `oq-import`, `oq-import-low`): the Facebook import past the plan
// reaches the same sheet as every way of adding a product -- the total first: the posts past the plan's products ("5টা
// প্রোডাক্ট") and their photos past the storage, one total, the repeat line, how it is taken, the three ways and the
// add-ons that apply. The yes starts the import; each product is charged as it is made, never past that total.

export function ImportLimitSheet({
  total,
  busy,
  failure,
  onYes,
  onClose,
}: {
  total: FacebookImportOverLimit;
  busy: boolean;
  /** The last yes's refusal; staff who may not spend the credits are told to ask the owner. */
  failure: unknown;
  onYes: (credits: number) => void;
  onClose: () => void;
}): React.JSX.Element {
  const { t, i18n } = useTranslation('shop');
  const offers = useAddonOffers({ enabled: true });
  const title =
    total.limit !== null
      ? t('oq.pFull', { count: total.limit })
      : t('oq.sFull', { mb: (total.limitMb ?? 0).toLocaleString('en-US') });
  if (failure && ownerOnly(failure)) {
    return <AskOwnerSheet title={title} body={t('oq.pAskOwner')} onClose={onClose} />;
  }
  const words = (count: number) => credits(takaOfCredits(count), i18n.language);
  const rows = [
    ...(total.products > 0
      ? [{ label: t('oq.iProducts', { count: total.products }), count: total.product }]
      : []),
    ...(total.storageMb > 0
      ? [{ label: t('oq.pPhotos', { mb: total.storageMb }), count: total.storage }]
      : []),
    { label: t('oq.pTotal'), count: total.total, total: true },
  ];
  const short = Math.max(0, total.total - total.balance);
  const addons: LimitAddon[] = [];
  const productsAddon = total.products > 0 ? productsAddonOf(offers.data ?? []) : undefined;
  if (productsAddon) {
    addons.push({
      ask: t('oq.pManyAsk'),
      label: t('oq.pManyAddon', {
        n: (productsAddon.addon.unitSize ?? 0).toLocaleString('en-US'),
        price: formatTaka(productsAddon.addon.price),
      }),
      buy: productsAddon.addon.key,
    });
  }
  const storageAddon = total.storageMb > 0 ? storageAddonOf(offers.data ?? []) : undefined;
  if (storageAddon) {
    addons.push({
      ask: t('oq.sManyAsk'),
      label: t('oq.sAddon', storageAddonWords(storageAddon)),
      buy: storageAddon.addon.key,
    });
  }
  return (
    <LimitSheet
      title={title}
      rows={rows}
      balance={total.balance}
      repeat
      note={t('oq.iEach')}
      shortLine={short > 0 ? t('oq.pShort', { credits: words(short) }) : null}
      use={<Unlocking>{t('oq.iStart', { credits: words(total.total) })}</Unlocking>}
      onUse={() => {
        onYes(total.total);
      }}
      busy={busy}
      addons={addons}
      failure={failure && !creditsFellShort(failure) ? <ErrorBanner error={failure} /> : null}
      onClose={onClose}
    />
  );
}

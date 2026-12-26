import { useTranslation } from 'react-i18next';
import { formatTaka } from '@lytronix/ui';
import { useAddonOffers } from '@/api/addons';
import { ErrorBanner } from '@/components/error-banner';
import {
  AskOwnerSheet,
  LimitSheet,
  TrialLimitSheet,
  Unlocking,
  type LimitAddon,
} from '@/components/over-limit';
import { credits } from '@/lib/money';
import {
  creditsFellShort,
  sheetShortBy,
  takaOfCredits,
  type LimitSheet as Figures,
  type TrialLimit,
} from '@/lib/over-limit';
import { productsAddonOf, storageAddonOf, storageAddonWords } from '@/views/usage/over-quota-words';

// OVER-QUOTA-ORDERS-DESIGN OQ-P1, OQ-P6, OQ-P8, OQ-P9 (the sketch's `oq-p-*`): a product saved past the plan's products,
// or with photos past its storage, is never refused -- one sheet at Save lists what applies, the product (250 credits)
// and its photos' MB (50 a MB), one total, one button, the repeat line, upgrade, top up and the add-ons that apply.
// Editing a product's photos past the storage: the storage line alone. What was typed stays on the form under it.

/** What the form asks the sheet about: a new product (a copy too), an edit's new photos, or a trial past its limit. */
export type ProductAsk =
  | { kind: 'new' | 'edit'; figures: Extract<Figures, { kind: 'product' }> }
  | { kind: 'trial'; trial: TrialLimit }
  | {
      kind: 'staff';
      products: boolean;
      /** The plan's products, as the sheet's title names them (`oq-p-staff`); null when unknown. */
      limit?: number | null;
    };

export function ProductLimitSheet({
  ask,
  busy,
  failure,
  onYes,
  onClose,
}: {
  ask: ProductAsk;
  busy: boolean;
  /** The last yes's refusal, unless it was credits falling short (the sheet then says so itself). */
  failure: unknown;
  onYes: (credits: number) => void;
  onClose: () => void;
}): React.JSX.Element {
  const { t, i18n } = useTranslation('shop');
  const offers = useAddonOffers({ enabled: ask.kind === 'new' || ask.kind === 'edit' });
  if (ask.kind === 'trial') return <TrialLimitSheet trial={ask.trial} onClose={onClose} />;
  if (ask.kind === 'staff') {
    return (
      <AskOwnerSheet
        title={
          ask.products
            ? typeof ask.limit === 'number'
              ? t('oq.pFull', { count: ask.limit })
              : t('oq.pFullAny')
            : t('oq.sFullAny')
        }
        body={ask.products ? t('oq.pAskOwner') : t('oq.sAskOwner')}
        onClose={onClose}
      />
    );
  }
  const figures = ask.figures;
  const product = figures.products !== null;
  const words = (count: number) => credits(takaOfCredits(count), i18n.language);
  const rows = [
    ...(product ? [{ label: t('oq.pProduct'), count: figures.product }] : []),
    ...(figures.storageMb > 0
      ? [{ label: t('oq.pPhotos', { mb: figures.storageMb }), count: figures.storage }]
      : []),
    { label: t('oq.pTotal'), count: figures.total, total: true },
  ];
  const short = sheetShortBy(figures);
  const addons: LimitAddon[] = [];
  const productsAddon = product ? productsAddonOf(offers.data ?? []) : undefined;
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
  const storageAddon = figures.storageMb > 0 ? storageAddonOf(offers.data ?? []) : undefined;
  if (storageAddon) {
    addons.push({
      ask: t('oq.sManyAsk'),
      label: t('oq.sAddon', storageAddonWords(storageAddon)),
      buy: storageAddon.addon.key,
    });
  }
  const adding = ask.kind === 'new';
  return (
    <LimitSheet
      title={
        product
          ? t('oq.pFull', { count: figures.products ?? 0 })
          : t('oq.sFull', { mb: (figures.limitMb ?? 0).toLocaleString('en-US') })
      }
      rows={rows}
      balance={figures.balance}
      repeat
      shortLine={
        short > 0
          ? adding
            ? t('oq.pShort', { credits: words(short) })
            : t('oq.eShort', { credits: words(short) })
          : null
      }
      use={
        <Unlocking>
          {adding
            ? t('oq.pAdd', { credits: words(figures.total) })
            : t('oq.eSave', { credits: words(figures.total) })}
        </Unlocking>
      }
      onUse={() => {
        onYes(figures.total);
      }}
      busy={busy}
      addons={addons}
      failure={failure && !creditsFellShort(failure) ? <ErrorBanner error={failure} /> : null}
      onClose={onClose}
    />
  );
}

import { useEffect, useRef, useState } from 'react';
import { useRouterState } from '@tanstack/react-router';
import { useTranslation } from 'react-i18next';
import { useAddonOffers } from '@/api/addons';
import { useLimitSpent, useOverQuota, useSetOverQuota } from '@/api/over-quota';
import {
  AskOnceSwitch,
  AskOwnerSheet,
  LimitSheet,
  TrialLimitSheet,
  Unlocking,
} from '@/components/over-limit';
import { credits } from '@/lib/money';
import { sheetShortBy, takaOfCredits, type TrialLimit } from '@/lib/over-limit';
import { registerStorageAsk, type StorageAnswer, type StorageQuestion } from '@/lib/storage-ask';
import { storageAddonOf, storageAddonWords } from '@/views/usage/over-quota-words';

// OVER-QUOTA-ORDERS-DESIGN OQ-S4 (the sketch's `oq-s-upload`, `oq-s-low`): outside the product form, an upload past the
// plan's storage asks once -- its MB and credits, the repeat line, the three ways, the +1,024 MB add-on and the switch
// that pays without asking from then on (off by default). Inside the product form the Save asks instead (OQ-P8).

/** The shell's sheet for every upload past the storage outside a product; it answers MediaUpload's question. */
export function StorageAskSheet(): React.JSX.Element | null {
  const { t, i18n } = useTranslation('shop');
  const [open, setOpen] = useState<StorageQuestion | null>(null);
  const [owner, setOwner] = useState(false);
  const [trial, setTrial] = useState<TrialLimit | null>(null);
  const answer = useRef<((value: StorageAnswer) => void) | null>(null);
  const summary = useOverQuota({ enabled: open !== null });
  const settings = useSetOverQuota();
  const offers = useAddonOffers({ enabled: open !== null });
  // Read once the paid upload went through (the sheet itself has closed by then).
  const spent = useRef(useLimitSpent());
  const path = useRouterState({ select: (state) => state.location.pathname });

  const settle = (value: StorageAnswer): void => {
    answer.current?.(value);
    answer.current = null;
    setOpen(null);
  };

  useEffect(() => {
    registerStorageAsk({
      ask: (question) =>
        new Promise<StorageAnswer>((resolve) => {
          answer.current?.(null);
          answer.current = resolve;
          setOpen(question);
        }),
      tellOwner: () => {
        setOwner(true);
      },
      paid: () => {
        spent.current();
      },
      trial: (limit) => {
        setTrial(limit);
      },
    });
    return () => {
      registerStorageAsk(null);
      answer.current?.(null);
    };
  }, []);

  // Upgrade and top up lead to other pages: the question closes with them, the file not sent.
  const at = useRef(path);
  useEffect(() => {
    if (at.current === path) return;
    at.current = path;
    answer.current?.(null);
    answer.current = null;
    setOpen(null);
    setOwner(false);
    setTrial(null);
  }, [path]);

  if (trial) {
    return (
      <TrialLimitSheet
        trial={trial}
        onClose={() => {
          setTrial(null);
        }}
      />
    );
  }
  if (owner) {
    return (
      <AskOwnerSheet
        title={t('oq.sFullAny')}
        body={t('oq.sAskOwner')}
        onClose={() => {
          setOwner(false);
        }}
      />
    );
  }
  if (!open) return null;
  const figures = open.figures;
  const words = (count: number) => credits(takaOfCredits(count), i18n.language);
  const short = sheetShortBy(figures);
  const addon = storageAddonOf(offers.data ?? []);
  return (
    <LimitSheet
      title={t('oq.sFull', { mb: (figures.limitMb ?? 0).toLocaleString('en-US') })}
      rows={[
        {
          label: open.video
            ? t('oq.sVideo', { mb: figures.mb })
            : t('oq.sPhoto', { mb: figures.mb }),
          count: figures.total,
        },
      ]}
      balance={figures.balance}
      repeat
      shortLine={short > 0 ? t('oq.sShort', { credits: words(short) }) : null}
      use={<Unlocking>{t('oq.sGo', { credits: words(figures.total) })}</Unlocking>}
      onUse={() => {
        settle({ credits: figures.total });
      }}
      busy={false}
      addons={
        addon
          ? [
              {
                ask: t('oq.sManyAsk'),
                label: t('oq.sAddon', storageAddonWords(addon)),
                buy: addon.addon.key,
              },
            ]
          : []
      }
      after={
        <AskOnceSwitch
          checked={summary.data?.autoPayStorage ?? false}
          disabled={!summary.data?.canPay || settings.isPending}
          onChange={(next) => {
            settings.mutate({ autoPayStorage: next });
          }}
        />
      }
      onClose={() => {
        settle(null);
      }}
    />
  );
}

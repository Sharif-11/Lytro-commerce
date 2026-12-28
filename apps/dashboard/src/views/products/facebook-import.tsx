import { useEffect, useState } from 'react';
import { Link, useNavigate } from '@tanstack/react-router';
import { Trans, useTranslation } from 'react-i18next';
import {
  FACEBOOK_IMPORT_DEFAULT_PERIOD,
  FACEBOOK_IMPORT_PERIODS,
  type FacebookDraftView,
  type FacebookImportPageView,
  type FacebookImportPeriod,
  type FacebookImportRunView,
} from '@lytronix/validators';
import {
  useBringInFacebookPost,
  useContinueFacebookImport,
  useFacebookDrafts,
  useFacebookImport,
  useFacebookImportEstimate,
  useFacebookImportRun,
  useFacebookProductMarks,
  useFacebookSkipped,
  useFacebookUndoPreview,
  usePriceFacebookDraft,
  useStartFacebookImport,
  useUndoFacebookImport,
} from '@/api/facebook-import';
import { ErrorBanner } from '@/components/error-banner';
import { Icon } from '@/components/icon';
import { ActionBar } from '@/components/ui/action-bar';
import { Banner } from '@/components/ui/banner';
import { Button } from '@/components/ui/button';
import { buttonClass } from '@/components/ui/classes';
import { Card } from '@/components/ui/card';
import { Chip, ChipRow } from '@/components/ui/chips';
import { EmptyState } from '@/components/ui/empty-state';
import { Field } from '@/components/ui/field';
import { Sheet } from '@/components/ui/sheet';
import { StatusTag } from '@/components/ui/status-tag';
import { Switch } from '@/components/ui/switch';
import { useCopyToClipboard } from '@/hooks/use-copy-to-clipboard';
import { useShopAddress } from '@/hooks/use-shop-address';
import { formatDayMonth } from '@/lib/dates';
import { creditsNow, signedTaka } from '@/lib/money';
import {
  balanceAfterShort,
  creditsFellShort,
  limitSheetOf,
  ownerOnly,
  ownerOnlyLimit,
  trialLimitOf,
} from '@/lib/over-limit';
import { useLimitSpent } from '@/api/over-quota';
import { useShell } from '@/shell/shell-context';
import { ShellPage } from '@/shell/shell-page';
import { ProductLimitSheet, type ProductAsk } from '@/views/product/over-limit-sheet';
import { ImportLimitSheet } from './import-limit-sheet';

// FACEBOOK-CONNECT-PLAN FC-20 to FC-37, FC-62 to FC-67 (sketch `fc-import-start`, `fc-import-start-trial`,
// `fc-importing`, `fc-import-topup`, `fc-storage-full`, `fc-import-summary`, `fc-price`, `fc-price-two`,
// `fc-price-photo`, `fc-skipped`, `fc-undo`, `fc-undone`, `fc-product-ai`): bringing products from the seller's own
// Facebook page, read by the AI where the plan and balance allow.

const MB = 1024 * 1024;
const PERIOD_LABEL: Record<FacebookImportPeriod, string> = {
  30: 'fiPeriod30',
  90: 'fiPeriod90',
  365: 'fiPeriod365',
};

/** FC-37: the seller-only "AI-এর সাজেশন" mark on a field the AI filled. */
export function AiMark(): React.JSX.Element {
  const { t } = useTranslation('menu');
  return (
    <span className="inline-flex h-5 items-center gap-[3px] rounded-full bg-[#efe9ff] px-[7px] align-middle text-[11px] font-bold whitespace-nowrap text-[#5b21b6]">
      <Icon name="sparkle" size={11} />
      {t('fiAiMark')}
    </span>
  );
}

/**
 * FC-20 (sketch `fc-import-start`, `fc-import-start-trial`): how far back, auto-publish, the estimate, then Start.
 * OQ-P3 (sketch `oq-import`): posts past the plan's products or storage make Start ask with the one sheet, the total
 * first; its yes starts the import.
 */
export function FacebookImportStartSheet({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}): React.JSX.Element {
  const { t } = useTranslation('menu');
  const navigate = useNavigate();
  const { slug } = useShell();
  const page = useFacebookImport(open);
  const [period, setPeriod] = useState<FacebookImportPeriod>(FACEBOOK_IMPORT_DEFAULT_PERIOD);
  const [auto, setAuto] = useState(true);
  const estimate = useFacebookImportEstimate(period, open);
  const start = useStartFacebookImport();
  const spent = useLimitSpent();
  const [asking, setAsking] = useState(false);
  const [failure, setFailure] = useState<unknown>(null);
  const ai = page.data?.ai;
  const trial = ai?.trialPosts !== null && ai?.trialPosts !== undefined;
  const found = estimate.data;
  const total = found?.overLimit ?? null;
  const go = (yes?: { credits: number }): void => {
    start.mutate(
      { periodDays: period, autoPublish: auto, ...(yes ? { overLimit: yes } : {}) },
      {
        onSuccess: () => {
          if (yes) spent();
          setAsking(false);
          onClose();
          void navigate({ to: '/$shop/products', params: { shop: slug } });
        },
        onError: (error) => {
          if (yes) setFailure(error);
        },
      },
    );
  };
  if (open && asking && total) {
    return (
      <ImportLimitSheet
        total={total}
        busy={start.isPending}
        failure={failure}
        onYes={(credits) => {
          go({ credits });
        }}
        onClose={() => {
          setAsking(false);
          setFailure(null);
          start.reset();
        }}
      />
    );
  }
  return (
    <Sheet
      open={open}
      title={t('fiStartTitle')}
      onClose={onClose}
      footer={
        <Button
          wide
          busy={start.isPending}
          onClick={() => {
            if (total && !trial) {
              setFailure(null);
              setAsking(true);
            } else go();
          }}
        >
          {t('fiStart')}
        </Button>
      }
    >
      <div className="flex flex-col gap-4">
        {start.error ? <ErrorBanner error={start.error} /> : null}
        <div className="flex items-center gap-3">
          <span className="grid size-8 flex-none place-items-center rounded-full bg-primary text-[14px] font-bold text-white">
            {(page.data?.pageName ?? 'f').trim().charAt(0).toUpperCase()}
          </span>
          <span className="flex min-w-0 flex-1 flex-col gap-0.5">
            <b className="truncate text-[17px]">{page.data?.pageName ?? t('fcPageFallback')}</b>
            <span className="text-[13px] text-neutral-700">{t('fiOnlyMedia')}</span>
          </span>
        </div>
        <div className="flex flex-col gap-2">
          <b className="text-[15px]">{t('fiHowFar')}</b>
          <ChipRow role="group">
            {FACEBOOK_IMPORT_PERIODS.map((days) => (
              <Chip
                key={days}
                on={period === days}
                onClick={() => {
                  setPeriod(days);
                }}
              >
                {t(PERIOD_LABEL[days])}
              </Chip>
            ))}
          </ChipRow>
        </div>
        <div className="flex items-center gap-3 border-y border-line py-2.5">
          <span className="flex min-w-0 flex-1 flex-col gap-0.5">
            <span className="text-[15px] font-medium">{t('fiAuto')}</span>
            <span className="text-[14px] text-fg-muted">{t('fiAutoHelp')}</span>
          </span>
          <Switch checked={auto} onChange={setAuto} label={t('fiAuto')} />
        </div>
        {ai ? (
          <div className="flex items-start gap-2.5 rounded-[10px] border border-[#e4dafc] bg-[#f5f1ff] px-3 py-2.5">
            <span className="mt-0.5 flex-none text-[#5b21b6]">
              <Icon name="sparkle" size={18} />
            </span>
            {trial ? (
              <span className="flex flex-col gap-0.5">
                <b>{t('fiTrialHead', { count: ai.trialPostsLeft ?? 0 })}</b>
                <span className="text-[13px] text-neutral-700">{t('fiTrialBody')}</span>
              </span>
            ) : (
              <span className="flex flex-col gap-0.5">
                <b>
                  {t('fiAiHead', {
                    count: found?.aiPosts ?? 0,
                    amount: creditsNow(found?.spend.totalBdt ?? '0'),
                  })}
                </b>
                <span className="text-[13px] text-neutral-700">
                  {ai.payAsYouGo
                    ? t('fiAiPayg', { price: creditsNow(ai.priceBdt) })
                    : found && Number(found.spend.fromBalanceBdt) > 0
                      ? t('fiAiPartFree', {
                          free: creditsNow(ai.freeLeftBdt),
                          amount: creditsNow(found.spend.fromBalanceBdt),
                          price: creditsNow(ai.priceBdt),
                        })
                      : t('fiAiFree', {
                          free: creditsNow(ai.freeLeftBdt),
                          price: creditsNow(ai.priceBdt),
                        })}
                </span>
                {found && found.leftOut > 0 ? (
                  <span className="text-[13px] text-neutral-700">
                    {t('fiLeftOutFree', { count: found.leftOut })}
                  </span>
                ) : null}
              </span>
            )}
          </div>
        ) : null}
        <div className="flex items-start gap-2.5 rounded-[10px] bg-neutral-50 px-3 py-2.5">
          <Icon name="info" size={18} />
          <span className="flex flex-col">
            <b>
              {found
                ? t('fiEstimate', {
                    count: found.posts,
                    mb: Math.max(1, Math.round(found.storageBytes / MB)),
                  })
                : t('fiEstimating')}
            </b>
            {found?.storageLeftBytes !== null && found?.storageLeftBytes !== undefined ? (
              <span className="text-[13px] text-neutral-700">
                {t('fiStorageLeft', { mb: Math.round(found.storageLeftBytes / MB) })}
              </span>
            ) : null}
          </span>
        </div>
        {estimate.error ? <ErrorBanner error={estimate.error} /> : null}
        <p className="text-[14px] text-fg-muted">{t('fiHint')}</p>
      </div>
    </Sheet>
  );
}

/**
 * FC-21, FC-26, FC-32, FC-64 (sketch `fc-importing`, `fc-import-topup`, `fc-storage-full`, `fc-import-summary`): the
 * import's card on Products -- reading, paused for a top-up, stopped for storage, or done with its summary.
 */
export function FacebookImportCard({
  openRunId = null,
}: {
  openRunId?: string | null;
}): React.JSX.Element | null {
  const page = useFacebookImport();
  const asked = useFacebookImportRun(openRunId);
  const [summary, setSummary] = useState(false);
  const run = page.data?.current ?? null;
  // FC-67: the balance list's line opens its import's summary, once.
  const [opened, setOpened] = useState(false);
  useEffect(() => {
    if (asked.data && !opened) {
      setOpened(true);
      setSummary(true);
    }
  }, [asked.data, opened]);
  const shown = asked.data && summary ? asked.data : run;
  const seenKey = run ? `fi-seen-${run.id}` : null;
  useEffect(() => {
    if (!run || run.status !== 'done' || !seenKey) return;
    try {
      if (window.localStorage.getItem(seenKey) === null) {
        window.localStorage.setItem(seenKey, '1');
        setSummary(true);
      }
    } catch {
      // A browser that keeps nothing shows the summary from the card's button instead.
    }
  }, [run, seenKey]);
  if (!page.data || !shown) return null;
  return (
    <>
      {run && run.status !== 'undone' ? (
        <ImportProgress
          run={run}
          page={page.data}
          onSummary={() => {
            setSummary(true);
          }}
        />
      ) : null}
      <SummarySheet
        open={summary}
        run={shown}
        onClose={() => {
          setSummary(false);
        }}
      />
    </>
  );
}

function ImportProgress({
  run,
  page,
  onSummary,
}: {
  run: FacebookImportRunView;
  page: FacebookImportPageView;
  onSummary: () => void;
}): React.JSX.Element | null {
  const { t } = useTranslation('menu');
  const { slug } = useShell();
  const go = useContinueFacebookImport();
  const waiting = run.status === 'paused';
  const full = run.status === 'stopped' && run.pausedReason === 'storage';
  const total = run.counts.read + run.counts.waiting;
  const share = total === 0 ? 0 : Math.round((run.counts.read / total) * 100);
  if (run.status === 'done') {
    if (!run.undoable) return null;
    return (
      <Card className="flex items-center gap-3">
        <Icon name="fbPage" />
        <span className="flex min-w-0 flex-1 flex-col">
          <b>{t('fiDoneHead', { count: run.counts.products })}</b>
          <span className="text-[14px] text-fg-muted">
            {t('fiDoneLine', {
              live: run.counts.live,
              drafts: run.counts.drafts,
              skipped: run.counts.skipped,
            })}
          </span>
        </span>
        <Button tone="outline" size="sm" onClick={onSummary}>
          {t('fiSeeSummary')}
        </Button>
      </Card>
    );
  }
  return (
    <>
      {full ? (
        <Banner
          tone="bad"
          action={
            <Link to="/$shop/plan" params={{ shop: slug }}>
              {t('fiStorage')}
            </Link>
          }
        >
          {t('fiStorageFull')}
        </Banner>
      ) : null}
      {go.error ? <ErrorBanner error={go.error} /> : null}
      <Card className="flex flex-col gap-3">
        <div className="flex items-start gap-2.5">
          <span
            aria-hidden="true"
            className="grid size-6 flex-none place-items-center rounded-[7px] bg-[#1877F2] text-white"
          >
            <FacebookF size={16} />
          </span>
          <span className="flex min-w-0 flex-1 flex-col gap-0.5">
            <b className="text-[15px]">
              {waiting
                ? t('fiPausedHead')
                : full
                  ? t('fiStoppedHead')
                  : t('fiReadingHead', { read: run.counts.read, total })}
            </b>
            <span className="text-[13px] text-neutral-700">
              {waiting
                ? t('fiPausedBody', { count: run.counts.waiting })
                : full
                  ? t('fiStoppedBody', { count: run.counts.waiting })
                  : t('fiReadingBody')}
            </span>
          </span>
          <span className="inline-flex h-[22px] flex-none items-center gap-[3px] rounded-full bg-[#efe9ff] px-2 text-[12px] font-bold text-[#5b21b6]">
            <Icon name="sparkle" size={12} />
            AI
          </span>
        </div>
        <div className="h-2 overflow-hidden rounded-[4px] bg-neutral-100">
          <i
            className={[
              'block h-full rounded-[4px]',
              waiting || full ? 'bg-danger' : 'bg-primary',
            ].join(' ')}
            style={{ width: `${String(share)}%` }}
          />
        </div>
        <div className="flex flex-wrap gap-x-3 gap-y-1 text-[14px] font-semibold">
          <span className="text-success">{t('fiLive', { count: run.counts.live })}</span>
          <span className="text-[#9a5b00]">{t('fiNeedPrice', { count: run.counts.drafts })}</span>
          <span className="text-neutral-700">{t('fiLeftOut', { count: run.counts.skipped })}</span>
          <span className="text-neutral-700">{progressSpend(t, run, page)}</span>
        </div>
        {waiting ? (
          <>
            <div className="flex flex-wrap gap-2">
              <Link
                to="/$shop/balance"
                params={{ shop: slug }}
                className={buttonClass('primary', 'sm')}
              >
                <Icon name="plus" size={16} />
                {t('fiTopUp')}
              </Link>
              <Button
                tone="outline"
                size="sm"
                busy={go.isPending}
                onClick={() => {
                  go.mutate({ runId: run.id, withoutAi: true });
                }}
              >
                {t('fiWithoutAi')}
              </Button>
            </div>
            <p className="text-[14px] text-neutral-700">{t('fiResumesItself')}</p>
          </>
        ) : full ? (
          <Button
            tone="outline"
            size="sm"
            busy={go.isPending}
            onClick={() => {
              go.mutate({ runId: run.id, withoutAi: false });
            }}
          >
            {t('fiAgain')}
          </Button>
        ) : null}
      </Card>
    </>
  );
}

type T = ReturnType<typeof useTranslation<'menu'>>['t'];

/** FC-62 (sketch `fc-importing`, `fc-import-topup`): "AI খরচ এ পর্যন্ত ৳২৪ (ফ্রি থেকে)". */
function progressSpend(t: T, run: FacebookImportRunView, page: FacebookImportPageView): string {
  if (page.ai.trialPosts !== null) return t('fiAiTrialLine', { count: run.spend.aiRead });
  const from = Number(run.spend.fromBalanceBdt) > 0 ? t('fiFromBalance') : t('fiFromFree');
  const amount = creditsNow(run.spend.chargedBdt);
  return run.status === 'running'
    ? t('fiAiSoFar', { amount, from })
    : t('fiAiSpent', { amount, from });
}

/** The sketch's `.fc-fbmark`'s f. */
function FacebookF({ size }: { size: number }): React.JSX.Element {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} fill="currentColor" aria-hidden="true">
      <path d="M13.6 21v-7.2h2.5l.4-3h-2.9V9c0-.9.3-1.5 1.5-1.5h1.5V4.9c-.3 0-1.2-.1-2.2-.1-2.2 0-3.7 1.3-3.7 3.8v2.2H8.2v3h2.5V21z" />
    </svg>
  );
}

/** FC-26, FC-62: "AI দিয়ে ৮৪টা · ৳৪২ খরচ (ফ্রি থেকে)". */
function spendLine(t: T, run: FacebookImportRunView, page: FacebookImportPageView): string {
  if (run.withoutAi && run.spend.aiRead === 0) return t('fiNoAi');
  const from = Number(run.spend.fromBalanceBdt) > 0 ? t('fiFromBalance') : t('fiFromFree');
  if (page.ai.trialPosts !== null) return t('fiAiTrialLine', { count: run.spend.aiRead });
  return t('fiAiLine', { count: run.spend.aiRead, amount: creditsNow(run.spend.chargedBdt), from });
}

/** FC-26 (sketch `fc-import-summary`): what the import made, then the price flow, the left-out list and the undo. */
function SummarySheet({
  open,
  run,
  onClose,
}: {
  open: boolean;
  run: FacebookImportRunView;
  onClose: () => void;
}): React.JSX.Element {
  const { t } = useTranslation('menu');
  const navigate = useNavigate();
  const { slug } = useShell();
  const page = useFacebookImport();
  const [undoing, setUndoing] = useState(false);
  const { url } = useShopAddress();
  const { copy } = useCopyToClipboard();
  const leftOut = Math.max(0, run.counts.read - run.counts.products);
  const more = Math.max(0, run.counts.live - run.liveProducts.length);
  return (
    <>
      <Sheet
        open={open && !undoing}
        title={t('fiSummaryTitle')}
        onClose={onClose}
        footer={
          <div className="flex flex-col gap-2">
            {run.counts.drafts > 0 ? (
              <Button
                wide
                onClick={() => {
                  onClose();
                  void navigate({ to: '/$shop/products/facebook/prices', params: { shop: slug } });
                }}
              >
                {t('fiGivePrices', { count: run.counts.drafts })}
              </Button>
            ) : null}
            <Button
              wide
              tone="outline"
              onClick={() => {
                if (typeof navigator.share === 'function')
                  void navigator.share({ url }).catch(() => undefined);
                else void copy(url);
              }}
            >
              <Icon name="share" size={18} />
              {t('fiShareShop')}
            </Button>
            {run.undoable ? (
              <Button
                wide
                tone="ghost"
                onClick={() => {
                  setUndoing(true);
                }}
              >
                {t('fiUndo')}
              </Button>
            ) : null}
          </div>
        }
      >
        <div className="flex flex-col">
          <p className="mb-2.5 text-[17px]">
            {t('fiSummaryRead', { read: run.counts.read })} →{' '}
            <b>{t('fiSummaryProducts', { count: run.counts.products })}</b>
          </p>
          <div className="grid grid-cols-3 gap-2">
            {(
              [
                ['bg-success-soft text-success', run.counts.live, 'fiTileLive'],
                ['bg-[#fff4d6] text-[#7a4a00]', run.counts.drafts, 'fiTileDrafts'],
                ['bg-neutral-100 text-neutral-700', leftOut, 'fiTileLeftOut'],
              ] as const
            ).map(([tone, count, label]) => (
              <div key={label} className={`flex flex-col gap-0.5 rounded-[10px] p-2.5 ${tone}`}>
                <b className="num text-[22px]">{count}</b>
                <span className="text-[13px]">{t(label)}</span>
              </div>
            ))}
          </div>
          {page.data ? (
            <div className="mt-2.5 flex items-start gap-2.5 rounded-[10px] border border-[#e4dafc] bg-[#f5f1ff] px-3 py-2.5">
              <span className="mt-0.5 flex-none text-[#5b21b6]">
                <Icon name="sparkle" size={16} />
              </span>
              <span className="flex flex-col gap-0.5">
                <b>{spendLine(t, run, page.data)}</b>
                <span className="text-[13px] text-neutral-700">
                  {page.data.ai.trialPosts === null
                    ? t('fiSummaryFree', {
                        free: creditsNow(page.data.ai.freeLeftBdt),
                        count: run.counts.skipped,
                      })
                    : t('fiSummaryFreeTrial', { count: run.counts.skipped })}
                </span>
              </span>
            </div>
          ) : null}
          {run.liveProducts.length > 0 ? (
            <div className="mt-3 mb-1 flex items-center gap-1.5">
              {run.liveProducts
                .slice(0, 6)
                .map((product) =>
                  product.image ? (
                    <img
                      key={product.productId}
                      src={product.image.urls.thumbnail}
                      alt=""
                      className="size-11 rounded-[8px] object-cover"
                    />
                  ) : null,
                )}
              {more > 0 ? (
                <span className="text-[13px] font-bold text-neutral-700">+{more}</span>
              ) : null}
            </div>
          ) : null}
          <div className="mt-2.5 flex items-start gap-2 rounded-[10px] bg-neutral-50 px-3 py-2.5 text-[14px] leading-normal">
            <span className="mt-[3px] flex-none">
              <Icon name="info" size={16} />
            </span>
            <span>{t('fiSummaryNote')}</span>
          </div>
          <p className="mt-2.5 text-[14px] text-fg-muted">
            {run.counts.duplicates > 0 ? `${t('fiMerged', { count: run.counts.duplicates })} ` : ''}
            <Link
              to="/$shop/products/facebook/left-out"
              params={{ shop: slug }}
              search={{ run: run.id }}
              className="font-semibold text-primary-text"
              onClick={onClose}
            >
              {t('fiSeeLeftOut')}
            </Link>
          </p>
        </div>
      </Sheet>
      <UndoSheet
        open={undoing}
        run={run}
        onClose={() => {
          setUndoing(false);
          onClose();
        }}
      />
    </>
  );
}

/** FC-28 (sketch `fc-undo`, `fc-undone`): deletes what the import made, with its photos and videos. */
function UndoSheet({
  open,
  run,
  onClose,
}: {
  open: boolean;
  run: FacebookImportRunView;
  onClose: () => void;
}): React.JSX.Element {
  const { t } = useTranslation('menu');
  const preview = useFacebookUndoPreview(open ? run.id : null);
  const undo = useUndoFacebookImport();
  const [done, setDone] = useState<string | null>(null);
  const data = preview.data;
  return (
    <Sheet
      open={open}
      title={done ? t('fiUndoneTitle') : t('fiUndoTitle')}
      onClose={() => {
        setDone(null);
        onClose();
      }}
      footer={
        done ? null : (
          <div className="flex flex-col gap-2">
            <Button
              tone="danger"
              wide
              busy={undo.isPending}
              disabled={!data}
              onClick={() => {
                undo.mutate(run.id, {
                  onSuccess: (result) => {
                    setDone(
                      [
                        t('fiUndoneBody', {
                          count: result.deleted,
                          mb: Math.round(result.bytes / MB),
                        }),
                        result.kept.length > 0
                          ? t('fiUndoneKept', {
                              count: result.kept.length,
                              names: result.kept.map((row) => row.name).join(', '),
                            })
                          : '',
                      ]
                        .filter(Boolean)
                        .join(' '),
                    );
                  },
                });
              }}
            >
              <Icon name="trash" size={18} />
              {t('fiUndoDelete', { count: data?.deleting ?? 0 })}
            </Button>
            <Button tone="outline" wide onClick={onClose}>
              {t('fiUndoKeep')}
            </Button>
          </div>
        )
      }
    >
      {undo.error ? <ErrorBanner error={undo.error} /> : null}
      {done ? (
        <p>{done}</p>
      ) : data ? (
        <div className="flex flex-col gap-3">
          <p>
            <Trans
              t={t}
              i18nKey="fiUndoLead"
              values={{
                date: formatDayMonth(run.startedAt),
                made: run.counts.products,
                count: data.deleting,
                mb: Math.round(data.bytes / MB),
              }}
              components={{ b: <b /> }}
            />
          </p>
          {data.edited > 0 ? (
            <Banner tone="warn" icon="alert">
              {t('fiUndoEdited', { count: data.edited })}
            </Banner>
          ) : null}
          <ul className="list-disc pl-5 text-[15px] [&>li+li]:mt-1.5">
            {data.keptWithOrders.length > 0 ? (
              <li>{t('fiUndoOrders', { count: data.keptWithOrders.length })}</li>
            ) : null}
            <li>{t('fiUndoPostsNew')}</li>
            {Number(run.spend.chargedBdt) > 0 ? (
              <li>{t('fiUndoNoRefund', { amount: creditsNow(run.spend.chargedBdt) })}</li>
            ) : null}
          </ul>
          <p className="text-[14px] text-fg-muted">{t('fiUndoForever')}</p>
        </div>
      ) : null}
    </Sheet>
  );
}

/** FC-27, FC-72 (sketch `fc-price`, `fc-price-two`, `fc-price-photo`): one draft at a time. */
export function FacebookPricesView(): React.JSX.Element {
  const { t } = useTranslation('menu');
  const navigate = useNavigate();
  const { slug } = useShell();
  const drafts = useFacebookDrafts();
  const price = usePriceFacebookDraft();
  const spent = useLimitSpent();
  // OQ-P1, OQ-P3: a draft past the plan asks with the product's own sheet; its yes makes it with the credits shown.
  const [ask, setAsk] = useState<{ ask: ProductAsk; yes: (credits: number) => void } | null>(null);
  const [failure, setFailure] = useState<unknown>(null);
  const [skipped, setSkipped] = useState<string[]>([]);
  const [done, setDone] = useState(0);
  const list = (drafts.data ?? []).filter((draft) => !skipped.includes(draft.postId));
  const draft = list[0];
  const all = (drafts.data?.length ?? 0) + done;
  const place = Math.min(all, done + skipped.length + 1);
  const toProducts = () => {
    void navigate({ to: '/$shop/products', params: { shop: slug } });
  };
  if (drafts.isSuccess && !draft) {
    return (
      <ShellPage>
        <Card>
          <EmptyState
            icon="check"
            action={
              <Button size="sm" onClick={toProducts}>
                {t('fiBackToProducts')}
              </Button>
            }
          >
            {t('fiNoDrafts')}
          </EmptyState>
        </Card>
      </ShellPage>
    );
  }
  return (
    <ShellPage title={draft ? t('fiPricesTitle', { place, all }) : undefined}>
      <div className="h-2 overflow-hidden rounded-[4px] bg-neutral-100">
        <i
          className="block h-full rounded-[4px] bg-primary"
          style={{ width: `${String(all === 0 ? 0 : Math.round((place / all) * 100))}%` }}
        />
      </div>
      {drafts.error ? <ErrorBanner error={drafts.error} /> : null}
      {price.error && !ask ? <ErrorBanner error={price.error} /> : null}
      {ask ? (
        <ProductLimitSheet
          ask={ask.ask}
          busy={price.isPending}
          failure={failure}
          onYes={ask.yes}
          onClose={() => {
            setAsk(null);
            setFailure(null);
            price.reset();
          }}
        />
      ) : null}
      {draft ? (
        <DraftForm
          key={draft.postId}
          draft={draft}
          busy={price.isPending}
          onSave={(amount, name) => {
            const save = (yes?: { credits: number }): void => {
              price.mutate(
                { postId: draft.postId, price: amount, name, ...(yes ? { overLimit: yes } : {}) },
                {
                  onSuccess: () => {
                    if (yes) spent();
                    setAsk(null);
                    setDone((before) => before + 1);
                  },
                  onError: (error) => {
                    const retry = (credits: number): void => {
                      save({ credits });
                    };
                    const next = draftAskOf(error, yes !== undefined, retry);
                    if (next === 'short') {
                      const balance = balanceAfterShort(error);
                      setAsk((open) =>
                        open && balance !== null ? withBalance(open, balance) : open,
                      );
                    } else if (next) {
                      setFailure(null);
                      setAsk(next);
                    } else if (yes) setFailure(error);
                  },
                },
              );
            };
            save();
          }}
          onLater={() => {
            if (list.length <= 1) toProducts();
            else setSkipped((before) => [...before, draft.postId]);
          }}
        />
      ) : null}
    </ShellPage>
  );
}

/** OQ-P1, OQ-P3: what a draft's refused price asks with -- the product's sheet, a trial's plan, the owner -- or 'short'. */
function draftAskOf(
  error: unknown,
  saidYes: boolean,
  yes: (credits: number) => void,
): { ask: ProductAsk; yes: (credits: number) => void } | 'short' | null {
  const trial = trialLimitOf(error);
  if (trial) return { ask: { kind: 'trial', trial }, yes };
  const figures = limitSheetOf(error);
  if (figures?.kind === 'product') return { ask: { kind: 'new', figures }, yes };
  if (ownerOnly(error)) {
    const said = ownerOnlyLimit(error);
    return {
      ask: { kind: 'staff', products: said?.limit !== 'storage', limit: said?.products ?? null },
      yes,
    };
  }
  return saidYes && creditsFellShort(error) ? 'short' : null;
}

/** The sheet's figures with the credits the shop holds now, after a yes the credits fell short of. */
function withBalance(
  open: { ask: ProductAsk; yes: (credits: number) => void },
  balance: number,
): { ask: ProductAsk; yes: (credits: number) => void } {
  if (open.ask.kind !== 'new' && open.ask.kind !== 'edit') return open;
  return { ...open, ask: { ...open.ask, figures: { ...open.ask.figures, balance } } };
}

const DRAFT_WHY: Record<string, string> = {
  no_price: 'fiWhyNoPrice',
  two_prices: 'fiWhyTwo',
  photo_price: 'fiWhyPhoto',
  no_name: 'fiWhyNoName',
  auto_off: 'fiWhyAutoOff',
  limit: 'fiWhyLimit',
};

function DraftForm({
  draft,
  busy,
  onSave,
  onLater,
}: {
  draft: FacebookDraftView;
  busy: boolean;
  onSave: (price: number, name: string) => void;
  onLater: () => void;
}): React.JSX.Element {
  const { t } = useTranslation('menu');
  const [name, setName] = useState(draft.name ?? '');
  const [amount, setAmount] = useState(draft.price ?? '');
  const [other, setOther] = useState(false);
  const photo = draft.reason === 'photo_price' && draft.photoPrice !== null && !other;
  const two = draft.prices.length > 1;
  const ai = (field: string) => draft.aiFields.includes(field);
  const ready = name.trim() !== '' && Number(amount) > 0;
  return (
    <>
      <Card className="mt-3 flex flex-col gap-3">
        {draft.image ? (
          <div className="flex gap-1.5">
            <span className="relative">
              <img
                src={draft.image.urls.thumbnail}
                alt=""
                className="h-[110px] w-[88px] rounded-[10px] object-cover"
              />
              {photo && draft.photoPrice !== null ? (
                <i className="absolute right-1.5 bottom-2 rounded-[6px] bg-white px-1.5 py-0.5 text-[13px] font-extrabold text-[#c00] not-italic shadow">
                  ৳{Number(draft.photoPrice)}
                </i>
              ) : null}
            </span>
          </div>
        ) : null}
        {ai('designs') && draft.designs.length > 1 ? (
          <p className="flex flex-wrap items-center gap-1.5 text-[13px] text-neutral-700">
            {t('fiDesignsAi', { names: draft.designs.join(', ') })}
            <AiMark />
          </p>
        ) : null}
        <div className="flex flex-col gap-1 rounded-[10px] bg-neutral-50 px-3 py-2.5 text-[14px] leading-[1.55]">
          <span className="whitespace-pre-line">“{draft.message}”</span>
          {draft.permalink ? (
            <span className="text-[12px] text-neutral-700">
              <a
                className="underline"
                href={draft.permalink}
                target="_blank"
                rel="noopener noreferrer"
              >
                {t('fiSeeOnFacebook')}
              </a>
            </span>
          ) : null}
        </div>
        {draft.reason ? (
          <span className="self-start">
            <StatusTag tone="warn">{t(DRAFT_WHY[draft.reason] ?? 'fiWhyNoPrice')}</StatusTag>
          </span>
        ) : null}
        {two ? (
          <div className="flex flex-col gap-2">
            <b className="text-[15px]">{t('fiWhichPrice')}</b>
            <div className="flex flex-wrap gap-2">
              {draft.prices.map((each) => (
                <Chip
                  key={each}
                  on={amount === each && !other}
                  className="min-h-11 px-4 text-[16px] font-bold"
                  onClick={() => {
                    setOther(false);
                    setAmount(each);
                  }}
                >
                  {signedTaka(each)}
                </Chip>
              ))}
              <Chip
                on={other}
                className="min-h-11 px-4 text-[16px] font-bold"
                onClick={() => {
                  setOther(true);
                  setAmount('');
                }}
              >
                {t('fiAnotherShort')}
              </Chip>
            </div>
            <span className="text-[13px] text-neutral-700">{t('fiNeverGuess')}</span>
          </div>
        ) : null}
        {photo && draft.photoPrice !== null ? (
          <div className="flex flex-col gap-1.5 rounded-[10px] border border-[#e4dafc] bg-[#f5f1ff] px-3 py-2.5">
            <span className="flex flex-wrap items-center gap-1.5 text-[14px] text-neutral-700">
              {t('fiPhotoPrice')}
              <AiMark />
            </span>
            <div className="flex flex-wrap items-center gap-2">
              <b className="num mr-auto text-[20px]">{signedTaka(draft.photoPrice)}</b>
              <Button
                size="sm"
                busy={busy}
                disabled={name.trim() === ''}
                onClick={() => {
                  onSave(Number(draft.photoPrice), name.trim());
                }}
              >
                <Icon name="check" size={16} />
                {t('fiThatsRight')}
              </Button>
              <Button
                tone="outline"
                size="sm"
                onClick={() => {
                  setOther(true);
                }}
              >
                {t('fiAnotherPrice')}
              </Button>
            </div>
            <span className="text-[13px] text-neutral-700">{t('fiPhotoPriceHelp')}</span>
          </div>
        ) : null}
        {!photo && (!two || other) ? (
          <Field
            label={t('fiPrice')}
            inputMode="decimal"
            prefix="৳"
            placeholder="0"
            value={amount}
            onChange={(event) => {
              setAmount(event.target.value);
            }}
          />
        ) : null}
        <Field
          label={
            <span className="flex flex-wrap items-center gap-1.5">
              {t('fiNameShort')}
              {ai('name') && name === draft.name ? <AiMark /> : null}
            </span>
          }
          value={name}
          onChange={(event) => {
            setName(event.target.value);
          }}
        />
        {draft.sizes.length > 0 ? (
          <div className="flex flex-col gap-1.5">
            <span className="text-[14px] text-neutral-700">{t('fiSizes')}</span>
            <div className="flex flex-wrap gap-1.5">
              {draft.sizes.map((size) => (
                <span
                  key={size}
                  className="rounded-full border border-line bg-surface px-3 py-1 text-[14px] font-semibold"
                >
                  {size}
                </span>
              ))}
            </div>
          </div>
        ) : null}
      </Card>
      {photo ? null : (
        <ActionBar>
          <Button tone="ghost" onClick={onLater}>
            {t('fiNotNow')}
          </Button>
          <Button
            busy={busy}
            disabled={!ready}
            onClick={() => {
              onSave(Number(amount), name.trim());
            }}
          >
            {t('fiSaveNext')}
          </Button>
        </ActionBar>
      )}
    </>
  );
}

/** FC-22, FC-55 (sketch `fc-skipped`): the posts an import left out, each with its reason; "এটা প্রোডাক্ট". */
export function FacebookLeftOutView({ runId }: { runId: string | null }): React.JSX.Element {
  const { t } = useTranslation('menu');
  const page = useFacebookImport();
  const run = runId ?? page.data?.current?.id ?? null;
  const skipped = useFacebookSkipped(run);
  const bring = useBringInFacebookPost();
  const [brought, setBrought] = useState<string[]>([]);
  const posts = (skipped.data ?? []).filter((post) => !brought.includes(post.postId));
  return (
    <ShellPage>
      <h1 className="text-[22px] font-semibold">{t('fiLeftOutTitle', { count: posts.length })}</h1>
      <p className="text-[15px] text-fg-muted">{t('fiLeftOutLead')}</p>
      {bring.error ? <ErrorBanner error={bring.error} /> : null}
      <Card flush>
        <ul className="divide-y divide-line">
          {posts.map((post) => (
            <li key={post.postId} className="flex items-start gap-3 p-3">
              <span className="flex min-w-0 flex-1 flex-col gap-1">
                <span className="line-clamp-2 text-[15px]">{post.message || t('fiNoWords')}</span>
                <span className="text-[14px] text-fg-muted">
                  {post.reason === 'not_a_product' && post.notProductReason
                    ? `${t('fiReason.not_a_product')} · ${post.notProductReason}`
                    : t(`fiReason.${post.reason ?? 'text_only'}`)}
                </span>
              </span>
              <Button
                tone="outline"
                size="sm"
                busy={bring.isPending && bring.variables === post.postId}
                onClick={() => {
                  bring.mutate(post.postId, {
                    onSuccess: () => {
                      setBrought((before) => [...before, post.postId]);
                    },
                  });
                }}
              >
                {t('fiItsAProduct')}
              </Button>
            </li>
          ))}
        </ul>
      </Card>
    </ShellPage>
  );
}

/** FC-35, FC-37 (sketch `fc-product-ai`): on a product made from a post, its post and the AI's suggestions. */
export function FacebookProductNote({
  productId,
}: {
  productId: string;
}): React.JSX.Element | null {
  const { t } = useTranslation('menu');
  const marks = useFacebookProductMarks(productId);
  if (!marks.data?.fromFacebook) return null;
  return (
    <div className="flex items-start gap-2.5 rounded-[10px] bg-info-soft px-3 py-2.5 text-[14px] text-info-text">
      <Icon name="fbPage" size={18} />
      <span className="flex flex-wrap items-center gap-2">
        {t('fiFromPost')}
        {marks.data.aiFields.length > 0 ? (
          <>
            <AiMark />
            <span>{marks.data.aiFields.map((field) => t(`fiField.${field}`)).join(', ')}</span>
          </>
        ) : null}
        {marks.data.permalink ? (
          <a
            className="font-semibold underline"
            href={marks.data.permalink}
            target="_blank"
            rel="noopener noreferrer"
          >
            {t('fiSeePost')}
          </a>
        ) : null}
      </span>
    </div>
  );
}

import { useEffect, useState } from 'react';
import { Link, useNavigate } from '@tanstack/react-router';
import { useTranslation } from 'react-i18next';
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
import { signedTaka } from '@/lib/money';
import { useShell } from '@/shell/shell-context';
import { ShellPage } from '@/shell/shell-page';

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

/** FC-20 (sketch `fc-import-start`, `fc-import-start-trial`): how far back, auto-publish, the estimate, then Start. */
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
  const ai = page.data?.ai;
  const trial = ai?.trialPosts !== null && ai?.trialPosts !== undefined;
  const found = estimate.data;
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
            start.mutate(
              { periodDays: period, autoPublish: auto },
              {
                onSuccess: () => {
                  onClose();
                  void navigate({ to: '/$shop/products', params: { shop: slug } });
                },
              },
            );
          }}
        >
          {t('fiStart')}
        </Button>
      }
    >
      <div className="flex flex-col gap-4">
        {start.error ? <ErrorBanner error={start.error} /> : null}
        <div className="flex items-center gap-3 rounded-[10px] border border-line p-3">
          <span className="flex size-10 flex-none items-center justify-center rounded-full bg-primary text-white">
            <Icon name="fbPage" />
          </span>
          <span className="flex min-w-0 flex-col">
            <b className="truncate">{page.data?.pageName ?? t('fcPageFallback')}</b>
            <span className="text-[14px] text-fg-muted">{t('fiOnlyMedia')}</span>
          </span>
        </div>
        <div className="flex flex-col gap-2">
          <b>{t('fiHowFar')}</b>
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
        <div className="flex items-start gap-3">
          <span className="flex min-w-0 flex-1 flex-col">
            <b>{t('fiAuto')}</b>
            <span className="text-[14px] text-fg-muted">{t('fiAutoHelp')}</span>
          </span>
          <Switch checked={auto} onChange={setAuto} label={t('fiAuto')} />
        </div>
        {ai ? (
          <div className="flex items-start gap-3 rounded-[10px] bg-[#F3EEFF] p-3 text-[#3B2580]">
            <Icon name="sparkle" size={18} />
            {trial ? (
              <span className="flex flex-col gap-1">
                <b>{t('fiTrialHead', { count: ai.trialPostsLeft ?? 0 })}</b>
                <span className="text-[14px]">{t('fiTrialBody')}</span>
              </span>
            ) : (
              <span className="flex flex-col gap-1">
                <b>
                  {t('fiAiHead', {
                    count: found?.aiPosts ?? 0,
                    amount: signedTaka(found?.spend.totalBdt ?? '0'),
                  })}
                </b>
                <span className="text-[14px]">
                  {ai.payAsYouGo
                    ? t('fiAiPayg', { price: signedTaka(ai.priceBdt) })
                    : t('fiAiFree', {
                        free: signedTaka(ai.freeLeftBdt),
                        price: signedTaka(ai.priceBdt),
                      })}
                </span>
                {found && Number(found.spend.fromBalanceBdt) > 0 ? (
                  <span className="text-[14px]">
                    {t('fiAiBalance', { amount: signedTaka(found.spend.fromBalanceBdt) })}
                  </span>
                ) : null}
              </span>
            )}
          </div>
        ) : null}
        <div className="flex items-start gap-3 rounded-[10px] bg-neutral-50 p-3">
          <Icon name="info" size={18} />
          <span className="flex flex-col gap-1">
            <b>
              {found
                ? t('fiEstimate', {
                    count: found.posts,
                    mb: Math.max(1, Math.round(found.storageBytes / MB)),
                  })
                : t('fiEstimating')}
            </b>
            {found?.storageLeftBytes !== null && found?.storageLeftBytes !== undefined ? (
              <span className="text-[14px] text-fg-muted">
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
export function FacebookImportCard(): React.JSX.Element | null {
  const page = useFacebookImport();
  const [summary, setSummary] = useState(false);
  const run = page.data?.current ?? null;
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
  if (!page.data || !run || run.status === 'undone') return null;
  return (
    <>
      <ImportProgress
        run={run}
        page={page.data}
        onSummary={() => {
          setSummary(true);
        }}
      />
      <SummarySheet
        open={summary}
        run={run}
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
        <div className="flex items-start gap-3">
          <Icon name="fbPage" />
          <span className="flex min-w-0 flex-1 flex-col">
            <b>
              {waiting
                ? t('fiPausedHead')
                : full
                  ? t('fiStoppedHead')
                  : t('fiReadingHead', { read: run.counts.read, total })}
            </b>
            <span className="text-[14px] text-fg-muted">
              {waiting
                ? t('fiPausedBody', { count: run.counts.waiting })
                : full
                  ? t('fiStoppedBody', { count: run.counts.waiting })
                  : t('fiReadingBody')}
            </span>
          </span>
          <span className="inline-flex items-center gap-1 rounded-full bg-[#F3EEFF] px-2 py-0.5 text-[12px] font-semibold text-[#5B3BC4]">
            <Icon name="sparkle" size={12} />
            AI
          </span>
        </div>
        <div className="h-2 overflow-hidden rounded-full bg-neutral-100">
          <i
            className={['block h-full', waiting || full ? 'bg-danger' : 'bg-primary'].join(' ')}
            style={{ width: `${String(share)}%` }}
          />
        </div>
        <div className="flex flex-wrap gap-2 text-[14px]">
          <StatusTag tone="ok">{t('fiLive', { count: run.counts.live })}</StatusTag>
          <StatusTag tone="warn">{t('fiNeedPrice', { count: run.counts.drafts })}</StatusTag>
          <StatusTag tone="neutral">{t('fiLeftOut', { count: run.counts.skipped })}</StatusTag>
          <StatusTag tone="neutral">{spendLine(t, run, page)}</StatusTag>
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
            <p className="text-[14px] text-fg-muted">{t('fiResumesItself')}</p>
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

/** FC-26, FC-62: "AI দিয়ে ৮৪টা · ৳৪২ খরচ (ফ্রি থেকে)". */
function spendLine(t: T, run: FacebookImportRunView, page: FacebookImportPageView): string {
  if (run.withoutAi && run.spend.aiRead === 0) return t('fiNoAi');
  const from = Number(run.spend.fromBalanceBdt) > 0 ? t('fiFromBalance') : t('fiFromFree');
  if (page.ai.trialPosts !== null) return t('fiAiTrialLine', { count: run.spend.aiRead });
  return t('fiAiLine', { count: run.spend.aiRead, amount: signedTaka(run.spend.chargedBdt), from });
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
        <div className="flex flex-col gap-3">
          <p className="text-[17px]">
            {t('fiSummaryBig', { read: run.counts.read, count: run.counts.products })}
          </p>
          <div className="flex flex-wrap gap-2">
            <StatusTag tone="ok">{t('fiLive', { count: run.counts.live })}</StatusTag>
            <StatusTag tone="warn">{t('fiNeedPrice', { count: run.counts.drafts })}</StatusTag>
            <StatusTag tone="neutral">{t('fiLeftOut', { count: run.counts.skipped })}</StatusTag>
          </div>
          {page.data ? (
            <p className="text-[14px] text-fg-muted">{spendLine(t, run, page.data)}</p>
          ) : null}
          {run.liveProducts.length > 0 ? (
            <div className="grid grid-cols-4 gap-2">
              {run.liveProducts.map((product) =>
                product.image ? (
                  <img
                    key={product.productId}
                    src={product.image.urls.thumbnail}
                    alt={product.name}
                    className="aspect-square w-full rounded-[8px] object-cover"
                  />
                ) : null,
              )}
            </div>
          ) : null}
          {run.counts.duplicates > 0 ? (
            <p className="text-[14px] text-fg-muted">
              {t('fiMerged', { count: run.counts.duplicates })}
            </p>
          ) : null}
          <Link
            to="/$shop/products/facebook/left-out"
            params={{ shop: slug }}
            search={{ run: run.id }}
            className="text-[14px] font-semibold text-primary-text"
            onClick={onClose}
          >
            {t('fiSeeLeftOut')}
          </Link>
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
        <div className="flex flex-col gap-2">
          <p>{t('fiUndoBody', { count: data.deleting, mb: Math.round(data.bytes / MB) })}</p>
          {data.keptWithOrders.length > 0 ? (
            <p>{t('fiUndoOrders', { count: data.keptWithOrders.length })}</p>
          ) : null}
          {data.edited > 0 ? <p>{t('fiUndoEdited', { count: data.edited })}</p> : null}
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
  const [skipped, setSkipped] = useState<string[]>([]);
  const list = (drafts.data ?? []).filter((draft) => !skipped.includes(draft.postId));
  const draft = list[0];
  const all = drafts.data?.length ?? 0;
  const place = all - list.length + 1;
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
    <ShellPage>
      {drafts.error ? <ErrorBanner error={drafts.error} /> : null}
      {price.error ? <ErrorBanner error={price.error} /> : null}
      {draft ? (
        <DraftForm
          key={draft.postId}
          draft={draft}
          progress={t('fiOf', { place: Math.min(place, all), all })}
          busy={price.isPending}
          onSave={(amount, name) => {
            price.mutate({ postId: draft.postId, price: amount, name });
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

function DraftForm({
  draft,
  progress,
  busy,
  onSave,
  onLater,
}: {
  draft: FacebookDraftView;
  progress: string;
  busy: boolean;
  onSave: (price: number, name: string) => void;
  onLater: () => void;
}): React.JSX.Element {
  const { t } = useTranslation('menu');
  const [name, setName] = useState(draft.name ?? '');
  const [amount, setAmount] = useState(draft.price ?? '');
  const photo = draft.reason === 'photo_price' && draft.photoPrice !== null;
  const ai = (field: string) => draft.aiFields.includes(field);
  const ready = name.trim() !== '' && Number(amount) > 0;
  return (
    <>
      <p className="text-[14px] font-semibold text-fg-muted">{progress}</p>
      <Card className="flex flex-col gap-3">
        <div className="flex gap-3">
          {draft.image ? (
            <img
              src={draft.image.urls.thumbnail}
              alt=""
              className="size-24 flex-none rounded-[10px] object-cover"
            />
          ) : null}
          <blockquote className="min-w-0 flex-1 border-l-2 border-line pl-3 text-[14px] whitespace-pre-line text-neutral-700">
            {draft.message}
          </blockquote>
        </div>
        {draft.prices.length > 1 ? (
          <div className="flex flex-col gap-2">
            <b>{t('fiWhichPrice')}</b>
            <ChipRow role="group">
              {draft.prices.map((each) => (
                <Chip
                  key={each}
                  on={amount === each}
                  onClick={() => {
                    setAmount(each);
                  }}
                >
                  {signedTaka(each)}
                </Chip>
              ))}
            </ChipRow>
          </div>
        ) : null}
        {photo && draft.photoPrice !== null ? (
          <div className="flex flex-col gap-2 rounded-[10px] bg-neutral-50 p-3">
            <span className="flex items-center gap-2">
              <b>{t('fiPhotoPrice')}</b>
              <AiMark />
            </span>
            <div className="flex flex-wrap items-center gap-2">
              <b className="text-[20px]">{signedTaka(draft.photoPrice)}</b>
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
            </div>
            <span className="text-[14px] text-fg-muted">{t('fiPhotoPriceHelp')}</span>
          </div>
        ) : null}
        <Field
          label={<span className="flex items-center gap-2">{t('fiPrice')}</span>}
          inputMode="decimal"
          prefix="৳"
          value={amount}
          onChange={(event) => {
            setAmount(event.target.value);
          }}
        />
        <Field
          label={
            <span className="flex items-center gap-2">
              {t('fiName')}
              {ai('name') && name === draft.name ? <AiMark /> : null}
            </span>
          }
          value={name}
          onChange={(event) => {
            setName(event.target.value);
          }}
        />
        {draft.sizes.length > 0 ? (
          <p className="text-[14px]">
            <b>{t('fiSizes')}</b> {draft.sizes.join(' · ')}
          </p>
        ) : null}
        {draft.designs.length > 1 ? (
          <p className="flex flex-wrap items-center gap-2 text-[14px]">
            <b>{t('fiDesigns')}</b> {draft.designs.join(', ')}
            {ai('designs') ? <AiMark /> : null}
          </p>
        ) : null}
        {draft.permalink ? (
          <a
            className="text-[14px] font-semibold text-primary-text"
            href={draft.permalink}
            target="_blank"
            rel="noopener noreferrer"
          >
            {t('fiSeePost')}
          </a>
        ) : null}
      </Card>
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
    <Banner tone="info" icon="fbPage">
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
    </Banner>
  );
}

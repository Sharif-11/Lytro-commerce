import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { creditsOf, MediaKind, UsageMetric } from '@lytronix/validators';
import { useBiggestFiles, useDeleteFile } from '@/api/over-quota';
import { useUsage } from '@/api/usage';
import { ErrorBanner } from '@/components/error-banner';
import { Icon } from '@/components/icon';
import { Banner } from '@/components/ui/banner';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Dialog } from '@/components/ui/dialog';
import { SkeletonRows } from '@/components/ui/skeleton';
import { credits } from '@/lib/money';
import { megabytes, takaOfCredits } from '@/lib/over-limit';
import { inPlan } from '@/lib/plan-name-case';
import { useShell } from '@/shell/shell-context';
import { ShellPage } from '@/shell/shell-page';
import type { BiggestFile, MediaDetail } from '@/types/media';
import { usePlanCatalogue } from '@/views/plan/use-catalogue';

// OVER-QUOTA-ORDERS-DESIGN OQ-D9 (the sketch's `oq-files`): the shop's files, the biggest first, each with where it is
// used, its MB and Delete, so a few videos lower the MB past a plan most; the banner says what that extra costs a month.

/** Where a file shows, as its row names it. */
function placeOf(file: MediaDetail): string {
  const uses = file.uses;
  if (uses.logo || uses.brand) return 'oq.fLogo';
  if (uses.videos > 0) return 'oq.fProductVideo';
  if (uses.products > 0) return 'oq.fProductPhoto';
  if (uses.categories > 0) return 'oq.fCategory';
  if (uses.swatches > 0) return 'oq.fSwatch';
  if (uses.sizeCharts > 0) return 'oq.fSizeChart';
  if ((uses.addOns ?? 0) > 0) return 'oq.fAddOn';
  return file.kind === MediaKind.Video ? 'oq.fVideo' : 'oq.fPhoto';
}

/**
 * OQ-D9 (the sketch's `oq-files` rows): what a file shows on, by name -- "কটন পাঞ্জাবি · ভিডিও", "চিকনকারি কুর্তি · ছবি 1",
 * a category's or a colour's name with its kind -- else where it shows ("শপের লোগো").
 */
export function fileLabel(
  file: BiggestFile,
  t: (key: string, values?: Record<string, unknown>) => string,
): string {
  const place = t(placeOf(file));
  const used = file.usedBy;
  if (!used || file.uses.logo || file.uses.brand) return place;
  if (file.uses.videos > 0 && used.photo === null && file.uses.products === 0) {
    return t('oq.fNamedVideo', { name: used.name });
  }
  if (used.photo !== null) return t('oq.fNamedPhoto', { name: used.name, n: used.photo });
  return t('oq.fNamed', { name: used.name, what: place });
}

export function BiggestFilesView({ planId }: { planId: string | null }): React.JSX.Element {
  const { t, i18n } = useTranslation('money');
  const { tenant } = useShell();
  const files = useBiggestFiles();
  const usage = useUsage();
  const remove = useDeleteFile();
  const catalogue = usePlanCatalogue(tenant.billingTerm?.id ?? null);
  const [deleting, setDeleting] = useState<MediaDetail | null>(null);
  // The plan the extra is counted against: the one named, else the shop's own.
  const option =
    catalogue.options.find((each) => each.planId === planId) ??
    catalogue.options.find((each) => each.move === 'renewal');
  const extra = option?.overLimit?.lines.find((line) => line.key === 'storage_mb');
  const limitMb = option ? (catalogue.planOf(option.planId)?.limits.storage_mb ?? null) : null;
  const usedBytes =
    usage.data?.metrics.find((figure) => figure.metric === UsageMetric.Storage)?.used ?? null;
  const into = option ? inPlan(option.planName, i18n.language) : '';
  const months = option?.overLimit?.months ?? 1;
  return (
    <ShellPage>
      {extra ? (
        <Banner tone="info">
          {t('oq.fBanner', {
            in: into,
            mb: extra.extra.toLocaleString('en-US'),
            credits: credits(
              takaOfCredits(Math.round(creditsOf(extra.amount) / months)),
              i18n.language,
            ),
          })}
        </Banner>
      ) : null}
      {files.isError ? <ErrorBanner error={files.error} /> : null}
      {remove.isError ? <ErrorBanner error={remove.error} /> : null}
      <Card flush>
        <div className="flex items-baseline justify-between gap-3 px-4 pt-3.5 pb-1.5">
          <h3 className="text-[17px] font-semibold">{t('oq.fTitle')}</h3>
          {usedBytes !== null ? (
            <span className="num text-[14px] text-neutral-700">
              {Math.ceil(usedBytes / (1024 * 1024)).toLocaleString('en-US')} MB
              {limitMb !== null
                ? ` / ${t('oq.fIn', { in: into, limit: limitMb.toLocaleString('en-US') })}`
                : ''}
            </span>
          ) : null}
        </div>
        {files.isPending ? <SkeletonRows count={4} /> : null}
        <div className="flex flex-col [&>*+*]:border-t [&>*+*]:border-line">
          {(files.data?.media ?? []).map((file) => (
            <div key={file.id} className="flex min-h-16 items-center gap-3 px-4 py-2.5">
              <span
                aria-hidden="true"
                className="size-11 flex-none rounded-[10px] bg-neutral-100 bg-cover bg-center"
                style={file.urls ? { backgroundImage: `url("${file.urls.thumbnail}")` } : undefined}
              />
              <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                <span className="truncate text-[16px] font-medium">{fileLabel(file, t)}</span>
                <span className="num text-[14px] text-neutral-700">{megabytes(file.bytes)} MB</span>
              </span>
              <Button
                tone="outline"
                size="xs"
                onClick={() => {
                  remove.reset();
                  setDeleting(file);
                }}
              >
                <Icon name="trash" size={16} />
                {t('oq.fDelete')}
              </Button>
            </div>
          ))}
        </div>
      </Card>
      <Dialog
        open={deleting !== null}
        title={t('oq.fAsk')}
        onClose={() => {
          setDeleting(null);
        }}
        actions={
          <>
            <Button
              tone="outline"
              onClick={() => {
                setDeleting(null);
              }}
            >
              {t('oq.fKeep')}
            </Button>
            <Button
              tone="danger"
              busy={remove.isPending}
              onClick={() => {
                if (!deleting) return;
                remove.mutate(deleting.id, {
                  onSettled: () => {
                    setDeleting(null);
                  },
                });
              }}
            >
              {t('oq.fDelete')}
            </Button>
          </>
        }
      >
        {deleting ? t('oq.fAskBody', { mb: megabytes(deleting.bytes) }) : null}
      </Dialog>
    </ShellPage>
  );
}

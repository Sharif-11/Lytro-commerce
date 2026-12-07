import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useAiImportReport } from '@/api/ai-import';
import { ConsoleCard, ConsolePage, PageTitle } from '@/components/ui/console-page';
import { LoadFailed } from '@/components/ui/load-failed';

const CELL = 'px-3 py-2 text-right font-mono text-[13px] whitespace-nowrap';
const HEAD = 'px-3 py-2 text-right text-[12px] font-semibold text-fg-muted whitespace-nowrap';

/** Income less Lytro's own cost, in taka. */
function difference(fromAllowance: string, fromBalance: string, cost: string): string {
  const value = Number(fromAllowance) + Number(fromBalance) - Number(cost);
  return `${value < 0 ? '−' : ''}৳${Math.abs(value).toFixed(2)}`;
}

/**
 * FACEBOOK-CONNECT-PLAN FC-44 (sketch `fcc-ai-report`): per shop and month, the posts the AI read, Lytro's real cost in
 * $ and taka, what was charged from the plan's free AI and from the balance, and the difference; a total row and the
 * month's use of Lytro's cap.
 */
export function AiImportReportPage(): React.JSX.Element {
  const { t } = useTranslation();
  const [month, setMonth] = useState<string | undefined>(undefined);
  const report = useAiImportReport(month);
  const data = report.data;
  return (
    <ConsolePage>
      <PageTitle title={t('aiImport.reportTitle')} lead={t('aiImport.reportLead')} />
      <input
        type="month"
        className="h-10 w-48 rounded-[10px] border border-line bg-field px-3 text-[14px]"
        aria-label={t('aiImport.month')}
        value={month ?? data?.month ?? ''}
        onChange={(event) => {
          setMonth(event.target.value || undefined);
        }}
      />
      {report.isError ? (
        <LoadFailed
          onRetry={() => {
            void report.refetch();
          }}
        />
      ) : data ? (
        <ConsoleCard className="overflow-x-auto p-0!">
          <table className="w-full min-w-[760px] border-collapse">
            <thead>
              <tr className="border-b border-line">
                <th className="px-3 py-2 text-left text-[12px] font-semibold text-fg-muted">
                  {t('aiImport.shop')}
                </th>
                <th className={HEAD}>{t('aiImport.plan')}</th>
                <th className={HEAD}>{t('aiImport.posts')}</th>
                <th className={HEAD}>{t('aiImport.realCost')}</th>
                <th className={HEAD}>{t('aiImport.fromFree')}</th>
                <th className={HEAD}>{t('aiImport.fromBalance')}</th>
                <th className={HEAD}>{t('aiImport.diff')}</th>
              </tr>
            </thead>
            <tbody>
              {data.rows.map((row) => (
                <tr key={row.tenantId} className="border-b border-line">
                  <td className="px-3 py-2 text-[14px]">
                    <div>{row.shopName}</div>
                    <div className="text-[12px] text-fg-muted">{row.slug}.lytro.app</div>
                  </td>
                  <td className={CELL}>{row.planName ?? '—'}</td>
                  <td className={CELL}>{row.posts}</td>
                  <td className={CELL}>
                    ${row.costUsd} · ৳{row.costBdt}
                  </td>
                  <td className={CELL}>৳{row.fromAllowanceBdt}</td>
                  <td className={CELL}>৳{row.fromBalanceBdt}</td>
                  <td className={CELL}>
                    {difference(row.fromAllowanceBdt, row.fromBalanceBdt, row.costBdt)}
                  </td>
                </tr>
              ))}
              <tr className="font-semibold">
                <td className="px-3 py-2 text-[14px]">{t('aiImport.total')}</td>
                <td className={CELL} />
                <td className={CELL}>{data.totals.posts}</td>
                <td className={CELL}>
                  ${data.totals.costUsd} · ৳{data.totals.costBdt}
                </td>
                <td className={CELL}>৳{data.totals.fromAllowanceBdt}</td>
                <td className={CELL}>৳{data.totals.fromBalanceBdt}</td>
                <td className={CELL}>
                  {difference(
                    data.totals.fromAllowanceBdt,
                    data.totals.fromBalanceBdt,
                    data.totals.costBdt,
                  )}
                </td>
              </tr>
            </tbody>
          </table>
          <p className="px-3 py-2 text-[13px] text-fg-muted">
            {t('aiImport.capUse', { spent: data.totals.costUsd, cap: data.capUsd.toFixed(2) })}
          </p>
        </ConsoleCard>
      ) : null}
    </ConsolePage>
  );
}

import { useEffect, useState } from 'react';
import { Link } from '@tanstack/react-router';
import { useTranslation } from 'react-i18next';
import { errorMessage } from '@lytronix/api-client';
import { Button } from '@lytronix/ui';
import { useAiImportSettings, useSaveAiImportSettings } from '@/api/ai-import';
import { ConsoleCard, ConsolePage, PageTitle, SectionTitle } from '@/components/ui/console-page';
import { LoadFailed } from '@/components/ui/load-failed';
import { useToast } from '@/components/ui/use-toast';

const LINE = 'flex flex-col gap-1.5 border-t border-line px-4 py-3';
const INPUT =
  'h-10 w-full rounded-[10px] border border-line bg-field px-3 font-mono text-[14px] outline-none focus:border-primary';

interface Form {
  enabled: boolean;
  model: string;
  usdPerMillionIn: string;
  usdPerMillionOut: string;
  bdtPerUsd: string;
  priceBdt: string;
  monthlyCapUsd: string;
}

/**
 * FACEBOOK-CONNECT-PLAN FC-42, FC-65 (the owner, 2026-12-02; sketch `fcc-ai-settings`): Settings › AI ইমপোর্ট -- the
 * switch, Gemini's pinned model, its $ rates, taka per dollar, the price per AI-read post, and Lytro's monthly cap with
 * this month's spend. Thinking is off and the temperature 0, fixed in code.
 */
export function AiImportSettingsView(): React.JSX.Element {
  const { t } = useTranslation();
  const settings = useAiImportSettings();
  const save = useSaveAiImportSettings();
  const toast = useToast();
  const [form, setForm] = useState<Form | null>(null);

  useEffect(() => {
    const data = settings.data;
    if (!data) return;
    setForm({
      enabled: data.enabled,
      model: data.model,
      usdPerMillionIn: String(data.usdPerMillionIn),
      usdPerMillionOut: String(data.usdPerMillionOut),
      bdtPerUsd: String(data.bdtPerUsd),
      priceBdt: data.priceBdt.toFixed(2),
      monthlyCapUsd: data.monthlyCapUsd.toFixed(2),
    });
  }, [settings.data]);

  const data = settings.data;
  const used =
    data && data.monthlyCapUsd > 0
      ? Math.min(100, (data.spentThisMonthUsd / data.monthlyCapUsd) * 100)
      : 0;
  const field = (
    key: keyof Omit<Form, 'enabled' | 'model'>,
    label: string,
    hint: string,
    unit: string,
  ) =>
    form ? (
      <label className={LINE}>
        <b className="text-[14px]">{t(label)}</b>
        <span className="text-[13px] text-fg-muted">{t(hint)}</span>
        <span className="flex items-center gap-2">
          <span className="text-[14px]">{unit}</span>
          <input
            className={INPUT}
            inputMode="decimal"
            value={form[key]}
            onChange={(event) => {
              setForm({ ...form, [key]: event.target.value });
            }}
          />
        </span>
      </label>
    ) : null;

  return (
    <ConsolePage>
      <PageTitle title={t('aiImport.title')} lead={t('aiImport.lead')} />
      {settings.isError ? (
        <LoadFailed
          onRetry={() => {
            void settings.refetch();
          }}
        />
      ) : form ? (
        <form
          className="flex flex-col gap-4"
          onSubmit={(event) => {
            event.preventDefault();
            save.mutate(
              {
                enabled: form.enabled,
                model: form.model.trim(),
                usdPerMillionIn: Number(form.usdPerMillionIn),
                usdPerMillionOut: Number(form.usdPerMillionOut),
                bdtPerUsd: Number(form.bdtPerUsd),
                priceBdt: Number(form.priceBdt),
                monthlyCapUsd: Number(form.monthlyCapUsd),
              },
              {
                onSuccess: () => {
                  toast(t('aiImport.saved'));
                },
                onError: (error) => {
                  toast(errorMessage(error, t));
                },
              },
            );
          }}
        >
          <ConsoleCard className="p-0!">
            <label className="flex items-center gap-3 px-4 py-3">
              <span className="flex flex-1 flex-col gap-1">
                <b className="text-[14px]">{t('aiImport.switch')}</b>
                <span className="text-[13px] text-fg-muted">{t('aiImport.switchHint')}</span>
              </span>
              <input
                type="checkbox"
                className="size-5"
                checked={form.enabled}
                onChange={(event) => {
                  setForm({ ...form, enabled: event.target.checked });
                }}
              />
            </label>
            <div className={LINE}>
              <b className="text-[14px]">{t('aiImport.provider')}</b>
              <span className="text-[13px] text-fg-muted">{t('aiImport.providerHint')}</span>
              <span className="text-[14px]">Gemini</span>
            </div>
            <label className={LINE}>
              <b className="text-[14px]">{t('aiImport.model')}</b>
              <span className="text-[13px] text-fg-muted">{t('aiImport.modelHint')}</span>
              <input
                className={INPUT}
                value={form.model}
                onChange={(event) => {
                  setForm({ ...form, model: event.target.value });
                }}
              />
            </label>
            <div className={LINE}>
              <b className="text-[14px]">{t('aiImport.thinking')}</b>
              <span className="text-[14px]">{t('aiImport.thinkingValue')}</span>
              <span className="text-[13px] text-fg-muted">{t('aiImport.thinkingHint')}</span>
            </div>
          </ConsoleCard>
          <ConsoleCard className="p-0!">
            <div className="px-4 pt-4 pb-2">
              <SectionTitle>{t('aiImport.costs')}</SectionTitle>
            </div>
            {field('usdPerMillionIn', 'aiImport.in', 'aiImport.ratesHint', '$')}
            {field('usdPerMillionOut', 'aiImport.out', 'aiImport.ratesHint', '$')}
            {field('bdtPerUsd', 'aiImport.bdtPerUsd', 'aiImport.bdtPerUsdHint', '৳')}
            {field('priceBdt', 'aiImport.price', 'aiImport.priceHint', '৳')}
            {field('monthlyCapUsd', 'aiImport.cap', 'aiImport.capHint', '$')}
            {data ? (
              <div className={LINE}>
                <div className="h-2 overflow-hidden rounded-full bg-neutral-100">
                  <i className="block h-full bg-primary" style={{ width: `${String(used)}%` }} />
                </div>
                <span className="text-[13px] text-fg-muted">
                  {t('aiImport.thisMonth', {
                    spent: data.spentThisMonthUsd.toFixed(2),
                    cap: data.monthlyCapUsd.toFixed(2),
                  })}
                </span>
              </div>
            ) : null}
            <div className={`${LINE} flex-row flex-wrap items-center gap-2`}>
              <Button type="submit" small fit loading={save.isPending}>
                {t('aiImport.save')}
              </Button>
              <Link to="/reports/ai-import" className="text-[14px] font-semibold text-primary">
                {t('aiImport.report')} →
              </Link>
            </div>
          </ConsoleCard>
        </form>
      ) : null}
    </ConsolePage>
  );
}

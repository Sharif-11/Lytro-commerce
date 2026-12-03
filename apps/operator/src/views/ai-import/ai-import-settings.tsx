import { useEffect, useState, type ReactNode } from 'react';
import { Link } from '@tanstack/react-router';
import { useTranslation } from 'react-i18next';
import { errorMessage } from '@lytronix/api-client';
import { Button } from '@lytronix/ui';
import { useAiImportSettings, useSaveAiImportSettings } from '@/api/ai-import';
import { ConsoleCard, ConsolePage, PageTitle, SectionTitle } from '@/components/ui/console-page';
import { LoadFailed } from '@/components/ui/load-failed';
import { Switch } from '@/components/ui/switch';
import { useToast } from '@/components/ui/use-toast';

// The sketch's `ocLine`: what it is and its note on the left, its control on the right.
const LINE = 'flex flex-wrap items-center gap-3 border-t border-line px-4 py-3 first:border-t-0';
const INPUT =
  'h-10 rounded-[10px] border border-line bg-field px-3 text-[14px] outline-none focus:border-primary';
const NUM = `${INPUT} w-[88px] text-right font-mono`;

interface Form {
  enabled: boolean;
  model: string;
  usdPerMillionIn: string;
  usdPerMillionOut: string;
  bdtPerUsd: string;
  priceBdt: string;
  monthlyCapUsd: string;
}

type Amount = keyof Omit<Form, 'enabled' | 'model'>;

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
      usdPerMillionIn: data.usdPerMillionIn.toFixed(2),
      usdPerMillionOut: data.usdPerMillionOut.toFixed(2),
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

  const line = (label: string, hint: string, control: ReactNode) => (
    <div className={LINE}>
      <span className="flex min-w-0 flex-1 basis-[260px] flex-col gap-0.5">
        <b className="text-[14px]">{t(label)}</b>
        <span className="text-[13px] text-fg-muted">{t(hint)}</span>
      </span>
      <span className="flex flex-none flex-wrap items-center justify-end gap-2 text-[13px] text-neutral-700">
        {control}
      </span>
    </div>
  );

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
            {line(
              'aiImport.switch',
              'aiImport.switchHint',
              <Switch
                checked={form.enabled}
                label={t('aiImport.switch')}
                onChange={(enabled) => {
                  setForm({ ...form, enabled });
                }}
              />,
            )}
            {line(
              'aiImport.provider',
              'aiImport.providerHint',
              <select className={INPUT} aria-label={t('aiImport.provider')} value="gemini" disabled>
                <option value="gemini">Gemini</option>
              </select>,
            )}
            {line(
              'aiImport.model',
              'aiImport.modelHint',
              <input
                className={`${INPUT} w-56 font-mono`}
                aria-label={t('aiImport.model')}
                value={form.model}
                onChange={(event) => {
                  setForm({ ...form, model: event.target.value });
                }}
              />,
            )}
            {line(
              'aiImport.thinking',
              'aiImport.thinkingHint',
              <span className="text-[14px] font-semibold text-fg">
                {t('aiImport.thinkingValue')}
              </span>,
            )}
          </ConsoleCard>
          <ConsoleCard className="p-0!">
            <div className="px-4 pt-4 pb-1">
              <SectionTitle>{t('aiImport.costs')}</SectionTitle>
            </div>
            {line(
              'aiImport.rates',
              'aiImport.ratesHint',
              <>
                <span>{t('aiImport.inShort')}</span>
                <Amount
                  form={form}
                  name="usdPerMillionIn"
                  label={t('aiImport.in')}
                  unit="$"
                  set={setForm}
                />
                <span>{t('aiImport.outShort')}</span>
                <Amount
                  form={form}
                  name="usdPerMillionOut"
                  label={t('aiImport.out')}
                  unit="$"
                  set={setForm}
                />
              </>,
            )}
            {line(
              'aiImport.bdtPerUsd',
              'aiImport.bdtPerUsdHint',
              <Amount
                form={form}
                name="bdtPerUsd"
                label={t('aiImport.bdtPerUsd')}
                unit="৳"
                set={setForm}
              />,
            )}
            {line(
              'aiImport.price',
              'aiImport.priceHint',
              <Amount
                form={form}
                name="priceBdt"
                label={t('aiImport.price')}
                unit="৳"
                set={setForm}
              />,
            )}
            {line(
              'aiImport.cap',
              'aiImport.capHint',
              <Amount
                form={form}
                name="monthlyCapUsd"
                label={t('aiImport.cap')}
                unit="$"
                set={setForm}
              />,
            )}
            {data ? (
              <div className="flex flex-wrap items-center gap-3 px-4 pb-3 text-[13px] text-neutral-700">
                <div className="h-2 w-[220px] overflow-hidden rounded-[4px] bg-neutral-100">
                  <i className="block h-full bg-primary" style={{ width: `${String(used)}%` }} />
                </div>
                <span>
                  {t('aiImport.thisMonth', {
                    spent: data.spentThisMonthUsd.toFixed(2),
                    cap: data.monthlyCapUsd.toFixed(2),
                  })}
                </span>
              </div>
            ) : null}
            <div className="flex flex-wrap items-center gap-2 border-t border-line px-4 py-3">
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

/** The sketch's `.oc-numw`: the unit, then the amount, right-aligned. */
function Amount({
  form,
  name,
  label,
  unit,
  set,
}: {
  form: Form;
  name: Amount;
  label: string;
  unit: string;
  set: (form: Form) => void;
}): React.JSX.Element {
  return (
    <span className="inline-flex items-center gap-2 text-[14px] text-neutral-700">
      <span>{unit}</span>
      <input
        className={NUM}
        aria-label={label}
        inputMode="decimal"
        value={form[name]}
        onChange={(event) => {
          set({ ...form, [name]: event.target.value });
        }}
      />
    </span>
  );
}

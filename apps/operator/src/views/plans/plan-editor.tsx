import { useState, type KeyboardEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { errorMessage } from '@lytronix/api-client';
import { Button, CheckboxRow, TextArea, TextField } from '@lytronix/ui';
import type { PlanLimits } from '@lytronix/validators';
import { useBillingTerms } from '@/api/billing-terms';
import {
  useCreatePlan,
  usePlanPrices,
  usePlanVersions,
  useSetPlanSuggested,
  useUpdatePlan,
} from '@/api/plans';
import { ActionPanel } from '@/components/ui/action-panel';
import { ConsoleIcon } from '@/components/ui/console-icon';
import { INLINE_FIELD, NOTE, QUIET_BUTTON, SMALL_BUTTON, TWO_FIELDS } from '@/components/ui/sizes';
import { Switch } from '@/components/ui/switch';
import { useToast } from '@/components/ui/use-toast';
import { TagButton, TagLine } from '@/components/ui/value-tag';
import { problemsOf } from '@/lib/form-problems';
import { formatDay, taka } from '@/lib/format';
import { canBeUnlimited, LIMIT_KEYS, limitLabelKey, type LimitKey } from '@/lib/limit-keys';
import type { OperatorPlan } from '@/types/operator';
import { flagsShown } from './plan-flags';
import { shopsOn, versionLines } from './plan-history';
import { suggestionSwitch } from './suggestion';

interface LimitDraft {
  value: string;
  unlimited: boolean;
}

function draftsFrom(limits: PlanLimits | undefined): Record<LimitKey, LimitDraft> {
  const drafts = {} as Record<LimitKey, LimitDraft>;
  for (const key of LIMIT_KEYS) {
    const value = limits?.[key];
    drafts[key] = {
      value: value === undefined || value === null ? '' : String(value),
      unlimited: value === null,
    };
  }
  return drafts;
}

/** PLN-19: a ticked limit is unlimited (null); an empty one is left unset, for the reader's own default. */
function limitsFrom(drafts: Record<LimitKey, LimitDraft>): PlanLimits {
  const limits: Record<string, number | null> = {};
  for (const key of LIMIT_KEYS) {
    const draft = drafts[key];
    if (canBeUnlimited(key) && draft.unlimited) limits[key] = null;
    else if (draft.value.trim() !== '') limits[key] = Number(draft.value);
  }
  return limits;
}

// FACEBOOK-CONNECT-PLAN FC-43: the AI import's limits, in their own block.
const AI_LIMITS: readonly LimitKey[] = ['ai_import_monthly_bdt', 'ai_import_posts_total'];

/** OPERATOR-CONSOLE-DESIGN §6: one panel to make a plan or save its next version. */
export function PlanEditor({
  plan,
  allPlans,
  onClose,
  onVersions,
  onDelete,
}: {
  plan: OperatorPlan | null;
  allPlans: readonly OperatorPlan[];
  onClose: () => void;
  onVersions: () => void;
  onDelete: () => void;
}): React.JSX.Element {
  const { t } = useTranslation();
  const toast = useToast();
  const create = useCreatePlan();
  const update = useUpdatePlan();
  const suggest = useSetPlanSuggested();
  const versions = usePlanVersions(plan?.id ?? null);
  const highestRank = Math.max(-1, ...allPlans.map((each) => each.rank));
  const [name, setName] = useState(plan?.name ?? '');
  const [rank, setRank] = useState(String(plan?.rank ?? highestRank + 1));
  const [description, setDescription] = useState(plan?.description ?? '');
  const [forSale, setForSale] = useState(plan?.forSale ?? true);
  // PREPAID-PLAN PP-2/PP-3: Lytro's fee a month; empty = the whole price (no credits).
  const [fee, setFee] = useState(
    plan?.platformFee === null || plan?.platformFee === undefined
      ? ''
      : String(Math.round(Number(plan.platformFee))),
  );
  const [drafts, setDrafts] = useState(() => draftsFrom(plan?.limits));
  const [features, setFeatures] = useState<Record<string, boolean>>(() => {
    if (plan) return plan.features;
    // A new plan starts with the flags the others have, all off.
    const flags = allPlans.flatMap((each) => Object.keys(each.features));
    return Object.fromEntries(flags.map((key) => [key, false]));
  });
  const [addingFlag, setAddingFlag] = useState<string | null>(null);
  const saving = plan ? update : create;
  const problems = problemsOf(saving.error, t, ['name', 'rank', 'description', 'platformFee']);
  // PREPAID-PLAN PP-3: the seller's monthly credit from the 1-month price as it stands, previewed as the fee is typed.
  const terms = useBillingTerms();
  const prices = usePlanPrices();
  const monthTerm = (terms.data ?? []).find((term) => term.months === 1 && term.tenantId === null);
  const monthly =
    plan && monthTerm
      ? (prices.data ?? []).find(
          (row) => row.planId === plan.id && row.billingTermId === monthTerm.id,
        )
      : undefined;
  const feePreview =
    fee.trim() === '' || !monthly
      ? t('plans.platformFeeNote')
      : Number(fee) > Number(monthly.price)
        ? t('plans.platformFeeTooHigh')
        : t('plans.platformFeePreview', {
            c: monthlyCredits(Number(monthly.price) - Number(fee)),
            a: taka(Number(monthly.price) - Number(fee)),
          });
  // PLN-21: the mark saves the moment the switch moves, apart from "Save as vN"; while it saves, the switch shows the
  // new position, and a refusal puts it back with the server's reason in the panel's banner.
  const markShown = suggest.isPending ? suggest.variables.suggested : (plan?.suggested ?? false);
  const suggestion = plan ? suggestionSwitch(plan, allPlans, markShown) : { shown: false as const };
  const suggestProblem = suggest.isError ? errorMessage(suggest.error, t) : null;

  function setLimit(key: LimitKey, patch: Partial<LimitDraft>): void {
    setDrafts((current) => ({ ...current, [key]: { ...current[key], ...patch } }));
  }

  function addFlag(): void {
    const key = (addingFlag ?? '').trim();
    if (key !== '') setFeatures((current) => ({ ...current, [key]: true }));
    setAddingFlag(null);
  }

  function handleFlagKey(event: KeyboardEvent<HTMLInputElement>): void {
    if (event.key === 'Enter') {
      event.preventDefault();
      addFlag();
    }
  }

  function submit(): void {
    const values = {
      name: name.trim(),
      rank: Number(rank),
      forSale,
      limits: limitsFrom(drafts),
      features,
      platformFee: fee.trim() === '' ? null : Number(fee),
    };
    if (plan) {
      update.mutate(
        { id: plan.id, ...values, description: description.trim() },
        {
          onSuccess: () => {
            toast(t('plans.saved', { name: values.name, n: plan.version + 1 }));
            onClose();
          },
        },
      );
      return;
    }
    create.mutate(
      {
        ...values,
        description: description.trim() === '' ? undefined : description.trim(),
      },
      {
        onSuccess: () => {
          toast(t('plans.created', { name: values.name }));
          onClose();
        },
      },
    );
  }

  const current = plan
    ? versionLines(plan, versions.data ?? []).find((line) => line.current)
    : undefined;
  const shops = plan ? shopsOn(plan) : 0;

  return (
    <ActionPanel
      title={plan ? t('plans.editTitle', { name: plan.name }) : t('plans.newTitle')}
      sub={plan ? `v${String(plan.version)} · ${t('plans.rank')} ${String(plan.rank)}` : undefined}
      onClose={onClose}
      actionLabel={plan ? t('plans.saveAs', { n: plan.version + 1 }) : t('plans.create')}
      pending={saving.isPending}
      canSubmit={name.trim() !== ''}
      error={problems.banner ?? suggestProblem}
      onSubmit={submit}
    >
      <div className={TWO_FIELDS}>
        <TextField
          label={t('plans.name')}
          name="name"
          required
          maxLength={100}
          data-autofocus
          error={problems.field('name')}
          value={name}
          onChange={(event) => {
            setName(event.target.value);
          }}
        />
        <TextField
          label={t('plans.rank')}
          name="rank"
          required
          mono
          inputMode="numeric"
          error={problems.field('rank')}
          value={rank}
          onChange={(event) => {
            setRank(event.target.value);
          }}
        />
      </div>
      <TextArea
        label={t('plans.description')}
        name="description"
        maxLength={2000}
        error={problems.field('description')}
        value={description}
        onChange={(event) => {
          setDescription(event.target.value);
        }}
      />
      <TextField
        label={t('plans.platformFee')}
        name="platformFee"
        mono
        inputMode="numeric"
        error={problems.field('platformFee')}
        value={fee}
        onChange={(event) => {
          setFee(event.target.value.replace(/[^0-9]/g, ''));
        }}
      />
      <div className={NOTE}>{feePreview}</div>
      <Switch checked={forSale} onChange={setForSale} label={t('plans.forSale')} showLabel />
      {plan && suggestion.shown ? (
        <div className="mt-3 flex flex-col gap-3">
          <Switch
            checked={markShown}
            onChange={(suggested) => {
              suggest.mutate({ id: plan.id, suggested });
            }}
            label={t('plans.suggested')}
            showLabel
            disabled={!suggestion.enabled}
            busy={suggest.isPending}
          />
          <div className={NOTE}>
            {suggestion.note.key === 'plans.suggestedMove'
              ? t(suggestion.note.key, { name: suggestion.note.name })
              : t(suggestion.note.key)}
          </div>
        </div>
      ) : null}
      <div className="h-px bg-line" />
      <h3 className="text-[15px] font-semibold">{t('plans.limits')}</h3>
      <div className="flex flex-col rounded-lg border border-line">
        {LIMIT_KEYS.filter((key) => !AI_LIMITS.includes(key)).map((key) => {
          const label = t(limitLabelKey(key));
          const draft = drafts[key];
          return (
            <div
              key={key}
              className="flex min-h-12 items-center gap-3 border-t border-line px-3 py-1 first:border-t-0"
            >
              <span className="min-w-0 flex-1 text-[14px] font-medium">{label}</span>
              <input
                aria-label={label}
                name={`limit-${key}`}
                inputMode="numeric"
                placeholder={draft.unlimited ? '' : t('plans.notSet')}
                disabled={draft.unlimited}
                value={draft.unlimited ? '' : draft.value}
                onChange={(event) => {
                  setLimit(key, { value: event.target.value });
                }}
                className={`${INLINE_FIELD} mono w-[120px] text-right`}
              />
              {canBeUnlimited(key) ? (
                <CheckboxRow
                  label={
                    <>
                      {t('plans.unlimited')}
                      <span className="sr-only"> {label}</span>
                    </>
                  }
                  checked={draft.unlimited}
                  onChange={(unlimited) => {
                    setLimit(key, { unlimited });
                  }}
                />
              ) : null}
            </div>
          );
        })}
      </div>
      {/* FACEBOOK-CONNECT-PLAN FC-43 (sketch `fcc-plan-ai`, `fcc-plan-ai-trial`): a paid plan's free AI taka each billing
          month; the trial's posts read with AI in all. */}
      <h3 className="text-[15px] font-semibold">{t('plans.aiImport')}</h3>
      <div className="flex flex-col rounded-lg border border-line">
        {(() => {
          const key: LimitKey = plan?.trial ? 'ai_import_posts_total' : 'ai_import_monthly_bdt';
          const label = t(limitLabelKey(key));
          return (
            <div className="flex min-h-12 items-center gap-3 px-3 py-2">
              <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                <span className="text-[14px] font-medium">{label}</span>
                <span className="text-[13px] text-fg-muted">
                  {t(plan?.trial ? 'plans.aiTrialHint' : 'plans.aiMonthlyHint')}
                </span>
              </span>
              <input
                aria-label={label}
                name={`limit-${key}`}
                inputMode="numeric"
                placeholder={plan?.trial ? '1' : '50'}
                value={drafts[key].value}
                onChange={(event) => {
                  setLimit(key, { value: event.target.value });
                }}
                className={`${INLINE_FIELD} mono w-[120px] text-right`}
              />
            </div>
          );
        })()}
      </div>
      <h3 className="text-[15px] font-semibold">{t('plans.features')}</h3>
      <TagLine>
        {flagsShown(features, allPlans).map(([key, on]) => (
          <TagButton
            key={key}
            tone={on ? 'on' : 'strike'}
            aria-pressed={on}
            onClick={() => {
              setFeatures((current) => ({ ...current, [key]: !on }));
            }}
          >
            {t(`plans.flagNames.${key}`, { defaultValue: key })}
          </TagButton>
        ))}
        {addingFlag === null ? (
          <TagButton
            aria-label={t('plans.addFlag')}
            onClick={() => {
              setAddingFlag('');
            }}
          >
            <ConsoleIcon name="plus" size={14} />
          </TagButton>
        ) : (
          <input
            aria-label={t('plans.addFlag')}
            name="new-flag"
            autoFocus
            placeholder={t('plans.flagKey')}
            value={addingFlag}
            onChange={(event) => {
              setAddingFlag(event.target.value);
            }}
            onKeyDown={handleFlagKey}
            onBlur={addFlag}
            className={`${INLINE_FIELD} mono w-40`}
          />
        )}
      </TagLine>
      {plan ? (
        <>
          {current ? (
            <div className={NOTE}>
              {t('plans.versionNote', {
                v: plan.version,
                d: formatDay(current.at),
                n: plan.version + 1,
              })}
            </div>
          ) : null}
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onVersions}
              className="inline-flex items-center gap-1 text-[14px] font-medium text-primary"
            >
              <ConsoleIcon name="history" size={16} />
              {t('plans.versions')}
            </button>
            <span className="flex-1" />
            <Button
              type="button"
              tone="ghost"
              small
              fit
              disabled={!plan.deletable}
              className={`${SMALL_BUTTON} ${QUIET_BUTTON}`}
              onClick={onDelete}
            >
              <ConsoleIcon name="trash" size={16} />
              {t('plans.delete')}
            </Button>
            {plan.deletable ? null : (
              <span className={NOTE}>
                {shops > 0
                  ? t('plans.deleteBlocked', { count: shops })
                  : t('plans.deleteBlockedOther')}
              </span>
            )}
          </div>
        </>
      ) : null}
    </ActionPanel>
  );
}

/** CR-1: a monthly credit in taka as whole credits, with thousands commas. */
function monthlyCredits(amount: number): string {
  return Math.round(amount * 100).toLocaleString('en-US');
}

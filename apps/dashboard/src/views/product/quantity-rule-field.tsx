import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { formatTaka } from '@lytronix/ui';
import { QuantityRuleKind, ruleUnitWords } from '@lytronix/validators';
import { Icon } from '@/components/icon';
import { ruleExample, ruleProblems, type RuleDraft } from '@/lib/quantity-rule';

// QUANTITY-DISCOUNT-DESIGN §2 (the sketch's `qd-form-*`, on form v2's `pfw-short`): the owner's line exactly,
// `[ x ] পিস নিলে [ ▾ ]`, the ৳ and % choices with their own box beside the picker; the picker opens as a list under the
// line. The word after the box is the product's own stock unit (QD-26). On a narrow screen the picker moves under the
// boxes when a ৳ or % box shows, so its words never shorten.

const CONTROL =
  'flex h-12 items-center gap-1.5 rounded-control border bg-surface px-2.5 text-[16px] focus-within:outline-2 focus-within:outline-offset-1 focus-within:outline-focus';

export function QuantityRuleField({
  draft,
  price,
  stockUnit,
  readOnly,
  onChange,
}: {
  draft: RuleDraft;
  /** The product's price, for the worked example and QD-25's check. */
  price: number;
  stockUnit: string;
  readOnly: boolean;
  onChange: (draft: RuleDraft) => void;
}): React.JSX.Element {
  const { t, i18n } = useTranslation('shop');
  const id = useId();
  const [open, setOpen] = useState(false);
  const lang = i18n.language === 'en' ? 'en' : 'bn';
  const unit = ruleUnitWords(stockUnit);
  const plain = lang === 'en' ? unit.en.many : unit.bn.plain;
  const problems = ruleProblems(draft, price);
  const kinds = [
    { kind: QuantityRuleKind.FreeDelivery, title: t('qdFree'), sub: t('qdFreeSub') },
    { kind: QuantityRuleKind.Taka, title: t('qdTaka'), sub: t('qdTakaSub') },
    { kind: QuantityRuleKind.Percent, title: t('qdPct'), sub: t('qdPctSub') },
  ];
  const chosen = kinds.find((each) => each.kind === draft.kind);
  const withAmount =
    draft.kind === QuantityRuleKind.Taka || draft.kind === QuantityRuleKind.Percent;
  const example = ruleExample(draft, price);
  const errors = [
    problems.min === 'tooSmall' ? t('qdErrMin', { unit: plain }) : null,
    problems.min === 'tooLarge' ? t('qdErrMax', { unit: plain }) : null,
    problems.amount === 'percentRange' ? t('qdErrPct') : null,
    problems.amount === 'aboveTotal'
      ? t('qdErrTotal', {
          x: draft.min,
          unit: lang === 'en' ? unit.en.many : unit.bn.of,
          total: formatTaka(String(problems.total ?? 0)),
        })
      : null,
  ].filter((each): each is string => each !== null);
  const help = (() => {
    const x = draft.min.trim();
    if (draft.kind === null || x === '') return t('qdHelpEmpty', { unit: plain });
    if (draft.kind === QuantityRuleKind.FreeDelivery) return t('qdHelpFree', { x, unit: plain });
    const base = {
      x,
      unit: plain,
      each: lang === 'en' ? unit.en.one : unit.bn.each,
      amount: draft.amount.trim() || '0',
      before: example ? formatTaka(String(example.before)) : '',
      after: example ? formatTaka(String(example.after)) : '',
    };
    return draft.kind === QuantityRuleKind.Taka ? t('qdHelpTaka', base) : t('qdHelpPct', base);
  })();
  const set = (patch: Partial<RuleDraft>) => {
    onChange({ ...draft, ...patch });
  };
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={`${id}-x`} className="text-[14px] font-medium text-fg-muted">
        {t('qdTitle')} <span className="font-normal">{t('qaOptional')}</span>
      </label>
      <div className="flex flex-wrap items-center gap-x-1.5 gap-y-2">
        <div
          className={`${CONTROL} w-[52px] flex-none justify-center ${problems.min ? 'border-danger' : 'border-line-strong'}`}
        >
          <input
            id={`${id}-x`}
            inputMode="numeric"
            value={draft.min}
            placeholder="—"
            disabled={readOnly}
            aria-invalid={problems.min ? true : undefined}
            className="num w-full min-w-0 bg-transparent text-center outline-none placeholder:text-fg-subtle"
            onChange={(event) => {
              set({ min: event.target.value.replace(/\D/g, '').slice(0, 3) });
            }}
          />
        </div>
        <span className="flex-none text-[16px] font-medium text-fg">
          {t('qdTake', { unit: plain })}
        </span>
        {withAmount ? (
          <div
            className={`${CONTROL} w-20 flex-none ${problems.amount && problems.amount !== 'required' ? 'border-danger' : 'border-line-strong'}`}
          >
            {draft.kind === QuantityRuleKind.Taka ? (
              <span className="font-medium text-fg-muted">৳</span>
            ) : null}
            <input
              inputMode="numeric"
              aria-label={chosen?.title}
              value={draft.amount}
              placeholder="0"
              disabled={readOnly}
              className="num w-full min-w-0 bg-transparent outline-none placeholder:text-fg-subtle"
              onChange={(event) => {
                set({ amount: event.target.value.replace(/\D/g, '').slice(0, 7) });
              }}
            />
          </div>
        ) : null}
        <button
          type="button"
          disabled={readOnly}
          aria-expanded={open}
          className={`${CONTROL} min-w-[150px] flex-[1_1_150px] justify-between text-left text-[15px] ${open ? 'border-2 border-primary' : 'border-line-strong'} ${withAmount ? 'max-sm:basis-full' : ''}`}
          onClick={() => {
            setOpen((was) => !was);
          }}
        >
          <span className={`min-w-0 flex-1 truncate ${chosen ? 'text-fg' : 'text-fg-subtle'}`}>
            {chosen ? chosen.title : t('qdSelect')}
          </span>
          <Icon name="down" size={18} />
        </button>
      </div>
      {open ? (
        <div className="relative h-0">
          <div
            role="listbox"
            className="absolute inset-x-0 top-0.5 z-10 rounded-[12px] border border-line bg-surface py-1.5 shadow-[0_8px_24px_rgba(16,32,31,0.18)]"
          >
            {kinds.map((each) => (
              <button
                key={each.kind}
                type="button"
                role="option"
                aria-selected={each.kind === draft.kind}
                className={`flex w-full flex-col gap-0.5 px-3.5 py-2.5 text-left ${each.kind === draft.kind ? 'bg-success-soft' : ''}`}
                onClick={() => {
                  setOpen(false);
                  set({
                    kind: each.kind,
                    amount: each.kind === QuantityRuleKind.FreeDelivery ? '' : draft.amount,
                  });
                }}
              >
                <b className="text-[15px] font-semibold text-fg">{each.title}</b>
                <span className="text-[13px] text-neutral-700">{each.sub}</span>
              </button>
            ))}
          </div>
        </div>
      ) : null}
      {errors.length > 0 ? (
        errors.map((error) => (
          <p key={error} className="text-[13px] font-medium text-danger">
            {error}
          </p>
        ))
      ) : (
        <p className="text-[13px] text-fg-muted">{help}</p>
      )}
    </div>
  );
}

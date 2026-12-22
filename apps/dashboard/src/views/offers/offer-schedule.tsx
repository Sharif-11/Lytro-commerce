import { useTranslation } from 'react-i18next';
import { Card } from '@/components/ui/card';
import { Field } from '@/components/ui/field';
import { Switch } from '@/components/ui/switch';

// QUANTITY-DISCOUNT-DESIGN OD-1, OD-6, OD-8, OD-9 (the sketch's `qd-offer-dates`, `qd-offer-free`, `qd-offer-bad-dates`):
// the offer form's new cards -- when it runs, whether its products show on the shop's অফার page, and a free delivery
// offer's least order and its every-product choice.

export function WhenCard({
  start,
  end,
  startLocked,
  endError,
  onStart,
  onEnd,
}: {
  start: string;
  end: string;
  /** OD-12: a start can't move once started. */
  startLocked: boolean;
  endError: string | undefined;
  onStart: (value: string) => void;
  onEnd: (value: string) => void;
}): React.JSX.Element {
  const { t } = useTranslation('shop');
  return (
    <Card>
      <div className="flex flex-col gap-3">
        <h3 className="text-[17px] font-semibold">{t('of.qdWhen')}</h3>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field
            label={t('of.qdStarts')}
            type="datetime-local"
            value={start}
            placeholder={t('of.qdNow')}
            disabled={startLocked}
            onChange={(event) => {
              // OD-1: a start with no time picked starts at 12:00 am.
              onStart(event.target.value);
            }}
          />
          <Field
            label={t('of.qdEnds')}
            type="datetime-local"
            value={end}
            placeholder={t('of.qdNoEnd')}
            error={endError}
            onChange={(event) => {
              onEnd(event.target.value);
            }}
          />
        </div>
        <p className="text-[13px] text-neutral-700">{t('of.qdWhenHelp')}</p>
      </div>
    </Card>
  );
}

export function SaleListCard({
  on,
  onChange,
}: {
  on: boolean;
  onChange: (on: boolean) => void;
}): React.JSX.Element {
  const { t } = useTranslation('shop');
  return (
    <Card>
      <div className="flex items-center gap-3">
        <span className="flex flex-1 flex-col gap-0.5">
          <b className="text-[15px] font-semibold">{t('of.qdSaleList')}</b>
          <small className="text-[13px] text-neutral-700">{t('of.qdSaleListHelp')}</small>
        </span>
        <Switch checked={on} label={t('of.qdSaleList')} onChange={onChange} />
      </div>
    </Card>
  );
}

export function FreeDeliveryFields({
  minOrder,
  onMinOrder,
}: {
  minOrder: string;
  onMinOrder: (value: string) => void;
}): React.JSX.Element {
  const { t } = useTranslation('shop');
  return (
    <>
      <Field
        label={t('of.qdMinOrder')}
        value={minOrder}
        inputMode="numeric"
        prefix="৳"
        help={t('of.qdMinOrderHelp')}
        onChange={(event) => {
          onMinOrder(event.target.value.replace(/[^\d]/g, ''));
        }}
      />
      <p className="text-[14px] text-neutral-700">{t('of.qdFreeHint')}</p>
    </>
  );
}

export function WholeShopCard({
  whole,
  onWhole,
}: {
  whole: boolean;
  onWhole: (whole: boolean) => void;
}): React.JSX.Element {
  const { t } = useTranslation('shop');
  const option = (value: boolean, title: string, sub: string) => (
    <button
      type="button"
      role="radio"
      aria-checked={whole === value}
      className={`flex w-full items-start gap-3 rounded-[12px] border p-3 text-left ${whole === value ? 'border-primary bg-primary-soft' : 'border-line'}`}
      onClick={() => {
        onWhole(value);
      }}
    >
      <i
        aria-hidden="true"
        className={`mt-0.5 size-5 flex-none rounded-full border-2 ${whole === value ? 'border-primary bg-[radial-gradient(circle,var(--color-primary)_45%,transparent_50%)]' : 'border-neutral-400'}`}
      />
      <span className="flex flex-col gap-0.5">
        <b className="text-[15px] font-semibold">{title}</b>
        <small className="text-[13px] text-neutral-700">{sub}</small>
      </span>
    </button>
  );
  return (
    <Card>
      <div className="flex flex-col gap-3" role="radiogroup">
        <h3 className="text-[17px] font-semibold">{t('of.qdWhich')}</h3>
        {option(true, t('of.qdEvery'), t('of.qdEverySub'))}
        {option(false, t('of.qdSome'), t('of.qdSomeSub'))}
      </div>
    </Card>
  );
}

import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button, SelectField, TextField } from '@lytronix/ui';
import { CREATED_SHOP_PLAN_DAYS } from '@lytronix/validators';
import { useCreatedShopOptions, useCreateShop } from '@/api/created-shops';
import { ActionPanel } from '@/components/ui/action-panel';
import { ConsoleIcon } from '@/components/ui/console-icon';
import { Panel } from '@/components/ui/panel';
import { Switch } from '@/components/ui/switch';
import { problemsOf } from '@/lib/form-problems';
import type { CreatedShop } from '@/types/created-shops';
import { KeyValue, SafeguardsText } from './created-words';

const FIELDS = ['shopName', 'address', 'businessType', 'phone', 'planId', 'planDays'] as const;
const [ONE_MONTH, TWO_MONTHS] = CREATED_SHOP_PLAN_DAYS;

/** One safeguard: its switch, what it does, and that it lifts by itself (the sketch's `.cs-sw`). */
function Safeguard({
  checked,
  onChange,
  title,
  body,
}: {
  checked: boolean;
  onChange: (on: boolean) => void;
  title: string;
  body: string;
}): React.JSX.Element {
  return (
    <div className="flex items-start gap-2.5">
      <span className="mt-0.5 flex-none">
        <Switch checked={checked} onChange={onChange} label={title} />
      </span>
      <span>
        <b className="block text-[14px]">{title}</b>
        <span className="text-[13px] text-fg-muted">{body}</span>
      </span>
    </div>
  );
}

/**
 * OPERATOR-CREATED-SHOPS-PLAN CS-1, CS-2 (the sketch's `cs-new`): a real shop for a Facebook page -- no code is sent and
 * no password made; both safeguards on until the seller's first sign-in.
 */
export function NewShopPanel({
  onClose,
  onMade,
}: {
  onClose: () => void;
  onMade: (shop: CreatedShop) => void;
}): React.JSX.Element {
  const { t, i18n } = useTranslation();
  const options = useCreatedShopOptions(true);
  const create = useCreateShop();
  const [shopName, setShopName] = useState('');
  const [address, setAddress] = useState('');
  const [businessType, setBusinessType] = useState('');
  const [phone, setPhone] = useState('');
  const [planId, setPlanId] = useState('');
  const [planDays, setPlanDays] = useState<number>(TWO_MONTHS);
  const [ordersPaused, setOrdersPaused] = useState(true);
  const [hiddenFromSearch, setHiddenFromSearch] = useState(true);
  const problems = problemsOf(create.error, t, FIELDS);
  const plans = options.data?.plans ?? [];
  const types = options.data?.businessTypes ?? [];
  const chosenPlan = planId || plans[0]?.id || '';
  const chosenType = businessType || types[0]?.key || '';

  return (
    <ActionPanel
      title={t('cs.newTitle')}
      sub={t('cs.newSub')}
      onClose={onClose}
      actionLabel={t('cs.create')}
      pending={create.isPending}
      error={problems.banner}
      canSubmit={
        shopName.trim() !== '' && address.trim() !== '' && chosenPlan !== '' && chosenType !== ''
      }
      onSubmit={() => {
        create.mutate(
          {
            shopName,
            address,
            businessType: chosenType,
            // CS-13: left empty, the seller's phone is given at hand-over.
            phone: phone.trim() === '' ? null : phone,
            planId: chosenPlan,
            planDays,
            ordersPaused,
            hiddenFromSearch,
          },
          { onSuccess: onMade },
        );
      }}
    >
      <TextField
        label={t('cs.shopName')}
        name="shopName"
        value={shopName}
        error={problems.field('shopName')}
        onChange={(event) => {
          setShopName(event.target.value);
        }}
      />
      <TextField
        label={t('cs.shopLink')}
        name="address"
        mono
        suffix=".lytro.app"
        value={address}
        error={problems.field('address')}
        onChange={(event) => {
          setAddress(event.target.value);
        }}
      />
      <SelectField
        label={t('cs.businessType')}
        name="businessType"
        value={chosenType}
        onChange={(event) => {
          setBusinessType(event.target.value);
        }}
      >
        {types.map((type) => (
          <option key={type.key} value={type.key}>
            {i18n.language === 'bn' ? type.labelBn : type.labelEn}
          </option>
        ))}
      </SelectField>
      <TextField
        label={t('cs.ownerPhone')}
        name="phone"
        mono
        inputMode="tel"
        placeholder="01XXXXXXXXX"
        value={phone}
        error={problems.field('phone')}
        hint={t('cs.ownerPhoneHint')}
        onChange={(event) => {
          setPhone(event.target.value);
        }}
      />
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <SelectField
          label={t('cs.plan')}
          name="planId"
          value={chosenPlan}
          onChange={(event) => {
            setPlanId(event.target.value);
          }}
        >
          {plans.map((plan) => (
            <option key={plan.id} value={plan.id}>
              {plan.name}
            </option>
          ))}
        </SelectField>
        <div>
          <SelectField
            label={t('cs.planFor')}
            name="planDays"
            value={String(planDays)}
            onChange={(event) => {
              setPlanDays(Number(event.target.value));
            }}
          >
            <option value={String(TWO_MONTHS)}>{t('cs.months', { n: 2 })}</option>
            <option value={String(ONE_MONTH)}>{t('cs.months', { n: 1 })}</option>
          </SelectField>
          <span className="mt-1.5 block text-[13px] text-fg-muted">{t('cs.planStarts')}</span>
        </div>
      </div>
      <div className="mt-1 mb-2.5 flex flex-col gap-2.5 rounded-[10px] border border-line p-3">
        <h4 className="m-0 flex items-center gap-1.5 text-[14px]">
          <span className="text-primary">
            <ConsoleIcon name="shield" size={16} />
          </span>
          {t('cs.untilSignIn')}
        </h4>
        <Safeguard
          checked={ordersPaused}
          onChange={setOrdersPaused}
          title={t('cs.ordersPaused')}
          body={t('cs.ordersPausedHint')}
        />
        <Safeguard
          checked={hiddenFromSearch}
          onChange={setHiddenFromSearch}
          title={t('cs.hidden')}
          body={t('cs.hiddenHint')}
        />
      </div>
      <p className="m-0 text-[13px] text-fg-muted">{t('cs.noPassword')}</p>
    </ActionPanel>
  );
}

/** CS-1 (the sketch's `cs-created-one`): made, with the safeguards it starts with; set it up next, or later. */
export function MadePanel({
  shop,
  onClose,
  onSetUp,
}: {
  shop: CreatedShop;
  onClose: () => void;
  onSetUp: () => void;
}): React.JSX.Element {
  const { t } = useTranslation();
  return (
    <Panel
      open
      title={t('cs.madeTitle')}
      onClose={onClose}
      footerInRow
      footer={
        <>
          <Button type="button" tone="ghost" small fit onClick={onClose}>
            {t('cs.later')}
          </Button>
          <Button type="button" small fit onClick={onSetUp}>
            <ConsoleIcon name="edit" size={18} />
            {t('cs.setUp')}
          </Button>
        </>
      }
    >
      <div className="mb-3 flex items-center gap-2 text-[16px]">
        <span className="text-success">
          <ConsoleIcon name="check" size={22} />
        </span>
        <b>{t('cs.madeReady', { name: shop.shopName })}</b>
      </div>
      <KeyValue label={t('cs.shopLink')}>
        <span className="mono">{shop.slug}.lytro.app</span>
      </KeyValue>
      <KeyValue label={t('cs.untilSignedIn')}>
        <SafeguardsText shop={shop} />
      </KeyValue>
      <p className="m-0 text-[13px] text-fg-muted">{t('cs.madeHint')}</p>
    </Panel>
  );
}

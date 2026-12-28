import { canBuy } from '../../config';
import { useNavigation, type NavigationProp } from '@react-navigation/native';
import { useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { creditsOf } from '@lytronix/validators/common';
import { failureOf, useHub, useLoad, type RootParams } from '../../hub/hub-context';
import { allows, taka } from '../../hub/rules';
import { Btn, Icon, Note, Sheet, T } from '../../hub/ui/kit';
import { currentLanguage } from '../../i18n';
import { color } from '../../ui/theme';
import type { AddonOffer, Balance, BillingPayment, Invoice, UsageFigure } from '../model';
import {
  changedAmount,
  credits,
  dayMonth,
  feeRatesOf,
  invoiceNo,
  sizeOf,
  walletName,
  walletsOr,
  type FeeRates,
} from '../rules';
import { CreditFigure } from '../credit-coin';
import { Kv, MenuPage, Meter, Opt, PayMarks, Row, Sec, StateChip, WideBtn } from '../ui';
import { bw, bwOf } from '../words';
import { providersOf } from './wallet';
import { autoUnlockOf, overRatesOf } from '../../over-quota/rules';
import { OverQuotaApi } from '../../over-quota/over-quota-api';
import type { OverQuotaView } from '../../over-quota/model';
import { ow } from '../../over-quota/words';
import { SwitchRow } from '../../settings/kit';

type Nav = NavigationProp<RootParams>;

/** A usage figure as the meter writes it: counts with commas, sizes in MB or GB. */
export function figureOf(figure: UsageFigure, value: number | null): string {
  if (value === null) return bw('noLimit');
  return figure.unit === 'bytes' ? sizeOf(value / (1024 * 1024)) : value.toLocaleString('en-US');
}

/** Which metrics Usage draws, orders first as the web does, and their names. */
export function metersOf(
  metrics: readonly UsageFigure[],
): { title: string; figure: UsageFigure; pct: number }[] {
  const nameOf = (metric: string): string | null => {
    if (metric.startsWith('orders_daily')) return bw('u.orders_daily');
    if (metric.startsWith('orders')) return bw('u.orders');
    if (metric.startsWith('essential_sms')) return bw('u.essential_sms');
    return bwOf('u.', metric);
  };
  const rank = (metric: string): number => (metric.startsWith('orders') ? 0 : 1);
  return [...metrics]
    .sort((a, b) => rank(a.metric) - rank(b.metric))
    .flatMap((figure) => {
      const title = nameOf(figure.metric);
      if (title === null) return [];
      const pct =
        figure.limit === null || figure.limit === 0
          ? 0
          : Math.round((figure.used / figure.limit) * 100);
      return [{ title, figure, pct }];
    });
}

/**
 * Usage (G-12): the limits this cycle, red at 95%, amber at 80%; and what each job costs in credits, from the platform's
 * current rates: past the plan's limits (an order unlock, a product, an MB, a seat; OVER-QUOTA-ORDERS-DESIGN decisions
 * 16, 18, 22), then SMS and a message read. No order fee, no percentage, no Listener fee. A trial pays none of them.
 */
export function UsageScreen(): React.JSX.Element {
  const hub = useHub();
  const navigation = useNavigation<Nav>();
  const usage = useLoad(() => hub.billing.usage(), []);
  // OQ-8: the auto-unlock switch, as the web's Usage has it (`oq-usage`, `oq-auto`; the sketch's OQ-U1, OQ-U2).
  const overQuota = useMemo(() => new OverQuotaApi(hub.client), [hub.client]);
  const quota = useLoad(() => overQuota.summary().catch(() => null), []);
  const [view, setView] = useState<OverQuotaView | null>(null);
  const [saving, setSaving] = useState(false);
  const shown = autoUnlockOf(view ?? quota.data ?? null);
  const plans = useLoad(() => hub.billing.plans().catch(() => []), []);
  const rates = useLoad(
    () =>
      hub.billing
        .rates()
        .then(feeRatesOf)
        .catch(() => feeRatesOf([])),
    [],
  );
  const planName = hub.me?.tenant?.planName ?? '';
  const plan = plans.data?.find((each) => each.name === planName) ?? null;
  return (
    <UsageBody
      planName={planName}
      usageFees={plan?.features?.['usage_fees'] === true}
      trial={hub.me?.tenant?.state === 'trial'}
      from={usage.data?.cycleStart ?? null}
      to={usage.data?.cycleEnd ?? null}
      metrics={usage.data?.metrics ?? []}
      rates={rates.data ?? feeRatesOf([])}
      autoUnlock={
        shown
          ? {
              ...shown,
              busy: saving,
              onChange: (on) => {
                setSaving(true);
                overQuota
                  .settings({ autoUnlock: on })
                  .then(setView)
                  .catch((error: unknown) => {
                    hub.toast(failureOf(error).text);
                  })
                  .finally(() => {
                    setSaving(false);
                  });
              },
            }
          : null
      }
      onAddons={() => {
        navigation.navigate('Addons');
      }}
    />
  );
}

export function UsageBody(props: {
  planName: string;
  usageFees: boolean;
  /** A trial pays nothing past a limit (it takes a plan), so it lists no rates. */
  trial?: boolean;
  from: string | null;
  to: string | null;
  metrics: UsageFigure[];
  rates: FeeRates;
  /** OQ-8: the auto-unlock switch under the orders meter, for whoever may spend the credits; null hides it. */
  autoUnlock?: { on: boolean; sub: string; busy?: boolean; onChange: (on: boolean) => void } | null;
  onAddons: () => void;
}): React.JSX.Element {
  const fee = (title: string, value: string, sub?: string): React.JSX.Element => (
    <Row
      key={title}
      pad={20}
      titleSize={14.5}
      title={title}
      {...(sub ? { sub } : {})}
      right={
        <T size={14} weight={700}>
          {value}
        </T>
      }
    />
  );
  const figure = (value: string | null): string =>
    value === null ? '' : creditsOf(value).toLocaleString('en-US');
  // The plan's own limits each rate starts after ("মাসে 5টার পরে", "10টার পরে", "50 MB-র পরে").
  const limitOf = (metric: string): number | null =>
    props.metrics.find((each) => each.metric === metric)?.limit ?? null;
  const orders =
    props.metrics.find(
      (each) => each.metric.startsWith('orders') && !each.metric.startsWith('orders_daily'),
    )?.limit ?? null;
  const storage = limitOf('storage');
  const rates = [
    ...overRatesOf(props.rates, {
      orders,
      products: limitOf('products'),
      storageMb: storage === null ? null : Math.round(storage / (1024 * 1024)),
    }),
    ...(props.rates.sms !== null && creditsOf(props.rates.sms) > 0
      ? [{ title: bw('feeSms'), sub: '', value: figure(props.rates.sms) }]
      : []),
    ...(props.rates.read !== null && creditsOf(props.rates.read) > 0
      ? [{ title: bw('feeRead'), sub: bw('feeReadSub'), value: figure(props.rates.read) }]
      : []),
    ...(props.rates.fraud !== null && creditsOf(props.rates.fraud) > 0
      ? [{ title: bw('feeFraud'), sub: '', value: figure(props.rates.fraud) }]
      : []),
  ];
  return (
    <MenuPage title={bw('usageT')}>
      <T
        size={13}
        color={color.onSurfaceVariant}
        style={{ paddingHorizontal: 20, paddingBottom: 6 }}
      >
        {props.usageFees
          ? bw('usageLead', { plan: props.planName })
          : props.from && props.to
            ? bw('usageCycle', {
                plan: props.planName,
                from: dayMonth(props.from),
                to: dayMonth(props.to),
              })
            : props.planName}
      </T>
      {metersOf(props.metrics).map(({ title, figure: one, pct }) => (
        <View key={one.metric}>
          <Meter
            title={title}
            used={figureOf(one, one.used)}
            limit={figureOf(one, one.limit)}
            pct={pct}
          />
          {props.autoUnlock &&
          one.metric.startsWith('orders') &&
          !one.metric.startsWith('orders_daily') ? (
            <SwitchRow
              title={ow('autoUnlock')}
              sub={props.autoUnlock.sub}
              on={props.autoUnlock.on}
              disabled={props.autoUnlock.busy === true}
              onChange={props.autoUnlock.onChange}
            />
          ) : null}
        </View>
      ))}
      {props.trial !== true && rates.length > 0 ? (
        <>
          <Sec title={bw('feesT')} />
          {rates.map((row) => fee(row.title, row.value, row.sub === '' ? undefined : row.sub))}
          <View style={{ height: 14 }} />
        </>
      ) : null}
      {canBuy() ? (
        <View style={{ paddingHorizontal: 16, paddingTop: 8 }}>
          <WideBtn tone="outline" label={bw('seeAddons')} onPress={props.onAddons} />
        </View>
      ) : null}
    </MenuPage>
  );
}

/** An add-on's name as the web gives it ("আরও 500 প্রোডাক্ট", "একটা সিট"), else the catalogue's own. */
export function addonName(offer: AddonOffer): string {
  const { addon } = offer;
  const size = addon.unitSize ?? 0;
  if (addon.kind === 'limit' && addon.limitKey === 'products')
    return bw('ao.products', { n: size.toLocaleString('en-US') });
  if (addon.kind === 'limit' && addon.limitKey === 'staff') return bw('ao.staff', { n: size });
  if (addon.kind === 'limit' && addon.limitKey === 'storage_mb')
    return bw('ao.storage_mb', { n: sizeOf(size) });
  return currentLanguage() === 'bn' ? addon.labelBn : addon.labelEn;
}

/**
 * Add-ons (G-13): raise one limit without changing plans, paid from credits (prices stay in taka: "কিনুন · 9,900 ক্রেডিট")
 * or by bKash/Nagad, trusted on its TrxID like a plan. Packs and pay-per-use reads stay the dashboard's own page.
 */
export function AddonsScreen(): React.JSX.Element {
  const hub = useHub();
  const navigation = useNavigation<Nav>();
  const offers = useLoad(() => hub.billing.addons(), []);
  const balance = useLoad(() => hub.billing.balance().catch(() => null), []);
  const wallets = useLoad(() => hub.billing.platformWallets().catch(() => []), []);
  const payments = useLoad(
    () =>
      hub.billing
        .payments(1)
        .then((page) => page.payments)
        .catch(() => [] as BillingPayment[]),
    [],
  );
  const [buying, setBuying] = useState<AddonOffer | null>(null);
  const state = hub.me?.tenant?.state ?? null;
  const manage = allows(hub.viewer, 'payments:manage');
  const newest =
    (payments.data ?? []).find((payment) => payment.kind === 'addon' && !payment.earlierShop) ??
    null;
  return (
    <>
      <AddonsBody
        offers={(offers.data ?? []).filter(
          (offer) => offer.addon.kind === 'limit' || offer.addon.kind === 'feature',
        )}
        wallets={providersOf(wallets.data ?? [])}
        trial={state === 'trial'}
        manage={manage}
        notice={newest}
        onBuy={setBuying}
        onMore={() => {
          navigation.navigate('Web', { path: `/${hub.slug}/addons` });
        }}
      />
      {buying ? (
        <BuySheet
          offer={buying}
          balance={balance.data ?? null}
          wallets={providersOf(wallets.data ?? [])}
          onClose={() => {
            setBuying(null);
          }}
          onAmountChanged={offers.reload}
          onCredits={async (amount) => {
            const quote = await hub.billing.quoteAddon(buying.addon.id, 1, amount);
            await hub.billing.addonFromCredits(quote.payment.id);
            setBuying(null);
            hub.toast(bw('addonBought', { name: addonName(buying) }));
            offers.reload();
            balance.reload();
          }}
          onWallet={async (amount) => {
            const quote = await hub.billing.quoteAddon(buying.addon.id, 1, amount);
            await hub.billing.openPage(quote.payment.id, false, 'addons');
            setBuying(null);
            navigation.navigate('Pay', { paymentId: quote.payment.id, topUp: false });
          }}
        />
      ) : null}
    </>
  );
}

export function AddonsBody(props: {
  offers: AddonOffer[];
  wallets: string[];
  trial: boolean;
  manage: boolean;
  notice: BillingPayment | null;
  onBuy: (offer: AddonOffer) => void;
  onMore: () => void;
}): React.JSX.Element {
  const notice = props.notice;
  const trusted = notice?.trustedAt !== null && notice?.trustedAt !== undefined;
  const noticeName = notice?.addons[0]
    ? currentLanguage() === 'bn'
      ? notice.addons[0].labelBn
      : notice.addons[0].labelEn
    : '';
  // PL-10 (PLAY-RELEASE-PLAN §2): the Play build lists only the add-ons already on, with no price and nothing to buy.
  if (!canBuy()) {
    const on = props.offers.filter((offer) => offer.blockedBy === 'AddonAlreadyActive');
    return (
      <MenuPage title={bw('addonsT')}>
        <T size={13.5} color={color.onSurfaceVariant} style={styles.playLead}>
          {on.length === 0 ? 'কোনো অ্যাড-অন চালু নেই।' : 'এখন চালু থাকা অ্যাড-অন'}
        </T>
        {on.map((offer) => (
          <Row
            key={offer.addon.id}
            pad={20}
            titleSize={15}
            title={addonName(offer)}
            {...(offer.expiresAt ? { sub: `${dayMonth(offer.expiresAt)} পর্যন্ত` } : {})}
            right={
              <View style={{ alignSelf: 'center' }}>
                <StateChip label={bw('active')} tone="d" />
              </View>
            }
          />
        ))}
      </MenuPage>
    );
  }
  return (
    <MenuPage title={bw('addonsT')}>
      <T
        size={13.5}
        color={color.onSurfaceVariant}
        line={1.5}
        style={{ paddingHorizontal: 20, paddingBottom: 8 }}
      >
        {props.trial ? bw('trialAddons') : bw('addonsLead')}
      </T>
      <PayMarks lead={bw('inTaka')} methods={props.wallets} />
      {props.offers.map((offer) => {
        const owned = offer.blockedBy === 'AddonAlreadyActive';
        const price = Number(offer.addon.price);
        return (
          <Row
            key={offer.addon.id}
            pad={20}
            titleSize={15}
            title={addonName(offer)}
            sub={bw('addonPrice', { price: taka(price), credits: credits(price) })}
            right={
              owned ? (
                <T size={12.5} weight={600} color="#14521a">
                  {bw('active')}
                </T>
              ) : props.trial ? (
                <T size={12.5} weight={600} color={color.onSurfaceVariant}>
                  {bw('needsPlan')}
                </T>
              ) : offer.blockedBy === 'AddonNotAvailable' ? (
                <T size={12.5} weight={600} color={color.onSurfaceVariant}>
                  {bw('renewFirst')}
                </T>
              ) : props.manage && offer.blockedBy === null ? (
                <Btn
                  small
                  tone="outline"
                  label={bw('buy')}
                  onPress={() => {
                    props.onBuy(offer);
                  }}
                />
              ) : null
            }
          />
        );
      })}
      {notice && (notice.state === 'checking' || notice.state === 'rejected') ? (
        <>
          <View style={{ height: 8 }} />
          <Note
            kind={notice.state === 'rejected' ? 'err' : 'info'}
            icon={notice.state === 'rejected' ? 'warn' : 'clock'}
          >
            {notice.state === 'checking'
              ? bw(trusted ? 'addonTrusted' : 'addonChecking', {
                  amount: taka(notice.amount),
                  name: noticeName,
                })
              : bw(trusted ? 'addonBack' : 'addonRejected', {
                  amount: taka(notice.amount),
                  name: noticeName,
                  note: notice.note ?? '',
                })}
          </Note>
        </>
      ) : null}
    </MenuPage>
  );
}

/** G-13's sheet (E-13): what is due now for the days left, from credits at once or by a wallet, trusted on its TrxID. */
function BuySheet(props: {
  offer: AddonOffer;
  balance: Balance | null;
  wallets: string[];
  onClose: () => void;
  onAmountChanged: () => void;
  onCredits: (amount: number) => Promise<void>;
  onWallet: (amount: number) => Promise<void>;
}): React.JSX.Element {
  const [changed, setChanged] = useState<number | null>(null);
  const amount =
    changed ?? props.offer.amounts[0] ?? props.offer.price ?? Number(props.offer.addon.price);
  const available = props.balance && !props.balance.frozen ? Number(props.balance.amount) : null;
  const enough = available !== null && available >= amount;
  const [choice, setChoice] = useState<'credits' | 'wallet' | null>(null);
  const chosen = choice ?? (enough ? 'credits' : 'wallet');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  return (
    <Sheet
      open
      onClose={props.onClose}
      title={bw('buyTitle', { name: addonName(props.offer) })}
      scroll
    >
      {changed !== null ? (
        <Note kind="info" icon="warn">
          {bw('amountChanged', { amount: taka(changed) })}
        </Note>
      ) : null}
      <View style={{ paddingHorizontal: 20, paddingBottom: 8 }}>
        <Kv k={bw('dueNowAddon')} v={taka(amount)} />
        {props.offer.expiresAt && props.offer.daysLeft !== null ? (
          <T size={12.5} color={color.onSurfaceVariant} line={1.5} style={{ marginTop: 6 }}>
            {bw('addonNowNote', {
              date: dayMonth(props.offer.expiresAt),
              count: props.offer.daysLeft,
              amount: taka(props.offer.renewalPrice ?? Number(props.offer.addon.price)),
            })}
          </T>
        ) : null}
      </View>
      <Opt
        on={chosen === 'credits'}
        disabled={!enough}
        title={bw('fromCreditsNow')}
        sub={`${bw('creditsHas', { amount: available === null ? '—' : credits(available) })}${enough ? '' : ` · ${bw('notEnough')}`}`}
        onPress={() => {
          setChoice('credits');
        }}
      />
      <Opt
        on={chosen === 'wallet'}
        title={bw('walletsActive', { wallets: walletsOr(props.wallets) })}
        sub={bw('activeWhenConfirmed')}
        onPress={() => {
          setChoice('wallet');
        }}
      />
      {error ? (
        <Note kind="err" icon="warn">
          {error}
        </Note>
      ) : null}
      <View style={{ paddingHorizontal: 16, paddingTop: 6 }}>
        <WideBtn
          // The credit icon (the web's `ci-buy-b`): কিনুন · [coins]9,900, said whole aloud.
          label={
            chosen === 'credits'
              ? bw('buyFor', { amount: '' }).trim()
              : bw('payAmount', { amount: taka(amount) })
          }
          {...(chosen === 'credits'
            ? {
                tail: (
                  <CreditFigure
                    figure={creditsOf(amount).toLocaleString('en-US')}
                    size={18}
                    textSize={15}
                    weight={600}
                    color={color.onAccent}
                    coinStyle={{ marginRight: 5 }}
                  />
                ),
                accessibilityLabel: bw('buyFor', { amount: credits(amount) }),
              }
            : {})}
          busy={busy}
          onPress={() => {
            setBusy(true);
            setError(null);
            (chosen === 'credits' ? props.onCredits(amount) : props.onWallet(amount))
              .catch((failure: unknown) => {
                const now = changedAmount(failure);
                if (now !== null) {
                  setChanged(Number(now));
                  props.onAmountChanged();
                } else setError(failureOf(failure).text);
              })
              .finally(() => {
                setBusy(false);
              });
          }}
        />
      </View>
    </Sheet>
  );
}

/** An invoice's name: the plan and its term, a top-up, an add-on. */
export function invoiceName(invoice: Invoice): string {
  if (invoice.kind === 'top_up') return bw('invTopUp');
  if (invoice.kind === 'addon') return bw('invAddon');
  return [invoice.planName, invoice.billingTermLabel].filter((part) => part).join(' · ');
}

/** Invoices (G-38): every paid payment's invoice, newest first; an invoice comes once its payment is checked. */
export function InvoicesScreen(): React.JSX.Element {
  const hub = useHub();
  const invoices = useLoad(() => hub.billing.invoices(), []);
  return (
    <MenuPage title={bw('invoicesT')}>
      <T
        size={13}
        color={color.onSurfaceVariant}
        style={{ paddingHorizontal: 20, paddingBottom: 8 }}
      >
        {bw('invoicesLead')}
      </T>
      {invoices.error ? (
        <Note kind="err" icon="warn">
          {failureOf(invoices.error).text}
        </Note>
      ) : null}
      {[...(invoices.data ?? [])]
        .sort((a, b) => b.issuedAt.localeCompare(a.issuedAt))
        .map((invoice) => (
          <Row
            key={invoice.id}
            titleSize={14.5}
            lead={
              <View style={styles.lead}>
                <Icon name="receipt" size={20} color="#043b36" />
              </View>
            }
            title={invoiceName(invoice)}
            sub={`${invoiceNo(invoice.number)} · ${dayMonth(invoice.issuedAt)}${
              invoice.paymentMethod ? ` · ${walletName(invoice.paymentMethod)}` : ''
            }`}
            right={
              <T size={14} weight={700}>
                {taka(invoice.amount)}
              </T>
            }
          />
        ))}
    </MenuPage>
  );
}

const styles = StyleSheet.create({
  // PL-10's line over the add-ons that are on (the sketch's 0 20 8).
  playLead: { paddingHorizontal: 20, paddingBottom: 8 },
  lead: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#d3f2ee',
    alignItems: 'center',
    justifyContent: 'center',
  },
});

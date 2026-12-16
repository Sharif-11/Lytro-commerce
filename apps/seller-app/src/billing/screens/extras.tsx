import { canBuy } from '../../config';
import { useNavigation, type NavigationProp } from '@react-navigation/native';
import { useState } from 'react';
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
  pctOf,
  sizeOf,
  walletName,
  walletsOr,
  type FeeRates,
} from '../rules';
import { CreditFigure } from '../credit-coin';
import { Kv, MenuPage, Meter, Opt, PayMarks, Row, Sec, StateChip, WideBtn } from '../ui';
import { bw, bwOf } from '../words';
import { providersOf } from './wallet';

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
 * Usage (G-12): the limits this cycle, red at 95%, amber at 80%; and for a plan that pays as it goes (Basic), every fee in
 * credits, from the platform's current rates.
 */
export function UsageScreen(): React.JSX.Element {
  const hub = useHub();
  const navigation = useNavigation<Nav>();
  const usage = useLoad(() => hub.billing.usage(), []);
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
      from={usage.data?.cycleStart ?? null}
      to={usage.data?.cycleEnd ?? null}
      metrics={usage.data?.metrics ?? []}
      rates={rates.data ?? feeRatesOf([])}
      onAddons={() => {
        navigation.navigate('Addons');
      }}
    />
  );
}

export function UsageBody(props: {
  planName: string;
  usageFees: boolean;
  from: string | null;
  to: string | null;
  metrics: UsageFigure[];
  rates: FeeRates;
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
        <Meter
          key={one.metric}
          title={title}
          used={figureOf(one, one.used)}
          limit={figureOf(one, one.limit)}
          pct={pct}
        />
      ))}
      {props.usageFees ? (
        <>
          <Sec title={bw('feesT')} />
          {props.rates.orderPct !== null && props.rates.orderMin !== null
            ? fee(
                bw('feeOrder'),
                bw('feeOrderV', {
                  pct: pctOf(props.rates.orderPct),
                  min: figure(props.rates.orderMin),
                }),
              )
            : null}
          {props.rates.product !== null ? fee(bw('feeProduct'), figure(props.rates.product)) : null}
          {props.rates.sms !== null ? fee(bw('feeSms'), figure(props.rates.sms)) : null}
          {props.rates.read !== null
            ? fee(bw('feeRead'), figure(props.rates.read), bw('feeReadSub'))
            : null}
          {props.rates.fraud !== null ? fee(bw('feeFraud'), figure(props.rates.fraud)) : null}
          {props.rates.listenerPct !== null
            ? fee(bw('feeListener'), `${pctOf(props.rates.listenerPct)}%`)
            : null}
          <T
            size={12.5}
            color={color.onSurfaceVariant}
            line={1.5}
            style={{ paddingTop: 8, paddingHorizontal: 20, paddingBottom: 14 }}
          >
            {bw('feeWhole')}
          </T>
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

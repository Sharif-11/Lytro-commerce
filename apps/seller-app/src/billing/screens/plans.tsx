import {
  useNavigation,
  useRoute,
  type NavigationProp,
  type RouteProp,
} from '@react-navigation/native';
import { useEffect, useMemo, useRef, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  creditsOf,
  PlanCardLines,
  type PlanCardLine,
  type PlanCardPlan,
} from '@lytronix/validators/common';
import { failureOf, useHub, useLoad, type RootParams } from '../../hub/hub-context';
import { allows, taka } from '../../hub/rules';
import { AppBar, Btn, Icon, Note, Sheet, T } from '../../hub/ui/kit';
import { currentLanguage } from '../../i18n';
import { color } from '../../ui/theme';
import type { Balance, BillingTerm, Plan, PlanPriceOption } from '../model';
import {
  changedAmount,
  credits,
  dayMonth,
  daysUntil,
  genitive,
  planPayable,
  planPayOptions,
  termCredit,
  walletName,
  walletsOr,
} from '../rules';
import { Banner, Card, Kv, Opt, PayChip, Pill, Segs, WideBtn } from '../ui';
import { bw } from '../words';
import { providersOf } from './wallet';
import type { DownLine } from '../../over-quota/rules';
import {
  downBoxOf,
  filesExtraOf,
  fitLinesOf,
  heldOf,
  locative,
  renewViewOf,
} from '../../over-quota/rules';
import { DownBox, FitLines, SheetLine } from '../../over-quota/ui';
import { ow } from '../../over-quota/words';

/** One plan's card as drawn (`gPlanCard`): what the API says it costs on the term, and the one thing to do with it. */
export interface PlanCardView {
  plan: Plan;
  option: PlanPriceOption;
  /** The plan's price for a month, for its credits (PREPAID-PLAN: monthly price less the fee). */
  monthlyPrice: string | null;
}

export function termLabelOf(
  term: Pick<BillingTerm, 'labelBn' | 'labelEn'> | null | undefined,
): string {
  if (!term) return '';
  return currentLanguage() === 'bn' ? term.labelBn : term.labelEn;
}

/** What a plan gives back on a term, as credits text, or null for a plan without credits. */
export function creditOf(card: PlanCardView, months: number): string | null {
  const credit = termCredit(card.plan, card.monthlyPrice, months, card.option.price);
  return creditsOf(credit) > 0 ? credit : null;
}

/**
 * The plans (G-05…G-08, G-21): the trial's days or the plan the shop is on, the terms, then every plan in rank order (Basic
 * first) with what it costs now and its one action. Taking, renewing, moving up or down opens its sheet; nothing is asked of
 * the server until the seller taps the amount. No pay-as-you-go card: there is none.
 */
export function PlansScreen(): React.JSX.Element {
  const hub = useHub();
  const navigation = useNavigation<NavigationProp<RootParams>>();
  const route = useRoute<RouteProp<RootParams, 'Plans'>>();
  const tenant = hub.me?.tenant ?? null;
  const terms = useLoad(
    () =>
      hub.billing
        .terms()
        .then((all) =>
          all.filter((term) => term.visible).sort((a, b) => a.displayOrder - b.displayOrder),
        ),
    [],
  );
  const plans = useLoad(() => hub.billing.plans(), []);
  const balance = useLoad(() => hub.billing.balance().catch(() => null), []);
  const wallets = useLoad(() => hub.billing.platformWallets().catch(() => []), []);
  // OQ-D1…OQ-D3: what the shop holds, for the head's line and a smaller plan's fits.
  const usage = useLoad(() => hub.billing.usage().catch(() => null), []);
  const [termId, setTermId] = useState<string | null>(null);
  const shownTerm = termId ?? tenant?.billingTerm?.id ?? terms.data?.[0]?.id ?? null;
  const monthTerm = terms.data?.find((term) => term.months === 1) ?? null;
  const prices = useLoad(
    () => (shownTerm === null ? Promise.resolve([]) : hub.billing.prices(shownTerm)),
    [shownTerm],
  );
  const monthPrices = useLoad(
    () => (monthTerm === null ? Promise.resolve([]) : hub.billing.prices(monthTerm.id)),
    [monthTerm?.id],
  );
  const [sheet, setSheet] = useState<{ kind: 'take' | 'up' | 'down'; card: PlanCardView } | null>(
    null,
  );
  const term = terms.data?.find((each) => each.id === shownTerm) ?? null;
  const cards = useMemo(
    () => cardsOf(plans.data ?? [], prices.data ?? [], monthPrices.data ?? [], term?.months ?? 1),
    [plans.data, prices.data, monthPrices.data, term?.months],
  );

  // Renew from Home or Billing: the plan's own card opens its sheet once the prices are in.
  const renewAsked = route.params?.renew === true;
  useEffect(() => {
    if (!renewAsked) return;
    const own = cards.find((card) => card.option.move === 'renewal');
    if (own) setSheet({ kind: 'take', card: own });
  }, [renewAsked, route.params?.at, cards.length]);

  const after = (text: string): void => {
    setSheet(null);
    hub.toast(text);
    hub.reloadHome();
    void hub.reloadMe();
    prices.reload();
    balance.reload();
  };

  return (
    <View style={styles.page}>
      <AppBar
        title={bw('planT')}
        onBack={() => {
          navigation.goBack();
        }}
      />
      <PlansBody
        state={tenant?.state ?? null}
        planName={tenant?.planName ?? null}
        termLabel={termLabelOf(tenant?.billingTerm)}
        periodEnd={tenant?.periodEnd ?? null}
        terms={terms.data ?? []}
        termId={shownTerm}
        cards={cards}
        held={usage.data ? heldOf(usage.data.metrics) : null}
        manage={allows(hub.viewer, 'payments:manage')}
        now={new Date()}
        onTerm={setTermId}
        onLink={(link, card) => {
          // OQ-D3: each extra's way to lower it: the products, the big files (OQ-F1, the app's own), the team.
          if (link === 'products')
            navigation.navigate('Tabs', { screen: 'shop', params: { section: 'products' } });
          else if (link === 'team') navigation.navigate('Team');
          else
            navigation.navigate('Files', {
              extra: filesExtraOf(
                card.option.overLimit ?? null,
                card.plan.name,
                card.plan.limits['storage_mb'] ?? null,
              ),
            });
        }}
        onAct={(card) => {
          const move = card.option.move;
          setSheet({
            kind: move === 'upgrade' ? 'up' : move === 'downgrade' ? 'down' : 'take',
            card,
          });
        }}
      />
      {sheet?.kind === 'take' && term ? (
        <TakeSheet
          card={sheet.card}
          term={term}
          trial={tenant?.state === 'trial'}
          balance={balance.data ?? null}
          wallets={providersOf(wallets.data ?? [])}
          onClose={() => {
            setSheet(null);
          }}
          onAmountChanged={prices.reload}
          onCredits={async (amount) => {
            const payment = await hub.billing.quote(sheet.card.plan.id, term.id, amount);
            await hub.billing.payFromCredits(payment.id);
            const me = await hub.reloadMe();
            const date = me?.tenant?.periodEnd ? dayMonth(me.tenant.periodEnd) : '';
            after(
              sheet.card.option.move === 'renewal'
                ? bw('plPaid', { date })
                : bw('planOn', { plan: sheet.card.plan.name, date }),
            );
          }}
          onWallet={async (amount, method) => {
            const payment = await hub.billing.quote(sheet.card.plan.id, term.id, amount);
            await hub.billing.openPage(payment.id, false, 'plan');
            const credit = creditOf(sheet.card, term.months);
            setSheet(null);
            navigation.navigate('Pay', {
              paymentId: payment.id,
              topUp: false,
              method,
              ...(credit !== null ? { creditNote: { plan: sheet.card.plan.name, credit } } : {}),
            });
          }}
        />
      ) : null}
      {sheet?.kind === 'up' && term ? (
        <UpgradeSheet
          card={sheet.card}
          term={term}
          currentPlan={tenant?.planName ?? ''}
          daysLeft={daysUntil(tenant?.periodEnd ?? null, new Date())}
          balance={balance.data ?? null}
          wallets={providersOf(wallets.data ?? [])}
          onClose={() => {
            setSheet(null);
          }}
          onAmountChanged={prices.reload}
          onCredits={async (amount) => {
            const quote = await hub.billing.quoteUpgrade(sheet.card.plan.id, term.id, amount);
            await hub.billing.upgradeFromCredits(quote.id);
            const me = await hub.reloadMe();
            const end = me?.tenant?.periodEnd ?? quote.periodEnd ?? null;
            after(bw('plUpgraded', { plan: sheet.card.plan.name, date: end ? dayMonth(end) : '' }));
          }}
          onWallet={async (amount) => {
            const quote = await hub.billing.quoteUpgrade(sheet.card.plan.id, term.id, amount);
            await hub.billing.openPage(quote.id, false, 'plan');
            setSheet(null);
            navigation.navigate('Pay', { paymentId: quote.id, topUp: false });
          }}
        />
      ) : null}
      {sheet?.kind === 'down' ? (
        <DowngradeSheet
          card={sheet.card}
          date={tenant?.periodEnd ? dayMonth(tenant.periodEnd) : ''}
          onClose={() => {
            setSheet(null);
          }}
          onConfirm={async () => {
            await hub.billing.scheduleDowngrade(sheet.card.plan.id);
            after(
              bw('dgDone', {
                date: tenant?.periodEnd ? dayMonth(tenant.periodEnd) : '',
                from: tenant?.planName ?? '',
                to: sheet.card.plan.name,
              }),
            );
          }}
        />
      ) : null}
    </View>
  );
}

/** The plans for sale (and the shop's own), in rank order, each with its price option on the shown term. */
export function cardsOf(
  plans: readonly Plan[],
  prices: readonly PlanPriceOption[],
  monthPrices: readonly PlanPriceOption[],
  months: number,
): PlanCardView[] {
  return [...plans]
    .sort((a, b) => a.rank - b.rank)
    .flatMap((plan) => {
      const option = prices.find((each) => each.planId === plan.id);
      if (!option) return [];
      if (!plan.forSale && option.move !== 'renewal') return [];
      const month = monthPrices.find((each) => each.planId === plan.id)?.price ?? null;
      return [{ plan, option, monthlyPrice: month ?? (months === 1 ? option.price : null) }];
    });
}

/** G-05, G-07, G-08, G-21 as drawn, from their values (the preview build shows them with the sketch's). */
export function PlansBody(props: {
  state: string | null;
  planName: string | null;
  termLabel: string;
  periodEnd: string | null;
  terms: BillingTerm[];
  termId: string | null;
  cards: PlanCardView[];
  /** OQ-D1: what the shop holds, for the head's line and a smaller plan's fits; null while unknown. */
  held?: { products: number | null; storageMb: number | null; staff: number | null } | null;
  manage: boolean;
  now: Date;
  onTerm: (id: string) => void;
  onLink?: (link: DownLine['link'], card: PlanCardView) => void;
  onAct: (card: PlanCardView) => void;
}): React.JSX.Element {
  const insets = useSafeAreaInsets();
  // OQ-D1: with a smaller plan to move to, the head says what the shop holds (the box counts past it).
  const smaller = props.cards.some((card) => card.option.move === 'downgrade');
  const held = props.held ?? null;
  const scroll = useRef<{ scrollTo: (to: { y: number; animated: boolean }) => void } | null>(null);
  const [cardsAt, setCardsAt] = useState(0);
  const months = props.terms.find((term) => term.id === props.termId)?.months ?? 1;
  // The owner (2026-12-11): every card lists what the plan gives, as the web's and lytro.app's cards do, from the same
  // shared builder, with the same flags across all the cards shown.
  const builder = new PlanCardLines(currentLanguage());
  const flags = builder.flagsOf(props.cards.map((card) => card.plan as PlanCardPlan));
  // The ONE amber action: the first plan that gives credits (Basic), else the suggested one.
  const amberId =
    props.cards.find((card) => card.option.move === 'purchase' && creditOf(card, months) !== null)
      ?.plan.id ??
    props.cards.find((card) => card.option.move === 'purchase' && card.plan.suggested === true)
      ?.plan.id ??
    null;
  return (
    <ScrollView
      ref={(view) => {
        scroll.current = view;
      }}
      contentContainerStyle={{ paddingBottom: 24 + insets.bottom }}
    >
      {props.state === 'read_only' ? (
        <>
          <Banner tone="red" icon="lock" text={bw('readOnlyBar')} />
          <Card style={styles.roCard}>
            <T size={12.5} color={color.onSurfaceVariant}>
              {bw('shop')}
            </T>
            <View style={styles.titleRow}>
              <T size={17} weight={700}>
                {bw('readOnly')}
              </T>
              <Pill label={bw('storefrontOffline')} tone="r" />
            </View>
            <T size={13.5} line={1.5} style={{ marginTop: 6 }}>
              {bw('readOnlyLine')}
            </T>
          </Card>
          <View style={{ paddingHorizontal: 16, paddingBottom: 12 }}>
            <WideBtn
              label={bw('takeAPlan')}
              onPress={() => {
                scroll.current?.scrollTo({ y: cardsAt, animated: true });
              }}
            />
          </View>
        </>
      ) : props.state === 'trial' ? (
        <Card tonal style={styles.head}>
          <View>
            <T size={12.5} color={color.onSurfaceVariant}>
              {bw('trialDaysLeft')}
            </T>
            <T size={22} weight={700}>
              {String(daysUntil(props.periodEnd, props.now))}
            </T>
          </View>
          <T size={12.5} color={color.onSurfaceVariant} style={{ textAlign: 'right' }}>
            {bw('thenAPlan')}
          </T>
        </Card>
      ) : props.planName ? (
        <Card style={styles.mine} tonal={smaller && held !== null}>
          <T size={12.5} color={color.onSurfaceVariant}>
            {bw('currentPlan')}
          </T>
          <T size={17} weight={700}>
            {props.termLabel ? `${props.planName} · ${props.termLabel}` : props.planName}
          </T>
          {smaller && held !== null ? (
            <T size={13} style={{ marginTop: 4 }}>
              {ow('headHeld', {
                products: held.products ?? 0,
                mb: held.storageMb ?? 0,
                staff: held.staff ?? 0,
              })}
            </T>
          ) : null}
        </Card>
      ) : null}
      <View
        onLayout={(event) => {
          setCardsAt(event.nativeEvent.layout.y);
        }}
      >
        {props.terms.length > 1 ? (
          <Segs
            items={props.terms.map((term) => ({ key: term.id, label: termLabelOf(term) }))}
            on={props.termId}
            onPick={props.onTerm}
          />
        ) : null}
      </View>
      {props.cards.map((card) => (
        <PlanCard
          key={card.plan.id}
          card={card}
          months={months}
          termLabel={termLabelOf(props.terms.find((term) => term.id === props.termId))}
          details={builder.card(card.plan as PlanCardPlan, flags)}
          held={held}
          periodEnd={props.periodEnd}
          onLink={props.onLink}
          trial={props.state === 'trial'}
          manage={props.manage}
          amber={card.plan.id === amberId}
          onAct={() => {
            props.onAct(card);
          }}
        />
      ))}
    </ScrollView>
  );
}

function PlanCard(props: {
  card: PlanCardView;
  months: number;
  termLabel: string;
  details: { lines: PlanCardLine[]; more: PlanCardLine[] };
  trial: boolean;
  manage: boolean;
  amber: boolean;
  held: { products: number | null; storageMb: number | null; staff: number | null } | null;
  periodEnd: string | null;
  onLink?: ((link: DownLine['link'], card: PlanCardView) => void) | undefined;
  onAct: () => void;
}): React.JSX.Element {
  const { plan, option } = props.card;
  const credit = creditOf(props.card, props.months);
  const current = option.move === 'renewal' && !props.trial;
  const perMonth = Math.round(Number(option.price) / Math.max(1, props.months));
  // Decision 19: a card lists what the plan includes only, no fee line (Basic's order and product fees went, 16).
  const lines =
    props.months > 1
      ? credit !== null
        ? bw('together', { total: taka(option.price) })
        : taka(option.price)
      : '';
  const act = actOf(option, props.manage, props.trial);
  // OQ-D1…OQ-D3: a smaller plan says when it comes, and what stays extra on it (or that it all fits).
  const down = option.move === 'downgrade';
  const box = down
    ? downBoxOf(option.overLimit ?? null, {
        price: option.price,
        plan: plan.name,
      })
    : null;
  const fits =
    down && box === null && props.held
      ? fitLinesOf(props.held, {
          products: typeof plan.limits['products'] === 'number' ? plan.limits['products'] : null,
          storageMb:
            typeof plan.limits['storage_mb'] === 'number' ? plan.limits['storage_mb'] : null,
          staff: typeof plan.limits['staff'] === 'number' ? plan.limits['staff'] : null,
        })
      : [];
  return (
    <Card style={[styles.planCard, current ? styles.planCardOn : null]}>
      <View style={styles.planTop}>
        <View style={styles.titleRow}>
          <T size={16} weight={700}>
            {props.months > 1 ? `${plan.name} · ${props.termLabel}` : plan.name}
          </T>
          {credit !== null ? <Pill label={bw('badgeNew')} tone="new" /> : null}
          {current ? <Pill label={bw('badgeCurrent')} tone="c" /> : null}
        </View>
        <T size={17} weight={700}>
          {taka(perMonth)}
          <T size={12.5} color={color.onSurfaceVariant}>
            {bw('perMonth')}
          </T>
        </T>
      </View>
      {credit !== null ? (
        <View style={styles.creditBox}>
          <Icon name="add" size={16} color="#043b36" />
          {/* The sketch's box is a flex row: the words around the figure sit 6dp from it. */}
          {creditPieces(credit, props.months).map((piece, index) => (
            <T key={index} size={13} weight={600} color="#043b36">
              {piece}
            </T>
          ))}
        </View>
      ) : null}
      {lines !== '' ? (
        <T size={12.5} color={color.onSurfaceVariant} line={1.5} style={{ marginTop: 6 }}>
          {lines}
        </T>
      ) : null}
      <View style={styles.planLines}>
        {props.details.lines.map((line, index) => (
          <PlanLine key={`l${String(index)}`} line={line} />
        ))}
        {props.details.more.map((line, index) => (
          <PlanLine key={`m${String(index)}`} line={line} quiet />
        ))}
      </View>
      {act ? (
        <View style={{ marginTop: 10 }}>
          <Btn
            small
            label={down ? ow('dMove', { to: locative(plan.name) }) : act.label}
            tone={
              props.amber && act.label === bw('takeIt', { plan: plan.name }) ? 'amber' : 'outline'
            }
            disabled={act.disabled}
            onPress={props.onAct}
            style={{ alignSelf: 'stretch' }}
          />
          {down && props.periodEnd ? (
            <T size={12.5} line={1.5} color={color.onSurfaceVariant} style={{ marginTop: 8 }}>
              {ow('dWhen', { date: dayMonth(props.periodEnd), to: locative(plan.name) })}
            </T>
          ) : null}
          {box ? (
            <DownBox
              {...box}
              onLink={(link) => {
                props.onLink?.(link, props.card);
              }}
            />
          ) : fits.length > 0 ? (
            <FitLines lines={fits} />
          ) : null}
        </View>
      ) : null}
    </Card>
  );
}

/** One of a card's lines: ticked when the plan has it, crossed out when it doesn't (the web's and lytro.app's cards). */
function PlanLine(props: { line: PlanCardLine; quiet?: boolean }): React.JSX.Element {
  const on = props.line.on;
  return (
    <View style={styles.planLine}>
      <Icon
        name={on ? 'check' : 'close'}
        size={props.quiet ? 14 : 16}
        color={on ? color.primary : color.outline}
      />
      <T
        size={props.quiet ? 12 : 13}
        color={on ? (props.quiet ? color.onSurfaceVariant : color.onSurface) : color.outline}
        line={1.45}
        style={[{ flex: 1 }, on ? null : { textDecorationLine: 'line-through' }]}
      >
        {props.line.text}
      </T>
    </View>
  );
}

/** A plan's credit line in its three pieces (the words, the figure, the words), as the sketch's flex row lays them. */
function creditPieces(credit: string, months: number): string[] {
  const line =
    months > 1
      ? bw('creditTerm', { months, credits: credits(credit) })
      : bw('creditMonthly', { credits: credits(credit) });
  const figure = creditsOf(credit).toLocaleString('en-US');
  const at = line.indexOf(figure);
  if (at < 0) return [line];
  return [line.slice(0, at).trim(), figure, line.slice(at + figure.length).trim()].filter(
    (piece) => piece !== '',
  );
}

/** The one thing a card offers, from its `move` (the server decides it); none to a viewer who can't pay. */
export function actOf(
  option: PlanPriceOption,
  manage: boolean,
  trial: boolean,
): { label: string; disabled: boolean } | null {
  if (!manage) return null;
  switch (option.move) {
    case 'renewal':
      return trial ? { label: bw('takeIt', { plan: option.planName }), disabled: false } : null;
    case 'purchase':
      return { label: bw('takeIt', { plan: option.planName }), disabled: false };
    case 'upgrade':
      return {
        label: bw('goTo', { plan: option.planName }),
        disabled: option.amount === null || option.blockedBy !== null,
      };
    case 'downgrade':
      return { label: bw('moveDown'), disabled: option.blockedBy !== null };
  }
}

/**
 * G-06, G-07 (and renewing): what the amount buys — the fee and the credits for a plan that gives them — and how to pay it.
 * A plan that gives credits is paid by wallet only, its credits after the check; another plan also from top-up credits.
 */
export function TakeSheet(props: {
  card: PlanCardView;
  term: BillingTerm;
  /** A trial's first plan is taken, never renewed (OQ-T1: "বেসিক নিন"). */
  trial?: boolean;
  balance: Balance | null;
  wallets: readonly string[];
  onClose: () => void;
  onAmountChanged: () => void;
  onCredits: (amount: number) => Promise<void>;
  onWallet: (amount: number, method: string) => Promise<void>;
}): React.JSX.Element {
  const { plan, option } = props.card;
  const [changed, setChanged] = useState<string | null>(null);
  const amount = changed ?? option.amount ?? option.price;
  const pay = planPayOptions(plan, Number(amount), props.balance);
  const [choice, setChoice] = useState<string | null>(null);
  const chosen = choice ?? (pay.enough ? 'credits' : (props.wallets[0] ?? null));
  const credit = creditOf(props.card, props.term.months);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const prepaid = Number(props.balance?.prepaid ?? 0) > 0;
  // RF-2, OQ-D10 (OQ-R1, OQ-R2, OQ-T1): past the plan's limits, the extra's lines and how it is paid.
  const extra = renewViewOf(option.overLimit ?? null, {
    planLine: `${plan.name} · ${termLabelOf(props.term)}`,
    price: option.price,
    amount,
    plan: plan.name,
    renew: option.move === 'renewal' && props.trial !== true,
  });
  const commit = (): void => {
    if (chosen === null) return;
    setBusy(true);
    setError(null);
    const done =
      chosen === 'credits'
        ? props.onCredits(Number(amount))
        : props.onWallet(Number(amount), chosen);
    done
      .catch((failure: unknown) => {
        const now = changedAmount(failure);
        if (now !== null) {
          setChanged(now);
          props.onAmountChanged();
        } else setError(failureOf(failure).text);
      })
      .finally(() => {
        setBusy(false);
      });
  };
  return (
    <Sheet
      open
      onClose={props.onClose}
      title={
        extra
          ? extra.title
          : props.term.months > 1
            ? bw('sheetTakeTerm', { plan: plan.name, term: termLabelOf(props.term) })
            : bw('sheetTake', { plan: plan.name, amount: taka(amount) })
      }
      scroll
    >
      {changed ? (
        <Note kind="info" icon="warn">
          {bw('amountChanged', { amount: taka(changed) })}
        </Note>
      ) : null}
      {extra ? (
        <>
          <View style={styles.kvs}>
            {extra.rows.map((row) => (
              <SheetLine key={row.k} row={row} />
            ))}
          </View>
          {extra.covered ? (
            <T size={12.5} color={color.onSurfaceVariant} style={styles.extraHave}>
              {extra.note}
            </T>
          ) : (
            <Note kind="info" icon="info">
              {extra.note}
            </Note>
          )}
        </>
      ) : (
        <View style={styles.kvs}>
          <Kv k={`${plan.name} · ${termLabelOf(props.term)}`} v={taka(amount)} />
          {credit !== null ? (
            <>
              <Kv k={bw('lytroFee')} v={taka(Math.max(0, Number(amount) - Number(credit)))} />
              <Kv k={bw('youGet')} v={credits(credit)} />
            </>
          ) : null}
        </View>
      )}
      {pay.credits ? (
        <Opt
          on={chosen === 'credits'}
          disabled={!pay.enough}
          title={bw('fromCredits')}
          sub={creditsSub(pay.payable, Number(amount), prepaid, props.wallets)}
          onPress={() => {
            setChoice('credits');
          }}
        />
      ) : null}
      {props.wallets.map((method) => (
        <Opt
          key={method}
          on={chosen === method}
          mark={method}
          title={walletName(method)}
          sub={bw('sendMoneyLine')}
          onPress={() => {
            setChoice(method);
          }}
        />
      ))}
      <T size={12.5} color={color.onSurfaceVariant} line={1.5} style={styles.sheetNote}>
        {credit !== null
          ? bw('creditsPlanNo', { plan: genitive(plan.name) })
          : prepaid
            ? bw('prepaidNoPlan')
            : ''}
      </T>
      {error ? (
        <Note kind="err" icon="warn">
          {error}
        </Note>
      ) : null}
      <View style={{ paddingHorizontal: 16 }}>
        <WideBtn
          label={
            chosen === 'credits'
              ? bw('payWith', { amount: credits(amount) })
              : bw('payAmount', { amount: taka(amount) })
          }
          busy={busy}
          disabled={chosen === null}
          onPress={commit}
        />
      </View>
    </Sheet>
  );
}

function creditsSub(
  payable: number | null,
  amount: number,
  prepaid: boolean,
  wallets: readonly string[],
): string {
  if (payable === null) return bw('creditsLow', { wallets: walletsOr(wallets) });
  const has = bw(prepaid ? 'planPayable' : 'creditsHas', { amount: credits(payable) });
  return payable >= amount ? has : `${has} · ${bw('creditsLow', { wallets: walletsOr(wallets) })}`;
}

/**
 * G-08: a move up. The price, the unused days' fee taken off, what is due, and how: top-up credits only ("প্ল্যানে দেওয়া
 * যাবে N ক্রেডিট পর্যন্ত"; a plan's own credits never pay a plan) or a wallet.
 */
export function UpgradeSheet(props: {
  card: PlanCardView;
  term: BillingTerm;
  currentPlan: string;
  daysLeft: number;
  balance: Balance | null;
  wallets: readonly string[];
  onClose: () => void;
  onAmountChanged: () => void;
  onCredits: (amount: number) => Promise<void>;
  onWallet: (amount: number) => Promise<void>;
}): React.JSX.Element {
  const { option } = props.card;
  const [changed, setChanged] = useState<string | null>(null);
  const amount = Number(changed ?? option.amount ?? option.price);
  const payable = planPayable(props.balance);
  const enough = payable !== null && payable >= amount;
  const [choice, setChoice] = useState<'credits' | 'wallet' | null>(null);
  const chosen = choice ?? (enough ? 'credits' : 'wallet');
  const prepaid = Number(props.balance?.prepaid ?? 0) > 0;
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const credit = Number(option.credit ?? 0);
  return (
    <Sheet open onClose={props.onClose} title={bw('goTo', { plan: option.planName })} scroll>
      {changed ? (
        <Note kind="info" icon="warn">
          {bw('amountChanged', { amount: taka(changed) })}
        </Note>
      ) : null}
      <View style={styles.kvs}>
        <Kv k={`${option.planName} · ${termLabelOf(props.term)}`} v={taka(option.price)} />
        {credit > 0 ? (
          <Kv
            k={bw('unusedFee', { plan: props.currentPlan, n: props.daysLeft })}
            v={`−${taka(credit)}`}
          />
        ) : null}
        <Kv k={bw('dueNow')} v={taka(amount)} />
      </View>
      <Opt
        on={chosen === 'credits'}
        disabled={!enough}
        title={bw('byCredits', { credits: credits(amount) })}
        sub={
          payable === null
            ? ''
            : bw(prepaid ? 'planPayable' : 'creditsHas', { amount: credits(payable) })
        }
        onPress={() => {
          setChoice('credits');
        }}
      />
      <Opt
        on={chosen === 'wallet'}
        title={
          <View style={{ flexDirection: 'row', gap: 6, flexWrap: 'wrap' }}>
            {props.wallets.map((method) => (
              <PayChip key={method} method={method} />
            ))}
          </View>
        }
        onPress={() => {
          setChoice('wallet');
        }}
      />
      <T size={12.5} color={color.onSurfaceVariant} line={1.5} style={styles.sheetNote}>
        {[prepaid ? bw('prepaidNoPlan') : '', chosen === 'credits' ? bw('startsNow') : '']
          .filter((part) => part !== '')
          .join(' ')}
      </T>
      {error ? (
        <Note kind="err" icon="warn">
          {error}
        </Note>
      ) : null}
      <View style={{ paddingHorizontal: 16 }}>
        <WideBtn
          label={bw('goTo', { plan: option.planName })}
          busy={busy}
          onPress={() => {
            setBusy(true);
            setError(null);
            (chosen === 'credits' ? props.onCredits(amount) : props.onWallet(amount))
              .catch((failure: unknown) => {
                const now = changedAmount(failure);
                if (now !== null) {
                  setChanged(now);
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

/** E-07's move down: at the period's end, nothing changes or is charged before it. */
function DowngradeSheet(props: {
  card: PlanCardView;
  date: string;
  onClose: () => void;
  onConfirm: () => Promise<void>;
}): React.JSX.Element {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  return (
    <Sheet
      open
      onClose={props.onClose}
      title={bw('dgTitle', { plan: props.card.plan.name })}
      sub={bw('dgWhen', { date: props.date })}
    >
      {error ? (
        <Note kind="err" icon="warn">
          {error}
        </Note>
      ) : null}
      <View style={{ paddingHorizontal: 16 }}>
        <WideBtn
          label={bw('dgConfirm', { date: props.date })}
          busy={busy}
          onPress={() => {
            setBusy(true);
            props
              .onConfirm()
              .catch((failure: unknown) => {
                setError(failureOf(failure).text);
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

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: color.surface },
  head: {
    marginHorizontal: 16,
    marginBottom: 12,
    paddingVertical: 12,
    paddingHorizontal: 14,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  mine: { marginHorizontal: 16, marginBottom: 12, paddingVertical: 12, paddingHorizontal: 14 },
  roCard: { marginHorizontal: 16, marginVertical: 12, padding: 14 },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  planCard: { marginHorizontal: 16, marginBottom: 10, paddingVertical: 12, paddingHorizontal: 14 },
  planLines: { marginTop: 8, gap: 4 },
  planLine: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  planCardOn: {
    borderWidth: 2,
    borderColor: color.primary,
    paddingVertical: 10,
    paddingHorizontal: 12,
  },
  planTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  creditBox: {
    marginTop: 8,
    paddingVertical: 7,
    paddingHorizontal: 10,
    borderRadius: 10,
    backgroundColor: '#e6f4f1',
    flexDirection: 'row',
    gap: 6,
    alignItems: 'center',
  },
  kvs: { paddingHorizontal: 20, paddingBottom: 8 },
  extraHave: { paddingHorizontal: 20, paddingBottom: 10 },
  sheetNote: { paddingTop: 2, paddingHorizontal: 20, paddingBottom: 12 },
});

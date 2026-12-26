import { useState } from 'react';
import { Link } from '@tanstack/react-router';
import { useTranslation } from 'react-i18next';
import { IdentityKind, Permission, RateKey, UsageMetric } from '@lytronix/validators';
import { useAddonOffers } from '@/api/addons';
import { useCurrentRates } from '@/api/balance';
import { useIdentities } from '@/api/identities';
import { usePlans } from '@/api/billing';
import { useOverQuota } from '@/api/over-quota';
import { useUsage } from '@/api/usage';
import { ErrorBanner } from '@/components/error-banner';
import { Banner } from '@/components/ui/banner';
import { Card } from '@/components/ui/card';
import { formatDayMonth, formatShortDay } from '@/lib/dates';
import { allows } from '@/shell/hubs';
import { useShell } from '@/shell/shell-context';
import { ShellPage } from '@/shell/shell-page';
import type { ShopUsage } from '@/types/usage';
import { AutoBuyCard } from './auto-buy-card';
import { PerUseCard } from './per-use-card';
import { readsOf, readsOffer, readsPercent } from './per-use';
import { BannerLinkTo, DayChart, MetricRow } from './usage-parts';
import {
  bannerOf,
  cycleDays,
  drawnUsage,
  lastDayOf,
  raiseItems,
  type Channels,
} from './usage-words';
import { creditsNow } from '@/lib/money';
import { UnlockAllDialog } from '@/views/orders/quota-lock';
import { AutoUnlockSwitch, LockedBanner, StorageFullCard } from './over-quota-parts';
import { overRaise, overSuffix } from './over-quota-words';

/**
 * Usage (TENANT-DASHBOARD-DESIGN §7.24, the prototype's `usage` with Part 10's states): the cycle's dates, the one
 * banner for the metric nearest its stop, every metric against its limit with the run-out date and the ways to more
 * room, the auto-buy switch with what auto-buy did, and requests a day. Media bandwidth is no limit (D9-31).
 */
export function UsageView(): React.JSX.Element {
  const { t, i18n } = useTranslation('money');
  const { viewer, slug } = useShell();
  const canManage = allows(viewer, [Permission.PaymentsManage]);
  const usage = useUsage();
  const offers = useAddonOffers();
  // Only an owner is told by email and SMS; staff see the banner without the channels (LIM-01).
  const identities = useIdentities({ enabled: viewer.isOwner });
  const rates = useCurrentRates({ enabled: allows(viewer, [Permission.BalanceRead]) });
  // OVER-QUOTA-ORDERS-DESIGN OQ-8, OQ-14, OQ-P7, OQ-S9: the locked orders, the rates past the plan, the switch.
  const summary = useOverQuota().data;
  const plans = usePlans();
  const [unlocking, setUnlocking] = useState(false);

  const data = usage.data ? drawnUsage(usage.data) : undefined;
  const offered = offers.data ?? [];
  const kinds = identities.data?.identities.map((identity) => identity.kind) ?? [];
  const channels: Channels | null = viewer.isOwner
    ? { email: kinds.includes(IdentityKind.Email), phone: kinds.includes(IdentityKind.Phone) }
    : null;
  const rateOf = (key: RateKey) => rates.data?.find((rate) => rate.key === key)?.value;
  const smsRate = rateOf(RateKey.SmsPerUnit);
  // OQ-P7, OQ-S9, decision 22: what a product, an MB and a seat past the plan cost -- the summary's rates, else the
  // platform's (someone who may read the balance but not the orders).
  const product = summary?.rates.product ?? rateOf(RateKey.OverLimitProduct);
  const mb = summary?.rates.mb ?? rateOf(RateKey.StoragePerMb);
  const seat = summary?.rates.seat ?? rateOf(RateKey.OverLimitSeat);
  const banner = data
    ? bannerOf(data, {
        t,
        language: i18n.language,
        offers: offered,
        canManage,
        channels,
        smsRate: smsRate ? creditsNow(smsRate) : null,
        overLimit:
          product !== undefined && mb !== undefined && seat !== undefined
            ? { product: creditsNow(product), mb: creditsNow(mb), seat: creditsNow(seat) }
            : null,
      })
    : null;
  const locked = summary !== undefined && summary.orders.locked > 0;
  // OQ-S9 (`oq-storage`): storage full is a card with its ways, in the banner's place.
  const storageFull = data?.metrics.find(
    (figure) =>
      figure.metric === UsageMetric.Storage && figure.limit !== null && figure.used >= figure.limit,
  );
  // PLN-20 (Part 37's `p37-usage-low`): the reads pack at 90%, said in place of a warning that isn't a stop.
  const reads = readsOf(data);
  const readsAt = reads ? readsPercent(reads) : null;
  const readsLow = reads?.allowance && readsAt !== null && readsAt >= 90 && banner?.tone !== 'bad';
  const readsBuy = readsOffer(offered);

  return (
    <ShellPage>
      {usage.isError ? <ErrorBanner error={usage.error} /> : null}
      {data ? (
        <>
          <p className="num text-[14px] text-fg-muted">
            {t('uCycle', {
              from: formatDayMonth(data.cycleStart),
              to: formatDayMonth(lastDayOf(data)),
            })}
          </p>
          {locked ? (
            <LockedBanner summary={summary} />
          ) : storageFull && summary ? (
            <StorageFullCard
              summary={summary}
              figure={storageFull}
              offers={offered}
              canManage={canManage}
            />
          ) : null}
          {locked || (storageFull && summary) ? null : readsLow && reads.allowance ? (
            <Banner
              tone="warn"
              action={
                canManage && readsBuy ? (
                  <Link
                    to="/$shop/addons"
                    params={{ shop: slug }}
                    search={{ buy: readsBuy.addon.key }}
                    className="text-primary"
                  >
                    {t('p37RdBuy', { n: readsBuy.addon.unitSize ?? 0 })}
                  </Link>
                ) : undefined
              }
            >
              {t('p37UReadsLow', {
                p: readsAt,
                n: reads.allowance.left,
                d: formatShortDay(reads.allowance.endsAt, i18n.language),
                r: creditsNow(reads.rate),
              })}
            </Banner>
          ) : banner ? (
            <Banner
              tone={banner.tone}
              action={banner.link ? <BannerLinkTo link={banner.link} /> : undefined}
            >
              {banner.text}
            </Banner>
          ) : null}
          <Card flush>
            {data.metrics.map((figure) => (
              <MetricRow
                key={figure.metric}
                figure={figure}
                raise={
                  overRaise(figure, summary, {
                    usual: raiseItems(data, figure, offered, t, i18n.language),
                    offers: offered,
                    plans: plans.data ?? [],
                    t,
                  }) ?? raiseItems(data, figure, offered, t, i18n.language)
                }
                suffix={overSuffix(figure, summary, t, i18n.language)}
                onUnlockAll={() => {
                  setUnlocking(true);
                }}
              >
                {/* OQ-8: a paid plan's month only; a trial takes a plan, never credits (OQ-5). */}
                {summary && !summary.orders.trial && figure.metric === UsageMetric.OrdersMonthly ? (
                  <AutoUnlockSwitch summary={summary} />
                ) : null}
              </MetricRow>
            ))}
          </Card>
          {reads ? <PerUseCard reads={reads} offers={offered} /> : null}
          <AutoBuyCard usage={data} canManage={canManage} help="uAutoBuyHelp" />
          <DayCharts usage={data} />
          {summary && unlocking ? (
            <UnlockAllDialog
              summary={summary}
              open={unlocking}
              onClose={() => {
                setUnlocking(false);
              }}
            />
          ) : null}
        </>
      ) : null}
    </ShellPage>
  );
}

/** Requests a day (Slice 11.5a.2), the cycle's days so far. */
function DayCharts({ usage }: { usage: ShopUsage }): React.JSX.Element {
  const { t } = useTranslation('money');
  const requests = cycleDays(
    usage,
    usage.requestDays.map((each) => ({ day: each.day, value: each.requests })),
  );
  return (
    <DayChart
      title={t('uRequestsDay')}
      bars={requests}
      first={formatDayMonth(usage.cycleStart)}
      todayFigure={(requests.at(-1)?.value ?? 0).toLocaleString('en-US')}
    />
  );
}

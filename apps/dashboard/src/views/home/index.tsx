import { useState } from 'react';
import { Link } from '@tanstack/react-router';
import { useTranslation } from 'react-i18next';
import { Permission } from '@lytronix/validators';
import { useHome } from '@/api/home';
import { OwnShopLinkCard } from '@/components/own-shop-link';
import { SamplesCard } from '@/components/samples-card';
import { Banner } from '@/components/ui/banner';
import { Button } from '@/components/ui/button';
import { useErrorText } from '@/hooks/use-error-text';
import { allows } from '@/shell/hubs';
import { useShell } from '@/shell/shell-context';
import { ShellPage } from '@/shell/shell-page';
import { doneOf, totalOf } from './checklist';
import { FairUseCard } from './fair-use-card';
import { HandoverWelcome } from './handover-welcome';
import { JobQueue } from './job-queue';
import { FunnelCard } from './funnel-card';
import { NowTiles, TilesSkeleton, TodayTiles } from './now-tiles';
import { OwnShopCard } from './own-shop-card';
import { SetupChecklist, SetupDone } from './setup-checklist';
import { QuotaHomeCard } from '@/views/orders/quota-lock';

const LINK_CARD = 'shop-link';

/**
 * Home (TENANT-DASHBOARD-DESIGN §7.1, the prototype's `home`): what needs the person, in order, and the shop's numbers
 * without a chart, from GET /home in one read. A key spending fast is a banner above it all (RTE-12). On a desktop the
 * queue takes the wide column and the figures, the folded checklist and the link card the 340 px one. The owner's
 * set-up checklist opens the page until its first group is done, then folds into the side column. The onboarding ease
 * (ONBOARDING-FLOW-DESIGN §7.2, the sketch's `oe-home`, the owner 2026-11-30) heads it with the shop's link in bold (the
 * install row inside it, after শপটা দেখুন), replacing the old link card and the row on top, then "আপনার শপ আপনার মতো
 * সাজান" for whoever may change the shop's settings, then the sample products' card while the shop shows them.
 */
export function Home(): React.JSX.Element {
  const { t } = useTranslation('home');
  const errorText = useErrorText();
  const { slug, viewer } = useShell();
  const home = useHome();
  const [opened, setOpened] = useState(false);
  const data = home.data;
  const checklist = data?.checklist ?? null;
  const complete = checklist !== null && doneOf(checklist) === totalOf(checklist);

  return (
    <ShellPage title={null}>
      {/* OPERATOR-CREATED-SHOPS-PLAN CS-8: once, right after the seller's first sign-in to a shop Lytro set up. */}
      <HandoverWelcome slug={slug} shareTarget={LINK_CARD} />
      {/* PAYG-FAIR-USE-PLAN PF-13: the paused storefront's activation, and a trial's warnings on days 25 and 29. */}
      <FairUseCard />
      {data?.fastSpendAlertedAt ? (
        <Banner
          tone="warn"
          action={
            <Link to="/$shop/settings" params={{ shop: slug }}>
              {t('wSeeKeys')}
            </Link>
          }
        >
          {t('fastSpend')}
        </Banner>
      ) : null}
      {home.isError ? (
        <Banner
          tone="bad"
          action={
            <Button
              tone="ghost"
              size="xs"
              onClick={() => {
                void home.refetch();
              }}
            >
              {t('retry')}
            </Button>
          }
        >
          {errorText(home.error)}
        </Banner>
      ) : null}
      {/* OVER-QUOTA-ORDERS-DESIGN OQ-12 (the sketch's `oq-home`): on a phone the locked orders' card comes first, the
          moment Home opens; on a computer it heads the first column. */}
      <QuotaHomeCard className="lg:hidden" />
      {/* §7.2: the shop's link, with the app's install row inside it (the owner's, as the checklist is). */}
      <OwnShopLinkCard id={LINK_CARD} />
      {allows(viewer, [Permission.SettingsManage]) ? <OwnShopCard /> : null}
      {/* §7.2: the sample products, said once, until the seller removes them (the sketch's `oe-home`). */}
      <SamplesCard />
      <div className="flex flex-col gap-section lg:grid lg:grid-cols-[1fr_340px] lg:items-start lg:gap-columns">
        <div className="flex min-w-0 flex-col gap-section">
          <QuotaHomeCard className="hidden lg:block" />
          {checklist && (!complete || opened) ? (
            <SetupChecklist
              checklist={checklist}
              shareTarget={LINK_CARD}
              tutorialsHead={data?.tutorialsHead ?? null}
            />
          ) : null}
          <JobQueue home={data} />
        </div>
        <div className="flex min-w-0 flex-col gap-section">
          {data ? <TodayTiles home={data} /> : null}
          {/* MORE-ORDERS-PLAN MO-6: from visit to order, after the day's figures. */}
          {data ? <FunnelCard home={data} shareTarget={LINK_CARD} /> : null}
          {data ? <NowTiles home={data} /> : null}
          {!data && !home.isError ? <TilesSkeleton /> : null}
          {complete && !opened ? (
            <SetupDone
              onOpen={() => {
                setOpened(true);
              }}
            />
          ) : null}
        </div>
      </div>
    </ShellPage>
  );
}

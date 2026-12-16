import { useNavigation, type NavigationProp } from '@react-navigation/native';
import { StyleSheet, View } from 'react-native';
import { creditsOf } from '@lytronix/validators/common';
import { useHub, useLoad, type RootParams } from '../../hub/hub-context';
import { T } from '../../hub/ui/kit';
import { color } from '../../ui/theme';
import { CreditCoin } from '../credit-coin';
import type { UsageFigure } from '../model';
import { credits, dayMonth, daysUntil, genitive, monthlyCreditOf } from '../rules';
import { Banner, Kv, MenuPage, Meter, Pill, Sec, WideBtn } from '../ui';
import { figureOf, metersOf } from './extras';
import { termLabelOf } from './plans';

/**
 * PL-02 and PL-08 (PLAY-RELEASE-PLAN §2, the owner's "Status only"): the Google Play build's plan page. The plan and its
 * term, its end, the credits and what the plan gives each month, and this month's use -- no other plans, no prices,
 * nothing to take or renew. A read-only shop's page says so, and its one button opens Lytro's chat (decision 5).
 */
export function PlanStatusScreen(): React.JSX.Element {
  const hub = useHub();
  const navigation = useNavigation<NavigationProp<RootParams>>();
  const usage = useLoad(() => hub.billing.usage(), []);
  const balance = useLoad(() => hub.billing.balance(), []);
  // What the plan gives back each month: the shop's own plan on the 1-month term, less Lytro's fee (PREPAID-PLAN).
  const monthly = useLoad(async () => {
    const [plans, terms] = await Promise.all([hub.billing.plans(), hub.billing.terms()]);
    const month = terms.find((term) => term.months === 1);
    if (!month) return null;
    return monthlyCreditOf(plans, await hub.billing.prices(month.id));
  }, []);
  return (
    <PlanStatusBody
      tenant={hub.me?.tenant ?? null}
      metrics={usage.data?.metrics ?? []}
      balance={balance.data ?? null}
      monthlyCredit={monthly.data ?? null}
      now={new Date()}
      onSupport={() => {
        navigation.navigate('Chat');
      }}
    />
  );
}

/** PL-02 and PL-08 as drawn, from their values alone (the preview build shows them with the sketch's). */
export function PlanStatusBody(props: {
  tenant: {
    state: string;
    periodEnd: string | null;
    planName?: string | null;
    billingTerm?: { labelBn: string; labelEn: string } | null;
  } | null;
  metrics: readonly UsageFigure[];
  balance: { amount: string } | null;
  /** The credits the plan gives each month, in taka ("50.00" is 5,000), or null for a plan without them. */
  monthlyCredit: string | null;
  now: Date;
  onSupport: () => void;
}): React.JSX.Element {
  const { tenant } = props;
  const readOnly = tenant?.state === 'read_only' || tenant?.state === 'locked';
  const end = tenant?.periodEnd ?? null;
  const left = daysUntil(end, props.now);
  const plan = (tenant?.planName ?? '').trim();
  const term = termLabelOf(tenant?.billingTerm);
  const have = props.balance ? creditsOf(props.balance.amount).toLocaleString('en-US') : '';
  if (readOnly)
    return (
      <MenuPage title="প্ল্যান">
        <Banner tone="red" icon="lock" text="শপ এখন শুধু দেখা যাবে। স্টোরফ্রন্ট অফলাইন।" />
        <View style={[styles.card, styles.cardRo]}>
          <T size={12.5} color={color.onSurfaceVariant}>
            শপ
          </T>
          <View style={styles.roRow}>
            <T size={17} weight={700} clip>
              রিড-অনলি
            </T>
            <Pill label="স্টোরফ্রন্ট অফলাইন" tone="r" />
          </View>
          <T size={13.5} line={1.5} style={{ marginTop: 6 }}>
            {end && plan !== ''
              ? `${genitive(plan)} মেয়াদ ${dayMonth(end)} শেষ হয়েছে। শপ রিড-অনলি, স্টোরফ্রন্ট বন্ধ। সব ডেটা আছে।`
              : 'শপ রিড-অনলি, স্টোরফ্রন্ট বন্ধ। সব ডেটা আছে।'}
          </T>
        </View>
        <View style={styles.pad}>
          <WideBtn
            label="লিট্রো সাপোর্টে যোগাযোগ করুন"
            tone="outline"
            icon="chat"
            onPress={props.onSupport}
            style={{ backgroundColor: '#ffffff' }}
          />
        </View>
      </MenuPage>
    );
  return (
    <MenuPage title="প্ল্যান">
      <View style={styles.card}>
        <T size={12.5} color={color.onSurfaceVariant}>
          এখনকার প্ল্যান
        </T>
        <View style={styles.titleRow}>
          <T size={20} weight={700} style={{ flex: 1 }}>
            {term !== '' ? `${plan} · ${term}` : plan}
          </T>
          <Pill label="চালু" tone="c" />
        </View>
        <View style={{ marginTop: 6 }}>
          {end ? (
            <Kv k="মেয়াদ" v={`${dayMonth(end)} পর্যন্ত · ${String(Math.max(0, left))} দিন বাকি`} />
          ) : null}
          <Kv
            k="আপনার ক্রেডিট"
            v={
              <View style={styles.credits}>
                {have !== '' ? <CreditCoin size={16} color={color.onSurface} /> : null}
                <T size={14.5} weight={600}>
                  {have}
                </T>
              </View>
            }
          />
          {props.monthlyCredit !== null ? (
            <Kv k="প্রতি মাসে পাবেন" v={credits(props.monthlyCredit)} />
          ) : null}
        </View>
      </View>
      <Sec title="এই মাসের ব্যবহার" />
      {metersOf(props.metrics).map(({ title, figure, pct }) => (
        <Meter
          key={figure.metric}
          title={title}
          used={figureOf(figure, figure.used)}
          limit={figureOf(figure, figure.limit)}
          pct={pct}
        />
      ))}
    </MenuPage>
  );
}

const styles = StyleSheet.create({
  // The sketch's card: 16dp from the sides, 14dp inside.
  // The sketch's card: 16dp from the sides, 12dp clear below, 14dp inside.
  card: {
    marginHorizontal: 16,
    marginBottom: 12,
    padding: 14,
    borderRadius: 16,
    backgroundColor: '#ffffff',
  },
  // PL-08: under the banner, 12dp clear above and below (PL-02's card starts right under the bar).
  cardRo: { marginTop: 12 },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 2 },
  roRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  credits: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  pad: { paddingHorizontal: 16 },
});

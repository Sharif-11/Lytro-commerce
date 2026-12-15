import { useNavigation, type NavigationProp } from '@react-navigation/native';
import { StyleSheet, View } from 'react-native';
import { creditsOf } from '@lytronix/validators/common';
import { useHub, useLoad, type RootParams } from '../../hub/hub-context';
import { T } from '../../hub/ui/kit';
import { color } from '../../ui/theme';
import type { UsageFigure } from '../model';
import { dayMonth, daysUntil } from '../rules';
import { Banner, Kv, MenuPage, Meter, Sec, WideBtn } from '../ui';
import { figureOf, metersOf } from './extras';

/**
 * PL-02 and PL-08 (PLAY-RELEASE-PLAN §2, the owner's "Status only"): the Google Play build's plan page. The plan, its
 * end, the credits and this month's use -- no other plans, no prices, nothing to take or renew. A read-only shop's page
 * says so, and its one button opens Lytro's chat (decision 5).
 */
export function PlanStatusScreen(): React.JSX.Element {
  const hub = useHub();
  const navigation = useNavigation<NavigationProp<RootParams>>();
  const usage = useLoad(() => hub.billing.usage(), []);
  const balance = useLoad(() => hub.billing.balance(), []);
  return (
    <PlanStatusBody
      tenant={hub.me?.tenant ?? null}
      metrics={usage.data?.metrics ?? []}
      balance={balance.data ?? null}
      now={new Date()}
      onSupport={() => {
        navigation.navigate('Chat');
      }}
    />
  );
}

/** PL-02 and PL-08 as drawn, from their values alone (the preview build shows them with the sketch's). */
export function PlanStatusBody(props: {
  tenant: { state: string; periodEnd: string | null; planName?: string | null } | null;
  metrics: readonly UsageFigure[];
  balance: { amount: string } | null;
  now: Date;
  onSupport: () => void;
}): React.JSX.Element {
  const { tenant } = props;
  const readOnly = tenant?.state === 'read_only' || tenant?.state === 'locked';
  const end = tenant?.periodEnd ?? null;
  const left = daysUntil(end, props.now);
  const credits = props.balance ? creditsOf(props.balance.amount).toLocaleString('en-US') : '';
  return (
    <MenuPage title="প্ল্যান">
      {readOnly ? (
        <Banner tone="red" icon="lock" text="শপ এখন শুধু দেখা যাবে। স্টোরফ্রন্ট অফলাইন।" />
      ) : null}
      <View style={styles.card}>
        <T size={12.5} color={color.onSurfaceVariant}>
          {readOnly ? 'শপ' : 'এখনকার প্ল্যান'}
        </T>
        <View style={styles.titleRow}>
          <T size={20} weight={700} style={{ flex: 1 }}>
            {readOnly ? 'রিড-অনলি' : (tenant?.planName ?? '')}
          </T>
          <View style={[styles.chip, readOnly ? styles.chipRed : null]}>
            <T size={13} weight={700} color={readOnly ? '#410002' : '#043b36'}>
              {readOnly ? 'স্টোরফ্রন্ট অফলাইন' : 'চালু'}
            </T>
          </View>
        </View>
        {readOnly ? (
          <T size={13.5} line={1.5} style={{ marginTop: 6 }}>
            {end
              ? `${tenant.planName ?? ''}-এর মেয়াদ ${dayMonth(end)} শেষ হয়েছে। শপ রিড-অনলি, স্টোরফ্রন্ট বন্ধ। সব ডেটা আছে।`
              : 'শপ রিড-অনলি, স্টোরফ্রন্ট বন্ধ। সব ডেটা আছে।'}
          </T>
        ) : (
          <>
            {end ? (
              <Kv
                k="মেয়াদ"
                v={`${dayMonth(end)} পর্যন্ত · ${String(Math.max(0, left))} দিন বাকি`}
              />
            ) : null}
            <Kv k="আপনার ক্রেডিট" v={credits} />
          </>
        )}
      </View>
      {readOnly ? (
        <View style={styles.pad}>
          <WideBtn
            label="লিট্রো সাপোর্টে যোগাযোগ করুন"
            tone="outline"
            icon="chat"
            onPress={props.onSupport}
          />
        </View>
      ) : (
        <>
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
        </>
      )}
    </MenuPage>
  );
}

const styles = StyleSheet.create({
  card: {
    marginHorizontal: 16,
    marginTop: 12,
    padding: 16,
    borderRadius: 16,
    backgroundColor: '#ffffff',
  },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 2, marginBottom: 6 },
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 4,
    borderRadius: 999,
    backgroundColor: '#d3f2ee',
  },
  chipRed: { backgroundColor: '#ffdad6' },
  pad: { paddingHorizontal: 16, paddingTop: 12 },
});

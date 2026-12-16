import { canBuy } from '../../config';
import { useNavigation, type NavigationProp } from '@react-navigation/native';
import { ApiClientError } from '@lytronix/api-client';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { copyText } from '../../../modules/lytro-share/src';
import { shopHost } from '../../catalogue/rules';
import { Dialog, DialogButton } from '../../catalogue/ui';
import { SITE_URL } from '../../config';
import { failureOf, useHub, useLoad, type RootParams } from '../../hub/hub-context';
import { allows } from '../../hub/rules';
import { Field } from '../../hub/ui/field';
import { LoadFailed } from '../../hub/ui/failure';
import { Btn, Icon, Note, SkeletonRows, StatusChip, T } from '../../hub/ui/kit';
import { Card, Lead, Page } from '../../settings/kit';
import { HANG, color } from '../../ui/theme';
import type { DomainRecord, DomainView } from '../model';
import { DOMAIN_HEAD, checkedLine, domainHint, domainStep, wordsText } from '../rules';
import { sw } from '../words';

type Nav = NavigationProp<RootParams>;

/** The chip's tone for each of the domain's states, as the web's StatusTag draws them. */
const CHIP = { warn: 'p', bad: 'short', ok: 'd', neutral: 'x' } as const;

/**
 * F-30: the shop's own domain (the web's settings/storefront/domain, §7.30; TEN-09…TEN-14). A plan without it sees the
 * offer; with it, the field to add the domain the seller bought. Added, it waits for the records shown (two A records,
 * and the TXT naming the shop), each copied with a tap, checked every 10 minutes or at এখনই চেক করুন; active, it is
 * the shop's main address. Removing it asks first. Every change is its own tap.
 */
export function DomainScreen(): React.JSX.Element {
  const hub = useHub();
  const navigation = useNavigation<Nav>();
  const read = useLoad(() => hub.storefront.domain(), []);
  const [view, setView] = useState<DomainView | null>(null);
  const [typed, setTyped] = useState('');
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState<'add' | 'check' | 'remove' | null>(null);
  const [asking, setAsking] = useState(false);
  const address = shopHost(hub.slug, null, SITE_URL);
  const manage = allows(hub.viewer, 'settings:manage');
  const shown = view ?? read.data;

  const act = (
    kind: 'add' | 'check' | 'remove',
    work: () => Promise<DomainView>,
    done: (next: DomainView) => void,
  ): void => {
    setBusy(kind);
    setProblem(null);
    work()
      .then((next) => {
        setView(next);
        done(next);
      })
      .catch((error: unknown) => {
        const field =
          error instanceof ApiClientError ? error.fieldProblems()['hostname'] : undefined;
        if (kind === 'add' && field) setProblem(field);
        else hub.toast(failureOf(error).text);
      })
      .finally(() => {
        setBusy(null);
      });
  };

  if (!shown) {
    return (
      <Page title={sw('sDomain')}>
        {read.error ? (
          <LoadFailed
            title={sw('loadFailed')}
            failure={failureOf(read.error)}
            onRetry={read.reload}
          />
        ) : (
          <SkeletonRows rows={3} />
        )}
      </Page>
    );
  }

  const current = shown.domain;
  return (
    <DomainBody
      view={shown}
      address={address}
      typed={typed}
      problem={problem}
      busy={busy}
      manage={manage}
      onTyped={(next) => {
        setTyped(next);
        setProblem(null);
      }}
      onAdd={() => {
        act(
          'add',
          () => hub.storefront.addDomain(typed.trim()),
          () => {
            setTyped('');
          },
        );
      }}
      onCheck={() => {
        act(
          'check',
          () => hub.storefront.checkDomain(),
          (next) => {
            hub.toast(wordsText(checkedLine(next)));
          },
        );
      }}
      onRemove={() => {
        setAsking(true);
      }}
      onCopy={(record) => {
        if (copyText(record.value)) hub.toast(sw('dmCopied'));
      }}
      onPlans={() => {
        navigation.navigate('Plans');
      }}
      over={
        current ? (
          <Dialog
            open={asking}
            title={sw('dmRemoveT', { domain: current.hostname })}
            body={sw('dmRemoveCons', { domain: current.hostname, address })}
            onClose={() => {
              setAsking(false);
            }}
          >
            <DialogButton
              label={sw('dmRemove')}
              tone="danger"
              busy={busy === 'remove'}
              onPress={() => {
                act(
                  'remove',
                  () => hub.storefront.removeDomain(),
                  () => {
                    setAsking(false);
                    hub.toast(sw('dmRemoved', { domain: current.hostname }));
                    navigation.goBack();
                  },
                );
              }}
            />
            <DialogButton
              label={sw('cancel')}
              tone="text"
              onPress={() => {
                setAsking(false);
              }}
            />
          </Dialog>
        ) : null
      }
    />
  );
}

/** F-30 as drawn, for the domain's state (the preview build draws it with the sketch's values). */
export function DomainBody(props: {
  view: DomainView;
  address: string;
  typed: string;
  problem: string | null;
  busy: 'add' | 'check' | 'remove' | null;
  manage: boolean;
  onTyped: (typed: string) => void;
  onAdd: () => void;
  onCheck: () => void;
  onRemove: () => void;
  onCopy: (record: DomainRecord) => void;
  onPlans: () => void;
  over?: React.ReactNode;
}): React.JSX.Element {
  const step = domainStep(props.view);
  const off = !props.manage || props.busy !== null;
  if (step.kind === 'offer') {
    return (
      <Page title={sw('sDomain')}>
        {/* PL-13: the Play card is the sketch's own, 14dp inside. */}
        <Card style={[styles.offer, canBuy() ? null : { paddingHorizontal: 14 }]}>
          <T size={17} weight={600}>
            {sw('dmOfferT')}
          </T>
          <T size={14} color={color.onSurfaceVariant} line={1.5} style={{ marginTop: 6 }}>
            {canBuy()
              ? sw('dmOfferP', { address: props.address })
              : sw('dmOfferPlay', { address: props.address })}
          </T>
          {canBuy() ? (
            <View style={{ flexDirection: 'row', marginTop: 12 }}>
              <Btn small tone="filled" label={`${sw('seePlans')}${HANG}`} onPress={props.onPlans} />
            </View>
          ) : null}
        </Card>
      </Page>
    );
  }
  if (step.kind === 'add') {
    return (
      <Page
        title={sw('sDomain')}
        foot={
          <Btn
            label={sw('dmAdd')}
            busy={props.busy === 'add'}
            disabled={off || props.typed.trim() === ''}
            onPress={props.onAdd}
            style={{ flex: 1 }}
          />
        }
      >
        <Lead bottom={16}>{sw('dmIntro', { address: props.address })}</Lead>
        <Field
          label={sw('dmField')}
          value={props.typed}
          onChange={props.onTyped}
          placeholder="megh.com"
          keyboard="url"
          help={sw('dmFieldHelp')}
          {...(props.problem ? { error: props.problem } : {})}
          labelBg={color.surface}
        />
      </Page>
    );
  }
  const domain = step.domain;
  const head = DOMAIN_HEAD[domain.state];
  const remove = (
    <Btn
      tone="outline"
      label={sw('dmRemove')}
      disabled={off}
      onPress={props.onRemove}
      style={{ flex: 1 }}
    />
  );
  return (
    <Page
      title={sw('sDomain')}
      over={props.over}
      foot={
        step.kind === 'records' ? (
          <>
            {remove}
            <Btn
              icon="refresh"
              label={sw('dmCheckNow')}
              busy={props.busy === 'check'}
              disabled={off}
              onPress={props.onCheck}
              style={{ flex: 1.3 }}
            />
          </>
        ) : (
          remove
        )
      }
    >
      {/* The page's first line: room under the bar for the label, else the page cuts it in half (the polish). */}
      <Field
        label={sw('dmField')}
        value={domain.hostname}
        readOnly
        labelBg={color.surface}
        style={styles.first}
      />
      {step.kind === 'records' ? (
        <>
          {step.lost ? (
            <Note kind="info" icon="warn">
              {sw('dmLost', { address: props.address })}
            </Note>
          ) : null}
          <Note kind="calm" icon="infoFilled" sub={sw('dmNoCname')}>
            {sw('dmAddThese')}
          </Note>
          <Records records={domain.records} onCopy={props.onCopy} />
          <View style={styles.status}>
            <Icon
              name={domain.state === 'failed' ? 'warn' : 'clock'}
              size={20}
              color={domain.state === 'failed' ? color.error : STATUS_AMBER}
            />
            <View style={{ flex: 1 }}>
              <T
                size={13.5}
                weight={600}
                color={domain.state === 'failed' ? color.error : STATUS_AMBER}
              >
                {sw(head.word)}
              </T>
              <T size={13} color={color.onSurfaceVariant} line={1.45}>
                {wordsText(domainHint(domain, props.address))}
              </T>
            </View>
          </View>
          <View style={styles.twin}>
            <T size={14} weight={700}>
              {sw('dmTwinT', { domain: domain.twin })}
            </T>
            <T size={13} color={color.onSurfaceVariant} line={1.45}>
              {sw('dmTwinHint', { domain: domain.twin, main: domain.hostname })}
            </T>
          </View>
          <Records records={domain.twinRecords} onCopy={props.onCopy} />
        </>
      ) : (
        <Card style={styles.settled}>
          <View style={styles.settledHead}>
            <T size={14} weight={600} style={{ flex: 1 }}>
              {domain.hostname}
            </T>
            <StatusChip tone={CHIP[head.tone]} label={sw(head.word)} />
          </View>
          <T size={13.5} color={color.onSurfaceVariant} line={1.5} style={{ marginTop: 6 }}>
            {wordsText(domainHint(domain, props.address))}
          </T>
          {domain.state === 'off' && canBuy() ? (
            <View style={{ flexDirection: 'row', marginTop: 10 }}>
              <Btn small tone="filled" label={`${sw('seePlans')}${HANG}`} onPress={props.onPlans} />
            </View>
          ) : null}
        </Card>
      )}
    </Page>
  );
}

/** The records to add, as the sketch's table: the type, the name and the value; a tap on one copies its value. */
function Records(props: {
  records: readonly DomainRecord[];
  onCopy: (record: DomainRecord) => void;
}): React.JSX.Element {
  return (
    <View style={styles.table}>
      {props.records.map((record) => (
        <Pressable
          key={`${record.type} ${record.name} ${record.value}`}
          accessibilityRole="button"
          accessibilityLabel={sw('dmCopy')}
          onPress={() => {
            props.onCopy(record);
          }}
          android_ripple={{ color: 'rgba(22,29,28,0.08)' }}
          style={[styles.record, styles.recordLine]}
        >
          {/* The sketch's `font: 13.5px Roboto`: Roboto's own line height (1.17), the type bold (the polish, F-30). */}
          <T size={13.5} line={1.17} style={[styles.latin, styles.bold, { width: 44 }]}>
            {record.type}
          </T>
          <T size={13.5} line={1.17} style={[styles.latin, { width: 60 }]} lines={1}>
            {record.name}
          </T>
          <T size={13.5} line={1.17} style={[styles.latin, { flex: 1 }]}>
            {record.value}
          </T>
          <Icon name="copy" size={16} color={color.onSurfaceVariant} />
        </Pressable>
      ))}
    </View>
  );
}

/** The sketch's waiting line, #8a5a00. */
const STATUS_AMBER = '#8a5a00';

const styles = StyleSheet.create({
  first: { marginTop: 10 },
  offer: { paddingVertical: 14, paddingHorizontal: 16 },
  table: {
    marginHorizontal: 16,
    marginBottom: 12,
    borderRadius: 12,
    backgroundColor: color.surfaceLowest,
    overflow: 'hidden',
  },
  record: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 8,
    paddingHorizontal: 12,
  },
  recordLine: { borderBottomWidth: 1, borderBottomColor: color.outlineVariant },
  latin: { fontFamily: 'sans-serif' },
  bold: { fontWeight: '700' },
  status: {
    flexDirection: 'row',
    gap: 8,
    alignItems: 'flex-start',
    paddingHorizontal: 20,
    marginBottom: 14,
  },
  twin: { paddingHorizontal: 20, paddingBottom: 8, gap: 2 },
  settled: { paddingVertical: 12, paddingHorizontal: 14 },
  settledHead: { flexDirection: 'row', alignItems: 'center', gap: 8 },
});

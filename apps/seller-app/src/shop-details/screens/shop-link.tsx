import { useNavigation, type NavigationProp } from '@react-navigation/native';
import { SHOP_LINK_TYPED_MAX_LENGTH } from '@lytronix/validators/common';
import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { copyText } from '../../../modules/lytro-share/src';
import { failureOf, useHub, useLoad, type RootParams } from '../../hub/hub-context';
import { CheckBox } from '../../hub/ui/dialog';
import { ErrorNote, LoadFailed } from '../../hub/ui/failure';
import { Field, GOOD } from '../../hub/ui/field';
import { Btn, Icon, Note, Sheet, SkeletonRows, T } from '../../hub/ui/kit';
import { Page } from '../../settings/kit';
import { color, HANG } from '../../ui/theme';
import {
  breakable,
  confirmOf,
  isTakeable,
  lineOf,
  linkHost,
  nextOnParts,
  onlyAddressRefused,
  pageSaveOn,
  readsCardAgain,
  suggestionOf,
  toneOf,
  type Follow,
  type LinkBlock,
  type LinkCheck,
  type OldLink,
} from '../link-rules';
import { ShopDetailsApi } from '../shop-details-api';
import { sw } from '../words';
import { useLinkCheck } from './use-link-check';

/**
 * The page "শপের লিংক পরিবর্তন করুন" (SL-02…SL-08, SL-19; SLC-7, SLC-8): the link now, the box for a NAME typed the
 * seller's way (it opens with the shop's name in it, SLC-8), the live check under it 400 ms after typing stops, the wait's
 * note, and সেভ করুন only for a free link. Save asks first (SL-09; SL-17 for an own old link); after the change the shop
 * is read again (`me`: the app moves to the new link) and F-07 shows the result with "লিংক বদলানো হয়েছে · কপি".
 */
export function ShopLinkScreen(): React.JSX.Element {
  const hub = useHub();
  const navigation = useNavigation<NavigationProp<RootParams>>();
  const api = useMemo(() => new ShopDetailsApi(hub.client), [hub.client]);
  const card = useLoad(() => api.link(), [api]);
  // SLC-8: the box opens with the shop's name in it, the seller's way.
  const [typed, setTyped] = useState(() => hub.me?.tenant?.shopName ?? '');
  const [round, setRound] = useState(0);
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const check = useLinkCheck(api, typed, card.data, card.data?.owner === true, round);

  if (!card.data) {
    return (
      <Page title={sw('linkChange')}>
        {card.error ? (
          <LoadFailed
            title={sw('loadFailed')}
            failure={failureOf(card.error)}
            onRetry={card.reload}
          />
        ) : (
          <SkeletonRows rows={2} />
        )}
      </Page>
    );
  }
  const view = card.data;

  const change = (): void => {
    setBusy(true);
    setError(null);
    api
      .changeLink(typed.trim())
      .then((changed) => {
        setAsking(false);
        hub.toast(sw('linkChanged'), {
          label: sw('copy'),
          onPress: () => {
            if (copyText(linkHost(changed.slug))) hub.toast(sw('copied'));
          },
        });
        // `me` answers with the new link: the app moves to it (the session's shop, the web pages, the live line).
        void hub.reloadMe();
        navigation.goBack();
      })
      .catch((failure: unknown) => {
        setAsking(false);
        if (!onlyAddressRefused(failure)) setError(failure);
        if (readsCardAgain(failure)) {
          card.reload();
          setRound((n) => n + 1);
        }
      })
      .finally(() => {
        setBusy(false);
      });
  };

  return (
    <ShopLinkBody
      current={view.slug}
      typed={typed}
      onTyped={setTyped}
      check={check}
      waitDays={view.waitDays}
      saveOn={pageSaveOn(check, view)}
      onSave={() => {
        setAsking(true);
      }}
      error={error}
      over={
        isTakeable(check) ? (
          <LinkConfirm
            open={asking}
            from={view.slug}
            to={check.slug}
            check={check}
            busy={busy}
            onYes={change}
            onNo={() => {
              setAsking(false);
            }}
          />
        ) : null
      }
    />
  );
}

/** The page itself, as the sketch lays it out (its `slEdit`). */
export function ShopLinkBody(props: {
  current: string;
  typed: string;
  onTyped: (typed: string) => void;
  check: LinkCheck;
  waitDays: number;
  saveOn: boolean;
  onSave: () => void;
  error: unknown;
  /** The preview's empty box, drawn focused as the sketch draws it (SL-02). */
  focusLook?: boolean;
  over?: React.ReactNode;
}): React.JSX.Element {
  return (
    <Page
      title={sw('linkChange')}
      foot={
        <Btn
          label={sw('save')}
          disabled={!props.saveOn}
          onPress={props.onSave}
          style={styles.grow}
        />
      }
      over={props.over}
    >
      <View style={styles.now}>
        <T size={12} color={color.onSurfaceVariant}>
          {sw('linkNow')}
        </T>
        <T size={14.5} weight={700}>
          {breakable(linkHost(props.current))}
        </T>
      </View>
      <LinkNameField
        typed={props.typed}
        onTyped={props.onTyped}
        check={props.check}
        onPick={props.onTyped}
        focusLook={props.focusLook === true}
      />
      <Note kind="blue" icon="cal">
        {sw('linkWaitNote', { days: props.waitDays })}
      </Note>
      <ErrorNote failure={props.error ? failureOf(props.error) : null} />
    </Page>
  );
}

/**
 * The box "লিংকের নাম" and its live line (SLC-7, SLC-8): green with ✓ and "লিংক হবে: <link>" for a link that may be
 * taken, red with ⚠ and the reason otherwise, and beside a taken name ONE free link to take with a tap. `inBox`: the
 * same box inside F-07's name block (SLC-19), on its amber.
 */
export function LinkNameField(props: {
  typed: string;
  onTyped: (typed: string) => void;
  check: LinkCheck;
  /** A tap on the free link: it goes into the box, whose check then says it is free. */
  onPick: (slug: string) => void;
  focusLook?: boolean;
  inBox?: boolean;
  /** The suggestion is drawn elsewhere (F-07's block shows ONE, its own). */
  noSuggestion?: boolean;
}): React.JSX.Element {
  const tone = toneOf(props.check);
  const line = lineOf(props.check);
  const suggestion = props.noSuggestion ? null : suggestionOf(props.check);
  return (
    <>
      <Field
        label={sw('linkName')}
        value={props.typed}
        placeholder={sw('linkNameHint')}
        max={SHOP_LINK_TYPED_MAX_LENGTH}
        labelBg={props.inBox ? NOTICE : color.surface}
        tone={tone}
        focusLook={props.focusLook === true}
        onChange={props.onTyped}
        style={props.inBox ? styles.inBoxField : null}
        {...(props.inBox ? { boxStyle: styles.inBoxBox } : {})}
        end={
          tone === 'ok' ? (
            <Icon name="check" size={20} color={GOOD} />
          ) : tone === 'bad' ? (
            <Icon name="warn" size={20} color={color.error} />
          ) : null
        }
      />
      {line ? <LinkLineView line={line} style={props.inBox ? styles.inBoxLine : null} /> : null}
      {suggestion ? (
        <Suggestion
          slug={suggestion}
          onPick={props.onPick}
          style={props.inBox ? styles.inBoxSuggest : styles.suggest}
          tint={color.onSurfaceVariant}
        />
      ) : null}
    </>
  );
}

/** The amber of a note (nt 'info'): F-07's name block when the new name's link is taken. */
const NOTICE = '#fff8e6';

function LinkLineView(props: {
  line: NonNullable<ReturnType<typeof lineOf>>;
  style?: StyleProp<ViewStyle>;
}): React.JSX.Element {
  const { line } = props;
  if (line.tone === 'will')
    return (
      <View style={[styles.line, styles.willRow, props.style]}>
        <T size={13.5} line={1.45} color={GOOD} style={styles.shrinkText}>
          {`${sw('linkWill')} `}
          <T size={13.5} weight={700} line={1.45} color={GOOD}>
            {breakable(line.host)}
          </T>
        </T>
        <Icon name="check" size={16} color={GOOD} />
      </View>
    );
  return (
    <View style={[styles.line, props.style]}>
      <T size={13.5} line={1.45} color={line.tone === 'bad' ? color.error : color.onSurfaceVariant}>
        {line.text}
      </T>
    </View>
  );
}

/** "এটা নিতে পারেন:" and the ONE free link, a chip that fills the box. */
function Suggestion(props: {
  slug: string;
  onPick: (slug: string) => void;
  style: StyleProp<ViewStyle>;
  tint: string;
}): React.JSX.Element {
  return (
    <View style={[styles.suggestRow, props.style]}>
      <T size={13.5} color={props.tint}>
        {sw('linkCanTake')}
      </T>
      <Pressable
        accessibilityRole="button"
        onPress={() => {
          props.onPick(props.slug);
        }}
        style={styles.chip}
      >
        {/* The sketch's 600 is drawn in Roboto's 700, the nearest weight it loads. */}
        <T size={13.5} weight={700} color={color.primary} lines={1}>
          {linkHost(props.slug)}
        </T>
      </Pressable>
    </View>
  );
}

/**
 * SL-09 "লিংক বদলাবেন?" and SL-17 "আগের লিংক ফিরিয়ে আনবেন?": now → new (or again), the owner's one line, yes and no.
 */
export function LinkConfirm(props: {
  open: boolean;
  from: string;
  to: string;
  check: LinkCheck;
  busy: boolean;
  onYes: () => void;
  onNo: () => void;
}): React.JSX.Element {
  const words = confirmOf(props.check);
  return (
    <Sheet open={props.open} onClose={props.onNo} title={words.title}>
      <View style={styles.fromTo}>
        <T size={12} color={color.onSurfaceVariant}>
          {sw('linkFrom')}
        </T>
        <T size={14.5}>{breakable(linkHost(props.from))}</T>
        <T size={14} color={color.onSurfaceVariant} style={styles.arrow}>
          ↓
        </T>
        <T size={12} color={color.onSurfaceVariant}>
          {words.toLabel}
        </T>
        <T size={16} weight={700} color={color.primary}>
          {breakable(linkHost(props.to))}
        </T>
      </View>
      <View style={styles.useNew}>
        <View style={styles.useNewIcon}>
          <Icon name="share" size={18} color={color.primary} />
        </View>
        <T size={14} line={1.5} style={styles.shrink}>
          {sw('linkUseNew')}
        </T>
      </View>
      {/* Centred labels end in the hair space (HANG), not the full one, so they stay in the middle (theme.ts). */}
      <View style={styles.sheetButtons}>
        <Btn label={`${words.yes}${HANG}`} busy={props.busy} onPress={props.onYes} />
        <Btn tone="text" label={`${sw('no')}${HANG}`} disabled={props.busy} onPress={props.onNo} />
      </View>
    </Sheet>
  );
}

/**
 * F-07's link block (SL-01, SL-10, SL-11, SL-12): the owner's tip right after a change, the link (tapped to copy), each
 * old link still working with its last day and ফিরিয়ে আনুন, the button, and inside the wait the next change's first day
 * with Lytro's support; staff see the link and their line.
 */
export function LinkBlockView(props: {
  block: LinkBlock;
  onCopy: () => void;
  onChange: () => void;
  onTakeBack: (old: OldLink) => void;
  onSupport: () => void;
}): React.JSX.Element {
  const { block } = props;
  const next = block.nextOn === null ? null : nextOnParts(block.nextOn);
  return (
    <View style={styles.block}>
      {block.tip ? (
        <View style={styles.tip}>
          <Icon name="check" size={18} color="#14521a" />
          <T size={13} line={1.45} color="#14521a" style={styles.shrink}>
            {sw('linkUseNew')}
          </T>
        </View>
      ) : null}
      <Pressable accessibilityRole="button" accessibilityHint={sw('copied')} onPress={props.onCopy}>
        <T size={12} color={color.onSurfaceVariant}>
          {sw('shopLink')}
        </T>
        <T size={13.5} weight={700}>
          {breakable(block.host)}
        </T>
      </Pressable>
      {block.staff ? (
        <T size={12} color={color.onSurfaceVariant}>
          {sw('linkOwnerOnly')}
        </T>
      ) : null}
      {block.olds.map((old) => (
        <Pressable
          key={old.slug}
          accessibilityRole="button"
          accessibilityLabel={sw('linkTakeBack')}
          onPress={() => {
            props.onTakeBack(old);
          }}
          style={styles.old}
        >
          <View style={styles.oldIcon}>
            <Icon name="clock" size={18} color={color.onSurface} />
          </View>
          <View style={styles.shrink}>
            <T size={13.5} line={1.5}>
              {`${sw('linkOldUntil', { date: old.until })} `}
              <T size={13.5} weight={700} line={1.5} color={color.primary}>
                {sw('linkTakeBack')}
              </T>
            </T>
            <T size={12.5} line={1.5} color={color.onSurfaceVariant}>
              {breakable(old.host)}
            </T>
          </View>
        </Pressable>
      ))}
      {block.action === 'none' ? null : (
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ disabled: block.action === 'wait' }}
          disabled={block.action === 'wait'}
          onPress={props.onChange}
          android_ripple={{ color: 'rgba(16,32,31,0.12)' }}
          style={[styles.act, block.action === 'wait' ? styles.actOff : null]}
        >
          <Icon name="edit" size={20} color={color.primary} />
          <T size={13.5} weight={600} color={color.primary} style={styles.shrinkText}>
            {sw('linkChange')}
          </T>
        </Pressable>
      )}
      {block.action === 'wait' && next ? (
        <Pressable accessibilityRole="button" onPress={props.onSupport} style={styles.nextOn}>
          <T size={13} line={1.45} color={color.onSurfaceVariant}>
            {next.before}
            <T size={13} weight={700} line={1.45} color={color.primary}>
              {next.support}
            </T>
            {next.after}
          </T>
        </Pressable>
      ) : null}
    </View>
  );
}

/**
 * SLC-19 under F-07's name (SL-13, SL-14, SL-16): the link changes too (with the owner's line), or the new name's link
 * can't be had (the reason, ONE free link, a "লিংকের নাম" box with its own check), each with "পুরনো লিংকই রাখুন"; inside
 * the wait, the date only.
 */
export function FollowBlock(props: {
  follow: Follow;
  keep: boolean;
  onKeep: (keep: boolean) => void;
  field: { typed: string; check: LinkCheck };
  onField: (typed: string) => void;
  /** The preview's box drawn focused. */
  focusLook?: boolean;
}): React.JSX.Element | null {
  const { follow } = props;
  const keep = (
    <Pressable
      accessibilityRole="checkbox"
      accessibilityState={{ checked: props.keep }}
      onPress={() => {
        props.onKeep(!props.keep);
      }}
      style={styles.keep}
    >
      <CheckBox on={props.keep} />
      <T size={13.5} weight={500} line={1.5} style={styles.shrink}>
        {sw('linkKeep')}
      </T>
    </Pressable>
  );
  if (follow.kind === 'free')
    return (
      <View style={[styles.follow, styles.followBlue]}>
        <View style={styles.followHead}>
          <View style={styles.followIcon}>
            <Icon name="link" size={20} color="#0b2a63" />
          </View>
          <T size={13.5} line={1.5} color="#0b2a63" style={styles.shrink}>
            {`${sw('linkFollows')} `}
            <T size={13.5} weight={700} line={1.5} color="#0b2a63">
              {breakable(linkHost(follow.slug))}
            </T>
            {`\n${sw('linkUseNew')}`}
          </T>
        </View>
        {keep}
      </View>
    );
  if (follow.kind === 'wait')
    return (
      <View style={[styles.follow, styles.followAmber]}>
        <View style={styles.followHead}>
          <View style={styles.followIcon}>
            <Icon name="clock" size={20} color={color.onNotice} />
          </View>
          <T size={13.5} line={1.5} color={color.onNotice} style={styles.shrink}>
            {sw('linkFollowWait', { date: follow.date })}
          </T>
        </View>
      </View>
    );
  if (follow.kind !== 'problem') return null;
  const reason = lineOf(follow.check);
  const fieldTyped = props.field.typed.trim() !== '';
  // ONE free link: the box's own, once a taken name is typed in it; else the new name's.
  const suggestion = fieldTyped ? suggestionOf(props.field.check) : follow.suggestion;
  return (
    <View style={[styles.follow, styles.followAmber]}>
      <View style={styles.followHead}>
        <View style={styles.followIcon}>
          <Icon name="warn" size={20} color={color.onNotice} />
        </View>
        <T size={13.5} line={1.5} color={color.onNotice} style={styles.shrink}>
          {reason && reason.tone !== 'will' ? reason.text : sw('linkNone')}
        </T>
      </View>
      {suggestion ? (
        <Suggestion
          slug={suggestion}
          onPick={props.onField}
          style={styles.followSuggest}
          tint={color.onNotice}
        />
      ) : null}
      <LinkNameField
        typed={props.field.typed}
        onTyped={props.onField}
        check={props.field.check}
        onPick={props.onField}
        focusLook={props.focusLook === true}
        inBox
        noSuggestion
      />
      {isTakeable(props.field.check) ? (
        <T size={13.5} line={1.5} color={color.onNotice} style={styles.followUseNew}>
          {sw('linkUseNew')}
        </T>
      ) : null}
      {keep}
    </View>
  );
}

const styles = StyleSheet.create({
  grow: { flex: 1 },
  shrink: { flex: 1, minWidth: 0 },
  shrinkText: { flexShrink: 1 },
  now: {
    marginTop: 4,
    marginHorizontal: 16,
    marginBottom: 18,
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 12,
    backgroundColor: color.surfaceLow,
  },
  line: { paddingHorizontal: 20, paddingBottom: 10, marginTop: -6 },
  willRow: { flexDirection: 'row', alignItems: 'center', gap: 4, flexWrap: 'wrap' },
  suggestRow: { flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' },
  suggest: { paddingHorizontal: 20, paddingBottom: 12 },
  chip: {
    height: 32,
    paddingHorizontal: 12,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: color.primary,
    justifyContent: 'center',
  },
  fromTo: {
    marginHorizontal: 16,
    marginBottom: 14,
    padding: 12,
    borderRadius: 12,
    backgroundColor: color.surfaceLow,
  },
  arrow: { marginVertical: 2 },
  useNew: {
    flexDirection: 'row',
    gap: 8,
    alignItems: 'flex-start',
    paddingHorizontal: 20,
    paddingBottom: 12,
  },
  useNewIcon: { marginTop: 2 },
  sheetButtons: { paddingTop: 4, paddingHorizontal: 16, gap: 6 },
  block: {
    marginHorizontal: 16,
    marginBottom: 14,
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 12,
    backgroundColor: color.surfaceLow,
  },
  tip: {
    marginTop: 8,
    marginBottom: 2,
    paddingVertical: 8,
    paddingHorizontal: 10,
    borderRadius: 10,
    backgroundColor: '#eef8f1',
    flexDirection: 'row',
    gap: 6,
  },
  old: {
    marginTop: 10,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: color.outlineVariant,
    flexDirection: 'row',
    gap: 8,
  },
  oldIcon: { marginTop: 1 },
  act: {
    marginTop: 10,
    alignSelf: 'flex-start',
    minHeight: 36,
    paddingVertical: 6,
    paddingHorizontal: 14,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: color.outline,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    overflow: 'hidden',
  },
  actOff: { opacity: 0.5 },
  nextOn: { marginTop: 8 },
  follow: {
    marginTop: -6,
    marginHorizontal: 16,
    marginBottom: 14,
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 12,
  },
  followBlue: { backgroundColor: '#e8f0ff' },
  followAmber: { backgroundColor: NOTICE },
  followHead: { flexDirection: 'row', gap: 8 },
  followIcon: { marginTop: 1 },
  followSuggest: { marginTop: 8 },
  followUseNew: { marginTop: 2 },
  keep: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 10 },
  inBoxField: { marginHorizontal: 0, marginTop: 16, marginBottom: 0 },
  inBoxBox: { backgroundColor: '#ffffff' },
  inBoxLine: { paddingHorizontal: 0, paddingBottom: 0, marginTop: 8 },
  inBoxSuggest: { marginTop: 8 },
});

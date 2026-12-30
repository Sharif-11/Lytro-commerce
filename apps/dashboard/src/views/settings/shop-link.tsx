import { useId, useState, type ReactNode } from 'react';
import { Trans, useTranslation } from 'react-i18next';
import {
  SHOP_LINK_TYPED_MAX_LENGTH,
  shopLinkDate,
  SLUG_MIN_LENGTH,
  TutorialScreen,
  type ShopLinkOld,
  type ShopLinkView,
} from '@lytronix/validators';
import { useHelpLine } from '@/api/help-line';
import { HelpSheet } from '@/components/help-sheet';
import { Icon } from '@/components/icon';
import { Banner } from '@/components/ui/banner';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { CheckBox } from '@/components/ui/check-row';
import { CopyButton } from '@/components/ui/copy-button';
import { Dialog } from '@/components/ui/dialog';
import { Sheet } from '@/components/ui/sheet';
import { appConfig } from '@/lib/app-config';
import { helpLineReachable } from '@/lib/help-line';
import { InCardTutorial } from '@/views/tutorials/tutorial-rows';
import { mayTake, REFUSED_STATES, type LinkVerdict, type NameFollow } from './shop-link-words';

// SHOP-LINK-CHANGE-DESIGN §4.1 (approved by the owner 2026-12-29; the sketch's `slc-*`): the shop link card, the sheet that
// changes it, the confirms, and the block under a new shop name. Sizes, colours and spacing are the sketch's own CSS
// (docs/brand/lytro-dashboard.html, "Shop link change (sketch)").

const host = (slug: string): string => appConfig.shopHost(slug);

// The warm text the sketch puts on its marigold note (`.slc-nf.warn`).
const WARN_TEXT = 'text-[#4a3200]';

/**
 * The shop link card (SLC-2, SLC-10; `slc-details`, `slc-done`, `slc-locked`, `slc-undo-card`, `slc-staff`): the link with
 * Copy; for the owner each old link still working with its last day and "ফিরিয়ে আনুন", and "শপের লিংক পরিবর্তন করুন" --
 * off inside the wait, with the day the next change may be made and Lytro support for sooner. Right after a change, the
 * owner's line as a tip. Staff see the link, Copy and that only the owner changes it (SLC-1).
 */
export function ShopLinkCard({
  slug,
  view,
  owner,
  justChanged,
  onChange,
  onTakeBack,
}: {
  slug: string;
  view: ShopLinkView | undefined;
  owner: boolean;
  justChanged: boolean;
  onChange: () => void;
  onTakeBack: (old: ShopLinkOld) => void;
}): React.JSX.Element {
  const { t } = useTranslation('menu');
  const shown = host(view?.slug ?? slug);
  const locked = view?.nextChangeOn != null;
  return (
    <Card data-testid="shop-link-card">
      <h3 className="mb-1 text-[17px] font-semibold">{t('shopLink')}</h3>
      {/* §7.49 (`tv-shopdetails`): part 4 inside the shop link card, without a dismiss, until it is watched. */}
      <InCardTutorial screen={TutorialScreen.ShopLinkCard} />
      {owner && justChanged ? (
        <div className="mt-2.5 flex items-start gap-2 rounded-[10px] bg-success-soft px-3 py-2.5 text-[13.5px] leading-[1.5] text-[#14521a]">
          <Icon name="check" size={16} className="mt-0.5 flex-none" />
          <span>{t('slc.put')}</span>
        </div>
      ) : null}
      <div className="mt-2 flex flex-col gap-1.5">
        <div
          role="group"
          aria-label={t('shopLink')}
          className="flex min-h-12 items-center gap-2 rounded-control border border-line-strong bg-surface py-1.5 pr-1.5 pl-3 text-[16px]"
        >
          <span
            data-testid="shop-link"
            className="min-w-0 flex-1 leading-[1.35] [overflow-wrap:anywhere]"
          >
            {shown}
          </span>
          <CopyButton text={shown} />
        </div>
        {owner ? null : <p className="text-[13px] text-fg-muted">{t('slc.staff')}</p>}
      </div>
      {owner && view
        ? view.olds.map((old) => (
            <OldLink
              key={old.slug}
              old={old}
              onTakeBack={() => {
                onTakeBack(old);
              }}
            />
          ))
        : null}
      {owner && view ? (
        <div className="mt-3 flex flex-col items-start gap-2">
          <Button
            tone="outline"
            size="sm"
            disabled={locked}
            aria-disabled={locked || undefined}
            className="!h-auto min-h-10 max-w-full py-1.5 text-left"
            onClick={onChange}
          >
            <Icon name="pencil" size={16} className="flex-none" />
            {t('slc.change')}
          </Button>
          {view.nextChangeOn ? <NextChange day={view.nextChangeOn} /> : null}
        </div>
      ) : null}
    </Card>
  );
}

/** One old link still working: the owner's line with its last day, "ফিরিয়ে আনুন", and the link itself (SLC-10, SLC-11). */
function OldLink({
  old,
  onTakeBack,
}: {
  old: ShopLinkOld;
  onTakeBack: () => void;
}): React.JSX.Element {
  const { t } = useTranslation('menu');
  return (
    <div className="mt-3 flex items-start gap-2 border-t border-line pt-2.5 text-[14px] leading-[1.5] text-fg">
      <Icon name="clock" size={16} className="mt-[3px] flex-none text-fg-muted" />
      <span>
        {t('slc.oldUntil', { date: shopLinkDate(old.lastDay) })}{' '}
        <button
          type="button"
          className="font-semibold whitespace-nowrap text-primary underline"
          onClick={onTakeBack}
        >
          {t('slc.takeBack')}
        </button>
        <small className="block text-[13px] text-fg-muted [overflow-wrap:anywhere]">
          {host(old.slug)}
        </small>
      </span>
    </div>
  );
}

/** Inside the wait (SLC-6): the day the next change may be made, and Lytro support for one sooner (the help sheet). */
function NextChange({ day }: { day: string }): React.JSX.Element {
  const { t } = useTranslation('menu');
  const reachable = helpLineReachable(useHelpLine().data);
  const [helping, setHelping] = useState(false);
  return (
    <p className="m-0 text-[13.5px] leading-[1.5] text-fg-muted">
      <Trans
        t={t}
        i18nKey="slc.nextOn"
        values={{ date: shopLinkDate(day) }}
        components={{
          help: reachable ? (
            <button
              type="button"
              className="font-semibold text-primary underline"
              onClick={() => {
                setHelping(true);
              }}
            />
          ) : (
            <span />
          ),
        }}
      />
      {helping ? (
        <HelpSheet
          open
          onClose={() => {
            setHelping(false);
          }}
        />
      ) : null}
    </p>
  );
}

/**
 * A "লিংকের নাম" box (SLC-7, SLC-8): a name typed the seller's way, and right under it what the link will be or why it
 * can't be -- with ONE free suggestion for a taken one, which fills the box when tapped. `inNote` is the box inside the
 * marigold note under a new shop name (`slc-name-taken`, `slc-name-typed`).
 */
export function LinkNameBox({
  value,
  verdict,
  onChange,
  inNote = false,
}: {
  value: string;
  verdict: LinkVerdict;
  onChange: (value: string) => void;
  inNote?: boolean;
}): React.JSX.Element {
  const { t } = useTranslation('menu');
  const id = useId();
  const refused = REFUSED_STATES.includes(verdict.state);
  const good = mayTake(verdict);
  return (
    <div className={`flex flex-col gap-1.5 ${inNote ? 'mt-2.5' : ''}`}>
      <label
        htmlFor={id}
        className={`text-[14px] font-medium ${inNote ? WARN_TEXT : 'text-fg-muted'}`}
      >
        {t('slc.name')}
      </label>
      <div
        className={[
          'flex h-12 items-center gap-2 rounded-control border bg-surface px-3 text-[16px] focus-within:outline-2 focus-within:outline-offset-1 focus-within:outline-focus',
          refused
            ? 'border-danger'
            : good
              ? 'border-success shadow-[0_0_0_1px_var(--color-success)]'
              : 'border-line-strong',
        ].join(' ')}
      >
        <input
          id={id}
          name="linkName"
          autoComplete="off"
          autoCapitalize="none"
          spellCheck={false}
          maxLength={SHOP_LINK_TYPED_MAX_LENGTH}
          placeholder={t('slc.namePh')}
          aria-invalid={refused || undefined}
          className="min-w-0 flex-1 bg-transparent outline-none placeholder:text-fg-subtle"
          value={value}
          onChange={(event) => {
            onChange(event.target.value);
          }}
        />
      </div>
      <VerdictLine verdict={verdict} inNote={inNote} onPick={onChange} />
    </div>
  );
}

/** The line under a box: the link it will be (✓), the reason it can't be, or that it is the link now. */
function VerdictLine({
  verdict,
  inNote,
  onPick,
}: {
  verdict: LinkVerdict;
  inNote: boolean;
  onPick: (slug: string) => void;
}): React.JSX.Element | null {
  const { t } = useTranslation('menu');
  if (verdict.state === 'empty' || verdict.state === 'pending') return null;
  // Inside the note the sketch's own colour wins over the refusal's red (`.slc-nf .slc-st`), 8 px further down.
  const at = inNote ? 'mt-2' : '';
  const line = (tone: string, words: ReactNode): React.JSX.Element => (
    <p
      role="status"
      data-testid="link-verdict"
      className={`${at} text-[13.5px] leading-[1.5] ${tone}`}
    >
      {words}
    </p>
  );
  const refusedTone = inNote ? `font-medium ${WARN_TEXT}` : 'font-medium text-danger';
  if (mayTake(verdict)) {
    return line(
      'font-medium text-success',
      <>
        <Trans
          t={t}
          i18nKey="slc.will"
          values={{ host: host(verdict.slug) }}
          components={{ b: <b className="[overflow-wrap:anywhere]" /> }}
        />{' '}
        <Icon name="check" size={16} className="inline align-[-3px]" />
      </>,
    );
  }
  if (verdict.state === 'same') return line(inNote ? WARN_TEXT : 'text-fg-muted', t('slc.same'));
  if (verdict.state === 'taken') {
    return (
      <>
        {line(refusedTone, t('slc.taken'))}
        {verdict.suggestion ? (
          <Suggestion slug={verdict.suggestion} inNote={inNote} onPick={onPick} />
        ) : null}
      </>
    );
  }
  const words =
    verdict.state === 'short'
      ? t('slc.short', { n: SLUG_MIN_LENGTH })
      : verdict.state === 'reserved' || verdict.state === 'email' || verdict.state === 'none'
        ? t(`slc.${verdict.state}`)
        : null;
  return words === null ? null : line(refusedTone, words);
}

/** "এটা নিতে পারেন:" and the ONE free link as a chip (SLC-7); tapping it puts it in the box. */
function Suggestion({
  slug,
  inNote,
  onPick,
}: {
  slug: string;
  inNote: boolean;
  onPick: (slug: string) => void;
}): React.JSX.Element {
  const { t } = useTranslation('menu');
  return (
    <div
      className={`flex flex-wrap items-center gap-2 text-[13.5px] ${inNote ? `mt-2 ${WARN_TEXT}` : 'text-fg-muted'}`}
    >
      {t('slc.take')}
      <button
        type="button"
        className="inline-flex h-8 flex-none items-center rounded-full border border-primary bg-surface px-3.5 text-[14px] font-semibold whitespace-nowrap text-primary"
        onClick={() => {
          onPick(slug);
        }}
      >
        {host(slug)}
      </button>
    </div>
  );
}

/**
 * The sheet "শপের লিংক পরিবর্তন করুন" (`slc-edit*`): the link now, the name box with its live line, and how long until the
 * next change. Save only for a free link (or the shop's own old one).
 */
export function ChangeLinkSheet({
  open,
  current,
  waitDays,
  value,
  verdict,
  onType,
  onClose,
  onSave,
}: {
  open: boolean;
  current: string;
  waitDays: number;
  value: string;
  verdict: LinkVerdict;
  onType: (value: string) => void;
  onClose: () => void;
  onSave: () => void;
}): React.JSX.Element {
  const { t } = useTranslation('menu');
  return (
    <Sheet
      open={open}
      title={t('slc.change')}
      onClose={onClose}
      footer={
        <Button wide disabled={!mayTake(verdict)} onClick={onSave}>
          {t('save')}
        </Button>
      }
    >
      <div className="flex flex-col gap-3.5">
        <div className="flex flex-col gap-0.5 rounded-[10px] border border-line bg-neutral-50 px-3 py-2.5">
          <span className="text-[13px] text-fg-muted">{t('slc.current')}</span>
          <b className="text-[15px] [overflow-wrap:anywhere]">{host(current)}</b>
        </div>
        <LinkNameBox value={value} verdict={verdict} onChange={onType} />
        <Banner tone="info">{t('slc.waitNote', { days: waitDays })}</Banner>
      </div>
    </Sheet>
  );
}

/**
 * The confirm (SLC-9, `slc-confirm`) and the take-back (SLC-11, `slc-undo`): now → new (or back to), the owner's one
 * line, "না" and the action.
 */
export function LinkDialog({
  open,
  kind,
  from,
  to,
  busy,
  onNo,
  onYes,
}: {
  open: boolean;
  kind: 'change' | 'takeBack';
  from: string;
  to: string;
  busy: boolean;
  onNo: () => void;
  onYes: () => void;
}): React.JSX.Element {
  const { t } = useTranslation('menu');
  const change = kind === 'change';
  return (
    <Dialog
      open={open}
      title={change ? t('slc.confirm') : t('slc.undo')}
      onClose={onNo}
      actions={
        <div className="flex w-full flex-wrap justify-end gap-2">
          <Button tone="outline" className="!h-auto min-h-11" onClick={onNo}>
            {t('slc.no')}
          </Button>
          <Button className="!h-auto min-h-11" busy={busy} onClick={onYes}>
            {change ? t('slc.yes') : t('slc.undoYes')}
          </Button>
        </div>
      }
    >
      {/* The sketch's dialog sits outside the page, so its lines keep the shell's 1.45 in Bangla too. */}
      <div className="flex flex-col gap-3 leading-[1.45] text-fg">
        <div className="flex flex-col gap-1 rounded-[10px] border border-line bg-neutral-50 p-3">
          <div className="flex flex-col">
            <span className="text-[12.5px] text-fg-muted">{t('slc.now')}</span>
            <span className="[overflow-wrap:anywhere]">{host(from)}</span>
          </div>
          <span className="inline-flex text-fg-muted">
            <Icon name="down" size={18} />
          </span>
          <div className="flex flex-col">
            <span className="text-[12.5px] text-fg-muted">
              {change ? t('slc.new') : t('slc.again')}
            </span>
            <b className="text-[16px] text-primary [overflow-wrap:anywhere]">{host(to)}</b>
          </div>
        </div>
        <ul className="m-0 flex list-none flex-col gap-2 p-0">
          <li className="flex items-start gap-2 text-[14px] leading-[1.5] text-fg">
            <Icon name="share" size={16} className="mt-[3px] flex-none text-primary" />
            <span>{t('slc.put')}</span>
          </li>
        </ul>
      </div>
    </Dialog>
  );
}

/**
 * SLC-19 (`slc-name-*`): under a new shop name, the link it takes along. Free: "শপের লিংকও বদলে যাবে" with the owner's line
 * and "পুরনো লিংকই রাখুন" (off). Can't be taken: why, the one free suggestion, a box to type one (the owner's line once a
 * free one is in it), and the same choice. Inside the wait: the date, and the name saves alone.
 */
export function NameFollowNote({
  follow,
  keep,
  onKeep,
  own,
  ownVerdict,
  onOwn,
}: {
  follow: NameFollow;
  keep: boolean;
  onKeep: (keep: boolean) => void;
  own: string;
  ownVerdict: LinkVerdict;
  onOwn: (value: string) => void;
}): React.JSX.Element | null {
  const { t } = useTranslation('menu');
  if (follow.kind === 'none' || follow.kind === 'pending') return null;
  const keepRow = (
    <label className="mt-2.5 flex cursor-pointer items-center gap-2.5 text-[14px] font-medium text-fg">
      <CheckBox
        checked={keep}
        onChange={() => {
          onKeep(!keep);
        }}
      />
      {t('slc.keep')}
    </label>
  );
  const row = (
    icon: 'globe' | 'alert' | 'clock',
    words: ReactNode,
    more = '',
  ): React.JSX.Element => (
    <div className={`flex items-start gap-2 ${more}`}>
      <Icon name={icon} size={16} className="mt-[3px] flex-none" />
      <span>{words}</span>
    </div>
  );
  if (follow.kind === 'line') {
    return (
      <div
        data-testid="name-follow"
        className="-mt-1 rounded-[10px] bg-info-soft px-3 py-2.5 text-[14px] leading-[1.5] text-info-text"
      >
        {row(
          'globe',
          <>
            <Trans
              t={t}
              i18nKey="slc.follows"
              values={{ host: host(follow.slug) }}
              components={{ b: <b className="[overflow-wrap:anywhere]" /> }}
            />
            <br />
            {t('slc.put')}
          </>,
        )}
        {keepRow}
      </div>
    );
  }
  const warn = `-mt-1 rounded-[10px] bg-warning-soft px-3 py-2.5 text-[14px] leading-[1.5] ${WARN_TEXT}`;
  if (follow.kind === 'wait') {
    return (
      <div data-testid="name-follow" className={warn}>
        {row('clock', t('slc.waitLine', { date: shopLinkDate(follow.nextChangeOn) }))}
      </div>
    );
  }
  const reason =
    follow.state === 'short' ? t('slc.short', { n: SLUG_MIN_LENGTH }) : t(`slc.${follow.state}`);
  return (
    <div data-testid="name-follow" className={warn}>
      {row('alert', reason)}
      {follow.suggestion ? <Suggestion slug={follow.suggestion} inNote onPick={onOwn} /> : null}
      <LinkNameBox value={own} verdict={ownVerdict} onChange={onOwn} inNote />
      {mayTake(ownVerdict) ? row('clock', t('slc.put'), 'mt-2') : null}
      {keepRow}
    </div>
  );
}

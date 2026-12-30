import { useEffect, useState, type ReactNode } from 'react';
import { Trans, useTranslation } from 'react-i18next';
import { errorMessage } from '@lytronix/api-client';
import { shopLinkDate, type OperatorShopLink } from '@lytronix/validators';
import { useChangeShopLink, useRenameShop, useShopLinkCheck } from '@/api/shops';
import { ActionPanel } from '@/components/ui/action-panel';
import { ConsoleIcon } from '@/components/ui/console-icon';
import { Consequence } from '@/components/ui/consequence';
import { ReasonField } from '@/components/ui/reason-field';
import { useToast } from '@/components/ui/use-toast';
import { dhakaDay } from '@/lib/format';
import {
  lastDayIfChangedOn,
  linkHost,
  linkLine,
  readTyped,
  renamePlan,
  type LinkLine,
} from '@/lib/shop-link';

// SHOP-LINK-CHANGE-DESIGN SLC-16 (sketch `slc-op-change`, `slc-op-taken`, `slc-op-rename`): the console changes a shop's
// link, or renames it with the link following, by the seller's rules but without the seller's wait, with a reason.

/** SLC-7: the server is asked about a typed name once typing has paused this long. */
const CHECK_PAUSE_MS = 400;

/** A link in a line, as the sketch's `.mono` writes one: 13 px whatever the line's size. */
const HOST = 'mono text-[13px]';
const MONO = { mono: <span className={HOST} /> };
const LABEL = 'text-[13px] font-semibold text-neutral-700';
const NOTE = 'text-[13.5px] leading-[1.55] text-neutral-700';
const LINE = 'mt-1.5 text-[13.5px] leading-[1.5]';

/** The typed words once typing has paused: the first words at once, later ones after the pause. */
function useSettled(value: string): string {
  const [settled, setSettled] = useState(value);
  useEffect(() => {
    const timer = window.setTimeout(() => {
      setSettled(value);
    }, CHECK_PAUSE_MS);
    return () => {
      window.clearTimeout(timer);
    };
  }, [value]);
  return settled;
}

/**
 * The live check of a typed name for this shop: the line it makes, and the query to ask again after a refusal. `wanted`
 * false asks nothing (a rename whose name is still the shop's own).
 */
function useLinkLine(shopId: string, typed: string, currentSlug: string, wanted = true) {
  const settled = useSettled(typed);
  const reading = readTyped(typed, currentSlug);
  const asking = wanted && reading.ask && settled === typed;
  const check = useShopLinkCheck(shopId, typed.trim(), asking);
  return { line: linkLine(reading, asking ? check.data : undefined), check };
}

/** A field's label over what it holds, as the sketch's `field()` draws one. */
function Field({ label, children }: { label: string; children: ReactNode }): React.JSX.Element {
  return (
    <div className="flex flex-col gap-1.5">
      <span className={LABEL}>{label}</span>
      {children}
    </div>
  );
}

/** SLC-7 (the sketch's `.slc-op-st`): the one line under a link box, in the seller's words, the holder named. */
export function LinkLineView({ line }: { line: LinkLine }): React.JSX.Element | null {
  const { t } = useTranslation();
  switch (line.kind) {
    case 'free':
      return (
        <div className={`${LINE} flex items-center gap-1.5 text-success`}>
          <ConsoleIcon name="check" size={16} className="flex-none" />
          <span>
            {t('shopLink.willBe')} <span className={HOST}>{linkHost(line.slug)}</span>
          </span>
        </div>
      );
    case 'taken':
      return (
        <div className={`${LINE} text-danger`}>
          {line.holder
            ? t('shopLink.taken', { shop: line.holder.shopName, host: linkHost(line.holder.slug) })
            : t('shopLink.takenNobody')}
          {line.suggestion ? (
            <>
              {' '}
              {t('shopLink.free')} <span className={HOST}>{linkHost(line.suggestion)}</span>
            </>
          ) : null}
        </div>
      );
    case 'refused':
      return <div className={`${LINE} text-danger`}>{t(`shopLink.${line.state}`)}</div>;
    case 'same':
      return <div className={`${LINE} text-neutral-700`}>{t('shopLink.same')}</div>;
    default:
      return null;
  }
}

/** A box the way the console's fields draw one, red when what is typed is refused. */
function boxClass(refused: boolean): string {
  return `h-11 w-full rounded-control border bg-surface px-3 text-[15px] text-ink focus:ring-2 focus:outline-none ${
    refused
      ? 'border-danger focus:ring-field-error-ring'
      : 'border-line-strong focus:border-line-active focus:ring-field-ring'
  }`;
}

/** The two notes every link sheet carries: the seller's wait doesn't apply, and (for a change) the names refused. */
function WaitNote({ waitDays, more }: { waitDays: number; more: string }): React.JSX.Element {
  const { t } = useTranslation();
  return (
    <div className={NOTE}>
      {t('shopLink.wait', { n: waitDays })} {more}
    </div>
  );
}

interface LinkPanelProps {
  shopId: string;
  link: OperatorShopLink;
  onClose: () => void;
}

/**
 * SLC-16 (sketch `slc-op-change`, `slc-op-taken`): the consequence with the old link's last day if changed today, the
 * link now, the name box typed the seller's way with the live check under it, and the reason. Change link is on only
 * for a free name (or one of the shop's own old links, taken back).
 */
export function ChangeLinkPanel({ shopId, link, onClose }: LinkPanelProps): React.JSX.Element {
  const { t } = useTranslation();
  const toast = useToast();
  const change = useChangeShopLink();
  // SLC-8: the sheet opens with the shop's name in the box.
  const [typed, setTyped] = useState(link.shopName);
  const [reason, setReason] = useState('');
  const { line, check } = useLinkLine(shopId, typed, link.slug);
  const until = shopLinkDate(lastDayIfChangedOn(dhakaDay(new Date()), link.holdDays));
  const refused = line.kind === 'taken' || line.kind === 'refused';

  return (
    <ActionPanel
      title={t('shopLink.changeTitle')}
      sub={link.shopName}
      onClose={onClose}
      actionLabel={t('shopLink.change')}
      pending={change.isPending}
      canSubmit={line.kind === 'free' && reason.trim() !== ''}
      error={change.isError ? errorMessage(change.error, t) : null}
      onSubmit={() => {
        change.mutate(
          { shopId, address: typed.trim(), reason: reason.trim() },
          {
            onSuccess: (done) => {
              toast(t('shopLink.changed', { host: linkHost(done.slug) }));
              onClose();
            },
            // A name taken meanwhile: the line asks again and says so.
            onError: () => {
              void check.refetch();
            },
          },
        );
      }}
    >
      <Consequence>{t('shopLink.rule', { d: until, n: link.holdDays })}</Consequence>
      <Field label={t('shopLink.current')}>
        <div className="mono rounded-lg border border-line bg-neutral-50 px-3 py-2.5 text-[13px] [overflow-wrap:anywhere]">
          {linkHost(link.slug)}
        </div>
      </Field>
      <div className="flex flex-col gap-1.5">
        <label className="flex flex-col gap-1.5">
          <span className={LABEL}>{t('shopLink.linkName')}</span>
          <input
            name="address"
            autoComplete="off"
            spellCheck={false}
            value={typed}
            placeholder={t('shopLink.example', { name: link.shopName })}
            onChange={(event) => {
              setTyped(event.target.value);
              change.reset();
            }}
            className={boxClass(refused)}
          />
        </label>
        <div aria-live="polite">
          <LinkLineView line={line} />
        </div>
        <div className={`${NOTE} mt-1.5`}>{t('shopLink.typeHelp')}</div>
      </div>
      <WaitNote waitDays={link.waitDays} more={t('shopLink.refusedNames')} />
      <ReasonField value={reason} onChange={setReason} help={t('p88shops.reasonHelp')} />
    </ActionPanel>
  );
}

/**
 * SLC-16, SLC-19 (sketch `slc-op-rename`): a new name, and the link it makes following it when that link is free --
 * unless "Keep the current link" is ticked. A name whose link can't follow saves alone, the line saying why.
 */
export function RenamePanel({ shopId, link, onClose }: LinkPanelProps): React.JSX.Element {
  const { t } = useTranslation();
  const toast = useToast();
  const rename = useRenameShop();
  const [name, setName] = useState(link.shopName);
  const [keep, setKeep] = useState(false);
  const [reason, setReason] = useState('');
  const renamed = name.trim() !== link.shopName.trim();
  const { line: checked, check } = useLinkLine(shopId, name, link.slug, renamed);
  const plan = renamePlan({
    name,
    currentName: link.shopName,
    currentSlug: link.slug,
    check: checked.kind === 'pending' ? undefined : check.data,
    keep,
  });
  const until = shopLinkDate(lastDayIfChangedOn(dhakaDay(new Date()), link.holdDays));
  const line = plan.line;

  return (
    <ActionPanel
      title={t('shopLink.renameTitle')}
      sub={link.shopName}
      onClose={onClose}
      actionLabel={t('common.save')}
      pending={rename.isPending}
      canSubmit={plan.canSave && reason.trim() !== ''}
      error={rename.isError ? errorMessage(rename.error, t) : null}
      onSubmit={() => {
        rename.mutate(
          { shopId, shopName: name.trim(), address: plan.address, reason: reason.trim() },
          {
            onSuccess: (done) => {
              toast(
                done.slug === link.slug
                  ? t('shopLink.saved')
                  : t('shopLink.savedWithLink', { host: linkHost(done.slug) }),
              );
              onClose();
            },
            onError: () => {
              void check.refetch();
            },
          },
        );
      }}
    >
      <label className="flex flex-col gap-1.5">
        <span className={LABEL}>{t('shopLink.nameRow')}</span>
        <input
          name="shopName"
          autoComplete="off"
          value={name}
          onChange={(event) => {
            setName(event.target.value);
            rename.reset();
          }}
          className={boxClass(false)}
        />
      </label>
      <div aria-live="polite" className="flex flex-col gap-3.5 empty:hidden">
        {line?.kind === 'free' ? (
          <>
            <div
              className={`flex items-start gap-2 rounded-lg border border-line bg-neutral-50 px-3 py-2.5 text-[14px] leading-[1.55] ${
                keep ? 'opacity-50' : ''
              }`}
            >
              <ConsoleIcon name="check" size={16} className="mt-[3px] flex-none text-success" />
              <span>
                <Trans
                  i18nKey="shopLink.follows"
                  values={{ host: linkHost(line.slug), d: until }}
                  components={MONO}
                />
              </span>
            </div>
            {/* The sketch's `chk()`: a 20 px box and its words, no taller than they are. */}
            <label className="flex cursor-pointer items-center gap-2.5 self-start text-[14px]">
              <input
                type="checkbox"
                name="keep"
                checked={keep}
                onChange={(event) => {
                  setKeep(event.target.checked);
                }}
                className="size-5 flex-none accent-primary"
              />
              {t('shopLink.keep')}
            </label>
          </>
        ) : line && line.kind !== 'pending' ? (
          <div>
            <LinkLineView line={line} />
            <div className={`${NOTE} mt-1.5`}>{t('shopLink.nameAlone')}</div>
          </div>
        ) : null}
      </div>
      <WaitNote waitDays={link.waitDays} more={t('shopLink.notUnique')} />
      <ReasonField value={reason} onChange={setReason} help={t('p88shops.reasonHelp')} />
    </ActionPanel>
  );
}

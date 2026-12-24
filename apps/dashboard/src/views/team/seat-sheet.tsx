import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useLimitSpent } from '@/api/over-quota';
import { ErrorBanner } from '@/components/error-banner';
import { AskOwnerSheet, LimitSheet, TrialLimitSheet, Unlocking } from '@/components/over-limit';
import { credits } from '@/lib/money';
import {
  balanceAfterShort,
  creditsFellShort,
  limitSheetOf,
  ownerOnly,
  sheetShortBy,
  takaOfCredits,
  trialLimitOf,
  type LimitSheet as Figures,
  type TrialLimit,
} from '@/lib/over-limit';

// OVER-QUOTA-ORDERS-DESIGN decision 22 (the owner, 2026-12-22: "staff seats cost 4900 credit extra"; the sketch's
// `oq-st-add`, `oq-st-low`): adding or reactivating a staff member past the plan's seats is not refused -- at Save one sheet
// says the seats are full, the seat's credits and the credits there are, the repeat line, and the three ways (the top-up
// leading when short). No seat add-on beside it (the same price, one way). What was typed stays on the form under it.
// It supersedes the seat-full dialog (`team-full-add`, `sh-staff-reactivate-full`).

type SeatFigures = Extract<Figures, { kind: 'seat' }>;

/**
 * A save that may pass the plan's seats: run it, and on the refusal ask with the sheet; its yes runs it again with the
 * credits the sheet showed. Staff who may not spend the credits are told to ask the owner.
 */
export function useSeatAsk(): {
  /** Runs `send` (with the yes when there is one); `done` follows a save that went through. */
  run: (
    send: (yes: { credits: number } | undefined, handlers: SeatHandlers) => void,
    done: () => void,
  ) => void;
  sheet: React.JSX.Element | null;
} {
  const { t, i18n } = useTranslation('menu');
  const spent = useLimitSpent();
  const [asking, setAsking] = useState<{
    figures: SeatFigures | null;
    again: (credits: number) => void;
  } | null>(null);
  const [failure, setFailure] = useState<unknown>(null);
  // The owner, 2026-12-25: a trial past its seats takes a plan, no credits (`oq-st-trial`).
  const [trial, setTrial] = useState<TrialLimit | null>(null);
  const [busy, setBusy] = useState(false);

  const run = (
    send: (yes: { credits: number } | undefined, handlers: SeatHandlers) => void,
    done: () => void,
    yes?: { credits: number },
  ): void => {
    setBusy(yes !== undefined);
    send(yes, {
      onSuccess: () => {
        setBusy(false);
        if (yes) spent();
        setAsking(null);
        done();
      },
      onError: (error) => {
        setBusy(false);
        const past = trialLimitOf(error);
        if (past) {
          setTrial(past);
          return true;
        }
        const figures = limitSheetOf(error);
        if (figures?.kind === 'seat') {
          setFailure(null);
          setAsking({
            figures,
            again: (count) => {
              run(send, done, { credits: count });
            },
          });
          return true;
        }
        if (ownerOnly(error)) {
          setAsking({ figures: null, again: () => undefined });
          return true;
        }
        if (yes && creditsFellShort(error)) {
          const balance = balanceAfterShort(error);
          setAsking((open) =>
            open?.figures && balance !== null
              ? { ...open, figures: { ...open.figures, balance } }
              : open,
          );
          return true;
        }
        if (yes) {
          setFailure(error);
          return true;
        }
        return false;
      },
    });
  };

  const close = (): void => {
    setAsking(null);
  };
  let sheet: React.JSX.Element | null = null;
  if (trial) {
    sheet = (
      <TrialLimitSheet
        trial={trial}
        onClose={() => {
          setTrial(null);
        }}
      />
    );
  } else if (asking?.figures === null) {
    sheet = <AskOwnerSheet title={t('oq.stFull')} body={t('oq.stAskOwner')} onClose={close} />;
  } else if (asking?.figures) {
    const figures = asking.figures;
    const words = (count: number) => credits(takaOfCredits(count), i18n.language);
    const short = sheetShortBy(figures);
    sheet = (
      <LimitSheet
        title={t('oq.stFull')}
        rows={[{ label: t('oq.stSeat'), count: figures.total }]}
        balance={figures.balance}
        repeat
        shortLine={short > 0 ? t('oq.stShort', { credits: words(short) }) : null}
        use={<Unlocking>{t('oq.stAdd', { credits: words(figures.total) })}</Unlocking>}
        onUse={() => {
          asking.again(figures.total);
        }}
        busy={busy}
        failure={failure && !creditsFellShort(failure) ? <ErrorBanner error={failure} /> : null}
        onClose={close}
      />
    );
  }
  return {
    run: (send, done) => {
      run(send, done);
    },
    sheet,
  };
}

/** What a save past the seats is told back: its success, or its refusal (true when the sheet took it). */
export interface SeatHandlers {
  onSuccess: () => void;
  onError: (error: unknown) => boolean;
}

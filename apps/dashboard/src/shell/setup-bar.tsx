import { useEffect, useState } from 'react';
import { useNavigate } from '@tanstack/react-router';
import { useTranslation } from 'react-i18next';
import { useLeaveSetup } from '@/api/setup';
import { Icon } from '@/components/icon';
import { useShell } from './shell-context';

const MINUTE_MS = 60_000;

/**
 * OPERATOR-CREATED-SHOPS-PLAN CS-4 (the sketch's `cs-setup` bar): every screen of a Lytro setup session says so, who
 * is setting the shop up, and how long is left; it ends at the seller's first sign-in, or by "Leave".
 */
export function SetupBar(): React.JSX.Element | null {
  const { t } = useTranslation('shell');
  const { setup } = useShell();
  const navigate = useNavigate();
  const [now, setNow] = useState(() => Date.now());
  const leave = useLeaveSetup(() => {
    void navigate({ to: '/' });
  });
  useEffect(() => {
    if (!setup) return;
    const timer = window.setInterval(() => {
      setNow(Date.now());
    }, MINUTE_MS);
    return () => {
      window.clearInterval(timer);
    };
  }, [setup]);
  if (!setup) return null;
  const minutes = Math.max(0, Math.floor((Date.parse(setup.endsAt) - now) / MINUTE_MS));
  return (
    <div
      role="status"
      className="flex items-center gap-2.5 rounded-[10px] bg-[#7c2d12] px-3 py-2.5 text-white"
    >
      <span className="flex-none">
        <Icon name="shield" size={18} />
      </span>
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <b className="text-[15px]">
          {setup.operator ? t('csSetupWho', { name: setup.operator }) : t('csSetup')}
        </b>
        <span className="text-[13px] opacity-[.92]">
          {t('csSetupLeft', { hours: Math.floor(minutes / 60), minutes: minutes % 60 })}
        </span>
      </span>
      <button
        type="button"
        disabled={leave.isPending}
        onClick={() => {
          leave.mutate();
        }}
        className="flex-none font-bold text-white underline underline-offset-[3px]"
      >
        {t('csSetupLeave')}
      </button>
    </div>
  );
}

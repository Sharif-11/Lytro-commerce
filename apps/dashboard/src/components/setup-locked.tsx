import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Icon } from '@/components/icon';
import { useInSetup } from '@/hooks/use-in-setup';

/**
 * OPERATOR-CREATED-SHOPS-PLAN CS-5 (the sketch's `cs-setup-refused`): in a Lytro setup session, what only the shop's
 * owner may give -- where the money goes, a courier's keys -- shows locked, with why. The server refuses it too.
 */
export function SetupLocked({
  body,
  children,
}: {
  body: ReactNode;
  children: ReactNode;
}): React.JSX.Element {
  const { t } = useTranslation('shell');
  const inSetup = useInSetup();
  if (!inSetup) return <>{children}</>;
  return (
    <>
      <div className="flex items-start gap-2.5 rounded-[10px] border border-[#e9c46a] bg-warning-soft px-3 py-2.5">
        <span className="flex-none">
          <Icon name="lock" size={18} />
        </span>
        <div>
          <b className="block text-[15px]">{t('csLockedTitle')}</b>
          <span className="text-[13px] text-fg-muted">{body}</span>
        </div>
      </div>
      <fieldset
        disabled
        className="pointer-events-none m-0 flex min-w-0 flex-col gap-4 border-0 p-0 opacity-45"
      >
        {children}
      </fieldset>
    </>
  );
}

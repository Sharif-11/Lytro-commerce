import { useEffect, useState } from 'react';
import { Link } from '@tanstack/react-router';
import { useTranslation } from 'react-i18next';
import { Icon } from '@/components/icon';
import { buttonClass } from '@/components/ui/classes';
import { handoverWelcomeCard } from '@/session/handover-welcome-card';

/**
 * OPERATOR-CREATED-SHOPS-PLAN CS-8 (the sketch's `cs-first-home`): the shop is the seller's, orders are open, setup
 * mode has ended; the two things only they add, and their shop link.
 */
export function HandoverWelcome({
  slug,
  shareTarget,
}: {
  slug: string;
  shareTarget: string;
}): React.JSX.Element | null {
  const { t } = useTranslation('home');
  const [shown] = useState(() => handoverWelcomeCard.take(slug));
  useEffect(() => {
    if (shown) handoverWelcomeCard.clear();
  }, [shown]);
  if (!shown) return null;
  return (
    <section className="flex flex-col gap-2 rounded-card border border-primary bg-info-soft p-3.5">
      <div className="flex items-center gap-2 text-[16px]">
        <span className="text-primary">
          <Icon name="check" size={20} />
        </span>
        <b>{t('csWelcomeTitle')}</b>
      </div>
      <p className="m-0 text-[14px] text-fg-muted">{t('csWelcomeBody')}</p>
      <div className="flex flex-wrap gap-2">
        <Link
          to="/$shop/settings/payment-methods"
          params={{ shop: slug }}
          className={buttonClass('primary', 'sm')}
        >
          <Icon name="banknote" size={16} />
          {t('csWelcomeWallet')}
        </Link>
        <Link
          to="/$shop/settings/couriers"
          params={{ shop: slug }}
          className={buttonClass('outline', 'sm')}
        >
          <Icon name="truck" size={16} />
          {t('csWelcomeCourier')}
        </Link>
        <a href={`#${shareTarget}`} className={buttonClass('outline', 'sm')}>
          <Icon name="share" size={16} />
          {t('csWelcomeShare')}
        </a>
      </div>
    </section>
  );
}

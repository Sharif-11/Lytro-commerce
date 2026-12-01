'use client';

import { useMemo, useState } from 'react';
import { type Language, Words } from '@/lib/i18n/words';
import { Icon } from '../icon';
import { ShareSheet } from './sheets';

/**
 * OPERATOR-CREATED-SHOPS-PLAN CS-10 (the builder sketch's `cs-paused`): a shop Lytro created, until its seller first
 * signs in, says orders open soon where its order form and checkout are; browsing and sharing work. The server refuses
 * an order meanwhile too.
 */
export function OrdersSoon({ language, shareUrl }: { language: Language; shareUrl: string }) {
  const words = useMemo(() => new Words(language), [language]);
  const [sharing, setSharing] = useState(false);
  return (
    <>
      <div className="cs-soon" role="status">
        <div className="cs-sic">
          <Icon name="bag" />
        </div>
        <h2>{words.t('ordering_soon')}</h2>
        <p>{words.t('ordering_soon_p')}</p>
        <button
          type="button"
          className="cs-sh"
          onClick={() => {
            setSharing(true);
          }}
        >
          <Icon name="share" />
          {words.t('share_link')}
        </button>
      </div>
      {sharing ? (
        <ShareSheet
          url={shareUrl}
          words={words}
          onClose={() => {
            setSharing(false);
          }}
        />
      ) : null}
    </>
  );
}

import { useTranslation } from 'react-i18next';
import { phoneShown, whatsAppChatLinkOf } from '@lytronix/validators';
import { ConsoleCard } from '@/components/ui/console-page';
import type { OperatorShop } from '@/types/operator';

const LINK_BUTTON =
  'inline-flex min-h-10 items-center justify-center gap-2 rounded-control px-3.5 py-1.5 text-[14px] font-semibold whitespace-nowrap';

/** A link as the card shows it: without the scheme or www. */
const shortLink = (url: string): string => url.replace(/^https?:\/\/(www\.)?/i, '');

/**
 * OPERATOR-CONSOLE-DESIGN §10i (the owner, 2026-11-30; the sketch's `oe-shop-contact`): reaching the seller from the shop
 * page -- the phone the owner signs in with, digits together, with WhatsApp (a wa.me chat in WhatsApp or WhatsApp Web;
 * the console sends nothing), and the Facebook page the seller gave on Home, or that none is given yet. An account with
 * no phone says so, with no button. Opening either is not recorded.
 */
export function ContactCard({ shop }: { shop: OperatorShop }): React.JSX.Element {
  const { t } = useTranslation();
  const phone = shop.ownerPhone === null ? null : phoneShown(shop.ownerPhone);
  const chat = phone === null ? null : whatsAppChatLinkOf(phone);
  return (
    <ConsoleCard>
      <h2 className="mb-1 text-[16px] font-semibold">{t('shop.reachSeller')}</h2>
      <div className="mt-2 flex flex-wrap items-center gap-2.5">
        {phone === null || chat === null ? (
          <span className="text-neutral-700">{t('shop.noPhone')}</span>
        ) : (
          <>
            <span className="mono text-[15px]">{phone}</span>
            <a
              href={chat}
              target="_blank"
              rel="noopener noreferrer"
              className={`${LINK_BUTTON} bg-primary text-on-primary hover:bg-primary-hover`}
            >
              {t('shop.whatsApp')}
            </a>
            <span className="text-fg-muted">{shortLink(chat)}</span>
          </>
        )}
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-2.5">
        <span className="text-neutral-700">{t('shop.facebookPage')}</span>
        {shop.facebookPage === null ? (
          <span className="text-neutral-700">{t('shop.facebookNone')}</span>
        ) : (
          <>
            <a
              href={shop.facebookPage}
              target="_blank"
              rel="noopener noreferrer"
              className="font-semibold break-all text-primary underline"
            >
              {shortLink(shop.facebookPage)}
            </a>
            <a
              href={shop.facebookPage}
              target="_blank"
              rel="noopener noreferrer"
              className={`${LINK_BUTTON} border border-line-strong bg-control text-fg hover:border-line-active hover:text-primary-text`}
            >
              {t('shop.facebookOpen')}
            </a>
          </>
        )}
      </div>
      <p className="mt-2.5 text-[13px] text-fg-muted">{t('shop.reachHint')}</p>
    </ConsoleCard>
  );
}

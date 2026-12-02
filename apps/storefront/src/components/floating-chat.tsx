import type { Words } from '@/lib/i18n/words';
import type { ShopChat } from '@/lib/shop/shop-chat';
import { BrandIcon } from '@/components/brand-icon';

/**
 * Small-fixes batch 4 (the owner, 2026-12-02: "display whatsapp and messenger icon in customer storefront and in landing
 * page of every product if seller provides. no restriction, its free for everyone"): the shop's WhatsApp and Messenger
 * as two small round icons, bottom-right on every page, only those the shop set. The CSS raises them above the order
 * bar where a page has one and hides them while a field is typed in or a sheet is open, so they never cover the form;
 * a tap is told to the shop's Pixel as `Contact` by the page-wide listener (components/shop-pixel.tsx).
 */
export function FloatingChat({ chat, words }: { chat: ShopChat; words: Words }) {
  if (!chat.whatsapp && !chat.messenger) return null;
  return (
    <div className="fchat">
      {chat.whatsapp ? (
        <a
          className="wa"
          href={chat.whatsapp.href}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={words.t('fchat_wa')}
        >
          <BrandIcon name="whatsapp" onBrand />
        </a>
      ) : null}
      {chat.messenger ? (
        <a
          className="ms"
          href={chat.messenger.href}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={words.t('fchat_ms')}
        >
          <BrandIcon name="messenger" />
        </a>
      ) : null}
    </div>
  );
}

import type { CSSProperties, ReactNode } from 'react';
import { phoneShown } from '@lytronix/validators';
import type { DeliveryChoice } from '@lytronix/validators/enums';
import type {
  DeliveryZoneView,
  PublicBrand,
  PublicCategory,
  PublicShop,
} from '@/lib/api/storefront-api';
import { storefrontTheme } from '@/lib/brand/brand-theme';
import { type Language, Words } from '@/lib/i18n/words';
import { shopChatOf } from '@/lib/shop/shop-chat';
import { CartButton } from './cart/cart-button';
import { Icon } from './icon';
import { LanguageSwitch } from './language-switch';
import { SearchTools } from './search/search-panel';
import { BrandIcon } from '@/components/brand-icon';

// The prototype's page frame (docs/brand/lytro-storefront.html: shell, hdr, foot and the bare pages), as components.
// The root `.frame` is the container its layout rules measure, filling the window.

export interface ShopFace {
  name: string;
  logo: PublicShop['logo'];
}

/** TEN-16: the shop's logo, or the first letter of its name where it has none, as the prototype draws it. */
export function Logo({ shop, style }: { shop: ShopFace; style?: CSSProperties }) {
  return (
    <span className="logo" style={style}>
      {shop.logo ? (
        <img src={shop.logo.urls.thumbnail} alt="" />
      ) : (
        Array.from(shop.name.trim())[0]?.toUpperCase()
      )}
    </span>
  );
}

/** The root. Its language sets the prototype's Bangla line height (I18N-01); a shop's own identity, while it shows,
    sets its colours and faces here and chooses the corner and spacing presets (BRN-02, Slice 12c), its faces' stylesheet
    hoisted into the head. */
export function Frame({
  language,
  brand,
  children,
}: {
  language: Language;
  brand?: PublicBrand | null;
  children: ReactNode;
}) {
  const theme = brand ? storefrontTheme(brand) : null;
  return (
    <div
      className="frame"
      data-lang={language}
      lang={language}
      data-corners={theme?.corners}
      data-spacing={theme?.spacing}
      style={theme?.variables}
    >
      {theme?.fontsUrl ? (
        <>
          <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
          <link rel="stylesheet" href={theme.fontsUrl} precedence="default" />
        </>
      ) : null}
      {children}
    </div>
  );
}

/** The shell: the header, the scrolling page with its footer, and whatever sits over them (bar, sheet, toast). */
export function Shell({
  language,
  brand,
  header,
  footer,
  children,
  overlay,
  tight,
  full,
}: {
  language: Language;
  brand?: PublicBrand | null;
  header: ReactNode;
  footer: ReactNode;
  children: ReactNode;
  overlay?: ReactNode;
  tight?: boolean;
  /** STOREFRONT-BUILDER-PLAN SB-8: the page runs edge to edge (the designed home), its sections keeping their margins. */
  full?: boolean;
}) {
  return (
    <Frame language={language} brand={brand}>
      <div className="shell">
        {header}
        <div className="scroll">
          <div
            className={['page', tight ? 'tight' : '', full ? 'full' : ''].filter(Boolean).join(' ')}
          >
            {children}
            {footer}
          </div>
        </div>
        {overlay}
      </div>
    </Frame>
  );
}

/** What a storefront page's header reaches: the categories (the first six as links on a wide screen, all of them as
    search suggestions), the one it is in, and the cart with the shop's zones and the shopper's inside or outside. */
export interface HeaderNav {
  categories: PublicCategory[];
  current?: string;
  shopPhone: string | null;
  zones: DeliveryZoneView[];
  delivery: DeliveryChoice | null;
  startCartOpen?: boolean;
}

// STOREFRONT-DESIGN §1: a wide screen's header names the first six categories.
const NAV_CATEGORIES = 6;

/** The header. `minimal` is the landing page's: the shop and the language only, no way into the catalogue (LND-01);
    with `homeLink`, an order's confirmation, the shop leads home.
    `home` is the storefront's: the shop, the categories on a wide screen, search and the cart. `back` is an inner
    page's: a way back and its title on a phone, the shop on a wide screen, then the same. */
export function Header({
  shop,
  language,
  variant,
  title,
  backHref,
  nav,
  homeLink,
}: {
  shop: ShopFace;
  language: Language;
  variant: 'minimal' | 'back' | 'home';
  title?: string;
  backHref?: string;
  nav?: HeaderNav;
  homeLink?: boolean;
}) {
  const words = new Words(language);
  const face = (
    <>
      <Logo shop={shop} />
      <span className="name">{shop.name}</span>
    </>
  );
  if (variant === 'minimal') {
    return (
      <div className="hdr minimal">
        {homeLink ? (
          <a className="shop" href="/">
            {face}
          </a>
        ) : (
          <span className="shop">{face}</span>
        )}
        <LanguageSwitch language={language} as="pill" />
      </div>
    );
  }
  const links = nav ? (
    <nav className="nav">
      {nav.categories.slice(0, NAV_CATEGORIES).map((category) => (
        <a
          key={category.id}
          href={`/c/${category.slug}`}
          className={category.slug === nav.current ? 'on' : undefined}
        >
          {category.name}
        </a>
      ))}
    </nav>
  ) : null;
  const tools = (phoneSearch: boolean) =>
    nav ? (
      <>
        <SearchTools language={language} categories={nav.categories} phoneButton={phoneSearch} />
        {/* Agreed: signed in it opens My account; signed out, /account leads to Sign in. */}
        <a className="ib" href="/account" aria-label={words.t('account')}>
          <Icon name="user" />
        </a>
        <CartButton
          language={language}
          shopPhone={nav.shopPhone}
          zones={nav.zones}
          delivery={nav.delivery}
          startOpen={nav.startCartOpen}
        />
      </>
    ) : (
      <LanguageSwitch language={language} as="pill" />
    );
  if (variant === 'back') {
    return (
      <div className="hdr">
        <a className="back" href={backHref ?? '/'} aria-label={words.t('back')}>
          <Icon name="back" />
        </a>
        <span className="ttl">{title}</span>
        <a className="shop donly" href="/">
          {face}
        </a>
        {links}
        {tools(false)}
      </div>
    );
  }
  return (
    <div className="hdr">
      <a className="shop" href="/">
        {face}
      </a>
      {links}
      {tools(true)}
    </div>
  );
}

/** SFT-21: the shop's name and logo, and whichever of its phone, email, address, WhatsApp, Messenger and Facebook page
    are set (the last three from UI/UX batch 2); none set, no contact block. The storefront's links lead to its categories, tracking, the account and the language; the landing page's lead
    out to the shop, only while its storefront is on (SFT-16), and to tracking. */
export function Footer({
  shop,
  language,
  landing,
  storefrontOn,
  hasCategories = false,
}: {
  shop: PublicShop;
  language: Language;
  landing: boolean;
  storefrontOn: boolean;
  /** Whether the home draws its categories (`#categories`), so the link has somewhere to go. */
  hasCategories?: boolean;
}) {
  const words = new Words(language);
  const { phone, email, address } = shop.contact;
  const chat = shopChatOf(shop.contact);
  const hasContact =
    phone !== null ||
    email !== null ||
    address !== null ||
    chat.whatsapp !== null ||
    chat.messenger !== null ||
    chat.facebook !== null;
  return (
    <footer className="foot">
      <div className="cols">
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <div className="fshop">
            <Logo shop={shop} />
            <span>{shop.name}</span>
          </div>
          {hasContact ? (
            <div className="contact">
              {phone !== null ? (
                <div>
                  <Icon name="phone" />
                  <a href={`tel:${phone}`}>{phoneShown(phone)}</a>
                </div>
              ) : null}
              {email !== null ? (
                <div>
                  <Icon name="mail" />
                  <a href={`mailto:${email}`}>{email}</a>
                </div>
              ) : null}
              {address !== null ? (
                <div>
                  <Icon name="pin" />
                  <span>{address}</span>
                </div>
              ) : null}
              {chat.whatsapp ? (
                <div>
                  <BrandIcon name="whatsapp" />
                  <a
                    href={chat.whatsapp.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label={words.t('shop_whatsapp')}
                  >
                    {chat.whatsapp.label}
                  </a>
                </div>
              ) : null}
              {chat.messenger ? (
                <div>
                  <BrandIcon name="messenger" />
                  <a
                    href={chat.messenger.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label={words.t('shop_messenger')}
                  >
                    {chat.messenger.label}
                  </a>
                </div>
              ) : null}
              {chat.facebook ? (
                <div>
                  <Icon name="fb" />
                  <a
                    href={chat.facebook.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label={words.t('shop_facebook')}
                  >
                    {chat.facebook.label}
                  </a>
                </div>
              ) : null}
            </div>
          ) : null}
        </div>
        <div className="links">
          {landing && storefrontOn ? <a href="/">{words.t('browse_shop')}</a> : null}
          {landing || !hasCategories ? null : <a href="/#categories">{words.t('categories')}</a>}
          <a href="/track">{words.t('track')}</a>
          {landing ? null : <a href="/account">{words.t('account')}</a>}
          <LanguageSwitch language={language} as="link" />
        </div>
        <div className="pb">
          <span>
            © {new Date().getFullYear()} {shop.name}
          </span>
          {/* Part 99 (Slice 9.9): Lytro's privacy policy, which covers the shop's customers too, under the mark. */}
          <span className="pbr">
            <a href="https://lytro.app" rel="noopener" style={{ color: 'inherit' }}>
              <Icon name="pb" />
            </a>
            <a className="priv" href="https://lytro.app/privacy" target="_blank" rel="noopener">
              {words.t('p99Privacy')}
            </a>
          </span>
        </div>
      </div>
    </footer>
  );
}

/** D9-14 (Slice 9.9, the prototype's `p99-cant-order`): orders can't be placed in this shop for a few minutes. */
export function OrdersPausedBanner({
  words,
  role = 'status',
}: {
  words: Words;
  /** `alert` when an order was just refused for it, so it is read out and scrolled to. */
  role?: 'status' | 'alert';
}) {
  return (
    <div className="banner warn paused" role={role}>
      <Icon name="info" />
      <span>{words.t('p99CantOrder')}</span>
    </div>
  );
}

/** The mark over a bare page where no shop may be named: a question mark, as the prototype draws "nothing here". */
export function UnknownMark() {
  return (
    <span className="logo" style={{ background: 'var(--n200)', color: 'var(--n700)' }}>
      ?
    </span>
  );
}

/** A page with nothing but a message: offline (SFT-12), no shop here, or a product that is gone (LND-03). */
export function BarePage({
  language,
  brand,
  mark,
  title,
  text,
  action,
}: {
  language: Language;
  brand?: PublicBrand | null;
  mark: ReactNode;
  title: string;
  text: string;
  action?: ReactNode;
}) {
  return (
    <Frame language={language} brand={brand}>
      <div className="bare">
        <div className="box">
          {mark}
          <h1>{title}</h1>
          <p>{text}</p>
          {action}
          <div style={{ color: 'var(--subtle)' }}>
            <Icon name="pb" />
          </div>
        </div>
      </div>
    </Frame>
  );
}

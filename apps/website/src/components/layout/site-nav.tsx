import Image from 'next/image';
import { Link } from '@/components/ui/site-link';
import { Icon } from '@/components/ui/icon';
import { Mark } from '@/components/ui/mark';
import { Wordmark } from '@/components/ui/wordmark';
import { AppReleases } from '@/lib/downloads/release';
import { APP_PAGE } from '@/lib/downloads/device';
import { SiteEnvironment } from '@/lib/env';
import { Copy, type Bilingual } from '@/lib/i18n/copy';
import type { Language } from '@/lib/i18n/language';
import { DEFAULT_TRIAL_DAYS } from '@/lib/pricing/trial-days';
import { liveServices } from '@/lib/services';
import { AppUrls } from '@/lib/urls';
import { AndroidDownload } from './android-download';
import { LanguageToggle } from './language-toggle';
import { NavShell } from './nav-shell';

const text = {
  features: { bn: 'ফিচার', en: 'Features' },
  why: { bn: 'কেন Lytro', en: 'Why Lytro' },
  how: { bn: 'কিভাবে কাজ করে', en: 'How it works' },
  pricing: { bn: 'প্রাইসিং', en: 'Pricing' },
  faq: { bn: 'প্রশ্নোত্তর', en: 'FAQ' },
  app: { bn: 'অ্যাপ', en: 'App' },
  about: { bn: 'আমাদের সম্পর্কে', en: 'About' },
  contact: { bn: 'যোগাযোগ', en: 'Contact' },
  login: { bn: 'লগইন', en: 'Log in' },
  cta: { bn: 'ফ্রি দোকান খুলুন', en: 'Open a free shop' },
  start: { bn: 'শুরু করুন', en: 'Start' },
  language: { bn: 'ভাষা', en: 'Language' },
  // The trial's days from the trial_days setting (trial-days.ts), never written here.
  note: {
    bn: '{days} দিন ফ্রি ট্রায়াল। কার্ড নেই, মাসিক ফি নেই।',
    en: '{days}-day free trial. No card, no monthly fee.',
  },
  openMenu: { bn: 'মেনু খুলুন', en: 'Open menu' },
  closeMenu: { bn: 'মেনু বন্ধ করুন', en: 'Close menu' },
  home: { bn: 'Lytro হোম', en: 'Lytro home' },
} satisfies Record<string, Bilingual>;

/** The sketch's capsule navbar (LANDING-PAGE-DESIGN.md §4). Phones get the wordmark, a short marigold "Start" and the
    burger; the বাং/EN pill joins from 640 px; the links, the long button label and the burger's end come at 900 px;
    log in at 1100 px. Until then the links, log in and the language live in the sheet. `overHero` is the landing
    page's dark glass over its hero. The bar's App opens the seller app's page; the sheet has the app's download button
    instead, which on an Android phone downloads the newest file at once (SITE-PAGES-DESIGN §6b). */
export async function SiteNav({
  language,
  overHero = false,
  trialDays = DEFAULT_TRIAL_DAYS,
  current,
}: {
  language: Language;
  overHero?: boolean;
  /** The free trial's days: the landing page passes GET /plans/trial's; other pages say the default. */
  trialDays?: number;
  /** The page this is, when the bar links it, so the bar marks it. */
  current?: string;
}) {
  const copy = new Copy(language);
  const env = SiteEnvironment.current();
  const urls = new AppUrls(env.appUrl);
  const sellerApp = await new AppReleases(env.sellerAppDownloadUrl).latest();

  const barLinks = [
    { href: '/#features', label: copy.of(text.features) },
    { href: '/#why', label: copy.of(text.why) },
    { href: '/#pricing', label: copy.of(text.pricing) },
    { href: '/#faq', label: copy.of(text.faq) },
    { href: APP_PAGE, label: copy.of(text.app) },
    { href: '/contact', label: copy.of(text.contact) },
  ];
  const sheetLinks = [
    { href: '/#features', label: copy.of(text.features) },
    { href: '/#why', label: copy.of(text.why) },
    { href: '/#how', label: copy.of(text.how) },
    { href: '/#pricing', label: copy.of(text.pricing) },
    { href: '/#faq', label: copy.of(text.faq) },
    { href: '/about', label: copy.of(text.about) },
    { href: '/contact', label: copy.of(text.contact) },
  ];

  const bar = (
    <>
      <Link href="/" aria-label={copy.of(text.home)} className="wm">
        <Wordmark height={40} tone="css" />
      </Link>
      <nav className="nav-links" aria-label="Main">
        {barLinks.map((link) => (
          <Link
            key={link.href}
            href={link.href}
            aria-current={link.href === current ? 'page' : undefined}
          >
            {link.label}
          </Link>
        ))}
      </nav>
      <span className="spacer" />
      <LanguageToggle language={language} />
      <a href={urls.logIn()} className="login">
        {copy.of(text.login)}
      </a>
      <a href={urls.signIn()} className="btn btn-accent cta-top">
        <Mark size={18} />
        <span className="long">{copy.of(text.cta)}</span>
        <span className="short">{copy.of(text.start)}</span>
      </a>
    </>
  );

  const sheet = (
    <>
      <div className="sheet-top">
        <span>{copy.of(text.language)}</span>
        <LanguageToggle language={language} />
      </div>
      <nav aria-label="Menu">
        {sheetLinks.map((link) => (
          <Link key={link.href} href={link.href}>
            <span>{link.label}</span>
            <Icon name="arrow" size={20} />
          </Link>
        ))}
      </nav>
      <div className="acts">
        <a href={urls.signIn()} className="btn btn-accent">
          {copy.of(text.cta)}
        </a>
        <a href={urls.logIn()} className="btn btn-ghost">
          {copy.of(text.login)}
        </a>
        <p className="note">{copy.of(text.note).replace('{days}', copy.count(trialDays))}</p>
      </div>
      <AndroidDownload file={sellerApp?.url ?? null} language={language} />
      <div className="logos">
        {liveServices.map((service) => (
          <span key={service.name}>
            <Image
              src={service.src}
              alt={service.name}
              width={service.width}
              height={service.height}
              style={{ width: 'auto' }}
            />
          </span>
        ))}
      </div>
    </>
  );

  return (
    <NavShell
      bar={bar}
      sheet={sheet}
      overHero={overHero}
      labels={{ open: copy.of(text.openMenu), close: copy.of(text.closeMenu) }}
    />
  );
}

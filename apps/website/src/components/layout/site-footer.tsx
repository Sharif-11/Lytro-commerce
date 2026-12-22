import { Link } from '@/components/ui/site-link';
import { Mark } from '@/components/ui/mark';
import { Wordmark } from '@/components/ui/wordmark';
import { HelpLineApi } from '@/lib/api/help-line-api';
import { APP_PAGE } from '@/lib/downloads/device';
import { whatsappHref } from '@/lib/contact/help-line-words';
import { SiteEnvironment } from '@/lib/env';
import { LiveFeatures } from '@/lib/features';
import { Copy, type Bilingual } from '@/lib/i18n/copy';
import type { Language } from '@/lib/i18n/language';
import { AppUrls } from '@/lib/urls';

const text = {
  tagline: {
    bn: 'বাংলাদেশি সেলারের জন্য আসল অনলাইন দোকান চালানোর সবচেয়ে সহজ উপায়: অর্ডার, পেমেন্ট, কুরিয়ার আর ফ্রড চেক, বাংলায়।',
    en: 'The simplest way for a Bangladeshi seller to run a real online shop: orders, payments, couriers and fraud checks, in Bangla.',
  },
  product: { bn: 'প্রোডাক্ট', en: 'Product' },
  features: { bn: 'ফিচার', en: 'Features' },
  why: { bn: 'কেন Lytro', en: 'Why Lytro' },
  pricing: { bn: 'প্রাইসিং', en: 'Pricing' },
  storefront: { bn: 'স্টোরফ্রন্ট', en: 'Storefront' },
  androidApp: { bn: 'Android অ্যাপ', en: 'Android app' },
  help: { bn: 'সাহায্য', en: 'Help' },
  faq: { bn: 'প্রশ্নোত্তর', en: 'FAQ' },
  setupHelp: { bn: 'সেটআপে সাহায্য', en: 'Setup help' },
  whatsapp: { bn: 'WhatsApp সাপোর্ট', en: 'WhatsApp support' },
  staffLogin: { bn: 'স্টাফ লগইন', en: 'Staff log in' },
  company: { bn: 'কোম্পানি', en: 'Company' },
  about: { bn: 'আমাদের সম্পর্কে', en: 'About us' },
  contact: { bn: 'যোগাযোগ', en: 'Contact' },
  terms: { bn: 'টার্মস', en: 'Terms' },
  privacy: { bn: 'প্রাইভেসি', en: 'Privacy' },
  listener: { bn: 'লিসেনার অ্যাপ', en: 'Listener app' },
  developers: { bn: 'ডেভেলপার', en: 'Developers' },
  made: {
    bn: 'ঢাকায় তৈরি, সারা বাংলাদেশের সেলারদের জন্য',
    en: 'Made in Dhaka, for sellers across Bangladesh',
  },
} satisfies Record<string, Bilingual>;

interface FooterLink {
  href: string;
  label: string;
  external?: boolean;
}

/** The sketch's footer: the wordmark, the line about Lytro and the Bangla lockup, then three link columns and the
    company line. Only pages that exist are linked (LANDING-PAGE-DESIGN.md §3 row 14): Terms and Privacy since Slice 9.8,
    Notices when its route ships. WhatsApp support is the help line's, when one is set (D8-69). */
export async function SiteFooter({ language }: { language: Language }) {
  const copy = new Copy(language);
  const env = SiteEnvironment.current();
  const whatsapp = (await new HelpLineApi(env).current())?.whatsapp ?? null;
  const urls = new AppUrls(env.appUrl);
  const live = new LiveFeatures(env.liveFeatures);

  const product: FooterLink[] = [
    { href: '/#features', label: copy.of(text.features) },
    { href: '/#why', label: copy.of(text.why) },
    { href: '/#pricing', label: copy.of(text.pricing) },
    ...(live.has('showcase') ? [{ href: '/#showcase', label: copy.of(text.storefront) }] : []),
    // SITE-PAGES-DESIGN §6b: the seller app's page, last in the column.
    { href: APP_PAGE, label: copy.of(text.androidApp) },
  ];
  const help: FooterLink[] = [
    { href: '/#faq', label: copy.of(text.faq) },
    { href: '/contact', label: copy.of(text.setupHelp) },
    { href: '/listener', label: copy.of(text.listener) },
    { href: '/developers', label: copy.of(text.developers) },
    ...(whatsapp !== null
      ? [{ href: whatsappHref(whatsapp), label: copy.of(text.whatsapp), external: true }]
      : []),
    { href: urls.staffSignIn(), label: copy.of(text.staffLogin), external: true },
  ];
  const company: FooterLink[] = [
    { href: '/about', label: copy.of(text.about) },
    { href: '/contact', label: copy.of(text.contact) },
    { href: '/terms', label: copy.of(text.terms) },
    { href: '/privacy', label: copy.of(text.privacy) },
  ];

  const columns = [
    { title: copy.of(text.product), links: product },
    { title: copy.of(text.help), links: help },
    { title: copy.of(text.company), links: company },
  ];

  return (
    <footer className="site-footer">
      <div className="wrap">
        <div className="fgrid2">
          <div>
            <span className="wm">
              <Wordmark height={40} tone="css" />
            </span>
            <p className="about">{copy.of(text.tagline)}</p>
            <span className="bn-lock" lang="bn">
              <Mark size={22} />
              লিট্রো
            </span>
          </div>
          <div className="cols">
            {columns.map((column) => (
              <div key={column.title}>
                <h2>{column.title}</h2>
                <ul>
                  {column.links.map((link) => (
                    <li key={link.href}>
                      {link.external || link.href.startsWith('/#') ? (
                        <a href={link.href}>{link.label}</a>
                      ) : (
                        <Link href={link.href}>{link.label}</Link>
                      )}
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </div>
        <div className="legal">
          <span>© 2026 Lytro</span>
          <span>{copy.of(text.made)}</span>
        </div>
      </div>
    </footer>
  );
}

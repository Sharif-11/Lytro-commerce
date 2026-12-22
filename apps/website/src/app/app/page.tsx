import QRCode from 'qrcode';
import { SiteFooter } from '@/components/layout/site-footer';
import { SiteNav } from '@/components/layout/site-nav';
import { buttonClass } from '@/components/ui/button';
import { Container } from '@/components/ui/container';
import { Icon } from '@/components/ui/icon';
import { Steps } from '@/components/ui/steps';
import { HelpLineApi } from '@/lib/api/help-line-api';
import { whatsappHref } from '@/lib/contact/help-line-words';
import { APP_PAGE } from '@/lib/downloads/device';
import { AppReleases, sizeInMegabytes } from '@/lib/downloads/release';
import { SiteEnvironment } from '@/lib/env';
import { Copy, type Bilingual } from '@/lib/i18n/copy';
import { requestLanguage } from '@/lib/i18n/read-language';
import { pageMetadata } from '@/lib/seo/site-pages';
import { InAppNote } from './in-app-note';

export const metadata = pageMetadata('app');

// docs/SITE-PAGES-DESIGN.md §6b, the prototype's `app` (brand/lytro-site-pages.html): the listener page's layout and
// parts, cut to what a seller needs. No setup guide, checksum or updates: the app updates itself from the same file.
const text = {
  crumb: { bn: 'লিট্রো অ্যাপ', en: 'Lytro app' },
  title: { bn: 'লিট্রো অ্যাপ ডাউনলোড করুন', en: 'Download the Lytro app' },
  lead: {
    bn: 'নতুন অর্ডার এলেই টোন বাজিয়ে জানায়। অর্ডার কনফার্ম, কুরিয়ার বুক আর লেবেল প্রিন্ট, সবই ফোন থেকে।',
    en: 'New orders ring on your phone. Confirm orders, book couriers and print labels, all from your phone.',
  },
  inApp: {
    bn: 'Facebook থেকে এসেছেন? ⋮ চেপে “Chrome-এ খুলুন” বা “Open in Chrome”, তারপর ডাউনলোড করুন।',
    en: 'Came from Facebook? Tap ⋮, then “Open in Chrome”, then download.',
  },
  download: { bn: 'APK ডাউনলোড করুন', en: 'Download the APK' },
  soon: {
    bn: 'এই মুহূর্তে ডাউনলোড করা যাচ্ছে না। একটু পরে আবার চেষ্টা করুন।',
    en: 'The app can’t be downloaded right now. Please try again in a little while.',
  },
  talk: { bn: 'আমাদের সাথে কথা বলুন', en: 'Talk to us' },
  scan: {
    bn: 'কম্পিউটারে আছেন? ফোনের ক্যামেরা দিয়ে স্ক্যান করুন।',
    en: 'On a computer? Scan this with your phone.',
  },
  qr: { bn: 'এই পেজের QR কোড', en: 'QR code for this page' },
  warn: {
    bn: 'শুধু lytro.app থেকে ডাউনলোড করুন। অন্য কেউ ফাইল পাঠালে ইনস্টল করবেন না।',
    en: 'Download only from lytro.app. Don’t install a file anyone sends you.',
  },
  installTitle: { bn: 'ইনস্টল করুন', en: 'Install it' },
  iphoneTitle: { bn: 'iPhone-এ', en: 'On an iPhone' },
  // {app} is the dashboard's host, app.lytro.app on production.
  iphone: {
    bn: 'iPhone-এর জন্য লিট্রো অ্যাপ নেই। Safari-তে {app} খুলে Share → Add to Home Screen চাপুন, হোম স্ক্রিন থেকে অ্যাপের মতোই খুলবে।',
    en: 'There’s no Lytro app for iPhone. Open {app} in Safari and tap Share → Add to Home Screen; it opens from your Home Screen like an app.',
  },
  help: { bn: 'কোনো ধাপে আটকে গেছেন? আমাদের মেসেজ করুন।', en: 'Stuck on a step? Message us.' },
  whatsapp: { bn: 'WhatsApp করুন', en: 'WhatsApp us' },
} satisfies Record<string, Bilingual>;

// Each step names the button in Bangla and in English, since the phone may show either.
const install: Bilingual[] = [
  {
    bn: 'Chrome সতর্ক করলে “তবুও ডাউনলোড করুন” বা “Download anyway” চাপুন',
    en: 'If Chrome warns you the file may be harmful, tap “Download anyway”',
  },
  {
    bn: 'ফাইলটি খুলুন। Android জিজ্ঞেস করলে Chrome থেকে ইনস্টলের অনুমতি দিন (“Allow from this source”)',
    en: 'Open the file. If Android asks, allow installs from Chrome (“Allow from this source”)',
  },
  {
    bn: 'Play Protect জিজ্ঞেস করলে “ইনস্টল করুন” বা “Install” চাপুন',
    en: 'If Play Protect asks, tap “Install”',
  },
];

export default async function SellerAppPage() {
  const language = await requestLanguage.read();
  const copy = new Copy(language);
  const env = SiteEnvironment.current();
  const release = await new AppReleases(env.sellerAppDownloadUrl).latest();
  // As §6: Help is the help line's WhatsApp, when one is set.
  const whatsapp = (await new HelpLineApi(env).current())?.whatsapp ?? null;
  // The QR opens this page on the phone, not the file, so the steps come with it.
  const qr = release
    ? await QRCode.toString(`${env.siteUrl}${APP_PAGE}`, {
        type: 'svg',
        errorCorrectionLevel: 'M',
        margin: 1,
      })
    : null;
  // Version and size only (SITE-PAGES-DESIGN §6b), the size rounded as the listener page does.
  const version = release
    ? language === 'bn'
      ? `ভার্সন ${release.version} · ${String(sizeInMegabytes(release.bytes))} MB`
      : `Version ${release.version} · ${String(sizeInMegabytes(release.bytes))} MB`
    : null;
  const dashboardHost = new URL(env.appUrl).host;

  return (
    <>
      <SiteNav language={language} current={APP_PAGE} />
      <main>
        <section className="relative overflow-hidden bg-brand-900 text-white">
          <div className="dot-grid pointer-events-none absolute inset-0" aria-hidden="true" />
          <Container className="relative grid items-center gap-7 py-14 sm:py-16 lg:grid-cols-[1fr_auto]">
            <div className="min-w-0">
              <p className="m-0 text-[14px] text-brand-100">
                lytro.app / <b className="text-white">{copy.of(text.crumb)}</b>
              </p>
              <h1 className="mt-4 text-[clamp(1.9rem,1.3rem+3vw,3rem)] leading-[1.22] font-extrabold">
                {copy.of(text.title)}
              </h1>
              <p className="mt-4 max-w-[640px] text-[17px] text-[#eef9f7]">{copy.of(text.lead)}</p>
              {release ? (
                <>
                  <InAppNote text={copy.of(text.inApp)} />
                  <div className="mt-5.5">
                    <a href={release.url} className={buttonClass('accent', 'lg')}>
                      <Icon name="download" />
                      {copy.of(text.download)}
                    </a>
                    <p className="mt-2.5 text-[14px] text-[#eef9f7]">{version}</p>
                  </div>
                </>
              ) : (
                <div className="mt-5.5">
                  <p className="mb-3.5 font-semibold">{copy.of(text.soon)}</p>
                  <a href="/contact" className={buttonClass('light-outline', 'md')}>
                    {copy.of(text.talk)}
                  </a>
                </div>
              )}
            </div>
            {qr ? (
              <div className="hidden max-w-[220px] justify-items-center gap-2.5 text-center text-[14px] text-[#eef9f7] lg:grid">
                <div
                  role="img"
                  aria-label={copy.of(text.qr)}
                  className="size-[172px] rounded-[14px] bg-white p-2 [&>svg]:size-full"
                  // The library's own drawing of this site's address: nothing a visitor or the bucket can change.
                  dangerouslySetInnerHTML={{ __html: qr }}
                />
                <p className="m-0">{copy.of(text.scan)}</p>
              </div>
            ) : null}
          </Container>
        </section>

        <section className="bg-white">
          <Container className="py-10 sm:py-14">
            <div className="mx-auto flex max-w-[720px] flex-col gap-5">
              <div
                role="note"
                className="flex items-start gap-2.5 rounded-[12px] bg-accent-100 px-3.5 py-3 font-semibold text-neutral-900"
              >
                <Icon name="shield" />
                <span>{copy.of(text.warn)}</span>
              </div>

              <h2 id="install" className="mt-5 scroll-mt-24 text-[22px] font-bold">
                {copy.of(text.installTitle)}
              </h2>
              <Steps>
                {install.map((step) => (
                  <li key={step.en}>{copy.of(step)}</li>
                ))}
              </Steps>

              <div className="grid grid-cols-[44px_1fr] items-start gap-x-3.5 gap-y-1 rounded-[18px] border border-line bg-white p-4.5 shadow-[0_1px_2px_rgba(16,32,31,0.05),0_2px_8px_-2px_rgba(16,32,31,0.06)]">
                <span className="row-span-2 grid size-11 place-items-center rounded-[12px] bg-brand-100 text-brand-800">
                  <Icon name="iphone" size={22} strokeWidth={1.8} />
                </span>
                <h3 className="text-[17px] font-bold">{copy.of(text.iphoneTitle)}</h3>
                <p className="m-0 text-neutral-700">
                  {copy.of(text.iphone).replace('{app}', dashboardHost)}
                </p>
              </div>

              {whatsapp !== null ? (
                <div className="mt-3 flex flex-wrap items-center gap-3 border-t border-neutral-200 pt-5">
                  <p className="m-0 text-neutral-700">{copy.of(text.help)}</p>
                  <a
                    href={whatsappHref(whatsapp)}
                    target="_blank"
                    rel="noreferrer"
                    className={buttonClass('outline', 'md')}
                  >
                    {copy.of(text.whatsapp)}
                  </a>
                </div>
              ) : null}
            </div>
          </Container>
        </section>
      </main>
      <SiteFooter language={language} />
    </>
  );
}

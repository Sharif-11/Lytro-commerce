import { Contact } from '@/components/landing/contact';
import { Faq } from '@/components/landing/faq';
import { Features } from '@/components/landing/features';
import { FinalCta } from '@/components/landing/final-cta';
import { Hero } from '@/components/landing/hero';
import { HowItWorks } from '@/components/landing/how-it-works';
import { Integrations } from '@/components/landing/integrations';
import { Pricing } from '@/components/landing/pricing';
import { Problems } from '@/components/landing/problems';
import { Proof } from '@/components/landing/proof';
import { Showcase } from '@/components/landing/showcase';
import { WhyLytro } from '@/components/landing/why-lytro';
import { ZeroRisk } from '@/components/landing/zero-risk';
import { SiteFooter } from '@/components/layout/site-footer';
import { SiteNav } from '@/components/layout/site-nav';
import { StickyCta } from '@/components/layout/sticky-cta';
import { HelpLineApi } from '@/lib/api/help-line-api';
import { PlansApi } from '@/lib/api/plans-api';
import { ServerApi } from '@/lib/api/server-api';
import { AppReleases } from '@/lib/downloads/release';
import { SiteEnvironment } from '@/lib/env';
import { LiveFeatures } from '@/lib/features';
import { Copy } from '@/lib/i18n/copy';
import { requestLanguage } from '@/lib/i18n/read-language';
import { pageMetadata } from '@/lib/seo/site-pages';
import { jsonLdText, landingStructuredData } from '@/lib/seo/structured-data';
import { AppUrls } from '@/lib/urls';
import { startingOffer } from '@/lib/pricing/starting-offer';
import { trialDaysOf } from '@/lib/pricing/trial-days';

export const metadata = pageMetadata('home');

// The page reads the visitor's language cookie and the live plan catalogue on every request; the catalogue
// fetch itself is cached for a minute (ServerApi), so a pricing change shows within that time.
export const dynamic = 'force-dynamic';

const sticky = {
  title: { bn: 'ফ্রি দোকান খুলুন', en: 'Open a free shop' },
  subtitle: { bn: 'কার্ড নেই, মাসিক ফি নেই', en: 'No card, no monthly fee' },
  action: { bn: 'শুরু করুন', en: 'Start' },
};

/** The landing page, top to bottom as the approved mobile-first sketch draws it (LANDING-PAGE-DESIGN.md §3,
    docs/brand/lytro-landing-v2.html); its look is app/site.css. */
export default async function LandingPage() {
  const language = await requestLanguage.read();
  const env = SiteEnvironment.current();
  const urls = new AppUrls(env.appUrl);
  const live = new LiveFeatures(env.liveFeatures);
  const copy = new Copy(language);
  const platformDomain = new URL(env.siteUrl).hostname;

  const api = new ServerApi({
    baseUrl: env.serverUrl,
    edgeSecret: env.edgeSecret,
    timeoutMs: 5000,
    revalidateSeconds: 60,
  });
  const plansApi = new PlansApi(api);
  const [catalogue, rates, paygPlan, helpLine, trial, sellerApp] = await Promise.all([
    plansApi.catalogue(),
    plansApi.rates(),
    plansApi.payAsYouGo(),
    new HelpLineApi(env).current(),
    plansApi.trial(),
    // SITE-PAGES-DESIGN §6b: the seller app's newest file, for the hero's Android download button.
    new AppReleases(env.sellerAppDownloadUrl).latest(),
  ]);
  // TRL-01: the free trial's days as the trial_days setting stands, for every line of the page that names them.
  const trialDays = trialDaysOf(trial);

  return (
    <>
      <script
        type="application/ld+json"
        // Built here from the catalogue, never from a visitor's input; jsonLdText escapes `<`.
        dangerouslySetInnerHTML={{
          __html: jsonLdText(landingStructuredData(env.siteUrl, catalogue, paygPlan)),
        }}
      />
      <SiteNav language={language} overHero trialDays={trialDays} />
      <main className="lp">
        <Hero
          language={language}
          signInUrl={urls.signIn()}
          platformDomain={platformDomain}
          showcaseLive={live.has('showcase')}
          trialDays={trialDays}
          apkFile={sellerApp?.url ?? null}
        />
        <Integrations language={language} />
        <Problems language={language} />
        <Features language={language} live={live} />
        <WhyLytro language={language} />
        {live.has('showcase') ? <Showcase language={language} /> : null}
        <HowItWorks language={language} />
        <Pricing
          language={language}
          catalogue={catalogue}
          paygPlan={paygPlan}
          trial={trial}
          rates={rates}
          urls={urls}
        />
        <Proof language={language} />
        <ZeroRisk language={language} offer={startingOffer(catalogue)} trialDays={trialDays} />
        <Faq
          language={language}
          offer={startingOffer(catalogue)}
          trialDays={trialDays}
          whatsapp={helpLine?.whatsapp ?? null}
          fairUse={rates?.some((rate) => rate.key === 'payg_unlock_phone') === true}
        />
        <Contact language={language} helpLine={helpLine} email={env.support.email} />
        <FinalCta language={language} signInUrl={urls.signIn()} />
      </main>
      <SiteFooter language={language} />
      <StickyCta
        href={urls.signIn()}
        title={copy.of(sticky.title)}
        subtitle={copy.of(sticky.subtitle)}
        action={copy.of(sticky.action)}
      />
    </>
  );
}

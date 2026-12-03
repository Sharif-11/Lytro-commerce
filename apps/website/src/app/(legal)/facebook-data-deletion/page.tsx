import type { Metadata } from 'next';
import { SiteFooter } from '@/components/layout/site-footer';
import { SiteNav } from '@/components/layout/site-nav';
import { Container } from '@/components/ui/container';
import { requestLanguage } from '@/lib/i18n/read-language';
import { DeletionCode } from './deletion-code';

// FACEBOOK-CONNECT-PLAN FC-15: where Meta's data-deletion request points the person. Lytro has already ended their
// Facebook connections and deleted its keys by the time they arrive; imported products are their shop's own and stay
// until they delete them. Not for search engines.
export const metadata: Metadata = {
  title: 'Facebook data deletion · Lytro',
  robots: { index: false, follow: false },
};

const WORDS = {
  title: ['ফেসবুক ডেটা মোছা', 'Facebook data deletion'],
  done: [
    'আপনার অনুরোধ পাওয়া গেছে। লিট্রো আপনার ফেসবুক সংযোগ বন্ধ করেছে আর সংযোগের চাবি মুছে ফেলেছে।',
    'Your request was received. Lytro has ended your Facebook connection and deleted its key.',
  ],
  products: [
    'পেজ থেকে ইমপোর্ট করা প্রোডাক্ট আপনার শপের নিজের; সেগুলো আপনি মুছলেই মুছবে।',
    'Products imported from your page are your shop’s own; they are deleted only when you delete them.',
  ],
  code: ['নিশ্চিতকরণ কোড', 'Confirmation code'],
  how: [
    'এখনো সংযোগ থাকলে লিট্রো ড্যাশবোর্ডের সেটিংস › Facebook ও Meta থেকে ডিসকানেক্ট করতে পারেন, বা ফেসবুকের Business Integrations থেকে লিট্রো সরাতে পারেন।',
    'If a connection remains, disconnect it in Lytro’s dashboard under Settings › Facebook and Meta, or remove Lytro in Facebook’s Business Integrations.',
  ],
} as const;

export default async function FacebookDataDeletionPage() {
  const language = await requestLanguage.read();
  const pick = (pair: readonly [string, string]): string => (language === 'bn' ? pair[0] : pair[1]);
  return (
    <>
      <SiteNav language={language} />
      <main className="legal-page">
        <Container>
          <h1>{pick(WORDS.title)}</h1>
          <p>{pick(WORDS.done)}</p>
          <p>{pick(WORDS.products)}</p>
          <DeletionCode label={pick(WORDS.code)} />
          <p>{pick(WORDS.how)}</p>
        </Container>
      </main>
      <SiteFooter language={language} />
    </>
  );
}

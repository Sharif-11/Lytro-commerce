import type { Metadata } from 'next';
import { SiteFooter } from '@/components/layout/site-footer';
import { SiteNav } from '@/components/layout/site-nav';
import { requestLanguage } from '@/lib/i18n/read-language';
import { DeleteSteps } from './delete-steps';
import { DELETE_WORDS, pickWords } from './words';
import './delete-account.css';

// PLAY-RELEASE-PLAN §1.1 case 13 (the owner, 2026-12-14/15; sketch lytro-site-pages.html #delete): Google Play's web
// route for deleting an account without the app. Phone, code, what goes, done. Not for search engines.
export const metadata: Metadata = {
  title: 'Delete your account · Lytro',
  robots: { index: false, follow: false },
};

export default async function DeleteAccountPage() {
  const language = await requestLanguage.read();
  const words = pickWords(DELETE_WORDS, language);
  return (
    <>
      <SiteNav language={language} />
      <main className="del-main">
        <div className="del-wrap">
          <DeleteSteps words={words} language={language} />
          <div className="del-info del-card" id="d-phone-info">
            <h3>{words.infoTitle}</h3>
            <div>
              <b>{words.infoOwnerTitle}</b>
              <p>{words.infoOwner}</p>
            </div>
            <div>
              <b>{words.infoStaffTitle}</b>
              <p>{words.infoStaff}</p>
            </div>
            <div>
              <b>{words.infoNoPhoneTitle}</b>
              <p>
                {words.infoNoPhone} <a href="/contact">{words.contactUs}</a>
              </p>
            </div>
          </div>
        </div>
      </main>
      <SiteFooter language={language} />
    </>
  );
}

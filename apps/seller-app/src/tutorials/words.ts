import { currentLanguage } from '../i18n';

/**
 * The tutorials' words (E1: F-34, F-35), Bangla first. They are the dashboard's own (apps/dashboard/src/i18n/locales/
 * tutorials) where the web has the line. Digits stay Latin, as everywhere in the app.
 */
const WORDS = {
  title: { bn: 'টিউটোরিয়াল', en: 'Tutorials' },
  lead: {
    bn: 'ছোট ছোট ভিডিওতে ধাপে ধাপে লিট্রো চালানো শিখুন। ক্রম অনুযায়ী দেখলে সবচেয়ে সহজ হয়।',
    en: 'Learn Lytro step by step in short videos. Watching them in order is easiest.',
  },
  part: { bn: 'পর্ব {{n}}', en: 'Part {{n}}' },
  watched: { bn: 'দেখা হয়েছে', en: 'Watched' },
  soon: { bn: 'শিগগিরই', en: 'Coming soon' },
  youtube: { bn: 'সব ভিডিও YouTube-এ দেখুন', en: 'Watch them all on YouTube' },
  loadFailed: { bn: 'টিউটোরিয়াল লোড করা যায়নি।', en: 'The tutorials could not be loaded.' },
  close: { bn: 'বন্ধ করুন', en: 'Close' },
  share: { bn: 'শেয়ার', en: 'Share' },
  play: { bn: 'চালান', en: 'Play' },
  pause: { bn: 'থামান', en: 'Pause' },
  seek: { bn: 'ভিডিও কোথায় আছে', en: 'Where the video is' },
  again: { bn: 'আবার দেখুন', en: 'Watch again' },
  next: { bn: 'পরের ভিডিও', en: 'Next video' },
  all: { bn: 'সব টিউটোরিয়াল', en: 'All tutorials' },
} as const;

export type TutorialWord = keyof typeof WORDS;

export function tw(key: TutorialWord, values: Record<string, string | number> = {}): string {
  return Object.entries(values).reduce<string>(
    (text, [name, value]) => text.replace(`{{${name}}}`, String(value)),
    WORDS[key][currentLanguage()],
  );
}

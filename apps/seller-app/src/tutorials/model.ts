/**
 * F-34, F-35: the tutorial videos, as GET /tutorials answers them (packages/validators' TutorialsView). The app keeps
 * its own copy of the shapes it reads, as src/hub/model.ts does, and of the series' numbers and names: the validators'
 * TUTORIAL_SERIES (packages/validators/src/api/tutorials/tutorials.ts) is in its main entry, which the app doesn't
 * bundle. The server answers the parts in the series' order, by these keys.
 */

/** Both languages of a line. */
export interface Words2 {
  en: string;
  bn: string;
}

/** A part's live file (TutorialVideoView): the stream, its cover, its length. */
export interface TutorialVideo {
  url: string;
  coverUrl: string;
  durationSeconds: number;
  version: number;
}

/** One part for the person: its file, if it has one, and whether they watched it (TutorialItemView). */
export interface TutorialItem {
  key: string;
  video: TutorialVideo | null;
  watched: boolean;
}

/** GET /tutorials: the series, the screens the person hid the rows on, and the YouTube playlist. */
export interface TutorialsView {
  parts: TutorialItem[];
  dismissed: string[];
  playlistUrl: string | null;
}

/** One part of the series: its key, its number ("6a" / "৬ক") and its name. */
export interface SeriesPart {
  key: string;
  part: Words2;
  name: Words2;
}

const words = (en: string, bn: string): Words2 => ({ en, bn });

/** TUTORIAL_SERIES' keys, numbers and names, in its order (§7.49's table). */
export const SERIES: readonly SeriesPart[] = [
  { key: '01-shop-setup', part: words('1', '১'), name: words('Shop setting', 'শপ সাজানো') },
  {
    key: '02-categories',
    part: words('2', '২'),
    name: words('Category management', 'ক্যাটাগরি ম্যানেজমেন্ট'),
  },
  {
    key: '03-add-product',
    part: words('3', '৩'),
    name: words('Adding a product', 'প্রোডাক্ট যোগ'),
  },
  { key: '04-share-links', part: words('4', '৪'), name: words('Sharing links', 'লিংক শেয়ার') },
  { key: '05-meta-pixel', part: words('5', '৫'), name: words('Meta Pixel', 'Meta Pixel') },
  {
    key: '06a-boost',
    part: words('6a', '৬ক'),
    name: words('Boosting a product', 'প্রোডাক্ট বুস্ট'),
  },
  {
    key: '06b-ad-campaign',
    part: words('6b', '৬খ'),
    name: words('Ad campaign', 'অ্যাড ক্যাম্পেইন'),
  },
  { key: '07-steadfast', part: words('7', '৭'), name: words('Steadfast', 'Steadfast') },
  {
    key: '08-pathao-redx',
    part: words('8', '৮'),
    name: words('Pathao and RedX', 'Pathao আর RedX'),
  },
  { key: '09-orders', part: words('9', '৯'), name: words('Handling orders', 'অর্ডার হ্যান্ডলিং') },
  { key: '10-bkash', part: words('10', '১০'), name: words('bKash', 'বিকাশ') },
  { key: '11-nagad', part: words('11', '১১'), name: words('Nagad', 'নগদ') },
  { key: '12-theme', part: words('12', '১২'), name: words('Theme', 'থিম') },
  { key: '13-plan', part: words('13', '১৩'), name: words('Plan', 'প্ল্যান') },
];

/** §7.49: a video counts as watched once it has played to the end or past this share of its length. */
export const WATCHED_SHARE = 0.9;

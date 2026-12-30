import { shopLinkDate } from '@lytronix/validators';
import type { MailWords } from '../../../common/i18n/bilingual';
import type { NotificationText } from '../../notifications/notification-words';

// SHOP-LINK-CHANGE-DESIGN SLC-12, SLC-17 (approved 2026-12-29): what the owner is told. Short, what happened and what to
// do, never "redirect" or "URL"; the date as the owner approved it ("28 Jan 2027"), in both languages.

/** The owner's own line (2026-12-29, "only this line"). */
const PUT_IT_EVERYWHERE = {
  bn: 'ফেসবুক পেজ, পোস্ট এবং অ্যাডে সবসময় নতুন লিংক ব্যবহার করুন।',
  en: 'Always use the new link on your Facebook page, posts and ads.',
} as const;

/** SLC-17: a change, by the owner on any device or by Lytro: email, bell and push. */
export function linkChangedWords(input: { newHost: string; lastDay: string }): MailWords {
  const date = shopLinkDate(input.lastDay);
  return {
    bn: {
      subject: 'শপের লিংক বদলানো হয়েছে',
      body: `নতুন লিংক: ${input.newHost}। পুরনো লিংক ${date} পর্যন্ত কাজ করবে। ${PUT_IT_EVERYWHERE.bn}`,
    },
    en: {
      subject: 'Shop link changed',
      body: `New link: ${input.newHost}. The old link works until ${date}. ${PUT_IT_EVERYWHERE.en}`,
    },
  };
}

/** SLC-12: the one reminder, 7 days before the old link stops: bell and push only, no SMS (SL-18). */
export function linkEndingText(lastDay: string): NotificationText {
  const date = shopLinkDate(lastDay);
  return {
    bn: {
      title: 'শপের লিংক',
      body: `পুরনো লিংক ${date} পর্যন্ত কাজ করবে। ${PUT_IT_EVERYWHERE.bn}`,
    },
    en: { title: 'Shop link', body: `The old link works until ${date}. ${PUT_IT_EVERYWHERE.en}` },
  };
}

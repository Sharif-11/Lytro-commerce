import { Icon } from '@/components/ui/icon';
import { whatsappHref } from '@/lib/contact/help-line-words';
import { Copy, type Bilingual } from '@/lib/i18n/copy';
import type { Language } from '@/lib/i18n/language';
import { feeAnswer, type StartingOffer } from '@/lib/pricing/starting-offer';
import { DEFAULT_TRIAL_DAYS } from '@/lib/pricing/trial-days';

const text = {
  eyebrow: { bn: 'প্রশ্ন থাকতে পারে', en: 'Questions' },
  title: { bn: 'সোজা উত্তর', en: 'Straight answers' },
  lead: {
    bn: 'DM-এ সেলাররা যা জিজ্ঞেস করেন, সেগুলোরই উত্তর, যেভাবে ওখানে দিই সেভাবে।',
    en: 'The questions sellers ask us in DMs, answered the way we answer there.',
  },
  leadWhatsapp: {
    bn: 'আরও কিছু জানতে চাইলে WhatsApp-এ লিখুন।',
    en: 'Anything else, write to us on WhatsApp.',
  },
  ask: { bn: 'WhatsApp-এ জিজ্ঞেস করুন', en: 'Ask on WhatsApp' },
} satisfies Record<string, Bilingual>;

// PAYG-FAIR-USE-PLAN (the sketch's `pf-site`): with fair use on, the answers that name pay-as-you-go's fees say the new
// ones. Until then, the answers as they were.
const items: { q: Bilingual; a: Bilingual; aFairUse?: Bilingual; live?: boolean }[] = [
  {
    // PREPAID-PLAN §11 (FAQ 01): pay-as-you-go is retired; after the trial a plan is paid monthly. The answer is written
    // from the live plans (`offer`, starting-offer.ts); this is only its key.
    q: { bn: 'মাসিক ফি দিতে হবে?', en: 'Do I have to pay a monthly fee?' },
    a: { bn: '', en: '' },
    live: true,
  },
  {
    q: {
      bn: 'আমি ফেসবুক পেজ থেকে বিক্রি করি। ওয়েবসাইট লাগবে?',
      en: 'I sell from a Facebook page. Do I need a website?',
    },
    a: {
      bn: 'না। পেজেই বিক্রি করুন। Lytro শুধু অর্ডার কনফার্ম, কুরিয়ার বুক আর পেমেন্ট মেলানোর এক জায়গা দেয়। স্টোরফ্রন্ট চাইলে আছে, না চাইলে বন্ধ রাখা যায়।',
      en: 'No. Keep selling on your page. Lytro gives you one place to confirm orders, book couriers and match payments. The storefront is there when you want it, and you can switch it off.',
    },
  },
  {
    q: {
      bn: 'কোন কুরিয়ার আর পেমেন্ট সাপোর্ট করে?',
      en: 'Which couriers and payments are supported?',
    },
    a: {
      bn: 'পেমেন্টে বিকাশ আর নগদ, কুরিয়ারে লঞ্চে Steadfast আর Pathao, সবই আপনার নিজের অ্যাকাউন্টে। নতুনগুলো লাইভ হলে যোগ হয়, আজ যা কাজ করে শুধু সেটাই লেখা থাকে।',
      en: 'bKash and Nagad for payments, Steadfast and Pathao for courier booking at launch, each on your own account. More are added as they go live, and we only list what works today.',
    },
  },
  {
    q: { bn: 'আমার ডেটা কি অন্য দোকান দেখতে পায়?', en: 'Is my data safe from other shops?' },
    a: {
      bn: 'না। আপনার অর্ডার, কাস্টমার আর পেমেন্ট শুধু আপনার দোকানের। প্রতিটা রিকোয়েস্ট আপনার দোকানের সাথে মিলিয়ে দেখা হয়, আর কে কী বদলালো তার লগ থাকে।',
      en: 'No. Your orders, customers and payments belong to your shop only. Every request is checked against your shop, and every change is logged with who made it.',
    },
  },
  {
    // PREPAID-PLAN §7, §11 (FAQ 05): the trial ends into grace and the lapse ladder, never pay-as-you-go.
    q: { bn: 'ট্রায়াল শেষ হলে কী হয়?', en: 'What happens when the trial ends?' },
    a: {
      bn: 'শপ চালু রাখতে একটা প্ল্যান নিন। না নিলে আরও ৩ দিন সব চলবে, তারপর শপ রিড-অনলি হবে আর স্টোরফ্রন্ট বন্ধ থাকবে। ডেটা থেকে যায়, প্ল্যান নিলেই সব আবার চালু। শপ রিড-অনলি হলে প্ল্যানের না-খরচ হওয়া ক্রেডিট বাতিল হয়; টপ-আপ করা ক্রেডিট থেকে যায়।',
      en: "Pick a plan to keep the shop running. If you don't, everything keeps working for 3 more days, then the shop becomes read-only and the storefront goes offline. Your data stays, and taking a plan brings it all back. When the shop becomes read-only, unspent plan credits are cancelled; credits you topped up stay.",
    },
  },
  {
    q: { bn: 'স্টাফ যোগ করা যাবে?', en: 'Can I add staff?' },
    a: {
      bn: 'হ্যাঁ। স্টাফের নিজের ফোন নম্বর দিয়ে যোগ করুন আর রোল দিন: শুধু অর্ডার, শুধু প্রোডাক্ট, বা সব। কে কী দেখবে সেটা আপনার হাতে।',
      en: 'Yes. Add staff with their own phone number and give each a role: orders only, products only, or everything. You decide who sees what.',
    },
  },
];

/** The sketch's FAQ: the heading (and a WhatsApp button when the help line has a number) beside a numbered list of
    native disclosure elements, the first answer open and one open at a time through the shared `name`. */
export function Faq({
  language,
  whatsapp,
  fairUse = false,
  offer = null,
  trialDays = DEFAULT_TRIAL_DAYS,
}: {
  language: Language;
  whatsapp: string | null;
  /** PAYG-FAIR-USE-PLAN: fair use is on, as the rates say (`GET /rates` names the unlock's). */
  fairUse?: boolean;
  /** PREPAID-PLAN §11: the cheapest plan's monthly price and credits, from the live plans; null shows no figures. */
  offer?: StartingOffer | null;
  /** The free trial's days, as GET /plans/trial gives them. */
  trialDays?: number;
}) {
  const copy = new Copy(language);
  const lead =
    whatsapp !== null ? `${copy.of(text.lead)} ${copy.of(text.leadWhatsapp)}` : copy.of(text.lead);
  return (
    <section className="sec tint" id="faq">
      <div className="wrap faq-wrap">
        <div className="faq-head">
          <span className="eyebrow">
            <i />
            <span>{copy.of(text.eyebrow)}</span>
          </span>
          <h2>{copy.of(text.title)}</h2>
          <p>{lead}</p>
          {whatsapp !== null ? (
            <a href={whatsappHref(whatsapp)} className="btn btn-outline btn-sm">
              <Icon name="message" size={18} />
              <span>{copy.of(text.ask)}</span>
            </a>
          ) : null}
        </div>
        <div className="faq-list">
          {items.map((item, index) => (
            <details key={item.q.en} name="faq" open={index === 0}>
              <summary>
                <span className="n">{String(index + 1).padStart(2, '0')}</span>
                <span className="q">{copy.of(item.q)}</span>
                <span className="tg" aria-hidden="true">
                  <Icon name="plus" size={20} strokeWidth={2.4} />
                </span>
              </summary>
              <div className="a">
                <p>
                  {item.live === true
                    ? feeAnswer(copy, offer, trialDays)
                    : copy.of(fairUse ? (item.aFairUse ?? item.a) : item.a)}
                </p>
              </div>
            </details>
          ))}
        </div>
      </div>
    </section>
  );
}

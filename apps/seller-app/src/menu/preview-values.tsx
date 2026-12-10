import type { MeShop } from '../hub/model';
import { MenuBody } from './screens/menu';
import { SettingsBody } from './screens/settings';

const nothing = (): void => undefined;

/** The sketch's owner, রুমানা আক্তার, in মেঘ ফ্যাশন on Growth, with a second shop to change to. */
const ME: MeShop = {
  isOwner: true,
  permissions: [],
  name: 'রুমানা আক্তার',
  roles: [],
  shops: [
    { slug: 'megh-fashion', shopName: 'মেঘ ফ্যাশন', role: 'owner' },
    { slug: 'megh-kids', shopName: 'মেঘ কিডস', role: 'owner' },
  ],
  tenant: {
    slug: 'megh-fashion',
    shopName: 'মেঘ ফ্যাশন',
    state: 'active',
    suspended: false,
    periodEnd: null,
    logo: null,
    planName: 'Growth',
  },
};

/** F-01 with the sketch's values: 3 of 3 seats, Growth with 70 days left, 2 notices, chat and support open. */
export function MenuPreview(): React.JSX.Element {
  return (
    <MenuBody
      view={{
        me: ME,
        shopName: 'মেঘ ফ্যাশন',
        seats: '3/3 সিট',
        billing: 'Growth · 70 দিন বাকি',
        notices: 2,
        tutorials: 'ভিডিও দেখে লিট্রো শিখুন',
        chat: true,
        support: 'WhatsApp বা কল · এখন খোলা',
        shops: true,
      }}
      onOpen={nothing}
    />
  );
}

/** F-02 for the owner: every row, tax with one default class. */
export function SettingsPreview(): React.JSX.Element {
  return (
    <SettingsBody
      viewer={{ isOwner: true, permissions: [] }}
      taxSub="স্ট্যান্ডার্ড VAT ডিফল্ট · 2টি ক্লাস"
      onOpen={nothing}
    />
  );
}

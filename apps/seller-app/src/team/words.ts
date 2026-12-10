import { currentLanguage } from '../i18n';

/**
 * The team's words (E1: F-03…F-06), Bangla first. They are the dashboard's own (apps/dashboard/src/i18n/locales/menu,
 * the team's keys) where the web has the line, and the approved sketch's (docs/brand/lytro-seller-app-v2.html,
 * F-03…F-06) where only the app draws it. Digits stay Latin.
 */
const WORDS = {
  // F-03: the people
  title: { bn: 'টিম', en: 'Team' },
  seats: {
    bn: 'মালিকসহ {{total}}টির মধ্যে {{used}}টি সিট',
    en: '{{used}} of {{total}} seats, owner included',
  },
  seatsUnlimited: {
    bn: 'মালিকসহ {{used}}টা সিট ব্যবহার হচ্ছে; কোনো লিমিট নেই',
    en: '{{used}} seats in use, owner included; no limit',
  },
  owner: { bn: 'মালিক', en: 'Owner' },
  off: { bn: 'ইনঅ্যাক্টিভ', en: 'Off' },
  noPassword: { bn: 'পাসওয়ার্ড সেট হয়নি', en: 'Password not set' },
  noRole: { bn: 'কোনো রোল নেই', en: 'No role' },
  roles: { bn: 'রোল', en: 'Roles' },
  addStaff: { bn: 'স্টাফ যোগ', en: 'Add staff' },
  loadFailed: { bn: 'টিম লোড হয়নি', en: "The team didn't load" },
  staffAdded: { bn: '{{name}} যোগ হয়েছে', en: '{{name}} added' },
  saved: { bn: 'সেভ হয়েছে', en: 'Saved' },
  copied: { bn: 'কপি হয়েছে', en: 'Copied' },

  // F-04: adding someone
  staffTitle: { bn: 'স্টাফ যোগ করুন', en: 'Add staff' },
  addLead: {
    bn: 'তিনি ফোন নম্বর আর এই প্রথম পাসওয়ার্ডে লগইন করবেন, তারপর নিজের পাসওয়ার্ড দেবেন।',
    en: 'They sign in with the phone number and this first password, then choose their own.',
  },
  phone: { bn: 'ফোন নম্বর', en: 'Phone number' },
  nameOpt: { bn: 'নাম (অপশনাল)', en: 'Name (optional)' },
  namePh: { bn: 'যেমন: কামাল', en: 'e.g. Kamal' },
  phoneInvalid: {
    bn: 'সঠিক মোবাইল নম্বর দিন, যেমন 1711 234 567।',
    en: 'Enter a mobile number, like 1711 234 567.',
  },
  firstPw: { bn: 'প্রথম পাসওয়ার্ড', en: 'First password' },
  rolesPick: { bn: 'রোল', en: 'Roles' },
  roleNoneSheet: {
    bn: 'এখনো কোনো রোল নেই। এই স্টাফকে দিতে একটা রোল তৈরি করুন।',
    en: 'No roles yet. Create one to give this person.',
  },
  createRole: { bn: 'নতুন রোল', en: 'Create a role' },
  roleNewTitle: { bn: 'নতুন রোল', en: 'New role' },
  roleCreatePick: { bn: 'তৈরি করে বেছে নিন', en: 'Create and choose' },
  rolesDone: { bn: 'ঠিক আছে', en: 'Done' },

  // Editing someone (the web's sh-staff-edit)
  stEditTitle: { bn: 'স্টাফ এডিট', en: 'Edit staff' },
  stSaveBtn: { bn: 'সেভ', en: 'Save' },
  stPhoneFixed: {
    bn: 'ফোন নম্বর বদলানো যায় না; নতুন নম্বর মানে নতুন স্টাফ।',
    en: 'The phone number cannot change; a new number is a new staff member.',
  },
  stPwBtn: { bn: 'পাসওয়ার্ড রিসেট', en: 'Reset password' },
  stPwSub: { bn: 'নতুন পাসওয়ার্ড দিন', en: 'Give a new password' },
  stReactivate: { bn: 'আবার অ্যাক্টিভ করুন', en: 'Reactivate' },
  stReactivateSub: {
    bn: 'আবার লগইন করতে পারবেন; একটা সিট লাগবে।',
    en: 'They can sign in again; it takes a seat.',
  },
  stDeactivate: { bn: 'ইনঅ্যাক্টিভ করুন', en: 'Deactivate' },
  nobodyDeleted: {
    bn: 'ইনঅ্যাক্টিভ করলে কাজের হিস্ট্রি থাকে আর সিট খালি হয়। কাউকে ডিলিট করা হয় না।',
    en: 'Deactivating keeps the history and frees the seat. Nobody is deleted.',
  },
  stDeactTitle: { bn: '{{name}}-কে ইনঅ্যাক্টিভ করবেন?', en: 'Deactivate {{name}}?' },
  stDeactCons: {
    bn: 'এখনই লগআউট হয়ে যাবেন, আর লগইন করতে পারবেন না। সিটটা খালি হবে; কাজের হিস্ট্রি থাকবে। পরে আবার অ্যাক্টিভ করা যাবে।',
    en: 'They are signed out at once and cannot sign in. The seat frees up; their history stays. You can reactivate later.',
  },
  keep: { bn: 'রাখুন', en: 'Keep it' },
  stReactivated: { bn: '{{name}} আবার অ্যাক্টিভ', en: '{{name}} reactivated' },
  stDeactivated: {
    bn: '{{name}} ইনঅ্যাক্টিভ · একটা সিট খালি হলো',
    en: '{{name}} deactivated · a seat is free',
  },
  stPwTitle: { bn: 'নতুন পাসওয়ার্ড দিন', en: 'Reset the password' },
  stPwLead: {
    bn: '{{name}}-এর জন্য নতুন পাসওয়ার্ড তৈরি হয়েছে। এটা একবারই দেখা যাবে।',
    en: 'A new password is made for {{name}}. It shows once.',
  },
  stPwNote: {
    bn: 'পাসওয়ার্ডটা স্টাফকে জানিয়ে দিন। প্রথম লগইনে এটা বদলাতে হবে; আগের সব ডিভাইস থেকে লগআউট হয়ে গেছে।',
    en: 'Read it out or send it. It must be changed at first sign-in; their old sessions end.',
  },
  stPwDone: { bn: 'হয়ে গেছে', en: 'Done' },
  copy: { bn: 'কপি', en: 'Copy' },

  // F-06: no seat is free
  stFullTitle: { bn: 'সিট খালি নেই', en: 'No seat is free' },
  stSeePlans: { bn: 'প্ল্যান দেখুন', en: 'See plans' },
  stBuySeat: { bn: 'সিট কিনুন', en: 'Buy a seat' },
  done: { bn: 'ঠিক আছে', en: 'Done' },
  stAddFullLead: {
    bn: 'মালিকসহ {{total}}টা সিটই ব্যবহার হচ্ছে।',
    en: 'All {{total}} seats are in use, the owner’s included.',
  },
  stReactFullLead: {
    bn: '{{name}}-কে আবার অ্যাক্টিভ করতে একটা সিট লাগবে: {{total}}টির মধ্যে {{used}}টিই ব্যবহার হচ্ছে।',
    en: 'Reactivating {{name}} needs a seat: {{used}} of {{total}} are in use.',
  },
  stWaysNoPay: {
    bn: 'সিট খালি করতে কাউকে ইনঅ্যাক্টিভ করুন। সিট কেনা বা প্ল্যান বদলানো শুধু মালিক পারেন।',
    en: 'Deactivate someone to free a seat; the owner can buy a seat or change the plan.',
  },
  stAddWaysBoth: {
    bn: 'নতুন কাউকে যোগ করতে কাউকে ইনঅ্যাক্টিভ করুন, একটা সিট কিনুন ({{price}}/মাস), বা {{plan}}-এ যান।',
    en: 'To add someone, deactivate someone, buy a seat ({{price}}/month), or move to {{plan}}.',
  },
  stAddWaysSeat: {
    bn: 'নতুন কাউকে যোগ করতে কাউকে ইনঅ্যাক্টিভ করুন, বা একটা সিট কিনুন ({{price}}/মাস)।',
    en: 'To add someone, deactivate someone or buy a seat ({{price}}/month).',
  },
  stAddWaysPlan: {
    bn: 'নতুন কাউকে যোগ করতে কাউকে ইনঅ্যাক্টিভ করুন, বা {{plan}}-এ যান।',
    en: 'To add someone, deactivate someone or move to {{plan}}.',
  },
  stAddWaysNone: {
    bn: 'নতুন কাউকে যোগ করতে আগে কাউকে ইনঅ্যাক্টিভ করুন।',
    en: 'To add someone, deactivate someone first.',
  },
  stWaysBoth: {
    bn: 'কাউকে ইনঅ্যাক্টিভ করুন, একটা সিট কিনুন ({{price}}/মাস), বা {{plan}}-এ যান।',
    en: 'Deactivate someone, buy a seat ({{price}}/month), or move to {{plan}}.',
  },
  stWaysSeat: {
    bn: 'কাউকে ইনঅ্যাক্টিভ করুন, বা একটা সিট কিনুন ({{price}}/মাস)।',
    en: 'Deactivate someone or buy a seat ({{price}}/month).',
  },
  stWaysPlan: {
    bn: 'কাউকে ইনঅ্যাক্টিভ করুন, বা {{plan}}-এ যান।',
    en: 'Deactivate someone or move to {{plan}}.',
  },
  stWaysNone: { bn: 'আগে কাউকে ইনঅ্যাক্টিভ করুন।', en: 'Deactivate someone first.' },

  // F-05: the roles
  rolesTitle: { bn: 'রোল', en: 'Roles' },
  roleTitle: { bn: 'রোল: {{name}}', en: 'Role: {{name}}' },
  roleLead: {
    bn: 'এই রোলের {{n}} জন · মালিকের সব অনুমতি থাকে',
    en: '{{n}} with this role · the owner holds every permission',
  },
  holders: { bn: '{{count}} জন', en: '{{count}} people' },
  holdersOne: { bn: '{{count}} জন', en: '{{count}} person' },
  roleNone: {
    bn: 'এখনো কোনো রোল নেই। স্টাফ কী কী করতে পারবে, তা দিয়ে প্রথম রোলটা তৈরি করুন।',
    en: 'No roles yet. Make the first from what staff may do.',
  },
  roleName: { bn: 'রোলের নাম', en: 'Role name' },
  roleNamePh: { bn: 'যেমন: বিলিং স্টাফ', en: 'e.g. Billing staff' },
  roleNameNeeded: { bn: 'রোলের একটা নাম দিন।', en: 'Give the role a name.' },
  save: { bn: 'সেভ করুন', en: 'Save' },
  roleCreateBtn: { bn: 'রোল তৈরি করুন', en: 'Create the role' },
  roleSaved: { bn: 'রোল সেভ হয়েছে', en: 'Role saved' },
  roleCreated: { bn: '{{name}} তৈরি হয়েছে', en: '{{name}} created' },
  roleDeleted: { bn: 'রোল ডিলিট হয়েছে', en: 'Role deleted' },
  roleDelete: { bn: 'ডিলিট', en: 'Delete' },
  roleDelTitle: { bn: '"{{role}}" ডিলিট করবেন?', en: 'Delete "{{role}}"?' },
  roleDelLead: {
    bn: 'রোলটা ডিলিট হবে। কোনো স্টাফের এই রোল নেই, তাই কারো কাজে প্রভাব পড়বে না।',
    en: "The role is deleted. Nobody holds it, so nobody's work changes.",
  },
  roleDelUsedOne: {
    bn: '{{count}} জনের এই রোল আছে। আগে তাকে অন্য রোল দিন, তারপর ডিলিট করতে পারবেন।',
    en: '{{count}} person holds this role. Give them another role first, then it can be deleted.',
  },
  roleDelUsed: {
    bn: '{{count}} জনের এই রোল আছে। আগে তাদের অন্য রোল দিন, তারপর ডিলিট করতে পারবেন।',
    en: '{{count}} people hold this role. Give them another role first, then it can be deleted.',
  },
  rename: { bn: 'নাম বদলান', en: 'Rename' },
  cancel: { bn: 'ক্যানসেল', en: 'Cancel' },
  more: { bn: 'আরও', en: 'More' },
  // The permission groups (the sketch's F-05 grp headings; the fourth holds the web's remaining rows).
  grpOrders: { bn: 'অর্ডার', en: 'Orders' },
  grpProducts: { bn: 'প্রোডাক্ট', en: 'Products' },
  grpMoney: { bn: 'টাকা', en: 'Money' },
  grpShop: { bn: 'টিম ও শপ', en: 'Team and shop' },
  // The permissions in the web's words (PERMISSION_ROWS).
  pmOrdersRead: { bn: 'অর্ডার দেখা', en: 'See orders' },
  pmOrdersManage: {
    bn: 'অর্ডার কনফার্ম, শিপ ও ক্যানসেল করা',
    en: 'Confirm, ship and cancel orders',
  },
  pmOrdersDelete: { bn: 'ভুল অর্ডার ডিলিট করা', en: 'Delete orders made by mistake' },
  pmCustomersRead: { bn: 'কাস্টমার দেখা', en: 'See customers' },
  pmCustomersManage: {
    bn: 'কাস্টমারের পাসওয়ার্ড দেওয়া ও তথ্য ডিলিট করা',
    en: "Set customers' passwords and delete their details",
  },
  pmProductsRead: { bn: 'প্রোডাক্ট দেখা', en: 'See products' },
  pmProductsManage: { bn: 'প্রোডাক্ট যোগ ও এডিট করা', en: 'Add and change products' },
  pmStockRead: { bn: 'স্টক দেখা', en: 'See stock' },
  pmStockManage: { bn: 'স্টক, কস্ট ও কেনাকাটা বদলানো', en: 'Change stock, costs and purchases' },
  pmKeys: { bn: 'API কী তৈরি ও ক্যানসেল করা', en: 'Make and revoke API keys' },
  pmStaffRead: { bn: 'টিম দেখা', en: 'See the team' },
  pmStaffManage: { bn: 'স্টাফ যোগ ও রোল বদলানো', en: 'Add staff and change roles' },
  pmBalanceRead: { bn: 'ক্রেডিট দেখা', en: 'See your credits' },
  pmBalanceManage: { bn: 'ক্রেডিট টপ-আপ করা', en: 'Top up credits' },
  pmPaymentsRead: { bn: 'প্ল্যান ও বিলিং দেখা', en: 'See the plan and billing' },
  pmPaymentsManage: {
    bn: 'প্ল্যান, অ্যাড-অন ও প্যাকের পেমেন্ট করা',
    en: 'Pay for the plan, add-ons and packs',
  },
  pmAudit: { bn: 'অ্যাক্টিভিটি দেখা', en: 'See the activity' },
  pmSettings: {
    bn: 'শপ সেটিংস, ডেলিভারি ও ব্র্যান্ড বদলানো',
    en: 'Change shop settings, delivery and brand',
  },
  spends: { bn: 'ক্রেডিট খরচ করে', en: 'Spends your credits' },
} as const;

export type TeamWordKey = keyof typeof WORDS;

/** One of the team's lines in the app's language, its {{names}} filled in. */
export function tw(key: TeamWordKey, values: Record<string, string | number> = {}): string {
  const text: string = WORDS[key][currentLanguage()];
  return text.replace(/\{\{(\w+)\}\}/g, (_, name: string) => {
    const value = values[name];
    return value === undefined ? '' : String(value);
  });
}

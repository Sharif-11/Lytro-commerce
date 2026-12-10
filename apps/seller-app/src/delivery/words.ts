import { currentLanguage } from '../i18n';

/**
 * Delivery's words (E1: F-28), Bangla first. They are the dashboard's own (apps/dashboard/src/i18n/locales/shop, the
 * delivery page's keys) where the web has the line, and the approved sketch's (docs/brand/lytro-seller-app-v2.html,
 * F-28) where only the app draws it: a fixed zone's line under its name, and a zone's areas counted. Digits stay Latin.
 */
const WORDS = {
  title: { bn: 'ডেলিভারি', en: 'Delivery' },
  loadFailed: { bn: 'ডেলিভারি লোড হয়নি', en: "Delivery didn't load" },
  saved: { bn: 'সেভ হয়েছে', en: 'Saved' },
  save: { bn: 'সেভ করুন', en: 'Save' },
  cancel: { bn: 'ক্যানসেল', en: 'Cancel' },
  back: { bn: 'ফিরে যান', en: 'Back' },

  // The page
  homeArea: { bn: 'আপনার এলাকা', en: 'Home area' },
  homeAreaHelp: {
    bn: 'একটা সিটি, একটা জেলা, বা আপনার নিজের থানাগুলো।',
    en: 'A city, a district, or your own thanas.',
  },
  // The sketch's lines under the two fixed zones (the web shows them as two fields).
  homeLine: { bn: '{{area}}র সব থানা', en: 'Every thana of {{area}}' },
  fallbackLine: { bn: 'বাকি সব জেলা', en: 'Every other district' },
  // The sketch's "6টি থানা": a zone with more than two areas, counted.
  citiesN: { bn: '{{n}}টি সিটি', en: '{{n}} cities' },
  citiesOne: { bn: '{{n}}টি সিটি', en: '{{n}} city' },
  zillasN: { bn: '{{n}}টি জেলা', en: '{{n}} districts' },
  zillasOne: { bn: '{{n}}টি জেলা', en: '{{n}} district' },
  thanasN: { bn: '{{n}}টি থানা', en: '{{n}} thanas' },
  thanasOne: { bn: '{{n}}টি থানা', en: '{{n}} thana' },
  noDelivery: { bn: 'ডেলিভারি নেই', en: 'No delivery' },
  noDelOutside: { bn: '{{area}}-র বাইরে ডেলিভারি নেই', en: 'No delivery outside {{area}}' },
  noDelOutsideHint: {
    bn: 'চালু থাকলে {{area}}-র বাইরের অর্ডার নেওয়া হবে না।',
    en: 'While on, orders from outside {{area}} are not taken.',
  },
  zonesFull: {
    bn: 'সর্বোচ্চ 20টি জোন হয়ে গেছে। নতুন এলাকা আগের কোনো জোনে যোগ করুন।',
    en: '20 zones is the most. Add new areas to a zone you have.',
  },
  addZone: { bn: 'জোন যোগ', en: 'Add zone' },
  zonesNone: {
    bn: 'নিজের কোনো জোন নেই। যেসব এলাকার চার্জ আলাদা, তাদের জন্য একটা জোন যোগ করুন।',
    en: 'No zones of your own yet. Add one for areas whose charge differs.',
  },
  perKg: { bn: '1 কেজির পর প্রতি কেজিতে বাড়তি', en: 'Extra per kg after the first' },
  perKgNote: {
    bn: 'শুধু "ওজন অনুযায়ী" প্রোডাক্টে লাগে। আগের অর্ডার বদলায় না।',
    en: 'Only for weight-adjusted products. Past orders do not change.',
  },
  checkAddress: { bn: 'ঠিকানা চেক করুন', en: 'Check an address' },
  checkAddressH: {
    bn: 'থানা সিলেক্ট করুন, কোন জোনে কত চার্জ পড়বে দেখুন।',
    en: 'Pick a thana to see its zone and charge.',
  },
  districtThana: { bn: 'জেলা ও থানা', en: 'District and thana' },
  matchedThana: { bn: 'থানা ধরে মিলেছে', en: 'matched by thana' },
  matchedCity: { bn: 'সিটি ধরে মিলেছে', en: 'matched by city' },
  matchedDistrict: { bn: 'জেলা ধরে মিলেছে', en: 'matched by district' },
  matchedElse: { bn: 'অন্য কোনো জোনে নেই', en: 'in no other zone' },
  districtName: { bn: '{{name}} জেলা', en: '{{name}} district' },

  // A zone's sheet
  zoneTitle: { bn: 'জোন', en: 'Zone' },
  zoneDelete: { bn: 'জোন ডিলিট', en: 'Delete zone' },
  zoneName: { bn: 'নাম', en: 'Name' },
  zoneCharge: { bn: 'ডেলিভারি চার্জ', en: 'Delivery charge' },
  zoneAreas: { bn: 'এলাকা', en: 'Areas' },
  zoneAdd: { bn: 'জেলা, সিটি বা থানা যোগ', en: 'Add a district, city or thana' },
  areaMoves: {
    bn: '{{area}} "{{zone}}" থেকে সরে এই জোনে আসবে।',
    en: '{{area}} moves from {{zone}} to this zone.',
  },
  areaTaken: {
    bn: '{{area}} আগে থেকেই "{{zone}}" জোনে আছে। এখান থেকে সরান, বা আগে ওই জোন থেকে বাদ দিন।',
    en: '{{area}} is in {{zone}}. Remove it here, or take it out of that zone first.',
  },
  zoneNoDel: { bn: 'এই জোনে ডেলিভারি নেই', en: 'No delivery to this zone' },
  zonesLimit: {
    bn: 'সর্বোচ্চ 20টি জোন। চার্জ বদলালে আগের অর্ডার বদলায় না।',
    en: 'Up to 20 zones. Changing a charge never changes past orders.',
  },
  areaRemove: { bn: '{{area}} সরান', en: 'Remove {{area}}' },

  // A fixed zone's name (the web's rename sheet)
  zoneRename: { bn: 'নাম বদলান', en: 'Rename' },
  zoneAutoName: { bn: 'অটোমেটিক নাম নিন: {{name}}', en: 'Use the automatic name: {{name}}' },
  zoneAutoNote: {
    bn: 'অটোমেটিক নাম আপনার এলাকার সাথে বদলায়।',
    en: 'The automatic name follows your home area.',
  },

  // Delete, and a zone still in use
  zoneDelT: { bn: '"{{zone}}" ডিলিট করবেন?', en: 'Delete "{{zone}}"?' },
  zoneDelCons: {
    bn: 'এর এলাকাগুলো অন্য যে জোনে পড়ে, সেখানে চলে যাবে। আগের অর্ডারের চার্জ বদলাবে না।',
    en: 'Its areas fall to the next zone that covers them. Past orders keep their charge.',
  },
  zoneInUseT: { bn: 'জোনটা এখনো ব্যবহারে আছে', en: 'This zone is still in use' },
  zoneInUseCons: {
    bn: 'এই প্রোডাক্টগুলো শুধু এই জোনে ডেলিভারি হয়। আগে এদের ডেলিভারি এলাকা বদলান।',
    en: 'These products deliver only to this zone. Change their delivery areas first.',
  },
  archived: { bn: 'আর্কাইভড', en: 'Archived' },
  restore: { bn: 'ফিরিয়ে আনুন', en: 'Restore' },
  open: { bn: 'খুলুন', en: 'Open' },

  // The home area's sheet
  haCity: { bn: 'একটা সিটি', en: 'A city' },
  haZilla: { bn: 'একটা জেলা', en: 'A district' },
  haThanas: { bn: 'নিজের থানাগুলো', en: 'My own thanas' },
  addThana: { bn: 'থানা যোগ', en: 'Add a thana' },
  haSearch: { bn: 'সিটি বা জেলা সার্চ করুন', en: 'Search a city or district' },
  homeAreaNote: {
    bn: 'এলাকা বদলালে দুটো জোনের নাম নিজে থেকে বদলাবে (আপনি নাম দিয়ে থাকলে বদলাবে না); চার্জ একই থাকবে।',
    en: 'Changing the area renames the two zones unless you named them; the charges stay.',
  },

  // The area picker
  areaPickT: { bn: 'এলাকা যোগ', en: 'Add an area' },
  areaInZone: { bn: 'আছে: {{zone}}', en: 'In {{zone}}' },
  areaNowIn: { bn: 'এখন আছে: {{zone}} ({{by}})', en: 'Now in {{zone}}, {{by}}' },
  byItsCity: { bn: 'সিটি ধরে', en: 'by its city' },
  byItsDistrict: { bn: 'জেলা ধরে', en: 'by its district' },
  areaThanasOf: { bn: '{{district}}-এর থানাগুলো', en: 'Thanas of {{district}}' },
  areaAddN: { bn: '{{n}}টি এলাকা যোগ করুন', en: 'Add {{n}} areas' },
  areaAddOne: { bn: '{{n}}টি এলাকা যোগ করুন', en: 'Add {{n}} area' },
  areaWhole: { bn: 'পুরো {{district}}', en: 'All of {{district}}' },
  areaThanas: { bn: 'থানা', en: 'Thanas' },
  areaDistricts: { bn: 'জেলা', en: 'Districts' },
  areaCities: { bn: 'সিটি', en: 'Cities' },
  areaSearchPh: { bn: 'সিটি, জেলা বা থানা সার্চ করুন', en: 'Search a city, district or thana' },
  areaNone: { bn: 'কিছু মেলেনি।', en: 'Nothing matches.' },
} as const;

export type DeliveryWordKey = keyof typeof WORDS;

/** One of Delivery's lines in the app's language, its {{names}} filled in. */
export function dw(key: DeliveryWordKey, values: Record<string, string | number> = {}): string {
  const text: string = WORDS[key][currentLanguage()];
  return text.replace(/\{\{(\w+)\}\}/g, (_, name: string) => {
    const value = values[name];
    return value === undefined ? '' : String(value);
  });
}

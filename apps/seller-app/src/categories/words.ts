import { currentLanguage } from '../i18n';

/**
 * F-29's words, Bangla first: the dashboard's own (apps/dashboard/src/i18n/locales/shop, `cat*`, `p88cat.*`, the
 * attributes' and the option sets'; shell's section names) wherever the web has the line, the sketch's segments where
 * only the app draws them. `one` is English's singular, for a count of 1; `bnOne` is Bangla's own "one" form where the
 * web's differs (i18next's Bangla "one" covers 0 and 1).
 */
const WORDS = {
  title: { bn: 'ক্যাটাগরি', en: 'Categories' },
  tabCategories: { bn: 'ক্যাটাগরি', en: 'Categories' },
  tabAttributes: { bn: 'অ্যাট্রিবিউট', en: 'Attributes' },
  tabSets: { bn: 'অপশন সেট', en: 'Option sets' },
  loadFailed: { bn: 'লোড হয়নি', en: "It didn't load" },

  // The categories
  addCategory: { bn: 'ক্যাটাগরি যোগ', en: 'Add category' },
  uncategorized: { bn: 'ক্যাটাগরি ছাড়া', en: 'Uncategorized' },
  productsN: { bn: '{{n}}টি প্রোডাক্ট', en: '{{n}} products', one: '{{n}} product' },
  hidden: { bn: 'লুকানো', en: 'Hidden' },
  behaves: { bn: '{{type}}-এর মতো', en: 'Behaves like {{type}}' },
  freshTag: { bn: 'নতুন', en: 'New' },
  catSwitchNote: {
    bn: 'সুইচ চাপলেই সেভ হয়। সাজানোর ক্রম বদলাতে ⋯ মেনু।',
    en: 'The switch saves at once. Reorder from the ⋯ menu.',
  },
  catTreeNote: {
    bn: 'চার লেভেল পর্যন্ত। প্রোডাক্ট থাকলে ডিলিটে সেগুলো "ক্যাটাগরি ছাড়া"-তে যায়।',
    en: 'Up to four levels. Deleting a category with products moves them to Uncategorized.',
  },
  catEmpty: {
    bn: 'এখনো কোনো ক্যাটাগরি নেই। ক্যাটাগরি ছাড়াও প্রোডাক্ট বিক্রি হয়।',
    en: 'No categories yet. Products sell without one too.',
  },
  catSuggestedT: { bn: '{{type}} শপের জন্য সাজেস্ট করা', en: 'Suggested for a {{type}} shop' },
  catSuggestedAdd: { bn: 'এই {{n}}টি যোগ করুন', en: 'Add these {{n}}' },
  catSuggestedNote: {
    bn: 'শপের ধরনের প্রিসেট থেকে আসে; পরে নাম বদলানো বা ডিলিট করা যায়।',
    en: "From the shop type's preset; rename or delete later.",
  },
  catSeededToast: {
    bn: '{{n}}টি ক্যাটাগরি যোগ হয়েছে',
    en: '{{n}} categories added',
    one: '{{n}} category added',
  },
  catAddedToast: { bn: '"{{name}}" যোগ হয়েছে', en: '"{{name}}" added' },
  catVisible: { bn: 'স্টোরফ্রন্টে দেখাবে', en: 'Visible on the storefront' },
  more: { bn: '{{name}}: আরও', en: 'More for {{name}}' },

  // The ⋯ menu
  edit: { bn: 'এডিট', en: 'Edit' },
  catSub: { bn: 'সাব-ক্যাটাগরি যোগ', en: 'Add a sub-category' },
  moveTo: { bn: 'অন্য জায়গায় সরান…', en: 'Move to…' },
  moveUp: { bn: 'উপরে তুলুন', en: 'Move up' },
  moveDown: { bn: 'নিচে নামান', en: 'Move down' },
  catHide: { bn: 'স্টোরফ্রন্টে লুকান', en: 'Hide on the storefront' },
  catShow: { bn: 'স্টোরফ্রন্টে দেখান', en: 'Show on the storefront' },
  catDelete: { bn: 'ক্যাটাগরি ডিলিট', en: 'Delete category' },

  // Moves
  moved: { bn: '{{c}} এখন {{p}}-এর ভেতরে', en: '{{c}} is now inside {{p}}' },
  movedHere: { bn: '{{c}} সরানো হয়েছে', en: '{{c}} moved' },
  undo: { bn: 'আগের মতো করুন', en: 'Undo' },
  moveFailed: {
    bn: 'সরানো যায়নি: এর মধ্যে অন্য কেউ ক্যাটাগরিগুলো বদলেছে। তালিকা নতুন করে আনা হয়েছে, আবার ট্রাই করুন।',
    en: 'Not moved: someone changed the categories meanwhile. The list is fresh now; try again.',
  },
  moveToT: { bn: '{{c}} কোথায় যাবে', en: 'Where {{c}} goes' },
  moveNote: {
    bn: 'এর সাব-ক্যাটাগরিগুলোও সাথে যাবে। ধূসরগুলোতে রাখা যাবে না: নিজের ভেতরে, বা চার লেভেলের বেশি গভীরে।',
    en: "Its sub-categories move with it. The grey ones can't take it: inside itself, or deeper than four levels.",
  },
  where: { bn: 'তালিকায় কোথায়', en: 'Where in the list' },
  first: { bn: 'সবার আগে', en: 'First' },
  last: { bn: 'সবার শেষে', en: 'Last' },
  after: { bn: '{{name}}-এর পরে', en: 'After {{name}}' },

  // Delete
  catDeleteT: { bn: '"{{name}}" ডিলিট করবেন?', en: 'Delete "{{name}}"?' },
  catDeleteChildrenT: {
    bn: '"{{name}}" এখন ডিলিট করা যাচ্ছে না',
    en: '"{{name}}" cannot be deleted yet',
  },
  catDeleteChildren: {
    bn: '{{n}}টি সাব-ক্যাটাগরি আছে। আগে সেগুলো অন্য জায়গায় নিন বা ডিলিট করুন।',
    en: 'It has {{n}} sub-categories. Move or delete them first.',
    one: 'It has {{n}} sub-category. Move or delete it first.',
    bnOne: '{{n}}টি সাব-ক্যাটাগরি আছে। আগে সেটা অন্য জায়গায় নিন বা ডিলিট করুন।',
  },
  catDeleteProducts: {
    bn: '{{n}}টি প্রোডাক্ট আছে। ডিলিট করলে সেগুলো "ক্যাটাগরি ছাড়া"-তে যাবে; কিছু ডিলিট হবে না।',
    en: 'It holds {{n}} products. Deleting moves them to Uncategorized; nothing is removed.',
    one: 'It holds {{n}} product. Deleting moves it to Uncategorized; nothing is removed.',
    bnOne: '{{n}}টি প্রোডাক্ট আছে। ডিলিট করলে সেটা "ক্যাটাগরি ছাড়া"-তে যাবে; কিছু ডিলিট হবে না।',
  },
  catDeleteEmpty: { bn: 'এতে কিছু নেই।', en: 'It holds nothing.' },
  catDeleteMove: { bn: 'প্রোডাক্ট সরিয়ে ডিলিট করুন', en: 'Move the products and delete' },
  deleteBtn: { bn: 'ডিলিট করুন', en: 'Delete' },
  catDeletedPlain: { bn: '"{{name}}" ডিলিট হয়েছে', en: '"{{name}}" deleted' },
  catDeletedToast: {
    bn: '"{{name}}" ডিলিট হয়েছে · {{n}}টি প্রোডাক্ট ক্যাটাগরি ছাড়া',
    en: '"{{name}}" deleted · {{n}} products now uncategorized',
    one: '"{{name}}" deleted · {{n}} product now uncategorized',
  },
  cancel: { bn: 'ক্যানসেল', en: 'Cancel' },
  done: { bn: 'ঠিক আছে', en: 'Done' },
  save: { bn: 'সেভ করুন', en: 'Save' },

  // A category's sheet
  catNew: { bn: 'নতুন ক্যাটাগরি', en: 'New category' },
  catEdit: { bn: 'ক্যাটাগরি', en: 'Category' },
  catName: { bn: 'নাম', en: 'Name' },
  catNamePh: { bn: 'যেমন: শার্ট', en: 'e.g. Shirts' },
  catNameHelp: {
    bn: 'যেকোনো ভাষায়, {{max}} অক্ষরের মধ্যে।',
    en: 'Any script, up to {{max}} characters.',
  },
  errName: { bn: 'নাম লাগবে', en: 'A name is needed' },
  catPicture: { bn: 'ছবি', en: 'Picture' },
  catPictureHint: {
    bn: 'শপের হোমে ক্যাটাগরির গোল ঘরে দেখায়। না দিলে নামের প্রথম অক্ষর দেখাবে।',
    en: "Shown in the category's circle on the shop's home. Without one, its first letter.",
  },
  addPhoto: { bn: 'ছবি দিন', en: 'Add photo' },
  replace: { bn: 'বদলান', en: 'Replace' },
  remove: { bn: 'সরান', en: 'Remove' },
  upAnother: { bn: 'আরেকটি ছবি দিন', en: 'Choose another' },
  upSending: { bn: 'আপলোড হচ্ছে', en: 'Uploading' },
  upPreparing: { bn: 'তৈরি হচ্ছে', en: 'Preparing' },
  catParent: { bn: 'কোথায় থাকবে', en: 'Parent' },
  catParentT: { bn: 'কোথায় থাকবে', en: 'Where it sits' },
  catTop: { bn: 'সবার উপরে', en: 'Top level' },
  catDepthNote: { bn: 'চার লেভেল পর্যন্ত।', en: 'Up to four levels.' },
  catMovesWith: { bn: 'সাব-ক্যাটাগরিগুলোও সাথে যায়।', en: 'Its sub-categories move with it.' },
  catInsideSelf: { bn: 'নিজের ভেতরে রাখা যায় না', en: 'Cannot sit inside itself' },
  catTooDeep: { bn: 'এখানে নিলে চার লেভেলের বেশি হয়', en: 'Would go deeper than four levels' },
  catBehaves: { bn: 'এই ধরনের মতো কাজ করবে', en: 'Behaves like a shop type' },
  catBehavesHelp: {
    bn: 'শুধু নতুন প্রোডাক্টের ডিফল্ট; পরেও বদলানো যায়।',
    en: 'Only defaults for new products; changeable later.',
  },
  catBehavesEdit: {
    bn: 'এই ক্যাটাগরির নতুন প্রোডাক্ট এই ধরনের ডিফল্ট পাবে; পুরোনো বদলায় না।',
    en: "New products here take this type's defaults; existing ones do not change.",
  },
  catFollow: { bn: 'শপের ধরন অনুযায়ী', en: "Follows the shop's type" },
  catSlugNote: {
    bn: 'লিংকের নাম নিজে থেকে তৈরি হবে (যেমন shirt); পরে বদলায় না।',
    en: 'The link name is made from the name (like "shirt") and never changes.',
  },
  catSuggest: { bn: 'নতুন প্রোডাক্টে সাজেস্ট', en: 'Suggested for new products' },
  catAttrsNote: {
    bn: 'শুধু সাজেশন; কোনো প্রোডাক্টে বাধ্যতামূলক নয়।',
    en: 'Suggestions only; never block a product.',
  },
  addAttribute: { bn: 'অ্যাট্রিবিউট যোগ করুন', en: 'Add attribute' },
  searchAttr: { bn: 'নাম লিখুন বা সার্চ করুন', en: 'Type or search a name' },

  // A category's chart (PRD-17)
  catChart: { bn: 'সাইজ চার্ট', en: 'Size chart' },
  catChartHint: {
    bn: 'এই ক্যাটাগরি আর এর নিচের সব প্রোডাক্টে দেখাবে, যাদের নিজের চার্ট নেই।',
    en: 'Shown on every product here and below that has no chart of its own.',
  },
  chartNone: { bn: 'চার্ট নেই', en: 'No chart' },
  chartPicture: { bn: 'ছবি', en: 'Picture' },
  chartTable: { bn: 'টেবিল', en: 'Table' },
  chartRows: { bn: '{{n}} সারি', en: '{{n}} rows', one: '{{n}} row' },
  chartCols: { bn: '{{n}} কলাম', en: '{{n}} columns', one: '{{n}} column' },
  chartNames: {
    bn: 'প্রথম সারিতে মাপের নাম, প্রথম কলামে সাইজ লিখুন।',
    en: 'Name the measures in the first row and the sizes in the first column.',
  },
  chartLimit: {
    bn: 'সর্বোচ্চ 15 সারি × 10 কলাম, প্রতি ঘরে 40 অক্ষর।',
    en: 'Up to 15 rows × 10 columns, 40 characters a cell.',
  },
  chartPicHint: {
    bn: 'চার্টের একটা ছবি: JPG, PNG বা WebP।',
    en: 'A picture of your chart: JPG, PNG or WebP.',
  },
  chartAddPicture: { bn: 'ছবি দিন', en: 'Add a picture' },
  chartRemove: { bn: 'চার্ট সরান', en: 'Remove the chart' },
  addRow: { bn: 'সারি যোগ', en: 'Add row' },
  addColumn: { bn: 'কলাম যোগ', en: 'Add column' },

  // The attributes
  newAttr: { bn: 'নতুন অ্যাট্রিবিউট', en: 'New attribute' },
  searchAttributes: { bn: 'অ্যাট্রিবিউট সার্চ করুন', en: 'Search attributes' },
  noAttributes: { bn: 'এই নামে কিছু নেই।', en: 'Nothing by that name.' },
  retired: { bn: 'রিটায়ার্ড', en: 'Retired' },
  retiredHint: {
    bn: 'রিটায়ার করা অ্যাট্রিবিউট নতুন প্রোডাক্টে সাজেস্ট হয় না; যে প্রোডাক্টে আছে সেখানে যেমন ছিল তেমন থাকে।',
    en: 'A retired attribute is not suggested for new products; products that use it keep it as it was.',
  },
  bringBack: { bn: 'ফিরিয়ে আনুন', en: 'Bring back' },
  own: { bn: 'আপনার', en: 'Yours' },
  library: { bn: 'লাইব্রেরি', en: 'Library' },
  attrName: { bn: 'নাম', en: 'Name' },
  attrNamePh: { bn: 'যেমন: ফিট', en: 'e.g. Fit' },
  attrType: { bn: 'ধরন', en: 'Type' },
  typeLater: { bn: 'ধরন পরে বদলানো যায় না।', en: 'The type cannot change later.' },
  libNameFixed: {
    bn: 'লাইব্রেরির অ্যাট্রিবিউটের নাম বদলানো যায় না।',
    en: 'A library attribute’s name cannot change.',
  },
  typeOptions: { bn: 'অপশন', en: 'Options' },
  typeMany: { bn: 'একাধিক অপশন', en: 'Several options' },
  typeNumber: { bn: 'সংখ্যা', en: 'Number' },
  typeNumberUnit: { bn: 'সংখ্যা ({{unit}})', en: 'Number ({{unit}})' },
  typeText: { bn: 'লেখা', en: 'Text' },
  typeBool: { bn: 'হ্যাঁ/না', en: 'Yes/no' },
  unitWord_weight: { bn: 'kg', en: 'kg' },
  unitWord_volume: { bn: 'L', en: 'L' },
  unitWord_count: { bn: 'পিস', en: 'count' },
  optionsN: { bn: '{{n}}টি অপশন', en: '{{n}} options', one: '{{n}} option' },
  helpOne: {
    bn: 'একটা বাছা যায়; এটা দিয়ে ভ্যারিয়েন্ট করা যায়।',
    en: 'One is picked; it can split a product into variants.',
  },
  helpMany: {
    bn: 'কয়েকটা একসাথে বাছা যায়; শুধু তথ্য দেখায়, ভ্যারিয়েন্ট হয় না।',
    en: 'Several can be picked at once; it only describes, never splits.',
  },
  helpNumber: {
    bn: 'মাপের সংখ্যা; এটা দিয়ে ভ্যারিয়েন্ট করা যায়, বা অর্ডারের সময় জিজ্ঞেস করা যায়।',
    en: 'A measured number; it can split into variants or be asked when ordering.',
  },
  helpText: {
    bn: 'যেমন লিখবেন তেমন দেখাবে; তথ্য হিসেবে, বা অর্ডারের সময় জিজ্ঞেস করতে।',
    en: 'Shown as written; it describes, or is asked when ordering.',
  },
  helpBool: {
    bn: 'হ্যাঁ বা না; শুধু তথ্য হিসেবে দেখায়।',
    en: 'Yes or no; it only describes.',
  },
  measures: { bn: 'কী মাপে', en: 'Measures' },
  kindWeight: { bn: 'ওজন (g, kg)', en: 'Weight (g, kg)' },
  kindVolume: { bn: 'আয়তন (ml, L)', en: 'Volume (ml, L)' },
  kindCount: { bn: 'গোনা (পিস)', en: 'Count (pieces)' },
  create: { bn: 'তৈরি করুন', en: 'Create' },
  addOption: { bn: 'অপশন যোগ', en: 'Add option' },
  optionPh: { bn: 'যেমন: 3XL', en: 'e.g. 3XL' },
  insert: { bn: 'বসান', en: 'Insert' },
  retire: { bn: 'রিটায়ার করুন', en: 'Retire' },
  retireNote: {
    bn: 'রিটায়ার করলে পুরোনো প্রোডাক্ট বদলায় না; নতুন প্রোডাক্টে আর সাজেস্ট হবে না।',
    en: 'Retiring changes no existing product; it is no longer suggested for new ones.',
  },
  optionName: { bn: 'অপশনের নাম', en: 'Option name' },
  retireOption: { bn: 'অপশন রিটায়ার করুন', en: 'Retire this option' },
  retireOptionHint: {
    bn: 'রিটায়ার করলে নতুন প্রোডাক্টে আর দেখাবে না; যে প্রোডাক্টে আছে সেখানে থেকে যাবে।',
    en: 'Retired, it is not offered for new products; products that use it keep it.',
  },
  swatchFor: { bn: '{{name}}-এর সোয়াচ (অপশনাল)', en: 'Swatch for {{name}} (optional)' },
  otherColour: { bn: 'অন্য রং', en: 'Other colour' },
  fromPhoto: { bn: 'ছবি থেকে', en: 'From a photo' },
  noSwatch: { bn: 'নেই', en: 'None' },

  // The option sets
  newSet: { bn: 'নতুন সেট', en: 'New set' },
  setName: { bn: 'সেটের নাম', en: 'Set name' },
  setNamePh: { bn: 'যেমন: বাচ্চাদের সাইজ', en: 'e.g. Kids sizes' },
  setValues: { bn: 'সেটের অপশন', en: 'Its options' },
  setNeedsOptions: { bn: 'অন্তত একটা অপশন দিন', en: 'Give it at least one option' },
  setHint: {
    bn: 'সেট থেকে এক ট্যাপে প্রোডাক্টে সব অপশন বসানো যায়।',
    en: 'A set fills an attribute’s options on a product in one tap.',
  },
  delete: { bn: 'ডিলিট', en: 'Delete' },
  // The polish: deleting a set asks first.
  setDeleteT: { bn: '"{{name}}" সেট ডিলিট করবেন?', en: 'Delete the "{{name}}" set?' },
  setDeleteP: {
    bn: 'সেটটা আর দেখাবে না। আগে থেকে প্রোডাক্টে বসানো অপশনগুলো যেমন আছে তেমনই থাকবে।',
    en: 'The set stops showing. Options already on products stay as they are.',
  },
  noSets: { bn: 'এখনো কোনো সেট নেই।', en: 'No sets yet.' },
} as const;

export type CategoryWordKey = keyof typeof WORDS;

/** One of F-29's lines in the app's language, its {{names}} filled in; `n` picks a singular form where there is one. */
export function kw(key: CategoryWordKey, values: Record<string, string | number> = {}): string {
  const entry: { bn: string; en: string; one?: string; bnOne?: string } = WORDS[key];
  const language = currentLanguage();
  const n = values.n;
  const text =
    language === 'en'
      ? n === 1 && entry.one !== undefined
        ? entry.one
        : entry.en
      : (n === 0 || n === 1) && entry.bnOne !== undefined
        ? entry.bnOne
        : entry.bn;
  return text.replace(/\{\{(\w+)\}\}/g, (_, name: string) => {
    const value = values[name];
    return value === undefined ? '' : String(value);
  });
}

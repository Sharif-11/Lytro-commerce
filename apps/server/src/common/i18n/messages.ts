import type { MessageKey } from './message-key';
import type { Language } from '@lytronix/validators';

export type MessageParams = Record<string, string | number>;

type MessageText = string | ((params: MessageParams) => string);

const DICTIONARY: Record<MessageKey, { en: MessageText; bn: MessageText }> = {
  Success: { en: 'Success', bn: 'সফল হয়েছে' },
  Created: { en: 'Created', bn: 'তৈরি হয়েছে' },
  CheckHighlightedFields: {
    en: 'Check the highlighted fields.',
    bn: 'হাইলাইট করা ফিল্ডগুলো চেক করুন।',
  },
  SignInToContinue: { en: 'Sign in to continue.', bn: 'চালিয়ে যেতে লগইন করুন।' },
  RequestNotAccepted: { en: 'Request not accepted.', bn: 'রিকোয়েস্টটি গ্রহণ করা হয়নি।' },
  // §2.6: the framework's and the body parser's own rejections, worded for a person (malformed JSON, API-26).
  RequestNotReadable: {
    en: "We couldn't read the information sent. Please try again.",
    bn: 'পাঠানো তথ্য পড়া যায়নি। আবার ট্রাই করুন।',
  },
  RequestTooLarge: {
    en: 'Too much information was sent at once. Please send less and try again.',
    bn: 'একবারে অনেক বেশি তথ্য পাঠানো হয়েছে। কম করে আবার ট্রাই করুন।',
  },
  TooManyRequests: {
    en: 'Too many requests. Please wait a moment and try again.',
    bn: 'অনেক বেশি রিকোয়েস্ট এসেছে। একটু অপেক্ষা করে আবার ট্রাই করুন।',
  },
  CreateShopToContinue: {
    en: 'Create your shop to continue.',
    bn: 'চালিয়ে যেতে আপনার শপ তৈরি করুন।',
  },
  VerifyPhoneToContinue: {
    en: 'Verify your phone number to open your shop.',
    bn: 'শপ খুলতে আগে আপনার ফোন নম্বর ভেরিফাই করুন।',
  },
  SetPasswordToContinue: {
    en: 'Set a password to continue.',
    bn: 'চালিয়ে যেতে একটি পাসওয়ার্ড সেট করুন।',
  },
  ShopUnavailable: {
    en: 'This shop is not available right now.',
    bn: 'এই শপটি এখন উপলব্ধ নয়।',
  },
  PermissionDenied: {
    en: 'You do not have permission for this.',
    bn: 'এটি করার অনুমতি আপনার নেই।',
  },
  PageNotFound: { en: 'Page not found.', bn: 'পেজটি খুঁজে পাওয়া যায়নি।' },
  SomethingWentWrong: {
    en: 'Something went wrong. Please try again.',
    bn: 'কিছু একটা সমস্যা হয়েছে। অনুগ্রহ করে আবার ট্রাই করুন।',
  },
  // D9-14, DAT-42 (Slice 9.2): the database can't save for now, and reads go on. The owner's words from Slice 9.2's
  // read, never "read-only".
  SavingPaused: {
    en: "Because of a problem, changes won't be saved for a few minutes. Please try again shortly.",
    bn: 'একটা সমস্যার কারণে কয়েক মিনিট কোনো পরিবর্তন সেভ হবে না। একটু পরে আবার চেষ্টা করুন।',
  },
  // Small fixes, 2026-11-17: every database connection stayed in use (9.10's shakedown); nothing is lost. The storefront's
  // busy page says the same of a shop (STOREFRONT-DESIGN §7h).
  ServerBusy: {
    en: 'The server is very busy right now. Please try again in a moment.',
    bn: 'সার্ভার এই মুহূর্তে খুব ব্যস্ত। একটু পরে আবার চেষ্টা করুন।',
  },
  SettingValueInvalid: {
    en: 'This value is not valid for this setting.',
    bn: 'এই সেটিংয়ের জন্য মানটি সঠিক নয়।',
  },
  // D8-77 (Slice 8.8): the help line closes after it opens.
  HelpHoursOutOfOrder: {
    en: 'The closing hour must be after the opening hour.',
    bn: 'বন্ধের সময় খোলার সময়ের পরে হতে হবে।',
  },
  PleaseTryAgain: { en: 'Please try again.', bn: 'অনুগ্রহ করে আবার ট্রাই করুন।' },
  IdempotencyKeyConflict: {
    en: 'This request key was already used with different data.',
    bn: 'এই রিকোয়েস্ট কী ইতিমধ্যে ভিন্ন ডেটার সাথে ব্যবহৃত হয়েছে।',
  },
  IdempotencyRequestInProgress: {
    en: 'The original request with this key is still being processed.',
    bn: 'এই কী দিয়ে মূল রিকোয়েস্টটি এখনও প্রসেস হচ্ছে।',
  },

  BalanceFrozen: { en: 'The balance is frozen.', bn: 'ব্যালেন্স ফ্রিজ করা আছে।' },
  InsufficientBalance: { en: 'Insufficient balance.', bn: 'পর্যাপ্ত ব্যালেন্স নেই।' },
  RateCannotBeNegative: { en: 'A rate cannot be negative.', bn: 'রেট নেগেটিভ হতে পারে না।' },
  UnknownRate: { en: 'Unknown rate.', bn: 'অজানা রেট।' },
  UnknownSetting: { en: 'Unknown setting.', bn: 'অজানা সেটিং।' },
  PlatformWalletNotFound: {
    en: 'Platform wallet not found.',
    bn: 'প্ল্যাটফর্ম ওয়ালেট পাওয়া যায়নি।',
  },
  // D8-75 (Slice 8.8): a manual entry names one of Lytro's bank accounts, which then stays.
  PlatformBankAccountNotFound: {
    en: "That bank account isn't one of Lytro's.",
    bn: 'এই ব্যাংক অ্যাকাউন্টটি Lytro-র নয়।',
  },
  PlatformWalletInUse: {
    en: "A payment was recorded to this number, so it can't be removed. Turn it off instead.",
    bn: 'এই নম্বরে পেমেন্ট রেকর্ড করা আছে, তাই রিমুভ করা যাবে না। এর বদলে বন্ধ করে দিন।',
  },
  PlatformBankAccountInUse: {
    en: "A payment was recorded to this account, so it can't be removed. Turn it off instead.",
    bn: 'এই অ্যাকাউন্টে পেমেন্ট রেকর্ড করা আছে, তাই রিমুভ করা যাবে না। এর বদলে বন্ধ করে দিন।',
  },

  BillingTermNotFound: { en: 'Billing term not found.', bn: 'বিলিং টার্মটি খুঁজে পাওয়া যায়নি।' },
  BillingTermInUse: {
    en: 'This term is priced for a plan. Retire it instead.',
    bn: 'এই টার্মটি একটি প্ল্যানের জন্য প্রাইস করা আছে। ডিলিট না করে রিটায়ার করুন।',
  },
  PlanNotFound: { en: 'Plan not found.', bn: 'প্ল্যানটি খুঁজে পাওয়া যায়নি।' },
  PlanRankTaken: {
    en: 'That rank is already used by a for-sale plan.',
    bn: 'এই র‍্যাংক আগে থেকেই সেলের জন্য উপলব্ধ একটি প্ল্যানে ব্যবহৃত আছে।',
  },
  // PREPAID-PLAN PP-3: the plan editor's fee above the plan's 1-month price.
  PlanFeeAboveTotal: {
    en: "Lytro's fee can't be more than the plan's monthly price.",
    bn: 'লিট্রো-র ফি প্ল্যানের মাসিক দামের বেশি হতে পারে না।',
  },
  PlanInUse: {
    en: 'This plan is in use. Retire it instead of deleting it.',
    bn: 'এই প্ল্যানটি ব্যবহৃত হচ্ছে। ডিলিট না করে রিটায়ার করুন।',
  },
  // Found on staging 2026-11-12: Trial and Pay-as-you-go are Lytro's own plans, found by name and never sold.
  PlatformPlanFixed: {
    en: "Trial and Pay-as-you-go are Lytro's own plans: they can't be put on sale, renamed or deleted. Their limits can be changed.",
    bn: 'ট্রায়াল আর পে-অ্যাজ-ইউ-গো Lytro-র নিজের প্ল্যান: এগুলো সেলের জন্য দেওয়া, নাম বদলানো বা ডিলিট করা যায় না। লিমিট বদলানো যায়।',
  },
  // PLN-21: the suggested plan is the one the pricing page highlights, so it must be on that page.
  PlanNotOnPricingPage: {
    en: 'Only a plan on the pricing page can be suggested: one for sale, or Pay-as-you-go.',
    bn: 'শুধু প্রাইসিং পেজে থাকা প্ল্যান সাজেস্টেড হতে পারে: বিক্রির জন্য থাকা প্ল্যান, বা পে-অ্যাজ-ইউ-গো।',
  },
  PriceNotFound: {
    en: 'No price is set for this plan and billing term.',
    bn: 'এই প্ল্যান এবং বিলিং মেয়াদের জন্য কোনো দাম নির্ধারিত নেই।',
  },
  InvoiceNotFound: { en: 'Invoice not found.', bn: 'ইনভয়েস পাওয়া যায়নি।' },
  PlanPaymentNotFound: { en: 'Payment not found.', bn: 'পেমেন্ট পাওয়া যায়নি।' },
  PlanPaymentNotPending: {
    en: 'This payment has already been reviewed.',
    bn: 'এই পেমেন্টটি ইতিমধ্যে পর্যালোচনা করা হয়েছে।',
  },
  TransactionIdAlreadyUsed: {
    en: 'This transaction ID has already been used.',
    bn: 'এই ট্রানজ্যাকশন আইডি ইতিমধ্যে ব্যবহৃত হয়েছে।',
  },
  TransactionIdRequired: {
    en: 'A transaction ID is required to approve this payment.',
    bn: 'এই পেমেন্ট অনুমোদনের জন্য একটি ট্রানজ্যাকশন আইডি প্রয়োজন।',
  },
  QuoteExpired: {
    en: 'This quote has expired. Please request a new one.',
    bn: 'এই কোটের মেয়াদ শেষ হয়ে গেছে। অনুগ্রহ করে নতুন একটি চান।',
  },
  AmountChanged: {
    en: (p) => `The amount is now ৳${String(p.amount)}. Check it and pay again.`,
    bn: (p) => `অ্যামাউন্ট এখন ৳${String(p.amount)}। দেখে নিয়ে আবার পেমেন্ট করুন।`,
  },
  PaymentClosed: {
    en: 'This payment request is closed, so it cannot take a transaction ID. Start the payment again; to keep money you already sent, add it to your balance with Top up.',
    bn: 'এই পেমেন্টের অনুরোধটা বন্ধ হয়ে গেছে, তাই এতে আর TrxID দেওয়া যাবে না। আবার পেমেন্ট শুরু করুন; যে টাকা পাঠিয়েছেন সেটা রাখতে টপ-আপ দিয়ে ব্যালেন্সে যোগ করুন।',
  },
  PaymentNotCancellable: {
    en: 'This payment cannot be cancelled: it was already sent for checking, or has been decided.',
    bn: 'এই পেমেন্টটা ক্যানসেল করা যাবে না: এটা চেক করতে পাঠানো হয়েছে, বা সিদ্ধান্ত হয়ে গেছে।',
  },
  AmountOutOfRange: {
    en: (p) => `Enter an amount between ${String(p.min)} and ${String(p.max)} TK.`,
    bn: (p) => `${String(p.min)} থেকে ${String(p.max)} টাকার মধ্যে একটি অ্যামাউন্ট দিন।`,
  },
  TopUpNotAvailable: {
    en: 'Top-up is not available in the shop’s current state.',
    bn: 'শপের বর্তমান অবস্থায় টপ-আপ উপলব্ধ নয়।',
  },
  UpgradeNotAvailable: {
    en: 'Upgrade is only available while your plan is active.',
    bn: 'আপগ্রেড শুধুমাত্র প্ল্যান চালু থাকলে উপলব্ধ।',
  },
  UpgradeMustBeHigherRank: {
    en: 'You can only upgrade to a higher plan.',
    bn: 'আপনি শুধুমাত্র উচ্চতর প্ল্যানে আপগ্রেড করতে পারবেন।',
  },
  UpgradePending: {
    en: 'An upgrade payment for this shop is still open. A new one can start once it is decided.',
    bn: 'এই শপের একটা আপগ্রেড পেমেন্ট এখনো খোলা আছে। সেটার সিদ্ধান্ত হলে নতুনটা শুরু করা যাবে।',
  },
  UpgradeNotWorthwhile: {
    en: 'The credit for your remaining days covers this plan and term. Please choose a longer term.',
    bn: 'আপনার বাকি দিনের ক্রেডিট এই প্ল্যান ও মেয়াদের দাম কভার করে। অনুগ্রহ করে দীর্ঘ মেয়াদ বেছে নিন।',
  },
  DowngradeNotAvailable: {
    en: 'Downgrade is only available while your plan is active.',
    bn: 'ডাউনগ্রেড শুধুমাত্র প্ল্যান চালু থাকলে উপলব্ধ।',
  },
  PayAsYouGoNotAvailable: {
    en: "This shop can't switch to pay-as-you-go right now.",
    bn: 'এই শপ এখন পে-অ্যাজ-ইউ-গো-তে যেতে পারবে না।',
  },
  CloseNotAvailable: {
    en: 'Only a pay-as-you-go shop can be closed. A shop on a plan stops at its period end when you cancel.',
    bn: 'শুধু পে-অ্যাজ-ইউ-গো শপ বন্ধ করা যায়। প্ল্যানে থাকা শপ ক্যানসেল করলে মেয়াদ শেষে বন্ধ হয়।',
  },
  DowngradeMustBeLowerRank: {
    en: 'You can only downgrade to a lower plan.',
    bn: 'আপনি শুধুমাত্র নিম্নতর প্ল্যানে ডাউনগ্রেড করতে পারবেন।',
  },
  ScheduledChangeNotFound: {
    en: 'No scheduled change was found for this shop.',
    bn: 'এই শপের জন্য কোনো নির্ধারিত পরিবর্তন পাওয়া যায়নি।',
  },
  AddonNotAvailable: {
    en: 'Add-ons can be bought while a paid plan is active.',
    bn: 'পেইড প্ল্যান চালু থাকলেই অ্যাড-অন কেনা যায়।',
  },
  AddonNotFound: {
    en: 'This add-on is not available.',
    bn: 'এই অ্যাড-অনটি পাওয়া যাচ্ছে না।',
  },
  AddonOnlyOne: {
    en: 'This add-on is bought one at a time.',
    bn: 'এই অ্যাড-অন একবারে একটিই কেনা যায়।',
  },
  AddonAmountTooLarge: {
    en: 'That many costs more than one payment can hold. Buy fewer at a time.',
    bn: 'এতগুলোর দাম এক পেমেন্টে নেওয়া যায় না। একবারে কম করে কিনুন।',
  },
  AddonPriced: {
    en: 'Price worked out.',
    bn: 'দাম হিসাব হয়েছে।',
  },
  AddonAlreadyActive: {
    en: 'Your shop already has this add-on.',
    bn: 'আপনার শপে এই অ্যাড-অন আগে থেকেই চালু আছে।',
  },
  AddonLimitUnlimited: {
    en: 'Your plan has no limit here, so this add-on is not needed.',
    bn: 'আপনার প্ল্যানে এখানে কোনো লিমিট নেই, তাই এই অ্যাড-অন লাগবে না।',
  },
  AddonKeyTaken: {
    en: 'Another add-on already uses this key.',
    bn: 'অন্য একটি অ্যাড-অন এই কী ব্যবহার করছে।',
  },
  AddonEnded: {
    en: 'This add-on has already ended.',
    bn: 'এই অ্যাড-অনের মেয়াদ শেষ হয়ে গেছে।',
  },

  FacebookSignInNotConfirmed: {
    en: 'Facebook did not confirm your sign-in.',
    bn: 'ফেসবুক আপনার লগইন কনফার্ম করেনি।',
  },
  GoogleSignInNotConfirmed: {
    en: 'Google did not confirm your sign-in.',
    bn: 'গুগল আপনার লগইন কনফার্ম করেনি।',
  },
  // PRF-05 (Slice 9.5): the provider is away, or its circuit is open.
  SignInProviderNotAnswering: {
    en: (p) =>
      `${p['provider'] === 'facebook' ? 'Facebook' : 'Google'} isn’t answering right now. Try again in a minute, or sign in with your phone number.`,
    bn: (p) =>
      `${p['provider'] === 'facebook' ? 'ফেসবুক' : 'গুগল'} এখন সাড়া দিচ্ছে না। এক মিনিট পরে আবার চেষ্টা করুন, বা ফোন নম্বর দিয়ে লগইন করুন।`,
  },
  CodeAlreadyUsed: {
    en: 'This code has already been used.',
    bn: 'এই কোডটি আগেই ব্যবহার করা হয়েছে।',
  },
  CodeInvalid: {
    en: 'This code is not valid. Request a new one.',
    bn: 'এই কোডটি সঠিক নয়। নতুন একটি কোড নিন।',
  },
  CodeExpired: {
    en: 'This code has expired. Request a new one.',
    bn: 'এই কোডের মেয়াদ শেষ হয়ে গেছে। নতুন একটি কোড নিন।',
  },
  CodeIncorrect: { en: 'The code is not correct.', bn: 'কোডটি সঠিক নয়।' },
  CodeIncorrectTriesLeft: {
    en: (p) => {
      const left = Number(p.attemptsLeft);
      return `The code is not correct. You can try ${String(left)} more ${left === 1 ? 'time' : 'times'}.`;
    },
    bn: (p) => `কোডটি সঠিক নয়। আর ${String(p.attemptsLeft)} বার চেষ্টা করতে পারবেন।`,
  },
  TooManyWrongCodes: {
    en: 'Too many wrong codes. Wait before trying again.',
    bn: 'অনেকবার ভুল কোড দেওয়া হয়েছে। আবার চেষ্টা করার আগে অপেক্ষা করুন।',
  },
  IdentityKeepOneSignIn: {
    en: 'Keep at least one way to sign in.',
    bn: 'লগইন করার জন্য অন্তত একটি মাধ্যম রাখতে হবে।',
  },
  IdentityOwnsShop: {
    en: 'This identity owns your shop, so it cannot be removed.',
    bn: 'এই আইডেন্টিটি আপনার শপের মালিক, তাই এটি রিমুভ করা যাবে না।',
  },
  AccountCannotBeAdded: {
    en: 'This account cannot be added. Try another.',
    bn: 'এই অ্যাকাউন্টটি যুক্ত করা যাচ্ছে না। অন্য একটি ব্যবহার করুন।',
  },
  SignInLinkInvalid: {
    en: 'This sign-in link is not valid. Start again.',
    bn: 'এই লগইন লিংকটি সঠিক নয়। আবার শুরু করুন।',
  },
  CodeSentRecently: {
    en: 'A code was sent a moment ago. Wait before asking for another.',
    bn: 'কিছুক্ষণ আগেই একটি কোড পাঠানো হয়েছে। আবার চাওয়ার আগে অপেক্ষা করুন।',
  },
  TooManyCodesRequested: {
    en: 'Too many codes were requested for this destination. Try again later.',
    bn: 'এই নম্বর বা ইমেইলের জন্য অনেকবার কোড চাওয়া হয়েছে। পরে আবার ট্রাই করুন।',
  },
  // SUP-08, SMS-11, AUTH-09 as amended 2026-11-20: the dashboard's Turnstile token was missing, or Cloudflare didn't
  // pass it.
  HumanCheckFailed: {
    en: "We couldn't confirm a person is asking. Reload the page and try again.",
    bn: 'একজন মানুষ চাইছেন কিনা নিশ্চিত হওয়া যায়নি। পেজটা রিলোড করে আবার ট্রাই করুন।',
  },
  CodeSendFailed: {
    en: 'We could not send your code. Try again in a minute.',
    bn: 'আপনার কোড পাঠানো যায়নি। এক মিনিট পর আবার ট্রাই করুন।',
  },
  PhoneOrPasswordWrong: {
    en: 'That phone number and password do not match.',
    bn: 'এই ফোন নম্বর ও পাসওয়ার্ড মিলছে না।',
  },
  CurrentPasswordWrong: {
    en: 'Your current password is not correct.',
    bn: 'আপনার কারেন্ট পাসওয়ার্ডটি সঠিক নয়।',
  },
  ShopAlreadyExists: {
    en: 'This account already has a shop.',
    bn: 'এই অ্যাকাউন্টের শপ আগে থেকেই আছে।',
  },
  AddressTaken: {
    en: 'That shop URL is taken. Try another one.',
    bn: 'এই লিংকটি আগে থেকেই নেওয়া আছে। অন্য একটি দিন।',
  },
  AddressTakenTry: {
    en: (p) => `That shop URL is taken. Try ${String(p.suggestion)}.`,
    bn: (p) => `এই লিংকটি আগে থেকেই নেওয়া আছে। ${String(p.suggestion)} চেষ্টা করুন।`,
  },
  AddressRequired: {
    en: 'Choose a URL for your shop.',
    bn: 'আপনার শপের জন্য একটি লিংক বেছে নিন।',
  },
  TooManyFailedSignins: {
    en: 'Too many failed sign-ins. Wait before trying again.',
    bn: 'অনেকবার লগইন করতে ব্যর্থ হয়েছে। আবার চেষ্টা করার আগে অপেক্ষা করুন।',
  },
  TooManySignups: {
    en: 'Too many sign-ups from this address. Try again later.',
    bn: 'এই অ্যাড্রেস থেকে অনেকবার সাইন-আপ করা হয়েছে। পরে আবার ট্রাই করুন।',
  },
  TooManyTrials: {
    en: 'Too many free trials. Try again later.',
    bn: 'অনেকবার ফ্রি ট্রায়াল নেওয়া হয়েছে। পরে আবার ট্রাই করুন।',
  },

  TwoFactorAlreadyEnrolled: {
    en: 'This account is already enrolled.',
    bn: 'এই অ্যাকাউন্ট আগে থেকেই এনরোল করা আছে।',
  },
  TwoFactorNeedsNewCode: {
    en: 'Sign in again to get a new code to scan.',
    bn: 'স্ক্যান করার জন্য নতুন কোড পেতে আবার লগইন করুন।',
  },
  TwoFactorIncomplete: {
    en: 'Finish 2FA enrollment first.',
    bn: 'প্রথমে 2FA এনরোলমেন্ট সম্পন্ন করুন।',
  },
  OperatorCredentialsWrong: {
    en: "That email or password isn't right.",
    bn: 'ইমেইল বা পাসওয়ার্ড মেলেনি।',
  },
  OperatorCodeWrong: {
    en: (p) => {
      const left = Number(p.attemptsLeft);
      if (left === 0) return 'That code did not match. Wait 15 minutes before trying again.';
      return `That code did not match. ${String(left)} ${left === 1 ? 'attempt' : 'attempts'} left before a 15-minute wait.`;
    },
    bn: (p) =>
      Number(p.attemptsLeft) === 0
        ? 'কোড মেলেনি। ১৫ মিনিট পর আবার ট্রাই করুন।'
        : `কোড মেলেনি। ১৫ মিনিট অপেক্ষার আগে আর ${String(p.attemptsLeft)} বার ট্রাই করা যাবে।`,
  },
  OperatorAccountRetrieved: { en: 'Account retrieved.', bn: 'অ্যাকাউন্ট পাওয়া গেছে।' },
  OperatorShopRetrieved: { en: 'Shop retrieved.', bn: 'শপ পাওয়া গেছে।' },
  OperatorShopAddonsRetrieved: {
    en: "The shop's add-ons retrieved.",
    bn: 'শপের অ্যাড-অন পাওয়া গেছে।',
  },
  OperatorShopFiguresRetrieved: {
    en: "The shop's figures retrieved.",
    bn: 'শপের হিসাব পাওয়া গেছে।',
  },
  OperatorShopErrorsListed: {
    en: "The shop's server errors listed.",
    bn: 'শপের সার্ভার এরর পাওয়া গেছে।',
  },
  OperatorShopFailedSmsListed: {
    en: "The shop's unsent SMS listed.",
    bn: 'শপের যে SMS যায়নি, সেগুলো পাওয়া গেছে।',
  },
  OperatorShopPaymentsWaitingListed: {
    en: "The shop's payments awaiting review listed.",
    bn: 'শপের রিভিউর অপেক্ষায় থাকা পেমেন্ট পাওয়া গেছে।',
  },
  OperatorShopSalesRetrieved: {
    en: "The shop's sales retrieved.",
    bn: 'শপের সেলস পাওয়া গেছে।',
  },
  PlanExtended: { en: 'Plan extended.', bn: 'প্ল্যানের মেয়াদ বাড়ানো হয়েছে।' },
  ShopTrustRetrieved: { en: 'Trust first for this shop.', bn: 'এই শপের আগে চালু, পরে যাচাই।' },
  TrustFirstRestored: {
    en: 'Turned back on for this shop.',
    bn: 'এই শপের জন্য আবার চালু হয়েছে।',
  },
  NoPeriodToExtend: {
    en: 'This shop has no period to extend. Assign it a plan instead.',
    bn: 'এই শপের বাড়ানোর মতো কোনো মেয়াদ নেই। এর বদলে একটা প্ল্যান অ্যাসাইন করুন।',
  },
  ExtensionStillEnded: {
    en: 'Those days still end in the past. Assign the shop a plan instead.',
    bn: 'এই কয়দিন যোগ করলেও মেয়াদ পেছনেই থেকে যায়। এর বদলে শপে একটা প্ল্যান অ্যাসাইন করুন।',
  },
  CreatedShopMade: {
    en: 'The shop is made. Set it up next.',
    bn: 'শপ তৈরি হয়েছে। এবার সাজান।',
  },
  CreatedShopsRetrieved: {
    en: 'Shops Lytro created.',
    bn: 'Lytro-র তৈরি শপ।',
  },
  CreatedShopRetrieved: {
    en: 'The shop Lytro created.',
    bn: 'Lytro-র তৈরি শপ।',
  },
  SetupLinkMade: {
    en: 'Opening the dashboard in setup mode.',
    bn: 'সেটআপ মোডে ড্যাশবোর্ড খুলছে।',
  },
  HandoverMade: {
    en: 'A temporary password is made for the seller.',
    bn: 'বিক্রেতার জন্য অস্থায়ী পাসওয়ার্ড তৈরি হয়েছে।',
  },
  SetupModeStarted: {
    en: 'Setup mode is open.',
    bn: 'সেটআপ মোড খুলেছে।',
  },
  SetupModeEnded: {
    en: 'You left setup mode.',
    bn: 'সেটআপ মোড থেকে বের হয়েছেন।',
  },
  HandoverWelcomeRetrieved: {
    en: 'Your shop.',
    bn: 'আপনার শপ।',
  },
  PhoneHasLytroAccount: {
    en: 'This number already has a Lytro account.',
    bn: 'এই নম্বরে আগে থেকেই লিট্রো অ্যাকাউন্ট আছে।',
  },
  SellerPhoneFirst: {
    en: "Give the seller's phone first: it becomes their sign-in.",
    bn: 'আগে সেলারের ফোন দিন: এই নম্বরটাই হবে সেলারের লগইন।',
  },
  SellerPhoneSaved: {
    en: "The seller's phone is saved.",
    bn: 'সেলারের ফোন সেভ হয়েছে।',
  },
  SellerAlreadySignedIn: {
    en: 'The seller has signed in: the shop is theirs now.',
    bn: 'বিক্রেতা ঢুকেছেন: শপ এখন তার।',
  },
  SetupLinkInvalid: {
    en: 'This link has run out or was used. Press “Set up the shop” again in the console.',
    bn: 'লিংকের মেয়াদ শেষ বা আগেই ব্যবহার হয়েছে। কনসোলে আবার “শপ সাজান” চাপুন।',
  },
  OwnerOnlyInSetupMode: {
    en: 'Only the shop’s owner can add this.',
    bn: 'এটা শপের মালিক নিজে দেবেন।',
  },
  SetupSessionEnded: {
    en: 'Setup mode has ended.',
    bn: 'সেটআপ মোড শেষ হয়েছে।',
  },
  OrdersOpenSoon: {
    en: 'Orders open soon.',
    bn: 'শিগগিরই অর্ডার নেওয়া শুরু হবে।',
  },
  NotCreatedByLytro: {
    en: 'Lytro did not create this shop.',
    bn: 'এই শপ Lytro তৈরি করেনি।',
  },
  AcceptTermsToContinue: {
    en: 'Accept the terms to continue.',
    bn: 'চালিয়ে যেতে শর্তাবলি মেনে নিন।',
  },
  OwnerSignInReset: {
    en: 'The owner is signed out and a reset code is on its way.',
    bn: 'ওনারকে সব জায়গা থেকে সাইন আউট করা হয়েছে, রিসেট কোড পাঠানো হচ্ছে।',
  },
  OwnerResetPhoneTaken: {
    en: 'This phone number is on another Lytro account.',
    bn: 'এই ফোন নম্বরটি Lytro-র আরেকটি অ্যাকাউন্টে আছে।',
  },
  ShopDataDeletionStarted: {
    en: 'The shop is offline and its data is being deleted.',
    bn: 'শপ অফলাইন করা হয়েছে, এর ডেটা ডিলিট হচ্ছে।',
  },
  ConfirmAddressWrong: {
    en: "That isn't this shop's address.",
    bn: 'এটা এই শপের অ্যাড্রেস নয়।',
  },
  AccountHasNoCodeAddress: {
    en: 'This account has no phone or email to send a code to. Sign in again with Google or Facebook.',
    bn: 'এই অ্যাকাউন্টে কোড পাঠানোর মতো ফোন বা ইমেইল নেই। Google বা Facebook দিয়ে আবার লগইন করুন।',
  },
  AccountDeletionNotFound: {
    en: 'This account is not being deleted.',
    bn: 'এই অ্যাকাউন্ট ডিলিট হচ্ছে না।',
  },
  AccountDeletionTicketExpired: {
    en: 'That took too long. Start again with your phone number.',
    bn: 'অনেক সময় হয়ে গেছে। ফোন নম্বর দিয়ে আবার শুরু করুন।',
  },
  AccountDeletionStarted: {
    en: 'The account will be deleted.',
    bn: 'অ্যাকাউন্ট ডিলিট হবে।',
  },
  AccountDeleted: {
    en: 'The login is deleted.',
    bn: 'লগইন মুছে গেছে।',
  },
  AccountDeletionCancelled: {
    en: 'Deletion cancelled. Everything is as before.',
    bn: 'ডিলিট বাতিল হয়েছে। সব আগের মতো।',
  },
  AccountDeletionRead: {
    en: 'Here is what deleting would take.',
    bn: 'ডিলিট করলে যা যাবে।',
  },
  ShopAlreadyDeleted: {
    en: "This shop's data has already been deleted.",
    bn: 'এই শপের ডেটা আগেই ডিলিট হয়ে গেছে।',
  },
  ShopDeletionStarted: {
    en: "This shop's data is already being deleted, and that can't be undone.",
    bn: 'এই শপের ডেটা ডিলিট হওয়া শুরু হয়ে গেছে, এটা আর ফেরানো যাবে না।',
  },
  RecentChangesListed: { en: 'Recent changes retrieved.', bn: 'সাম্প্রতিক বদল পাওয়া গেছে।' },
  RevenueReportRead: { en: 'Revenue report retrieved.', bn: 'আয়ের রিপোর্ট পাওয়া গেছে।' },
  ShopsReportRead: { en: 'Shops report retrieved.', bn: 'শপের রিপোর্ট পাওয়া গেছে।' },
  ConsumersReportRead: {
    en: 'Top consumers retrieved.',
    bn: 'সবচেয়ে বেশি ব্যবহারকারী শপগুলো পাওয়া গেছে।',
  },
  AuditLogListed: { en: 'Audit log retrieved.', bn: 'অডিট লগ পাওয়া গেছে।' },

  RoleHeldByMembers: {
    en: (p) => {
      const holders = Number(p.holders);
      return `This role is held by ${String(holders)} ${holders === 1 ? 'person' : 'people'}. Remove it from them first.`;
    },
    bn: (p) => `এই রোলটি ${String(p.holders)} জন ব্যবহার করছেন। প্রথমে তাদের থেকে এটি সরান।`,
  },
  RoleNameTaken: {
    en: 'A role with this name already exists.',
    bn: 'এই নামে একটি রোল আগে থেকেই আছে।',
  },
  RoleNotFound: { en: 'Role not found.', bn: 'রোলটি খুঁজে পাওয়া যায়নি।' },
  StaffPhoneBelongsToOwner: {
    en: 'That phone number belongs to a shop owner.',
    bn: 'এই ফোন নম্বরটি একজন শপ ওনারের।',
  },
  StaffPhoneInUse: {
    en: 'That phone number is already in use.',
    bn: 'এই ফোন নম্বরটি আগে থেকেই ব্যবহৃত হচ্ছে।',
  },
  StaffNotFound: { en: 'Staff member not found.', bn: 'স্টাফ মেম্বারকে খুঁজে পাওয়া যায়নি।' },
  OwnerCannotBeChanged: { en: 'The owner cannot be changed.', bn: 'ওনারকে পরিবর্তন করা যাবে না।' },
  RoleNotInShop: {
    en: 'One of the roles does not exist in this shop.',
    bn: 'এই রোলগুলোর একটি এই শপে নেই।',
  },
  SeatLimitReached: {
    en: (p) => {
      const seats = Number(p.seats);
      return `Your plan includes ${String(seats)} seat${seats === 1 ? '' : 's'}. Upgrade to add more staff.`;
    },
    bn: (p) => `আপনার প্ল্যানে ${String(p.seats)} টি সিট আছে। আরও স্টাফ যুক্ত করতে আপগ্রেড করুন।`,
  },
  PageLinkInvalid: { en: 'This page link is not valid.', bn: 'এই পেজ লিংকটি সঠিক নয়।' },
  StaffPasswordChangeWrongPath: {
    en: 'Only a staff member changes a staff password here.',
    bn: 'এখানে শুধু একজন স্টাফ মেম্বার তার পাসওয়ার্ড পরিবর্তন করতে পারবেন।',
  },
  OwnAccountNeedsOwnSignIn: {
    en: 'To change your own account, sign in with your own phone, email or Google, not the staff password.',
    bn: 'নিজের অ্যাকাউন্ট বদলাতে স্টাফ পাসওয়ার্ড নয়, নিজের ফোন, ইমেইল বা Google দিয়ে সাইন-ইন করুন।',
  },

  // --- Success ---
  CodeSent: { en: 'A verification code has been sent.', bn: 'একটি ভেরিফিকেশন কোড পাঠানো হয়েছে।' },
  SignedIn: { en: 'Signed in successfully.', bn: 'সফলভাবে লগইন হয়েছে।' },
  CodeVerified: { en: 'Code verified.', bn: 'কোড ভেরিফাই হয়েছে।' },
  PasswordSet: { en: 'Your password has been set.', bn: 'আপনার পাসওয়ার্ড সেট হয়েছে।' },
  PasswordChanged: {
    en: 'Your password has been changed.',
    bn: 'আপনার পাসওয়ার্ড পরিবর্তন হয়েছে।',
  },
  SignedOut: { en: 'Signed out successfully.', bn: 'সফলভাবে লগআউট হয়েছে।' },
  SignedOutEverywhere: {
    en: 'Signed out on every other device.',
    bn: 'অন্য সব ডিভাইস থেকে লগআউট হয়েছে।',
  },
  NameSaved: { en: 'Name saved.', bn: 'নাম সেভ হয়েছে।' },

  IdentitiesListed: { en: 'Identities retrieved.', bn: 'আইডেন্টিটিগুলো পাওয়া গেছে।' },
  IdentityAdded: {
    en: 'This sign-in method has been added.',
    bn: 'এই লগইন মাধ্যমটি যুক্ত হয়েছে।',
  },
  OauthRedirectReady: { en: 'Redirect ready.', bn: 'রিডাইরেক্ট তৈরি হয়েছে।' },
  // SELLER-APP-DESIGN §3.6: the app's one-time nonce for Google's account sheet.
  GoogleSignInReady: { en: 'Google sign-in is ready.', bn: 'গুগল লগইন রেডি।' },
  IdentityRemoved: {
    en: 'This sign-in method has been removed.',
    bn: 'এই লগইন মাধ্যমটি রিমুভ হয়েছে।',
  },
  ProfileRetrieved: { en: 'Profile retrieved.', bn: 'প্রোফাইল পাওয়া গেছে।' },
  HomeRetrieved: { en: 'Home retrieved.', bn: 'হোম পাওয়া গেছে।' },
  LinkShareRecorded: { en: 'Link share recorded.', bn: 'লিংক শেয়ার করা হয়েছে।' },
  AddressChecked: { en: 'Address checked.', bn: 'ঠিকানা দেখা হয়েছে।' },
  OauthProvidersListed: { en: 'Sign-in options retrieved.', bn: 'লগইন অপশনগুলো পাওয়া গেছে।' },
  ShopCreated: { en: 'Shop created successfully.', bn: 'শপ সফলভাবে তৈরি হয়েছে।' },

  OperatorCredentialsAccepted: {
    en: 'Credentials accepted.',
    bn: 'ক্রেডেনশিয়াল গ্রহণ করা হয়েছে।',
  },
  TwoFactorEnrolled: {
    en: 'Two-factor authentication enrolled.',
    bn: 'টু-ফ্যাক্টর অথেনটিকেশন এনরোল হয়েছে।',
  },
  OperatorVerified: { en: 'Verified successfully.', bn: 'সফলভাবে ভেরিফাই হয়েছে।' },
  BackupCodesRegenerated: {
    en: 'New backup codes generated; the old ones no longer work.',
    bn: 'নতুন ব্যাকআপ কোড তৈরি হয়েছে; পুরনো কোডগুলো আর কাজ করবে না।',
  },

  ActivityListed: { en: 'Activity retrieved.', bn: 'অ্যাক্টিভিটি পাওয়া গেছে।' },
  BalanceRetrieved: { en: 'Balance retrieved.', bn: 'ব্যালেন্স পাওয়া গেছে।' },
  LedgerRetrieved: { en: 'Ledger retrieved.', bn: 'লেজার পাওয়া গেছে।' },
  RatesRetrieved: { en: 'Rates retrieved.', bn: 'রেট পাওয়া গেছে।' },
  EssentialSmsUsageRetrieved: {
    en: 'Essential SMS usage retrieved.',
    bn: 'জরুরি এসএমএস ব্যবহার পাওয়া গেছে।',
  },
  BalanceAdjusted: { en: 'Balance adjusted.', bn: 'ব্যালেন্স অ্যাডজাস্ট হয়েছে।' },

  BillingTermsListed: { en: 'Billing terms retrieved.', bn: 'বিলিং টার্মগুলো পাওয়া গেছে।' },
  BillingTermCreated: { en: 'Billing term created.', bn: 'বিলিং টার্ম তৈরি হয়েছে।' },
  BillingTermUpdated: { en: 'Billing term updated.', bn: 'বিলিং টার্ম আপডেট হয়েছে।' },
  BillingTermRetired: { en: 'Billing term retired.', bn: 'বিলিং টার্ম রিটায়ার হয়েছে।' },
  BillingTermDeleted: { en: 'Billing term deleted.', bn: 'বিলিং টার্ম ডিলিট হয়েছে।' },
  PlanPricesListed: { en: 'Plan prices retrieved.', bn: 'প্ল্যানের দাম পাওয়া গেছে।' },
  PlanPriceSet: { en: 'Plan price set.', bn: 'প্ল্যানের দাম সেট হয়েছে।' },
  PlanPriceRemoved: { en: 'Plan price removed.', bn: 'প্ল্যানের দাম রিমুভ হয়েছে।' },
  LimitOverridesListed: { en: 'Limit overrides retrieved.', bn: 'লিমিট ওভাররাইডগুলো পাওয়া গেছে।' },
  LimitOverrideSet: { en: 'Limit override set.', bn: 'লিমিট ওভাররাইড সেট হয়েছে।' },
  LimitOverrideRemoved: { en: 'Limit override removed.', bn: 'লিমিট ওভাররাইড রিমুভ হয়েছে।' },
  PlansListed: { en: 'Plans retrieved.', bn: 'প্ল্যানগুলো পাওয়া গেছে।' },
  PayAsYouGoPlanRetrieved: {
    en: 'Pay-as-you-go plan retrieved.',
    bn: 'পে-অ্যাজ-ইউ-গো প্ল্যান পাওয়া গেছে।',
  },
  TrialPlanRetrieved: { en: 'Free trial retrieved.', bn: 'ফ্রি ট্রায়াল পাওয়া গেছে।' },
  PaygApiChargeRetrieved: {
    en: 'Pay-as-you-go API charge retrieved.',
    bn: 'পে-অ্যাজ-ইউ-গো API চার্জ পাওয়া গেছে।',
  },
  PlanCreated: { en: 'Plan created.', bn: 'প্ল্যান তৈরি হয়েছে।' },
  PlanVersionsRetrieved: {
    en: 'Plan versions retrieved.',
    bn: 'প্ল্যানের ভার্সনগুলো পাওয়া গেছে।',
  },
  PlanUpdated: { en: 'Plan updated.', bn: 'প্ল্যান আপডেট হয়েছে।' },
  PlanDeleted: { en: 'Plan deleted.', bn: 'প্ল্যান ডিলিট হয়েছে।' },
  PlanAssigned: { en: 'Plan assigned.', bn: 'প্ল্যান অ্যাসাইন হয়েছে।' },
  RatesListed: { en: 'Rates retrieved.', bn: 'রেট পাওয়া গেছে।' },
  RateHistoryRetrieved: { en: 'Rate history retrieved.', bn: 'রেটের হিস্টরি পাওয়া গেছে।' },
  RateUpdated: { en: 'Rate updated.', bn: 'রেট আপডেট হয়েছে।' },
  LytroPaymentMethodsListed: {
    en: 'Payment methods.',
    bn: 'পেমেন্ট মেথড।',
  },
  LytroPaymentMethodChanged: {
    en: 'The payment method is saved.',
    bn: 'পেমেন্ট মেথড সেভ হয়েছে।',
  },
  LytroBankAccountSaved: {
    en: 'The bank account is saved.',
    bn: 'ব্যাংক অ্যাকাউন্ট সেভ হয়েছে।',
  },
  LytroBankAccountRemoved: {
    en: 'The bank account is removed.',
    bn: 'ব্যাংক অ্যাকাউন্ট রিমুভ হয়েছে।',
  },
  LytroGatewayKeysSaved: {
    en: 'The keys are saved.',
    bn: 'কী সেভ হয়েছে।',
  },
  LytroGatewayKeysRemoved: {
    en: 'The keys are removed.',
    bn: 'কী রিমুভ হয়েছে।',
  },
  LytroGatewayTested: {
    en: 'The connection was tested.',
    bn: 'কানেকশন টেস্ট করা হয়েছে।',
  },
  PlanPaymentPageOpened: {
    en: 'The payment page is ready.',
    bn: 'পেমেন্ট পেজ রেডি।',
  },
  PlatformWalletsListed: {
    en: 'Platform wallets retrieved.',
    bn: 'প্ল্যাটফর্ম ওয়ালেট পাওয়া গেছে।',
  },
  PlatformWalletAdded: { en: 'Platform wallet added.', bn: 'প্ল্যাটফর্ম ওয়ালেট যুক্ত হয়েছে।' },
  PlatformWalletUpdated: {
    en: 'Platform wallet updated.',
    bn: 'প্ল্যাটফর্ম ওয়ালেট আপডেট হয়েছে।',
  },
  PlatformWalletRemoved: {
    en: 'Platform wallet removed.',
    bn: 'প্ল্যাটফর্ম ওয়ালেট রিমুভ হয়েছে।',
  },
  SettingsListed: { en: 'Settings retrieved.', bn: 'সেটিংসগুলো পাওয়া গেছে।' },
  SettingUpdated: { en: 'Setting updated.', bn: 'সেটিং আপডেট হয়েছে।' },
  // DAT-38 (Slice 9.5): degraded mode. PausedForLoad says what the owner's notice says (2026-11-13).
  DegradedModeShown: { en: 'Degraded mode retrieved.', bn: 'ডিগ্রেডেড মোড পাওয়া গেছে।' },
  DegradedModeSwitched: { en: 'Degraded mode changed.', bn: 'ডিগ্রেডেড মোড বদলানো হয়েছে।' },
  DegradedModeOwnSwitch: {
    en: 'Turn degraded mode on or off with its own switch, which also tells the shops.',
    bn: 'ডিগ্রেডেড মোড তার নিজের সুইচ দিয়ে চালু বা বন্ধ করুন, তাতে শপগুলোকেও জানানো হয়।',
  },
  PausedForLoad: {
    en: 'This is paused for a while. Orders and payments work as usual; please try again later.',
    bn: 'এটা কিছুক্ষণ বন্ধ আছে। অর্ডার আর পেমেন্ট ঠিকমতো চলছে; একটু পরে আবার চেষ্টা করুন।',
  },
  ShopSettingsRetrieved: { en: 'Shop settings retrieved.', bn: 'শপের সেটিংস পাওয়া গেছে।' },
  ShopSettingsUpdated: { en: 'Shop settings updated.', bn: 'শপের সেটিংস আপডেট হয়েছে।' },
  ExportRequested: { en: 'Export requested.', bn: 'এক্সপোর্ট রিকোয়েস্ট করা হয়েছে।' },
  ExportsListed: { en: 'Exports retrieved.', bn: 'এক্সপোর্টগুলো পাওয়া গেছে।' },
  ExportNotFound: { en: 'Export not found.', bn: 'এক্সপোর্ট পাওয়া যায়নি।' },
  ExportNotReady: { en: 'Export is not ready yet.', bn: 'এক্সপোর্ট এখনও প্রস্তুত নয়।' },
  ExportExpired: {
    en: 'This export link has expired.',
    bn: 'এই এক্সপোর্ট লিংকের মেয়াদ শেষ হয়ে গেছে।',
  },
  OwnerOnlyAction: {
    en: 'Only the shop owner can do this.',
    bn: 'শুধু শপের ওনার এটি করতে পারবেন।',
  },

  QuoteCreated: { en: 'Quote created.', bn: 'কোট তৈরি হয়েছে।' },
  PurchaseConfirmed: { en: 'Purchase confirmed.', bn: 'কেনা নিশ্চিত হয়েছে।' },
  TopUpQuoted: { en: 'Top-up quote created.', bn: 'টপ-আপ কোট তৈরি হয়েছে।' },
  TopUpConfirmed: { en: 'Top-up confirmed.', bn: 'টপ-আপ নিশ্চিত হয়েছে।' },
  InvoicesListed: { en: 'Invoices retrieved.', bn: 'ইনভয়েসগুলো পাওয়া গেছে।' },
  InvoiceRetrieved: { en: 'Invoice retrieved.', bn: 'ইনভয়েস পাওয়া গেছে।' },
  BillingPaymentsListed: { en: 'Payments retrieved.', bn: 'পেমেন্টগুলো পাওয়া গেছে।' },
  BillingPricesRetrieved: { en: 'Prices retrieved.', bn: 'দামগুলো পাওয়া গেছে।' },
  PaymentCancelled: { en: 'Payment cancelled.', bn: 'পেমেন্ট ক্যানসেল হয়েছে।' },
  PaymentQueueListed: { en: 'Payment queue retrieved.', bn: 'পেমেন্ট কিউ পাওয়া গেছে।' },
  PaymentApproved: { en: 'Payment approved.', bn: 'পেমেন্ট অনুমোদিত হয়েছে।' },
  PaymentRejected: { en: 'Payment rejected.', bn: 'পেমেন্ট রিজেক্ট হয়েছে।' },
  ManualEntriesListed: {
    en: 'Manual entries retrieved.',
    bn: 'ম্যানুয়াল এন্ট্রিগুলো পাওয়া গেছে।',
  },
  ManualEntryPreviewed: { en: 'Here is what this entry would be.', bn: 'এই এন্ট্রিটি এমন হবে।' },
  ManualEntryRecorded: { en: 'Payment recorded.', bn: 'পেমেন্ট রেকর্ড হয়েছে।' },
  ManualEntryReversed: { en: 'Entry reversed.', bn: 'এন্ট্রি রিভার্স হয়েছে।' },
  MediaCostsRead: { en: 'Media costs retrieved.', bn: 'মিডিয়া খরচ পাওয়া গেছে।' },
  // DAT-52 (Phase 9 Slice 9.5): the daily reconciliation's differences.
  ReconciliationDifferencesListed: {
    en: 'Reconciliation differences retrieved.',
    bn: 'হিসাবের গরমিলগুলো পাওয়া গেছে।',
  },
  ReconciliationDifferenceResolved: {
    en: 'The difference is resolved.',
    bn: 'গরমিলটি মীমাংসা হয়েছে।',
  },
  ReconciliationDifferenceNotFound: {
    en: 'That difference was not found.',
    bn: 'গরমিলটি পাওয়া যায়নি।',
  },
  ReconciliationDifferenceResolvedAlready: {
    en: 'This difference has already been resolved.',
    bn: 'এই গরমিলটি আগেই মীমাংসা হয়েছে।',
  },
  HelpLineRead: { en: 'Help line retrieved.', bn: 'হেল্প লাইন পাওয়া গেছে।' },
  LegalVersionsRead: {
    en: 'Terms and privacy policy versions retrieved.',
    bn: 'টার্মস আর প্রাইভেসি পলিসির ভার্সন পাওয়া গেছে।',
  },
  ListenerAppReleaseRead: {
    en: 'Listener app version retrieved.',
    bn: 'লিসেনার অ্যাপের ভার্সন পাওয়া গেছে।',
  },
  ManualEntryNotFound: { en: 'That entry was not found.', bn: 'এন্ট্রিটি পাওয়া যায়নি।' },
  ManualEntryAlreadyReversed: {
    en: 'This entry has already been reversed.',
    bn: 'এই এন্ট্রি আগেই রিভার্স করা হয়েছে।',
  },
  ManualEntryIsReversal: {
    en: 'A reversal cannot itself be reversed.',
    bn: 'রিভার্সাল আবার রিভার্স করা যায় না।',
  },
  ManualEntryPlanMovedOn: {
    en: "The shop's plan has changed since this entry, so it can't be put back. Reverse the later payment first.",
    bn: 'এই এন্ট্রির পরে শপের প্ল্যান বদলে গেছে, তাই আগের অবস্থায় ফেরানো যাবে না। আগে পরের পেমেন্টটি রিভার্স করুন।',
  },
  ManualEntryPaymentOpen: {
    en: 'The shop has an upgrade or renewal waiting, priced on this plan. Decide it in the queue, or wait for it to run out, then reverse this entry.',
    bn: 'এই প্ল্যানের ওপর হিসাব করা একটি আপগ্রেড বা রিনিউ পেমেন্ট এখনও অপেক্ষায় আছে। আগে কিউতে সেটার সিদ্ধান্ত নিন, বা মেয়াদ শেষ হওয়া পর্যন্ত অপেক্ষা করুন, তারপর এই এন্ট্রি রিভার্স করুন।',
  },
  ManualEntryNeedsConfirmation: {
    en: 'Type the amount again to confirm this entry.',
    bn: 'এন্ট্রিটি কনফার্ম করতে অ্যামাউন্ট আবার লিখুন।',
  },
  ManualEntryShopGone: {
    en: 'This shop has been deleted.',
    bn: 'এই শপটি ডিলিট করা হয়েছে।',
  },
  ManualEntryPaidInFuture: {
    en: 'The payment time cannot be in the future.',
    bn: 'পেমেন্টের সময় ভবিষ্যতের হতে পারে না।',
  },
  EvidenceUploadReady: { en: 'Upload link ready.', bn: 'আপলোড লিংক রেডি।' },
  EvidenceNotUploaded: {
    en: 'That screenshot was not uploaded. Please send it again.',
    bn: 'স্ক্রিনশটটি আপলোড হয়নি। আবার পাঠান।',
  },
  EvidenceNotAllowed: {
    en: 'Send a JPG, PNG, WebP or PDF of up to 5 MB.',
    bn: '৫ MB পর্যন্ত JPG, PNG, WebP বা PDF পাঠান।',
  },
  EvidenceNotFound: { en: 'There is no screenshot for this.', bn: 'এর কোনো স্ক্রিনশট নেই।' },
  EvidenceRemoved: {
    en: 'This screenshot was removed after two years.',
    bn: 'দুই বছর পর এই স্ক্রিনশটটি মুছে ফেলা হয়েছে।',
  },
  EvidenceSent: { en: 'Screenshot sent to Lytro.', bn: 'স্ক্রিনশট Lytro-কে পাঠানো হয়েছে।' },
  EvidenceAlreadySent: {
    en: 'A screenshot was already sent for this payment. Once sent, it stays.',
    bn: 'এই পেমেন্টের স্ক্রিনশট আগেই পাঠানো হয়েছে। পাঠানোর পর বদলানো যায় না।',
  },
  PaymentNotBeingChecked: {
    en: 'A screenshot can only be added while Lytro is checking the payment.',
    bn: 'Lytro পেমেন্টটা চেক করার সময়ই শুধু স্ক্রিনশট দেওয়া যায়।',
  },
  UpgradeQuoted: { en: 'Upgrade quote created.', bn: 'আপগ্রেড কোট তৈরি হয়েছে।' },
  UpgradeSubmitted: { en: 'Upgrade payment submitted.', bn: 'আপগ্রেড পেমেন্ট জমা দেওয়া হয়েছে।' },
  UpgradeConfirmed: { en: 'Upgrade confirmed.', bn: 'আপগ্রেড নিশ্চিত হয়েছে।' },
  AddonsListed: { en: 'Add-ons retrieved.', bn: 'অ্যাড-অনগুলো পাওয়া গেছে।' },
  AddonCreated: { en: 'Add-on created.', bn: 'অ্যাড-অন তৈরি হয়েছে।' },
  AddonUpdated: { en: 'Add-on updated.', bn: 'অ্যাড-অন আপডেট হয়েছে।' },
  AddonRetired: { en: 'Add-on retired.', bn: 'অ্যাড-অন বিক্রি বন্ধ হয়েছে।' },
  AddonQuoted: { en: 'Add-on quote created.', bn: 'অ্যাড-অন কোট তৈরি হয়েছে।' },
  AddonPurchased: { en: 'Add-on payment received.', bn: 'অ্যাড-অনের পেমেন্ট পাওয়া গেছে।' },
  AddonRenewalUpdated: {
    en: 'Add-on renewal updated.',
    bn: 'অ্যাড-অনের রিনিউ আপডেট হয়েছে।',
  },
  PackAutoBuyUpdated: { en: 'Auto-buy updated.', bn: 'অটো-বাই আপডেট হয়েছে।' },
  ShopAddonsRetrieved: {
    en: "Your shop's add-ons retrieved.",
    bn: 'আপনার শপের অ্যাড-অনগুলো পাওয়া গেছে।',
  },
  DowngradeScheduled: { en: 'Downgrade scheduled.', bn: 'ডাউনগ্রেড নির্ধারিত হয়েছে।' },
  PayAsYouGoChosen: { en: 'Pay-as-you-go chosen.', bn: 'পে-অ্যাজ-ইউ-গো বেছে নেওয়া হয়েছে।' },
  ShopClosed: { en: 'Shop closed.', bn: 'শপ বন্ধ করা হয়েছে।' },
  DowngradeCancelled: { en: 'Downgrade cancelled.', bn: 'ডাউনগ্রেড ক্যানসেল হয়েছে।' },
  DowngradePreviewed: { en: 'Downgrade preview retrieved.', bn: 'ডাউনগ্রেড প্রিভিউ পাওয়া গেছে।' },
  DowngradeRetrieved: { en: 'Scheduled change retrieved.', bn: 'নির্ধারিত পরিবর্তন পাওয়া গেছে।' },
  DowngradeChecklistRetrieved: {
    en: 'Downgrade checklist retrieved.',
    bn: 'ডাউনগ্রেডের চেকলিস্ট পাওয়া গেছে।',
  },
  SubscriptionCancelled: {
    en: 'Subscription cancelled, effective at period end.',
    bn: 'সাবস্ক্রিপশন ক্যানসেল হয়েছে, মেয়াদ শেষে কার্যকর হবে।',
  },
  SubscriptionCancellationUndone: {
    en: 'Cancellation undone.',
    bn: 'ক্যানসেল প্রত্যাহার করা হয়েছে।',
  },
  AutoRenewUpdated: {
    en: 'Auto-renew setting updated.',
    bn: 'অটো-রিনিউ সেটিং আপডেট হয়েছে।',
  },
  CancellationRetrieved: {
    en: 'Cancellation status retrieved.',
    bn: 'ক্যানসেলের অবস্থা পাওয়া গেছে।',
  },
  TenantsListed: { en: 'Tenants retrieved.', bn: 'টেন্যান্টগুলো পাওয়া গেছে।' },
  TenantSuspended: { en: 'Shop suspended.', bn: 'শপ সাসপেন্ড হয়েছে।' },
  TenantRestored: { en: 'Shop restored.', bn: 'শপ পুনরুদ্ধার হয়েছে।' },

  RolesListed: { en: 'Roles retrieved.', bn: 'রোলগুলো পাওয়া গেছে।' },
  RoleCreated: { en: 'Role created.', bn: 'রোল তৈরি হয়েছে।' },
  RoleUpdated: { en: 'Role updated.', bn: 'রোল আপডেট হয়েছে।' },
  RoleDeleted: { en: 'Role deleted.', bn: 'রোল ডিলিট হয়েছে।' },
  StaffListed: { en: 'Staff retrieved.', bn: 'স্টাফ লিস্ট পাওয়া গেছে।' },
  StaffCreated: { en: 'Staff member added.', bn: 'স্টাফ মেম্বার যুক্ত হয়েছে।' },
  StaffUpdated: { en: 'Staff member updated.', bn: 'স্টাফ মেম্বার আপডেট হয়েছে।' },
  StaffPasswordReset: { en: 'Staff password reset.', bn: 'স্টাফের পাসওয়ার্ড রিসেট হয়েছে।' },

  // --- Catalogue (Phase 3 Slice 1) ---
  ProductLimitReached: {
    en: (p) => {
      const products = Number(p.products);
      return `Your plan includes ${String(products)} product${products === 1 ? '' : 's'}. Archive one or upgrade to add more.`;
    },
    bn: (p) =>
      `আপনার প্ল্যানে ${String(p.products)}টি প্রোডাক্ট রাখা যায়। আরও যোগ করতে একটি আর্কাইভ করুন বা আপগ্রেড করুন।`,
  },
  ProductNotFound: {
    en: 'This product was not found.',
    bn: 'প্রোডাক্টটি পাওয়া যায়নি।',
  },
  CategoryNotFound: {
    en: 'This category was not found.',
    bn: 'ক্যাটাগরিটি পাওয়া যায়নি।',
  },
  AttributeNotFound: {
    en: 'This attribute was not found.',
    bn: 'অ্যাট্রিবিউটটি পাওয়া যায়নি।',
  },
  OptionNotFound: {
    en: 'This option was not found.',
    bn: 'অপশনটি পাওয়া যায়নি।',
  },
  CategoryHasProducts: {
    en: (p) => {
      const count = Number(p.count);
      return `${String(count)} product${count === 1 ? ' is' : 's are'} filed here. Move ${count === 1 ? 'it' : 'them'} to Uncategorized to delete the category.`;
    },
    bn: (p) =>
      `এই ক্যাটাগরিতে ${String(p.count)}টি প্রোডাক্ট আছে। ক্যাটাগরি ডিলিট করতে প্রোডাক্টগুলো ক্যাটাগরিহীন করে দিন।`,
  },
  CategoryHasChildren: {
    en: (p) => {
      const count = Number(p.count);
      return `This category has ${String(count)} sub-categor${count === 1 ? 'y' : 'ies'}. Move or delete ${count === 1 ? 'it' : 'them'} first.`;
    },
    bn: (p) =>
      `এই ক্যাটাগরির ভেতরে ${String(p.count)}টি সাব-ক্যাটাগরি আছে। আগে সেগুলো সরান বা ডিলিট করুন।`,
  },
  CategoryTooDeep: {
    en: (p) => `Categories go up to ${String(p.max)} levels deep. Choose a higher parent.`,
    bn: (p) =>
      `ক্যাটাগরি সর্বোচ্চ ${String(p.max)} ধাপ পর্যন্ত রাখা যায়। আরও উপরের একটি প্যারেন্ট বেছে নিন।`,
  },
  CategoryCannotMoveUnderItself: {
    en: 'A category cannot go under itself or one of its own sub-categories.',
    bn: 'কোনো ক্যাটাগরিকে তার নিজের বা নিজের সাব-ক্যাটাগরির ভেতরে রাখা যায় না।',
  },
  CategoryMovedMeanwhile: {
    en: 'Not moved: someone changed the categories meanwhile. The list is fresh now; try again.',
    bn: 'সরানো যায়নি: এর মধ্যে অন্য কেউ ক্যাটাগরিগুলো বদলেছে। তালিকা নতুন করে আনা হয়েছে, আবার ট্রাই করুন।',
  },
  AttributeNameTaken: {
    en: 'An attribute with this name already exists. Use that one.',
    bn: 'এই নামে একটি অ্যাট্রিবিউট আগে থেকেই আছে। সেটাই ব্যবহার করুন।',
  },
  OptionValueTaken: {
    en: 'This option already exists. Use that one.',
    bn: 'এই অপশনটি আগে থেকেই আছে। সেটাই ব্যবহার করুন।',
  },
  AttributeHasNoOptions: {
    en: 'This kind of attribute has no options.',
    bn: 'এই ধরনের অ্যাট্রিবিউটের কোনো অপশন থাকে না।',
  },
  OptionValueNotANumber: {
    en: 'Enter a number greater than 0, with up to 4 decimals.',
    bn: '0-এর চেয়ে বড় একটি সংখ্যা দিন, দশমিকের পর সর্বোচ্চ 4 ঘর।',
  },
  AttributeCannotSplitVariants: {
    en: 'This attribute cannot make variants. Use one with a single choice per product, such as Size or Color.',
    bn: 'এই অ্যাট্রিবিউট দিয়ে ভ্যারিয়েন্ট বানানো যায় না। সাইজ বা কালারের মতো এক অপশনের অ্যাট্রিবিউট ব্যবহার করুন।',
  },
  AttributeAlreadyMakesVariants: {
    en: 'This attribute already makes the variants of this product.',
    bn: 'এই অ্যাট্রিবিউট দিয়ে এই প্রোডাক্টের ভ্যারিয়েন্ট তৈরি হচ্ছে।',
  },
  OptionNotOfAttribute: {
    en: "Choose one of this attribute's listed options.",
    bn: 'এই অ্যাট্রিবিউটের লিস্টের অপশনগুলো থেকে বেছে নিন।',
  },
  // ATR-19 (photo designs).
  DesignNotOfProduct: {
    en: "Choose one of this product's own designs.",
    bn: 'এই প্রোডাক্টের নিজের ডিজাইনগুলো থেকে বেছে নিন।',
  },
  DesignNameTaken: {
    en: 'Another design of this product has this name.',
    bn: 'এই প্রোডাক্টের আরেকটি ডিজাইনের এই নাম আছে।',
  },
  MediaKeptForOrders: {
    en: (p) => {
      const count = Number(p.count);
      return `${String(count)} order${count === 1 ? ' shows' : 's show'} this photo, so it is kept for ${count === 1 ? 'it' : 'them'}.`;
    },
    bn: (p) => `${String(p.count)}টি অর্ডারে এই ছবিটি আছে, তাই এটি অর্ডারের জন্য রাখা থাকবে।`,
  },
  DesignsAddedByPhotos: {
    en: "A product's designs come from its photos.",
    bn: 'প্রোডাক্টের ডিজাইন আসে তার ছবি থেকে।',
  },
  OneOptionPerAttribute: {
    en: 'Choose one option of each attribute.',
    bn: 'প্রতিটি অ্যাট্রিবিউট থেকে একটি করে অপশন বেছে নিন।',
  },
  VariantCombinationRepeated: {
    en: 'This combination is already a variant of this product.',
    bn: 'এই কম্বিনেশনটি এই প্রোডাক্টে আগে থেকেই একটি ভ্যারিয়েন্ট হিসেবে আছে।',
  },
  TooManyVariants: {
    en: (p) =>
      `A product has at most ${String(p.max)} variants. Use fewer options, or split it into separate products.`,
    bn: (p) =>
      `একটি প্রোডাক্টে সর্বোচ্চ ${String(p.max)}টি ভ্যারিয়েন্ট রাখা যায়। অপশন কমান, বা আলাদা প্রোডাক্ট বানান।`,
  },
  TooManyVariantAttributes: {
    en: (p) =>
      `A product's variants come from at most ${String(p.max)} attributes. Use fewer, or split it into separate products.`,
    bn: (p) =>
      `একটি প্রোডাক্টের ভ্যারিয়েন্ট সর্বোচ্চ ${String(p.max)}টি অ্যাট্রিবিউট দিয়ে বানানো যায়। কম ব্যবহার করুন, বা আলাদা প্রোডাক্ট বানান।`,
  },
  SkuTaken: {
    en: 'Another variant in your shop already has this SKU.',
    bn: 'আপনার শপের অন্য একটি ভ্যারিয়েন্টে এই SKU আগে থেকেই আছে।',
  },
  ProductSlugTaken: {
    en: 'Another product already uses this link. Choose another.',
    bn: 'অন্য একটি প্রোডাক্ট এই লিংক ব্যবহার করছে। অন্য একটি বেছে নিন।',
  },
  BusinessTypeUnknown: {
    en: 'Choose one of the listed shop types.',
    bn: 'লিস্টের শপের ধরনগুলো থেকে একটি বেছে নিন।',
  },
  AttributeValueWrongKind: {
    en: "This value doesn't fit the attribute's type.",
    bn: 'এই ভ্যালু অ্যাট্রিবিউটের টাইপের সাথে মেলে না।',
  },
  CapturedAttributeWrongType: {
    en: 'Only a text or number attribute can be filled in when ordering.',
    bn: 'শুধু টেক্সট বা সংখ্যার অ্যাট্রিবিউট অর্ডারের সময় পূরণ করা যায়।',
  },
  PresetNotFound: {
    en: 'This shop type was not found.',
    bn: 'শপের এই ধরনটি পাওয়া যায়নি।',
  },
  BatchOrSerialNotBoth: {
    en: 'Choose batch tracking or serial tracking, not both.',
    bn: 'ব্যাচ ট্র্যাকিং অথবা সিরিয়াল ট্র্যাকিং বেছে নিন, দুটো একসাথে নয়।',
  },
  OptionSetNameTaken: {
    en: 'An option set with this name already exists. Choose another name.',
    bn: 'এই নামে একটি অপশন সেট আগে থেকেই আছে। অন্য একটি নাম দিন।',
  },
  OptionSetNotFound: {
    en: 'This option set was not found.',
    bn: 'অপশন সেটটি পাওয়া যায়নি।',
  },
  LocationNotFound: {
    en: 'This thana was not found.',
    bn: 'থানাটি পাওয়া যায়নি।',
  },
  DeliveryAreaNotFound: {
    en: 'Choose an area from the list.',
    bn: 'লিস্ট থেকে একটি এলাকা বেছে নিন।',
  },
  DeliveryAreaTaken: {
    en: 'This area is already in another delivery zone. Remove it from there first.',
    bn: 'এই এলাকাটি অন্য একটি ডেলিভারি জোনে আছে। আগে সেখান থেকে সরান।',
  },
  DeliveryZoneNotFound: {
    en: 'This delivery zone was not found.',
    bn: 'ডেলিভারি জোনটি পাওয়া যায়নি।',
  },
  DeliveryZoneFixed: {
    en: 'The inside and outside zones are always there and cannot be deleted.',
    bn: 'ভেতরের আর বাইরের জোন সবসময় থাকে, ডিলিট করা যায় না।',
  },
  DeliveryZoneInUse: {
    en: 'Some products deliver only to this zone. Change their delivery zones first.',
    bn: 'কিছু প্রোডাক্ট শুধু এই জোনে ডেলিভারি হয়। আগে সেগুলোর ডেলিভারি জোন বদলান।',
  },
  TooManyDeliveryZones: {
    en: (p) =>
      `A shop has at most ${String(p.max)} delivery zones. Add the areas to a zone you already have.`,
    bn: (p) =>
      `একটি শপে সর্বোচ্চ ${String(p.max)}টি ডেলিভারি জোন রাখা যায়। এলাকাগুলো আগের কোনো জোনে যোগ করুন।`,
  },
  HomeZoneAreasAreHomeArea: {
    en: 'This zone covers your home area. Change the home area instead.',
    bn: 'এই জোনটি আপনার হোম এরিয়া। এর বদলে হোম এরিয়া বদলান।',
  },
  MadeToOrderHasNoStock: {
    en: 'A made-to-order product has no stock. Turn on stock tracking to enter it.',
    bn: 'মেড টু অর্ডার প্রোডাক্টের স্টক থাকে না। স্টক দিতে স্টক ট্র্যাকিং চালু করুন।',
  },
  WholeUnitsOnly: {
    en: 'This product is counted in whole units. Enter a whole number.',
    bn: 'এই প্রোডাক্ট পুরো সংখ্যায় গোনা হয়। একটি পূর্ণ সংখ্যা দিন।',
  },
  NotEnoughStock: {
    en: 'There is not enough stock for this change.',
    bn: 'এই পরিবর্তনের জন্য যথেষ্ট স্টক নেই।',
  },
  StockReasonDoesNotFit: {
    en: 'This reason does not fit the change. Choose another.',
    bn: 'এই কারণটি পরিবর্তনের সাথে মেলে না। অন্য একটি বেছে নিন।',
  },
  CostFromPurchases: {
    en: 'This cost now comes from your purchases, so it cannot be typed in.',
    bn: 'এই খরচ এখন আপনার কেনাকাটা থেকে হিসাব হয়, তাই হাতে লেখা যায় না।',
  },
  StockIsShared: {
    en: "This product's sizes share one stock. Change the shared stock instead.",
    bn: 'এই প্রোডাক্টের সাইজগুলো একটি স্টক শেয়ার করে। এর বদলে শেয়ার্ড স্টক বদলান।',
  },
  WholePacksOnly: {
    en: 'Sizes sharing one stock sell in whole packs. Enter a whole number.',
    bn: 'শেয়ার্ড স্টকের সাইজ পুরো প্যাকে বিক্রি হয়। একটি পূর্ণ সংখ্যা দিন।',
  },
  SharedStockNeedsEmpty: {
    en: 'Shared stock can be turned on or off only while the product holds no stock. Set its stock to 0 first.',
    bn: 'প্রোডাক্টে কোনো স্টক না থাকলেই শুধু শেয়ার্ড স্টক চালু বা বন্ধ করা যায়। আগে স্টক 0 করুন।',
  },
  BatchNotFound: {
    en: 'That batch was not found.',
    bn: 'ব্যাচটি পাওয়া যায়নি।',
  },
  BatchesNotTracked: {
    en: 'This product does not keep batches. Turn on batch tracking to give its stock a batch.',
    bn: 'এই প্রোডাক্টের ব্যাচ রাখা হয় না। স্টকের ব্যাচ দিতে ব্যাচ ট্র্যাকিং চালু করুন।',
  },
  NewBatchOnlyForArrivals: {
    en: 'A new batch is for stock arriving. To take stock away, choose the batch it leaves.',
    bn: 'নতুন ব্যাচ শুধু আসা স্টকের জন্য। স্টক কমাতে যে ব্যাচ থেকে যাচ্ছে সেটি বেছে নিন।',
  },
  ExpiryInThePast: {
    en: 'This expiry date has already passed. Check the date.',
    bn: 'এই এক্সপায়ারি ডেট পার হয়ে গেছে। তারিখটি দেখে নিন।',
  },
  BatchExpiryDiffers: {
    en: 'A batch with this code already has a different expiry date. One batch has one expiry date.',
    bn: 'এই কোডের ব্যাচের এক্সপায়ারি ডেট আলাদা। একটি ব্যাচের একটিই এক্সপায়ারি ডেট থাকে।',
  },
  BatchNotExpired: {
    en: 'This batch has not expired. Write off damaged or lost stock from the stock screen.',
    bn: 'এই ব্যাচটি এক্সপায়ার হয়নি। ড্যামেজ বা হারানো স্টক স্টক স্ক্রিন থেকে বাদ দিন।',
  },
  ExpiredStockAwaitsWriteOff: {
    en: 'Some expired stock is still waiting to be written off. Write it off before turning batches off.',
    bn: 'কিছু এক্সপায়ার্ড স্টক এখনো বাদ দেওয়া বাকি। ব্যাচ বন্ধ করার আগে সেটি বাদ দিন।',
  },
  SerialInvalid: {
    en: 'Use only letters, numbers and dashes, at most 64.',
    bn: 'শুধু অক্ষর, সংখ্যা আর ড্যাশ দিন, সর্বোচ্চ ৬৪টি।',
  },
  NotAnImei: {
    en: 'An IMEI is 15 digits.',
    bn: 'IMEI হয় ১৫ সংখ্যার।',
  },
  ImeiCheckDigitWrong: {
    en: 'This IMEI is not valid. Check its digits.',
    bn: 'এই IMEI সঠিক নয়। সংখ্যাগুলো দেখে নিন।',
  },
  SerialRepeated: {
    en: 'This serial number is listed twice.',
    bn: 'এই সিরিয়াল নম্বর দুইবার দেওয়া হয়েছে।',
  },
  SerialTaken: {
    en: 'A unit in your stock already has this serial number.',
    bn: 'আপনার স্টকের একটি ইউনিটের এই সিরিয়াল নম্বর আগে থেকেই আছে।',
  },
  SerialNotFound: {
    en: 'No unit of this item in stock has this serial number.',
    bn: 'স্টকে এই আইটেমের কোনো ইউনিটের এই সিরিয়াল নম্বর নেই।',
  },
  TooManySerials: {
    en: 'There are more serial numbers than units.',
    bn: 'ইউনিটের চেয়ে সিরিয়াল নম্বর বেশি দেওয়া হয়েছে।',
  },
  SerialsMustBeNamed: {
    en: 'Every unit here has a serial number. Say which ones are leaving.',
    bn: 'এখানের প্রতিটি ইউনিটের সিরিয়াল নম্বর আছে। কোনগুলো যাচ্ছে তা জানান।',
  },
  SerialsNotTracked: {
    en: 'This product does not keep serial numbers. Turn on serial tracking to enter them.',
    bn: 'এই প্রোডাক্টের সিরিয়াল নম্বর রাখা হয় না। দিতে সিরিয়াল ট্র্যাকিং চালু করুন।',
  },
  SerialsStillHeld: {
    en: 'Some units in stock still have serial numbers. Remove them before turning serial tracking off.',
    bn: 'স্টকের কিছু ইউনিটে এখনো সিরিয়াল নম্বর আছে। সিরিয়াল ট্র্যাকিং বন্ধ করার আগে সেগুলো সরান।',
  },
  SerialsNeedWholeUnits: {
    en: 'Serial numbers need a product counted in whole units.',
    bn: 'সিরিয়াল নম্বরের জন্য প্রোডাক্ট পুরো ইউনিটে গোনা হতে হবে।',
  },
  SerialHasLeft: {
    en: 'This unit has left your stock, so its serial number is kept as it was.',
    bn: 'এই ইউনিট স্টক থেকে চলে গেছে, তাই এর সিরিয়াল নম্বর আগের মতোই রাখা হয়েছে।',
  },
  StockCheckNotFound: {
    en: 'That stock check was not found.',
    bn: 'স্টক চেকটি পাওয়া যায়নি।',
  },
  PeriodEndsBeforeItStarts: {
    en: 'The start date is after the end date. Choose an earlier start.',
    bn: 'শুরুর তারিখ শেষের তারিখের পরে। আগের একটি তারিখ বেছে নিন।',
  },
  // INV-25, OB-9: booking, handing over or shipping an order that still waits for stock.
  OrderShortOfStock: {
    en: (p) =>
      `"${String(p.product)}" is short in stock for this order. Add stock, or cancel the order, before it leaves.`,
    bn: (p) =>
      `এই অর্ডারের "${String(p.product)}" স্টকে কম। পাঠানোর আগে স্টক যোগ করুন, অথবা অর্ডারটা ক্যানসেল করুন।`,
  },
  NotEnoughStockForOrder: {
    en: (p) => `There is not enough "${String(p.product)}" in stock for this order.`,
    bn: (p) => `এই অর্ডারের জন্য স্টকে যথেষ্ট "${String(p.product)}" নেই।`,
  },
  StockNotShared: {
    en: "This product's stock isn't shared, so there is nothing to split.",
    bn: 'এই প্রোডাক্টের স্টক শেয়ার করা নয়, তাই আলাদা করার কিছু নেই।',
  },
  SplitNeedsEveryVariant: {
    en: 'Give a count for every design and size, 0 where there are none.',
    bn: 'প্রতিটি ডিজাইন ও সাইজের সংখ্যা দিন, না থাকলে ০।',
  },
  SplitBatchedStock: {
    en: 'Stock kept in batches cannot be split this way. Change each batch from the Stock card.',
    bn: 'ব্যাচে রাখা স্টক এভাবে আলাদা করা যায় না। স্টক কার্ড থেকে প্রতিটি ব্যাচ বদলান।',
  },
  SplitVariantNotFound: {
    en: "That design or size isn't one of this product's.",
    bn: 'এই ডিজাইন বা সাইজটি এই প্রোডাক্টের নয়।',
  },
  UnitsHeldForOrders: {
    en: 'Some units of this product are held for orders. Ship or cancel those orders first.',
    bn: 'এই প্রোডাক্টের কিছু ইউনিট অর্ডারের জন্য হোল্ড করা আছে। আগে সেই অর্ডারগুলো শিপ বা ক্যানসেল করুন।',
  },
  ComboPartNotFound: {
    en: 'Choose a variant of one of your products that is on sale.',
    bn: 'আপনার কোনো প্রোডাক্টের চালু একটা ভ্যারিয়েন্ট বেছে নিন।',
  },
  ComboInsideCombo: {
    en: 'A combo cannot be an item of another combo.',
    bn: 'একটা কম্বো আরেকটা কম্বোর আইটেম হতে পারে না।',
  },
  ComboPartTwice: {
    en: 'This variant is already in this item.',
    bn: 'এই ভ্যারিয়েন্ট এই আইটেমে আগেই আছে।',
  },
  ComboPartWhole: {
    en: 'Use a whole number: each unit is one piece, or one choice.',
    bn: 'পূর্ণ সংখ্যা দিন: প্রতি ইউনিট একটা পিস, বা একটা পছন্দ।',
  },
  ComboOnlyHasParts: { en: 'Only a combo has items.', bn: 'শুধু কম্বোর আইটেম থাকে।' },
  ComboHoldsNoStock: {
    en: 'A combo holds no stock of its own; its items do.',
    bn: 'কম্বোর নিজের কোনো স্টক নেই; এর আইটেমগুলোর স্টক থাকে।',
  },
  ComboHasOneVariant: {
    en: 'A combo has one variant; its choices are in its items.',
    bn: 'কম্বোর একটাই ভ্যারিয়েন্ট; পছন্দগুলো এর আইটেমে থাকে।',
  },
  ProductInCombos: {
    en: (p) => `This product is an item of ${String(p.combos)}. Remove it from them first.`,
    bn: (p) => `এই প্রোডাক্টটা ${String(p.combos)}-এর আইটেম। আগে সেখান থেকে সরান।`,
  },
  ComboChoiceNeeded: {
    en: (p) => `Choose a variant for each unit of "${String(p.combo)}".`,
    bn: (p) => `"${String(p.combo)}"-এর প্রতিটা ইউনিটের জন্য একটা ভ্যারিয়েন্ট বেছে নিন।`,
  },
  ComboChoiceNotOffered: {
    en: 'This variant is not one of the choices, or is not on sale.',
    bn: 'এই ভ্যারিয়েন্ট পছন্দের মধ্যে নেই, বা এখন বিক্রি হচ্ছে না।',
  },
  ComboCannotBeMade: {
    en: (p) => `"${String(p.combo)}" cannot be made now.`,
    bn: (p) => `"${String(p.combo)}" এখন বানানো যাচ্ছে না।`,
  },
  NotEnoughStockForCombo: {
    en: (p) => `Not enough stock to make "${String(p.combo)}".`,
    bn: (p) => `"${String(p.combo)}" বানানোর মতো স্টক নেই।`,
  },
  ComboComponentNotOnLine: {
    en: 'This item is not in the combo on this line.',
    bn: 'এই আইটেম এই লাইনের কম্বোতে নেই।',
  },
  ComboReturnsWhole: {
    en: 'A combo comes back whole: count the combos, and name any damaged item.',
    bn: 'কম্বো পুরোটাই ফেরত আসে: কয়টা কম্বো তা লিখুন, আর কোনো আইটেম নষ্ট হলে তা জানান।',
  },
  ReservationNotFound: {
    en: 'That stock hold was not found.',
    bn: 'স্টক হোল্ডটি পাওয়া যায়নি।',
  },
  ReservationResolved: {
    en: 'This stock hold has already been shipped or released.',
    bn: 'এই স্টক হোল্ড আগেই শিপ বা রিলিজ করা হয়েছে।',
  },
  SerialPerUnitShipped: {
    en: 'Give the serial number of every unit being shipped.',
    bn: 'শিপ করা প্রতিটি ইউনিটের সিরিয়াল নম্বর দিন।',
  },
  ReservedStockExpired: {
    en: 'Some units held for this order have expired, so it cannot ship as it is.',
    bn: 'এই অর্ডারের জন্য হোল্ড করা কিছু ইউনিট এক্সপায়ার হয়ে গেছে, তাই এভাবে শিপ করা যাবে না।',
  },
  NothingReturned: {
    en: 'Mark at least one returned unit as sellable or damaged.',
    bn: 'অন্তত একটি রিটার্ন ইউনিট বিক্রয়যোগ্য বা ড্যামেজ হিসেবে চিহ্নিত করুন।',
  },
  ReservationNotShipped: {
    en: 'This order has not shipped, so nothing can come back. Release its stock instead.',
    bn: 'এই অর্ডার এখনো শিপ হয়নি, তাই রিটার্ন নেওয়া যাবে না। এর বদলে স্টক রিলিজ করুন।',
  },
  MoreThanShipped: {
    en: 'That is more than was shipped and has not come back yet.',
    bn: 'এটি শিপ হওয়া এবং এখনো রিটার্ন না আসা পরিমাণের চেয়ে বেশি।',
  },
  SerialPerUnitReturned: {
    en: 'Give the serial number of every unit returned.',
    bn: 'রিটার্ন আসা প্রতিটি ইউনিটের সিরিয়াল নম্বর দিন।',
  },
  ReturnCannotRestock: {
    en: 'This product is no longer kept in stock, so the return cannot go back into stock.',
    bn: 'এই প্রোডাক্ট আর স্টকে রাখা হয় না, তাই রিটার্ন আসা ইউনিট স্টকে নেওয়া যাবে না।',
  },
  ApiKeyMissing: {
    en: 'Send your API key as "Authorization: Bearer <key>".',
    bn: 'আপনার API কী "Authorization: Bearer <key>" হিসেবে পাঠান।',
  },
  ApiKeyInvalid: {
    en: 'This API key is not valid. Check it, or make a new one in the dashboard.',
    bn: 'এই API কী সঠিক নয়। কী-টি দেখে নিন, অথবা ড্যাশবোর্ড থেকে নতুন একটি তৈরি করুন।',
  },
  ApiKeyWasRevoked: {
    en: 'This API key was revoked. Use another key, or make a new one in the dashboard.',
    bn: 'এই API কী ক্যানসেল করা হয়েছে। অন্য কী ব্যবহার করুন, অথবা ড্যাশবোর্ড থেকে নতুন একটি তৈরি করুন।',
  },
  ApiKeyExpired: {
    en: 'This API key has expired. Make a new one in the dashboard.',
    bn: 'এই API কী-র মেয়াদ শেষ হয়ে গেছে। ড্যাশবোর্ড থেকে নতুন একটি তৈরি করুন।',
  },
  WebsiteNotRegistered: {
    en: "This website is not one of this API key's website addresses. Add it to the key in the dashboard.",
    bn: 'এই ওয়েবসাইট এই API কী-র ওয়েবসাইট তালিকায় নেই। ড্যাশবোর্ডে কী-টিতে এটি যোগ করুন।',
  },
  RequestsUsedUp: {
    en: 'This shop has used all its API requests for this billing period. They start again with the next one.',
    bn: 'এই শপ এই বিলিং পিরিয়ডের সব API রিকোয়েস্ট ব্যবহার করে ফেলেছে। পরের পিরিয়ডে আবার শুরু হবে।',
  },
  ApiKeyNotFound: {
    en: 'That API key was not found.',
    bn: 'API কী-টি পাওয়া যায়নি।',
  },
  TooManyApiKeys: {
    en: (p) =>
      `A shop holds at most ${String(p.max)} API keys at once. Revoke one you no longer use first.`,
    bn: (p) =>
      `একটি শপে একসাথে সর্বোচ্চ ${String(p.max)}টি API কী রাখা যায়। আগে অব্যবহৃত একটি ক্যানসেল করুন।`,
  },
  ApiKeyExpiryInPast: {
    en: 'This date has already passed. Choose a later one, or leave it empty for a key that never expires.',
    bn: 'এই তারিখ পার হয়ে গেছে। পরের একটি তারিখ বেছে নিন, অথবা মেয়াদহীন কী-র জন্য খালি রাখুন।',
  },
  SupplierNotFound: {
    en: 'That supplier was not found.',
    bn: 'সাপ্লায়ারটি পাওয়া যায়নি।',
  },
  SupplierNameTaken: {
    en: 'You already have a supplier with this name. Use that one, or choose another name.',
    bn: 'এই নামে আপনার একটি সাপ্লায়ার আগে থেকেই আছে। সেটি ব্যবহার করুন, অথবা অন্য নাম দিন।',
  },
  SupplierArchived: {
    en: 'This supplier is archived. Bring it back first, or choose another supplier.',
    bn: 'এই সাপ্লায়ার আর্কাইভ করা আছে। আগে ফিরিয়ে আনুন, অথবা অন্য সাপ্লায়ার বেছে নিন।',
  },
  PurchaseNotFound: {
    en: 'That purchase was not found.',
    bn: 'পারচেজটি পাওয়া যায়নি।',
  },
  PurchaseAlreadyPlaced: {
    en: 'This purchase has already been placed with the supplier.',
    bn: 'এই পারচেজ আগেই সাপ্লায়ারকে দেওয়া হয়েছে।',
  },
  PurchaseIsDraft: {
    en: 'This purchase is still a draft and has not been placed. Delete the draft instead.',
    bn: 'এই পারচেজ এখনো ড্রাফট, সাপ্লায়ারকে দেওয়া হয়নি। এর বদলে ড্রাফটটি ডিলিট করুন।',
  },
  PurchasePlacedIsKept: {
    en: 'A placed purchase is kept on record. Cancel it instead.',
    bn: 'দেওয়া পারচেজ রেকর্ডে থেকে যায়। এর বদলে এটি ক্যানসেল করুন।',
  },
  PurchaseHasDeliveries: {
    en: 'Stock has been received on this purchase, so only its expected date and notes can change.',
    bn: 'এই পারচেজে স্টক রিসিভ হয়েছে, তাই শুধু আসার তারিখ আর নোট বদলানো যায়।',
  },
  PurchaseCloseShortInstead: {
    en: 'Stock has been received on this purchase, so it cannot be cancelled. Close it short instead.',
    bn: 'এই পারচেজে স্টক রিসিভ হয়েছে, তাই এটি ক্যানসেল করা যায় না। এর বদলে বাকিটা ক্লোজ করুন।',
  },
  PurchaseFinished: {
    en: 'This purchase is finished and can no longer change.',
    bn: 'এই পারচেজ শেষ হয়ে গেছে, এটি আর বদলানো যায় না।',
  },
  VariantRetired: {
    en: 'This variant is no longer sold, so it cannot be bought.',
    bn: 'এই ভ্যারিয়েন্ট আর বিক্রি হয় না, তাই এটি কেনা যায় না।',
  },
  PlaceBeforeReceiving: {
    en: 'This purchase is still a draft. Place it with the supplier before receiving it.',
    bn: 'এই পারচেজ এখনো ড্রাফট। রিসিভ করার আগে এটি সাপ্লায়ারকে দিন।',
  },
  PurchaseItemNotFound: {
    en: 'That item is not on this purchase.',
    bn: 'এই আইটেমটি এই পারচেজে নেই।',
  },
  PurchaseItemChanged: {
    en: 'This product has changed since the purchase was placed, so it cannot be received. Close the purchase short instead.',
    bn: 'পারচেজ দেওয়ার পর এই প্রোডাক্ট বদলে গেছে, তাই এটি রিসিভ করা যায় না। এর বদলে পারচেজের বাকিটা ক্লোজ করুন।',
  },
  MoreThanOutstanding: {
    en: 'That is more than is still to come on this item.',
    bn: 'এই আইটেমে যতটা আসা বাকি, এটা তার চেয়ে বেশি।',
  },
  NothingAccepted: {
    en: 'Nothing is accepted on this item, so it has no batch or serial numbers.',
    bn: 'এই আইটেমে কিছুই অ্যাকসেপ্ট করা হয়নি, তাই এর কোনো ব্যাচ বা সিরিয়াল নম্বর নেই।',
  },
  NothingReceivedCancelInstead: {
    en: 'Nothing has been received on this purchase yet. Cancel it instead.',
    bn: 'এই পারচেজে এখনো কিছু রিসিভ হয়নি। এর বদলে এটি ক্যানসেল করুন।',
  },
  FallbackZoneHasNoAreas: {
    en: 'This zone covers every area no other zone has, so it has no areas of its own.',
    bn: 'অন্য কোনো জোনে না থাকা সব এলাকা এই জোনে পড়ে, তাই এর আলাদা এলাকা নেই।',
  },
  PresetsListed: {
    en: 'Shop types retrieved.',
    bn: 'শপের ধরনগুলো পাওয়া গেছে।',
  },
  ProductDefaultsRetrieved: {
    en: 'Product defaults retrieved.',
    bn: 'প্রোডাক্টের ডিফল্ট পাওয়া গেছে।',
  },
  BusinessTypeSaved: {
    en: 'Shop type saved.',
    bn: 'শপের ধরন সেভ হয়েছে।',
  },
  AttributesListed: {
    en: 'Attributes retrieved.',
    bn: 'অ্যাট্রিবিউট পাওয়া গেছে।',
  },
  AttributeCreated: {
    en: 'Attribute added.',
    bn: 'অ্যাট্রিবিউট যোগ হয়েছে।',
  },
  AttributeUpdated: {
    en: 'Attribute updated.',
    bn: 'অ্যাট্রিবিউট আপডেট হয়েছে।',
  },
  OptionCreated: {
    en: 'Option added.',
    bn: 'অপশন যোগ হয়েছে।',
  },
  OptionUpdated: {
    en: 'Option updated.',
    bn: 'অপশন আপডেট হয়েছে।',
  },
  CategoriesListed: {
    en: 'Categories retrieved.',
    bn: 'ক্যাটাগরি পাওয়া গেছে।',
  },
  CategoryCreated: {
    en: 'Category added.',
    bn: 'ক্যাটাগরি যোগ হয়েছে।',
  },
  CategoryUpdated: {
    en: 'Category updated.',
    bn: 'ক্যাটাগরি আপডেট হয়েছে।',
  },
  CategoryMoved: {
    en: 'Category moved.',
    bn: 'ক্যাটাগরি সরানো হয়েছে।',
  },
  CategoryDeleted: {
    en: 'Category deleted.',
    bn: 'ক্যাটাগরি ডিলিট হয়েছে।',
  },
  CategorySuggestionsSaved: {
    en: 'Suggested attributes saved.',
    bn: 'সাজেস্টেড অ্যাট্রিবিউট সেভ হয়েছে।',
  },
  ProductsListed: {
    en: 'Products retrieved.',
    bn: 'প্রোডাক্ট পাওয়া গেছে।',
  },
  ProductRetrieved: {
    en: 'Product retrieved.',
    bn: 'প্রোডাক্ট পাওয়া গেছে।',
  },
  ProductCombosListed: {
    en: 'The combos this product is in.',
    bn: 'এই প্রোডাক্ট যে কম্বোগুলোতে আছে।',
  },
  ProductCreated: {
    en: 'Product added.',
    bn: 'প্রোডাক্ট যোগ হয়েছে।',
  },
  ProductUpdated: {
    en: 'Product updated.',
    bn: 'প্রোডাক্ট আপডেট হয়েছে।',
  },
  ProductVariantsSaved: {
    en: 'Variants saved.',
    bn: 'ভ্যারিয়েন্ট সেভ হয়েছে।',
  },
  ProductAttributesSaved: {
    en: 'Attributes saved.',
    bn: 'অ্যাট্রিবিউট সেভ হয়েছে।',
  },
  ProductSlugChanged: {
    en: 'Product link changed. The old link still works.',
    bn: 'প্রোডাক্ট লিংক বদলানো হয়েছে। আগের লিংকটিও কাজ করবে।',
  },
  ProductDeleted: {
    en: 'Product deleted.',
    bn: 'প্রোডাক্ট ডিলিট হয়েছে।',
  },
  ProductDuplicated: {
    en: 'Product copied. The copy stays hidden until you turn it on.',
    bn: 'প্রোডাক্ট কপি হয়েছে। চালু না করা পর্যন্ত কপিটি শপে দেখাবে না।',
  },
  ProductRestored: {
    en: 'Product restored. It is back in the list.',
    bn: 'প্রোডাক্ট ফিরিয়ে আনা হয়েছে। এটা আবার লিস্টে আছে।',
  },
  SizeChartSaved: {
    en: 'Size chart saved.',
    bn: 'সাইজ চার্ট সেভ হয়েছে।',
  },
  SizeChartRemoved: {
    en: 'Size chart removed.',
    bn: 'সাইজ চার্ট সরানো হয়েছে।',
  },
  OptionsAdded: {
    en: 'Options added.',
    bn: 'অপশন যোগ হয়েছে।',
  },
  OptionSetsListed: {
    en: 'Option sets retrieved.',
    bn: 'অপশন সেট পাওয়া গেছে।',
  },
  OptionSetCreated: {
    en: 'Option set saved.',
    bn: 'অপশন সেট সেভ হয়েছে।',
  },
  OptionSetUpdated: {
    en: 'Option set updated.',
    bn: 'অপশন সেট আপডেট হয়েছে।',
  },
  OptionSetDeleted: {
    en: 'Option set deleted.',
    bn: 'অপশন সেট ডিলিট হয়েছে।',
  },
  PresetUpdated: {
    en: 'Shop type updated.',
    bn: 'শপের ধরন আপডেট হয়েছে।',
  },
  LocationsListed: {
    en: 'Districts and thanas retrieved.',
    bn: 'জেলা ও থানার লিস্ট পাওয়া গেছে।',
  },
  DeliveryZonesListed: {
    en: 'Delivery zones retrieved.',
    bn: 'ডেলিভারি জোন পাওয়া গেছে।',
  },
  DeliveryZoneCreated: {
    en: 'Delivery zone added.',
    bn: 'ডেলিভারি জোন যোগ হয়েছে।',
  },
  DeliveryZoneUpdated: {
    en: 'Delivery zone updated.',
    bn: 'ডেলিভারি জোন আপডেট হয়েছে।',
  },
  DeliveryZoneDeleted: {
    en: 'Delivery zone deleted.',
    bn: 'ডেলিভারি জোন ডিলিট হয়েছে।',
  },
  HomeAreaSaved: {
    en: 'Home area saved.',
    bn: 'হোম এরিয়া সেভ হয়েছে।',
  },
  DeliveryZoneResolved: {
    en: 'Delivery zone found.',
    bn: 'ডেলিভারি জোন পাওয়া গেছে।',
  },
  ProductDeliveryZonesSaved: {
    en: 'Delivery zones saved for this product.',
    bn: 'এই প্রোডাক্টের ডেলিভারি জোন সেভ হয়েছে।',
  },
  StockRetrieved: {
    en: 'Stock retrieved.',
    bn: 'স্টক পাওয়া গেছে।',
  },
  StockSaved: {
    en: 'Stock saved.',
    bn: 'স্টক সেভ হয়েছে।',
  },
  VariantCostSaved: {
    en: 'Cost saved.',
    bn: 'কেনা দাম সেভ হয়েছে।',
  },
  StockHistoryRetrieved: {
    en: 'Stock history retrieved.',
    bn: 'স্টকের হিস্টরি পাওয়া গেছে।',
  },
  StockCheckSaved: {
    en: 'Stock check saved.',
    bn: 'স্টক চেক সেভ হয়েছে।',
  },
  StockChecksRetrieved: {
    en: 'Stock checks retrieved.',
    bn: 'স্টক চেকগুলো পাওয়া গেছে।',
  },
  StockCheckRetrieved: {
    en: 'Stock check retrieved.',
    bn: 'স্টক চেক পাওয়া গেছে।',
  },
  StockAdded: {
    en: 'Stock added.',
    bn: 'স্টক যোগ হয়েছে।',
  },
  StockSplit: {
    en: 'The stock is now kept for each design and size.',
    bn: 'স্টক এখন প্রতিটি ডিজাইন ও সাইজে আলাদা রাখা হচ্ছে।',
  },
  StocksAdded: {
    en: "Stock added to the product's variants.",
    bn: 'প্রোডাক্টের ভ্যারিয়েন্টগুলোতে স্টক যোগ হয়েছে।',
  },
  BatchesRetrieved: {
    en: 'Batches retrieved.',
    bn: 'ব্যাচগুলো পাওয়া গেছে।',
  },
  BatchWrittenOff: {
    en: 'Expired stock written off.',
    bn: 'এক্সপায়ার্ড স্টক বাদ দেওয়া হয়েছে।',
  },
  SerialsRetrieved: {
    en: 'Serial numbers retrieved.',
    bn: 'সিরিয়াল নম্বরগুলো পাওয়া গেছে।',
  },
  SerialsAdded: {
    en: 'Serial numbers added.',
    bn: 'সিরিয়াল নম্বর যোগ হয়েছে।',
  },
  SerialsChecked: {
    en: 'Serial numbers checked.',
    bn: 'সিরিয়াল নম্বর মিলিয়ে দেখা হয়েছে।',
  },
  SerialCorrected: {
    en: 'Serial number corrected.',
    bn: 'সিরিয়াল নম্বর ঠিক করা হয়েছে।',
  },
  SerialRemoved: {
    en: 'Serial number removed.',
    bn: 'সিরিয়াল নম্বর সরানো হয়েছে।',
  },
  SuppliersRetrieved: {
    en: 'Suppliers retrieved.',
    bn: 'সাপ্লায়ারগুলো পাওয়া গেছে।',
  },
  SupplierRetrieved: {
    en: 'Supplier retrieved.',
    bn: 'সাপ্লায়ার পাওয়া গেছে।',
  },
  SupplierCreated: {
    en: 'Supplier added.',
    bn: 'সাপ্লায়ার যোগ হয়েছে।',
  },
  ApiKeysListed: {
    en: 'API keys retrieved.',
    bn: 'API কী-গুলো পাওয়া গেছে।',
  },
  ApiKeyCreated: {
    en: 'API key made. Copy it now: it is shown only this once.',
    bn: 'API কী তৈরি হয়েছে। এখনই কপি করে রাখুন: এটি শুধু এই একবারই দেখানো হবে।',
  },
  ApiKeyUpdated: {
    en: 'API key saved.',
    bn: 'API কী সেভ হয়েছে।',
  },
  ApiKeyRevoked: {
    en: 'API key revoked. It stops working within a few seconds.',
    bn: 'API কী ক্যানসেল হয়েছে। কয়েক সেকেন্ডের মধ্যে এটি কাজ করা বন্ধ করবে।',
  },
  AdTrackingRetrieved: { en: 'Ad tracking retrieved.', bn: 'অ্যাড ট্র্যাকিং পাওয়া গেছে।' },
  AdTrackingSaved: { en: 'Ad tracking saved.', bn: 'অ্যাড ট্র্যাকিং সেভ হয়েছে।' },
  AdTrackingRemoved: { en: 'Ad tracking removed.', bn: 'অ্যাড ট্র্যাকিং রিমুভ হয়েছে।' },
  MetaConnectionRetrieved: {
    en: 'Facebook connection retrieved.',
    bn: 'ফেসবুক সংযোগ পাওয়া গেছে।',
  },
  MetaConnectReady: {
    en: 'Facebook is ready to connect.',
    bn: 'ফেসবুক কানেক্ট করার জন্য তৈরি।',
  },
  MetaConnected: {
    en: 'Facebook connected.',
    bn: 'ফেসবুক কানেক্ট হয়েছে।',
  },
  MetaDisconnected: {
    en: 'Facebook disconnected.',
    bn: 'ফেসবুক ডিসকানেক্ট হয়েছে।',
  },
  MetaAppChecked: {
    en: 'The Meta app was checked.',
    bn: 'Meta অ্যাপ যাচাই হয়েছে।',
  },
  MetaDataDeletionReceived: {
    en: 'Your data deletion request was received.',
    bn: 'আপনার ডেটা মোছার অনুরোধ পাওয়া গেছে।',
  },
  MetaConnectStateInvalid: {
    en: 'Facebook\x27s answer has expired. Please connect again.',
    bn: 'ফেসবুকের উত্তরের সময় শেষ। আবার কানেক্ট করুন।',
  },
  MetaNoPage: {
    en: 'No Facebook page was found. Make a page, or ask the page\x27s admin to connect.',
    bn: 'আপনার কোনো ফেসবুক পেজ পাওয়া যায়নি। পেজ বানান, বা পেজের অ্যাডমিনকে কানেক্ট করতে বলুন।',
  },
  MetaPageTaken: {
    en: 'This page is already connected to another Lytro shop.',
    bn: 'এই পেজ আগে থেকেই অন্য একটা লিট্রো শপে কানেক্ট করা আছে।',
  },
  MetaUnavailable: {
    en: 'Facebook is not answering right now. Please try again in a little while.',
    bn: 'ফেসবুক এখন উত্তর দিচ্ছে না। একটু পরে আবার চেষ্টা করুন।',
  },
  MetaConnectSetupMode: {
    en: 'Only the seller can connect their own Facebook.',
    bn: 'নিজের ফেসবুক শুধু বিক্রেতা নিজে কানেক্ট করতে পারেন।',
  },
  MetaConnectShopInactive: {
    en: 'The shop must be active before connecting Facebook.',
    bn: 'ফেসবুক কানেক্ট করতে শপ চালু থাকতে হবে।',
  },
  MetaConnectOff: {
    en: 'Facebook connect is not available for this shop yet.',
    bn: 'এই শপের জন্য ফেসবুক কানেক্ট এখনো চালু হয়নি।',
  },
  MetaSignedRequestInvalid: {
    en: 'The request could not be verified.',
    bn: 'অনুরোধটি যাচাই করা যায়নি।',
  },
  CatalogFeedRetrieved: {
    en: 'Catalog feed link retrieved.',
    bn: 'ক্যাটালগ ফিড লিংক পাওয়া গেছে।',
  },
  CatalogFeedRegenerated: {
    en: 'New catalog feed link made. The old link no longer works.',
    bn: 'নতুন ক্যাটালগ ফিড লিংক তৈরি হয়েছে। পুরনো লিংক আর কাজ করবে না।',
  },
  CatalogFeedUnreadable: {
    en: 'This feed link can no longer be shown. Make a new one; the old one keeps working until you do.',
    bn: 'এই ফিড লিংকটি আর দেখানো যাচ্ছে না। নতুন একটি লিংক তৈরি করুন; তার আগ পর্যন্ত পুরনো লিংক কাজ করবে।',
  },
  FacebookImportRetrieved: {
    en: 'Facebook import retrieved.',
    bn: 'ফেসবুক ইমপোর্ট পাওয়া গেছে।',
  },
  FacebookImportEstimated: {
    en: 'The import was estimated.',
    bn: 'ইমপোর্টের হিসাব করা হয়েছে।',
  },
  FacebookImportStarted: {
    en: 'Bringing products from your page has started.',
    bn: 'পেজ থেকে প্রোডাক্ট আনা শুরু হয়েছে।',
  },
  FacebookDraftsListed: {
    en: 'Drafts retrieved.',
    bn: 'খসড়াগুলো পাওয়া গেছে।',
  },
  FacebookProductsListed: {
    en: 'Products from Facebook retrieved.',
    bn: 'ফেসবুক থেকে আনা প্রোডাক্ট পাওয়া গেছে।',
  },
  FacebookProductMarksRetrieved: {
    en: 'Product retrieved.',
    bn: 'প্রোডাক্ট পাওয়া গেছে।',
  },
  FacebookDraftPriced: {
    en: 'Saved. The product is in your shop.',
    bn: 'সেভ হয়েছে। প্রোডাক্টটি শপে আছে।',
  },
  FacebookPostBroughtIn: {
    en: 'The post came in as a draft.',
    bn: 'পোস্টটি খসড়া হয়ে এসেছে।',
  },
  FacebookSkippedListed: {
    en: 'Left-out posts retrieved.',
    bn: 'বাদ যাওয়া পোস্ট পাওয়া গেছে।',
  },
  FacebookImportResumed: {
    en: 'The import goes on.',
    bn: 'ইমপোর্ট আবার চলছে।',
  },
  FacebookImportUndoDone: {
    en: 'The import was undone.',
    bn: 'ইমপোর্ট বাতিল হয়েছে।',
  },
  FacebookImportNotConnected: {
    en: 'Connect your Facebook page, with reading posts allowed, to bring products from it.',
    bn: 'পেজ থেকে প্রোডাক্ট আনতে ফেসবুক পেজ কানেক্ট করুন, পোস্ট পড়ার অনুমতিসহ।',
  },
  FacebookImportRunning: {
    en: 'An import is already running. Wait for it to finish.',
    bn: 'একটা ইমপোর্ট এখন চলছে। শেষ হওয়া পর্যন্ত অপেক্ষা করুন।',
  },
  FacebookImportShopInactive: {
    en: 'Your shop is not active, so it can’t bring products in.',
    bn: 'আপনার শপ চালু নেই, তাই প্রোডাক্ট আনা যাবে না।',
  },
  FacebookImportNotFound: {
    en: 'Import not found.',
    bn: 'ইমপোর্ট পাওয়া যায়নি।',
  },
  FacebookImportFinished: {
    en: 'This import has already finished.',
    bn: 'এই ইমপোর্ট আগেই শেষ হয়েছে।',
  },
  FacebookImportAlreadyUndone: {
    en: 'This import was already undone.',
    bn: 'এই ইমপোর্ট আগেই বাতিল হয়েছে।',
  },
  FacebookPostNotFound: {
    en: 'Post not found.',
    bn: 'পোস্ট পাওয়া যায়নি।',
  },
  FacebookPostNotDraft: {
    en: 'This post is no longer a draft.',
    bn: 'এই পোস্ট আর খসড়া নেই।',
  },
  FacebookPostNotSkipped: {
    en: 'This post was not left out.',
    bn: 'এই পোস্ট বাদ যায়নি।',
  },
  AiImportSettingsRetrieved: {
    en: 'AI import settings retrieved.',
    bn: 'AI ইমপোর্টের সেটিংস পাওয়া গেছে।',
  },
  AiImportSettingsSaved: {
    en: 'AI import settings saved.',
    bn: 'AI ইমপোর্টের সেটিংস সেভ হয়েছে।',
  },
  AiImportReportRetrieved: {
    en: 'AI import spend retrieved.',
    bn: 'AI ইমপোর্টের খরচ পাওয়া গেছে।',
  },
  ShopRetrieved: {
    en: 'Shop retrieved.',
    bn: 'শপের তথ্য পাওয়া গেছে।',
  },
  CatalogueVersionRetrieved: {
    en: 'Catalogue version retrieved.',
    bn: 'ক্যাটালগ ভার্সন পাওয়া গেছে।',
  },
  SupplierUpdated: {
    en: 'Supplier saved.',
    bn: 'সাপ্লায়ার সেভ হয়েছে।',
  },
  PurchaseOrdersRetrieved: {
    en: 'Purchases retrieved.',
    bn: 'পারচেজগুলো পাওয়া গেছে।',
  },
  PurchaseOrderRetrieved: {
    en: 'Purchase retrieved.',
    bn: 'পারচেজ পাওয়া গেছে।',
  },
  PurchaseOrderCreated: {
    en: 'Purchase saved as a draft.',
    bn: 'পারচেজ ড্রাফট হিসেবে সেভ হয়েছে।',
  },
  PurchaseOrderUpdated: {
    en: 'Purchase saved.',
    bn: 'পারচেজ সেভ হয়েছে।',
  },
  PurchaseOrderPlaced: {
    en: 'Purchase placed with the supplier.',
    bn: 'পারচেজ সাপ্লায়ারকে দেওয়া হয়েছে।',
  },
  PurchaseOrderCancelled: {
    en: 'Purchase cancelled.',
    bn: 'পারচেজ ক্যানসেল করা হয়েছে।',
  },
  PurchaseOrderDeleted: {
    en: 'Draft deleted.',
    bn: 'ড্রাফট ডিলিট করা হয়েছে।',
  },
  PurchaseReceived: {
    en: 'Delivery received.',
    bn: 'ডেলিভারি রিসিভ করা হয়েছে।',
  },
  PurchaseClosedShort: {
    en: 'Purchase closed; the rest will not come.',
    bn: 'পারচেজ ক্লোজ করা হয়েছে; বাকিটা আর আসবে না।',
  },
  PurchaseHistoryRetrieved: {
    en: 'Purchase history retrieved.',
    bn: 'পারচেজ হিস্টরি পাওয়া গেছে।',
  },
  InventoryFiguresRetrieved: {
    en: 'Inventory report retrieved.',
    bn: 'ইনভেন্টরি রিপোর্ট পাওয়া গেছে।',
  },
  SalesRetrieved: {
    en: 'Sales retrieved.',
    bn: 'সেলস পাওয়া গেছে।',
  },
  BestSellersRetrieved: {
    en: 'Best sellers retrieved.',
    bn: 'বেস্ট সেলার পাওয়া গেছে।',
  },
  PeriodTooLong: {
    en: (p) => `Choose a period of at most ${String(p.days)} days.`,
    bn: (p) => `সর্বোচ্চ ${String(p.days)} দিনের সময় বেছে নিন।`,
  },

  // --- Media (Phase 3 Slice 6) ---
  MediaNotFound: {
    en: 'This photo or video was not found.',
    bn: 'ছবি বা ভিডিওটি পাওয়া যায়নি।',
  },
  ImageTooLarge: {
    en: (p) => `An image can be up to ${String(p.mb)} MB.`,
    bn: (p) => `ছবি সর্বোচ্চ ${String(p.mb)} MB হতে পারে।`,
  },
  VideoTooLarge: {
    en: (p) => `A video can be up to ${String(p.mb)} MB.`,
    bn: (p) => `ভিডিও সর্বোচ্চ ${String(p.mb)} MB হতে পারে।`,
  },
  StorageLimitReached: {
    en: (p) =>
      `Your plan includes ${String(p.mb)} MB of storage, and this file would go over it. Delete photos you no longer use, or upgrade.`,
    bn: (p) =>
      `আপনার প্ল্যানে ${String(p.mb)} MB স্টোরেজ আছে, এই ফাইলে তা ছাড়িয়ে যাবে। অপ্রয়োজনীয় ছবি ডিলিট করুন বা আপগ্রেড করুন।`,
  },
  StorageUnavailable: {
    en: 'Photo storage is not reachable right now. Please try again in a minute.',
    bn: 'এই মুহূর্তে ছবির স্টোরেজে পৌঁছানো যাচ্ছে না। এক মিনিট পরে আবার ট্রাই করুন।',
  },
  MediaNotAttachable: {
    en: 'Choose a photo that has finished uploading.',
    bn: 'আপলোড শেষ হয়েছে এমন একটি ছবি বেছে নিন।',
  },
  UploadStarted: { en: 'Upload started.', bn: 'আপলোড শুরু হয়েছে।' },
  UploadFinished: {
    en: 'Upload received; the photo is being prepared.',
    bn: 'আপলোড পাওয়া গেছে; ছবিটি রেডি করা হচ্ছে।',
  },
  MediaListed: { en: 'Media retrieved.', bn: 'মিডিয়া পাওয়া গেছে।' },
  MediaRetrieved: { en: 'Media item retrieved.', bn: 'মিডিয়া আইটেম পাওয়া গেছে।' },
  StorageUsageRetrieved: {
    en: 'Storage use retrieved.',
    bn: 'স্টোরেজের ব্যবহার পাওয়া গেছে।',
  },
  UsageRetrieved: { en: 'Usage retrieved.', bn: 'ব্যবহার পাওয়া গেছে।' },
  MediaDeleted: { en: 'Deleted from your media.', bn: 'মিডিয়া থেকে ডিলিট করা হয়েছে।' },
  ProductImagesSaved: { en: 'Product photos saved.', bn: 'প্রোডাক্টের ছবি সেভ হয়েছে।' },
  ShopLogoSaved: { en: 'Logo saved.', bn: 'লোগো সেভ হয়েছে।' },
  ProductVideoSaved: { en: 'Product video saved.', bn: 'প্রোডাক্টের ভিডিও সেভ হয়েছে।' },
  BrandRetrieved: { en: 'Brand identity loaded.', bn: 'ব্র্যান্ড আইডেন্টিটি লোড হয়েছে।' },
  BrandSaved: { en: 'Brand identity saved.', bn: 'ব্র্যান্ড আইডেন্টিটি সেভ হয়েছে।' },
  BrandNeedsAddon: {
    en: 'Buy the brand identity add-on to switch your brand on.',
    bn: 'ব্র্যান্ড চালু করতে ব্র্যান্ড আইডেন্টিটি অ্যাড-অন কিনুন।',
  },
  BrandContrastLow: {
    en: (p) =>
      `Not enough contrast: ${String(p.ratio)}:1, and ${String(p.needs)}:1 is needed. Try ${String(p.suggestion)}.`,
    bn: (p) =>
      `কনট্রাস্ট কম: ${String(p.ratio)}:1, লাগবে ${String(p.needs)}:1। ${String(p.suggestion)} দিয়ে দেখুন।`,
  },
  BrandIconNotSquare: {
    en: (p) => `Choose a square image at least ${String(p.min)} px wide for the icon.`,
    bn: (p) => `আইকনের জন্য অন্তত ${String(p.min)} px-এর একটা চৌকো ছবি দিন।`,
  },
  ShopIconSaved: { en: 'Icon saved.', bn: 'আইকন সেভ হয়েছে।' },
  StorefrontDesignRetrieved: {
    en: 'Storefront design loaded.',
    bn: 'স্টোরফ্রন্টের ডিজাইন লোড হয়েছে।',
  },
  StorefrontDraftSaved: {
    en: 'Draft saved. Publish it when you are ready.',
    bn: 'ড্রাফট সেভ হয়েছে। তৈরি হলে পাবলিশ করুন।',
  },
  StorefrontDraftDiscarded: {
    en: 'Your changes are discarded.',
    bn: 'আপনার পরিবর্তনগুলো বাদ দেওয়া হয়েছে।',
  },
  StorefrontPublished: {
    en: 'Published. Shoppers see it within a minute.',
    bn: 'পাবলিশ হয়েছে। এক মিনিটের মধ্যে ক্রেতারা দেখতে পাবেন।',
  },
  StorefrontWentBack: {
    en: 'The previous design is live again.',
    bn: 'আগের ডিজাইন আবার চালু হয়েছে।',
  },
  StorefrontPreviewLinkMade: { en: 'Preview ready.', bn: 'প্রিভিউ তৈরি।' },
  StorefrontNothingToPublish: {
    en: 'There are no changes to publish.',
    bn: 'পাবলিশ করার মতো কোনো পরিবর্তন নেই।',
  },
  StorefrontNothingToGoBackTo: {
    en: 'There is no previous design to go back to.',
    bn: 'ফিরে যাওয়ার মতো আগের কোনো ডিজাইন নেই।',
  },
  StorefrontPreviewEnded: {
    en: 'This preview link has ended. Open the preview again from the editor.',
    bn: 'এই প্রিভিউ লিংকের মেয়াদ শেষ। এডিটর থেকে আবার প্রিভিউ খুলুন।',
  },
  SamplePreviewLinkMade: { en: 'Preview ready.', bn: 'প্রিভিউ তৈরি।' },
  HandOffLinkMade: { en: 'Link ready.', bn: 'লিংক তৈরি।' },
  SamplePreviewOpened: { en: 'Preview opened.', bn: 'প্রিভিউ খুলেছে।' },
  SamplePreviewRead: { en: 'Preview read.', bn: 'প্রিভিউ পাওয়া গেছে।' },
  SamplePreviewEnded: {
    en: 'This preview has ended. Open your shop again from the dashboard.',
    bn: 'এই প্রিভিউর মেয়াদ শেষ। ড্যাশবোর্ড থেকে আবার শপটা দেখুন।',
  },
  SampleProductsRemoved: {
    en: 'The sample products are removed.',
    bn: 'স্যাম্পল প্রোডাক্ট সরানো হয়েছে।',
  },
  StorefrontPhotoTooNarrow: {
    en: (p) => `Choose a photo at least ${String(p.min)} px wide, so it stays sharp on a computer.`,
    bn: (p) => `অন্তত ${String(p.min)} px চওড়া ছবি দিন, যাতে কম্পিউটারেও ঝাপসা না দেখায়।`,
  },
  StorefrontCategoryNotFound: {
    en: 'That category was not found. Choose another.',
    bn: 'ক্যাটাগরিটি পাওয়া যায়নি। অন্য একটি বেছে নিন।',
  },
  StorefrontProductNotFound: {
    en: 'That product was not found. Choose another.',
    bn: 'প্রোডাক্টটি পাওয়া যায়নি। অন্য একটি বেছে নিন।',
  },
  StorefrontCardsRetrieved: { en: 'Product order loaded.', bn: 'প্রোডাক্টের ক্রম লোড হয়েছে।' },
  StorefrontOrderSaved: {
    en: 'Order saved. Shoppers see it within a minute.',
    bn: 'ক্রম সেভ হয়েছে। এক মিনিটের মধ্যে ক্রেতারা দেখতে পাবেন।',
  },
  StorefrontDesignCardsSaved: { en: 'Saved.', bn: 'সেভ হয়েছে।' },
  StorefrontCardsChanged: {
    en: 'Your products changed meanwhile. Open the product order again and move the cards once more.',
    bn: 'এর মধ্যে প্রোডাক্ট বদলেছে। প্রোডাক্টের ক্রম আবার খুলে কার্ডগুলো আরেকবার সাজান।',
  },
  OffersRetrieved: { en: 'Offers loaded.', bn: 'অফার লোড হয়েছে।' },
  OfferRetrieved: { en: 'Offer loaded.', bn: 'অফার লোড হয়েছে।' },
  OfferPreviewed: { en: 'Prices worked out.', bn: 'দাম হিসাব করা হয়েছে।' },
  OfferSaved: { en: 'Offer saved.', bn: 'অফার সেভ হয়েছে।' },
  OfferStarted: {
    en: 'Offer started. Shoppers see the new prices within a minute.',
    bn: 'অফার শুরু হয়েছে। এক মিনিটের মধ্যে ক্রেতারা নতুন দাম দেখতে পাবেন।',
  },
  OfferEnded: {
    en: 'Offer ended. The old prices are back.',
    bn: 'অফার শেষ হয়েছে। আগের দাম ফিরে এসেছে।',
  },
  OfferCopied: {
    en: 'A copy is ready. Start it when you want.',
    bn: 'একটা কপি রেডি। যখন চান শুরু করুন।',
  },
  OfferDeleted: { en: 'Offer deleted.', bn: 'অফার ডিলিট হয়েছে।' },
  OfferNotFound: { en: 'That offer was not found.', bn: 'অফারটি পাওয়া যায়নি।' },
  OfferNotRunning: { en: 'This offer is not running.', bn: 'এই অফারটি এখন চলছে না।' },
  OfferAlreadyStarted: {
    en: 'This offer has already started.',
    bn: 'এই অফারটি আগেই শুরু হয়েছে।',
  },
  OfferEndedCannotChange: {
    en: 'An ended offer cannot change. Run it again instead.',
    bn: 'শেষ হওয়া অফার বদলানো যায় না। আবার চালু করুন।',
  },
  OfferRunningCannotDelete: {
    en: 'End the offer before deleting it.',
    bn: 'ডিলিট করার আগে অফারটি শেষ করুন।',
  },
  OfferHasNoProducts: {
    en: 'This offer has no products left. Pick some first.',
    bn: 'এই অফারে আর কোনো প্রোডাক্ট নেই। আগে প্রোডাক্ট সিলেক্ট করুন।',
  },
  OfferItemsChanged: {
    en: 'Some of these products or designs are no longer in your shop. Pick them again.',
    bn: 'এর মধ্যে কিছু প্রোডাক্ট বা ডিজাইন আর শপে নেই। আবার সিলেক্ট করুন।',
  },
  OfferItemHeld: {
    en: (p) =>
      `${String(p.product)} is already in ${String(p.offer)}. Take it out of that offer first.`,
    bn: (p) => `${String(p.product)} আগে থেকেই ${String(p.offer)}-এ আছে। আগে ওই অফার থেকে সরান।`,
  },
  OfferCutTooBig: {
    en: (p) =>
      `${String(p.products)} cost less than that, so they cannot take that much off. Take them out or lower the amount.`,
    bn: (p) =>
      `${String(p.products)}-এর দাম এর চেয়ে কম, তাই এত ছাড় হয় না। ওদের সরান বা ছাড় কমান।`,
  },
  ProductPriceInOffer: {
    en: (p) =>
      `This price is locked while ${String(p.offer)} runs. End the offer, or take the product out of it, to change it.`,
    bn: (p) =>
      `${String(p.offer)} চলার সময় এই দাম লক থাকে। বদলাতে অফারটি শেষ করুন বা প্রোডাক্টটি অফার থেকে সরান।`,
  },
  RegularPriceBelowPrice: {
    en: (p) => `The regular price is at least the price (${String(p.min)}).`,
    bn: (p) => `আগের দাম অন্তত প্রাইসের সমান হতে হবে (${String(p.min)})।`,
  },
  OfferEndInPast: {
    en: 'Set an end after the start, and not in the past.',
    bn: 'শেষের সময় শুরুর পরে দিন।',
  },
  OfferKindFixed: {
    en: 'A price offer and a free delivery offer are made apart; make a new offer for the other kind.',
    bn: 'দামের অফার আর ফ্রি ডেলিভারি অফার আলাদা। অন্যটার জন্য নতুন অফার বানান।',
  },
  OfferStartFixed: {
    en: 'The offer has started, so its start can no longer change.',
    bn: 'অফার শুরু হয়ে গেছে, তাই শুরুর সময় আর বদলানো যায় না।',
  },
  QuantityRuleAbovePrice: {
    en: (p) => `The cut can't be more than the pieces it needs cost (${String(p.max)}).`,
    bn: (p) => `ছাড় এর চেয়ে বেশি হতে পারে না (${String(p.max)})।`,
  },
  OrderNotFound: {
    en: 'That order was not found.',
    bn: 'অর্ডারটি পাওয়া যায়নি।',
  },
  IncompleteOrderNotFound: {
    en: 'That incomplete order was not found.',
    bn: 'অসম্পূর্ণ অর্ডারটি পাওয়া যায়নি।',
  },
  IncompleteOrdersListed: {
    en: 'Incomplete orders retrieved.',
    bn: 'অসম্পূর্ণ অর্ডারগুলো পাওয়া গেছে।',
  },
  IncompleteOrderRetrieved: {
    en: 'Incomplete order retrieved.',
    bn: 'অসম্পূর্ণ অর্ডার পাওয়া গেছে।',
  },
  IncompleteOrderDismissed: {
    en: 'Incomplete order dismissed.',
    bn: 'অসম্পূর্ণ অর্ডার বাদ দেওয়া হয়েছে।',
  },
  OrderLocked: {
    en: 'Open this order first: show its phone, then confirm it.',
    bn: 'আগে অর্ডারটি খুলুন: নম্বর দেখুন, তারপর কনফার্ম করুন।',
  },
  OrderPhoneShown: {
    en: "The customer's phone is shown.",
    bn: 'কাস্টমারের নম্বর দেখা যাচ্ছে।',
  },
  StorefrontPaused: {
    en: 'This shop is coming back soon.',
    bn: 'শপটি শিগগিরই আবার চালু হচ্ছে।',
  },
  ApiCapReached: {
    en: "This shop's API spending limit for the month is reached.",
    bn: 'এই শপের এ মাসের API খরচের লিমিট শেষ।',
  },
  ApiCapSaved: {
    en: 'API spending limit saved.',
    bn: 'API খরচের লিমিট সেভ হয়েছে।',
  },
  PacksNotOnPayAsYouGo: {
    en: 'On pay-as-you-go, requests past the free allowance are charged per 1,000, so request packs are not sold.',
    bn: 'পে-অ্যাজ-ইউ-গো-তে ফ্রি রিকোয়েস্টের পর প্রতি ১,০০০-এ চার্জ হয়, তাই রিকোয়েস্ট প্যাক কেনা যায় না।',
  },
  OrderIsCancelled: {
    en: 'This order is cancelled, so it can no longer be changed.',
    bn: 'এই অর্ডারটি ক্যানসেল করা হয়েছে, তাই আর বদলানো যাবে না।',
  },
  OrderHasShipped: {
    en: 'This order has shipped, so its details and items can no longer be changed.',
    bn: 'এই অর্ডারটি শিপ হয়ে গেছে, তাই এর তথ্য বা আইটেম আর বদলানো যাবে না।',
  },
  OrderShippedReturnInstead: {
    en: 'This order has shipped, so it cannot be cancelled. Record a return instead.',
    bn: 'এই অর্ডারটি শিপ হয়ে গেছে, তাই ক্যানসেল করা যাবে না। এর বদলে রিটার্ন নিন।',
  },
  OrderCannotBeDeleted: {
    en: 'This order has shipped or been paid, so it cannot be deleted. Cancel it or record a return instead.',
    bn: 'এই অর্ডারটি শিপ বা পেমেন্ট হয়ে গেছে, তাই ডিলিট করা যাবে না। এর বদলে ক্যানসেল করুন বা রিটার্ন নিন।',
  },
  OrderItemNotFound: {
    en: 'That item is not on this order.',
    bn: 'এই আইটেমটি এই অর্ডারে নেই।',
  },
  OrderItemChanged: {
    en: 'An item already on the order keeps its product and option. Remove it and add the new one instead.',
    bn: 'অর্ডারে থাকা আইটেমের প্রোডাক্ট বা অপশন বদলানো যায় না। এটি সরিয়ে নতুনটি যোগ করুন।',
  },
  NotAskedWhenOrdering: {
    en: 'This product does not ask for this when ordering.',
    bn: 'অর্ডারের সময় এই প্রোডাক্টে এটা জানতে চাওয়া হয় না।',
  },
  CallBackInPast: {
    en: 'Choose a time later than now.',
    bn: 'এখনকার পরের একটা সময় বেছে নিন।',
  },
  IdempotencyKeyRequired: {
    en: 'Send an Idempotency-Key header with this request, so sending it again never makes it twice.',
    bn: 'এই রিকোয়েস্টের সাথে একটি Idempotency-Key হেডার পাঠান, যাতে আবার পাঠালেও দুবার তৈরি না হয়।',
  },
  VariantSplitFixed: {
    en: 'This product has orders, so the attributes that make its options can no longer change. Create a new product instead.',
    bn: 'এই প্রোডাক্টে অর্ডার আছে, তাই এর অপশন তৈরির অ্যাট্রিবিউট আর বদলানো যাবে না। এর বদলে নতুন প্রোডাক্ট তৈরি করুন।',
  },
  OrderCreated: {
    en: 'Order created.',
    bn: 'অর্ডার তৈরি হয়েছে।',
  },
  ComboPriced: {
    en: 'Combo priced.',
    bn: 'কম্বোর দাম হিসাব হয়েছে।',
  },
  OrderPriced: {
    en: 'Order priced.',
    bn: 'অর্ডারের দাম হিসাব হয়েছে।',
  },
  OrderSerialsRetrieved: {
    en: 'Serials retrieved.',
    bn: 'সিরিয়াল পাওয়া গেছে।',
  },
  CouriersRetrieved: {
    en: 'Couriers retrieved.',
    bn: 'কুরিয়ার পাওয়া গেছে।',
  },
  OrdersRetrieved: {
    en: 'Orders retrieved.',
    bn: 'অর্ডারগুলো পাওয়া গেছে।',
  },
  OrderRetrieved: {
    en: 'Order retrieved.',
    bn: 'অর্ডার পাওয়া গেছে।',
  },
  OrderUpdated: {
    en: 'Order updated.',
    bn: 'অর্ডার আপডেট হয়েছে।',
  },
  OrderCallSaved: {
    en: 'Call saved.',
    bn: 'কল সেভ হয়েছে।',
  },
  OrderCancelled: {
    en: 'Order cancelled.',
    bn: 'অর্ডার ক্যানসেল হয়েছে।',
  },
  OrderStatusSet: {
    en: 'Order status updated.',
    bn: 'অর্ডারের স্ট্যাটাস আপডেট হয়েছে।',
  },
  OrderDeleted: {
    en: 'Order deleted.',
    bn: 'অর্ডার ডিলিট হয়েছে।',
  },
  ApiKeyManagedByLytro: {
    en: 'Lytro keeps this key for your storefront, so it cannot be changed or revoked.',
    bn: 'এই কী Lytro আপনার স্টোরফ্রন্টের জন্য রাখে, তাই এটা বদলানো বা ক্যানসেল করা যায় না।',
  },
  DeliveryEstimated: {
    en: 'Delivery charge worked out.',
    bn: 'ডেলিভারি চার্জ হিসাব হয়েছে।',
  },
  DomainRetrieved: { en: 'Domain loaded.', bn: 'ডোমেইন লোড হয়েছে।' },
  DomainAdded: {
    en: 'Domain added. Add its records where you bought it.',
    bn: 'ডোমেইন যোগ হয়েছে। ডোমেইন যেখান থেকে কিনেছেন, সেখানে রেকর্ডগুলো যোগ করুন।',
  },
  DomainChecked: { en: 'Domain checked.', bn: 'ডোমেইন চেক করা হয়েছে।' },
  DomainRemoved: { en: 'Domain removed.', bn: 'ডোমেইন সরানো হয়েছে।' },
  DomainNeedsPlan: {
    en: 'Growth and Pro plans include your own domain.',
    bn: 'Growth আর Pro প্ল্যানে নিজের ডোমেইন থাকে।',
  },
  DomainFormat: { en: 'Enter a domain like megh.com.', bn: 'megh.com-এর মতো একটা ডোমেইন লিখুন।' },
  DomainIsLytro: {
    en: 'This is a Lytro address. Enter a domain you bought.',
    bn: 'এটা Lytro-র ঠিকানা। আপনার কেনা ডোমেইন লিখুন।',
  },
  DomainTaken: {
    en: 'This domain is active on another shop.',
    bn: 'এই ডোমেইন আরেকটা শপে চালু আছে।',
  },
  DomainAlreadySet: {
    en: 'Your shop already has a domain. Remove it to add another.',
    bn: 'আপনার শপে আগে থেকেই একটা ডোমেইন আছে। আরেকটা যোগ করতে আগেরটা সরিয়ে দিন।',
  },
  DomainNotSet: { en: 'Your shop has no domain yet.', bn: 'আপনার শপে এখনো কোনো ডোমেইন নেই।' },
  TooManyOrders: {
    en: 'Too many orders in a short time. Wait a minute and try again.',
    bn: 'অল্প সময়ে অনেক অর্ডার এসেছে। এক মিনিট পর আবার ট্রাই করুন।',
  },
  ProductNotOnSale: {
    en: (p) => `"${String(p.product)}" is not on sale right now.`,
    bn: (p) => `"${String(p.product)}" এখন বিক্রি হচ্ছে না।`,
  },
  ShopDoesNotDeliverHere: {
    en: 'This shop does not deliver to this area.',
    bn: 'এই শপ এই এরিয়াতে ডেলিভারি দেয় না।',
  },
  ProductNotDeliveredHere: {
    en: (p) => `"${String(p.product)}" cannot be delivered to this area.`,
    bn: (p) => `"${String(p.product)}" এই এরিয়াতে ডেলিভারি হয় না।`,
  },
  OrderTracked: {
    en: 'Order found.',
    bn: 'অর্ডার পাওয়া গেছে।',
  },
  OrderNotShipped: {
    en: 'This order has not shipped yet.',
    bn: 'এই অর্ডার এখনো শিপ হয়নি।',
  },
  OrderAlreadySent: {
    en: 'This order has already left the shop.',
    bn: 'এই অর্ডার আগেই শপ থেকে চলে গেছে।',
  },
  OrderOnHoldNotSent: {
    en: 'This order is on hold or in review. Clear that first, then send it.',
    bn: 'এই অর্ডার হোল্ডে বা রিভিউতে আছে। আগে সেটা সরান, তারপর পাঠান।',
  },
  HandOverInstead: {
    en: 'A takeaway or dine-in order is handed over, not shipped.',
    bn: 'টেকঅ্যাওয়ে বা ডাইন-ইন অর্ডার শিপ হয় না, হ্যান্ড ওভার করা হয়।',
  },
  ShipInstead: {
    en: 'A delivery order is shipped with a courier, not handed over.',
    bn: 'ডেলিভারি অর্ডার হ্যান্ড ওভার হয় না, কুরিয়ারে শিপ করা হয়।',
  },
  MoreReturnedThanShipped: {
    en: (p) => `More "${String(p.product)}" would come back than was shipped.`,
    bn: (p) => `যত "${String(p.product)}" শিপ হয়েছিল, তার চেয়ে বেশি ফেরত দেখানো হচ্ছে।`,
  },
  OrdersHandlingReached: {
    en: (p) =>
      `Your plan handles ${String(p.limit)} orders this period, and that is used up. Upgrade, or wait for the next period.`,
    bn: (p) =>
      `আপনার প্ল্যানে এই মেয়াদে ${String(p.limit)}টা অর্ডার হ্যান্ডেল করা যায়, সেটা শেষ। আপগ্রেড করুন, অথবা পরের মেয়াদের অপেক্ষা করুন।`,
  },
  OrdersDailyHandlingReached: {
    en: (p) =>
      `Your plan handles ${String(p.limit)} orders a day, and today's are used up. More can be sent tomorrow.`,
    bn: (p) =>
      `আপনার প্ল্যানে দিনে ${String(p.limit)}টা অর্ডার হ্যান্ডেল করা যায়, আজকেরগুলো শেষ। কাল আবার পাঠানো যাবে।`,
  },
  OrdersTotalHandlingReached: {
    en: (p) =>
      `The trial handles ${String(p.limit)} orders, and they are used up. Choose a plan to send more.`,
    bn: (p) =>
      `ট্রায়ালে ${String(p.limit)}টা অর্ডার হ্যান্ডেল করা যায়, সেগুলো শেষ। আরও পাঠাতে একটা প্ল্যান নিন।`,
  },
  OrderShipped: {
    en: 'Order marked shipped.',
    bn: 'অর্ডার শিপড মার্ক করা হয়েছে।',
  },
  OrderHandedOver: {
    en: 'Order handed over.',
    bn: 'অর্ডার হ্যান্ড ওভার করা হয়েছে।',
  },
  OrderDelivered: {
    en: 'Order marked delivered.',
    bn: 'অর্ডার ডেলিভারড মার্ক করা হয়েছে।',
  },
  OrderReturnRecorded: {
    en: 'Return recorded.',
    bn: 'রিটার্ন রেকর্ড করা হয়েছে।',
  },
  OrderNothingDue: {
    en: 'Nothing is due on this order.',
    bn: 'এই অর্ডারে কোনো ডিউ নেই।',
  },
  PaymentMoreThanDue: {
    en: (p) => `Only ৳${String(p.due)} is due on this order.`,
    bn: (p) => `এই অর্ডারে ডিউ মাত্র ৳${String(p.due)}।`,
  },
  OrderTotalBelowPaid: {
    en: (p) =>
      `৳${String(p.paid)} is already paid on this order, so its total can't go below that. Void a payment first.`,
    bn: (p) =>
      `এই অর্ডারে ইতিমধ্যে ৳${String(p.paid)} পেমেন্ট হয়েছে, তাই টোটাল এর নিচে নামানো যায় না। আগে একটি পেমেন্ট ভয়েড করুন।`,
  },
  OrderPaymentNotFound: {
    en: 'Payment not found.',
    bn: 'পেমেন্টটি পাওয়া যায়নি।',
  },
  PaymentAlreadyVoided: {
    en: 'This payment is already void.',
    bn: 'এই পেমেন্ট আগেই ভয়েড করা হয়েছে।',
  },
  CashOnDeliveryKept: {
    en: "Cash on delivery is collected when the order is delivered, so it can't be voided.",
    bn: 'অর্ডার ডেলিভারড হলে ক্যাশ অন ডেলিভারি কালেক্ট হয়, তাই এটি ভয়েড করা যায় না।',
  },
  AutoVerifiedPaymentKept: {
    en: "This payment was verified automatically, so it can't be voided. If you gave the money back, mark it refunded.",
    bn: 'এই পেমেন্ট নিজে থেকে ভেরিফাইড হয়েছে, তাই ভয়েড করা যায় না। টাকা ফেরত দিয়ে থাকলে রিফান্ড হিসেবে মার্ক করুন।',
  },
  OrderPaymentRecorded: {
    en: 'Payment recorded.',
    bn: 'পেমেন্ট রেকর্ড করা হয়েছে।',
  },
  OrderPaymentVoided: {
    en: 'Payment voided.',
    bn: 'পেমেন্ট ভয়েড করা হয়েছে।',
  },
  CustomersRetrieved: {
    en: 'Customers retrieved.',
    bn: 'কাস্টমারদের তালিকা পাওয়া গেছে।',
  },
  CustomerRetrieved: {
    en: 'Customer retrieved.',
    bn: 'কাস্টমারের তথ্য পাওয়া গেছে।',
  },
  CustomerNotFound: {
    en: 'Customer not found.',
    bn: 'কাস্টমার পাওয়া যায়নি।',
  },
  CustomerHasOpenOrders: {
    en: (p) =>
      Number(p.count) === 1
        ? "This customer has an order on its way. Once it's delivered, returned or cancelled, their details can be deleted."
        : `This customer has ${String(p.count)} orders on their way. Once they're delivered, returned or cancelled, their details can be deleted.`,
    bn: (p) =>
      `এই কাস্টমারের ${String(p.count)}টি অর্ডার এখনো চলছে। সেগুলো ডেলিভারড, রিটার্ন বা ক্যানসেল হলে তথ্য ডিলিট করা যাবে।`,
  },
  CustomerErased: {
    en: "The customer's details are deleted.",
    bn: 'কাস্টমারের তথ্য ডিলিট করা হয়েছে।',
  },
  ShopperAlreadyRegistered: {
    en: 'This phone already has an account here. Sign in with your password.',
    bn: 'এই ফোন নম্বরে এখানে আগেই অ্যাকাউন্ট আছে। পাসওয়ার্ড দিয়ে লগইন করুন।',
  },
  // SMS-06 (Slice 7.1, the owner's call 2026-11-06): said plainly, though it shows the phone belongs to a shop.
  ShopCannotPayForCode: {
    en: "Your shop's balance can't pay for this code. Sign in with your password or top up.",
    bn: 'শপের ব্যালেন্সে এই কোডের টাকা নেই। পাসওয়ার্ড দিয়ে লগইন করুন বা টপ-আপ করুন।',
  },
  ShopCannotSendCode: {
    en: "This shop can't send a sign-up code right now. Please try again later.",
    bn: 'এই শপ এখন সাইন আপ কোড পাঠাতে পারছে না। পরে আবার ট্রাই করুন।',
  },
  ShopperAccountNotFound: {
    en: 'This customer has no account with the shop.',
    bn: 'এই কাস্টমারের শপে কোনো অ্যাকাউন্ট নেই।',
  },
  ShopperAddressNotFound: {
    en: 'Address not found.',
    bn: 'অ্যাড্রেস পাওয়া যায়নি।',
  },
  TooManyAddresses: {
    en: (p) => `You can save up to ${String(p.max)} addresses. Delete one to add another.`,
    bn: (p) => `সর্বোচ্চ ${String(p.max)}টি অ্যাড্রেস সেভ করা যায়। নতুন যোগ করতে একটি ডিলিট করুন।`,
  },
  ShopperCodeSent: {
    en: 'Code sent.',
    bn: 'কোড পাঠানো হয়েছে।',
  },
  ShopperSignedUp: {
    en: 'Your account is ready.',
    bn: 'আপনার অ্যাকাউন্ট তৈরি হয়েছে।',
  },
  ShopperSignedIn: {
    en: 'Signed in.',
    bn: 'লগইন হয়েছে।',
  },
  ShopperSignedOut: {
    en: 'Signed out.',
    bn: 'লগআউট হয়েছে।',
  },
  ShopperRetrieved: {
    en: 'Account retrieved.',
    bn: 'অ্যাকাউন্টের তথ্য পাওয়া গেছে।',
  },
  ShopperUpdated: {
    en: 'Account updated.',
    bn: 'অ্যাকাউন্ট আপডেট হয়েছে।',
  },
  ShopperAddressesRetrieved: {
    en: 'Addresses retrieved.',
    bn: 'অ্যাড্রেসগুলো পাওয়া গেছে।',
  },
  ShopperAddressSaved: {
    en: 'Address saved.',
    bn: 'অ্যাড্রেস সেভ হয়েছে।',
  },
  ShopperAddressRemoved: {
    en: 'Address deleted.',
    bn: 'অ্যাড্রেস ডিলিট হয়েছে।',
  },
  ShopperPasswordSet: {
    en: "The customer's new password is set. Their sign-ins have ended.",
    bn: 'কাস্টমারের নতুন পাসওয়ার্ড সেট হয়েছে। তাদের সব লগইন শেষ হয়েছে।',
  },
  TooManyTaxClasses: {
    en: (p) => `A shop can name up to ${String(p.max)} tax classes.`,
    bn: (p) => `একটি শপ সর্বোচ্চ ${String(p.max)}টি ট্যাক্স ক্লাস রাখতে পারে।`,
  },
  TaxClassNotFound: {
    en: 'Tax class not found.',
    bn: 'ট্যাক্স ক্লাস পাওয়া যায়নি।',
  },
  TaxClassInUse: {
    en: (p) =>
      Number(p.count) === 1
        ? 'A product uses this tax class. Give it another class first.'
        : `${String(p.count)} products use this tax class. Give them another class first.`,
    bn: (p) =>
      `${String(p.count)}টি প্রোডাক্ট এই ট্যাক্স ক্লাস ব্যবহার করছে। আগে সেগুলোতে অন্য ক্লাস দিন।`,
  },
  TaxClassNameTaken: {
    en: 'The shop already has a tax class of this name.',
    bn: 'এই নামে শপে আগেই একটি ট্যাক্স ক্লাস আছে।',
  },
  TaxClassesRetrieved: {
    en: 'Tax classes retrieved.',
    bn: 'ট্যাক্স ক্লাসগুলো পাওয়া গেছে।',
  },
  TaxClassSaved: {
    en: 'Tax settings saved.',
    bn: 'ট্যাক্স সেটিংস সেভ হয়েছে।',
  },
  TaxClassDeleted: {
    en: 'Tax class deleted.',
    bn: 'ট্যাক্স ক্লাস ডিলিট হয়েছে।',
  },
  ComboTakesNoModifiers: {
    en: 'A combo takes no modifiers.',
    bn: 'কম্বোতে মডিফায়ার যোগ করা যায় না।',
  },
  ModifierGroupNotFound: {
    en: "This product doesn't have that modifier group.",
    bn: 'এই প্রোডাক্টে এই মডিফায়ার গ্রুপ নেই।',
  },
  ModifierOptionNotFound: {
    en: "That choice isn't one of this group's.",
    bn: 'এই চয়েসটি এই গ্রুপের নয়।',
  },
  ModifierChoiceCount: {
    en: (p) =>
      Number(p.min) === Number(p.max)
        ? `Choose ${String(p.min)} for "${String(p.group)}".`
        : `Choose ${String(p.min)} to ${String(p.max)} for "${String(p.group)}".`,
    bn: (p) =>
      Number(p.min) === Number(p.max)
        ? `"${String(p.group)}"-এ ${String(p.min)}টি বেছে নিন।`
        : `"${String(p.group)}"-এ ${String(p.min)} থেকে ${String(p.max)}টি বেছে নিন।`,
  },
  PriceBelowZero: {
    en: 'With these choices, the price would fall below zero.',
    bn: 'এই চয়েসগুলোতে দাম শূন্যের নিচে নেমে যায়।',
  },
  PaymentMethodsRetrieved: {
    en: 'Payment methods retrieved.',
    bn: 'পেমেন্ট মেথডের তথ্য পাওয়া গেছে।',
  },
  PaymentMethodSaved: {
    en: 'Payment method saved.',
    bn: 'পেমেন্ট মেথড সেভ হয়েছে।',
  },
  PaymentWayChosen: {
    en: 'How you take this payment method is saved.',
    bn: 'এই পেমেন্ট মেথডে কীভাবে টাকা নেবেন, তা সেভ হয়েছে।',
  },
  PaymentWayNotAvailable: {
    en: 'This payment method can’t be taken that way.',
    bn: 'এই পেমেন্ট মেথডে এভাবে টাকা নেওয়া যায় না।',
  },
  GatewayCredentialsSaved: {
    en: 'Gateway credentials saved.',
    bn: 'গেটওয়ের ক্রেডেনশিয়াল সেভ হয়েছে।',
  },
  GatewayCredentialsRemoved: {
    en: 'Gateway credentials removed.',
    bn: 'গেটওয়ের ক্রেডেনশিয়াল মুছে ফেলা হয়েছে।',
  },
  // SMS-02 to SMS-19 (Slice 7.2): a shop's SMS settings, report and log.
  SmsSettingsRead: { en: 'SMS settings.', bn: 'SMS সেটিংস।' },
  SmsSettingsSaved: { en: 'SMS settings saved.', bn: 'SMS সেটিংস সেভ হয়েছে।' },
  SmsTemplateReset: {
    en: 'The message is back to its default wording.',
    bn: 'মেসেজটি আগের ডিফল্ট লেখায় ফিরেছে।',
  },
  SmsReportRead: { en: 'SMS report.', bn: 'SMS রিপোর্ট।' },
  SmsLogListed: { en: 'SMS sent and refused, listed.', bn: 'পাঠানো ও আটকানো SMS-এর তালিকা।' },
  EmailWebhookNotVerified: {
    en: 'This message could not be verified.',
    bn: 'এই মেসেজটি ভেরিফাই করা যায়নি।',
  },
  LanguageSaved: { en: 'Language saved.', bn: 'ভাষা সেভ হয়েছে।' },
  NotificationsListed: { en: 'Notifications listed.', bn: 'নোটিফিকেশনের তালিকা।' },
  NotificationsMarkedRead: { en: 'Marked as read.', bn: 'পড়া হয়েছে হিসেবে মার্ক করা হয়েছে।' },
  NotificationPreferencesRead: { en: 'Notification settings.', bn: 'নোটিফিকেশন সেটিংস।' },
  NotificationPreferencesSaved: {
    en: 'Notification settings saved.',
    bn: 'নোটিফিকেশন সেটিংস সেভ হয়েছে।',
  },
  PushKeyRead: { en: 'Push key.', bn: 'পুশ কী।' },
  PushSubscribed: {
    en: 'Notifications will come to this device.',
    bn: 'এই ডিভাইসে নোটিফিকেশন আসবে।',
  },
  PushUnsubscribed: {
    en: 'Notifications will no longer come to this device.',
    bn: 'এই ডিভাইসে আর নোটিফিকেশন আসবে না।',
  },
  PushTestSent: { en: 'Test sent.', bn: 'টেস্ট পাঠানো হয়েছে।' },
  NoticesListed: { en: 'Notices listed.', bn: 'নোটিশের তালিকা।' },
  NoticeSummaryRead: { en: 'Notice summary.', bn: 'নোটিশের সামারি।' },
  NoticeShown: { en: 'Notice.', bn: 'নোটিশ।' },
  NoticeMarkedRead: { en: 'Marked as read.', bn: 'পড়া হয়েছে হিসেবে মার্ক করা হয়েছে।' },
  NoticeDismissed: { en: 'Closed.', bn: 'বন্ধ করা হয়েছে।' },
  NoticeAcknowledged: {
    en: 'Noted that you understand.',
    bn: 'আপনি বুঝেছেন বলে রাখা হয়েছে।',
  },
  NoticeCreated: { en: 'Notice saved.', bn: 'নোটিশ সেভ হয়েছে।' },
  NoticeSaved: { en: 'Changes saved.', bn: 'বদল সেভ হয়েছে।' },
  NoticeWithdrawn: {
    en: 'Notice withdrawn. Shops no longer see it.',
    bn: 'নোটিশ তুলে নেওয়া হয়েছে। শপগুলো আর এটি দেখবে না।',
  },
  NoticeAcknowledgmentsListed: { en: 'Acknowledgments listed.', bn: 'কারা বুঝেছেন তার তালিকা।' },
  NoticeTemplateFilled: {
    en: 'Template filled in. Check it before saving.',
    bn: 'টেমপ্লেট পূরণ হয়েছে। সেভ করার আগে দেখে নিন।',
  },
  NoticeReachCounted: { en: 'Shops counted.', bn: 'শপ গোনা হয়েছে।' },
  NoticeNotFound: { en: 'This notice is not available.', bn: 'এই নোটিশটি পাওয়া যাচ্ছে না।' },
  NoticeNeedsNoAcknowledgment: {
    en: 'This notice does not ask for "I understand".',
    bn: 'এই নোটিশে "বুঝেছি" চাপার দরকার নেই।',
  },
  NoticeWithdrawnAlready: {
    en: 'This notice was withdrawn and can no longer change.',
    bn: 'এই নোটিশটি তুলে নেওয়া হয়েছে, আর বদলানো যাবে না।',
  },
  NoticePublishTimeFixed: {
    en: 'A notice already published keeps its publish time.',
    bn: 'পাবলিশ হয়ে যাওয়া নোটিশের পাবলিশের সময় বদলানো যায় না।',
  },
  NoticePlanNotFound: { en: 'One of these plans does not exist.', bn: 'এই প্ল্যানগুলোর একটি নেই।' },
  NoticeShopNotFound: { en: 'This shop does not exist.', bn: 'এই শপটি নেই।' },
  RateChangeNotFound: { en: 'This rate change does not exist.', bn: 'এই রেট বদলটি নেই।' },
  CourierAdaptersListed: { en: 'Couriers listed.', bn: 'কুরিয়ারের তালিকা।' },
  CourierConnectionsListed: {
    en: 'Connected couriers listed.',
    bn: 'কানেক্ট করা কুরিয়ারের তালিকা।',
  },
  CourierConnected: { en: 'Courier connected.', bn: 'কুরিয়ার কানেক্ট হয়েছে।' },
  CourierDisconnected: { en: 'Courier disconnected.', bn: 'কুরিয়ার ডিসকানেক্ট হয়েছে।' },
  CourierDefaultChanged: { en: 'Default courier changed.', bn: 'ডিফল্ট কুরিয়ার বদলানো হয়েছে।' },
  CourierCredentialUsesListed: {
    en: 'Courier credential uses listed.',
    bn: 'কুরিয়ার ক্রেডেনশিয়াল ব্যবহারের তালিকা।',
  },
  CourierNotAvailable: {
    en: 'That courier isn’t available.',
    bn: 'এই কুরিয়ারটি এখন পাওয়া যাচ্ছে না।',
  },
  CourierNotConnected: {
    en: 'That courier isn’t connected to this shop.',
    bn: 'এই কুরিয়ারটি আপনার শপে কানেক্ট করা নেই।',
  },
  NoDefaultCourier: {
    en: 'Connect a courier first, or choose one for this order.',
    bn: 'আগে একটি কুরিয়ার কানেক্ট করুন, অথবা এই অর্ডারের জন্য একটি বেছে নিন।',
  },
  CourierRefusedKeys: {
    en: (p) =>
      `${String(p['courier'])} didn’t accept these keys, and nothing was saved. It said: ${String(p['message'])}`,
    bn: (p) =>
      `${String(p['courier'])} এই কী গ্রহণ করেনি, তাই কিছুই সেভ হয়নি। তারা জানিয়েছে: ${String(p['message'])}`,
  },
  CourierRefusedKeysNoReason: {
    en: (p) => `${String(p['courier'])} didn’t accept these keys, and nothing was saved.`,
    bn: (p) => `${String(p['courier'])} এই কী গ্রহণ করেনি, তাই কিছুই সেভ হয়নি।`,
  },
  CourierNotAnswering: {
    en: (p) =>
      `${String(p['courier'])} isn’t answering right now. Nothing was sent, so try again in a minute.`,
    bn: (p) =>
      `${String(p['courier'])} এখন সাড়া দিচ্ছে না। কিছুই পাঠানো হয়নি, এক মিনিট পরে আবার চেষ্টা করুন।`,
  },
  CourierConnectTooManyTries: {
    en: 'Too many tries with keys the courier refused. Check them in its panel, then try again in five minutes.',
    bn: 'কুরিয়ার বারবার কী গ্রহণ করেনি। তাদের প্যানেলে কী চেক করে পাঁচ মিনিট পরে আবার চেষ্টা করুন।',
  },
  CourierCallsPerMinute: {
    en: 'Too many bookings in a minute. Wait a moment and try again.',
    bn: 'এক মিনিটে অনেক বেশি বুকিং হয়ে গেছে। একটু অপেক্ষা করে আবার চেষ্টা করুন।',
  },
  CourierRefused: {
    en: (p) =>
      `${String(p['courier'])} refused this, and the order is unchanged. It said: ${String(p['message'])}`,
    bn: (p) =>
      `${String(p['courier'])} এটি নেয়নি, অর্ডারে কোনো পরিবর্তন হয়নি। তারা জানিয়েছে: ${String(p['message'])}`,
  },
  CourierRefusedNoReason: {
    en: (p) =>
      `${String(p['courier'])} refused this, and the order is unchanged. It gave no reason, so check its panel.`,
    bn: (p) =>
      `${String(p['courier'])} এটি নেয়নি, অর্ডারে কোনো পরিবর্তন হয়নি। কারণ জানায়নি, তাদের প্যানেলে দেখুন।`,
  },
  CourierAnswerLost: {
    en: (p) =>
      `${String(p['courier'])} didn’t answer in time, so this parcel may or may not exist. Don’t book it again yet: check the order in a few minutes, or look in the courier’s panel.`,
    bn: (p) =>
      `${String(p['courier'])} সময়মতো উত্তর দেয়নি, তাই পার্সেলটি বুক হয়েছে কিনা নিশ্চিত নয়। এখনই আবার বুক করবেন না: কয়েক মিনিট পরে অর্ডারটি দেখুন, অথবা কুরিয়ারের প্যানেলে চেক করুন।`,
  },
  CourierNeedsRecipient: {
    en: (p) =>
      `${String(p['courier'])} needs the customer’s name, phone and address, and this order doesn’t have them all.`,
    bn: (p) =>
      `${String(p['courier'])}-এর জন্য কাস্টমারের নাম, ফোন ও ঠিকানা লাগবে, এই অর্ডারে সবগুলো নেই।`,
  },
  CourierNameTooLong: {
    en: (p) =>
      `${String(p['courier'])} takes a name of up to ${String(p['limit'])} characters. Shorten it on the order, or choose another courier.`,
    bn: (p) =>
      `${String(p['courier'])} সর্বোচ্চ ${String(p['limit'])} অক্ষরের নাম নেয়। অর্ডারে নামটি ছোট করুন, অথবা অন্য কুরিয়ার বেছে নিন।`,
  },
  CourierNameTooShort: {
    en: (p) =>
      `${String(p['courier'])} needs a name of at least ${String(p['limit'])} characters. Change it on the order, or choose another courier.`,
    bn: (p) =>
      `${String(p['courier'])}-এর জন্য নাম কমপক্ষে ${String(p['limit'])} অক্ষরের হতে হবে। অর্ডারে নামটি বদলান, অথবা অন্য কুরিয়ার বেছে নিন।`,
  },
  CourierPhoneNotTaken: {
    en: (p) =>
      `${String(p['courier'])} needs a mobile number of ${String(p['limit'])} digits. Correct it on the order.`,
    bn: (p) =>
      `${String(p['courier'])}-এর জন্য ${String(p['limit'])} সংখ্যার মোবাইল নম্বর লাগবে। অর্ডারে নম্বরটি ঠিক করুন।`,
  },
  CourierAddressTooLong: {
    en: (p) =>
      `${String(p['courier'])} takes an address of up to ${String(p['limit'])} characters, thana and district included. Shorten it on the order, or choose another courier.`,
    bn: (p) =>
      `${String(p['courier'])} থানা ও জেলাসহ সর্বোচ্চ ${String(p['limit'])} অক্ষরের ঠিকানা নেয়। অর্ডারে ঠিকানাটি ছোট করুন, অথবা অন্য কুরিয়ার বেছে নিন।`,
  },
  CourierAddressTooShort: {
    en: (p) =>
      `${String(p['courier'])} needs an address of at least ${String(p['limit'])} characters. Add to it on the order.`,
    bn: (p) =>
      `${String(p['courier'])}-এর জন্য ঠিকানা কমপক্ষে ${String(p['limit'])} অক্ষরের হতে হবে। অর্ডারে ঠিকানাটি আরও লিখুন।`,
  },
  CourierNoteTooLong: {
    en: (p) => `${String(p['courier'])} takes a note of up to ${String(p['limit'])} characters.`,
    bn: (p) => `${String(p['courier'])} সর্বোচ্চ ${String(p['limit'])} অক্ষরের নোট নেয়।`,
  },
  CourierAreaNeeded: {
    en: (p) => `Choose the ${String(p['courier'])} area for this address before booking.`,
    bn: (p) => `বুক করার আগে এই ঠিকানার জন্য ${String(p['courier'])}-এর এরিয়া সিলেক্ট করুন।`,
  },
  CourierWeightNeeded: {
    en: (p) =>
      `${String(p['courier'])} needs a weight, and this order’s items don’t all have one. Enter it here.`,
    bn: (p) =>
      `${String(p['courier'])}-এর জন্য ওজন লাগবে, এই অর্ডারের সব প্রোডাক্টে ওজন দেওয়া নেই। এখানে ওজন লিখুন।`,
  },
  CourierWeightOutOfRange: {
    en: (p) => `${String(p['courier'])} takes a weight of up to ${String(p['limit'])} kg.`,
    bn: (p) => `${String(p['courier'])} সর্বোচ্চ ${String(p['limit'])} কেজি পর্যন্ত নেয়।`,
  },
  CourierThanaNeeded: {
    en: (p) =>
      `${String(p['courier'])} works out the area from the thana. Add this order’s thana before booking.`,
    bn: (p) =>
      `${String(p['courier'])} থানা দেখে এরিয়া ঠিক করে। বুক করার আগে এই অর্ডারের থানা যোগ করুন।`,
  },
  CourierStoreNeeded: {
    en: (p) => `Choose which ${String(p['courier'])} store your parcels leave from before booking.`,
    bn: (p) => `বুক করার আগে ${String(p['courier'])}-এর কোন স্টোর থেকে পার্সেল যাবে, তা বেছে নিন।`,
  },
  CourierStoreNotFound: {
    en: (p) => `${String(p['courier'])} doesn’t list that store as active for this account.`,
    bn: (p) => `এই অ্যাকাউন্টে ${String(p['courier'])}-এর অ্যাক্টিভ স্টোরের মধ্যে এটি নেই।`,
  },
  CourierHasNoStores: {
    en: 'This courier has no stores to choose from.',
    bn: 'এই কুরিয়ারে বেছে নেওয়ার মতো কোনো স্টোর নেই।',
  },
  CourierLoginNeeded: {
    en: (p) =>
      `Your ${String(p['courier'])} login has ended. Connect it again with your password to keep booking.`,
    bn: (p) =>
      `আপনার ${String(p['courier'])} লগইনের মেয়াদ শেষ। বুকিং চালু রাখতে পাসওয়ার্ড দিয়ে আবার কানেক্ট করুন।`,
  },
  CourierStoresListed: { en: 'Courier stores listed.', bn: 'কুরিয়ারের স্টোরের তালিকা।' },
  CourierPickupStoreChanged: {
    en: 'Pickup store changed.',
    bn: 'পিকআপ স্টোর বদলানো হয়েছে।',
  },
  CourierPickupStoreAdded: {
    en: 'Pickup store added.',
    bn: 'পিকআপ স্টোর যোগ হয়েছে।',
  },
  CourierStorePlacesListed: {
    en: 'Courier places listed.',
    bn: 'কুরিয়ারের জায়গার তালিকা।',
  },
  CourierCannotAddStores: {
    en: 'A store for this courier is added in its own panel.',
    bn: 'এই কুরিয়ারের স্টোর তার নিজের প্যানেলে যোগ করতে হয়।',
  },
  CourierHasNoAreas: {
    en: 'This courier has no areas of its own.',
    bn: 'এই কুরিয়ারের নিজস্ব কোনো এরিয়া নেই।',
  },
  CourierAreasTokenMissing: {
    en: (p) =>
      `Lytro's own ${String(p['courier'])} token isn't set, so its area list can't be read.`,
    bn: (p) =>
      `Lytro-র নিজস্ব ${String(p['courier'])} টোকেন সেট করা নেই, তাই এরিয়ার তালিকা আনা যাচ্ছে না।`,
  },
  CourierAreasEmpty: {
    en: (p) => `${String(p['courier'])} sent an empty area list, so nothing was changed.`,
    bn: (p) => `${String(p['courier'])} খালি এরিয়ার তালিকা পাঠিয়েছে, তাই কিছুই বদলানো হয়নি।`,
  },
  CourierAreaNotFound: {
    en: (p) =>
      p['courier'] === undefined
        ? 'That courier area wasn’t found.'
        : `That ${String(p['courier'])} area isn’t one of its areas in this order’s district. Choose another.`,
    bn: (p) =>
      p['courier'] === undefined
        ? 'কুরিয়ারের এই এরিয়াটি পাওয়া যায়নি।'
        : `এই অর্ডারের জেলায় ${String(p['courier'])}-এর এমন কোনো এরিয়া নেই। অন্য একটি বেছে নিন।`,
  },
  CourierAreasListed: { en: 'Courier areas listed.', bn: 'কুরিয়ারের এরিয়ার তালিকা।' },
  CourierAreaAssigned: { en: 'Courier area placed.', bn: 'কুরিয়ারের এরিয়া থানায় বসানো হয়েছে।' },
  CourierAreasConfirmed: {
    en: 'Suggested areas confirmed.',
    bn: 'সাজেস্ট করা এরিয়াগুলো কনফার্ম করা হয়েছে।',
  },
  CourierAreasRefreshed: {
    en: 'Courier areas read again.',
    bn: 'কুরিয়ারের এরিয়ার তালিকা আবার আনা হয়েছে।',
  },
  CourierPayoutsListed: { en: 'Courier payouts listed.', bn: 'কুরিয়ারের পেআউটের তালিকা।' },
  CourierPayoutFound: { en: 'Courier payout found.', bn: 'কুরিয়ারের পেআউট পাওয়া গেছে।' },
  CourierPayoutNotFound: {
    en: 'That courier payout wasn’t found.',
    bn: 'কুরিয়ারের এই পেআউটটি পাওয়া যায়নি।',
  },
  CouriersListed: { en: 'Couriers listed.', bn: 'কুরিয়ারের তালিকা।' },
  CourierRetired: {
    en: 'The courier is being retired. Shops connected to it have been told.',
    bn: 'কুরিয়ারটি রিটায়ার হচ্ছে। যেসব শপ কানেক্টেড, তাদের জানানো হয়েছে।',
  },
  CourierRetireUndone: {
    en: 'The courier is back. Shops connected to it have been told.',
    bn: 'কুরিয়ারটি আবার চালু হয়েছে। যেসব শপ কানেক্টেড, তাদের জানানো হয়েছে।',
  },
  CourierRemoved: {
    en: 'The courier is removed. Its parcels keep their records.',
    bn: 'কুরিয়ারটি রিমুভ করা হয়েছে। এর পার্সেলের রেকর্ড থেকে যাবে।',
  },
  CourierBlockingListed: {
    en: 'The orders still waiting on this courier.',
    bn: 'যেসব অর্ডার এখনো এই কুরিয়ারের ওপর নির্ভর করছে।',
  },
  CourierRetiring: {
    en: (p) => `${String(p['courier'])} is being retired from Lytro, so it can’t be connected now.`,
    bn: (p) => `${String(p['courier'])} Lytro থেকে রিটায়ার হচ্ছে, তাই এখন কানেক্ট করা যাবে না।`,
  },
  // Phase 6 close-out (agreed 2026-11-07): one courier account serves one shop.
  CourierAccountInUse: {
    en: (p) =>
      `This ${String(p['courier'])} account is already connected to another Lytro shop. Each shop needs its own account.`,
    bn: (p) =>
      `এই ${String(p['courier'])} অ্যাকাউন্টটি Lytro-র আরেকটি শপে কানেক্ট করা আছে। প্রতিটি শপের নিজের অ্যাকাউন্ট লাগবে।`,
  },
  CourierAlreadyRetiring: {
    en: 'This courier is already being retired.',
    bn: 'এই কুরিয়ারটি আগেই রিটায়ার হচ্ছে।',
  },
  CourierNotRetiring: {
    en: 'This courier isn’t being retired.',
    bn: 'এই কুরিয়ারটি রিটায়ার হচ্ছে না।',
  },
  CourierSuggestionInvalid: {
    en: 'Suggest another courier that is still active.',
    bn: 'এখনো চালু আছে এমন অন্য একটি কুরিয়ার সাজেস্ট করুন।',
  },
  CourierRemovalBlocked: {
    en: (p) => `${String(p['n'])} orders still wait on this courier, so it can’t be removed yet.`,
    bn: (p) =>
      `${String(p['n'])}টি অর্ডার এখনো এই কুরিয়ারের ওপর নির্ভর করছে, তাই এখনই রিমুভ করা যাবে না।`,
  },
  OrderBooked: { en: 'Booked with the courier.', bn: 'কুরিয়ারে বুক হয়েছে।' },
  OrderAlreadyBooked: {
    en: 'This order is already booked with a courier.',
    bn: 'এই অর্ডারটি আগেই কুরিয়ারে বুক করা হয়েছে।',
  },
  OrderBookingOpen: {
    en: 'This order’s booking isn’t finished yet. Settle it first.',
    bn: 'এই অর্ডারের বুকিং এখনো শেষ হয়নি। আগে সেটি ঠিক করুন।',
  },
  OrderBookedCancelOnItsPage: {
    en: 'This order is booked with a courier, so cancel it from its page.',
    bn: 'এই অর্ডারটি কুরিয়ারে বুক করা আছে, তাই অর্ডারের পেজ থেকে ক্যানসেল করুন।',
  },
  OrderStockHasLeft: {
    en: 'This order’s stock left with its booking, so its items and totals can’t change. Cancel it and enter a new order instead.',
    bn: 'বুকিংয়ের সাথে এই অর্ডারের স্টক বের হয়ে গেছে, তাই প্রোডাক্ট বা টোটাল বদলানো যাবে না। অর্ডারটি ক্যানসেল করে নতুন অর্ডার দিন।',
  },
  ParcelSettled: { en: 'Booking settled.', bn: 'বুকিং ঠিক করা হয়েছে।' },
  ParcelCancelled: {
    en: 'Booking cancelled. The order stays, to book again or mark shipped.',
    bn: 'বুকিং ক্যানসেল হয়েছে। অর্ডারটি আছে, আবার বুক করতে পারবেন অথবা শিপড মার্ক করতে পারবেন।',
  },
  ParcelNothingToSettle: {
    en: 'This order has no booking to settle.',
    bn: 'এই অর্ডারে ঠিক করার মতো কোনো বুকিং নেই।',
  },
  ParcelNothingToCancel: {
    en: 'This order has no booking to cancel.',
    bn: 'এই অর্ডারে ক্যানসেল করার মতো কোনো বুকিং নেই।',
  },
  ParcelCancelConfirmNeeded: {
    en: 'Cancel this parcel in the courier’s panel first, then confirm here that you did.',
    bn: 'আগে কুরিয়ারের প্যানেলে পার্সেলটি ক্যানসেল করুন, তারপর এখানে নিশ্চিত করুন।',
  },
  SerialBeingBooked: {
    en: 'One of these serials is being booked with another order. Choose another, or try again in a moment.',
    bn: 'এর মধ্যে একটি সিরিয়াল অন্য অর্ডারে বুক হচ্ছে। অন্য সিরিয়াল বেছে নিন, অথবা একটু পরে আবার চেষ্টা করুন।',
  },
  CourierAddressNotKnown: {
    en: 'This address isn’t known.',
    bn: 'এই ঠিকানাটি চেনা যায়নি।',
  },
  CourierMessageNotVerified: {
    en: 'This message could not be verified.',
    bn: 'এই মেসেজটি ভেরিফাই করা যায়নি।',
  },
  CourierAddressShown: {
    en: 'Address and token shown.',
    bn: 'ঠিকানা ও টোকেন দেখানো হয়েছে।',
  },
  CourierAddressReplaced: {
    en: 'New address and token made. Paste both into the courier’s panel; the old ones have stopped working.',
    bn: 'নতুন ঠিকানা ও টোকেন তৈরি হয়েছে। দুটোই কুরিয়ারের প্যানেলে পেস্ট করুন; আগেরগুলো আর কাজ করবে না।',
  },
  ParcelSeen: { en: 'Marked as seen.', bn: 'দেখা হয়েছে বলে রাখা হলো।' },
  ParcelSynced: { en: 'Status checked.', bn: 'স্ট্যাটাস চেক করা হয়েছে।' },
  ParcelNothingToSync: {
    en: 'This order has no booked parcel to check.',
    bn: 'এই অর্ডারে চেক করার মতো কোনো বুক করা পার্সেল নেই।',
  },
  GatewayCredentialsNeeded: {
    en: 'Save this account’s gateway credentials first.',
    bn: 'আগে এই অ্যাকাউন্টের গেটওয়ে ক্রেডেনশিয়াল সেভ করুন।',
  },
  GatewayTested: {
    en: 'Connection checked.',
    bn: 'কানেকশন চেক করা হয়েছে।',
  },
  GatewayAccountSelected: {
    en: 'This account now takes automated payments.',
    bn: 'অটোমেটেড পেমেন্ট এখন এই অ্যাকাউন্টে আসবে।',
  },
  GatewayCheckoutStarted: {
    en: 'Checkout started.',
    bn: 'চেকআউট শুরু হয়েছে।',
  },
  CredentialUsesListed: {
    en: 'Credential uses retrieved.',
    bn: 'ক্রেডেনশিয়াল ব্যবহারের তালিকা পাওয়া গেছে।',
  },
  PaymentMethodNotFound: {
    en: "There's no such payment method.",
    bn: 'এমন কোনো পেমেন্ট মেথড নেই।',
  },
  PaymentMethodRetiring: {
    en: 'Lytro is retiring this payment method, so it can’t be set up now.',
    bn: 'Lytro এই পেমেন্ট মেথডটি রিটায়ার করছে, তাই এখন এটি সেট আপ করা যাবে না।',
  },
  PaymentMethodTypesListed: {
    en: 'Payment method types listed.',
    bn: 'পেমেন্ট মেথডের ধরনের তালিকা।',
  },
  PaymentMethodTypeRetired: {
    en: 'The payment method is being retired. Shops that set it up have been told.',
    bn: 'পেমেন্ট মেথডটি রিটায়ার হচ্ছে। যেসব শপ এটি সেট আপ করেছে, তাদের জানানো হয়েছে।',
  },
  PaymentMethodTypeRetireUndone: {
    en: 'The payment method is back. Shops that set it up have been told.',
    bn: 'পেমেন্ট মেথডটি আবার চালু হয়েছে। যেসব শপ এটি সেট আপ করেছে, তাদের জানানো হয়েছে।',
  },
  PaymentMethodTypeRemoved: {
    en: 'The payment method is removed. Past payments keep their records.',
    bn: 'পেমেন্ট মেথডটি রিমুভ করা হয়েছে। আগের পেমেন্টের রেকর্ড থেকে যাবে।',
  },
  PaymentMethodAlreadyRetiring: {
    en: 'This payment method is already being retired.',
    bn: 'এই পেমেন্ট মেথডটি আগেই রিটায়ার হচ্ছে।',
  },
  PaymentMethodNotRetiring: {
    en: 'This payment method isn’t being retired.',
    bn: 'এই পেমেন্ট মেথডটি রিটায়ার হচ্ছে না।',
  },
  PaymentMethodRemovalBlocked: {
    en: 'Shops still have this payment method on, payments are still open on it, or Lytro’s own payment page still takes it, so it can’t be removed yet.',
    bn: 'কিছু শপে এই পেমেন্ট মেথড এখনো চালু, এতে পেমেন্ট এখনো খোলা, বা Lytro-র নিজের পেমেন্ট পেজ এখনো এটি নেয়, তাই এখনই রিমুভ করা যাবে না।',
  },
  PaymentAccountNotFound: {
    en: "That account isn't one of this method's.",
    bn: 'এই অ্যাকাউন্টটি এই মেথডের নয়।',
  },
  PaymentAccountCheckoutOpen: {
    en: 'A customer is paying through this account at the wallet right now. Try again in a few minutes.',
    bn: 'একজন কাস্টমার এখন এই অ্যাকাউন্টে পেমেন্ট করছেন। কয়েক মিনিট পর আবার ট্রাই করুন।',
  },
  NoPaymentMethod: {
    en: "This shop can't take an advance online right now. Please contact the shop.",
    bn: 'এই শপ এখন অনলাইনে অ্যাডভান্স নিতে পারছে না। শপের সাথে যোগাযোগ করুন।',
  },
  PaymentMethodNotOffered: {
    en: "The shop doesn't take payments by this method.",
    bn: 'এই মেথডে শপ পেমেন্ট নেয় না।',
  },
  ReturnAddressNotAllowed: {
    en: "This address isn't on the key's websites.",
    bn: 'এই ঠিকানাটি কী-এর ওয়েবসাইটের তালিকায় নেই।',
  },
  PaymentNotFound: {
    en: 'This payment page was not found.',
    bn: 'এই পেমেন্ট পেজটি পাওয়া যায়নি।',
  },
  PaymentSessionClosed: {
    en: 'This payment page takes no more payments.',
    bn: 'এই পেমেন্ট পেজে আর পেমেন্ট নেওয়া হচ্ছে না।',
  },
  PaymentPageRetrieved: {
    en: 'Payment retrieved.',
    bn: 'পেমেন্টের তথ্য পাওয়া গেছে।',
  },
  PaymentSubmitted: {
    en: "Thanks! We're checking your payment.",
    bn: 'ধন্যবাদ! আপনার পেমেন্ট চেক করা হচ্ছে।',
  },
  PaymentLinkMade: {
    en: 'Payment link made.',
    bn: 'পেমেন্ট লিংক তৈরি হয়েছে।',
  },
  PaymentBeingChecked: {
    en: 'A payment on this order is being checked. Settle it before making a new link.',
    bn: 'এই অর্ডারের একটি পেমেন্ট চেক করা হচ্ছে। নতুন লিংক তৈরির আগে সেটি শেষ করুন।',
  },
  ShopPaymentPageSuspended: {
    en: "Lytro has suspended this shop's payment page. Contact Lytro support.",
    bn: 'Lytro এই শপের পেমেন্ট পেজ সাসপেন্ড করেছে। Lytro সাপোর্টের সাথে যোগাযোগ করুন।',
  },
  PaymentPageUnavailable: {
    en: "This payment page is unavailable. Don't send money for it; contact the shop.",
    bn: 'এই পেমেন্ট পেজটি এখন বন্ধ। এর জন্য টাকা পাঠাবেন না; শপের সাথে যোগাযোগ করুন।',
  },
  PaymentPageReported: {
    en: 'Thanks for telling us. Lytro will look into it.',
    bn: 'জানানোর জন্য ধন্যবাদ। Lytro বিষয়টি দেখবে।',
  },
  TooManyReports: {
    en: 'Too many reports from here. Try again later.',
    bn: 'এখান থেকে অনেক রিপোর্ট এসেছে। পরে আবার ট্রাই করুন।',
  },
  PaymentPageReportsListed: {
    en: 'Reports listed.',
    bn: 'রিপোর্টগুলো দেখানো হলো।',
  },
  PaymentPageReportDismissed: {
    en: 'Report dismissed.',
    bn: 'রিপোর্টটি ডিসমিস করা হয়েছে।',
  },
  PaymentPageReportNotFound: {
    en: 'No open report was found.',
    bn: 'কোনো খোলা রিপোর্ট পাওয়া যায়নি।',
  },
  PaymentPageSuspended: {
    en: 'Payment page suspended.',
    bn: 'পেমেন্ট পেজ সাসপেন্ড করা হয়েছে।',
  },
  PaymentPageRestored: {
    en: 'Payment page restored.',
    bn: 'পেমেন্ট পেজ আবার চালু করা হয়েছে।',
  },
  PaymentPageAlreadySuspended: {
    en: "This shop's payment page is already suspended.",
    bn: 'এই শপের পেমেন্ট পেজ আগেই সাসপেন্ড করা আছে।',
  },
  PaymentPageNotSuspended: {
    en: "This shop's payment page isn't suspended.",
    bn: 'এই শপের পেমেন্ট পেজ সাসপেন্ড করা নেই।',
  },
  ShopNotFound: {
    en: 'Shop not found.',
    bn: 'শপ পাওয়া যায়নি।',
  },
  PaymentsListed: {
    en: 'Payments listed.',
    bn: 'পেমেন্টগুলো দেখানো হলো।',
  },
  PaymentVerified: {
    en: 'Payment verified.',
    bn: 'পেমেন্ট ভেরিফাই করা হয়েছে।',
  },
  PaymentNotToVerify: {
    en: "This payment isn't waiting to be verified.",
    bn: 'এই পেমেন্টটি ভেরিফাইয়ের অপেক্ষায় নেই।',
  },
  OrderPaymentRefunded: {
    en: 'Payment marked refunded.',
    bn: 'পেমেন্টটি রিফান্ড হিসেবে মার্ক করা হয়েছে।',
  },
  PaymentAlreadyRefunded: {
    en: 'This payment is already marked refunded.',
    bn: 'এই পেমেন্ট আগেই রিফান্ড হিসেবে মার্ক করা আছে।',
  },
  AdvanceNotPaidYet: {
    en: 'This order is waiting for its advance. Verify or record the payment first.',
    bn: 'এই অর্ডারটি অ্যাডভান্সের অপেক্ষায় আছে। আগে পেমেন্টটি ভেরিফাই বা রেকর্ড করুন।',
  },
  NewShopCapReached: {
    en: "This shop can't take more online payments today. Please contact the shop.",
    bn: 'এই শপ আজ আর অনলাইনে পেমেন্ট নিতে পারছে না। শপের সাথে যোগাযোগ করুন।',
  },
  NewShopCapSet: {
    en: 'New-shop payment cap saved.',
    bn: 'নতুন শপের পেমেন্ট লিমিট সেভ হয়েছে।',
  },
  ListenerCodeMade: {
    en: 'Pairing code made. Enter it in the listener app within 10 minutes.',
    bn: 'পেয়ারিং কোড তৈরি হয়েছে। ১০ মিনিটের মধ্যে লিসেনার অ্যাপে কোডটি দিন।',
  },
  ListenerPaired: {
    en: 'Phone paired.',
    bn: 'ফোন পেয়ার হয়েছে।',
  },
  ListenerConnected: {
    en: 'Connected.',
    bn: 'কানেক্টেড।',
  },
  ListenerMessagesTaken: {
    en: 'Messages received.',
    bn: 'মেসেজ পাওয়া গেছে।',
  },
  ListenerMessagesRead: {
    en: 'Recent receipts.',
    bn: 'সাম্প্রতিক রিসিট।',
  },
  ListenerReceiptsListed: {
    en: 'Receipts listed.',
    bn: 'রিসিটের তালিকা।',
  },
  ListenerUnreadListed: {
    en: 'Unreadable messages listed.',
    bn: 'যেসব মেসেজ পড়া যায়নি তার তালিকা।',
  },
  ListenerTestModeStarted: {
    en: 'Test mode is on.',
    bn: 'টেস্ট মোড চালু হয়েছে।',
  },
  ListenerUnpaired: {
    en: 'This phone is unpaired.',
    bn: 'এই ফোনের পেয়ারিং বন্ধ হয়েছে।',
  },
  PaymentCreditedInstead: {
    en: 'The money was added to the balance.',
    bn: 'টাকাটা ব্যালেন্সে যোগ করা হয়েছে।',
  },
  PaymentAmountNeeded: {
    en: 'Say how much arrived.',
    bn: 'কত টাকা এসেছে তা লিখুন।',
  },
  PaymentIdChanged: {
    en: 'Transaction ID corrected.',
    bn: 'ট্রান্সেকশন আইডি ঠিক করা হয়েছে।',
  },
  PaymentIdChangesUsedUp: {
    en: 'This transaction ID cannot be changed again. The shop will check your payment.',
    bn: 'এই ট্রান্সেকশন আইডি আর বদলানো যাবে না। দোকান আপনার পেমেন্ট চেক করবে।',
  },
  ListenerDevicesListed: {
    en: 'Listener phones listed.',
    bn: 'লিসেনার ফোনগুলো দেখানো হলো।',
  },
  ListenerDeviceRenamed: {
    en: 'Phone renamed.',
    bn: 'ফোনের নাম বদলানো হয়েছে।',
  },
  ListenerDeviceRevoked: {
    en: 'Phone revoked. It stops forwarding payment messages.',
    bn: 'ফোনটি ক্যানসেল করা হয়েছে। এটি আর পেমেন্ট SMS পাঠাবে না।',
  },
  ListenerDeviceNotFound: {
    en: 'Listener phone not found.',
    bn: 'লিসেনার ফোনটি পাওয়া যায়নি।',
  },
  ListenerDeviceAlreadyRevoked: {
    en: 'This phone is already revoked.',
    bn: 'এই ফোন আগেই ক্যানসেল করা হয়েছে।',
  },
  ListenerCodeInvalid: {
    en: "This code isn't valid. Make a new one in the dashboard.",
    bn: 'এই কোডটি সঠিক নয়। ড্যাশবোর্ড থেকে নতুন কোড তৈরি করুন।',
  },
  ListenerTooManyTries: {
    en: 'Too many wrong codes. Try again in a few minutes.',
    bn: 'অনেকবার ভুল কোড দেওয়া হয়েছে। কয়েক মিনিট পর আবার ট্রাই করুন।',
  },
  ListenerDeviceLimit: {
    en: "Your plan's listener phones are all paired. Revoke one, or upgrade, to pair another.",
    bn: 'আপনার প্ল্যানের সব লিসেনার ফোন পেয়ার করা আছে। আরেকটি পেয়ার করতে একটি ক্যানসেল করুন বা আপগ্রেড করুন।',
  },
  ListenerShopInactive: {
    en: "This shop's subscription isn't active, so the listener is off.",
    bn: 'এই শপের সাবস্ক্রিপশন চালু নেই, তাই লিসেনার বন্ধ আছে।',
  },
  ListenerAppUpdateRequired: {
    en: 'Update the listener app to keep forwarding payments.',
    bn: 'পেমেন্ট পাঠানো চালু রাখতে লিসেনার অ্যাপ আপডেট করুন।',
  },
  ListenerTokenInvalid: {
    en: 'This phone is not paired. Pair it again with a new code.',
    bn: 'এই ফোনটি পেয়ার করা নেই। নতুন কোড দিয়ে আবার পেয়ার করুন।',
  },
  ListenerInstallationBlocked: {
    en: 'This app installation is blocked. Contact Lytro support.',
    bn: 'এই অ্যাপ ইনস্টলেশন ব্লক করা আছে। Lytro সাপোর্টের সাথে যোগাযোগ করুন।',
  },
  ListenerInstallationBlockedDone: {
    en: 'Installation blocked.',
    bn: 'ইনস্টলেশন ব্লক করা হয়েছে।',
  },
  AddressRead: {
    en: 'Delivery details read.',
    bn: 'ডেলিভারির তথ্য পড়া হয়েছে।',
  },
  AddressReadTextOnly: {
    en: "Only text can be read for now. Paste the message's text, not a picture.",
    bn: 'এখন শুধু লেখা পড়া যায়। ছবি নয়, মেসেজের লেখাটা পেস্ট করুন।',
  },
  AddressReadUnavailable: {
    en: "Couldn't read the message just now. Try again in a minute; nothing was charged.",
    bn: 'এই মুহূর্তে মেসেজটা পড়া গেল না। এক মিনিট পর আবার ট্রাই করুন; কোনো টাকা কাটা হয়নি।',
  },
  AddressReadUnreadable: {
    en: "The message's details couldn't be read this time. Nothing was charged; try again.",
    bn: 'এবার মেসেজের তথ্য পড়া গেল না। কোনো টাকা কাটা হয়নি; আবার ট্রাই করুন।',
  },
  TooManyAddressReads: {
    en: 'Too many messages read in the last minute. Try again shortly.',
    bn: 'গত এক মিনিটে অনেক মেসেজ পড়া হয়েছে। একটু পরে আবার ট্রাই করুন।',
  },
  FraudCheckRun: {
    en: 'Phone checked.',
    bn: 'ফোন নম্বর চেক করা হয়েছে।',
  },
  FraudCheckRead: {
    en: "The phone's latest check.",
    bn: 'এই ফোন নম্বরের সর্বশেষ চেক।',
  },
  FraudRuleRead: {
    en: 'Automatic check settings.',
    bn: 'অটোমেটিক চেকের সেটিংস।',
  },
  FraudRuleSaved: {
    en: 'Automatic check settings saved.',
    bn: 'অটোমেটিক চেকের সেটিংস সেভ হয়েছে।',
  },
  FraudCheckNeedsPlan: {
    en: 'Checking a phone needs a plan while checks are charged. Buy a plan to use it.',
    bn: 'চেকের জন্য টাকা লাগলে ফোন চেক করতে প্ল্যান লাগে। ব্যবহার করতে একটা প্ল্যান কিনুন।',
  },
  TooManyFraudChecks: {
    en: 'Too many phones checked in the last minute. Try again shortly.',
    bn: 'গত এক মিনিটে অনেক ফোন নম্বর চেক করা হয়েছে। একটু পরে আবার ট্রাই করুন।',
  },
  ChatLoaded: { en: 'Chat loaded.', bn: 'চ্যাট।' },
  ChatMessageSent: { en: 'Message sent.', bn: 'মেসেজ পাঠানো হয়েছে।' },
  ChatRead: { en: 'Chat marked read.', bn: 'চ্যাট পড়া হয়েছে।' },
  ChatPhotoUploadStarted: { en: 'Photo upload ready.', bn: 'ছবি আপলোডের জন্য তৈরি।' },
  ChatsListed: { en: 'Chats listed.', bn: 'চ্যাটের তালিকা।' },
  ChatsWaiting: { en: 'Waiting chats counted.', bn: 'অপেক্ষায় থাকা চ্যাট।' },
  ChatFeatureLoaded: { en: 'Chat setting loaded.', bn: 'চ্যাটের সেটিং।' },
  ChatFeatureSet: { en: 'Chat setting saved.', bn: 'চ্যাটের সেটিং সেভ হয়েছে।' },
  ChatQuickRepliesListed: { en: 'Quick replies listed.', bn: 'দ্রুত উত্তরের তালিকা।' },
  ChatQuickReplyAdded: { en: 'Quick reply added.', bn: 'দ্রুত উত্তর যোগ হয়েছে।' },
  ChatQuickRepliesOrdered: { en: 'Quick replies reordered.', bn: 'দ্রুত উত্তরের ক্রম সেভ হয়েছে।' },
  ChatQuickReplyChanged: { en: 'Quick reply saved.', bn: 'দ্রুত উত্তর সেভ হয়েছে।' },
  ChatQuickReplyRemoved: { en: 'Quick reply removed.', bn: 'দ্রুত উত্তর মুছে ফেলা হয়েছে।' },
  ChatOff: { en: "Live chat isn't on for this shop.", bn: 'এই শপে লাইভ চ্যাট চালু নেই।' },
  TooManyChatMessages: {
    en: 'Too many messages in a minute. Try again shortly.',
    bn: 'এক মিনিটে অনেক মেসেজ হয়ে গেছে। একটু পরে আবার পাঠান।',
  },
  ChatPhotoNotUploaded: {
    en: "The photo didn't finish uploading. Add it again.",
    bn: 'ছবিটা পুরো আপলোড হয়নি। আবার যোগ করুন।',
  },
  ChatPhotoNotAllowed: {
    en: 'Only a JPG, PNG or WebP photo up to 5 MB can be sent.',
    bn: 'শুধু 5 MB পর্যন্ত JPG, PNG বা WebP ছবি পাঠানো যায়।',
  },
  ChatQuickRepliesFull: {
    en: ({ max }) => `There can be at most ${String(max)} quick replies.`,
    bn: ({ max }) => `সর্বোচ্চ ${String(max)}টি দ্রুত উত্তর রাখা যায়।`,
  },
  // TENANT-DASHBOARD-DESIGN §7.49, OPERATOR-CONSOLE-DESIGN §10h: the tutorial videos.
  TutorialsLoaded: { en: 'Tutorials loaded.', bn: 'টিউটোরিয়াল।' },
  TutorialWatched: { en: 'Marked as watched.', bn: 'দেখা হয়েছে।' },
  TourStepNoted: { en: 'Noted.', bn: 'নোট করা হয়েছে।' },
  TutorialsDismissed: {
    en: 'The videos will not show on this screen again.',
    bn: 'এই স্ক্রিনে আর ভিডিও দেখাবে না।',
  },
  TutorialsListed: { en: 'Tutorials listed.', bn: 'টিউটোরিয়ালের তালিকা।' },
  TutorialPlaylistSaved: { en: 'Playlist link saved.', bn: 'প্লেলিস্টের লিংক সেভ হয়েছে।' },
  TutorialUploadStarted: { en: 'Video upload ready.', bn: 'ভিডিও আপলোডের জন্য তৈরি।' },
  TutorialPublished: { en: 'The video is live.', bn: 'ভিডিও লাইভ হয়েছে।' },
  TutorialRemoved: { en: 'The video is removed.', bn: 'ভিডিও সরানো হয়েছে।' },
  TutorialFileNotUploaded: {
    en: 'The video did not arrive. Choose the file and upload it again.',
    bn: 'ভিডিওটা পৌঁছায়নি। ফাইলটা সিলেক্ট করে আবার আপলোড করুন।',
  },
  TutorialFileTooLarge: {
    en: ({ mb }) => `The video can be at most ${String(mb)} MB.`,
    bn: ({ mb }) => `ভিডিও সর্বোচ্চ ${String(mb)} MB হতে পারে।`,
  },
  TutorialFileNotMp4: {
    en: 'Choose an MP4 with H.264 video and AAC sound.',
    bn: 'H.264 ভিডিও আর AAC সাউন্ডসহ MP4 ফাইল সিলেক্ট করুন।',
  },
  TutorialFileNotPortrait: {
    en: ({ width, height }) =>
      `This file is ${String(width)} × ${String(height)}. Choose a portrait 9:16 file, for example 1080 × 1920.`,
    bn: ({ width, height }) =>
      `এই ফাইলটা ${String(width)} × ${String(height)}। খাড়া ৯:১৬ ফাইল সিলেক্ট করুন, যেমন 1080 × 1920।`,
  },
  TutorialHasNoVideo: { en: 'This part has no video.', bn: 'এই পর্বে কোনো ভিডিও নেই।' },
  TutorialChangedMeanwhile: {
    en: 'A newer video of this part went live meanwhile. Open the page again to see it.',
    bn: 'এর মধ্যে এই পর্বের নতুন একটা ভিডিও লাইভ হয়েছে। দেখতে পেজটা আবার খুলুন।',
  },
  // OVER-QUOTA-ORDERS-DESIGN OQ-P1, OQ-S4, decision 22: a limit's sheet (its figures in the error's details), and its
  // other answers. Final figures only, never a formula (the owner, 2026-12-16).
  OverLimitPayment: {
    en: (p) => `Your plan's ${String(p.products)} products are full.`,
    bn: (p) => `আপনার প্ল্যানের ${String(p.products)}টা প্রোডাক্ট ফুল।`,
  },
  StorageOverPayment: {
    en: (p) => `Storage full (${String(p.mb)} MB).`,
    bn: (p) => `স্টোরেজ ফুল (${String(p.mb)} MB)।`,
  },
  SeatOverPayment: {
    en: "Your plan's seats are all full.",
    bn: 'আপনার প্ল্যানের সব সিট ফুল।',
  },
  OverLimitAmountChanged: {
    en: 'The credits changed meanwhile. Check them again.',
    bn: 'এর মধ্যে ক্রেডিট বদলেছে। আবার দেখে নিন।',
  },
  OrderUnlockOwnerOnly: {
    en: 'The shop owner can unlock or upgrade. Ask the owner.',
    bn: 'আনলক বা আপগ্রেড শপের মালিক করতে পারবেন। মালিককে বলুন।',
  },
  ProductOverLimitOwnerOnly: {
    en: 'Ask the shop owner to add new products. What you typed stays in this form.',
    bn: 'নতুন প্রোডাক্ট যোগ করতে শপের মালিককে বলুন। আপনার লেখা প্রোডাক্টটা এই ফর্মে থাকবে।',
  },
  SeatOverLimitOwnerOnly: {
    en: 'Ask the shop owner to add new staff.',
    bn: 'নতুন স্টাফ যোগ করতে শপের মালিককে বলুন।',
  },
  StorageOverLimitOwnerOnly: {
    en: 'Storage is full. Ask the shop owner.',
    bn: 'স্টোরেজ ফুল। শপের মালিককে বলুন।',
  },
  TrialOrderLocked: {
    en: "The trial's orders are used up. Choose a plan to unlock them.",
    bn: 'ট্রায়ালের অর্ডার শেষ। আনলক করতে প্ল্যান নিন।',
  },
  // §3a (the owner, 2026-12-25): a trial past its products, storage or seats is offered a plan only, never credits.
  TrialLimitReached: {
    en: "The trial's limit is reached. Choose a plan to add more.",
    bn: 'ট্রায়ালের লিমিট শেষ। আরও যোগ করতে একটা প্ল্যান নিন।',
  },
  OrderUnlocked: {
    en: 'Order unlocked',
    bn: 'অর্ডার আনলক হয়েছে',
  },
  OrdersUnlocked: {
    en: 'Orders unlocked',
    bn: 'অর্ডার আনলক হয়েছে',
  },
  OverQuotaSettingsSaved: {
    en: 'Saved',
    bn: 'সেভ হয়েছে',
  },
  // SHOP-LINK-CHANGE-DESIGN SLC-7, SLC-9 (the owner's words, 2026-12-29): one short line each, "লিংক", never "URL".
  ShopLinkRetrieved: { en: 'Shop link', bn: 'শপের লিংক' },
  ShopLinkChecked: { en: 'Checked', bn: 'চেক হয়েছে' },
  ShopLinkChanged: { en: 'Link changed', bn: 'লিংক বদলানো হয়েছে' },
  ShopRenamed: { en: 'Saved', bn: 'সেভ হয়েছে' },
  ShopLinkOwnerOnly: {
    en: 'Only the shop’s owner can change the link.',
    bn: 'লিংক শুধু শপের মালিক বদলাতে পারবেন।',
  },
  ShopLinkWait: {
    en: (p) => `You can change it again from ${String(p.date ?? '')}.`,
    bn: (p) => `আবার বদলাতে পারবেন ${String(p.date ?? '')} থেকে।`,
  },
  ShopLinkTaken: {
    en: 'Another shop has taken this name.',
    bn: 'এই নাম আরেকটা শপ নিয়ে নিয়েছে।',
  },
  ShopLinkReserved: {
    en: 'This name can’t be used; try another.',
    bn: 'এই নামটা নেওয়া যাবে না, অন্য নাম দিন।',
  },
  ShopLinkSame: { en: 'This is the current link.', bn: 'এটাই এখনকার লিংক।' },
  ShopLinkEmail: {
    en: 'Not an email or a Facebook link; use the shop’s name.',
    bn: 'ইমেইল বা ফেসবুক লিংক নয়, শপের নাম দিন।',
  },
  ShopLinkNone: { en: 'Type another name.', bn: 'অন্য নাম লিখুন।' },
  ShopLinkShort: { en: 'Use at least 3 letters.', bn: 'কমপক্ষে 3টা অক্ষর দিন।' },
  ShopLinkShopDeleted: {
    en: 'This shop was deleted; its link can’t change.',
    bn: 'এই শপ ডিলিট হয়েছে; এর লিংক বদলানো যাবে না।',
  },
};

export function translate(key: MessageKey, lang: Language, params: MessageParams = {}): string {
  const text = DICTIONARY[key][lang];
  return typeof text === 'function' ? text(params) : text;
}

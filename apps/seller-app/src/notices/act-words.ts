/**
 * The activity log's sentences (PR D: E-16), one an action, word for word the dashboard's (apps/dashboard/src/i18n/
 * locales/menu, `act`), Bangla first. {{actor}} is who did it, {{amount}} the taka an entry carries.
 */
export const ACT_WORDS: Readonly<Record<string, { bn: string; en: string }>> = {
  ad_tracking_removed: {
    bn: '{{actor}} Meta টোকেন সরিয়েছেন',
    en: '{{actor}} removed the Meta token',
  },
  ad_tracking_updated: {
    bn: '{{actor}} Meta পিক্সেল বা টোকেন বদলেছেন',
    en: '{{actor}} changed the Meta pixel or token',
  },
  addon_ending_warned: {
    bn: 'অ্যাড-অন শেষ হওয়ার আগে জানানো হয়েছে',
    en: 'Warned that an add-on ends soon',
  },
  addon_lapsed: { bn: 'একটা অ্যাড-অনের মেয়াদ শেষ হয়েছে', en: 'An add-on ended' },
  addon_not_renewed: {
    bn: 'ক্রেডিট কম ছিল, তাই একটা অ্যাড-অন রিনিউ হয়নি',
    en: 'An add-on did not renew: your credits were too short',
  },
  addon_purchased: { bn: 'অ্যাড-অন কেনা হয়েছে', en: 'Add-on bought' },
  addon_renewal_set: {
    bn: '{{actor}} অ্যাড-অনের রিনিউ বদলেছেন',
    en: '{{actor}} changed an add-on’s renewal',
  },
  api_key_created: { bn: '{{actor}} API কী তৈরি করেছেন', en: '{{actor}} made an API key' },
  api_key_revoked: { bn: '{{actor}} API কী ক্যানসেল করেছেন', en: '{{actor}} revoked an API key' },
  api_key_updated: { bn: '{{actor}} API কী এডিট করেছেন', en: '{{actor}} changed an API key' },
  attribute_created: {
    bn: '{{actor}} অ্যাট্রিবিউট যোগ করেছেন',
    en: '{{actor}} added an attribute',
  },
  attribute_updated: {
    bn: '{{actor}} অ্যাট্রিবিউট এডিট করেছেন',
    en: '{{actor}} edited an attribute',
  },
  auto_renew_toggled: { bn: '{{actor}} অটো-রিনিউ বদলেছেন', en: '{{actor}} changed auto-renew' },
  balance_adjusted: {
    bn: 'Lytro সাপোর্ট ক্রেডিট অ্যাডজাস্ট করেছে',
    en: 'Lytro support adjusted your credits',
  },
  balance_topped_up: { bn: '{{amount}} টপ-আপ হয়েছে', en: 'Topped up {{amount}}' },
  brand_saved: {
    bn: '{{actor}} ব্র্যান্ড আইডেন্টিটি সেভ করেছেন',
    en: '{{actor}} saved the brand identity',
  },
  brand_switched_off: {
    bn: '{{actor}} ব্র্যান্ড আইডেন্টিটি বন্ধ করেছেন',
    en: '{{actor}} switched the brand identity off',
  },
  brand_switched_on: {
    bn: '{{actor}} ব্র্যান্ড আইডেন্টিটি চালু করেছেন',
    en: '{{actor}} switched the brand identity on',
  },
  business_type_changed: {
    bn: '{{actor}} শপের ধরন বদলেছেন',
    en: '{{actor}} changed the shop type',
  },
  catalog_feed_regenerated: {
    bn: '{{actor}} ক্যাটালগ ফিডের নতুন লিংক বানিয়েছেন',
    en: '{{actor}} made a new catalog feed link',
  },
  category_created: { bn: '{{actor}} ক্যাটাগরি যোগ করেছেন', en: '{{actor}} added a category' },
  category_deleted: { bn: '{{actor}} ক্যাটাগরি ডিলিট করেছেন', en: '{{actor}} deleted a category' },
  category_updated: { bn: '{{actor}} ক্যাটাগরি এডিট করেছেন', en: '{{actor}} edited a category' },
  data_export_downloaded: {
    bn: '{{actor}} ডেটা এক্সপোর্ট ডাউনলোড করেছেন',
    en: '{{actor}} downloaded a data export',
  },
  customer_erased: {
    bn: '{{actor}} একজন কাস্টমারের তথ্য ডিলিট করেছেন',
    en: "{{actor}} deleted a customer's details",
  },
  data_export_requested: {
    bn: '{{actor}} ডেটা এক্সপোর্ট চেয়েছেন',
    en: '{{actor}} asked for a data export',
  },
  deletion_warning_sent: {
    bn: 'ডেটা ডিলিটের সতর্কতা পাঠানো হয়েছে',
    en: 'A deletion warning was sent',
  },
  delivery_home_area_changed: {
    bn: '{{actor}} শপের এলাকা বদলেছেন',
    en: '{{actor}} changed the shop’s home area',
  },
  delivery_zone_created: {
    bn: '{{actor}} ডেলিভারি জোন যোগ করেছেন',
    en: '{{actor}} added a delivery zone',
  },
  delivery_zone_deleted: {
    bn: '{{actor}} ডেলিভারি জোন ডিলিট করেছেন',
    en: '{{actor}} deleted a delivery zone',
  },
  delivery_zone_updated: {
    bn: '{{actor}} ডেলিভারি জোন এডিট করেছেন',
    en: '{{actor}} edited a delivery zone',
  },
  domain_activated: { bn: 'নিজের ডোমেইন চালু হয়েছে', en: 'Your own domain became active' },
  domain_added: { bn: '{{actor}} নিজের ডোমেইন যোগ করেছেন', en: '{{actor}} added your own domain' },
  domain_lost: {
    bn: 'নিজের ডোমেইনের রেকর্ড পাওয়া যায়নি; শপ আবার Lytro-র ঠিকানায় চলছে',
    en: "Your own domain's record went missing; the shop is back on its Lytro address",
  },
  domain_removed: {
    bn: '{{actor}} নিজের ডোমেইন সরিয়ে দিয়েছেন',
    en: '{{actor}} removed your own domain',
  },
  downgrade_applied: { bn: 'ডাউনগ্রেড হয়েছে', en: 'The downgrade took effect' },
  downgrade_cancelled: {
    bn: '{{actor}} ডাউনগ্রেড ক্যানসেল করেছেন',
    en: '{{actor}} cancelled the downgrade',
  },
  downgrade_final_warning_sent: {
    bn: 'লিমিটের বেশি থাকার শেষ সতর্কতা পাঠানো হয়েছে',
    en: 'The last warning about being over the limits was sent',
  },
  downgrade_scheduled: {
    bn: '{{actor}} ডাউনগ্রেড ঠিক করেছেন',
    en: '{{actor}} scheduled a downgrade',
  },
  lifecycle_state_changed: { bn: 'শপের স্ট্যাটাস বদলেছে', en: 'The shop’s state changed' },
  listener_device_flagged: {
    bn: 'অন্য একটি ফোন থেকে ব্যবহারের চেষ্টা হওয়ায় একটা লিসেনার ফোন ফ্ল্যাগ হয়েছে',
    en: 'A listener phone was flagged: another phone tried to use its access',
  },
  listener_device_paired: {
    bn: '{{actor}} একটা লিসেনার ফোন পেয়ার করেছেন',
    en: '{{actor}} paired a listener phone',
  },
  listener_device_renamed: {
    bn: '{{actor}} একটা লিসেনার ফোনের নাম বদলেছেন',
    en: '{{actor}} renamed a listener phone',
  },
  listener_device_revoked: {
    bn: '{{actor}} একটা লিসেনার ফোন ক্যানসেল করেছেন',
    en: '{{actor}} revoked a listener phone',
  },
  listener_limit_refused: {
    bn: 'প্ল্যানের সব লিসেনার ফোন চালু থাকায় নতুন ফোন পেয়ার হয়নি',
    en: 'A listener phone wasn’t paired: the plan’s phones are all in use',
  },
  listener_volume_flagged: {
    bn: 'অনেক বেশি মেসেজ পাঠানোয় একটা লিসেনার ফোন ফ্ল্যাগ হয়েছে',
    en: 'A listener phone was flagged for sending too many messages',
  },
  listener_test_mode_started: {
    bn: 'একটা লিসেনার ফোন থেকে টেস্ট মোড চালু হয়েছে',
    en: 'Test mode was switched on from a listener phone',
  },
  media_deleted: { bn: '{{actor}} একটা ছবি ডিলিট করেছেন', en: '{{actor}} deleted a photo' },
  facebook_import_started: {
    bn: '{{actor}} ফেসবুক পেজ থেকে প্রোডাক্ট আনা শুরু করেছেন',
    en: '{{actor}} started bringing products from the Facebook page',
  },
  facebook_import_undone: {
    bn: '{{actor}} ফেসবুক পেজ থেকে আনা একটা ইমপোর্ট বাতিল করেছেন',
    en: '{{actor}} undid an import from the Facebook page',
  },
  meta_connected: { bn: '{{actor}} Facebook কানেক্ট করেছেন', en: '{{actor}} connected Facebook' },
  meta_connection_ended: { bn: 'ফেসবুকের সংযোগ শেষ হয়েছে', en: 'The Facebook connection ended' },
  meta_disconnected: {
    bn: '{{actor}} Facebook ডিসকানেক্ট করেছেন',
    en: '{{actor}} disconnected Facebook',
  },
  new_shop_cap_set: {
    bn: 'Lytro সাপোর্ট নতুন শপের পেমেন্ট লিমিট বদলেছে',
    en: 'Lytro support changed the new-shop payment limit',
  },
  notice_acknowledged: {
    bn: '{{actor}} Lytro-এর একটি নোটিশে “বুঝেছি” চেপেছেন',
    en: '{{actor}} said “I understand” to a notice from Lytro',
  },
  offer_deleted: { bn: '{{actor}} একটি অফার ডিলিট করেছেন', en: '{{actor}} deleted an offer' },
  offer_ended: {
    bn: '{{actor}} একটি অফার শেষ করেছেন, আগের দাম ফিরেছে',
    en: '{{actor}} ended an offer; its prices went back',
  },
  offer_saved: { bn: '{{actor}} একটি অফার সেভ করেছেন', en: '{{actor}} saved an offer' },
  offer_started: { bn: '{{actor}} একটি অফার শুরু করেছেন', en: '{{actor}} started an offer' },
  option_set_created: { bn: '{{actor}} অপশন সেট যোগ করেছেন', en: '{{actor}} added an option set' },
  option_set_deleted: {
    bn: '{{actor}} অপশন সেট ডিলিট করেছেন',
    en: '{{actor}} deleted an option set',
  },
  order_call_logged: {
    bn: '{{actor}} কাস্টমারকে কল করেছেন',
    en: '{{actor}} logged a call to a customer',
  },
  order_unlocked: { bn: '{{actor}} একটি অর্ডার খুলেছেন', en: '{{actor}} opened an order' },
  trial_pause_warned: {
    bn: 'ট্রায়াল শেষে স্টোরফ্রন্ট বন্ধ হওয়ার কথা জানানো হয়েছে',
    en: 'Told that the storefront pauses when the trial ends',
  },
  order_created: { bn: '{{actor}} অর্ডার এন্ট্রি করেছেন', en: '{{actor}} entered an order' },
  order_deleted: { bn: '{{actor}} অর্ডার ডিলিট করেছেন', en: '{{actor}} deleted an order' },
  order_payment_recorded: {
    bn: '{{actor}} অর্ডারে পেমেন্ট রেকর্ড করেছেন',
    en: '{{actor}} recorded a payment on an order',
  },
  order_payment_refunded: {
    bn: '{{actor}} একটা পেমেন্ট রিফান্ড হিসেবে মার্ক করেছেন',
    en: '{{actor}} marked a payment refunded',
  },
  order_payment_voided: {
    bn: '{{actor}} অর্ডারের পেমেন্ট ভয়েড করেছেন',
    en: '{{actor}} voided a payment on an order',
  },
  order_status_changed: {
    bn: '{{actor}} অর্ডারের স্ট্যাটাস বদলেছেন',
    en: '{{actor}} changed an order’s status',
  },
  order_updated: { bn: '{{actor}} অর্ডার এডিট করেছেন', en: '{{actor}} edited an order' },
  pack_auto_buy_failed: {
    bn: 'ক্রেডিট কম ছিল, তাই অটো-বাই প্যাক কিনতে পারেনি',
    en: 'Auto-buy couldn’t buy a pack: your credits were too short',
  },
  pack_auto_buy_set: {
    bn: '{{actor}} প্যাক অটো-বাই বদলেছেন',
    en: '{{actor}} changed pack auto-buy',
  },
  password_changed: { bn: '{{actor}} পাসওয়ার্ড বদলেছেন', en: '{{actor}} changed their password' },
  password_reset: { bn: '{{actor}} পাসওয়ার্ড রিসেট করেছেন', en: '{{actor}} reset a password' },
  pay_as_you_go_applied: { bn: 'শপ পে-অ্যাজ-ইউ-গো-তে গেছে', en: 'The shop moved to pay-as-you-go' },
  pay_as_you_go_cancelled: {
    bn: '{{actor}} পে-অ্যাজ-ইউ-গো-তে যাওয়া ক্যানসেল করেছেন',
    en: '{{actor}} cancelled the switch to pay-as-you-go',
  },
  pay_as_you_go_scheduled: {
    bn: '{{actor}} পে-অ্যাজ-ইউ-গো-তে যাওয়া ঠিক করেছেন',
    en: '{{actor}} scheduled the switch to pay-as-you-go',
  },
  payment_link_made: {
    bn: '{{actor}} পেমেন্ট লিংক তৈরি করেছেন',
    en: '{{actor}} made a payment link',
  },
  gateway_account_selected: {
    bn: '{{actor}} অটোমেটেড পেমেন্টের অ্যাকাউন্ট বেছে নিয়েছেন',
    en: '{{actor}} chose the account for automated payments',
  },
  gateway_credentials_removed: {
    bn: '{{actor}} পেমেন্ট গেটওয়ের কী ডিলিট করেছেন',
    en: '{{actor}} removed gateway credentials',
  },
  courier_connected: {
    bn: '{{actor}} একটি কুরিয়ার কানেক্ট করেছেন',
    en: '{{actor}} connected a courier',
  },
  courier_disconnected: {
    bn: '{{actor}} একটি কুরিয়ার ডিসকানেক্ট করেছেন',
    en: '{{actor}} disconnected a courier',
  },
  courier_default_changed: {
    bn: '{{actor}} ডিফল্ট কুরিয়ার বদলেছেন',
    en: '{{actor}} changed the default courier',
  },
  courier_address_replaced: {
    bn: '{{actor}} কুরিয়ারের নতুন মেসেজ ঠিকানা তৈরি করেছেন',
    en: '{{actor}} made a new courier message address',
  },
  courier_pickup_store_changed: {
    bn: '{{actor}} কুরিয়ারের পিকআপ স্টোর বদলেছেন',
    en: '{{actor}} changed the courier pickup store',
  },
  courier_pickup_store_added: {
    bn: '{{actor}} কুরিয়ারে নতুন পিকআপ স্টোর যোগ করেছেন',
    en: '{{actor}} added a courier pickup store',
  },
  courier_retiring: {
    bn: 'Lytro শপের একটি কুরিয়ার রিটায়ার করছে; এখনকার বুকিং আগের মতোই চলবে',
    en: 'Lytro is retiring a courier the shop uses; bookings with it still work for now',
  },
  courier_retiring_undone: {
    bn: 'Lytro যে কুরিয়ারটি রিটায়ার করছিল, সেটি আবার চালু হয়েছে',
    en: 'A courier Lytro was retiring is back',
  },
  payment_method_retiring: {
    bn: 'Lytro শপের সেট আপ করা একটি পেমেন্ট মেথড রিটায়ার করছে; আপাতত আগের মতোই চলবে',
    en: 'Lytro is retiring a payment method the shop set up; it still works for now',
  },
  payment_method_retiring_undone: {
    bn: 'Lytro যে পেমেন্ট মেথডটি রিটায়ার করছিল, সেটি আবার চালু হয়েছে',
    en: 'A payment method Lytro was retiring is back',
  },
  payment_method_removed: {
    bn: 'Lytro একটি পেমেন্ট মেথড আর এর সব অ্যাকাউন্ট সরিয়ে দিয়েছে',
    en: "Lytro removed a payment method, with the shop's accounts for it",
  },
  parcel_cancelled: {
    bn: '{{actor}} একটি কুরিয়ার বুকিং ক্যানসেল করেছেন',
    en: '{{actor}} cancelled a courier booking',
  },
  parcel_settled: {
    bn: '{{actor}} একটি কুরিয়ার বুকিং হয়েছে কিনা জানিয়েছেন',
    en: '{{actor}} confirmed whether a courier booking went through',
  },
  gateway_credentials_saved: {
    bn: '{{actor}} পেমেন্ট গেটওয়ের কী সেভ করেছেন',
    en: '{{actor}} saved gateway credentials',
  },
  payment_way_chosen: {
    bn: '{{actor}} পেমেন্ট মেথডে টাকা নেওয়ার উপায় বদলেছেন',
    en: '{{actor}} changed how a payment method is taken',
  },
  payment_method_saved: {
    bn: '{{actor}} পেমেন্ট মেথড বদলেছেন',
    en: '{{actor}} changed a payment method',
  },
  payment_page_restored: {
    bn: 'Lytro সাপোর্ট পেমেন্ট পেজ আবার চালু করেছে',
    en: 'Lytro support turned the payment page back on',
  },
  payment_page_suspended: {
    bn: 'Lytro সাপোর্ট পেমেন্ট পেজ সাসপেন্ড করেছে',
    en: 'Lytro support suspended the payment page',
  },
  payment_rejected: {
    bn: '{{actor}} একটা পেমেন্ট রিজেক্ট করেছেন',
    en: '{{actor}} rejected a payment',
  },
  payment_id_changed: {
    bn: 'কাস্টমার একটা TrxID ঠিক করেছেন',
    en: 'A shopper corrected a transaction ID',
  },
  payment_verified: {
    bn: '{{actor}} একটা পেমেন্ট ভেরিফাই করেছেন',
    en: '{{actor}} verified a payment',
  },
  plan_assigned: { bn: 'শপের প্ল্যান সেট করা হয়েছে', en: 'The shop was put on a plan' },
  plan_extended: { bn: 'শপের প্ল্যানের মেয়াদ বাড়ানো হয়েছে', en: "The shop's plan was extended" },
  owner_sign_in_reset: {
    bn: 'Lytro মালিকের লগইন রিসেট করেছে',
    en: "Lytro reset the owner's sign-in",
  },
  account_deletion_requested: {
    bn: '{{actor}} অ্যাকাউন্ট ডিলিট করতে বলেছেন; শপ অফলাইন, 7 দিন পর সব মুছে যাবে',
    en: '{{actor}} asked to delete the account; the shop is offline and everything goes in 7 days',
  },
  account_deletion_cancelled: {
    bn: '{{actor}} অ্যাকাউন্ট ডিলিট বাতিল করেছেন',
    en: '{{actor}} cancelled deleting the account',
  },
  staff_login_self_deleted: {
    bn: '{{actor}} নিজের লগইন মুছে দিয়েছেন',
    en: '{{actor}} deleted their own login',
  },
  signed_out_everywhere: {
    bn: '{{actor}} অন্য সব ডিভাইস থেকে লগআউট করেছেন',
    en: '{{actor}} signed out on every other device',
  },
  sign_in_way_added: {
    bn: '{{actor}} লগইনের নতুন উপায় যোগ করেছেন',
    en: '{{actor}} added a way to sign in',
  },
  shop_created_by_lytro: {
    bn: 'Lytro আপনার জন্য শপটা বানিয়েছে',
    en: 'Lytro set this shop up for you',
  },
  setup_mode_opened: { bn: 'Lytro সেটআপ মোড খুলেছে', en: 'Lytro opened setup mode' },
  shop_handed_over: {
    bn: 'হস্তান্তরের জন্য Lytro আপনার সাইন-ইন বানিয়েছে',
    en: 'Lytro made your sign-in to hand the shop over',
  },
  seller_phone_set: {
    bn: 'হস্তান্তরের জন্য লিট্রো আপনার ফোন নম্বর যোগ করেছে',
    en: 'Lytro added your phone number for the hand-over',
  },
  shop_data_deletion_requested: {
    bn: 'ডেটা ডিলিটের জন্য Lytro শপ অফলাইন করেছে',
    en: 'Lytro took the shop offline to delete its data',
  },
  plan_limit_override_removed: {
    bn: 'Lytro সাপোর্ট একটা লিমিট আগের মতো করেছে',
    en: 'Lytro support removed a limit it had set',
  },
  plan_limit_override_set: {
    bn: 'Lytro সাপোর্ট একটা লিমিট বদলেছে',
    en: 'Lytro support set a limit for the shop',
  },
  plan_payment_cancelled: {
    bn: '{{actor}} একটা পেমেন্ট ক্যানসেল করেছেন',
    en: '{{actor}} cancelled a payment',
  },
  manual_payment_recorded: {
    bn: 'Lytro সাপোর্ট {{amount}}-এর একটা পেমেন্ট রেকর্ড করেছে',
    en: 'Lytro support recorded a payment of {{amount}}',
  },
  manual_payment_reversed: {
    bn: 'Lytro সাপোর্ট {{amount}}-এর একটা পেমেন্ট রিভার্স করেছে',
    en: 'Lytro support reversed a payment of {{amount}}',
  },
  plan_payment_rejected: { bn: 'একটা পেমেন্ট রিজেক্ট হয়েছে', en: 'A payment was rejected' },
  plan_purchased: { bn: '{{amount}}-এ প্ল্যান কেনা হয়েছে', en: 'Plan bought for {{amount}}' },
  plan_renewed: { bn: '{{amount}}-এ প্ল্যান রিনিউ হয়েছে', en: 'Plan renewed for {{amount}}' },
  plan_upgraded: { bn: 'প্ল্যান আপগ্রেড হয়েছে', en: 'Plan upgraded' },
  product_created: { bn: '{{actor}} প্রোডাক্ট যোগ করেছেন', en: '{{actor}} added a product' },
  product_deleted: { bn: '{{actor}} প্রোডাক্ট ডিলিট করেছেন', en: '{{actor}} deleted a product' },
  product_images_saved: {
    bn: '{{actor}} প্রোডাক্টের ছবি বদলেছেন',
    en: '{{actor}} changed a product’s photos',
  },
  product_restored: {
    bn: '{{actor}} আর্কাইভ থেকে প্রোডাক্ট ফিরিয়ে এনেছেন',
    en: '{{actor}} restored an archived product',
  },
  product_slug_changed: {
    bn: '{{actor}} প্রোডাক্টের লিংক বদলেছেন',
    en: '{{actor}} changed a product’s link',
  },
  product_updated: { bn: '{{actor}} প্রোডাক্ট এডিট করেছেন', en: '{{actor}} edited a product' },
  product_variants_saved: {
    bn: '{{actor}} প্রোডাক্টের ভ্যারিয়েন্ট সেভ করেছেন',
    en: '{{actor}} saved a product’s variants',
  },
  product_video_saved: {
    bn: '{{actor}} প্রোডাক্টের ভিডিও বদলেছেন',
    en: '{{actor}} changed a product’s video',
  },
  purchase_cancelled: {
    bn: '{{actor}} সাপ্লায়ারের অর্ডার ক্যানসেল করেছেন',
    en: '{{actor}} cancelled a purchase',
  },
  purchase_closed_short: {
    bn: '{{actor}} কম মাল পেয়ে অর্ডার ক্লোজ করেছেন',
    en: '{{actor}} closed a purchase short',
  },
  purchase_created: {
    bn: '{{actor}} সাপ্লায়ারের অর্ডার ড্রাফট করেছেন',
    en: '{{actor}} drafted a purchase',
  },
  purchase_deleted: {
    bn: '{{actor}} ড্রাফট অর্ডার ডিলিট করেছেন',
    en: '{{actor}} deleted a draft purchase',
  },
  purchase_placed: {
    bn: '{{actor}} সাপ্লায়ারকে অর্ডার দিয়েছেন',
    en: '{{actor}} placed a purchase with the supplier',
  },
  purchase_received: {
    bn: '{{actor}} সাপ্লায়ারের মাল বুঝে নিয়েছেন',
    en: '{{actor}} received a purchase',
  },
  purchase_updated: {
    bn: '{{actor}} সাপ্লায়ারের অর্ডার এডিট করেছেন',
    en: '{{actor}} edited a purchase',
  },
  renewal_reminder_sent: {
    bn: 'রিনিউয়ের রিমাইন্ডার পাঠানো হয়েছে',
    en: 'A renewal reminder was sent',
  },
  retention_shortened_notice_sent: {
    bn: 'অ্যাক্টিভিটি এখন থেকে কম দিন রাখা হবে, এই নোটিশ পাঠানো হয়েছে',
    en: 'The notice of a shorter activity history was sent',
  },
  role_created: { bn: '{{actor}} রোল তৈরি করেছেন', en: '{{actor}} created a role' },
  role_deleted: { bn: '{{actor}} রোল ডিলিট করেছেন', en: '{{actor}} deleted a role' },
  role_updated: { bn: '{{actor}} রোল এডিট করেছেন', en: '{{actor}} changed a role' },
  serial_corrected: { bn: '{{actor}} সিরিয়াল ঠিক করেছেন', en: '{{actor}} corrected a serial' },
  serial_removed: { bn: '{{actor}} সিরিয়াল সরিয়েছেন', en: '{{actor}} removed a serial' },
  serials_added: { bn: '{{actor}} সিরিয়াল যোগ করেছেন', en: '{{actor}} added serials' },
  shop_closed: { bn: '{{actor}} শপ বন্ধ করেছেন', en: '{{actor}} closed the shop' },
  // SHOP-LINK-CHANGE-DESIGN SLC-18: the old link and the new, as hosts (megh-fashion.lytro.app); by the owner or by Lytro.
  shop_link_changed: {
    bn: 'শপের লিংক বদলানো হয়েছে: {{from}} → {{to}}',
    en: 'Shop link changed: {{from}} → {{to}}',
  },
  shop_icon_saved: { bn: '{{actor}} শপের আইকন বদলেছেন', en: '{{actor}} changed the shop icon' },
  shop_logo_saved: { bn: '{{actor}} শপের লোগো বদলেছেন', en: '{{actor}} changed the shop logo' },
  shop_settings_updated: {
    bn: '{{actor}} শপ সেটিংস বদলেছেন',
    en: '{{actor}} changed the shop settings',
  },
  shopper_password_set: {
    bn: '{{actor}} একজন কাস্টমারের অ্যাকাউন্টে নতুন পাসওয়ার্ড সেট করেছেন',
    en: "{{actor}} set a new password for a customer's account",
  },
  sign_in: { bn: '{{actor}} লগইন করেছেন', en: '{{actor}} signed in' },
  sign_in_failed: { bn: 'লগইন ফেইলড', en: 'Sign-in failed' },
  sign_out: { bn: '{{actor}} লগআউট করেছেন', en: '{{actor}} signed out' },
  staff_created: { bn: '{{actor}} স্টাফ যোগ করেছেন', en: '{{actor}} added a staff member' },
  staff_deactivated: {
    bn: '{{actor}} একজন স্টাফকে ইনঅ্যাক্টিভ করেছেন',
    en: '{{actor}} deactivated a staff member',
  },
  staff_reactivated: {
    bn: '{{actor}} একজন স্টাফকে আবার অ্যাক্টিভ করেছেন',
    en: '{{actor}} reactivated a staff member',
  },
  staff_updated: {
    bn: '{{actor}} স্টাফের তথ্য এডিট করেছেন',
    en: '{{actor}} edited a staff member',
  },
  stock_adjusted: { bn: '{{actor}} স্টক বদলেছেন', en: '{{actor}} changed stock' },
  stock_checked: { bn: '{{actor}} স্টক গোনা শেষ করেছেন', en: '{{actor}} finished a stock check' },
  subscription_cancellation_undone: {
    bn: '{{actor}} ক্যানসেল ফিরিয়ে নিয়েছেন',
    en: '{{actor}} undid the cancellation',
  },
  subscription_cancelled: {
    bn: '{{actor}} মেয়াদ শেষে সাবস্ক্রিপশন ক্যানসেল করেছেন',
    en: '{{actor}} cancelled the subscription at the period’s end',
  },
  storefront_published: {
    bn: '{{actor}} স্টোরফ্রন্টের ডিজাইন পাবলিশ করেছেন',
    en: '{{actor}} published the storefront design',
  },
  storefront_went_back: {
    bn: '{{actor}} স্টোরফ্রন্টের আগের ডিজাইন ফিরিয়ে এনেছেন',
    en: '{{actor}} put the previous storefront design back',
  },
  supplier_created: { bn: '{{actor}} সাপ্লায়ার যোগ করেছেন', en: '{{actor}} added a supplier' },
  supplier_updated: { bn: '{{actor}} সাপ্লায়ার এডিট করেছেন', en: '{{actor}} edited a supplier' },
  tax_class_deleted: {
    bn: '{{actor}} একটি ট্যাক্স ক্লাস ডিলিট করেছেন',
    en: '{{actor}} deleted a tax class',
  },
  tax_class_saved: {
    bn: '{{actor}} ট্যাক্স সেটিংস বদলেছেন',
    en: '{{actor}} changed the tax settings',
  },
  tenant_deleted: { bn: 'শপের ডেটা ডিলিট হয়েছে', en: 'The shop’s data was deleted' },
  tenant_restored: {
    bn: 'Lytro সাপোর্ট শপ আবার চালু করেছে',
    en: 'Lytro support restored the shop',
  },
  tenant_suspended: {
    bn: 'Lytro সাপোর্ট শপ সাসপেন্ড করেছে',
    en: 'Lytro support suspended the shop',
  },
  variant_cost_set: {
    bn: '{{actor}} ভ্যারিয়েন্টের গড় কস্ট বসিয়েছেন',
    en: '{{actor}} set a variant’s average cost',
  },
};

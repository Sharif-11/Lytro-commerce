/* global require, module -- run by expo prebuild under Node, as CommonJS */
// SELLER-APP-DESIGN §7e (Share to Lytro, approved 2026-12-07) and S-04: the native hooks the app frame carries, so the
// screens that use them (PRs B and C) need no new app release. A config plugin, run by `expo prebuild`:
// - the main activity takes shared text (text/plain), photos (image/*, one or several) and, for a new product, a video
//   among them (video/*, PR C's SH-16);
// - the icon's long-press shortcuts, "মেসেজ থেকে নতুন অর্ডার" first (SH-12), then S-04's four;
// - the share targets behind Direct Share ("Lytro · নতুন অর্ডার", "Lytro · নতুন প্রোডাক্ট", SH-01), which the app
//   publishes at start (modules/lytro-share).
const fs = require('node:fs');
const path = require('node:path');
const { AndroidConfig, withAndroidManifest, withDangerousMod } = require('expo/config-plugins');

const PACKAGE = 'app.lytro.seller';
const ACTIVITY = `${PACKAGE}.MainActivity`;

const SHORTCUTS = [
  ['new_order_paste', 'মেসেজ থেকে নতুন অর্ডার', 'মেসেজ থেকে অর্ডার', 'lytro://new-order?paste=1'],
  ['new_order', 'নতুন অর্ডার', 'নতুন অর্ডার', 'lytro://new-order'],
  ['new_product', 'প্রোডাক্ট যোগ', 'প্রোডাক্ট যোগ', 'lytro://new-product'],
  ['find_order', 'অর্ডার খুঁজুন', 'অর্ডার খুঁজুন', 'lytro://orders?search=1'],
  ['share_shop', 'শপের লিংক শেয়ার', 'লিংক শেয়ার', 'lytro://share-shop'],
];

function shortcutsXml() {
  const shortcuts = SHORTCUTS.map(
    (
      [id],
      index,
    ) => `  <shortcut android:shortcutId="${id}" android:enabled="true" android:icon="@mipmap/ic_launcher"
      android:shortcutShortLabel="@string/lytro_shortcut_${index}_short" android:shortcutLongLabel="@string/lytro_shortcut_${index}_long">
    <intent android:action="android.intent.action.VIEW" android:targetPackage="${PACKAGE}"
        android:targetClass="${ACTIVITY}" android:data="${SHORTCUTS[index][3]}" />
  </shortcut>`,
  );
  const targets = [
    ['text/plain', 'NEW_ORDER'],
    ['image/*', 'NEW_PRODUCT'],
    ['video/*', 'NEW_PRODUCT'],
  ].map(
    ([mime, category]) => `  <share-target android:targetClass="${ACTIVITY}">
    <data android:mimeType="${mime}" />
    <category android:name="${PACKAGE}.category.${category}" />
  </share-target>`,
  );
  return `<?xml version="1.0" encoding="utf-8"?>
<shortcuts xmlns:android="http://schemas.android.com/apk/res/android">
${[...shortcuts, ...targets].join('\n')}
</shortcuts>
`;
}

function stringsXml() {
  const rows = SHORTCUTS.flatMap(([, long, short], index) => [
    `  <string name="lytro_shortcut_${index}_long">${long}</string>`,
    `  <string name="lytro_shortcut_${index}_short">${short}</string>`,
  ]);
  return `<?xml version="1.0" encoding="utf-8"?>
<resources>
${rows.join('\n')}
</resources>
`;
}

function filter(action, mime) {
  return {
    action: [{ $: { 'android:name': `android.intent.action.${action}` } }],
    category: [{ $: { 'android:name': 'android.intent.category.DEFAULT' } }],
    data: [{ $: { 'android:mimeType': mime } }],
  };
}

module.exports = function withShareTargets(config) {
  const withManifest = withAndroidManifest(config, (mod) => {
    const activity = AndroidConfig.Manifest.getMainActivityOrThrow(mod.modResults);
    activity['intent-filter'] = [
      ...(activity['intent-filter'] ?? []),
      filter('SEND', 'text/plain'),
      filter('SEND', 'image/*'),
      filter('SEND_MULTIPLE', 'image/*'),
      filter('SEND', 'video/*'),
      filter('SEND_MULTIPLE', 'video/*'),
    ];
    activity['meta-data'] = [
      ...(activity['meta-data'] ?? []),
      {
        $: { 'android:name': 'android.app.shortcuts', 'android:resource': '@xml/lytro_shortcuts' },
      },
    ];
    return mod;
  });
  return withDangerousMod(withManifest, [
    'android',
    (mod) => {
      const res = path.join(mod.modRequest.platformProjectRoot, 'app', 'src', 'main', 'res');
      fs.mkdirSync(path.join(res, 'xml'), { recursive: true });
      fs.mkdirSync(path.join(res, 'values'), { recursive: true });
      fs.writeFileSync(path.join(res, 'xml', 'lytro_shortcuts.xml'), shortcutsXml());
      fs.writeFileSync(path.join(res, 'values', 'lytro_shortcuts.xml'), stringsXml());
      return mod;
    },
  ]);
};

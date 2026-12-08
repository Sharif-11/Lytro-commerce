/* global require, module -- run by expo prebuild under Node, as CommonJS */
// Sketch C-01 (S-02), the splash: Android's own splash, shown before the app's code runs, in the sketch's teal with the
// mark in its faint circle, 12dp above the middle as drawn. The app's first screen (src/screens/splash.tsx) is the same
// picture with the name under it, so opening the app reads as one splash. The app's window is the same teal, so nothing
// white shows between the two.
const fs = require('node:fs');
const path = require('node:path');
const {
  AndroidConfig,
  withAndroidColors,
  withAndroidStyles,
  withDangerousMod,
} = require('expo/config-plugins');

const TEAL = '#0e6b66';

// 288dp, the size Android 12+ draws a splash icon without a background at; the circle (120dp, white at 12%) and the
// mark (72dp) sit 12dp above its middle.
const ICON = `<?xml version="1.0" encoding="utf-8"?>
<vector xmlns:android="http://schemas.android.com/apk/res/android"
    android:width="288dp" android:height="288dp" android:viewportWidth="288" android:viewportHeight="288">
  <path android:fillColor="#1FFFFFFF" android:pathData="M144,72a60,60 0,1 1,0 120a60,60 0,1 1,0 -120z" />
  <group android:translateX="108" android:translateY="96" android:scaleX="1.125" android:scaleY="1.125">
    <path android:pathData="M15,15V49H31L49,29" android:strokeColor="#FFFFFFFF" android:strokeWidth="10"
        android:strokeLineCap="round" android:strokeLineJoin="round" />
  </group>
</vector>
`;

const WINDOW = `<?xml version="1.0" encoding="utf-8"?>
<layer-list xmlns:android="http://schemas.android.com/apk/res/android">
  <item android:drawable="@color/splashscreen_background" />
  <item android:gravity="center" android:width="288dp" android:height="288dp" android:drawable="@drawable/lytro_splash_icon" />
</layer-list>
`;

const V31_STYLES = `<?xml version="1.0" encoding="utf-8"?>
<resources>
  <style name="Theme.App.SplashScreen" parent="AppTheme">
    <item name="android:windowBackground">@drawable/lytro_splash</item>
    <item name="android:windowSplashScreenBackground">@color/splashscreen_background</item>
    <item name="android:windowSplashScreenAnimatedIcon">@drawable/lytro_splash_icon</item>
  </style>
</resources>
`;

function withSplash(config) {
  config = withAndroidColors(config, (mod) => {
    mod.modResults = AndroidConfig.Colors.assignColorValue(mod.modResults, {
      name: 'splashscreen_background',
      value: TEAL,
    });
    return mod;
  });
  config = withAndroidStyles(config, (mod) => {
    let styles = AndroidConfig.Styles.assignStylesValue(mod.modResults, {
      add: true,
      parent: { name: 'Theme.App.SplashScreen', parent: 'AppTheme' },
      name: 'android:windowBackground',
      value: '@drawable/lytro_splash',
    });
    styles = AndroidConfig.Styles.assignStylesValue(styles, {
      add: true,
      parent: AndroidConfig.Styles.getAppThemeGroup(),
      name: 'android:windowBackground',
      value: '@color/splashscreen_background',
    });
    mod.modResults = styles;
    return mod;
  });
  return withDangerousMod(config, [
    'android',
    (mod) => {
      const res = path.join(mod.modRequest.platformProjectRoot, 'app', 'src', 'main', 'res');
      fs.mkdirSync(path.join(res, 'drawable'), { recursive: true });
      fs.mkdirSync(path.join(res, 'values-v31'), { recursive: true });
      fs.writeFileSync(path.join(res, 'drawable', 'lytro_splash_icon.xml'), ICON);
      fs.writeFileSync(path.join(res, 'drawable', 'lytro_splash.xml'), WINDOW);
      fs.writeFileSync(path.join(res, 'values-v31', 'styles.xml'), V31_STYLES);
      return mod;
    },
  ]);
}

module.exports = withSplash;

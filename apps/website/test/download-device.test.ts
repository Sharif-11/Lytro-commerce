import { describe, expect, it } from 'vitest';
import {
  APP_INSTALL_STEPS,
  APP_PAGE,
  downloadAddress,
  isInAppBrowser,
  takesApk,
} from '../src/lib/downloads/device';

// SITE-PAGES-DESIGN §6b: where the seller app's download buttons go, by the browser's own user agent.
const FILE = 'https://download.lytro.app/seller/lytro-1.0.3.apk';

const AGENTS = {
  androidChrome:
    'Mozilla/5.0 (Linux; Android 14; SM-A155F) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36',
  samsungInternet:
    'Mozilla/5.0 (Linux; Android 13; SM-A145F) AppleWebKit/537.36 (KHTML, like Gecko) SamsungBrowser/25.0 Chrome/121.0.0.0 Mobile Safari/537.36',
  androidFacebook:
    'Mozilla/5.0 (Linux; Android 14; SM-A155F Build/UP1A.231005.007; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/131.0.6778.39 Mobile Safari/537.36 [FB_IAB/FB4A;FBAV/491.0.0.58.109;]',
  androidMessenger:
    'Mozilla/5.0 (Linux; Android 13; Redmi Note 12 Build/TKQ1.221114.001; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/130.0.6723.107 Mobile Safari/537.36 [FB_IAB/Orca-Android;FBAV/480.0.0.47.109;]',
  androidInstagram:
    'Mozilla/5.0 (Linux; Android 14; SM-A155F Build/UP1A.231005.007; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/131.0.6778.39 Mobile Safari/537.36 Instagram 358.0.0.51.97 Android',
  iphoneSafari:
    'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1',
  iphoneFacebook:
    'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/22B83 [FBAN/FBIOS;FBAV/490.0.0.36.106;FBBV/676452313;FBDV/iPhone14,5]',
  windowsChrome:
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
  mac: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Safari/605.1.15',
};

describe('the download buttons, by device', () => {
  it.each([
    ['an Android phone in Chrome', AGENTS.androidChrome],
    ['an Android phone in Samsung Internet', AGENTS.samsungInternet],
  ])('give %s the newest file at once', (_name, agent) => {
    expect(takesApk(agent)).toBe(true);
    expect(downloadAddress(agent, FILE)).toBe(FILE);
  });

  it.each([
    ['a computer', AGENTS.windowsChrome],
    ['a Mac (or an iPad, which says it is one)', AGENTS.mac],
    ['an iPhone', AGENTS.iphoneSafari],
    ["Facebook's own browser on Android", AGENTS.androidFacebook],
    ["Messenger's own browser on Android", AGENTS.androidMessenger],
    ["Instagram's own browser on Android", AGENTS.androidInstagram],
    ["Facebook's own browser on an iPhone", AGENTS.iphoneFacebook],
  ])('send %s to the app page', (_name, agent) => {
    expect(takesApk(agent)).toBe(false);
    expect(downloadAddress(agent, FILE)).toBe(APP_PAGE);
  });

  it('send everyone to the app page when there is no file to offer', () => {
    expect(downloadAddress(AGENTS.androidChrome, null)).toBe(APP_PAGE);
  });

  it('point "How to install?" at the steps on the app page', () => {
    expect(APP_PAGE).toBe('/app');
    expect(APP_INSTALL_STEPS).toBe('/app#install');
  });
});

describe("the note for Facebook's, Messenger's and Instagram's browsers", () => {
  it.each([
    ['Facebook on Android', AGENTS.androidFacebook],
    ['Messenger on Android', AGENTS.androidMessenger],
    ['Instagram on Android', AGENTS.androidInstagram],
    ['Facebook on an iPhone', AGENTS.iphoneFacebook],
  ])('shows inside %s', (_name, agent) => {
    expect(isInAppBrowser(agent)).toBe(true);
  });

  it.each([
    ['Chrome on Android', AGENTS.androidChrome],
    ['Safari on an iPhone', AGENTS.iphoneSafari],
    ['a computer', AGENTS.windowsChrome],
  ])('stays hidden in %s', (_name, agent) => {
    expect(isInAppBrowser(agent)).toBe(false);
  });
});

import { describe, expect, it, vi } from 'vitest';

// The words read the app's language from i18n.ts, which reaches Expo's storage; the tests read Bangla.
vi.mock('../src/i18n', () => ({ currentLanguage: () => 'bn' }));
// The update hook's storage and Play's module are native; only the rule is tested here.
vi.mock('expo-secure-store', () => ({}));
vi.mock('../modules/lytro-updates/src', () => ({}));
vi.mock('@react-native-community/netinfo', () => ({ default: {} }));

const { updateStep } = await import('../src/lib/app-update');
const { previewNet } = await import('../src/lib/net');
const { hw } = await import('../src/hub/words');

describe('C-92: a newer Lytro from Play', () => {
  it('shows the card for an update already downloaded', () => {
    expect(updateStep({ state: 'ready' }, null)).toBe('ready');
    expect(updateStep({ state: 'ready' }, '41')).toBe('ready');
  });

  it("offers Play's sheet once a version, and nothing without an update", () => {
    expect(updateStep({ state: 'available', versionCode: 42 }, null)).toBe('ask');
    expect(updateStep({ state: 'available', versionCode: 42 }, '41')).toBe('ask');
    expect(updateStep({ state: 'available', versionCode: 42 }, '42')).toBe('none');
    expect(updateStep({ state: 'none' }, null)).toBe('none');
  });
});

describe('C-94…C-97: no internet', () => {
  it("draws a preview's state under the page's header", () => {
    expect(previewNet('offline')).toMatchObject({ online: false, back: false, pageBars: true });
    expect(previewNet('back')).toMatchObject({ online: true, back: true, pageBars: true });
  });

  it("says the sketch's words", () => {
    expect(hw('netOffT')).toBe('ইন্টারনেট নেই');
    expect(hw('netOffD')).toBe('আগে লোড হওয়া তথ্য দেখা যাচ্ছে');
    expect(hw('netBackT')).toBe('আবার অনলাইন');
    expect(hw('offlinePageD')).toBe('এই পেজটা এখনো লোড হয়নি। ইন্টারনেট ফিরলে নিজে থেকেই আসবে।');
    expect(`${hw('offlineSaveB')} ${hw('offlineSave')}`).toBe(
      'ইন্টারনেট নেই। যা লিখেছেন তা এই পেজে আছে। ইন্টারনেট ফিরলে সেভ করুন।',
    );
    expect(hw('updateReadyT')).toBe('লিট্রোর নতুন আপডেট রেডি');
  });
});

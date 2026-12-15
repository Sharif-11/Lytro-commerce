import { describe, expect, it } from 'vitest';
import { ERROR_MESSAGE_KEYS } from '@lytronix/api-client';
import { UI_DICTIONARY_KEYS } from '@lytronix/ui';
import bn from '../src/i18n/locales/bn.json';
import en from '../src/i18n/locales/en.json';
import homeBn from '../src/i18n/locales/home/bn.json';
import homeEn from '../src/i18n/locales/home/en.json';
import menuBn from '../src/i18n/locales/menu/bn.json';
import menuEn from '../src/i18n/locales/menu/en.json';
import moneyBn from '../src/i18n/locales/money/bn.json';
import moneyEn from '../src/i18n/locales/money/en.json';
import onboardingBn from '../src/i18n/locales/onboarding/bn.json';
import onboardingEn from '../src/i18n/locales/onboarding/en.json';
import ordersBn from '../src/i18n/locales/orders/bn.json';
import ordersEn from '../src/i18n/locales/orders/en.json';
import shellBn from '../src/i18n/locales/shell/bn.json';
import shellEn from '../src/i18n/locales/shell/en.json';
import shopBn from '../src/i18n/locales/shop/bn.json';
import shopEn from '../src/i18n/locales/shop/en.json';
import tutorialsBn from '../src/i18n/locales/tutorials/bn.json';

function keysOf(value: unknown, prefix = ''): string[] {
  if (typeof value !== 'object' || value === null) return [prefix];
  return Object.entries(value).flatMap(([key, child]) =>
    keysOf(child, prefix ? `${prefix}.${key}` : key),
  );
}

describe('dictionaries', () => {
  it('carry every key the shared components and error fallbacks read', () => {
    for (const dictionary of [bn, en]) {
      expect(keysOf(dictionary)).toEqual(
        expect.arrayContaining([...ERROR_MESSAGE_KEYS, ...UI_DICTIONARY_KEYS]),
      );
    }
  });

  it('say everything in both languages, in each rebuilt namespace (I18N-01)', () => {
    for (const [bangla, english] of [
      [shellBn, shellEn],
      [homeBn, homeEn],
      [menuBn, menuEn],
      [shopBn, shopEn],
      [moneyBn, moneyEn],
      [onboardingBn, onboardingEn],
      [ordersBn, ordersEn],
    ]) {
      expect(keysOf(english).sort()).toEqual(keysOf(bangla).sort());
    }
  });

  // Small-fixes batch 5 (the Bangla pass): choosing is সিলেক্ট করুন, as the app says it, never বাছুন.
  it('never say বাছুন in Bangla', () => {
    const bangla = [
      bn,
      shellBn,
      homeBn,
      menuBn,
      shopBn,
      moneyBn,
      onboardingBn,
      ordersBn,
      tutorialsBn,
    ];
    const found = bangla.flatMap((dictionary) =>
      textsOf(dictionary).filter((text) => text.includes('বাছুন')),
    );
    expect(found).toEqual([]);
  });
});

/** Every text in a dictionary, however deep. */
function textsOf(value: unknown): string[] {
  if (typeof value === 'string') return [value];
  if (typeof value !== 'object' || value === null) return [];
  return Object.values(value as Record<string, unknown>).flatMap(textsOf);
}

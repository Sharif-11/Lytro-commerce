import { describe, expect, it } from 'vitest';
import {
  installStepShows,
  sampleOrderNumber,
  supportContactCard,
  supportStepShows,
  takesWelcome,
  WELCOME_LOAD_MS,
} from '../src/lib/welcome';

// ONBOARDING-FLOW-DESIGN §7.6 (the owner, 2026-12-02): who the shop-first tour is for, and how long the shop may take.
describe('the shop-first tour', () => {
  it("is the owner's, while the shop shows its samples on its Lytro address", () => {
    expect(takesWelcome(true, { sampleProducts: true, ownDomain: null })).toBe(true);
  });

  it('is never staff’s, nor a shop’s without the samples (older, or removed), nor one on its own domain', () => {
    expect(takesWelcome(false, { sampleProducts: true, ownDomain: null })).toBe(false);
    expect(takesWelcome(true, { sampleProducts: false, ownDomain: null })).toBe(false);
    expect(takesWelcome(true, { sampleProducts: true, ownDomain: 'megh.com' })).toBe(false);
  });

  it('waits ten seconds for the shop to draw', () => {
    expect(WELCOME_LOAD_MS).toBe(10_000);
  });
});

// §7.7, §7.8 (the owner, 2026-12-02 and 03): the install step's browsers, the support step, its contact card, and the
// sample notification's number.
describe('the tour after the logo', () => {
  it('shows the install step on a phone that can install, never on a computer or inside an iPhone’s Facebook', () => {
    expect(installStepShows('offer')).toBe(true);
    expect(installStepShows('menu')).toBe(true);
    expect(installStepShows('iphone')).toBe(true);
    expect(installStepShows('open-in-chrome')).toBe(true);
    expect(installStepShows('iphone-in-app')).toBe(false);
    expect(installStepShows(null)).toBe(false);
  });

  it('shows the support step only when the help line has a WhatsApp', () => {
    expect(supportStepShows({ whatsapp: '01711223344' })).toBe(true);
    expect(supportStepShows({ whatsapp: null })).toBe(false);
    expect(supportStepShows(undefined)).toBe(false);
  });

  it('saves Lytro’s support as a contact a phone finds by typing Lytro, its number in full', () => {
    const card = supportContactCard('+8801711223344', 'https://lytro.app');
    expect(card.split('\r\n')).toEqual([
      'BEGIN:VCARD',
      'VERSION:3.0',
      'N:;Lytro সাপোর্ট;;;',
      'FN:Lytro সাপোর্ট',
      'ORG:Lytro',
      'TEL;TYPE=CELL:+8801711223344',
      'URL:https://lytro.app',
      'END:VCARD',
      '',
    ]);
  });

  it('numbers the sample notification as today’s first order, by Dhaka’s day', () => {
    // 2026-12-02 20:00 UTC is already the 3rd in Dhaka.
    expect(sampleOrderNumber(new Date('2026-12-02T20:00:00Z'))).toBe('261203-0001');
  });
});

import { describe, expect, it } from 'vitest';
import { takesWelcome, WELCOME_LOAD_MS } from '../src/lib/welcome';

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

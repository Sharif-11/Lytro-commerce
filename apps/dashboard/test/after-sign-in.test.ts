import { describe, expect, it } from 'vitest';
import { AfterSignInStore } from '../src/session/after-sign-in';

// ONBOARDING-FLOW-DESIGN §7.7: a hand-off Chrome couldn't trade keeps the shop and the place it was for, for one sign-in.
describe('the place a sign-in lands after a failed hand-off', () => {
  it('is given back once, then forgotten', () => {
    const store = new AfterSignInStore(sessionStorage);
    store.remember({ slug: 'megh', to: 'install' });
    expect(store.take()).toEqual({ slug: 'megh', to: 'install' });
    expect(store.take()).toBeNull();
  });

  it('keeps only a shop and one of its places, never anything else', () => {
    sessionStorage.setItem('lytro.after-sign-in', JSON.stringify({ slug: 'megh', to: '//evil' }));
    expect(new AfterSignInStore(sessionStorage).take()).toBeNull();
    sessionStorage.setItem('lytro.after-sign-in', 'not json');
    expect(new AfterSignInStore(sessionStorage).take()).toBeNull();
  });

  it('is simply absent where the browser keeps nothing', () => {
    const store = new AfterSignInStore(null);
    store.remember({ slug: 'megh', to: 'home' });
    expect(store.take()).toBeNull();
  });
});

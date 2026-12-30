import { ApiClientError } from '@lytronix/api-client';
import { describe, expect, it, vi } from 'vitest';

// The words read the app's language from i18n.ts, which reaches Expo's storage; the tests read Bangla.
vi.mock('../src/i18n', () => ({ currentLanguage: () => 'bn' }));

const link = await import('../src/shop-details/link-rules');
const { sw } = await import('../src/shop-details/words');
const notices = await import('../src/notices/rules');
const { routeOf } = await import('../src/hub/links');
const { otherShopOf } = await import('../src/lib/hubs');
const { PREVIEW_SCREENS, previewIdOf } = await import('../src/lib/preview-link');
type ShopLinkView = import('../src/shop-details/model').ShopLinkView;
type LinkCheck = import('../src/shop-details/link-rules').LinkCheck;

// SHOP-LINK-CHANGE-DESIGN's example: মেঘ ফ্যাশন's sign-up link from an email, changed on 29 Dec 2026.
const OLD = 'meghfashion981-gmail-com';
const NEW = 'megh-fashion';

function card(change: Partial<ShopLinkView> = {}): ShopLinkView {
  return {
    slug: OLD,
    owner: true,
    nextChangeOn: null,
    olds: [],
    holdDays: 30,
    waitDays: 90,
    ...change,
  };
}

const AFTER: ShopLinkView = card({
  slug: NEW,
  nextChangeOn: '2027-03-29',
  olds: [{ slug: OLD, lastDay: '2027-01-28' }],
});

describe('the live check, read here first (SLC-7, SLC-8)', () => {
  it('answers what needs no server: empty, an email or a web address, nothing usable, too short', () => {
    expect(link.readLocally('', card())).toEqual({ state: 'empty' });
    expect(link.readLocally('   ', card())).toEqual({ state: 'empty' });
    expect(link.readLocally('meghfashion981@gmail.com', card())).toEqual({ state: 'email' });
    expect(link.readLocally('https://www.facebook.com/profile', card())).toEqual({
      state: 'email',
    });
    expect(link.readLocally('www.meghfashion.com', card())).toEqual({ state: 'email' });
    expect(link.readLocally('m.me/meghfashion', card())).toEqual({ state: 'email' });
    expect(link.readLocally('★★★', card())).toEqual({ state: 'none' });
    expect(link.readLocally('mf', card())).toEqual({ state: 'short' });
  });

  it('knows the link the shop has now, however it is typed', () => {
    expect(link.readLocally('meghfashion981 gmail com', card())).toEqual({ state: 'same' });
    expect(link.readLocally('MeghFashion981-Gmail-Com', card())).toEqual({ state: 'same' });
  });

  it('offers an own old link still working as one to take back (SLC-11)', () => {
    expect(link.readLocally('meghfashion981 gmail com', AFTER)).toEqual({
      state: 'own_old',
      slug: OLD,
    });
  });

  it('asks the server about any other link, made the sign-up way (Bangla in English letters, a pasted link cut)', () => {
    expect(link.readLocally('Megh Fashion', card())).toEqual({ state: 'ask', slug: NEW });
    expect(link.readLocally('মেঘ ফ্যাশন', card())).toEqual({ state: 'ask', slug: NEW });
    expect(link.readLocally('https://megh.lytro.app/p/123', card())).toEqual({
      state: 'ask',
      slug: 'megh',
    });
    expect(link.readLocally('megh.lytro.app', card())).toEqual({ state: 'ask', slug: 'megh' });
    // Digits only are allowed.
    expect(link.readLocally('01711', card())).toEqual({ state: 'ask', slug: '01711' });
  });

  it("reads the server's answer", () => {
    expect(link.checkOf({ state: 'free', slug: NEW, suggestion: null })).toEqual({
      state: 'free',
      slug: NEW,
    });
    expect(link.checkOf({ state: 'own_old', slug: OLD, suggestion: null })).toEqual({
      state: 'own_old',
      slug: OLD,
    });
    expect(link.checkOf({ state: 'taken', slug: 'megh', suggestion: 'megh-2' })).toEqual({
      state: 'taken',
      suggestion: 'megh-2',
    });
    expect(link.checkOf({ state: 'taken', slug: 'megh', suggestion: null })).toEqual({
      state: 'taken',
      suggestion: null,
    });
    expect(link.checkOf({ state: 'reserved', slug: 'support', suggestion: null })).toEqual({
      state: 'reserved',
    });
    expect(link.checkOf({ state: 'same', slug: OLD, suggestion: null })).toEqual({
      state: 'same',
    });
    expect(link.checkOf({ state: 'short', slug: null, suggestion: null })).toEqual({
      state: 'short',
    });
  });
});

describe('the line under the box, in the web’s words', () => {
  const line = (check: LinkCheck) => link.lineOf(check);
  it('says the link a free name makes, in green with ✓', () => {
    expect(line({ state: 'free', slug: NEW })).toEqual({
      tone: 'will',
      host: 'megh-fashion.lytro.app',
    });
    expect(line({ state: 'own_old', slug: OLD })).toEqual({
      tone: 'will',
      host: 'meghfashion981-gmail-com.lytro.app',
    });
    expect(sw('linkWill')).toBe('লিংক হবে:');
    expect(link.toneOf({ state: 'free', slug: NEW })).toBe('ok');
  });

  it('says each refusal in red', () => {
    expect(line({ state: 'taken', suggestion: 'megh-2' })).toEqual({
      tone: 'bad',
      text: 'এই নাম আরেকটা শপ নিয়ে নিয়েছে।',
    });
    expect(line({ state: 'reserved' })).toEqual({
      tone: 'bad',
      text: 'এই নামটা নেওয়া যাবে না, অন্য নাম দিন।',
    });
    expect(line({ state: 'short' })).toEqual({ tone: 'bad', text: 'কমপক্ষে 3টা অক্ষর দিন।' });
    expect(line({ state: 'email' })).toEqual({
      tone: 'bad',
      text: 'ইমেইল বা ফেসবুক লিংক নয়, শপের নাম দিন।',
    });
    expect(line({ state: 'none' })).toEqual({ tone: 'bad', text: 'অন্য নাম লিখুন।' });
    expect(line({ state: 'failed', text: 'ইন্টারনেট নেই' })).toEqual({
      tone: 'bad',
      text: 'ইন্টারনেট নেই',
    });
    expect(link.toneOf({ state: 'reserved' })).toBe('bad');
  });

  it('says the current link quietly, and nothing while empty or being checked', () => {
    expect(line({ state: 'same' })).toEqual({ tone: 'quiet', text: 'এটাই এখনকার লিংক।' });
    expect(link.toneOf({ state: 'same' })).toBeNull();
    expect(line({ state: 'empty' })).toBeNull();
    expect(line({ state: 'checking', slug: NEW })).toBeNull();
    expect(link.toneOf({ state: 'checking', slug: NEW })).toBeNull();
  });

  it('offers ONE free link beside a taken name, and none beside the rest', () => {
    expect(link.suggestionOf({ state: 'taken', suggestion: 'megh-2' })).toBe('megh-2');
    expect(link.suggestionOf({ state: 'taken', suggestion: null })).toBeNull();
    expect(link.suggestionOf({ state: 'reserved' })).toBeNull();
  });
});

describe('the change page’s Save and its confirm (SLC-7, SLC-9, SLC-11)', () => {
  it('is on only for a free link outside the wait, and for an own old link even inside it', () => {
    expect(link.pageSaveOn({ state: 'free', slug: NEW }, card())).toBe(true);
    expect(link.pageSaveOn({ state: 'free', slug: NEW }, AFTER)).toBe(false);
    expect(link.pageSaveOn({ state: 'own_old', slug: OLD }, AFTER)).toBe(true);
    for (const off of [
      { state: 'empty' },
      { state: 'checking', slug: NEW },
      { state: 'same' },
      { state: 'taken', suggestion: 'megh-2' },
      { state: 'reserved' },
      { state: 'short' },
      { state: 'email' },
      { state: 'none' },
      { state: 'failed', text: 'x' },
    ] as LinkCheck[])
      expect(link.pageSaveOn(off, card())).toBe(false);
  });

  it('asks "লিংক বদলাবেন?" for a new link and "আগের লিংক ফিরিয়ে আনবেন?" for an old one', () => {
    expect(link.confirmOf({ state: 'free', slug: NEW })).toEqual({
      title: 'লিংক বদলাবেন?',
      toLabel: 'নতুন',
      yes: 'হ্যাঁ, বদলান',
    });
    expect(link.confirmOf(link.takeBackOf({ slug: NEW }))).toEqual({
      title: 'আগের লিংক ফিরিয়ে আনবেন?',
      toLabel: 'আবার',
      yes: 'হ্যাঁ, ফিরিয়ে আনুন',
    });
    expect(sw('linkUseNew')).toBe('ফেসবুক পেজ, পোস্ট এবং অ্যাডে সবসময় নতুন লিংক ব্যবহার করুন।');
    expect(sw('linkWaitNote', { days: 90 })).toBe('একবার বদলালে আবার বদলাতে পারবেন 90 দিন পর।');
  });
});

describe("F-07's link block (SL-01, SL-10, SL-11, SL-12)", () => {
  it('gives the owner who never changed it the button, on', () => {
    expect(link.blockOf(card(), 'x', { tip: false, readOnly: false })).toEqual({
      slug: OLD,
      host: 'meghfashion981-gmail-com.lytro.app',
      tip: false,
      olds: [],
      action: 'open',
      nextOn: null,
      staff: false,
    });
  });

  it('after a change: the tip, the old link with its last day, the button off and the next change’s date', () => {
    const block = link.blockOf(AFTER, 'x', { tip: true, readOnly: false });
    expect(block).toEqual({
      slug: NEW,
      host: 'megh-fashion.lytro.app',
      tip: true,
      olds: [{ slug: OLD, host: 'meghfashion981-gmail-com.lytro.app', until: '28 Jan 2027' }],
      action: 'wait',
      nextOn: '29 Mar 2027',
      staff: false,
    });
    expect(sw('linkOldUntil', { date: '28 Jan 2027' })).toBe(
      'পুরনো লিংক 28 Jan 2027 পর্যন্ত কাজ করবে।',
    );
    expect(sw('linkTakeBack')).toBe('ফিরিয়ে আনুন');
    expect(link.nextOnParts('29 Mar 2027')).toEqual({
      before: 'আবার বদলাতে পারবেন 29 Mar 2027 থেকে; আগে দরকার হলে ',
      support: 'লিট্রো সাপোর্টে',
      after: ' বলুন।',
    });
    // A later visit: the same, without the tip (SL-11).
    expect(link.blockOf(AFTER, 'x', { tip: false, readOnly: false }).tip).toBe(false);
  });

  it('keeps the button on beside an old link when there is no wait (a change by Lytro starts none)', () => {
    const block = link.blockOf(
      card({ slug: NEW, olds: [{ slug: OLD, lastDay: '2027-01-28' }] }),
      'x',
      {
        tip: false,
        readOnly: false,
      },
    );
    expect(block.action).toBe('open');
    expect(block.olds).toHaveLength(1);
  });

  it('shows staff the link and their line, with no button and no old links (SLC-1)', () => {
    expect(link.blockOf({ ...AFTER, owner: false }, 'x', { tip: true, readOnly: false })).toEqual({
      slug: NEW,
      host: 'megh-fashion.lytro.app',
      tip: false,
      olds: [],
      action: 'none',
      nextOn: null,
      staff: true,
    });
    expect(sw('linkOwnerOnly')).toBe('লিংক শুধু শপের মালিক বদলাতে পারবেন।');
  });

  it('keeps a read-only shop’s button off (SLC-20), and shows the app’s link before the card is read', () => {
    expect(link.blockOf(card(), 'x', { tip: false, readOnly: true }).action).toBe('wait');
    expect(link.blockOf(null, NEW, { tip: false, readOnly: false })).toEqual({
      slug: NEW,
      host: 'megh-fashion.lytro.app',
      tip: false,
      olds: [],
      action: 'none',
      nextOn: null,
      staff: false,
    });
  });

  it('names the button in the owner’s words', () => {
    expect(sw('linkChange')).toBe('শপের লিংক পরিবর্তন করুন');
  });
});

describe('a new name takes its link along (SLC-19: SL-13…SL-16)', () => {
  const follow = (typedName: string, nameCheck: LinkCheck, over: Partial<ShopLinkView> = {}) =>
    link.followOf({
      card: card(over),
      readOnly: false,
      savedName: 'মেঘ ফ্যাশন',
      typedName,
      nameCheck,
    });

  it('says nothing for the same name, a blank one, one that makes the link the shop has, or staff', () => {
    expect(follow('মেঘ ফ্যাশন', { state: 'empty' })).toEqual({ kind: 'none' });
    expect(follow(' মেঘ ফ্যাশন ', { state: 'empty' })).toEqual({ kind: 'none' });
    expect(follow('', { state: 'empty' })).toEqual({ kind: 'none' });
    expect(follow('Meghfashion981 Gmail Com', { state: 'same' })).toEqual({ kind: 'none' });
    expect(follow('মেঘ ফ্যাশন হাউস', { state: 'free', slug: 'x' }, { owner: false })).toEqual({
      kind: 'none',
    });
    expect(
      link.followOf({
        card: card(),
        readOnly: true,
        savedName: 'মেঘ ফ্যাশন',
        typedName: 'মেঘ ফ্যাশন হাউস',
        nameCheck: { state: 'free', slug: 'megh-fashion-house' },
      }),
    ).toEqual({ kind: 'none' });
    expect(
      link.followOf({
        card: null,
        readOnly: false,
        savedName: 'মেঘ ফ্যাশন',
        typedName: 'মেঘ ফ্যাশন হাউস',
        nameCheck: { state: 'empty' },
      }),
    ).toEqual({ kind: 'none' });
  });

  it('inside the wait: the date only, and the name saves alone', () => {
    const wait = follow('মেঘ ফ্যাশন হাউস', { state: 'empty' }, { nextChangeOn: '2027-03-29' });
    expect(wait).toEqual({ kind: 'wait', date: '29 Mar 2027' });
    expect(sw('linkFollowWait', { date: '29 Mar 2027' })).toBe(
      'লিংক এখন বদলাবে না, আবার বদলাতে পারবেন 29 Mar 2027 থেকে।',
    );
    expect(link.followSaveOn(wait, false, { state: 'empty' })).toBe(true);
    expect(
      link.followAddress(wait, false, 'মেঘ ফ্যাশন হাউস', { typed: '', check: { state: 'empty' } }),
    ).toBeUndefined();
  });

  it('a free link: it changes too, Save on, the name sent as typed; "পুরনো লিংকই রাখুন" keeps the link', () => {
    const free = follow('মেঘ ফ্যাশন হাউস', { state: 'free', slug: 'megh-fashion-house' });
    expect(free).toEqual({ kind: 'free', slug: 'megh-fashion-house' });
    expect(link.followSaveOn(free, false, { state: 'empty' })).toBe(true);
    const box = { typed: '', check: { state: 'empty' } as LinkCheck };
    expect(link.followAddress(free, false, ' মেঘ ফ্যাশন হাউস ', box)).toBe('মেঘ ফ্যাশন হাউস');
    expect(link.followSlug(free, false, box.check)).toBe('megh-fashion-house');
    expect(link.followAddress(free, true, 'মেঘ ফ্যাশন হাউস', box)).toBeUndefined();
    expect(link.followSlug(free, true, box.check)).toBeNull();
    expect(sw('linkFollows')).toBe('শপের লিংকও বদলে যাবে:');
    expect(sw('linkKeep')).toBe('পুরনো লিংকই রাখুন');
    expect(sw('savedLink', { host: 'megh-fashion-house.lytro.app' })).toBe(
      'সেভ হয়েছে · শপের লিংক এখন megh-fashion-house.lytro.app',
    );
  });

  it('an own old link still working is offered like a free one (it takes it back)', () => {
    expect(
      follow(
        'Meghfashion981 Gmail Com',
        { state: 'own_old', slug: OLD },
        {
          slug: NEW,
          olds: [{ slug: OLD, lastDay: '2027-01-28' }],
        },
      ),
    ).toEqual({ kind: 'free', slug: OLD });
  });

  it('Save waits while the new name’s link is being checked', () => {
    const checking = follow('মেঘ ফ্যাশন হাউস', { state: 'checking', slug: 'megh-fashion-house' });
    expect(checking).toEqual({ kind: 'checking' });
    expect(link.followSaveOn(checking, false, { state: 'empty' })).toBe(false);
    expect(link.followSaveOn(checking, true, { state: 'empty' })).toBe(false);
  });

  it('a taken link: the message, ONE free link, the box; Save off until one is picked or typed, or kept (Q9)', () => {
    const taken = follow('মেঘ', { state: 'taken', suggestion: 'megh-2' });
    expect(taken).toEqual({
      kind: 'problem',
      check: { state: 'taken', suggestion: 'megh-2' },
      suggestion: 'megh-2',
    });
    expect(link.followSaveOn(taken, false, { state: 'empty' })).toBe(false);
    expect(link.followSaveOn(taken, false, { state: 'taken', suggestion: 'megh-3' })).toBe(false);
    expect(link.followSaveOn(taken, false, { state: 'checking', slug: 'megh-2' })).toBe(false);
    expect(link.followSaveOn(taken, true, { state: 'empty' })).toBe(true);
    // The chip put megh-2 in the box; its check says free.
    const picked = { typed: 'megh-2', check: { state: 'free', slug: 'megh-2' } as LinkCheck };
    expect(link.followSaveOn(taken, false, picked.check)).toBe(true);
    expect(link.followAddress(taken, false, 'মেঘ', picked)).toBe('megh-2');
    expect(link.followSlug(taken, false, picked.check)).toBe('megh-2');
    // "Megh BD" typed in the box (slc-name-typed).
    const typed = { typed: ' Megh BD ', check: { state: 'free', slug: 'megh-bd' } as LinkCheck };
    expect(link.followAddress(taken, false, 'মেঘ', typed)).toBe('Megh BD');
    // Kept: the name saves alone.
    expect(link.followAddress(taken, true, 'মেঘ', typed)).toBeUndefined();
  });

  it('a reserved link or a name nothing can be made from: the reason, no suggestion, the box', () => {
    expect(follow('Support', { state: 'reserved' })).toEqual({
      kind: 'problem',
      check: { state: 'reserved' },
      suggestion: null,
    });
    expect(follow('★★★', { state: 'none' })).toEqual({
      kind: 'problem',
      check: { state: 'none' },
      suggestion: null,
    });
  });
});

describe('a refused change (409 inside the wait, a taken name on its field)', () => {
  it('reads the card and checks again', () => {
    expect(link.readsCardAgain(new ApiClientError('conflict', 'wait', {}, 409))).toBe(true);
    expect(
      link.readsCardAgain(
        new ApiClientError(
          'validation_error',
          'taken',
          { fields: [{ field: 'address', problem: 'taken', message: 'x' }] },
          400,
        ),
      ),
    ).toBe(true);
    expect(link.readsCardAgain(new ApiClientError('validation_error', 'x', {}, 400))).toBe(false);
    expect(link.readsCardAgain(new ApiClientError('forbidden', 'owner', {}, 403))).toBe(true);
    expect(link.readsCardAgain(new ApiClientError('internal_error', 'x', {}, 500))).toBe(false);
    expect(link.readsCardAgain(new Error('offline'))).toBe(false);
  });

  it('leaves a taken name to the line under the box, which says it after the check', () => {
    const taken = new ApiClientError(
      'validation_error',
      'x',
      {
        fields: [
          { field: 'address', problem: 'taken', message: 'এই নাম আরেকটা শপ নিয়ে নিয়েছে।' },
        ],
      },
      400,
    );
    expect(link.onlyAddressRefused(taken)).toBe(true);
    const phone = new ApiClientError(
      'validation_error',
      'x',
      { fields: [{ field: 'contactPhone', problem: 'invalid_format', message: 'x' }] },
      400,
    );
    expect(link.onlyAddressRefused(phone)).toBe(false);
    expect(link.onlyAddressRefused(new ApiClientError('conflict', 'wait', {}, 409))).toBe(false);
  });
});

describe('the notices and the activity log (SL-18, SLC-18)', () => {
  it('opens F-07 from the bell’s link and from the push’s', () => {
    expect(routeOf(NEW, '/settings/shop')).toEqual({ screen: 'ShopDetails' });
    expect(routeOf(NEW, `/${NEW}/settings/shop`)).toEqual({ screen: 'ShopDetails' });
  });

  it('knows a push naming the shop’s new link while the app still has the old one', () => {
    expect(otherShopOf(OLD, `/${NEW}/settings/shop`)).toBe(NEW);
    expect(otherShopOf(NEW, `/${NEW}/settings/shop`)).toBeNull();
    expect(otherShopOf(NEW, `/${NEW}?chat=open`)).toBeNull();
    expect(otherShopOf(NEW, '/')).toBeNull();
  });

  it('writes the change with both links whole, and no detail repeating them', () => {
    const entry = {
      id: 'e',
      actorType: 'user',
      actorId: 'u',
      actorName: 'রুমানা',
      action: 'shop_link_changed',
      targetType: 'tenant',
      targetId: 't',
      result: 'success',
      summary: { from: OLD, to: NEW, takeBack: false, by: 'owner' },
      createdAt: '2026-12-29T04:00:00.000Z',
    };
    expect(notices.sentenceOf(entry)).toBe(
      'শপের লিংক বদলানো হয়েছে: meghfashion981-gmail-com.lytro.app → megh-fashion.lytro.app',
    );
    expect(notices.detailOf(entry)).toBeNull();
    // Other entries keep their detail.
    expect(notices.detailOf({ summary: { from: 4, to: 6 } })).toBe('4 → 6');
  });
});

describe('the preview build (compare/)', () => {
  it('opens every SL screen by its sketch id', () => {
    const ids = Array.from({ length: 19 }, (_, n) => `SL-${String(n + 1).padStart(2, '0')}`);
    for (const id of ids) {
      expect(PREVIEW_SCREENS).toContain(id);
      expect(previewIdOf(`lytro://preview/${id}`)).toBe(id);
    }
  });
});

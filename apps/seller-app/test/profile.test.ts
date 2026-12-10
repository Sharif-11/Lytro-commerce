import { describe, expect, it, vi } from 'vitest';

// The words read the app's language from i18n.ts, which reaches Expo's storage; the tests read Bangla.
vi.mock('../src/i18n', () => ({ currentLanguage: () => 'bn' }));

const tutorials = await import('../src/tutorials/rules');
const profile = await import('../src/profile/rules');
type TutorialsView = import('../src/tutorials/model').TutorialsView;
type Identity = import('../src/profile/model').Identity;

function view(change: Partial<TutorialsView> = {}): TutorialsView {
  const video = (seconds: number) => ({
    url: 'https://media.lytro.app/platform/tutorials/x.mp4',
    coverUrl: 'https://media.lytro.app/platform/tutorials/x.jpg',
    durationSeconds: seconds,
    version: 1,
  });
  return {
    parts: [
      { key: '01-shop-setup', watched: true, video: video(125) },
      { key: '02-categories', watched: false, video: video(160) },
      { key: '03-add-product', watched: false, video: null },
      { key: '06a-boost', watched: false, video: video(61) },
    ],
    dismissed: [],
    playlistUrl: null,
    ...change,
  };
}

describe('tutorials (F-34, F-35)', () => {
  it('lists every part in the series order, with Latin digits', () => {
    const rows = tutorials.tutorialRows(view(), 'bn');
    expect(rows).toHaveLength(14);
    expect(rows.map((row) => row.key).slice(0, 6)).toEqual([
      '01-shop-setup',
      '02-categories',
      '03-add-product',
      '04-share-links',
      '05-meta-pixel',
      '06a-boost',
    ]);
    expect(rows[0]).toMatchObject({ part: '1', name: 'শপ সাজানো', length: '2:05', watched: true });
    expect(rows[5]).toMatchObject({ part: '6ক', length: '1:01', playable: true });
    expect(tutorials.tutorialRows(view(), 'en')[5]).toMatchObject({
      part: '6a',
      name: 'Boosting a product',
    });
  });

  it('greys a part with no file, and one the server does not list yet', () => {
    const rows = tutorials.tutorialRows(view(), 'bn');
    expect(rows[2]).toMatchObject({ playable: false, length: null, cover: null, watched: false });
    expect(rows[3]).toMatchObject({ key: '04-share-links', playable: false });
  });

  it('ticks only what this person watched, and counts the new ones with a file', () => {
    const rows = tutorials.tutorialRows(view(), 'bn');
    expect(rows.filter((row) => row.watched).map((row) => row.key)).toEqual(['01-shop-setup']);
    expect(tutorials.newCount(view())).toBe(2);
    const marked = tutorials.markedWatched(view(), '02-categories');
    expect(tutorials.newCount(marked)).toBe(1);
    expect(tutorials.tutorialRows(marked, 'bn')[1]?.watched).toBe(true);
  });

  it('writes a length or a moment as m:ss', () => {
    expect(tutorials.lengthText(192)).toBe('3:12');
    expect(tutorials.lengthText(73.4)).toBe('1:13');
    expect(tutorials.lengthText(7)).toBe('0:07');
    expect(tutorials.lengthText(0)).toBe('0:00');
    expect(tutorials.lengthText(-3)).toBe('0:00');
    expect(tutorials.lengthText(Number.NaN)).toBe('0:00');
    expect(tutorials.lengthText(600)).toBe('10:00');
  });

  it('counts a video watched past 90% or at its end', () => {
    expect(tutorials.countsAsWatched(172, 192, false)).toBe(false);
    expect(tutorials.countsAsWatched(173, 192, false)).toBe(true);
    expect(tutorials.countsAsWatched(3, 192, true)).toBe(true);
    expect(tutorials.countsAsWatched(10, 0, false)).toBe(false);
  });

  it('offers the next part that has a file', () => {
    expect(tutorials.nextPlayable(view(), '01-shop-setup')?.key).toBe('02-categories');
    // 03 has no file, 04 and 05 aren't listed: 6ক is next.
    expect(tutorials.nextPlayable(view(), '02-categories')?.key).toBe('06a-boost');
    expect(tutorials.nextPlayable(view(), '06a-boost')).toBeNull();
    expect(tutorials.nextPlayable(view(), 'nope')).toBeNull();
  });

  it('draws the progress and reads the player page', () => {
    expect(tutorials.progressOf(73, 192)).toBeCloseTo(0.38, 2);
    expect(tutorials.progressOf(500, 192)).toBe(1);
    expect(tutorials.progressOf(5, 0)).toBe(0);
    expect(tutorials.mediaUrl('/media/x.mp4', 'https://app.lytro.app/')).toBe(
      'https://app.lytro.app/media/x.mp4',
    );
    expect(tutorials.mediaUrl('https://media.lytro.app/x.mp4', 'https://app.lytro.app')).toBe(
      'https://media.lytro.app/x.mp4',
    );
    expect(
      tutorials.readTick('{"type":"timeupdate","time":73,"length":192,"playing":true}'),
    ).toEqual({ type: 'timeupdate', time: 73, length: 192, playing: true, ended: false });
    expect(tutorials.readTick('{"type":"csrf"}')).toBeNull();
    expect(tutorials.readTick('not json')).toBeNull();
    const page = tutorials.playerPage('https://m/x.mp4?a=1&b=</script>', 'https://m/x.jpg');
    expect(page).toContain('playsinline');
    expect(page).not.toContain('</script>"');
  });
});

const phone: Identity = { id: 'p', kind: 'phone', value: '+8801711234567' };
const email: Identity = { id: 'e', kind: 'email', value: 'rumana.megh@gmail.com' };
const google: Identity = { id: 'g', kind: 'google', value: 'rumana.megh@gmail.com' };

describe('the ways to sign in (O-26, O-27)', () => {
  it('lists the phone, the email, then Google and Facebook as held or switched on', () => {
    const rows = profile.wayRows([google], ['google', 'facebook']);
    expect(rows.map((row) => [row.kind, row.value, row.action])).toEqual([
      ['phone', 'নেই', 'add'],
      ['email', 'নেই', 'add'],
      ['google', 'rumana.megh@gmail.com', 'remove'],
      ['facebook', 'কানেক্ট করা নেই', 'add'],
    ]);
    // Facebook off and not held: no row; Google held though switched off: its row stays.
    expect(profile.wayRows([google], []).map((row) => row.kind)).toEqual([
      'phone',
      'email',
      'google',
    ]);
  });

  it('keeps a phone (digits together) and removes an email', () => {
    const rows = profile.wayRows([phone, email], []);
    expect(rows[0]).toMatchObject({ value: '01711234567', action: 'none', latin: true });
    expect(rows[1]).toMatchObject({ value: 'rumana.megh@gmail.com', action: 'remove' });
  });

  it('never removes the last way', () => {
    expect(profile.removeStep([google])).toBe('only-way');
    expect(profile.removeStep([])).toBe('only-way');
    expect(profile.removeStep([google, email])).toBe('ask');
  });

  it('adds the email first, else a phone', () => {
    expect(profile.addFirst([google])).toBe('email');
    expect(profile.addFirst([email])).toBe('phone');
  });
});

describe('the account (F-36)', () => {
  it('says the ways held, in order', () => {
    expect(profile.waysLine([google, phone])).toBe('ফোন, Google');
    expect(profile.waysLine([google, email, phone])).toBe('ফোন, ইমেইল, Google');
    expect(profile.waysLine([])).toBe('নেই');
  });

  it('says the password is set with a phone, and how to turn it on without one', () => {
    expect(profile.passwordLine([phone], false)).toBe('দেওয়া আছে · বদলান');
    expect(profile.passwordLine([google], false)).toBe(
      'দেওয়া নেই · ফোন যোগ করলে পাসওয়ার্ড দিয়েও লগইন হবে',
    );
    expect(profile.passwordLine([], true)).toBe('দেওয়া আছে · বদলান');
  });

  it('heads the page with the name and the phone, digits together', () => {
    expect(profile.headOf('রুমানা আক্তার', [phone, email], null)).toEqual({
      title: 'রুমানা আক্তার',
      line: '01711234567',
    });
    expect(profile.headOf(null, [email], null)).toEqual({
      title: 'rumana.megh@gmail.com',
      line: null,
    });
    expect(profile.headOf('নাসির', [], '01812345678')).toEqual({
      title: 'নাসির',
      line: '01812345678',
    });
    expect(profile.initialOf('রুমানা আক্তার')).toBe('র');
    expect(profile.initialOf('nasir')).toBe('N');
    expect(profile.initialOf('  ')).toBeNull();
    expect(profile.initialOf(null)).toBeNull();
  });

  it('names the languages in their own words', () => {
    expect(profile.languageName('bn')).toBe('বাংলা');
    expect(profile.languageName('en')).toBe('English');
  });

  it('checks a new password as the web does', () => {
    expect(profile.checkPassword('megh2026')).toEqual({
      length: true,
      digit: true,
      notPhone: true,
    });
    expect(profile.checkPassword('meghfashion')).toMatchObject({ digit: false });
    expect(profile.checkPassword('mg2')).toMatchObject({ length: false });
    expect(profile.checkPassword('a'.repeat(20) + '1')).toMatchObject({ length: false });
    expect(profile.checkPassword('01711234567')).toMatchObject({ notPhone: false });
    expect(profile.checkPassword('+880 1711-234567')).toMatchObject({ notPhone: false });
    expect(profile.passwordReady('', 'megh2026')).toBe(false);
    expect(profile.passwordReady('old', 'megh2026')).toBe(true);
    expect(profile.passwordReady('old', 'megh')).toBe(false);
  });

  it('takes any email typed (the server checks it) and a six-digit code', () => {
    expect(profile.emailReady('  ')).toBe(false);
    expect(profile.emailReady('rumana@')).toBe(true);
    expect(profile.codeReady('48291')).toBe(false);
    expect(profile.codeReady('482913')).toBe(true);
    expect(profile.codeReady('48291a')).toBe(false);
  });

  it('writes a phone digits together, Bangla digits and +88 read', () => {
    expect(profile.phoneDigits('+880 1711-234567')).toBe('01711234567');
    expect(profile.phoneDigits('০১৭১১২৩৪৫৬৭')).toBe('01711234567');
  });
});

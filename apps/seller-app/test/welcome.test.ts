import { describe, expect, it } from 'vitest';
import {
  drawnPhotoHeight,
  foldedAfter,
  liveWays,
  photoHeight,
  photoRows,
  shownWays,
} from '../src/screens/sign-in/welcome-layout';

// SELLER-APP-DESIGN §3.6: the welcome with the phone (O-01b), while typing (O-01c), with Google and Facebook (O-01d).
const NOTHING_LIVE = {
  googleClientId: null,
  googleOnPhone: true,
  googleFailed: false,
  facebookListed: false,
  facebookSwitch: false,
};

describe('which ways in the welcome shows (O-01d)', () => {
  it('shows the Google row only once the server names its client for the app', () => {
    expect(liveWays(NOTHING_LIVE).google).toBe(false);
    expect(
      liveWays({ ...NOTHING_LIVE, googleClientId: '123-web.apps.googleusercontent.com' }).google,
    ).toBe(true);
  });

  it("hides the Google row on a build without Credential Manager, and after Google's sheet failed", () => {
    const configured = { ...NOTHING_LIVE, googleClientId: '123-web.apps.googleusercontent.com' };
    expect(liveWays({ ...configured, googleOnPhone: false }).google).toBe(false);
    expect(liveWays({ ...configured, googleFailed: true }).google).toBe(false);
  });

  it("keeps the Facebook row hidden while the app's switch is off, whatever the server lists", () => {
    expect(liveWays({ ...NOTHING_LIVE, facebookListed: true }).facebook).toBe(false);
    expect(liveWays({ ...NOTHING_LIVE, facebookSwitch: true }).facebook).toBe(false);
    expect(liveWays({ ...NOTHING_LIVE, facebookListed: true, facebookSwitch: true }).facebook).toBe(
      true,
    );
  });

  it('is O-01b with nothing live, and O-01d (shorter photos, no line) with either row', () => {
    expect(shownWays({ google: false, facebook: false }, false)).toEqual({
      google: false,
      facebook: false,
      compact: false,
    });
    expect(shownWays({ google: true, facebook: false }, false)).toEqual({
      google: true,
      facebook: false,
      compact: true,
    });
    expect(shownWays({ google: false, facebook: true }, false).compact).toBe(true);
  });

  it('folds the Google row away while typing; the Facebook row stays, a scroll away (O-01c)', () => {
    expect(shownWays({ google: true, facebook: true }, true)).toEqual({
      google: false,
      facebook: true,
      compact: true,
    });
  });
});

describe('the fold while the number is typed (O-01c)', () => {
  it('folds as the box is tapped and while the keyboard shows', () => {
    expect(foldedAfter('focus')).toBe(true);
    expect(foldedAfter('shown')).toBe(true);
  });

  it('brings the photos back when the keyboard closes, by Android back or by leaving the box', () => {
    expect(foldedAfter('hidden')).toBe(false);
    expect(foldedAfter('blur')).toBe(false);
  });
});

describe('the photo row on a short phone or a large display size', () => {
  it('is drawn at 226dp (O-01b) and 188dp (O-01d)', () => {
    expect(drawnPhotoHeight(false)).toBe(226);
    expect(drawnPhotoHeight(true)).toBe(188);
    expect(photoHeight(Number.POSITIVE_INFINITY, false)).toBe(226);
    expect(photoHeight(400, true)).toBe(188);
  });

  it('gives up height first, down to half, then leaves the rest to scrolling', () => {
    expect(photoHeight(180.6, false)).toBe(180);
    expect(photoHeight(40, false)).toBe(113);
    expect(photoHeight(-200, true)).toBe(94);
  });

  it('keeps the two rows in the drawn proportion', () => {
    expect(photoRows(226, false)).toEqual({ top: 118, bottom: 100 });
    expect(photoRows(188, true)).toEqual({ top: 98, bottom: 82 });
    const short = photoRows(117, false);
    expect(short.top + short.bottom + 8).toBeCloseTo(117);
    expect(short.top / short.bottom).toBeCloseTo(1.18);
  });
});

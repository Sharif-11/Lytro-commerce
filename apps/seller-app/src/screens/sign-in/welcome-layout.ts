/**
 * SELLER-APP-DESIGN §3.6: which ways in the welcome shows (O-01b, O-01d), and how it folds while the number is typed
 * (O-01c) or the phone is short. No React Native here, so the unit tests read the same rules the screen does.
 */

/** The ways in that are live: each row shows only then (O-01d), and the screen closes up around a hidden one. */
export interface LiveWays {
  google: boolean;
  facebook: boolean;
}

export function liveWays(input: {
  /** The web client ID the server names for the app's Google sign-in (GET /auth/providers), or null: not set up. */
  googleClientId: string | null;
  /** The app carries Android's Credential Manager (absent outside an Android build). */
  googleOnPhone: boolean;
  /** Credential Manager failed this session (the owner's Android client isn't registered yet, say): the row goes. */
  googleFailed: boolean;
  /** The server lists Facebook sign-in. */
  facebookListed: boolean;
  /** The app's own Facebook switch (config.ts), off until Meta is live again and O-04's hand-off is built. */
  facebookSwitch: boolean;
}): LiveWays {
  return {
    google: input.googleClientId !== null && input.googleOnPhone && !input.googleFailed,
    facebook: input.facebookSwitch && input.facebookListed,
  };
}

/** What the welcome draws: the rows, and whether it is O-01d's shorter layout. */
export interface ShownWays extends LiveWays {
  /** O-01d: the photo row is shorter and the line under the words goes, so the rows fit. */
  compact: boolean;
}

/**
 * O-01b with no way live; O-01d with one or both. While the number is typed (O-01c) the Google row folds away with the
 * photos; the Facebook row stays, under the password link, a scroll away.
 */
export function shownWays(live: LiveWays, folded: boolean): ShownWays {
  return {
    google: live.google && !folded,
    facebook: live.facebook,
    compact: live.google || live.facebook,
  };
}

/** What happened to the number's box or the keyboard. */
export type KeyboardEvent = 'focus' | 'shown' | 'hidden' | 'blur';

/**
 * O-01c: the photos and the line fold away as the box is tapped (the keyboard is on its way) and while the keyboard
 * shows; closing the keyboard, with Android's back or by leaving the box, brings them back.
 */
export function foldedAfter(event: KeyboardEvent): boolean {
  return event === 'focus' || event === 'shown';
}

/** The photo row as each layout draws it (dp): its two rows, their corners, and the room under it. */
export const PHOTO_ROWS = {
  full: { top: 118, bottom: 100, radius: 22, under: 20 },
  compact: { top: 98, bottom: 82, radius: 20, under: 12 },
} as const;

/** The gap between the photo row's two rows and its two columns. */
export const PHOTO_GAP = 8;

/** The photo row's height as drawn: its two rows and the gap between them. */
export function drawnPhotoHeight(compact: boolean): number {
  const rows = compact ? PHOTO_ROWS.compact : PHOTO_ROWS.full;
  return rows.top + PHOTO_GAP + rows.bottom;
}

/**
 * A short phone (under 700dp) or a large display size: the photo row gives up height first, down to half of what is
 * drawn, so the box, the buttons and the words keep their size; past that the screen scrolls. `room` is what the
 * screen has left for the photos once everything else is laid out.
 */
export function photoHeight(room: number, compact: boolean): number {
  const drawn = drawnPhotoHeight(compact);
  const least = Math.ceil(drawn / 2);
  return Math.max(least, Math.min(drawn, Math.floor(room)));
}

/** The photo row's two rows at a height, in the drawn proportion. */
export function photoRows(height: number, compact: boolean): { top: number; bottom: number } {
  const rows = compact ? PHOTO_ROWS.compact : PHOTO_ROWS.full;
  const top = ((height - PHOTO_GAP) * rows.top) / (rows.top + rows.bottom);
  return { top, bottom: height - PHOTO_GAP - top };
}

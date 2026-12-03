import { z } from 'zod';

// ONBOARDING-FLOW-DESIGN §7.7 (the owner, 2026-12-02): the signed-in hand-off from Facebook's, Messenger's or
// Instagram's own browser to Chrome. A signed-in seller asks for a one-time link; Chrome, opened on it, trades it for a
// session of its own. Single use, two minutes, that person in that shop only.

/** How long a hand-off link may wait before Chrome trades it. */
export const HAND_OFF_TTL_SECONDS = 120;

/** The dashboard's page Chrome opens with the link (under its reserved /auth): it trades the token by a POST, never a GET. */
export const HAND_OFF_PATH = '/auth/hand-off';

/**
 * Where Chrome lands once signed in: the tour's install step, or the shop's Home (the install row's own Chrome-এ খুলুন,
 * when the owner says so).
 */
export const HAND_OFF_TARGETS = ['install', 'home'] as const;
export const handOffTargetSchema = z.enum(HAND_OFF_TARGETS);
export type HandOffTarget = z.infer<typeof handOffTargetSchema>;

// POST hand-off — a one-time link for the signed-in person, in the shop the request names.
export const handOffRequestSchema = z.object({ to: handOffTargetSchema });
export type HandOffRequest = z.infer<typeof handOffRequestSchema>;

export const handOffLinkSchema = z.object({
  token: z.string().min(20).max(200),
  expiresInSeconds: z.number().int(),
});
export type HandOffLink = z.infer<typeof handOffLinkSchema>;

// POST auth/hand-off — Chrome trades the token for its own session (a POST from the dashboard's own page only).
export const handOffRedeemSchema = z.object({ token: z.string().min(20).max(200) });
export type HandOffRedeem = z.infer<typeof handOffRedeemSchema>;

import { z } from 'zod';

// ONBOARDING-FLOW-DESIGN §7.11 (the owner, 2026-12-07: "yes to 3 and 4"): which steps of the new shop's tour its owner
// reached, and what they chose at each, so Lytro can see where new sellers stop. One vocabulary, here only: each step
// with the choices it can record. Nothing about shoppers and nothing personal -- a step's name and a choice's.

/** Each tour step and the choices it records (§7.6 to §7.10). */
export const TOUR_STEP_CHOICES = {
  /** §7.6: the shop with its samples, drawn -- or a preview that couldn't be opened in time. */
  shop: ['shown', 'preview_failed'],
  /** §7.6: the logo step: seen, a logo saved, or পরে করব. */
  logo: ['shown', 'saved', 'later'],
  /** §7.6: the shop again, wearing its logo. */
  done: ['shown'],
  /** §7.7: the install step's way for this browser (A, B, C, D), or why it was skipped (E, F, G). */
  install: [
    'offer',
    'menu',
    'iphone',
    'facebook',
    'skipped_computer',
    'skipped_installed',
    'skipped_iphone_in_app',
  ],
  /** §7.7: how the install step ended. */
  install_result: ['installed', 'chrome_cancel', 'done_tapped', 'later', 'handoff_opened'],
  /** §7.7 K: order notifications. */
  notify: ['asked', 'allowed', 'blocked', 'later', 'unsupported', 'already_on'],
  /** §7.8: Lytro's support number, or the step skipped for want of one. */
  support: ['shown', 'hello', 'contact', 'later', 'skipped_no_number'],
  /** §7.9: the product form, as the tour's end. */
  first_landing: ['reached'],
} as const;

export type TourStep = keyof typeof TOUR_STEP_CHOICES;
export type TourChoice<S extends TourStep = TourStep> = (typeof TOUR_STEP_CHOICES)[S][number];

export const TOUR_STEPS = Object.keys(TOUR_STEP_CHOICES) as TourStep[];

/** The longest choice, for the bound every string a schema takes must have (SEC-12). */
const CHOICE_MAX = 32;

/** Whether `choice` is one `step` records. */
export function isTourChoice(step: TourStep, choice: string): boolean {
  return (TOUR_STEP_CHOICES[step] as readonly string[]).includes(choice);
}

// POST tour/steps -- the owner reached a step, or chose at it. Recorded once per person, step and choice.
export const tourStepSchema = z
  .object({
    step: z.enum(TOUR_STEPS as [TourStep, ...TourStep[]]),
    choice: z.string().min(1).max(CHOICE_MAX),
  })
  .refine((body) => isTourChoice(body.step, body.choice), {
    path: ['choice'],
    message: 'not a choice of this step',
  });
export type TourStepInput = z.infer<typeof tourStepSchema>;

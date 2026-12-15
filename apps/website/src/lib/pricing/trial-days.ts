import type { TrialPlan } from '@/lib/api/plans-api';

/**
 * The free trial's length (TRL-01), one definition for every line of lytro.app that names it: the hero's tick, the
 * menu's note, the zero-risk seal and promise, FAQ 01, the pricing lead and the home page's description. A page that
 * reads the Trial plan (GET /plans/trial) says its live days; this stands in when the plan can't be read, and on pages
 * and metadata that don't read it. It is the trial_days setting as it stands (3 days, as the owner's ads say since
 * 2026-12-11): move it together with the setting.
 */
export const DEFAULT_TRIAL_DAYS = 3;

/** The trial's days as GET /plans/trial gives them, or the default without them. */
export function trialDaysOf(trial: Pick<TrialPlan, 'days'> | null | undefined): number {
  return trial?.days ?? DEFAULT_TRIAL_DAYS;
}

import { PASSWORD_MAX_LENGTH, PASSWORD_MIN_LENGTH } from '@lytronix/validators/common';

// A Bangladeshi mobile number however it is written: 1XXXXXXXXX, 01XXXXXXXXX, 8801XXXXXXXXX or +8801XXXXXXXXX.
const MOBILE_NUMBER = /^(?:\+?88)?0?1[3-9]\d{8}$/;

/** The password step's three rules, each met or not as the person types. */
export interface PasswordRuleCheck {
  /** AUTH-03: 8 to 20 characters. */
  length: boolean;
  /** At least one digit. */
  digit: boolean;
  /** Not a phone number -- the person's own included. */
  notPhone: boolean;
}

/**
 * G-35, G-36, C-10: the web's three rules (apps/dashboard/src/lib/password-rules.ts, ONBOARDING-FLOW-DESIGN §2 step 3),
 * checked as the person types. The screens hold সেভ until all three pass; the server keeps AUTH-03's length rule.
 */
export function checkPassword(password: string): PasswordRuleCheck {
  return {
    length: password.length >= PASSWORD_MIN_LENGTH && password.length <= PASSWORD_MAX_LENGTH,
    digit: /\d/.test(password),
    notPhone: password.length > 0 && !MOBILE_NUMBER.test(password.replace(/[\s-]/g, '')),
  };
}

export function passesEveryRule(check: PasswordRuleCheck): boolean {
  return check.length && check.digit && check.notPhone;
}

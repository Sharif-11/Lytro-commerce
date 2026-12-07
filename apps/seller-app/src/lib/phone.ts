/**
 * The web's phone rule for sign-in (AUTH-01): a Bangladeshi mobile number, kept as 11 digits together (01XXXXXXXXX).
 * A leading +880 or 880 is taken off, and spaces or dashes are dropped. Null when it can't be one.
 */
export function localPhone(input: string): string | null {
  const digits = input.replace(/[\s-]/g, '').replace(/^\+?880/, '0');
  return /^01[3-9]\d{8}$/.test(digits) ? digits : null;
}

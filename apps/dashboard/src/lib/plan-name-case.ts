// OVER-QUOTA-ORDERS-DESIGN OQ-D3, OQ-D4 (the sketch's `oq-down`): a plan named in a Bangla sentence takes its case
// ending as Bangla writes it -- "বেসিকে যাবে", "বেসিকের পেমেন্ট" -- and a name in Latin letters the hyphened ending the
// dashboard already writes ("Starter-এ 150", "Starter-এর পেমেন্ট"). English names stay as they are.

// A Bengali consonant letter (ক to হ, and ড়, ঢ়, য়) ends a word the ending joins with no hyphen.
const BANGLA_CONSONANT_END = /[\u0995-\u09b9\u09dc\u09dd\u09df]$/;

/** "বেসিকে", "Starter-এ": where something goes, or what holds it. */
export function inPlan(name: string, language: string): string {
  if (language !== 'bn') return name;
  return BANGLA_CONSONANT_END.test(name) ? `${name}ে` : `${name}-এ`;
}

/** "বেসিকের", "Starter-এর": whose it is. */
export function ofPlan(name: string, language: string): string {
  if (language !== 'bn') return name;
  return BANGLA_CONSONANT_END.test(name) ? `${name}ের` : `${name}-এর`;
}

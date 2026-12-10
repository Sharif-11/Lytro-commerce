/** The screens a preview build shows by the sketch's id (apps/seller-app/compare). */
export const PREVIEW_SCREENS = [
  'C-01',
  // The welcome with the phone (O-01b), while typing (O-01c), and with Google and Facebook live (O-01d).
  'O-01b',
  'O-01c',
  'O-01d',
  'O-02',
  'C-05',
  'C-11',
  'C-15',
  // PR F: credits, plans, billing and paying Lytro.
  'G-01',
  'G-04',
  'G-05',
  'G-06',
  'G-09',
  'G-40',
  'G-46',
  'G-46b',
  'G-48',
  'G-50',
  'G-56',
  // PR B2's sheets and dialogs over the order.
  'C-41',
  'C-51',
  'C-60',
  'C-61',
  'C-63',
  'C-64',
  'C-66',
  'D-01',
  'D-04',
  'D-06',
  'D-07',
  'SH-15',
  // C2: the stock, the counts, the offers, the customers and the one search.
  'D-19',
  'D-20',
  'D-21',
  'D-22',
  'D-23',
  'D-25',
  'G-39',
  'D-26',
  'D-27',
  'D-28',
  'D-29',
  'D-30',
  'D-31',
] as const;

export type PreviewScreenId = (typeof PREVIEW_SCREENS)[number];

/** The screen named by `lytro://preview/<id>`, or null for any other link. */
export function previewIdOf(link: string): PreviewScreenId | null {
  const id = /^lytro:\/\/preview\/([A-Za-z]+-\d+[a-z]?)$/i.exec(link)?.[1]?.toUpperCase();
  return PREVIEW_SCREENS.find((screen) => screen.toUpperCase() === id) ?? null;
}

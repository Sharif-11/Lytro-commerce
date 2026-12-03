// FACEBOOK-CONNECT-PLAN FC-42, FC-44 (sketch `fcc-ai-settings`, `fcc-ai-report`): the AI import's settings and the spend
// report as the server answers them, drawn as the sketch draws them.

import type { AiImportReportView, AiImportSettingsView } from '@lytronix/validators';

export function drawnAiImportSettings(): AiImportSettingsView {
  return {
    enabled: true,
    provider: 'gemini',
    model: 'gemini-3.5-flash-lite',
    usdPerMillionIn: 0.3,
    usdPerMillionOut: 2.5,
    bdtPerUsd: 120,
    priceBdt: 0.5,
    monthlyCapUsd: 20,
    spentThisMonthUsd: 1.84,
  };
}

const ROWS: [string, string, string, number, number, number, number][] = [
  ['Rahim Fashion', 'rahim-fashion', 'Starter', 84, 0.071, 42, 0],
  ['Megh Fashion', 'megh', 'Growth', 212, 0.181, 50, 56],
  ['Nusrat Cosmetics', 'nusrat-cosmetics', 'Trial', 1, 0.001, 0, 0],
  ['Rongila', 'rongila', 'Pay-as-you-go', 36, 0.031, 0, 18],
  ['Bismillah Cloth', 'bismillah-cloth', 'Starter', 120, 0.104, 50, 10],
];

export function drawnAiImportReport(): AiImportReportView {
  const rows = ROWS.map(([shopName, slug, planName, posts, usd, free, balance], index) => ({
    tenantId: `00000000-0000-4000-8000-00000000000${String(index + 1)}`,
    shopName,
    slug,
    planName,
    posts,
    costUsd: usd.toFixed(4),
    costBdt: (usd * 120).toFixed(2),
    fromAllowanceBdt: free.toFixed(2),
    fromBalanceBdt: balance.toFixed(2),
  }));
  const sum = (pick: (row: (typeof rows)[number]) => string) =>
    rows.reduce((total, row) => total + Number(pick(row)), 0);
  return {
    month: '2026-12',
    capUsd: 20,
    rows,
    totals: {
      posts: rows.reduce((total, row) => total + row.posts, 0),
      costUsd: sum((row) => row.costUsd).toFixed(4),
      costBdt: sum((row) => row.costBdt).toFixed(2),
      fromAllowanceBdt: sum((row) => row.fromAllowanceBdt).toFixed(2),
      fromBalanceBdt: sum((row) => row.fromBalanceBdt).toFixed(2),
    },
  };
}

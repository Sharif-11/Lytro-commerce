import type { Page } from '@playwright/test';
import type { ConsoleState } from './support/mock-api';

// FACEBOOK-CONNECT-PLAN FC-42 to FC-44 (PR 2): the sketch's console screens of the AI import beside the console showing
// the same: Settings › AI ইমপোর্ট, the plan editor's AI limits (Starter's free ৳ a month, Trial's posts) and the spend
// report. compare.spec.ts takes these.

export interface AiImportConsolePair {
  screen: string;
  path: string;
  state?: ConsoleState;
  then?: (page: Page) => Promise<void>;
  only?: ('phone' | 'tablet' | 'desktop')[];
}

const editPlan = (name: RegExp) => async (page: Page) => {
  await page.getByRole('button', { name }).click();
  await page
    .getByRole('dialog')
    .getByText(
      /AI ইমপোর্ট|AI import|Free AI import|প্রতি বিলিং মাসে ফ্রি AI|AI দিয়ে পোস্ট|Posts read with AI/,
    )
    .first()
    .scrollIntoViewIfNeeded();
};

export const AI_IMPORT_PAIRS: AiImportConsolePair[] = [
  { screen: 'fcc-ai-settings', path: '/settings/ai-import' },
  { screen: 'fcc-plan-ai', path: '/plans', then: editPlan(/(Edit|এডিট) Starter/) },
  { screen: 'fcc-plan-ai-trial', path: '/plans', then: editPlan(/(Edit|এডিট) Trial/) },
  { screen: 'fcc-ai-report', path: '/reports/ai-import', only: ['desktop'] },
];

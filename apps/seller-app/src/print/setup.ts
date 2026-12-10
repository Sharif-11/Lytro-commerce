import { firstLanguage, otherLanguage, type Paper, type PrinterLanguage } from './paper';

/**
 * SA-21 (C-56): the test print's answers. A seller knows whether they bought stickers or a roll, not whether their
 * printer speaks TSPL or ESC/POS, so the test goes in the paper's language first:
 * - "হ্যাঁ, ঠিক আছে": the printer, its paper and the language that worked are kept;
 * - "লেখা ভাঙা বা কাটা": the language is right but the paper isn't, so back to the paper (C-55);
 * - "কিছুই বের হয়নি": the other language, once; nothing again, and the seller checks the printer.
 */
export type TestAnswer = 'ok' | 'broken' | 'nothing';

export interface TestRun {
  paper: Paper;
  /** The language the last test went in. */
  language: PrinterLanguage;
  /** Whether the other language has been tried already. */
  triedOther: boolean;
}

export type TestNext =
  | { kind: 'keep'; paper: Paper; language: PrinterLanguage }
  | { kind: 'paper' }
  | { kind: 'again'; run: TestRun }
  | { kind: 'checkPrinter' };

/** The first test of a paper. */
export function firstTest(paper: Paper): TestRun {
  return { paper, language: firstLanguage(paper), triedOther: false };
}

/** What follows the seller's answer to a test print. */
export function afterTest(run: TestRun, answer: TestAnswer): TestNext {
  if (answer === 'ok') return { kind: 'keep', paper: run.paper, language: run.language };
  if (answer === 'broken') return { kind: 'paper' };
  if (run.triedOther) return { kind: 'checkPrinter' };
  return {
    kind: 'again',
    run: { ...run, language: otherLanguage(run.language), triedOther: true },
  };
}

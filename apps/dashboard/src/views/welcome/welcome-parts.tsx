import type { ReactNode } from 'react';

/**
 * ONBOARDING-FLOW-DESIGN §7.6: the tour's bar, fixed at the bottom (the sketch's `.dock`): on a phone the line over a
 * full-width button; from 1024 px one row, the line on the left and the button on the right.
 */
export function WelcomeBar({ children }: { children: ReactNode }): React.JSX.Element {
  return (
    <div className="flex-none border-t border-[#d5dedd] bg-white px-4 pt-3 pb-[18px] shadow-[0_-8px_20px_rgba(15,23,42,.10)] lg:px-8 lg:py-3.5">
      <div className="mx-auto flex w-full max-w-[560px] flex-col gap-2.5 lg:max-w-[1180px] lg:flex-row lg:items-center lg:justify-between lg:gap-6">
        {children}
      </div>
    </div>
  );
}

/** The bar's line: its first words in bold, as drawn. */
export function WelcomeLine({ lead, line }: { lead: string; line: string }): React.JSX.Element {
  return (
    <p className="m-0 text-[14.5px] leading-[1.5] text-[#2c3f3e]">
      <b className="text-[#122b2a]">{lead}</b> {line}
    </p>
  );
}

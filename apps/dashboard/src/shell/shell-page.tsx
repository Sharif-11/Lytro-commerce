import { TutorialScreen } from '@lytronix/validators';
import { ScreenTutorials, TutorialsCard } from '@/views/tutorials/tutorial-rows';
import { useEffect, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { PageFrame, PageTitle } from '@/components/ui/page';
import { SectionChips } from './section-chips';
import { ShellBanner } from './shell-banner';
import { useShell } from './shell-context';

interface ShellPageProps {
  /** The title; the screen's own (its route's) when left out; null for none (search, whose bar carries it). */
  title?: ReactNode | null;
  /** Beside the title on a phone; above the content from 1024 px, where the header carries the title. */
  actions?: ReactNode;
  /** The hub's section chips; a screen below its section draws none unless its drawing has them (Team's Roles). */
  sectionChips?: boolean;
  /**
   * The title names one record (a purchase's number, a stock check's): from 1024 px, where the page's own title is
   * hidden, the header carries it in place of the section's (design v3.10).
   */
  titleInHeader?: boolean;
  /**
   * The screen's own banner, above the title where Part 39 draws it: a list changed meanwhile (`p88-cat-failed`), or what
   * stopped the page's own Save, a fault with its error ID (`p88-err-save`).
   */
  banner?: ReactNode;
  /**
   * TENANT-DASHBOARD-DESIGN §7.49: the screen whose tutorial videos sit right under the title, above the section chips --
   * a row for each, or one card for a page with several (বিজ্ঞাপন ও ফিড). Nothing shows while no part has a file.
   */
  tutorials?: TutorialScreen;
  /**
   * A card right under the title, above the tutorial videos and the section chips, where the drawing puts one: the sample
   * products' note on Products (ONBOARDING-FLOW-DESIGN §7.2, the sketch's `oe-products`).
   */
  underTitle?: ReactNode;
  children: ReactNode;
}

/**
 * A rebuilt screen's page, as the prototype draws every one: the banner that applies, the title, the hub's section
 * chips, then the screen's own blocks. A screen below its section (Add-ons, below Usage) draws no chips.
 */
export function ShellPage({
  title,
  actions,
  sectionChips,
  titleInHeader = false,
  tutorials,
  banner,
  underTitle,
  children,
}: ShellPageProps): React.JSX.Element {
  const { t } = useTranslation('shell');
  const { screen, tenant, setRecordTitle } = useShell();
  const record = titleInHeader && typeof title === 'string' ? title : null;

  useEffect(() => {
    setRecordTitle(record);
    return () => {
      setRecordTitle(null);
    };
  }, [record, setRecordTitle]);

  return (
    <PageFrame>
      <ShellBanner />
      {banner}
      {title === null ? null : (
        <PageTitle actions={actions}>
          {title ?? (screen?.title ? t(screen.title) : tenant.shopName)}
        </PageTitle>
      )}
      {underTitle}
      {tutorials === TutorialScreen.AdsFeed ? <TutorialsCard screen={tutorials} /> : null}
      {tutorials && tutorials !== TutorialScreen.AdsFeed ? (
        <ScreenTutorials screen={tutorials} />
      ) : null}
      {(sectionChips ?? !screen?.back) ? <SectionChips /> : null}
      {children}
    </PageFrame>
  );
}

/**
 * A screen of the first build, until its own pull request rebuilds it: the banner and the section chips above it in
 * the page's padding, and the screen as it was.
 */
export function LegacyPage({ children }: { children: ReactNode }): React.JSX.Element {
  return (
    <>
      <div className="mx-auto flex w-full flex-col gap-section px-4 pt-4 empty:hidden sm:gap-columns sm:px-6 sm:pt-6 lg:max-w-[1120px] lg:px-8 lg:pt-8">
        <ShellBanner />
        <SectionChips />
      </div>
      {children}
    </>
  );
}

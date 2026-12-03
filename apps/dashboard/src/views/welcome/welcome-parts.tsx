import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { dashboardAppName, dashboardAppShortName, monogramLetter } from '@lytronix/validators';
import { sampleOrderNumber } from '@/lib/welcome';
import { useShell } from '@/shell/shell-context';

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

/**
 * §7.7, §7.8: a step in the logo step's column (the sketch's `.lgv .lgc.oa`): the shop's name, then the step's own
 * lines; on a computer a card in the middle. `top` sits above the column (none is drawn today).
 */
export function WelcomeScreen({
  testId,
  bar,
  children,
}: {
  testId: string;
  bar: ReactNode;
  children: ReactNode;
}): React.JSX.Element {
  const { tenant } = useShell();
  return (
    <div className="fixed inset-0 flex flex-col bg-white font-ui text-fg" data-testid={testId}>
      <div className="flex min-h-0 flex-1 justify-center overflow-auto bg-[#f6f8f8]">
        <div className="flex h-max w-full max-w-[440px] flex-col items-center gap-2.5 px-5 pt-5 pb-7 text-center lg:mt-[60px] lg:rounded-[16px] lg:border lg:border-[#d5dedd] lg:bg-white lg:px-9 lg:py-10">
          <span className="text-[15px] font-semibold text-[#2c3f3e]">{tenant.shopName}</span>
          {children}
        </div>
      </div>
      <WelcomeBar>{bar}</WelcomeBar>
    </div>
  );
}

export function WelcomeTitle({ children }: { children: ReactNode }): React.JSX.Element {
  return (
    <h1 className="mt-0.5 mb-0 text-[24px] leading-[1.3] font-bold text-[#122b2a]">{children}</h1>
  );
}

export function WelcomeSub({ children }: { children: ReactNode }): React.JSX.Element {
  return <p className="m-0 text-[15px] leading-[1.5] text-[#2c3f3e]">{children}</p>;
}

export function WelcomeHint({ children }: { children: ReactNode }): React.JSX.Element {
  return <p className="mt-3.5 mb-0 text-[14px] text-[#2c3f3e]">{children}</p>;
}

/** A step's line in green with its ✓ (`.okline`), or in plain ink for a state that stays off (`.offline`). */
export function WelcomeState({
  tone,
  children,
}: {
  tone: 'ok' | 'off';
  children: ReactNode;
}): React.JSX.Element {
  return (
    <p
      className={`m-0 text-[15px] font-bold ${tone === 'ok' ? 'text-[#15803d]' : 'text-[#122b2a]'}`}
    >
      {children}
    </p>
  );
}

/** A plain note in its light box (`.onote`). */
export function WelcomeNote({ children }: { children: ReactNode }): React.JSX.Element {
  return (
    <div className="box-border w-full rounded-[12px] border border-[#cfe3e1] bg-[#eef6f5] px-3 py-2.5 text-left text-[14px] leading-[1.5] text-[#2c3f3e]">
      {children}
    </div>
  );
}

const GEAR = (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2.2"
    strokeLinecap="round"
    strokeLinejoin="round"
    className="size-[70%]"
    aria-hidden="true"
  >
    <path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z" />
    <circle cx="12" cy="12" r="3" />
  </svg>
);

/**
 * TEN-17's installed app icon as the phone shows it: the shop's logo (or its letter) with a small gear in its corner,
 * the one the server draws for the dashboard's app (`<shop> Admin`). `gear` false for the notification's small one.
 */
export function WelcomeAppIcon({
  size,
  gear = true,
}: {
  size: number;
  gear?: boolean;
}): React.JSX.Element {
  const { slug, tenant } = useShell();
  const radius = Math.round((size * 14) / 64);
  return (
    <span
      className="relative inline-block flex-none"
      style={{ width: size, height: size }}
      data-testid="welcome-app-icon"
    >
      {tenant.logo ? (
        <img
          src={tenant.logo.urls.thumbnail}
          alt=""
          className="block size-full object-cover"
          style={{ borderRadius: radius }}
        />
      ) : (
        <span
          className="flex size-full items-center justify-center bg-ink font-extrabold text-brand-300"
          style={{ borderRadius: radius, fontSize: Math.round(size * 0.42) }}
        >
          {monogramLetter(tenant.shopName, slug)}
        </span>
      )}
      {gear ? (
        <span className="absolute -right-[5px] -bottom-[5px] grid size-[42%] place-items-center rounded-full bg-white text-[#13213c] shadow-[0_0_0_2px_#e6f2f1]">
          {GEAR}
        </span>
      ) : null}
    </span>
  );
}

const GLYPHS = {
  camera: (
    <>
      <path d="M4 8h3l2-3h6l2 3h3v11H4z" />
      <circle cx="12" cy="13" r="3.5" />
    </>
  ),
  gallery: (
    <>
      <rect x="4" y="5" width="16" height="14" rx="2" />
      <path d="m4 16 5-5 4 4 3-3 4 4" />
    </>
  ),
  messages: <path d="M5 5h14v10H9l-4 4z" />,
};

function PhoneApp({
  color,
  glyph,
  label,
}: {
  color: string;
  glyph: keyof typeof GLYPHS;
  label: string;
}): React.JSX.Element {
  return (
    <span className="flex flex-col items-center gap-1.5">
      <i
        className="grid size-[52px] place-items-center rounded-[14px]"
        style={{ background: color }}
      >
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="#fff"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          className="size-[26px]"
          aria-hidden="true"
        >
          {GLYPHS[glyph]}
        </svg>
      </i>
      <em className="text-[12px] font-semibold whitespace-nowrap text-[#122b2a] not-italic">
        {label}
      </em>
    </span>
  );
}

/** §7.7: a phone's home screen, the shop's app among the phone's own, its label as the phone cuts it ("মেঘ Admin"). */
export function WelcomeHomeScreen({ ring = false }: { ring?: boolean }): React.JSX.Element {
  const { t } = useTranslation('onboarding');
  const { tenant } = useShell();
  return (
    <div className="mt-1.5 box-border w-full max-w-[300px] rounded-[22px] bg-[linear-gradient(160deg,#cfe0f5,#e4d9f0_55%,#f6dccb)] px-3 pt-[18px] pb-3.5">
      <div className="grid grid-cols-4 gap-1.5">
        <PhoneApp color="#5f6b7a" glyph="camera" label={t('waCamera')} />
        <PhoneApp color="#d9822b" glyph="gallery" label={t('waGallery')} />
        <PhoneApp color="#3f7fd8" glyph="messages" label={t('waMessages')} />
        <span className="flex flex-col items-center gap-1.5">
          <span
            className={
              ring
                ? 'rounded-[14px] outline-[3px] outline-offset-4 outline-[#0e6b66] outline-solid'
                : ''
            }
          >
            <WelcomeAppIcon size={52} />
          </span>
          <em className="text-[12px] font-semibold whitespace-nowrap text-[#122b2a] not-italic">
            {dashboardAppShortName(tenant.shopName)}
          </em>
        </span>
      </div>
    </div>
  );
}

/** §7.7 K: a new order's notification, worded as the server words it today (orderPlacedText). */
export function WelcomeOrderPush(): React.JSX.Element {
  const { t } = useTranslation('onboarding');
  const { tenant } = useShell();
  return (
    <div className="mt-1.5 box-border w-full max-w-[330px] rounded-[16px] border border-[#d5dedd] bg-white px-3.5 py-3 text-left shadow-[0_6px_18px_rgba(15,23,42,.10)]">
      <div className="mb-1.5 flex items-center gap-2 text-[13px] text-[#2c3f3e]">
        <WelcomeAppIcon size={22} gear={false} />
        <span>
          {dashboardAppName(tenant.shopName)} · {t('wnPushNow')}
        </span>
      </div>
      <b className="block text-[15.5px] text-[#122b2a]">
        {t('wnPushTitle', { number: sampleOrderNumber(new Date()) })}
      </b>
      <span className="mt-[3px] block text-[14px] text-[#2c3f3e]">{t('wnPushBody')}</span>
    </div>
  );
}

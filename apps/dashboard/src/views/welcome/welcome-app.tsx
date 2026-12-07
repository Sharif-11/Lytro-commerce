import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useSearch } from '@tanstack/react-router';
import { Trans, useTranslation } from 'react-i18next';
import { useAskHandOff } from '@/api/hand-off';
import { usePushKey } from '@/api/notifications';
import { markTourStep, useTourMark } from '@/api/tour-steps';
import { appConfig } from '@/lib/app-config';
import {
  handOffChromeLink,
  installOffers,
  installWayOf,
  runsInstalled,
  useInstallOffer,
  type InstallWay,
} from '@/lib/install-prompt';
import { usePushDevice, type PushState } from '@/lib/push';
import { useShell } from '@/shell/shell-context';
import {
  installSkipOf,
  useTourSteps,
  useWelcomeGate,
  welcomeGoClass,
  welcomeSkipClass,
  type TourSteps,
} from './welcome-gate';
import {
  WelcomeHint,
  WelcomeHomeScreen,
  WelcomeLine,
  WelcomeNote,
  WelcomeOrderPush,
  WelcomeScreen,
  WelcomeState,
  WelcomeSub,
  WelcomeTitle,
} from './welcome-parts';

/** What the step shows once the app is on the phone: K's question, its answer, or nothing to ask (§7.7). */
type Phase = 'install' | 'ask' | 'on' | 'off' | 'none' | 'wait';

/**
 * ONBOARDING-FLOW-DESIGN §7.7 (the owner, 2026-12-02; the sketch's `oe-app-*`, PNGs 02 to 12): the shop's own app on
 * the phone, after the shop with its logo, then order notifications. How it installs follows the browser: Chrome's own
 * offer (A), its ⋮ menu (B), an iPhone's Share (C), and from Facebook's, Messenger's or Instagram's browser Chrome first,
 * still signed in by a one-time hand-off (D). A computer, an iPhone inside Facebook's browser and the app already open
 * from its icon skip the step (E, F, G). Every end goes on to Lytro's support number, then the product form.
 */
export function WelcomeApp(): React.JSX.Element | null {
  const allowed = useWelcomeGate();
  const tour = useTourSteps();
  const { handed } = useSearch({ from: '/$shop/welcome_/app' });
  const offered = useInstallOffer();
  const way = installWayOf(navigator.userAgent, runsInstalled(), offered);
  const pushKey = usePushKey();
  const push = usePushDevice(
    pushKey.isError ? null : pushKey.isPending ? undefined : (pushKey.data ?? null),
  );
  const [installed, setInstalled] = useState(false);
  const [answer, setAnswer] = useState<PushState | null>(null);

  // Chrome says so however it was installed -- its own dialog, or the ⋮ menu while this step shows.
  useEffect(() => {
    const done = (): void => {
      markTourStep('install_result', 'installed');
      setInstalled(true);
    };
    window.addEventListener('appinstalled', done);
    return () => {
      window.removeEventListener('appinstalled', done);
    };
  }, []);

  const phase = phaseOf(installed, answer, push.state);
  const skipped = allowed && !installed && !tour.install;
  // E, F, G: the step isn't this browser's; and K needn't ask a device already on. It leaves once, when the support
  // step is known, so the step after is the right one.
  const { afterInstall, ready } = tour;
  const left = useRef(false);
  useEffect(() => {
    if (left.current || !ready || !(skipped || phase === 'wait-on')) return;
    left.current = true;
    if (skipped) markTourStep('install', installSkipOf(way));
    else markTourStep('notify', 'already_on');
    afterInstall(true);
  }, [afterInstall, phase, ready, skipped, way]);
  // §7.11: K's question shown, and its answer.
  useTourMark(
    'notify',
    notifyChoiceOf(phase) ?? 'asked',
    allowed && notifyChoiceOf(phase) !== null,
  );

  if (!allowed || skipped || phase === 'wait-on') return null;
  if (phase === 'install' && way !== null) {
    return (
      <InstallScreen
        way={way}
        handed={handed === 1}
        tour={tour}
        onInstalled={() => {
          setInstalled(true);
        }}
      />
    );
  }
  return (
    <NotifyScreen
      phase={phase === 'install' ? 'none' : phase}
      top="installed"
      onTurnOn={async () => {
        try {
          setAnswer(await push.turnOn());
        } catch {
          // The browser took the answer but couldn't subscribe (no push service): the app is installed all the same.
          setAnswer('unsupported');
        }
      }}
      onLater={() => {
        markTourStep('notify', 'later');
        tour.afterInstall();
      }}
      onDone={() => {
        tour.afterInstall();
      }}
      support={tour.support}
    />
  );
}

/** §7.11: what K's screen records for its phase; none while it reads the device or before the app is on the phone. */
function notifyChoiceOf(
  phase: Phase | 'wait-on',
): 'asked' | 'allowed' | 'blocked' | 'unsupported' | null {
  switch (phase) {
    case 'ask':
      return 'asked';
    case 'on':
      return 'allowed';
    case 'off':
      return 'blocked';
    case 'none':
      return 'unsupported';
    default:
      return null;
  }
}

/** K's place once the app is on the phone: ask, its answer, nothing to ask, or still reading this device. */
function phaseOf(
  installed: boolean,
  answer: PushState | null,
  state: PushState,
): Phase | 'wait-on' {
  if (!installed) return 'install';
  if (answer !== null) {
    if (answer === 'on') return 'on';
    if (answer === 'blocked' || answer === 'off') return 'off';
    return 'none';
  }
  switch (state) {
    case 'loading':
      return 'wait';
    case 'off':
      return 'ask';
    case 'blocked':
      return 'off';
    case 'on':
      return 'wait-on';
    case 'unset':
    case 'unsupported':
    case 'ios':
      return 'none';
  }
}

/** The bar's two buttons: the step's own, and পরে করব. */
function Buttons({
  go,
  onGo,
  onLater,
  busy = false,
}: {
  go: string;
  onGo: () => void;
  onLater: () => void;
  busy?: boolean;
}): React.JSX.Element {
  const { t } = useTranslation('onboarding');
  return (
    <>
      <button type="button" className={welcomeGoClass()} disabled={busy} onClick={onGo}>
        {go}
      </button>
      <button type="button" className={welcomeSkipClass()} onClick={onLater}>
        {t('wcLater')}
      </button>
    </>
  );
}

const BOLD = { b: <b /> };

/** A step drawn as a small picture with its words under it (`.st`). */
function Step({
  picture,
  words,
  small,
}: {
  picture: ReactNode;
  words: string;
  small?: string;
}): React.JSX.Element {
  const { t } = useTranslation('onboarding');
  return (
    <div className="rounded-[14px] border border-[#d5dedd] bg-white p-3">
      {picture}
      <p className="mx-0.5 mt-2.5 mb-0 text-[15px] leading-[1.45] text-[#122b2a]">
        <Trans t={t} i18nKey={words} components={BOLD} />
        {small ? (
          <small className="mt-0.5 block text-[13.5px] text-[#2c3f3e]">{t(small)}</small>
        ) : null}
      </p>
    </div>
  );
}

/** B: Chrome's ⋮ menu, in two pictured steps. */
function MenuSteps(): React.JSX.Element {
  const { t } = useTranslation('onboarding');
  const { slug } = useShell();
  return (
    <>
      <WelcomeSub>{t('waTwoSteps')}</WelcomeSub>
      <div className="flex w-full flex-col gap-3 text-left">
        <Step
          words="waMenu1"
          picture={
            <div className="flex items-center gap-2.5 rounded-[10px] border border-[#dde3e3] bg-[#f1f3f4] px-2.5 py-2 font-['Inter',sans-serif] text-[14px] font-medium text-[#202124]">
              <span className="flex-1 rounded-[18px] bg-white px-3 py-[9px] text-[13.5px] text-[#3c4043]">
                {appConfig.dashboardAddress(slug)}
              </span>
              <span className="grid size-[30px] place-items-center rounded-full bg-[#e6f2f1] text-[20px] font-bold shadow-[0_0_0_3px_#0e6b66]">
                ⋮
              </span>
            </div>
          }
        />
        <Step
          words="waMenu2"
          small="waMenu2Small"
          picture={
            <div className="rounded-[10px] border border-[#dde3e3] bg-[#f1f3f4] p-2">
              <div className="ml-auto flex w-[72%] flex-col rounded-[10px] border border-[#dde3e3] bg-white py-1 font-['Inter',sans-serif] text-[14px] font-medium text-[#202124] shadow-[0_4px_14px_rgba(0,0,0,.14)]">
                <span className="px-3.5 py-[9px]">New tab</span>
                <span className="px-3.5 py-[9px]">History</span>
                <span className="bg-[#e6f2f1] px-3.5 py-[9px] font-bold shadow-[inset_3px_0_0_#0e6b66]">
                  Install app
                </span>
                <span className="px-3.5 py-[9px]">Settings</span>
              </div>
            </div>
          }
        />
      </div>
    </>
  );
}

/** C: an iPhone's Share, then Add to Home Screen. */
function IphoneSteps(): React.JSX.Element {
  const { t } = useTranslation('onboarding');
  const icon = (path: ReactNode): React.JSX.Element => (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className="size-[22px]"
      aria-hidden="true"
    >
      {path}
    </svg>
  );
  return (
    <>
      <WelcomeSub>{t('waTwoSteps')}</WelcomeSub>
      <div className="flex w-full flex-col gap-3 text-left">
        <Step
          words="waIos1"
          small="waIos1Small"
          picture={
            <div className="flex items-center justify-around rounded-[10px] border border-[#dde3e3] bg-[#f1f3f4] px-1.5 py-2.5 text-[18px] text-[#0a64d6]">
              <span className="grid size-[34px] place-items-center">‹</span>
              <span className="grid size-[34px] place-items-center">›</span>
              <span className="grid size-[34px] place-items-center rounded-full bg-[#e6f2f1] shadow-[0_0_0_3px_#0e6b66]">
                {icon(
                  <>
                    <path d="M12 3v12" />
                    <path d="m8 7 4-4 4 4" />
                    <path d="M6 11H5v10h14V11h-1" />
                  </>,
                )}
              </span>
              <span className="grid size-[34px] place-items-center">
                {icon(<path d="M4 5h7v14H4zM13 5h7v14h-7z" />)}
              </span>
              <span className="grid size-[34px] place-items-center">
                {icon(
                  <>
                    <rect x="4" y="4" width="12" height="12" rx="2" />
                    <rect x="8" y="8" width="12" height="12" rx="2" />
                  </>,
                )}
              </span>
            </div>
          }
        />
        <Step
          words="waIos2"
          picture={
            <div className="flex flex-col overflow-hidden rounded-[12px] border border-[#dde3e3] bg-white font-['Inter',sans-serif] text-[14px] font-medium text-[#202124]">
              <span className="px-3.5 py-2.5">Copy</span>
              <span className="border-t border-[#eceff0] px-3.5 py-2.5">Add to Reading List</span>
              <span className="flex items-center justify-between border-t border-[#eceff0] bg-[#e6f2f1] px-3.5 py-2.5 font-bold shadow-[inset_3px_0_0_#0e6b66]">
                Add to Home Screen <b>⊞</b>
              </span>
            </div>
          }
        />
      </div>
      <WelcomeNote>{t('waIosNote')}</WelcomeNote>
    </>
  );
}

/** §7.11: the install step's way, as the tour records it. */
function wayChoiceOf(
  way: InstallWay,
): 'offer' | 'menu' | 'iphone' | 'facebook' | 'skipped_iphone_in_app' {
  switch (way) {
    case 'open-in-chrome':
      return 'facebook';
    case 'iphone-in-app':
      return 'skipped_iphone_in_app';
    default:
      return way;
  }
}

/** The install step for this browser's way: A, B (and D's landing in Chrome), C, or D. */
function InstallScreen({
  way,
  handed,
  tour,
  onInstalled,
}: {
  way: InstallWay;
  handed: boolean;
  tour: TourSteps;
  onInstalled: () => void;
}): React.JSX.Element {
  const { t } = useTranslation('onboarding');
  const { slug } = useShell();
  const handOff = useAskHandOff();
  // §7.11: the way this browser installs, shown.
  useTourMark('install', wayChoiceOf(way));
  const later = (): void => {
    markTourStep('install_result', 'later');
    tour.afterInstall();
  };

  if (way === 'open-in-chrome') {
    // D: Chrome opens on this step, signed in by a one-time link; a link that can't be had opens it at the sign-in,
    // which lands here after (§7.7).
    const toChrome = (token: string | null): void => {
      window.location.href = handOffChromeLink(window.location, slug, 'install', token);
    };
    return (
      <WelcomeScreen
        testId="welcome-app"
        bar={
          <Buttons
            go={t('waFbGo')}
            busy={handOff.isPending}
            onGo={() => {
              markTourStep('install_result', 'handoff_opened');
              handOff.mutate('install', {
                onSuccess: (link) => {
                  toChrome(link.token);
                },
                onError: () => {
                  toChrome(null);
                },
              });
            }}
            onLater={later}
          />
        }
      >
        <WelcomeTitle>{t('waFbTitle')}</WelcomeTitle>
        <WelcomeSub>{t('waFbLine')}</WelcomeSub>
        <div className="mt-2 flex items-center justify-center gap-3">
          <span className="flex h-[84px] w-[108px] flex-col items-center justify-center gap-1.5 rounded-[16px] border border-[#d5dedd] bg-white text-[14px] font-bold text-[#122b2a]">
            Facebook
            <small className="text-[12.5px] font-medium text-[#2c3f3e]">{t('waFbHere')}</small>
          </span>
          <span className="text-[26px] font-bold text-[#0e6b66]">→</span>
          <span className="flex h-[84px] w-[108px] flex-col items-center justify-center gap-1.5 rounded-[16px] border-2 border-[#0e6b66] bg-white text-[14px] font-bold text-[#122b2a]">
            Chrome
            <small className="text-[12.5px] font-medium text-[#2c3f3e]">{t('waFbThere')}</small>
          </span>
        </div>
        <WelcomeNote>{t('waFbNote')}</WelcomeNote>
      </WelcomeScreen>
    );
  }

  if (way === 'iphone') {
    return (
      <WelcomeScreen
        testId="welcome-app"
        bar={
          <Buttons
            go={t('waDone')}
            onGo={() => {
              markTourStep('install_result', 'done_tapped');
              tour.afterInstall();
            }}
            onLater={later}
          />
        }
      >
        <WelcomeTitle>{t('waTitle')}</WelcomeTitle>
        <IphoneSteps />
      </WelcomeScreen>
    );
  }

  if (way === 'offer') {
    return (
      <WelcomeScreen
        testId="welcome-app"
        bar={
          <Buttons
            go={t('waInstall')}
            onGo={() => {
              void installOffers.ask().then((answered) => {
                // A dismissed dialog spends the offer: the screen turns into the ⋮ menu's steps (B) by itself.
                if (answered === 'accepted') {
                  markTourStep('install_result', 'installed');
                  onInstalled();
                } else markTourStep('install_result', 'chrome_cancel');
              });
            }}
            onLater={later}
          />
        }
      >
        {handed ? <WelcomeState tone="ok">{t('waInChrome')}</WelcomeState> : null}
        <WelcomeTitle>{t('waTitle')}</WelcomeTitle>
        <WelcomeSub>{t('waLine')}</WelcomeSub>
        <WelcomeHomeScreen />
        <WelcomeHint>{t('waNoStore')}</WelcomeHint>
      </WelcomeScreen>
    );
  }

  // B: Chrome hasn't offered yet (or its offer was turned down), or another Android browser; also D's landing.
  return (
    <WelcomeScreen
      testId="welcome-app"
      bar={
        <Buttons
          go={t('waDone')}
          onGo={() => {
            markTourStep('install_result', 'done_tapped');
            onInstalled();
          }}
          onLater={later}
        />
      }
    >
      {handed ? <WelcomeState tone="ok">{t('waInChrome')}</WelcomeState> : null}
      <WelcomeTitle>{t('waTitle')}</WelcomeTitle>
      <MenuSteps />
    </WelcomeScreen>
  );
}

/**
 * K (§7.7): order notifications, once the app is on the phone -- asked, allowed, blocked, or nothing to ask where they
 * can't work. `top` names how the app got here: installed in this step, or opened from an iPhone's home screen.
 * `support` says whether Lytro's support step comes next, which the last bar's words follow.
 */
export function NotifyScreen({
  phase,
  top,
  support,
  onTurnOn,
  onLater,
  onDone,
}: {
  phase: Exclude<Phase, 'install'>;
  top: 'installed' | 'iphone';
  support: boolean;
  onTurnOn: () => Promise<void>;
  onLater: () => void;
  onDone: () => void;
}): React.JSX.Element | null {
  const { t } = useTranslation('onboarding');
  const [asking, setAsking] = useState(false);
  if (phase === 'wait') return null;
  const next = (
    <button type="button" className={welcomeGoClass()} onClick={onDone}>
      {support ? t('wcOn') : t('wcAdd')}
    </button>
  );
  const line = support ? t('wcOneMore') : t('wcDoneLine');

  if (phase === 'on') {
    return (
      <WelcomeScreen
        testId="welcome-notify"
        bar={
          <>
            <WelcomeLine lead={t('wnAllSet')} line={line} />
            {next}
          </>
        }
      >
        <WelcomeState tone="ok">{t('wnOn')}</WelcomeState>
        <WelcomeTitle>{t('wnOnTitle')}</WelcomeTitle>
        <WelcomeSub>{t('wnOnLine')}</WelcomeSub>
        <WelcomeOrderPush />
      </WelcomeScreen>
    );
  }
  if (phase === 'off') {
    return (
      <WelcomeScreen testId="welcome-notify" bar={next}>
        <WelcomeState tone="off">{t('wnOff')}</WelcomeState>
        <WelcomeTitle>{t('wnOffTitle')}</WelcomeTitle>
        <WelcomeSub>{t('wnOffLine')}</WelcomeSub>
        <WelcomeNote>
          <Trans t={t} i18nKey="wnOffNote" components={BOLD} />
        </WelcomeNote>
      </WelcomeScreen>
    );
  }
  if (phase === 'none') {
    return (
      <WelcomeScreen
        testId="welcome-installed"
        bar={
          <>
            <WelcomeLine lead={t('waReady')} line={line} />
            {next}
          </>
        }
      >
        <WelcomeState tone="ok">{t('waInstalled')}</WelcomeState>
        <WelcomeTitle>{t('waOnPhone')}</WelcomeTitle>
        <WelcomeSub>{t('waFromIcon')}</WelcomeSub>
        <WelcomeHomeScreen ring />
      </WelcomeScreen>
    );
  }
  return (
    <WelcomeScreen
      testId="welcome-notify"
      bar={
        <Buttons
          go={t('wnTurnOn')}
          busy={asking}
          onGo={() => {
            setAsking(true);
            void onTurnOn().finally(() => {
              setAsking(false);
            });
          }}
          onLater={onLater}
        />
      }
    >
      <WelcomeState tone="ok">{top === 'iphone' ? t('wnFromIcon') : t('wnInstalled')}</WelcomeState>
      <WelcomeTitle>{t('wnTitle')}</WelcomeTitle>
      <WelcomeSub>{t('wnLine')}</WelcomeSub>
      <WelcomeOrderPush />
      <WelcomeHint>
        <Trans t={t} i18nKey="wnAllow" components={BOLD} />
      </WelcomeHint>
    </WelcomeScreen>
  );
}

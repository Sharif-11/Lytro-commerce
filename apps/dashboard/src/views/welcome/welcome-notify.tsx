import { useCallback, useEffect } from 'react';
import { useNavigate } from '@tanstack/react-router';
import { usePushKey } from '@/api/notifications';
import { markTourStep, useTourMark } from '@/api/tour-steps';
import { usePushDevice } from '@/lib/push';
import { useShell } from '@/shell/shell-context';
import { markIphoneAppAsked } from './iphone-app-notify';
import { NotifyScreen } from './welcome-app';

/**
 * ONBOARDING-FLOW-DESIGN §7.7, K on an iPhone: the order notifications question in the home-screen app, once (see
 * iphone-app-notify.ts). Any answer, or পরে করব, goes to the shop's Home, and it is never asked here again. A device
 * with nothing to ask -- already on, blocked, or unable -- goes straight Home.
 */
export function WelcomeNotify(): React.JSX.Element | null {
  const navigate = useNavigate();
  const { slug } = useShell();
  const key = usePushKey();
  const push = usePushDevice(key.isError ? null : key.isPending ? undefined : (key.data ?? null));
  const home = useCallback((): void => {
    markIphoneAppAsked();
    void navigate({ to: '/$shop', params: { shop: slug }, replace: true });
  }, [navigate, slug]);
  const nothingToAsk = push.state !== 'loading' && push.state !== 'off';
  useEffect(() => {
    if (nothingToAsk) home();
  }, [home, nothingToAsk]);

  // §7.11: the question shown here, in the iPhone's home-screen app.
  useTourMark('notify', 'asked', push.state === 'off');

  if (push.state !== 'off') return null;
  return (
    <NotifyScreen
      phase="ask"
      top="iphone"
      support={false}
      onTurnOn={async () => {
        try {
          const answer = await push.turnOn();
          markTourStep(
            'notify',
            answer === 'on' ? 'allowed' : answer === 'unsupported' ? 'unsupported' : 'blocked',
          );
        } catch {
          markTourStep('notify', 'unsupported');
          // Asked, but no subscription could be made: Settings' switch can try again later.
        }
        home();
      }}
      onLater={() => {
        markTourStep('notify', 'later');
        home();
      }}
      onDone={home}
    />
  );
}

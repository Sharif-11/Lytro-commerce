import {
  BillingPreview,
  PayPreview,
  PlansPreview,
  SendMoneyPreview,
  WalletPreview,
} from '../billing/preview-values';
import { HomePreview, OrderPreview } from '../hub/preview-values';
import type { PreviewScreenId } from '../lib/preview-link';
import { CodeScreen } from './sign-in/code';
import { PasswordScreen } from './sign-in/password';
import { WelcomeScreen } from './sign-in/welcome';
import { SplashScreen } from './splash';

const nothing = (): void => undefined;

/**
 * LYTRO_PREVIEW builds only (apps/seller-app/compare): one screen with the sketch's own sample values (01711234567,
 * the code 482913, 42 seconds), so the comparison can lay it beside the sketch at the same size. Nothing here talks
 * to a server.
 */
export function PreviewScreen(props: { id: PreviewScreenId }): React.JSX.Element {
  switch (props.id) {
    case 'C-01':
      return <SplashScreen />;
    case 'O-01':
      return (
        <WelcomeScreen
          phone=""
          onPhone={nothing}
          agreed
          onAgreed={nothing}
          busy={false}
          error={null}
          phoneInvalid={false}
          onGoOn={nothing}
          onUsePassword={nothing}
          onStaff={nothing}
        />
      );
    case 'O-02':
      return (
        <CodeScreen
          phone="01711234567"
          code="482913"
          onCode={nothing}
          resendIn={42}
          minutes={10}
          expired={false}
          busy={false}
          error={null}
          onResend={nothing}
          onOtherNumber={nothing}
        />
      );
    case 'C-11':
      return <HomePreview />;
    case 'C-15':
      return <OrderPreview />;
    case 'G-01':
      return <WalletPreview />;
    case 'G-04':
      return <WalletPreview topUp />;
    case 'G-05':
      return <PlansPreview />;
    case 'G-06':
      return <PlansPreview take />;
    case 'G-09':
      return <BillingPreview />;
    case 'G-40':
      return <PayPreview screen="pick" />;
    case 'G-48':
      return <PayPreview screen="checking" />;
    case 'G-50':
      return <PayPreview screen="trusted" />;
    case 'G-46':
      return <SendMoneyPreview method="nagad" />;
    case 'G-46b':
      return <SendMoneyPreview method="bkash" />;
    case 'G-56':
      return <SendMoneyPreview method="bank" />;
    case 'C-05':
      return (
        <PasswordScreen
          phone="01711234567"
          onPhone={nothing}
          password="12345678"
          onPassword={nothing}
          busy={false}
          error={null}
          phoneInvalid={false}
          onSignIn={nothing}
          onForgot={nothing}
          onUseCode={nothing}
          initialFocus="password"
        />
      );
  }
}

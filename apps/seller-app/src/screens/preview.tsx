import {
  BillingPreview,
  PayPreview,
  PlansPreview,
  SendMoneyPreview,
  WalletPreview,
} from '../billing/preview-values';
import {
  CameraPreview,
  FormPreview,
  ProductPreview,
  ProductsPreview,
  SharedPreview,
} from '../catalogue/preview-values';
import { PeoplePreview } from '../customers/preview-values';
import { HubContext } from '../hub/hub-context';
import { B2Preview } from '../hub/preview-b2';
import { PREVIEW_HUB } from '../hub/preview-hub';
import { HomePreview, OrderPreview } from '../hub/preview-values';
import type { PreviewScreenId } from '../lib/preview-link';
import { OffersPreview } from '../offers/preview-values';
import { DPreview } from '../preview-d';
import { E2Preview } from '../preview-e2';
import { StockPreview } from '../stock/preview-values';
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
    case 'O-01b':
    case 'O-01c':
    case 'O-01d':
      return (
        <WelcomeScreen
          phone={props.id === 'O-01c' ? '01711234567' : ''}
          onPhone={nothing}
          agreed
          onAgreed={nothing}
          busy={false}
          error={null}
          phoneInvalid={false}
          onGoOn={nothing}
          onUsePassword={nothing}
          onStaff={nothing}
          live={{ google: props.id === 'O-01d', facebook: props.id === 'O-01d' }}
          onGoogle={nothing}
          onFacebook={nothing}
          typing={props.id === 'O-01c'}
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
    case 'C-41':
    case 'C-51':
    case 'C-60':
    case 'C-61':
    case 'C-63':
    case 'C-64':
    case 'C-66':
      return <B2Preview id={props.id} />;
    case 'D-01':
      return <ProductsPreview />;
    case 'D-04':
      return <ProductPreview />;
    case 'D-06':
      return <CameraPreview />;
    case 'D-07':
      return <FormPreview />;
    case 'SH-15':
      return <SharedPreview />;
    case 'D-19':
    case 'D-20':
    case 'D-21':
    case 'D-22':
    case 'D-23':
    case 'D-25':
    case 'G-39':
      return <StockPreview id={props.id} />;
    case 'D-26':
    case 'D-27':
      return (
        <HubContext.Provider value={PREVIEW_HUB}>
          <OffersPreview id={props.id} />
        </HubContext.Provider>
      );
    case 'D-28':
    case 'D-29':
    case 'D-30':
    case 'D-31':
      return (
        <HubContext.Provider value={PREVIEW_HUB}>
          <PeoplePreview id={props.id} />
        </HubContext.Provider>
      );
    case 'C-28b':
    case 'C-29b':
    case 'C-72':
    case 'C-69b':
    case 'C-71b':
    case 'C-74b':
    case 'C-75':
    case 'C-76':
    case 'E-01':
    case 'E-03':
    case 'E-14':
    case 'E-15':
    case 'E-16':
    case 'E-17':
    case 'E-18':
    case 'E-19':
    case 'E-20':
    case 'E-21':
    case 'E-22':
      return <DPreview id={props.id} />;
    case 'F-18':
    case 'F-19':
    case 'F-20':
    case 'F-21':
    case 'F-22':
    case 'F-23':
    case 'F-24':
    case 'F-25':
    case 'F-26':
    case 'F-27':
    case 'F-30':
    case 'G-37':
    case 'G-34':
    case 'G-35':
    case 'G-36':
    case 'C-06':
    case 'C-08':
    case 'C-09':
    case 'C-10':
      return <E2Preview id={props.id} />;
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

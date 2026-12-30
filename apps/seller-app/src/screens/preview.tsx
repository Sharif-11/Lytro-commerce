import {
  BillingPreview,
  OqPlansPreview,
  PayPreview,
  PlansPreview,
  SendMoneyPreview,
  UsagePreview,
  WalletPreview,
} from '../billing/preview-values';
import { FilesPreview, OqPreview } from '../over-quota/preview-values';
import {
  CameraPreview,
  FormPreview,
  FormSheetPreview,
  ProductPreview,
  ProductsPreview,
  SharedPreview,
} from '../catalogue/preview-values';
import { QdFormPreview } from '../catalogue/preview-qd';
import { PeoplePreview } from '../customers/preview-values';
import { HubContext } from '../hub/hub-context';
import { B2Preview } from '../hub/preview-b2';
import { PREVIEW_HUB } from '../hub/preview-hub';
import { HomePreview, OrderPreview } from '../hub/preview-values';
import type { PreviewScreenId } from '../lib/preview-link';
import { OffersPreview, QdOffersPreview } from '../offers/preview-values';
import { PrintPreview } from '../print/preview-values';
import { DPreview } from '../preview-d';
import { E2Preview } from '../preview-e2';
import { PlayPreview } from '../preview-play';
import { OcPreview } from '../hub/preview-oc';
import { PolishPreview } from '../preview-polish';
import { StockPreview } from '../stock/preview-values';
import { ApiKeysPreview } from '../api-keys/preview-values';
import { CategoriesPreview } from '../categories/preview-values';
import { showPreviewAs } from '../config';
import { CouriersPreview } from '../couriers/preview-values';
import { DeliveryPreview } from '../delivery/preview-values';
import { ExportPreview } from '../export/preview-values';
import { FraudRulePreview } from '../fraud-rule/preview-values';
import { ListenerPreview } from '../listener/preview-values';
import { MenuPreview, SettingsPreview } from '../menu/preview-values';
import { NoticesPreview } from '../notify/preview-values';
import { PayMethodsPreview } from '../pay-methods/preview-values';
import { ProfilePreview } from '../profile/preview-values';
import { ShopDetailsPreview, ShopLinkPreview } from '../shop-details/preview-values';
import { SmsPreview } from '../sms/preview-values';
import { TaxPreview } from '../tax/preview-values';
import { TeamPreview } from '../team/preview-values';
import { TutorialsPreview } from '../tutorials/preview-values';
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
  // 1.0.2's PL-* screens are the Google Play build's: drawn as that channel, every other screen as this build's.
  showPreviewAs(props.id.startsWith('PL-') ? 'play' : null);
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
    // The live orders (the owner, 2026-12-13): the deck, a new one arriving, the next lifted after a confirm.
    case 'C-11d':
      return <HomePreview stack="deck" />;
    case 'C-11e':
      return <HomePreview stack="arrives" />;
    case 'C-11f':
      return <HomePreview stack="confirmed" />;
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
    // The product form v2 replaced D-07's form: its link shows PF-01.
    case 'D-07':
    case 'PF-01':
      return <FormPreview />;
    case 'PF-02':
      return <FormPreview full />;
    case 'PF-03':
    case 'PF-04':
    case 'PF-05':
    case 'PF-06':
    case 'PF-07':
    case 'PF-08':
    case 'PF-09':
    case 'PF-10':
    case 'PF-11':
    case 'PF-12':
    case 'PF-13':
      return <FormSheetPreview id={props.id} />;
    case 'QD-01':
    case 'QD-02':
    case 'QD-03':
    case 'QD-04':
    case 'QD-05':
    case 'QD-06':
    case 'QD-07':
    case 'QD-16':
      return <QdFormPreview id={props.id} />;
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
    // E1: the menu and the shop's settings (each wraps the preview hub where it needs one).
    case 'F-01':
      return <MenuPreview />;
    case 'F-02':
      return <SettingsPreview />;
    case 'F-03':
    case 'F-04':
    case 'F-05':
    case 'OQ-ST1':
    case 'OQ-ST2':
    case 'OQ-ST3':
      return <TeamPreview id={props.id} />;
    case 'F-07':
      return <ShopDetailsPreview />;
    case 'SL-01':
    case 'SL-02':
    case 'SL-03':
    case 'SL-04':
    case 'SL-05':
    case 'SL-06':
    case 'SL-07':
    case 'SL-08':
    case 'SL-09':
    case 'SL-10':
    case 'SL-11':
    case 'SL-12':
    case 'SL-13':
    case 'SL-14':
    case 'SL-15':
    case 'SL-16':
    case 'SL-17':
    case 'SL-18':
    case 'SL-19':
      return <ShopLinkPreview id={props.id} />;
    case 'F-08':
    case 'F-09':
      return <CouriersPreview id={props.id} />;
    case 'F-10':
    case 'F-10b':
    case 'F-11':
    case 'F-37':
    case 'F-37b':
    case 'F-38':
    case 'F-38b':
      return <PayMethodsPreview id={props.id} />;
    case 'F-12':
    case 'F-13':
    case 'F-14':
    case 'O-25':
      return <SmsPreview id={props.id} />;
    case 'F-15':
    case 'S-07':
      return <NoticesPreview id={props.id} />;
    case 'F-16':
      return <FraudRulePreview />;
    case 'F-17':
      return <TaxPreview />;
    case 'F-28':
      return <DeliveryPreview />;
    case 'F-29':
      return <CategoriesPreview />;
    case 'F-31':
      return <ListenerPreview />;
    case 'F-32':
      return <ApiKeysPreview />;
    case 'F-33':
      return <ExportPreview />;
    case 'F-34':
    case 'F-35':
      return <TutorialsPreview id={props.id} />;
    case 'F-36':
    case 'O-26':
    case 'O-27':
      return <ProfilePreview id={props.id} />;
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
    case 'C-23':
    case 'C-24':
    case 'C-53':
    case 'C-54':
    case 'C-55':
    case 'C-56':
    case 'C-57':
      return <PrintPreview id={props.id} />;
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
    case 'C-92':
    case 'C-94':
    case 'C-95':
    case 'C-96':
    case 'C-97':
      return <PolishPreview id={props.id} />;
    case 'DL-01':
    case 'DL-02':
    case 'DL-03':
    case 'DL-04':
    case 'DL-05':
    case 'DL-06':
    case 'DL-07':
    case 'DL-08':
    case 'DL-09':
    case 'DL-10':
    case 'DL-11':
    case 'PL-01':
    case 'PL-02':
    case 'PL-03':
    case 'PL-04':
    case 'PL-05':
    case 'PL-06':
    case 'PL-07':
    case 'PL-08':
    case 'PL-10':
    case 'PL-11':
    case 'PL-12':
    case 'PL-13':
    case 'PL-14':
    case 'PL-15':
    case 'PL-16':
      return <PlayPreview id={props.id} />;
    case 'QD-08':
    case 'QD-09':
    case 'QD-10':
    case 'QD-11':
      return (
        <HubContext.Provider value={PREVIEW_HUB}>
          <QdOffersPreview id={props.id} />
        </HubContext.Provider>
      );
    case 'QD-12':
    case 'QD-13':
    case 'QD-14':
    case 'QD-15':
    case 'OC-01':
    case 'OC-02':
    case 'OC-03':
    case 'OC-04':
    case 'OC-05':
    case 'OC-06':
    case 'AQ-01':
    case 'AQ-02':
    case 'OC-07':
    case 'OC-08':
      return <OcPreview id={props.id} />;
    case 'OQ-01':
    case 'OQ-02':
    case 'OQ-03':
    case 'OQ-04':
    case 'OQ-05':
    case 'OQ-06':
    case 'OQ-07':
    case 'OQ-08':
    case 'OQ-P1':
    case 'OQ-P2':
    case 'OQ-P3':
    case 'OQ-P4':
    case 'OQ-S1':
    case 'OQ-P5':
    case 'OQ-S4':
      return <OqPreview id={props.id} />;
    case 'OQ-D1':
    case 'OQ-D2':
    case 'OQ-D3':
    case 'OQ-R1':
    case 'OQ-R2':
    case 'OQ-T1':
      return <OqPlansPreview id={props.id} />;
    case 'G-12':
      return <UsagePreview />;
    case 'OQ-U1':
      return <UsagePreview auto="off" />;
    case 'OQ-U2':
      return <UsagePreview auto="on" />;
    case 'OQ-F1':
      return <FilesPreview />;
    case 'OQ-F2':
      return <FilesPreview deleting />;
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

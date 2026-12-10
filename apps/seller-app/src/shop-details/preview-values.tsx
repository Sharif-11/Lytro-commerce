import { HubContext } from '../hub/hub-context';
import { PREVIEW_HUB } from '../hub/preview-hub';
import { ShopDetailsBody } from './screens/shop-details';

const nothing = (): void => undefined;

/**
 * F-07 with the sketch's values: মেঘ ফ্যাশন at megh-fashion.lytro.app, the owner's 01711234567 offered for WhatsApp
 * (LYTRO_PREVIEW builds only; nothing talks to a server).
 */
export function ShopDetailsPreview(): React.JSX.Element {
  return (
    <HubContext.Provider value={PREVIEW_HUB}>
      <ShopDetailsBody
        slug="megh-fashion"
        form={{
          shopName: 'মেঘ ফ্যাশন',
          phone: '01711234567',
          whatsapp: '',
          messenger: 'meghfashion',
          facebookPage: 'facebook.com/meghfashion',
          email: '',
          address: 'মিরপুর ১০, ঢাকা',
        }}
        onForm={nothing}
        errors={{}}
        offer="01711234567"
        asking={false}
        onYes={nothing}
        onOther={nothing}
        onCopy={nothing}
        logo={null}
        shopName="মেঘ ফ্যাশন"
        logoBusy={false}
        logoError={null}
        onLogo={nothing}
        typeLabel="পোশাক"
        onType={nothing}
        saving={false}
        error={null}
        onSave={nothing}
      />
    </HubContext.Provider>
  );
}

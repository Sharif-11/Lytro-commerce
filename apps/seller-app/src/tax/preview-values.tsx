import { HubContext } from '../hub/hub-context';
import { PREVIEW_HUB } from '../hub/preview-hub';
import type { TaxClasses } from './model';
import { TaxBody } from './screens/tax';

const nothing = (): void => undefined;

/** F-17's two classes: স্ট্যান্ডার্ড VAT at 5%, new products' default, and ছাড়প্রাপ্ত at 0%. */
const TAXES: TaxClasses = {
  classes: [
    { id: 't1', name: 'স্ট্যান্ডার্ড VAT', rate: '5.00' },
    { id: 't2', name: 'ছাড়প্রাপ্ত', rate: '0.00' },
  ],
  defaultId: 't1',
};

/** LYTRO_PREVIEW builds only: F-17 with the sketch's classes. */
export function TaxPreview(): React.JSX.Element {
  return (
    <HubContext.Provider value={PREVIEW_HUB}>
      <TaxBody
        taxes={TAXES}
        error={null}
        onRetry={nothing}
        canManage
        onOpen={nothing}
        onDefault={nothing}
        onAdd={nothing}
      />
    </HubContext.Provider>
  );
}

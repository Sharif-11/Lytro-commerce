import { PaymentMethod } from '@lytronix/validators';
import { Icon } from '@/components/icon';
import { logoOf } from '@/lib/brand-logos';

// Each wallet's own logo, from the one brand lookup (item 19; Rocket's and Upay's since small-fixes batch 5).

/** How money comes, as a row's lead (the prototype's `pm33Mark`): a wallet's mark, or an icon for what has none. */
export function MethodMark({
  method,
  name,
}: {
  method: PaymentMethod;
  name: string;
}): React.JSX.Element {
  const logo = logoOf(method);
  return (
    <span className="flex size-10 flex-none items-center justify-center overflow-hidden rounded-button border border-line bg-white p-[3px]">
      {logo ? (
        <img src={logo} alt={name} className="size-full object-contain" />
      ) : (
        <span className="flex text-fg-muted">
          <Icon name={method === PaymentMethod.CashOnDelivery ? 'truck' : 'banknote'} />
        </span>
      )}
    </span>
  );
}

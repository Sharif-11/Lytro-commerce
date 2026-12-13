import { useState } from 'react';
import { Link } from '@tanstack/react-router';
import { useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { AddonKind, PlanPaymentPageFrom } from '@lytronix/validators';
import { formatTaka } from '@lytronix/ui';
import { ADDONS_QUERY_KEY, useAddonPrice, usePurchaseAddon, useQuoteAddon } from '@/api/addons';
import { useBalance } from '@/api/balance';
import { useOpenPaymentPage, usePlatformWallets } from '@/api/billing';
import { Banner } from '@/components/ui/banner';
import { Button } from '@/components/ui/button';
import { buyLabel } from '@/components/ui/credit-coin';
import { Kv, RadioMark } from '@/components/ui/kv';
import { Quantity } from '@/components/ui/quantity';
import { Sheet } from '@/components/ui/sheet';
import { Switch } from '@/components/ui/switch';
import { WalletMarks } from '@/components/wallet-marks';
import { useDebouncedValue } from '@/hooks/use-debounced-value';
import { useErrorText } from '@/hooks/use-error-text';
import { formatDayMonth } from '@/lib/dates';
import { credits } from '@/lib/money';
import { walletNames, walletProviders } from '@/lib/wallet-marks';
import { useShell } from '@/shell/shell-context';
import type { AddonOffer } from '@/types/addons';
import type { UsageFigure } from '@/types/usage';
import { changedAmount } from '@/views/plan/words';
import { boughtToast, limitChange, limitMove, sizedName, usesBought } from './addon-words';

interface BuySheetProps {
  /** The add-on, as GET /addons prices it now. */
  offer: AddonOffer;
  /** The shop's own figures, for the limit before and after. */
  figures: readonly UsageFigure[];
  /** On pay-as-you-go an add-on runs its own 30 days and renews from the balance. */
  payg: boolean;
  /** PLN-20: an allowance's uses still left, for the reads before and after (Part 37's `p37-sh-reads-buy`). */
  usesLeft?: number;
  onClose: () => void;
  /** It went through or was sent for checking: the toast to end on. */
  onDone: (message: string) => void;
}

/**
 * Buy an add-on (TENANT-DASHBOARD-DESIGN §7.25, the prototype's `sh-addon-buy`): how many, the limit before and after,
 * due now for the days left -- the server's own amount for that many -- and then what it renews for; from the balance
 * (on at once) or by the platform's wallets, whose step opens in the sheet until Phase 5's page; the renewal switch,
 * sent with the request. The request is made only on the tap that commits, with the amount shown (BIL-09). Any
 * quantity, typed or stepped (Fixes · UI/UX batch 2, item 4.2): the offer prices the first ten, the server any more.
 */
export function BuySheet({
  offer,
  figures,
  payg,
  usesLeft = 0,
  onClose,
  onDone,
}: BuySheetProps): React.JSX.Element {
  const { t, i18n } = useTranslation('money');
  const errorText = useErrorText();
  const queryClient = useQueryClient();
  const { slug } = useShell();
  const balance = useBalance();
  const wallets = usePlatformWallets();
  const quote = useQuoteAddon();
  const openPage = useOpenPaymentPage();
  const purchase = usePurchaseAddon();
  const [quantity, setQuantity] = useState(1);
  const [renews, setRenews] = useState(true);
  const [changed, setChanged] = useState<string | null>(null);
  const [method, setMethod] = useState<'balance' | 'wallet' | null>(null);

  const addon = offer.addon;
  const allowance = addon.kind === AddonKind.Allowance;
  const name = allowance ? t('p37UReads') : sizedName(addon, t, i18n.language);
  // Past the offer's own amounts, the server prices the quantity once the typing rests.
  const priced = quantity <= offer.amounts.length;
  const asked = useDebouncedValue(quantity, 400);
  const price = useAddonPrice(addon.id, asked, !priced && asked === quantity);
  const far = priced ? null : price.data?.quantity === quantity ? price.data : null;
  const uses = far?.uses ?? usesBought(offer, quantity);
  const known = priced ? offer.amounts[quantity - 1] : far?.amount;
  const amount = changed ?? (known === undefined ? null : String(known));
  const tooMuch = !priced && price.isError ? errorText(price.error) : null;
  const available = balance.data && !balance.data.frozen ? Number(balance.data.amount) : null;
  const enough = available !== null && amount !== null && available >= Number(amount);
  const chosen = enough ? (method ?? 'balance') : 'wallet';
  const names = walletNames(wallets.data ?? [], i18n.language);
  const move = limitMove(addon, quantity, figures);
  const then = formatTaka((offer.renewalPrice ?? Number(addon.price)) * quantity);
  const failure = quote.error ?? purchase.error ?? openPage.error;
  const refusal = failure && changedAmount(failure) === null ? errorText(failure) : null;
  const shown = amount === null ? '…' : formatTaka(amount);
  // CR-5: an add-on is priced in taka; paid with credits, the button and the short line say the credits.
  const inCredits = amount === null ? '…' : credits(amount, i18n.language);

  function commit(): void {
    if (amount === null) return;
    setChanged(null);
    quote.mutate(
      { addonId: addon.id, quantity, amount: Number(amount), renews },
      {
        onSuccess: (made) => {
          if (chosen === 'wallet') {
            openPage.mutate({ paymentId: made.payment.id, from: PlanPaymentPageFrom.Addons });
            return;
          }
          purchase.mutate(
            { paymentId: made.payment.id, method: 'balance' },
            {
              onSuccess: (result) => {
                if (allowance) {
                  onDone(t('p37ReadsBought', { n: uses }));
                  return;
                }
                onDone(
                  boughtToast(
                    {
                      addon,
                      move,
                      invoice: result.invoice
                        ? { number: result.invoice.number, amount: result.invoice.amount }
                        : null,
                    },
                    t,
                    i18n.language,
                  ),
                );
              },
            },
          );
        },
        onError: (error) => {
          const now = changedAmount(error);
          if (now === null) return;
          setChanged(now);
          void queryClient.invalidateQueries({ queryKey: ADDONS_QUERY_KEY });
        },
      },
    );
  }

  return (
    <Sheet
      open
      title={t('abTitle', { name })}
      onClose={onClose}
      footer={
        <Button
          busy={
            quote.isPending ||
            purchase.isPending ||
            openPage.isPending ||
            openPage.isSuccess ||
            (amount === null && tooMuch === null)
          }
          disabled={amount === null}
          onClick={commit}
        >
          {chosen === 'balance'
            ? // The credit icon (sketch `ci-buy-b`): কিনুন · [coins]9,900, the word kept for screen readers.
              buyLabel(t('abBtn', { amount: '' }), inCredits)
            : t('goToPage', { amount: shown })}
        </Button>
      }
    >
      {changed ? (
        <div className="mb-3">
          <Banner tone="warn">{t('amountChanged', { amount: formatTaka(changed) })}</Banner>
        </div>
      ) : null}
      {addon.kind === AddonKind.Feature ? null : (
        // The sketch's 52 px row: its two lines from the sheet's top edge, 8 px under them.
        <div className="-mt-1 flex min-h-11 items-center gap-3 pb-2">
          <span className="flex min-w-0 flex-1 flex-col gap-0.5">
            <span className="text-[15px] font-medium">{t('abQty')}</span>
            <span className="text-[14px] text-fg-muted">
              {t('abEach', { amount: formatTaka(addon.price) })}
            </span>
          </span>
          <Quantity
            value={quantity}
            typed
            label={t('abQty')}
            onChange={(next) => {
              setQuantity(next);
              setChanged(null);
            }}
          />
        </div>
      )}
      {tooMuch ? <p className="pb-2 text-[13px] font-medium text-danger">{tooMuch}</p> : null}
      {move ? <Kv label={t('abLimit')} value={limitChange(move, t)} /> : null}
      {allowance ? (
        <Kv
          label={t('p37BuyReadsLimit')}
          value={<span className="num">{`${String(usesLeft)} → ${String(usesLeft + uses)}`}</span>}
        />
      ) : null}
      <Kv label={t('abNow')} value={shown} total />
      <p className="num text-[14px] text-fg-muted">
        {payg
          ? t('abNowNotePayg', {
              date: offer.expiresAt ? formatDayMonth(offer.expiresAt) : '',
              amount: then,
            })
          : t('abNowNote', {
              count: offer.daysLeft ?? 0,
              date: offer.expiresAt ? formatDayMonth(offer.expiresAt) : '',
              amount: then,
            })}
      </p>
      <div
        role="radiogroup"
        className="mt-3 flex flex-col rounded-card border border-line bg-neutral-50 p-4"
      >
        <button
          type="button"
          role="radio"
          aria-checked={chosen === 'balance'}
          aria-disabled={!enough}
          onClick={() => {
            if (enough) setMethod('balance');
          }}
          className={`flex min-h-16 w-full items-center gap-3 text-left ${enough ? '' : 'cursor-default opacity-55'}`}
        >
          <RadioMark on={chosen === 'balance'} />
          <span className="flex min-w-0 flex-1 flex-col gap-0.5">
            <span className="text-[15px] font-medium">{t('abBalance')}</span>
            <span className="text-[14px] text-fg-muted">
              {available === null
                ? t('abNotEnough')
                : `${t('psBalanceHas', { amount: credits(available, i18n.language) })}${enough ? '' : ` · ${t('abNotEnough')}`}`}
            </span>
          </span>
        </button>
        <button
          type="button"
          role="radio"
          aria-checked={chosen === 'wallet'}
          onClick={() => {
            setMethod('wallet');
          }}
          className="flex min-h-16 w-full items-center gap-3 pt-2.5 text-left"
        >
          <RadioMark on={chosen === 'wallet'} />
          <span className="flex min-w-0 flex-1 flex-col gap-0.5">
            <span className="text-[15px] font-medium">{t('abPage')}</span>
            <span className="truncate text-[14px] text-fg-muted">
              {walletProviders(wallets.data ?? []).join(' · ')}
            </span>
          </span>
        </button>
      </div>
      <div className="mt-3 empty:hidden">
        <WalletMarks wallets={wallets.data ?? []} />
      </div>
      {available !== null && !enough ? (
        <div className="mt-3">
          <Banner
            tone="bad"
            action={
              <Link
                to="/$shop/balance"
                params={{ shop: slug }}
                search={{ topup: 1 }}
                className="text-primary"
              >
                {t('topUp')}
              </Link>
            }
          >
            {t('abLow', {
              balance: credits(available, i18n.language),
              amount: inCredits,
              wallets: names,
            })}
          </Banner>
        </div>
      ) : null}
      <div className="flex min-h-11 items-center gap-3 py-1.5">
        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span className="text-[15px] font-medium">
            {payg ? t('abRenewRowBal') : t('abRenewRow')}
          </span>
          {payg ? null : <span className="text-[14px] text-fg-muted">{t('aoRenews')}</span>}
        </span>
        <Switch
          checked={renews}
          label={payg ? t('abRenewRowBal') : t('abRenewRow')}
          onChange={setRenews}
        />
      </div>
      {refusal ? <Banner tone="bad">{refusal}</Banner> : null}
    </Sheet>
  );
}

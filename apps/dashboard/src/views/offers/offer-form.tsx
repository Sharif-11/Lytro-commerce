import { FreeDeliveryFields, SaleListCard, WhenCard, WholeShopCard } from './offer-schedule';
import { isoOf, localOf } from './offer-times';
import { useState } from 'react';
import { useNavigate } from '@tanstack/react-router';
import { useTranslation } from 'react-i18next';
import {
  OFFER_NAME_MAX_LENGTH,
  OFFER_PERCENT_MAX,
  OfferCutKind,
  type OfferCut,
  offerCutAmount,
  OfferState,
} from '@lytronix/validators';
import { useCreateOffer, useOfferPreview, useOfferStep, useUpdateOffer } from '@/api/offers';
import { ErrorBanner } from '@/components/error-banner';
import { Icon } from '@/components/icon';
import { ActionBar } from '@/components/ui/action-bar';
import { Banner } from '@/components/ui/banner';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Chip, ChipRow } from '@/components/ui/chips';
import { EmptyState } from '@/components/ui/empty-state';
import { Field } from '@/components/ui/field';
import { useShell } from '@/shell/shell-context';
import { ShellPage } from '@/shell/shell-page';
import type { Offer, OfferPick } from '@/types/offers';
import { productCount, removePick } from './offer-picks';
import { OfferRows } from './offer-rows';
import { PickSheet } from './pick-sheet';

/** The amount typed, as the request sends it; 0 for nothing yet. */
function amountOf(typed: string): number {
  const value = Number(typed);
  return Number.isInteger(value) && value > 0 ? value : 0;
}

/** OF-2: how much off -- % or ৳, then the amount, with the rounding rule under it. */
export function CutFields({
  kind,
  amount,
  error,
  onKind,
  onAmount,
  free,
}: {
  kind: OfferCutKind;
  amount: string;
  error?: string;
  onKind: (kind: OfferCutKind) => void;
  onAmount: (amount: string) => void;
  /** OD-7: the free delivery kind's own fields, shown in place of the amount; left out, the kind isn't offered. */
  free?: React.ReactNode;
}): React.JSX.Element {
  const { t } = useTranslation('shop');
  const percent = kind === OfferCutKind.Percent;
  const isFree = kind === OfferCutKind.FreeDelivery;
  return (
    <>
      <ChipRow role="group">
        <Chip
          on={percent}
          onClick={() => {
            onKind(OfferCutKind.Percent);
          }}
        >
          {t('of.percentChip')}
        </Chip>
        <Chip
          on={kind === OfferCutKind.Taka}
          onClick={() => {
            onKind(OfferCutKind.Taka);
          }}
        >
          {t('of.takaChip')}
        </Chip>
        {free !== undefined ? (
          <Chip
            on={isFree}
            onClick={() => {
              onKind(OfferCutKind.FreeDelivery);
            }}
          >
            {t('of.freeDelivery')}
          </Chip>
        ) : null}
      </ChipRow>
      {isFree ? free : null}
      {isFree ? null : (
        <Field
          label={percent ? t('of.percentField') : t('of.takaField')}
          value={amount}
          inputMode="numeric"
          prefix={percent ? undefined : '৳'}
          suffix={percent ? <span className="font-semibold text-fg-muted">%</span> : undefined}
          max={percent ? OFFER_PERCENT_MAX : undefined}
          error={error}
          help={t('of.cutHelp')}
          onChange={(event) => {
            onAmount(event.target.value.replace(/[^\d]/g, ''));
          }}
        />
      )}
    </>
  );
}

/**
 * A new offer, or one made ready and not started (OFFERS-PLAN OF-1, OF-2, OF-14; the sketch's `of-new` and `of-bad`):
 * its name, how much off, its products with each one's price now struck through over its offer price, and then Start
 * offer, or Start later to keep it ready. A cut that takes a product below ৳1 marks it and says which, and Start waits
 * until it is fixed (OF-18).
 */
export function OfferForm({ offer }: { offer: Offer | null }): React.JSX.Element {
  const { t } = useTranslation('shop');
  const navigate = useNavigate();
  const { slug, showToast } = useShell();
  const [name, setName] = useState(offer?.name ?? '');
  const [kind, setKind] = useState<OfferCutKind>(offer?.cut.kind ?? OfferCutKind.Percent);
  const [amount, setAmount] = useState(offer ? String(offerCutAmount(offer.cut) ?? '') : '20');
  const [picks, setPicks] = useState<OfferPick[]>(
    offer?.items.map((item) => ({ productId: item.productId, designId: item.designId })) ?? [],
  );
  const [picking, setPicking] = useState(false);
  const [showAll, setShowAll] = useState(false);
  // QUANTITY-DISCOUNT-DESIGN OD-1, OD-6, OD-8, OD-9: when it runs, the অফার page switch, free delivery's least order
  // and every product.
  const [startsAt, setStartsAt] = useState(localOf(offer?.startsAt));
  const [endsAt, setEndsAt] = useState(localOf(offer?.endsAt));
  const [inSaleList, setInSaleList] = useState(offer?.inSaleList ?? true);
  const [minOrder, setMinOrder] = useState(offer?.minOrder ? String(Number(offer.minOrder)) : '');
  const [wholeShop, setWholeShop] = useState(offer?.wholeShop ?? offer === null);
  const cut: OfferCut =
    kind === OfferCutKind.FreeDelivery
      ? { kind: OfferCutKind.FreeDelivery }
      : { kind, amount: amountOf(amount) };
  const preview = useOfferPreview({ cut, items: picks, offerId: offer?.id ?? null });
  const create = useCreateOffer();
  const update = useUpdateOffer(offer?.id ?? '');
  const start = useOfferStep(offer?.id ?? '', 'start');
  const items = preview.data?.items ?? [];
  const low = items.filter((item) => item.belowOne);
  const held = items.filter((item) => item.heldBy !== null);
  const free = cut.kind === OfferCutKind.FreeDelivery;
  const every = free && wholeShop;
  // OD-4: the end comes after the start, and not in the past.
  const endIso = isoOf(endsAt);
  const startIso = isoOf(startsAt);
  const badEnd =
    endIso !== null &&
    (Date.parse(endIso) <= Date.now() ||
      (startIso !== null && Date.parse(endIso) <= Date.parse(startIso)));
  const ready =
    name.trim() !== '' &&
    (free || (offerCutAmount(cut) ?? 0) > 0) &&
    (every || picks.length > 0) &&
    !badEnd;
  const busy = create.isPending || update.isPending || start.isPending;
  const failed = create.error ?? update.error ?? start.error;

  const save = (now: boolean) => {
    const started = offer !== null && offer.state === OfferState.Running;
    const body = {
      name: name.trim(),
      cut,
      items: every ? [] : picks,
      ...(started ? {} : { startsAt: startIso }),
      endsAt: endIso,
      inSaleList,
      ...(free ? { minOrder: minOrder === '' ? null : Number(minOrder), wholeShop } : {}),
    };
    const done = (saved: Offer) => {
      showToast(t(now ? 'of.started_toast' : 'of.saved_toast'));
      void navigate({
        to: '/$shop/offers/$offerId',
        params: { shop: slug, offerId: saved.id },
        replace: offer === null,
      });
    };
    if (offer === null) {
      create.mutate({ ...body, start: now }, { onSuccess: done });
      return;
    }
    update.mutate(body, {
      onSuccess: (saved) => {
        if (now) start.mutate(undefined, { onSuccess: done });
        else done(saved);
      },
    });
  };

  return (
    <ShellPage title={offer?.name ?? t('of.newOffer')} titleInHeader={offer !== null}>
      {failed ? <ErrorBanner error={failed} /> : null}
      {low.length > 0 ? (
        <Banner tone="bad">
          {t('of.tooBigBanner', {
            names: [...new Set(low.map((item) => item.name))].join(', '),
          })}
        </Banner>
      ) : null}
      <div className="flex flex-col gap-4 lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)] lg:items-start lg:gap-6">
        <div className="flex flex-col gap-4">
          <Card>
            <Field
              label={t('of.name')}
              value={name}
              maxLength={OFFER_NAME_MAX_LENGTH}
              help={t('of.nameHelp')}
              onChange={(event) => {
                setName(event.target.value);
              }}
            />
          </Card>
          <Card>
            <div className="flex flex-col gap-3">
              <h3 className="text-[17px] font-semibold">{t('of.howMuch')}</h3>
              <CutFields
                kind={kind}
                amount={amount}
                onKind={setKind}
                onAmount={setAmount}
                free={<FreeDeliveryFields minOrder={minOrder} onMinOrder={setMinOrder} />}
              />
            </div>
          </Card>
          <WhenCard
            start={startsAt}
            end={endsAt}
            startLocked={offer !== null && offer.state === OfferState.Running}
            endError={badEnd ? t('of.qdBadEnd') : undefined}
            onStart={setStartsAt}
            onEnd={setEndsAt}
          />
          <SaleListCard on={inSaleList} onChange={setInSaleList} />
        </div>
        <div className="flex flex-col gap-3">
          {free ? <WholeShopCard whole={wholeShop} onWhole={setWholeShop} /> : null}
          {every ? null : (
            <>
              <div className="flex items-center justify-between gap-3">
                <h2 className="text-[17px] font-semibold">
                  {t('of.productsHead', { count: productCount(picks) })}
                </h2>
                <button
                  type="button"
                  className="flex items-center gap-1 font-semibold text-primary"
                  onClick={() => {
                    setPicking(true);
                  }}
                >
                  <Icon name="plus" size={18} />
                  {t('of.pick')}
                </button>
              </div>
              {picks.length === 0 ? (
                <Card>
                  <EmptyState icon="tag">{t('of.noneYet')}</EmptyState>
                </Card>
              ) : preview.isError ? (
                <ErrorBanner error={preview.error} />
              ) : (
                <Card flush>
                  <OfferRows
                    items={items}
                    showAll={showAll}
                    onShowAll={() => {
                      setShowAll(true);
                    }}
                    onRemove={(gone) => {
                      setPicks((now) =>
                        gone.reduce(
                          (left, item) =>
                            removePick(left, {
                              productId: item.productId,
                              designId: item.designId,
                            }),
                          now,
                        ),
                      );
                    }}
                  />
                </Card>
              )}
            </>
          )}
        </div>
      </div>
      <PickSheet
        open={picking}
        offerId={offer?.id ?? null}
        picked={picks}
        onClose={() => {
          setPicking(false);
        }}
        onDone={(next) => {
          setPicks(next);
          setPicking(false);
        }}
      />
      <ActionBar atEnd>
        {startIso !== null ? (
          // OD-2 (`qd-offer-dates`): a start is set, so it is only saved; it starts by itself at its time.
          <Button
            busy={busy}
            disabled={!ready || low.length > 0 || held.length > 0}
            onClick={() => {
              save(false);
            }}
          >
            {t('of.qdSave')}
          </Button>
        ) : (
          <>
            <Button
              tone="outline"
              disabled={!ready || busy}
              onClick={() => {
                save(false);
              }}
            >
              {offer ? t('of.save') : t('of.startLater')}
            </Button>
            <Button
              busy={busy}
              disabled={!ready || low.length > 0 || held.length > 0}
              onClick={() => {
                save(true);
              }}
            >
              {t('of.start')}
            </Button>
          </>
        )}
      </ActionBar>
    </ShellPage>
  );
}

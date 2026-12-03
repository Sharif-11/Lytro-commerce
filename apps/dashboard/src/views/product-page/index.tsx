import { FacebookProductNote } from '@/views/products/facebook-import';
import { useState } from 'react';
import { Link, useNavigate } from '@tanstack/react-router';
import { useTranslation } from 'react-i18next';
import {
  Permission,
  ProductKind,
  SalesBucket,
  StockTracking,
  withShareTag,
} from '@lytronix/validators';
import { formatTakaExact } from '@lytronix/ui';
import { ApiClientError } from '@lytronix/api-client';
import { useProductStock } from '@/api/attributes';
import { useProductOrders } from '@/api/orders';
import {
  useDuplicateProduct,
  useProduct,
  useProductCombos,
  useRemoveProduct,
} from '@/api/products';
import { useSales } from '@/api/sales';
import { Icon } from '@/components/icon';
import { ProductShareSheet } from '@/components/product-share/product-share';
import { ActionBar } from '@/components/ui/action-bar';
import { Button } from '@/components/ui/button';
import { buttonClass } from '@/components/ui/classes';
import { Card } from '@/components/ui/card';
import { RowList, rowClass } from '@/components/ui/list-row';
import { Sheet } from '@/components/ui/sheet';
import { StatusTag } from '@/components/ui/status-tag';
import { useCopyToClipboard } from '@/hooks/use-copy-to-clipboard';
import { useErrorText } from '@/hooks/use-error-text';
import { useOwnVisitLink } from '@/hooks/use-own-visit-link';
import { useShopAddress } from '@/hooks/use-shop-address';
import { todayInputValue } from '@/lib/dates';
import { linkOf } from '@/lib/product-link';
import { stockTotalsOf } from '@/lib/stock-totals';
import { allows } from '@/shell/hubs';
import { useShell } from '@/shell/shell-context';
import { ShellPage } from '@/shell/shell-page';
import type { ProductDetail } from '@/types/product';
import { OrderRow } from '@/views/orders/order-list';
import { useCategoryName } from '@/views/products/product-words';
import { ArchivedProduct } from '@/views/product/archived-product';
import { CombosSheet } from '@/views/product/combos-sheet';
import { InCombosDialog } from '@/views/product/in-combos-dialog';
import { combosIn } from '@/views/product/in-combos';
import { RemoveDialog } from '@/views/product/remove-dialog';
import { StockSheets, type StockSheet } from '@/views/product/stock-card';
import { useAmountText } from '@/views/product/stock-holders';
import type { StockKind } from '@/views/product/variants-card';
import { ProductHero } from './hero';
import { BatchRows, ComboParts, Fact, PageRows, StockFact, StockRows } from './stock-parts';

/** The 30 days to today (Asia/Dhaka) the page's sales figures cover. */
function lastThirtyDays(): { from: string; to: string } {
  const to = todayInputValue();
  const start = new Date(`${to}T00:00:00Z`);
  start.setUTCDate(start.getUTCDate() - 29);
  return { from: start.toISOString().slice(0, 10), to };
}

/**
 * The seller's product page (TENANT-DASHBOARD-DESIGN §7.4c, the owner, 2026-11-25), laid out mobile-first (§7.50b, the
 * sketch's `oe-pd`; the owner, 2026-11-30): one column on a phone -- the photo, the name and price, the key facts
 * (stock, and the link with Copy, Share and See), the stock by design and size as stacked rows, the last 30 days, the
 * recent orders, the rows -- with Edit, Share and more pinned at the foot. On a computer the same parts sit in two
 * columns, the actions at the top. An archived product shows its archived page as built.
 */
export function ProductPage({ productId }: { productId: string }): React.JSX.Element {
  const { t } = useTranslation('shop');
  const { t: shell } = useTranslation('shell');
  const product = useProduct(productId);
  if (product.data?.archived) return <ArchivedProduct product={product.data} />;
  return (
    <ShellPage title={null}>
      {product.isError ? (
        <p className="text-[15px] text-fg-muted">{t('notFound')}</p>
      ) : product.data ? (
        <>
          {/* FACEBOOK-CONNECT-PLAN FC-35, FC-37 (`fc-product-ai`): its post, and the AI's suggestions still in place. */}
          <FacebookProductNote productId={productId} />
          <ProductView product={product.data} />
        </>
      ) : (
        <p className="text-[15px] text-fg-muted">{shell('loading')}</p>
      )}
    </ShellPage>
  );
}

function ProductView({ product }: { product: ProductDetail }): React.JSX.Element {
  const { t } = useTranslation('shop');
  const { t: shell } = useTranslation('shell');
  const categoryName = useCategoryName();
  const amount = useAmountText();
  const navigate = useNavigate();
  const errorText = useErrorText();
  const { slug, tenant, viewer, showToast } = useShell();
  const { host } = useShopAddress();
  const mayManage = allows(viewer, [Permission.ProductsManage]);
  const mayReadStock = allows(viewer, [Permission.InventoryRead]);
  const mayManageStock = allows(viewer, [Permission.InventoryManage]);
  const mayReadOrders = allows(viewer, [Permission.OrdersRead]);
  const stock = useProductStock(product.id, { enabled: mayReadStock });
  const recent = useProductOrders(product.id, { enabled: mayReadOrders });
  const sales = useSales(
    { ...lastThirtyDays(), bucket: SalesBucket.Month, productId: product.id },
    { enabled: mayReadOrders },
  );
  const duplicate = useDuplicateProduct(product.id);
  const remove = useRemoveProduct(product.id);
  const [sharing, setSharing] = useState(false);
  const [menu, setMenu] = useState(false);
  const [removing, setRemoving] = useState<'archive' | 'hard' | null>(null);
  const [stockSheet, setStockSheet] = useState<StockSheet | null>(null);
  const { copied, copy } = useCopyToClipboard(1600);
  const inCombos = combosIn(remove.error);
  // CMB-08 (§7.50b): the combos this product is a part of, for the কম্বোতে আছে row.
  const holding = useProductCombos(product.kind === ProductKind.Combo ? null : product.id);
  const [combosOpen, setCombosOpen] = useState(false);
  const holdingCombos = holding.data?.combos ?? [];
  const combo = product.kind === ProductKind.Combo;
  const kind: StockKind = {
    tracked: product.stockTracking === StockTracking.Tracked,
    batch: product.batchTracked,
    serial: product.serialTracked,
    format: product.serialFormat,
    unit: product.stockUnit,
  };
  const shown = linkOf(host, product, null);
  const url = `https://${shown}`;
  // VISIT-COUNTER-PLAN §4, §5: opening it carries the seller's marker; a copy, Lytro's copy tag.
  const openUrl = useOwnVisitLink(url) ?? url;
  const share = (): void => {
    setMenu(false);
    setSharing(true);
  };
  const editLink = (wide: boolean): React.JSX.Element => (
    <Link
      to="/$shop/products/$productId/edit"
      params={{ shop: slug, productId: product.id }}
      className={`${buttonClass('primary', 'md')} ${wide ? '!flex-[1.6]' : ''} justify-center no-underline`}
    >
      <Icon name="pencil" />
      {t('ppEdit')}
    </Link>
  );
  const shareButton = (
    <Button tone="outline" onClick={share}>
      <Icon name="share" />
      {t('ppShare')}
    </Button>
  );
  // In the phone's bar Edit takes the most room and More its icon's (the sketch's `pd-edit`, `pd-more`).
  const moreButton = (inBar: boolean): React.JSX.Element => (
    <Button
      tone="outline"
      className={inBar ? '!w-12 !flex-none !px-0' : undefined}
      aria-label={t('ppMore')}
      onClick={() => {
        setMenu(true);
      }}
    >
      <Icon name="more" />
    </Button>
  );

  // The stock, counted: a product that counts it, for someone who may see it.
  const tracked = !combo && kind.tracked;
  const totals = tracked && stock.data ? stockTotalsOf(stock.data) : null;
  const category = categoryName(product.primaryCategoryId);
  const sold = sales.data?.totals.units[0];
  const paused = tenant.fairUse?.on === true && tenant.fairUse.paused;
  const openHistory =
    tracked && mayReadStock
      ? () => {
          setStockSheet({ kind: 'history', variantId: null });
        }
      : null;
  const openSerials =
    tracked && mayReadStock && kind.serial
      ? () => {
          setStockSheet({ kind: 'serials', variantId: null });
        }
      : null;

  // On a phone one column in the sketch's order; from 1024 px two columns. The columns are `contents` on a phone, so
  // their parts take their places in the one column by `order`.
  return (
    <div className="group/pd flex flex-col gap-section">
      {mayManage ? (
        <div className="hidden justify-end gap-2 lg:flex">
          {shareButton}
          {editLink(false)}
          {moreButton(false)}
        </div>
      ) : null}
      <div className="flex flex-col gap-section lg:grid lg:grid-cols-[minmax(0,1fr)_380px] lg:items-start lg:gap-columns">
        <div className="contents lg:flex lg:min-w-0 lg:flex-col lg:gap-section">
          <div className="order-1 lg:order-none">
            <ProductHero product={product} mayEdit={mayManage} />
          </div>
          {tracked && mayReadStock && stock.data && !kind.batch ? (
            <div className="order-4 empty:hidden lg:order-none">
              <StockRows product={product} stock={stock.data} />
            </div>
          ) : null}
          {tracked && mayReadStock && kind.batch ? (
            <div className="order-4 empty:hidden lg:order-none">
              <BatchRows
                product={product}
                onOpen={() => {
                  setStockSheet({ kind: 'batches', variantId: null });
                }}
              />
            </div>
          ) : null}
          {combo ? (
            <div className="order-4 empty:hidden lg:order-none">
              <ComboParts product={product} />
            </div>
          ) : null}
          {mayReadOrders ? (
            <Card flush className="order-6 lg:order-none">
              <div className="flex items-baseline justify-between gap-3 px-4 pt-4 pb-1">
                <h2 className="text-[17px] font-semibold">{t('ppRecent')}</h2>
                <Link
                  to="/$shop/orders"
                  params={{ shop: slug }}
                  search={{ tab: 'all', product: product.id, productName: product.name }}
                  className="inline-flex items-center gap-1 text-[14px] font-medium text-primary no-underline"
                >
                  {t('ppSeeAll')}
                  <Icon name="right" size={16} />
                </Link>
              </div>
              {recent.data && recent.data.orders.length > 0 ? (
                // The orders list's own row (ORDERS-BEYOND-STOCK OB-20): photos, name, phone, address, total, status.
                <RowList>
                  {recent.data.orders.map((order) => (
                    <OrderRow
                      key={order.id}
                      order={order}
                      selected={false}
                      search={{}}
                      picking={null}
                      wide
                    />
                  ))}
                </RowList>
              ) : (
                <p className="px-4 pb-4 text-[15px] text-fg-muted">
                  {recent.isLoading ? shell('loading') : t('ppNoOrders')}
                </p>
              )}
            </Card>
          ) : null}
        </div>
        <div className="contents lg:flex lg:min-w-0 lg:flex-col lg:gap-section">
          <div className="order-2 flex flex-col gap-1 lg:order-none">
            <div className="flex items-start justify-between gap-2.5">
              <h1 className="min-w-0 text-[22px] leading-[1.3] font-semibold break-words">
                {product.name}
              </h1>
              <span className="mt-1 flex-none">
                <StatusTag tone={product.active ? 'ok' : 'neutral'}>
                  {product.active ? t('active') : t('inactive')}
                </StatusTag>
              </span>
            </div>
            <p className="flex flex-wrap items-baseline gap-x-2.5">
              <b className="num text-[26px] font-bold">{formatTakaExact(product.basePrice)}</b>
              {category ? <span className="text-[15px] text-fg-muted">{category}</span> : null}
            </p>
          </div>
          <Card flush className="order-3 lg:order-none" data-testid="pd-facts">
            {mayReadStock ? (
              <StockFact
                product={product}
                stock={stock.data}
                combo={combo}
                tracked={tracked}
                totals={totals}
                onAdd={
                  tracked && mayManageStock
                    ? () => {
                        setStockSheet({ kind: 'add', variantId: null });
                      }
                    : null
                }
                missing={
                  kind.serial && totals && totals.missing > 0 ? (
                    <span className="text-[14px] text-warning">
                      {t('serialsHeld', {
                        held: totals.onHand - totals.missing,
                        missing: totals.missing,
                      })}
                      {mayManageStock ? (
                        <>
                          {' · '}
                          <button
                            type="button"
                            className="font-semibold text-primary"
                            onClick={() => {
                              setStockSheet({ kind: 'missing', variantId: null });
                            }}
                          >
                            {t('addMissing')}
                          </button>
                        </>
                      ) : null}
                    </span>
                  ) : null
                }
              />
            ) : null}
            <Fact icon="share" label={t('productLink')}>
              <span className="text-[15px] font-semibold break-all" data-testid="pd-link">
                {shown}
              </span>
              {paused ? (
                <span className="text-[14px] text-fg-muted">
                  {t('qsPaused', { amount: tenant.fairUse?.activationTopUp ?? 10 })}{' '}
                  <Link
                    to="/$shop/balance"
                    params={{ shop: slug }}
                    search={{ topup: 1, amount: tenant.fairUse?.activationTopUp ?? 10 }}
                    className="font-semibold whitespace-nowrap text-primary"
                  >
                    {t('qsActivate')}
                  </Link>
                </span>
              ) : !product.active ? (
                <span className="text-[14px] text-fg-muted">{t('psInactive')}</span>
              ) : null}
            </Fact>
            <div className="grid grid-cols-3 gap-2 px-4 pb-3.5">
              <Button
                tone="outline"
                className="min-h-12 px-2"
                onClick={() => {
                  void copy(withShareTag(url, 'copy')).then((ok) => {
                    if (ok) showToast(t('qsCopiedToast'));
                  });
                }}
              >
                <Icon name={copied ? 'check' : 'copy'} />
                {copied ? t('qsCopied') : t('ppCopy')}
              </Button>
              <Button tone="outline" className="min-h-12 px-2" onClick={share}>
                <Icon name="share" />
                {t('ppShare')}
              </Button>
              <a
                href={openUrl}
                target="_blank"
                rel="noopener noreferrer"
                className={`${buttonClass('outline', 'md')} min-h-12 !px-2 no-underline`}
              >
                <Icon name="external" />
                {t('ppSee')}
              </a>
            </div>
          </Card>
          {mayReadOrders ? (
            <Card className="order-5 lg:order-none">
              <div className="flex items-baseline justify-between gap-3">
                <h2 className="text-[17px] font-semibold">{t('ppLast30')}</h2>
                <Link
                  to="/$shop/sales/$productId"
                  params={{ shop: slug, productId: product.id }}
                  search={{ name: product.name }}
                  className="inline-flex items-center gap-1 text-[14px] font-medium text-primary no-underline"
                >
                  {t('ppSeeSales')}
                  <Icon name="right" size={16} />
                </Link>
              </div>
              <div className="mt-2 grid grid-cols-3 gap-2" data-testid="pd-sales">
                <Figure
                  value={amount(sold?.quantity ?? '0', sold?.unit ?? 'piece')}
                  label={(sold?.unit ?? 'piece') === 'piece' ? t('ppUnitsSold') : t('ppAmountSold')}
                />
                <Figure
                  value={formatTakaExact(sales.data?.totals.revenue ?? '0')}
                  label={t('ppSales')}
                />
                <Figure value={String(sales.data?.totals.orders ?? 0)} label={t('ppOrders')} />
              </div>
            </Card>
          ) : null}
          <div className="order-7 empty:hidden lg:order-none">
            <PageRows
              history={openHistory}
              serials={openSerials}
              combos={
                holdingCombos.length > 0
                  ? {
                      names: holdingCombos.map((each) => each.name),
                      onOpen: () => {
                        setCombosOpen(true);
                      },
                    }
                  : null
              }
            />
          </div>
        </div>
      </div>
      {mayManage ? (
        <div className="contents lg:hidden">
          <ActionBar>
            {editLink(true)}
            {shareButton}
            {moreButton(true)}
          </ActionBar>
        </div>
      ) : null}
      <ProductShareSheet
        productId={sharing ? product.id : null}
        onClose={() => {
          setSharing(false);
        }}
      />
      <Sheet
        open={menu}
        title={product.name}
        onClose={() => {
          setMenu(false);
        }}
      >
        <RowList>
          <a
            href={openUrl}
            target="_blank"
            rel="noopener noreferrer"
            className={`${rowClass} no-underline`}
          >
            <Icon name="external" />
            <span className="text-[16px] font-medium">{t('ppSeeInShop')}</span>
          </a>
          <button
            type="button"
            className={rowClass}
            disabled={duplicate.isPending}
            onClick={() => {
              duplicate.mutate(undefined, {
                onSuccess: (made) => {
                  setMenu(false);
                  showToast(t('peCopied'));
                  // The sketch's menu: "a copy of this product, opened to edit".
                  void navigate({
                    to: '/$shop/products/$productId/edit',
                    params: { shop: slug, productId: made.id },
                  });
                },
                onError: (error) => {
                  setMenu(false);
                  showToast(error instanceof ApiClientError ? errorText(error) : t('ppCopyFailed'));
                },
              });
            }}
          >
            <Icon name="copy" />
            <span className="flex flex-col text-left">
              <span className="text-[16px] font-medium">{t('duplicate')}</span>
              <span className="text-[14px] text-fg-muted">{t('ppDuplicateNote')}</span>
            </span>
          </button>
          <button
            type="button"
            className={rowClass}
            onClick={() => {
              setMenu(false);
              setRemoving('archive');
            }}
          >
            <Icon name="box" />
            <span className="flex flex-col text-left">
              <span className="text-[16px] font-medium">{t('archiveOpt')}</span>
              <span className="text-[14px] text-fg-muted">{t('archiveNote')}</span>
            </span>
          </button>
          <button
            type="button"
            className={rowClass}
            onClick={() => {
              setMenu(false);
              setRemoving('hard');
            }}
          >
            <span className="text-danger">
              <Icon name="trash" />
            </span>
            <span className="text-[16px] font-medium text-danger">{t('ppDelete')}</span>
          </button>
        </RowList>
      </Sheet>
      <RemoveDialog
        open={inCombos.length > 0 ? null : removing}
        busy={remove.isPending}
        onClose={() => {
          setRemoving(null);
        }}
        onRemove={(hard) => {
          remove.mutate(hard, {
            onSuccess: () => {
              setRemoving(null);
              showToast(t(hard ? 'peDeletedToast' : 'peArchivedToast', { name: product.name }));
              void navigate({ to: '/$shop/products', params: { shop: slug } });
            },
          });
        }}
        error={remove.isError ? errorText(remove.error) : null}
      />
      {inCombos.length > 0 ? (
        <InCombosDialog
          name={product.name}
          combos={inCombos}
          onClose={() => {
            remove.reset();
            setRemoving(null);
          }}
        />
      ) : null}
      <StockSheets
        sheet={stockSheet}
        product={product}
        stock={stock.data}
        kind={kind}
        mayManage={mayManageStock}
        onSheet={setStockSheet}
      />
      <CombosSheet
        open={combosOpen}
        combos={holdingCombos}
        onClose={() => {
          setCombosOpen(false);
        }}
      />
    </div>
  );
}

function Figure({ value, label }: { value: string; label: string }): React.JSX.Element {
  return (
    <div className="flex flex-col gap-0.5 rounded-[10px] bg-neutral-50 p-2.5">
      <b className="num text-[18px] font-bold">{value}</b>
      <span className="text-[13px] text-fg-muted">{label}</span>
    </div>
  );
}

import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { formatTaka } from '@lytronix/ui';
import { MediaPurpose } from '@lytronix/validators';
import { useStorageUsage } from '@/api/media';
import { Icon } from '@/components/icon';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Field } from '@/components/ui/field';
import { Switch } from '@/components/ui/switch';
import type { ItemRow, ShownAddOn, StripTile } from '@/lib/product-form-v2';
import type { StorageUsage } from '@/types/media';
import type { OptionSwatch } from '@/types/product';
import type { MediaItem, Uploading } from './product-media';
import { refusalText, UploadTile } from './upload-tile';
import { usePictureUpload } from './use-picture-upload';

// The product form v2 on the web (the owner 2026-12-14; the sketch's `pfw-*`, built on the quick-add card `pq-*`): the
// card -- photos or video, name, price, the description, size and colour, the category and the payment policy -- and
// আরও সেটিংস beside it as rows, each opening its own sheet; each item's price and stock on its own page.

const TILE = 'relative size-[76px] flex-none overflow-hidden rounded-[10px] bg-neutral-100';
const ADD =
  'flex size-[76px] flex-none flex-col items-center justify-center gap-0.5 rounded-[10px] border-2 border-dashed border-neutral-300 bg-surface text-[11.5px] text-fg-muted';
const DOTS =
  'absolute top-1 right-1 flex size-6 items-center justify-center rounded-full bg-[rgba(0,0,0,0.55)] text-[14px] leading-none text-white';
const BOX =
  'num h-10 rounded-[8px] border bg-surface px-2 text-center text-[15px] font-semibold outline-none focus:outline-2 focus:outline-offset-1 focus:outline-focus';

/** The card's spacing between its sections (`pfw-*`'s 8 px), on top of the card's own gap. */
export function Gap(): React.JSX.Element {
  return <div aria-hidden="true" className="h-2" />;
}

/**
 * The photos (`pfw-short`, `pfw-nodesign`, `pfw-full`): every photo its own design and its own tile, the first one the
 * cover; once grouped or named (`pfw-full`), a tile per design with its typed name. Each tile's ⋯ opens "এই ছবিটি"; the
 * photo itself the media sheet. A video is never a design. The hint under it, with নাম দিন once grouped.
 */
export function StripV2({
  tiles,
  grouped,
  designs,
  items,
  video,
  uploads,
  storage,
  readOnly,
  numberOf,
  onOpen,
  onMenu,
  onNames,
  onAddPhotos,
  onAddVideo,
  onDismiss,
  error,
}: {
  tiles: StripTile[];
  grouped: boolean;
  /** How many designs the photos make. */
  designs: number;
  items: ReadonlyMap<string, MediaItem>;
  video: MediaItem | null;
  uploads: Uploading[];
  storage: StorageUsage | undefined;
  readOnly: boolean;
  /** A photo's place among the product's photos, from 1. */
  numberOf: (photoId: string) => number;
  onOpen: () => void;
  onMenu: (photoId: string) => void;
  onNames: () => void;
  onAddPhotos: (files: File[]) => void;
  onAddVideo: (file: File) => void;
  onDismiss: (key: string) => void;
  /** Decision 1: Save tried on a new product with no photo or video yet, said under the strip. */
  error?: string;
}): React.JSX.Element {
  const { t } = useTranslation('shop');
  const photoInput = useRef<HTMLInputElement>(null);
  const videoInput = useRef<HTMLInputElement>(null);
  const tile = (
    key: string,
    photoId: string,
    caption: string | null,
    sub: boolean,
    cover: boolean,
    label: string,
  ) => {
    const thumbnail = items.get(photoId)?.thumbnail;
    return (
      <div key={key} className="flex w-[76px] flex-none flex-col">
        <span className={TILE}>
          <button type="button" aria-label={label} className="size-full" onClick={onOpen}>
            {thumbnail ? (
              <img src={thumbnail} alt="" className="block size-full object-cover" />
            ) : null}
          </button>
          {readOnly ? null : (
            <button
              type="button"
              aria-label={t('qaThisPhoto', { n: numberOf(photoId) })}
              aria-haspopup="dialog"
              className={DOTS}
              onClick={() => {
                onMenu(photoId);
              }}
            >
              ⋯
            </button>
          )}
          {cover ? (
            <span className="absolute top-1 left-1 rounded-[6px] bg-[rgba(0,0,0,0.62)] px-[5px] text-[11px] font-semibold text-white">
              {t('pfwCover')}
            </span>
          ) : null}
        </span>
        {caption ? (
          <span
            className={`mt-1 truncate text-[12.5px] ${sub ? 'font-medium text-fg-muted' : 'font-semibold text-fg'}`}
          >
            {caption}
          </span>
        ) : null}
      </div>
    );
  };
  // Three parts of the card (the label, the tiles, the hint), spaced by the card's own gap as drawn.
  return (
    <>
      <span className="text-[14px] font-medium text-fg-muted">
        {t('pfwPhotosVideo')}
        {grouped ? (
          <>
            {' · '}
            <b className="font-bold">{t('pfwDesignsN', { count: designs })}</b>
          </>
        ) : designs > 1 ? (
          <span className="font-normal"> {t('pfwPhotosNote')}</span>
        ) : null}
      </span>
      <div className="mb-1.5 flex flex-wrap items-start gap-2.5">
        {tiles.map((each) =>
          each.kind === 'design'
            ? tile(
                each.key,
                each.photoIds[0] ?? '',
                each.name || null,
                false,
                false,
                each.name || t('mmPhoto', { n: numberOf(each.photoIds[0] ?? '') }),
              )
            : tile(
                each.photoId,
                each.photoId,
                each.plain ? t('pfwPlain') : null,
                true,
                each.cover,
                t('mmPhoto', { n: numberOf(each.photoId) }),
              ),
        )}
        {video ? (
          <div className="flex w-[76px] flex-none flex-col">
            <button type="button" aria-label={t('video')} className={TILE} onClick={onOpen}>
              <img src={video.thumbnail} alt="" className="block size-full object-cover" />
              <span
                aria-hidden="true"
                className="absolute inset-0 flex items-center justify-center text-white"
              >
                <Icon name="play" size={22} />
              </span>
            </button>
          </div>
        ) : null}
        {uploads.map((upload) => (
          <UploadTile
            key={upload.key}
            upload={upload}
            storage={storage}
            onDismiss={() => {
              onDismiss(upload.key);
            }}
          />
        ))}
        {readOnly ? null : (
          <>
            <button type="button" className={ADD} onClick={() => photoInput.current?.click()}>
              <Icon name="camera" size={18} />
              {t('addPhoto')}
            </button>
            {video ? null : (
              <button type="button" className={ADD} onClick={() => videoInput.current?.click()}>
                <Icon name="image" size={18} />
                {t('addVideo')}
              </button>
            )}
          </>
        )}
      </div>
      {error ? (
        <p role="alert" className="mt-0.5 text-[13px] font-medium text-danger">
          {error}
        </p>
      ) : null}
      {designs > 0 && !readOnly ? (
        <p className="mt-0.5 text-[13px] text-fg-muted">
          {t('pfwHint')}
          {grouped ? (
            <>
              {' '}
              <button type="button" className="font-semibold text-primary" onClick={onNames}>
                {t('pfwNameThem')}
              </button>
            </>
          ) : null}
        </p>
      ) : null}
      <input
        ref={photoInput}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        multiple
        hidden
        onChange={(event) => {
          onAddPhotos([...(event.target.files ?? [])]);
          event.target.value = '';
        }}
      />
      <input
        ref={videoInput}
        type="file"
        accept="video/mp4,video/webm"
        hidden
        onChange={(event) => {
          const file = event.target.files?.[0];
          if (file) onAddVideo(file);
          event.target.value = '';
        }}
      />
    </>
  );
}

/** বিবরণ (ঐচ্ছিক) on the card: one line of what is written, a click opening the large sheet (`pfw-desc`). */
export function DescriptionBox({
  value,
  error,
  readOnly,
  onOpen,
}: {
  value: string;
  error: string | undefined;
  readOnly: boolean;
  onOpen: () => void;
}): React.JSX.Element {
  const { t } = useTranslation('shop');
  const written = value.trim() !== '';
  return (
    <div className="flex flex-col gap-1.5">
      <span id="pfw-desc-label" className="text-[14px] font-medium text-fg-muted">
        {t('description')} <span className="font-normal">{t('qaOptional')}</span>
      </span>
      <button
        type="button"
        aria-labelledby="pfw-desc-label pfw-desc-value"
        aria-haspopup="dialog"
        disabled={readOnly}
        onClick={onOpen}
        className={[
          'flex h-12 cursor-text items-center rounded-control border bg-surface px-3 text-left text-[16px] disabled:cursor-default',
          error ? 'border-danger' : 'border-line-strong',
        ].join(' ')}
      >
        <span
          id="pfw-desc-value"
          className={`min-w-0 flex-1 truncate ${written ? 'text-fg' : 'text-fg-subtle'}`}
        >
          {written ? value.replace(/\s+/g, ' ').trim() : t('pfwDescPh')}
        </span>
      </button>
      {error ? <p className="text-[13px] font-medium text-danger">{error}</p> : null}
    </div>
  );
}

/** "+ সাইজ", "+ রং", "+ অন্য অপশন" (`pfw-short`): a dashed button each, before any is chosen. */
export function DashButton({
  label,
  onOpen,
}: {
  label: string;
  onOpen: () => void;
}): React.JSX.Element {
  return (
    <button
      type="button"
      className="inline-flex h-11 items-center justify-center gap-1.5 rounded-[8px] border border-dashed border-primary bg-surface px-5 text-[15px] font-semibold text-primary"
      onClick={onOpen}
    >
      <Icon name="plus" size={18} />
      {label}
    </button>
  );
}

/** "প্রতিটা আইটেমের দাম আর স্টক" (`pfw-full`): the amber row opening each item's price and stock. */
export function ItemsLink({
  sum,
  differing,
  onOpen,
}: {
  sum: string;
  differing: number;
  onOpen: () => void;
}): React.JSX.Element {
  const { t } = useTranslation('shop');
  return (
    <button
      type="button"
      className="mt-3 flex w-full items-center justify-between gap-2 rounded-[12px] bg-[#fff8e5] px-3.5 py-3 text-left shadow-[inset_0_0_0_1px_#f2d38a]"
      onClick={onOpen}
    >
      <span className="flex min-w-0 flex-col">
        <b className="font-semibold text-fg">{t('pfwItemsLink')}</b>
        <span className="num text-[13px] text-fg-muted">
          {sum} · {differing > 0 ? t('pfwPricesDiffer', { count: differing }) : t('pfwPricesSame')}
        </span>
      </span>
      <span className="flex-none text-fg-muted">
        <Icon name="right" size={16} />
      </span>
    </button>
  );
}

/** A swatch beside a value: its colour, or its small round picture. */
export function SwatchMark({
  swatch,
  size = 14,
}: {
  swatch: OptionSwatch;
  size?: number;
}): React.JSX.Element | null {
  if (!swatch.swatchColor && !swatch.swatchImage) return null;
  return (
    <span
      aria-hidden="true"
      className="flex-none overflow-hidden rounded-full border border-line"
      style={{ width: size, height: size, background: swatch.swatchColor ?? undefined }}
    >
      {swatch.swatchImage ? (
        <img src={swatch.swatchImage.urls.thumbnail} alt="" className="size-full object-cover" />
      ) : null}
    </span>
  );
}

/** Pictures to choose from: the product's own photos, and a new one uploaded. */
export function PicturePicker({
  photos,
  chosen,
  uploading,
  onChoose,
  onUpload,
}: {
  photos: readonly MediaItem[];
  chosen: string | null;
  uploading: boolean;
  onChoose: (photo: { id: string; thumbnail: string }) => void;
  onUpload: (file: File) => void;
}): React.JSX.Element {
  const { t } = useTranslation('shop');
  const input = useRef<HTMLInputElement>(null);
  return (
    <div className="flex flex-col gap-1.5">
      <p className="text-[13px] text-fg-muted">{t('pfwFromPhotos')}</p>
      <div className="flex flex-wrap gap-2">
        {photos.map((photo, at) => (
          <button
            key={photo.id}
            type="button"
            aria-label={t('mmPhoto', { n: at + 1 })}
            aria-pressed={chosen === photo.id}
            className={`size-[52px] overflow-hidden rounded-[8px] ${chosen === photo.id ? 'outline-2 outline-offset-2 outline-primary' : ''}`}
            onClick={() => {
              onChoose(photo);
            }}
          >
            <img src={photo.thumbnail} alt="" className="size-full object-cover" />
          </button>
        ))}
        <button
          type="button"
          disabled={uploading}
          className="flex size-[52px] flex-col items-center justify-center rounded-[8px] border-2 border-dashed border-neutral-300 text-[11px] text-fg-muted"
          onClick={() => input.current?.click()}
        >
          <Icon name="camera" size={16} />
          {t('pfwNewPicture')}
        </button>
      </div>
      <input
        ref={input}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        hidden
        onChange={(event) => {
          const file = event.target.files?.[0];
          if (file) onUpload(file);
          event.target.value = '';
        }}
      />
    </div>
  );
}

/** One row of আরও সেটিংস (`pfwRow`): what it is, what it is set to (or "সেট করা নেই"), a chevron. */
export function MoreRowV2({
  title,
  sub,
  disabled = false,
  onOpen,
}: {
  title: string;
  sub: string;
  disabled?: boolean;
  onOpen: () => void;
}): React.JSX.Element {
  return (
    <button
      type="button"
      disabled={disabled}
      className="flex w-full items-center justify-between gap-3 border-b border-line py-2.5 text-left disabled:cursor-default"
      onClick={onOpen}
    >
      <span className="flex min-w-0 flex-col">
        <b className="block font-semibold text-fg">{title}</b>
        <span className="text-[13px] text-fg-muted">{sub}</span>
      </span>
      {disabled ? null : (
        <span className="flex-none text-fg-muted">
          <Icon name="right" size={16} />
        </span>
      )}
    </button>
  );
}

/** আরও সেটিংস (`pfw-short`'s right column): its heading, its rows, then শপে দেখান, and পুরো এডিটর at its foot. */
export function MoreCardV2({
  active,
  readOnly,
  children,
  onActive,
  onFull,
}: {
  active: boolean;
  readOnly: boolean;
  children: React.ReactNode;
  onActive: (active: boolean) => void;
  onFull: (() => void) | null;
}): React.JSX.Element {
  const { t } = useTranslation('shop');
  return (
    <Card className="flex flex-col px-5 py-4">
      <h2 className="mb-1 text-[16px] font-bold">{t('moreSettings')}</h2>
      {children}
      <div className="flex items-start gap-3 py-2.5">
        <span className="mt-0.5 flex-none">
          <Switch checked={active} disabled={readOnly} label={t('pfwShown')} onChange={onActive} />
        </span>
        <span className="flex flex-col">
          <span className="text-[15px] font-medium">{t('pfwShown')}</span>
          <span className="mt-0.5 text-[13px] text-fg-muted">{t('pfwShownHint')}</span>
        </span>
      </div>
      {onFull ? (
        <button
          type="button"
          className="mt-2 mb-1 self-start text-[14px] font-medium text-primary"
          onClick={onFull}
        >
          {t('oeFull')}
        </button>
      ) : null}
    </Card>
  );
}

/** An add-on's picture as a 40 px tile: its thumbnail, or a dashed tile with the camera while it has none. */
function AddOnPicture({
  thumbnail,
  label,
  readOnly,
  onPick,
}: {
  thumbnail: string | null | undefined;
  label: string;
  readOnly: boolean;
  onPick: () => void;
}): React.JSX.Element {
  if (readOnly) {
    return thumbnail ? (
      <img src={thumbnail} alt="" className="size-10 flex-none rounded-[8px] object-cover" />
    ) : (
      <span className="size-10 flex-none rounded-[8px] bg-neutral-100" />
    );
  }
  return (
    <button
      type="button"
      aria-label={label}
      className={
        thumbnail
          ? 'size-10 flex-none overflow-hidden rounded-[8px]'
          : 'flex size-10 flex-none items-center justify-center rounded-[8px] border-2 border-dashed border-neutral-300 text-fg-muted'
      }
      onClick={onPick}
    >
      {thumbnail ? (
        <img src={thumbnail} alt="" className="size-full object-cover" />
      ) : (
        <Icon name="camera" size={16} />
      )}
    </button>
  );
}

/**
 * The add-ons (`pfw-addons`, PF-08): extras the shopper may take with it, each its name, extra price and picture (the
 * owner approved its column 2026-12-15); the shopper ticks any, nothing is counted. A picture is one of the product's
 * photos or a new one, chosen in `pfw-imgswatch`'s way: the photos, or a file uploaded.
 */
export function AddOnsPanel({
  list,
  others,
  photos,
  readOnly,
  onChange,
}: {
  list: ShownAddOn[];
  /** The product's other add-on groups (a required choice), kept as they are. */
  others: number;
  /** The product's photos, to take a picture from. */
  photos: readonly MediaItem[];
  readOnly: boolean;
  onChange: (list: ShownAddOn[]) => void;
}): React.JSX.Element {
  const { t } = useTranslation('shop');
  const [name, setName] = useState('');
  const [price, setPrice] = useState('');
  const [picture, setPicture] = useState<{ id: string; thumbnail: string } | null>(null);
  // Where a picture chosen goes: the add-on being typed, or a listed one by its place; null while none is asked.
  const [picking, setPicking] = useState<'new' | number | null>(null);
  const upload = usePictureUpload(MediaPurpose.ProductImage);
  const storage = useStorageUsage({ enabled: upload.upload?.stage === 'refused' });
  const put = (chosen: { id: string; thumbnail: string } | null): void => {
    if (picking === 'new') setPicture(chosen);
    else if (picking !== null)
      onChange(
        list.map((addOn, at) =>
          at === picking
            ? { ...addOn, imageId: chosen?.id ?? null, thumbnail: chosen?.thumbnail ?? null }
            : addOn,
        ),
      );
    setPicking(null);
  };
  const add = (): void => {
    if (name.trim() === '') return;
    onChange([
      ...list,
      {
        name: name.trim(),
        price: price.trim(),
        imageId: picture?.id ?? null,
        thumbnail: picture?.thumbnail ?? null,
      },
    ]);
    setName('');
    setPrice('');
    setPicture(null);
    setPicking(null);
  };
  const toggle = (where: 'new' | number): void => {
    setPicking((current) => (current === where ? null : where));
  };
  const chosenNow =
    picking === 'new'
      ? (picture?.id ?? null)
      : picking === null
        ? null
        : (list[picking]?.imageId ?? null);
  const picker =
    picking !== null && !readOnly ? (
      <div className="flex flex-col gap-1.5">
        <PicturePicker
          photos={photos}
          chosen={chosenNow}
          uploading={upload.busy}
          onChoose={put}
          onUpload={(file) => {
            void upload.start(file).then((media) => {
              if (media?.urls) put({ id: media.id, thumbnail: media.urls.thumbnail });
            });
          }}
        />
        {upload.upload?.stage === 'refused' ? (
          <p className="text-[13px] font-medium text-danger">
            {refusalText(upload.upload, storage.data, t)}
          </p>
        ) : null}
      </div>
    ) : null;
  return (
    <Card className="px-5 py-4">
      <div className="flex flex-col gap-2.5 border-t border-neutral-100 pt-3">
        <h3 className="text-[14px] font-bold">{t('pfwAddOnsHead')}</h3>
        {list.map((addOn, at) => (
          <div
            key={`${addOn.name}-${String(at)}`}
            className="flex flex-col gap-2 border-b border-line py-2"
          >
            <div className="flex items-center gap-3">
              <AddOnPicture
                thumbnail={addOn.thumbnail}
                label={t('pfwPictureOf', { value: addOn.name })}
                readOnly={readOnly}
                onPick={() => {
                  toggle(at);
                }}
              />
              <div className="flex min-w-0 flex-1 flex-col">
                <b className="truncate font-semibold">{addOn.name}</b>
                <span className="num text-[13px] text-fg-muted">
                  +{formatTaka(Number(addOn.price) || 0)}
                </span>
              </div>
              {readOnly ? null : (
                <button
                  type="button"
                  aria-label={t('pfwAddOnRemove', { name: addOn.name })}
                  className="text-fg-muted"
                  onClick={() => {
                    if (picking === at) setPicking(null);
                    onChange(list.filter((_, index) => index !== at));
                  }}
                >
                  <Icon name="x" size={16} />
                </button>
              )}
            </div>
            {picking === at ? (
              <>
                {picker}
                {addOn.imageId ? (
                  <button
                    type="button"
                    className="self-start text-[14px] font-semibold text-danger-text"
                    onClick={() => {
                      put(null);
                    }}
                  >
                    {t('remove')}
                  </button>
                ) : null}
              </>
            ) : null}
          </div>
        ))}
        {readOnly ? null : (
          <>
            <div className="mt-2.5 grid grid-cols-2 gap-3">
              <Field
                label={t('name')}
                placeholder={t('pfwAddOnPh')}
                value={name}
                maxLength={60}
                onChange={(event) => {
                  setName(event.target.value);
                }}
              />
              <Field
                label={t('pfwAddOnPrice')}
                prefix="৳"
                inputMode="decimal"
                className="num"
                placeholder="0"
                value={price}
                onChange={(event) => {
                  setPrice(event.target.value);
                }}
              />
            </div>
            <div className="flex items-center gap-3">
              <AddOnPicture
                thumbnail={picture?.thumbnail}
                label={t('pfwAddOnPhoto')}
                readOnly={false}
                onPick={() => {
                  toggle('new');
                }}
              />
              <button
                type="button"
                className="text-[14px] font-semibold text-primary"
                onClick={() => {
                  toggle('new');
                }}
              >
                {picture ? t('pfwChange') : t('pfwGivePicture')}
              </button>
              {picture ? (
                <button
                  type="button"
                  className="text-[14px] font-semibold text-danger-text"
                  onClick={() => {
                    setPicture(null);
                    setPicking(null);
                  }}
                >
                  {t('remove')}
                </button>
              ) : null}
            </div>
            {picking === 'new' ? picker : null}
            <Button tone="outline" size="sm" disabled={name.trim() === ''} onClick={add}>
              <Icon name="plus" size={14} /> {t('pfwAddOnAdd')}
            </Button>
          </>
        )}
        {others > 0 ? (
          <p className="text-[13px] text-fg-muted">{t('pfwAddOnsOthers', { count: others })}</p>
        ) : null}
      </div>
    </Card>
  );
}

/**
 * Each item's price and stock (`pfw-items`, PF-06): a row per item, the price box starting at the main price (amber
 * once it differs) and the stock box (empty: not counted). A saved product's stock boxes add to what it holds, as its
 * quick Add stock did; `stock` null shows no stock column.
 */
export function ItemsTable({
  rows,
  mainPrice,
  unitWord,
  covers,
  readOnly,
  stock,
  priceProblems,
  onPrice,
}: {
  rows: ItemRow[];
  mainPrice: string;
  unitWord: string;
  covers: (designKey: string) => string | undefined;
  readOnly: boolean;
  stock: {
    head: string;
    value: (row: ItemRow) => string;
    problem: (row: ItemRow) => string | undefined;
    onChange: (row: ItemRow, value: string) => void;
    onSame: ((value: string) => void) | null;
    added: boolean;
  } | null;
  priceProblems: (row: ItemRow) => string | undefined;
  onPrice: (row: ItemRow, value: string) => void;
}): React.JSX.Element {
  const { t } = useTranslation('shop');
  const [same, setSame] = useState('');
  return (
    <div className="flex flex-col">
      {stock?.onSame && !readOnly ? (
        <div className="mb-2.5 flex items-center gap-2 text-[14px] text-fg-muted">
          <span>{t('qaSame')}</span>
          <input
            aria-label={t('qaSame')}
            inputMode="numeric"
            className={`${BOX} w-[72px] border-line-strong`}
            value={same}
            onChange={(event) => {
              setSame(event.target.value);
            }}
          />
          <Button
            tone="outline"
            size="sm"
            disabled={same.trim() === ''}
            onClick={() => {
              stock.onSame?.(same.trim());
            }}
          >
            {t('qaFill')}
          </Button>
        </div>
      ) : null}
      <div className="-mx-1.5 overflow-x-auto">
        <table className="border-separate border-spacing-1.5">
          <thead>
            <tr>
              <th scope="col" className="text-center text-[13px] font-semibold text-fg-muted">
                {t('pfwItem')}
              </th>
              <th scope="col" className="text-center text-[13px] font-semibold text-fg-muted">
                {t('price')}
              </th>
              {stock ? (
                <th scope="col" className="text-center text-[13px] font-semibold text-fg-muted">
                  {stock.added ? `${stock.head} (${unitWord})` : stock.head}
                </th>
              ) : null}
            </tr>
          </thead>
          <tbody>
            {rows.map((item, at) => {
              const label = item.label || t('pfwItemN', { n: at + 1 });
              const cover = item.designKey ? covers(item.designKey) : undefined;
              const own = item.row.price.trim() !== '';
              const priceProblem = priceProblems(item);
              const stockProblem = stock?.problem(item);
              return (
                <tr key={item.row.optionIds.join('&')}>
                  <th scope="row" className="min-w-[104px] text-left">
                    <span className="flex items-center gap-2 text-[13px] font-semibold whitespace-nowrap text-fg">
                      {cover ? (
                        <img
                          src={cover}
                          alt=""
                          className="size-9 flex-none rounded-[6px] object-cover"
                        />
                      ) : item.swatch ? (
                        <SwatchMark swatch={item.swatch} size={22} />
                      ) : null}
                      {item.label}
                    </span>
                  </th>
                  <td>
                    <span
                      className={[
                        'flex h-10 min-w-[56px] items-center justify-center rounded-[8px] border px-1.5 focus-within:outline-2 focus-within:outline-offset-1 focus-within:outline-focus',
                        priceProblem
                          ? 'border-danger bg-danger-soft'
                          : own
                            ? 'border-[#d9a520] bg-[#fff8e5] shadow-[inset_0_0_0_0.5px_#d9a520]'
                            : 'border-line-strong bg-surface',
                      ].join(' ')}
                    >
                      <span aria-hidden="true" className="num text-[15px] font-semibold">
                        ৳
                      </span>
                      <input
                        aria-label={t('pfwItemPrice', { item: label })}
                        aria-invalid={priceProblem ? true : undefined}
                        inputMode="decimal"
                        readOnly={readOnly}
                        className="num min-w-[1ch] bg-transparent text-center text-[15px] font-semibold outline-none [field-sizing:content]"
                        value={own ? item.row.price : mainPrice}
                        onChange={(event) => {
                          onPrice(item, event.target.value);
                        }}
                      />
                    </span>
                  </td>
                  {stock ? (
                    <td>
                      <input
                        aria-label={
                          stock.added
                            ? t('pfwItemAdd', { item: label })
                            : t('pfwItemStock', { item: label })
                        }
                        aria-invalid={stockProblem ? true : undefined}
                        title={stockProblem}
                        inputMode="decimal"
                        readOnly={readOnly}
                        className={`${BOX} w-[56px] ${stockProblem ? 'border-danger bg-danger-soft' : 'border-line-strong'}`}
                        value={stock.value(item)}
                        onChange={(event) => {
                          stock.onChange(item, event.target.value);
                        }}
                      />
                    </td>
                  ) : null}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {rows.some((item) => priceProblems(item) ?? stock?.problem(item)) ? (
        <p role="alert" className="mt-1 text-[13px] font-medium text-danger">
          {rows.map((item) => priceProblems(item) ?? stock?.problem(item)).find(Boolean)}
        </p>
      ) : null}
    </div>
  );
}

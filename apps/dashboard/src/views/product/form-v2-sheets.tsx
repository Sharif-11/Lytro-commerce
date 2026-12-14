import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  MAX_VARIANT_ATTRIBUTES,
  MediaPurpose,
  READY_SIZES,
  StockUnit,
  SWATCH_PALETTE,
  type SwatchPick,
} from '@lytronix/validators';
import { useStorageUsage } from '@/api/media';
import { Icon } from '@/components/icon';
import { Button } from '@/components/ui/button';
import { Field } from '@/components/ui/field';
import { Sheet } from '@/components/ui/sheet';
import { Switch } from '@/components/ui/switch';
import { CLOTHING_NUMBERS, SHOE_NUMBERS } from '@/lib/quick-add';
import { findByValue, type ColourChoice } from '@/lib/product-form-v2';
import type { ImageView } from '@/types/me';
import type { OptionSwatch } from '@/types/product';
import { ChoiceList, ChoiceRow } from './choice-list';
import { PicturePicker, SwatchMark } from './form-v2';
import type { MediaItem } from './product-media';
import { refusalText } from './upload-tile';
import type { ColourPick } from './use-option-writer';
import { usePictureUpload } from './use-picture-upload';

// The product form v2's sheets on the web (the sketch's `pfw-desc`, `pfw-designs`, `pfw-option`, `pfw-colour`,
// `pfw-imgswatch`, and the size and colour of PF-04), and আরও সেটিংস' small ones: each keeps what is typed until its
// button, then hands it back.

/** A sheet whose body is drawn only while it is open, so nothing of a closed one sits in the page. */
function OpenSheet(props: React.ComponentProps<typeof Sheet>): React.JSX.Element {
  return <Sheet {...props}>{props.open ? props.children : null}</Sheet>;
}

/** A sheet's own copy of what it edits, taken afresh each time it opens. */
function useOpened<T>(open: boolean, from: () => T): [T, (value: T | ((current: T) => T)) => void] {
  const [value, setValue] = useState<T>(from);
  const [wasOpen, setWasOpen] = useState(open);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) setValue(from());
  }
  return [value, setValue];
}

/** A value chip (`pq-v`): its swatch, its words, and its own ✕ or a tick when chosen. */
function ValueChip({
  label,
  swatch,
  on,
  onToggle,
  removeLabel,
}: {
  label: string;
  swatch?: OptionSwatch;
  on: boolean;
  onToggle: () => void;
  removeLabel?: string;
}): React.JSX.Element {
  return (
    <button
      type="button"
      aria-pressed={removeLabel ? undefined : on}
      aria-label={removeLabel}
      className={[
        'inline-flex h-11 min-w-[52px] items-center justify-center gap-1.5 rounded-[10px] border px-3 text-[15px] font-semibold',
        on ? 'border-primary bg-primary-soft text-fg' : 'border-line-strong bg-surface text-fg',
      ].join(' ')}
      onClick={onToggle}
    >
      {swatch ? <SwatchMark swatch={swatch} /> : null}
      {label}
      {removeLabel ? <Icon name="x" size={14} /> : null}
    </button>
  );
}

/** The description as a large sheet (`pfw-desc`): room to write, what shoppers ask under it, ঠিক আছে. */
export function DescriptionSheet({
  open,
  value,
  readOnly,
  onDone,
  onClose,
}: {
  open: boolean;
  value: string;
  readOnly: boolean;
  onDone: (description: string) => void;
  onClose: () => void;
}): React.JSX.Element {
  const { t } = useTranslation('shop');
  const [text, setText] = useOpened(open, () => value);
  return (
    <OpenSheet
      open={open}
      title={t('description')}
      onClose={onClose}
      footer={
        <Button
          wide
          onClick={() => {
            onDone(text);
          }}
        >
          {t('qaOk')}
        </Button>
      }
    >
      <div className="flex flex-col gap-1.5">
        <textarea
          aria-label={t('description')}
          aria-describedby="pfw-desc-help"
          value={text}
          readOnly={readOnly}
          maxLength={5000}
          className="min-h-[340px] resize-none rounded-control border border-line-strong bg-surface p-3 text-[16px] leading-[1.6] outline-none focus:outline-2 focus:outline-offset-1 focus:outline-focus"
          onChange={(event) => {
            setText(event.target.value);
          }}
        />
        <p id="pfw-desc-help" className="text-[13px] text-fg-muted">
          {t('pfwDescHelp')}
        </p>
      </div>
    </OpenSheet>
  );
}

/**
 * The designs' names (`pfw-designs`, PF-13): optional; a name typed shows under its photo for shoppers too, none shows
 * none. A box starts with the typed name only.
 */
export function NamesSheet({
  open,
  designs,
  onDone,
  onClose,
}: {
  open: boolean;
  designs: { key: string; name: string; cover: string | undefined; photo: number }[];
  onDone: (names: Record<string, string>) => void;
  onClose: () => void;
}): React.JSX.Element {
  const { t } = useTranslation('shop');
  const [names, setNames] = useOpened(open, () =>
    Object.fromEntries(designs.map((design) => [design.key, design.name])),
  );
  return (
    <OpenSheet
      open={open}
      title={t('pfwNamesTitle')}
      onClose={onClose}
      footer={
        <Button
          wide
          onClick={() => {
            onDone(names);
          }}
        >
          {t('qaOk')}
        </Button>
      }
    >
      <p className="text-[14px] text-fg-muted">{t('pfwNamesNote')}</p>
      {designs.map((design) => (
        <div key={design.key} className="flex items-center gap-3">
          {design.cover ? (
            <img
              src={design.cover}
              alt=""
              className="size-[52px] flex-none rounded-[10px] object-cover"
            />
          ) : (
            <span className="size-[52px] flex-none rounded-[10px] bg-neutral-100" />
          )}
          <Field
            className="flex-1"
            label={t('name')}
            aria-label={t('pfwDesignNameOf', { n: design.photo })}
            placeholder={t('pfwNoName')}
            maxLength={80}
            value={names[design.key] ?? ''}
            onChange={(event) => {
              const value = event.target.value;
              setNames((current) => ({ ...current, [design.key]: value }));
            }}
          />
        </div>
      ))}
    </OpenSheet>
  );
}

/**
 * Size and colour (PF-04 on the web): a clothing shop's ready sizes -- S to XXL, free size, its number sizes, one typed --
 * and colours, each with its swatch; "অন্য রং" opens a colour of the seller's own. The line under them says how many
 * items they make. ঠিক আছে hands back the sizes and colours chosen.
 */
export function SizeColourSheet({
  open,
  preset,
  sizes,
  colours,
  chosenColours,
  added,
  busy,
  error,
  sum,
  onOtherColour,
  onDone,
  onClose,
}: {
  open: boolean;
  preset: 'clothing' | 'shoes';
  /** The sizes on the product now. */
  sizes: readonly string[];
  /** The colours offered. */
  colours: readonly ColourChoice[];
  /** The colours on the product now. */
  chosenColours: readonly string[];
  /** Colours made in "অন্য রং" while the sheet is open: offered and chosen. */
  added: readonly ColourPick[];
  busy: boolean;
  error: string | null;
  /** The items' sum for this many sizes and colours: its words, and whether it is past the limit. */
  sum: (sizes: number, colours: number) => { text: string; over: boolean };
  onOtherColour: () => void;
  onDone: (sizes: string[], colours: ColourPick[]) => void;
  onClose: () => void;
}): React.JSX.Element {
  const { t } = useTranslation('shop');
  const [picked, setPicked] = useOpened(open, () => [...sizes]);
  const [chosen, setChosen] = useOpened(open, () => [...chosenColours]);
  const [typed, setTyped] = useState('');
  const [seen, setSeen] = useState(0);
  // A colour made in "অন্য রং" comes back chosen.
  if (added.length !== seen) {
    setSeen(added.length);
    const fresh = added.slice(seen).map((each) => each.value);
    if (fresh.length > 0)
      setChosen((current) => [...current, ...fresh.filter((value) => !current.includes(value))]);
  }
  const free = t('qaFreeSize');
  const numbers = preset === 'shoes' ? SHOE_NUMBERS : CLOTHING_NUMBERS;
  const extra = picked.filter(
    (value) => !READY_SIZES.includes(value) && value !== free && !numbers.includes(value),
  );
  const offered: (ColourChoice & { pick?: ColourPick })[] = [
    ...colours,
    ...added
      .filter((each) => !findByValue(colours, each.value))
      .map((each) => ({
        value: each.value,
        swatchColor: each.pick.kind === 'colour' ? each.pick.hex : null,
        swatchImage: each.picture,
        pick: each,
      })),
  ];
  const toggleSize = (value: string): void => {
    setPicked((current) =>
      current.includes(value) ? current.filter((each) => each !== value) : [...current, value],
    );
  };
  const toggleColour = (value: string): void => {
    setChosen((current) =>
      current.includes(value) ? current.filter((each) => each !== value) : [...current, value],
    );
  };
  const line = sum(picked.length, chosen.length);
  return (
    <OpenSheet
      open={open}
      title={t('pfwSizeColour')}
      onClose={onClose}
      footer={
        <Button
          wide
          busy={busy}
          disabled={line.over}
          onClick={() => {
            const order = [...READY_SIZES, free, ...numbers];
            const at = (value: string): number =>
              order.includes(value) ? order.indexOf(value) : order.length + picked.indexOf(value);
            onDone(
              [...picked].sort((a, b) => at(a) - at(b)),
              chosen.flatMap((value) => {
                const colour = offered.find((each) => each.value === value);
                if (!colour) return [];
                if (colour.pick) return [colour.pick];
                const pick: SwatchPick = colour.swatchColor
                  ? { kind: 'colour', hex: colour.swatchColor }
                  : colour.swatchImage
                    ? { kind: 'picture', mediaId: colour.swatchImage.id }
                    : { kind: 'none' };
                return [{ value, pick, picture: colour.swatchImage }];
              }),
            );
          }}
        >
          {t('qaOk')}
        </Button>
      }
    >
      <p className="text-[14px] text-fg-muted">{t('pfwSizeColourHint')}</p>
      <div className="flex flex-col gap-2.5">
        <h3 className="text-[14px] font-bold">{t('pfwAddSize')}</h3>
        <div className="flex flex-wrap gap-2">
          {[...READY_SIZES, free, ...numbers, ...extra].map((value) => (
            <ValueChip
              key={value}
              label={value}
              on={picked.includes(value)}
              onToggle={() => {
                toggleSize(value);
              }}
            />
          ))}
        </div>
        <Field
          label={t('qaOtherSize')}
          placeholder={t('qaOtherPh')}
          value={typed}
          suffix={
            <Button
              tone="outline"
              size="sm"
              disabled={typed.trim() === ''}
              onClick={() => {
                const value = typed.trim();
                if (value !== '' && !picked.includes(value)) setPicked([...picked, value]);
                setTyped('');
              }}
            >
              {t('qaAdd')}
            </Button>
          }
          onChange={(event) => {
            setTyped(event.target.value);
          }}
        />
      </div>
      <div className="flex flex-col gap-2.5">
        <h3 className="text-[14px] font-bold">{t('pfwAddColour')}</h3>
        <div className="flex flex-wrap gap-2">
          {offered.map((colour) => (
            <ValueChip
              key={colour.value}
              label={colour.value}
              swatch={colour}
              on={chosen.includes(colour.value)}
              onToggle={() => {
                toggleColour(colour.value);
              }}
            />
          ))}
          <button
            type="button"
            className="inline-flex h-11 items-center gap-1.5 rounded-[10px] border border-dashed border-primary bg-surface px-3 text-[15px] font-semibold text-primary"
            onClick={onOtherColour}
          >
            <Icon name="plus" size={16} />
            {t('pfwOtherColour')}
          </button>
        </div>
      </div>
      <p className={`num text-[14px] ${line.over ? 'text-danger' : 'text-fg-muted'}`}>
        {line.text}
      </p>
      {error ? <p className="text-[14px] text-danger-text">{error}</p> : null}
    </OpenSheet>
  );
}

/** A palette colour's dot, ringed when chosen. */
function PaletteDot({
  hex,
  name,
  on,
  onPick,
}: {
  hex: string;
  name: string;
  on: boolean;
  onPick: () => void;
}): React.JSX.Element {
  return (
    <button
      type="button"
      aria-label={name}
      aria-pressed={on}
      className="size-9 rounded-full"
      style={{
        background: hex,
        boxShadow: `inset 0 0 0 1px rgba(0,0,0,.18)${on ? ', 0 0 0 3px #fff, 0 0 0 5px var(--color-primary)' : ''}`,
      }}
      onClick={onPick}
    />
  );
}

/**
 * A colour of the seller's own (`pfw-colour`, PF-09): its name, and its swatch -- one of the palette's twelve, any
 * shade from the browser's colour picker, or a picture (a print, a fabric). What shoppers see, under it.
 */
export function ColourSheet({
  open,
  language,
  photos,
  onAdd,
  onClose,
}: {
  open: boolean;
  language: 'bn' | 'en';
  photos: readonly MediaItem[];
  onAdd: (colour: ColourPick) => void;
  onClose: () => void;
}): React.JSX.Element {
  const { t } = useTranslation('shop');
  const [name, setName] = useOpened(open, () => '');
  const [mode, setMode] = useOpened<'colour' | 'picture'>(open, () => 'colour');
  const [hex, setHex] = useOpened<string | null>(open, () => null);
  const [picture, setPicture] = useOpened<ImageView | null>(open, () => null);
  const shade = useRef<HTMLInputElement>(null);
  const upload = usePictureUpload(MediaPurpose.SwatchImage);
  const storage = useStorageUsage({ enabled: upload.upload?.stage === 'refused' });
  const named = (fallback: string): void => {
    if (name.trim() === '') setName(fallback);
  };
  const swatch: OptionSwatch =
    mode === 'colour'
      ? { swatchColor: hex, swatchImage: null }
      : { swatchColor: null, swatchImage: picture };
  const ready = name.trim() !== '' && (mode === 'colour' ? hex !== null : picture !== null);
  return (
    <OpenSheet
      open={open}
      title={t('pfwColourTitle')}
      onClose={onClose}
      footer={
        <Button
          wide
          disabled={!ready || upload.busy}
          onClick={() => {
            onAdd({
              value: name.trim(),
              pick:
                mode === 'colour' && hex
                  ? { kind: 'colour', hex }
                  : picture
                    ? { kind: 'picture', mediaId: picture.id }
                    : { kind: 'none' },
              picture: mode === 'picture' ? picture : null,
            });
          }}
        >
          {t('pfwAdd')}
        </Button>
      }
    >
      <Field
        label={t('pfwColourName')}
        placeholder={t('pfwColourNamePh')}
        maxLength={80}
        value={name}
        onChange={(event) => {
          setName(event.target.value);
        }}
      />
      <div className="flex flex-col gap-2.5">
        <span className="text-[14px] font-medium text-fg-muted">{t('pfwSwatch')}</span>
        <div className="flex gap-2" role="radiogroup" aria-label={t('pfwSwatch')}>
          {(['colour', 'picture'] as const).map((each) => (
            <button
              key={each}
              type="button"
              role="radio"
              aria-checked={mode === each}
              className={`inline-flex h-8 items-center rounded-full border px-2.5 text-[14px] font-semibold ${mode === each ? 'border-primary bg-[#e6f4f1]' : 'border-line-strong bg-surface'}`}
              onClick={() => {
                setMode(each);
              }}
            >
              {each === 'colour' ? t('pfwSwatchColour') : t('pfwSwatchPicture')}
            </button>
          ))}
        </div>
        {mode === 'colour' ? (
          <>
            <div className="mt-1.5 grid grid-cols-[repeat(6,36px)] gap-3">
              {SWATCH_PALETTE.map((colour) => (
                <PaletteDot
                  key={colour.hex}
                  hex={colour.hex}
                  name={colour[language]}
                  on={hex?.toUpperCase() === colour.hex}
                  onPick={() => {
                    setHex(colour.hex);
                    named(colour[language]);
                  }}
                />
              ))}
            </div>
            <button
              type="button"
              className="mt-1 inline-flex items-center gap-1 self-start text-[14px] font-semibold text-primary"
              onClick={() => shade.current?.click()}
            >
              {t('pfwOwnShade')}
              <Icon name="right" size={16} />
            </button>
            <input
              ref={shade}
              type="color"
              aria-label={t('pfwOwnShade')}
              className="sr-only"
              value={hex ?? '#7a1f2b'}
              onChange={(event) => {
                setHex(event.target.value.toUpperCase());
              }}
            />
          </>
        ) : (
          <PicturePicker
            photos={photos}
            chosen={picture?.id ?? null}
            uploading={upload.busy}
            onChoose={(photo) => {
              setPicture({
                id: photo.id,
                urls: { main: photo.thumbnail, thumbnail: photo.thumbnail },
              });
            }}
            onUpload={(file) => {
              void upload.start(file).then((media) => {
                if (media?.urls) setPicture({ id: media.id, urls: media.urls });
              });
            }}
          />
        )}
        {upload.upload?.stage === 'refused' ? (
          <p className="text-[13px] font-medium text-danger">
            {refusalText(upload.upload, storage.data, t)}
          </p>
        ) : null}
      </div>
      {name.trim() !== '' && (swatch.swatchColor ?? swatch.swatchImage) ? (
        <p className="flex items-center gap-2 text-fg-muted">
          {t('pfwShopperSees')}
          <span className="inline-flex h-8 items-center gap-1 rounded-full border border-line-strong bg-surface px-2.5 text-[14px] font-semibold text-fg">
            <SwatchMark swatch={swatch} />
            {name.trim()}
          </span>
        </p>
      ) : null}
    </OpenSheet>
  );
}

/**
 * An option of the seller's own (`pfw-option`, PF-05): its name and its values, and whether each value shows a picture
 * (then `pfw-imgswatch`). At most three options to a product, the designs one of them.
 */
export function OptionSheet({
  open,
  initial,
  busy,
  error,
  onDone,
  onClose,
}: {
  open: boolean;
  initial: { name: string; values: string[]; pictures: boolean } | null;
  busy: boolean;
  error: string | null;
  onDone: (option: { name: string; values: string[]; pictures: boolean }) => void;
  onClose: () => void;
}): React.JSX.Element {
  const { t } = useTranslation('shop');
  const [name, setName] = useOpened(open, () => initial?.name ?? '');
  const [values, setValues] = useOpened(open, () => initial?.values ?? []);
  const [pictures, setPictures] = useOpened(open, () => initial?.pictures ?? false);
  const [typed, setTyped] = useOpened(open, () => '');
  const [tried, setTried] = useOpened(open, () => false);
  // A new option starts typing its first value; one with values shows the + until it is pressed.
  const [adding, setAdding] = useOpened(open, () => (initial?.values.length ?? 0) === 0);
  const addTyped = (): string[] => {
    const value = typed.trim();
    setTyped('');
    if (
      value === '' ||
      findByValue(
        values.map((each) => ({ value: each })),
        value,
      )
    )
      return values;
    const next = [...values, value];
    setValues(next);
    return next;
  };
  const nameMissing = name.trim() === '';
  return (
    <OpenSheet
      open={open}
      title={t('pfwOptionTitle')}
      onClose={onClose}
      footer={
        <Button
          wide
          busy={busy}
          onClick={() => {
            setTried(true);
            const all = addTyped();
            if (name.trim() === '' || all.length === 0) return;
            onDone({ name: name.trim(), values: all, pictures });
          }}
        >
          {t('qaOk')}
        </Button>
      }
    >
      <Field
        label={t('pfwOptionName')}
        placeholder={t('pfwOptionNamePh')}
        maxLength={80}
        value={name}
        error={tried && nameMissing ? t('pfwOptionNeedName') : undefined}
        onChange={(event) => {
          setName(event.target.value);
        }}
      />
      <div className="flex flex-col gap-2">
        <span className="text-[14px] font-medium text-fg-muted">{t('pfwValues')}</span>
        {/* `pfw-option`'s row: the values as chips, each with its ✕, and the dashed + that takes another. */}
        <div className="flex flex-wrap items-center gap-1.5 rounded-control border border-line bg-neutral-50 px-3 py-2.5">
          {values.map((value) => (
            <span
              key={value}
              className="inline-flex h-8 items-center gap-1 rounded-full border border-line-strong bg-surface px-2.5 text-[14px] font-semibold"
            >
              {value}
              <button
                type="button"
                aria-label={t('pfwValueRemove', { value })}
                className="text-fg-muted"
                onClick={() => {
                  setValues(values.filter((each) => each !== value));
                }}
              >
                <Icon name="x" size={14} />
              </button>
            </span>
          ))}
          {adding ? (
            <input
              aria-label={t('pfwValueNew')}
              aria-invalid={tried && values.length === 0 ? true : undefined}
              placeholder={t('pfwValuePh')}
              maxLength={80}
              // The + was pressed to type one more.
              autoFocus={values.length > 0}
              className="h-8 w-[130px] rounded-full border border-dashed border-primary bg-surface px-2.5 text-[14px] outline-none focus:outline-2 focus:outline-offset-1 focus:outline-focus"
              value={typed}
              onKeyDown={(event) => {
                if (event.key === 'Enter') {
                  event.preventDefault();
                  addTyped();
                }
              }}
              onBlur={() => {
                if (typed.trim() !== '') addTyped();
              }}
              onChange={(event) => {
                setTyped(event.target.value);
              }}
            />
          ) : (
            <button
              type="button"
              aria-label={t('pfwValueNew')}
              className="inline-flex size-8 items-center justify-center rounded-full border border-dashed border-primary bg-surface text-primary"
              onClick={() => {
                setAdding(true);
              }}
            >
              <Icon name="plus" size={14} />
            </button>
          )}
        </div>
        {tried && values.length === 0 && typed.trim() === '' ? (
          <p className="text-[13px] font-medium text-danger">{t('pfwOptionNeedValue')}</p>
        ) : null}
      </div>
      <div className="flex items-start gap-3 py-2.5">
        <span className="mt-0.5 flex-none">
          <Switch checked={pictures} label={t('pfwPictures')} onChange={setPictures} />
        </span>
        <span className="flex flex-col">
          <span className="text-[15px] font-medium">{t('pfwPictures')}</span>
          <span className="mt-0.5 text-[13px] text-fg-muted">{t('pfwPicturesHint')}</span>
        </span>
      </div>
      <p className="text-[13px] text-fg-muted">
        {t('pfwLimitNote', { n: MAX_VARIANT_ATTRIBUTES })}
      </p>
      {error ? <p className="text-[14px] text-danger-text">{error}</p> : null}
    </OpenSheet>
  );
}

/**
 * Pictures on an option's values (`pfw-imgswatch`, PF-10): a small round picture each, from the product's photos or a
 * new one; shoppers pick from them. A value of Lytro's own keeps its colour.
 */
export function PicturesSheet({
  open,
  title,
  values,
  photos,
  busy,
  onDone,
  onClose,
}: {
  open: boolean;
  title: string;
  values: { id: string; value: string; swatch: OptionSwatch; own: boolean }[];
  photos: readonly MediaItem[];
  busy: boolean;
  onDone: (on: boolean, pictures: Map<string, { id: string; thumbnail: string } | null>) => void;
  onClose: () => void;
}): React.JSX.Element {
  const { t } = useTranslation('shop');
  const [on, setOn] = useOpened(open, () => true);
  const [chosen, setChosen] = useOpened(
    open,
    () =>
      new Map(
        values.map((each) => [
          each.id,
          each.swatch.swatchImage
            ? { id: each.swatch.swatchImage.id, thumbnail: each.swatch.swatchImage.urls.thumbnail }
            : null,
        ]),
      ),
  );
  const [target, setTarget] = useOpened<string | null>(
    open,
    () =>
      values.find((each) => each.own && !each.swatch.swatchImage)?.id ??
      values.find((each) => each.own)?.id ??
      null,
  );
  const upload = usePictureUpload(MediaPurpose.SwatchImage);
  const storage = useStorageUsage({ enabled: upload.upload?.stage === 'refused' });
  const put = (picture: { id: string; thumbnail: string }): void => {
    if (target === null) return;
    const next = new Map(chosen);
    next.set(target, picture);
    setChosen(next);
    const following = values.find((each) => each.own && !next.get(each.id));
    if (following) setTarget(following.id);
  };
  return (
    <OpenSheet
      open={open}
      title={title}
      onClose={onClose}
      footer={
        <Button
          wide
          busy={busy}
          disabled={upload.busy}
          onClick={() => {
            onDone(on, chosen);
          }}
        >
          {t('qaOk')}
        </Button>
      }
    >
      <div className="flex items-start gap-3 py-2.5">
        <span className="mt-0.5 flex-none">
          <Switch checked={on} label={t('pfwPictures')} onChange={setOn} />
        </span>
        <span className="flex flex-col">
          <span className="text-[15px] font-medium">{t('pfwPictures')}</span>
          <span className="mt-0.5 text-[13px] text-fg-muted">{t('pfwPicturesFrom')}</span>
        </span>
      </div>
      {on ? (
        <>
          <div className="flex flex-col">
            {values.map((each) => {
              const picture = chosen.get(each.id) ?? null;
              return (
                <div
                  key={each.id}
                  className={`flex items-center gap-3 border-b border-line py-2 ${target === each.id ? 'bg-primary-soft/40' : ''}`}
                >
                  {picture ? (
                    <img
                      src={picture.thumbnail}
                      alt=""
                      className="size-10 flex-none rounded-full object-cover"
                    />
                  ) : each.own ? (
                    <span className="flex size-10 flex-none items-center justify-center rounded-full border-2 border-dashed border-neutral-300 text-fg-muted">
                      <Icon name="plus" size={16} />
                    </span>
                  ) : (
                    <SwatchMark swatch={each.swatch} size={40} />
                  )}
                  <b className="flex-1 font-semibold">{each.value}</b>
                  {each.own ? (
                    <button
                      type="button"
                      aria-label={t('pfwPictureOf', { value: each.value })}
                      aria-pressed={target === each.id}
                      className="font-semibold text-primary"
                      onClick={() => {
                        setTarget(each.id);
                      }}
                    >
                      {picture ? t('pfwChange') : t('pfwGivePicture')}
                    </button>
                  ) : null}
                </div>
              );
            })}
          </div>
          {values.some((each) => !each.own) ? (
            <p className="text-[13px] text-fg-muted">{t('pfwPlatformPicture')}</p>
          ) : null}
          {target !== null ? (
            <PicturePicker
              photos={photos}
              chosen={chosen.get(target)?.id ?? null}
              uploading={upload.busy}
              onChoose={put}
              onUpload={(file) => {
                void upload.start(file).then((media) => {
                  if (media?.urls) put({ id: media.id, thumbnail: media.urls.thumbnail });
                });
              }}
            />
          ) : null}
          {upload.upload?.stage === 'refused' ? (
            <p className="text-[13px] font-medium text-danger">
              {refusalText(upload.upload, storage.data, t)}
            </p>
          ) : null}
        </>
      ) : null}
    </OpenSheet>
  );
}

/** আরও সেটিংস › স্টক on a new product of one item: its count, optional (empty: not counted). */
export function StockBoxSheet({
  open,
  value,
  unitWord,
  measured,
  error,
  children,
  onDone,
  onClose,
}: {
  open: boolean;
  value: string;
  unitWord: string;
  measured: boolean;
  error: string | undefined;
  /** A saved product's own stock part (what it holds, its changes), shown in place of the box. */
  children?: React.ReactNode;
  onDone: (value: string) => void;
  onClose: () => void;
}): React.JSX.Element {
  const { t } = useTranslation('shop');
  const [count, setCount] = useOpened(open, () => value);
  return (
    <OpenSheet
      open={open}
      title={t('pfwStock')}
      onClose={onClose}
      footer={
        <Button
          wide
          onClick={() => {
            onDone(count);
          }}
        >
          {t('qaOk')}
        </Button>
      }
    >
      {children ?? (
        <Field
          label={t('oeCount')}
          inputMode="decimal"
          className="num"
          placeholder={t('pfwStockPh')}
          value={count}
          error={error}
          suffix={measured ? unitWord : undefined}
          onChange={(event) => {
            setCount(event.target.value);
          }}
        />
      )}
    </OpenSheet>
  );
}

const UNITS = Object.values(StockUnit);

/** স্টকের একক: what its stock is counted in (UOM-01). */
export function UnitSheet({
  open,
  unit,
  error,
  onDone,
  onClose,
}: {
  open: boolean;
  unit: StockUnit;
  error: string | undefined;
  onDone: (unit: StockUnit) => void;
  onClose: () => void;
}): React.JSX.Element {
  const { t } = useTranslation('shop');
  const [chosen, setChosen] = useOpened(open, () => unit);
  return (
    <OpenSheet
      open={open}
      title={t('pfwUnit')}
      onClose={onClose}
      footer={
        <Button
          wide
          onClick={() => {
            onDone(chosen);
          }}
        >
          {t('qaOk')}
        </Button>
      }
    >
      <ChoiceList label={t('pfwUnit')}>
        {UNITS.map((each) => (
          <ChoiceRow
            key={each}
            on={chosen === each}
            title={t(`unitName_${each}`)}
            onChoose={() => {
              setChosen(each);
            }}
          />
        ))}
      </ChoiceList>
      {error ? <p className="text-[13px] font-medium text-danger">{error}</p> : null}
    </OpenSheet>
  );
}

/** One amount in its own sheet: কেনা দাম, ওজন. */
export function AmountSheet({
  open,
  title,
  label,
  value,
  prefix,
  suffix,
  help,
  error,
  extra,
  onDone,
  onClose,
}: {
  open: boolean;
  title: string;
  label: string;
  value: string;
  prefix?: string;
  suffix?: string;
  help?: string;
  error?: string;
  extra?: React.ReactNode;
  onDone: (value: string) => void;
  onClose: () => void;
}): React.JSX.Element {
  const { t } = useTranslation('shop');
  const [amount, setAmount] = useOpened(open, () => value);
  return (
    <OpenSheet
      open={open}
      title={title}
      onClose={onClose}
      footer={
        <Button
          wide
          onClick={() => {
            onDone(amount);
          }}
        >
          {t('qaOk')}
        </Button>
      }
    >
      <Field
        label={label}
        inputMode="decimal"
        className="num"
        prefix={prefix}
        suffix={suffix}
        help={help}
        error={error}
        value={amount}
        onChange={(event) => {
          setAmount(event.target.value);
        }}
      />
      {extra}
    </OpenSheet>
  );
}

/** SKU আর বারকোড: the one item's, or each item's; empty makes one (PD-10). */
export function SkuSheet({
  open,
  rows,
  errors,
  onDone,
  onClose,
}: {
  open: boolean;
  rows: { key: string; label: string; sku: string; barcode: string }[];
  errors: Record<string, string>;
  onDone: (rows: Map<string, { sku: string; barcode: string }>) => void;
  onClose: () => void;
}): React.JSX.Element {
  const { t } = useTranslation('shop');
  const [typed, setTyped] = useOpened(
    open,
    () => new Map(rows.map((row) => [row.key, { sku: row.sku, barcode: row.barcode }])),
  );
  const change = (key: string, patch: Partial<{ sku: string; barcode: string }>): void => {
    setTyped((current) => {
      const next = new Map(current);
      next.set(key, { sku: '', barcode: '', ...current.get(key), ...patch });
      return next;
    });
  };
  return (
    <OpenSheet
      open={open}
      title={t('pfwSku')}
      onClose={onClose}
      footer={
        <Button
          wide
          onClick={() => {
            onDone(typed);
          }}
        >
          {t('qaOk')}
        </Button>
      }
    >
      <p className="text-[14px] text-fg-muted">{t('pfwSkuHelp')}</p>
      {rows.map((row) => (
        <div key={row.key} className="flex flex-col gap-2">
          {row.label ? <b className="text-[14px] font-semibold">{row.label}</b> : null}
          <div className="grid gap-3 sm:grid-cols-2">
            <Field
              label="SKU"
              maxLength={64}
              value={typed.get(row.key)?.sku ?? ''}
              error={errors[`${row.key}.sku`]}
              onChange={(event) => {
                change(row.key, { sku: event.target.value });
              }}
            />
            <Field
              label={t('barcode')}
              maxLength={64}
              value={typed.get(row.key)?.barcode ?? ''}
              error={errors[`${row.key}.barcode`]}
              onChange={(event) => {
                change(row.key, { barcode: event.target.value });
              }}
            />
          </div>
        </div>
      ))}
    </OpenSheet>
  );
}

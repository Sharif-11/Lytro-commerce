import { useState } from 'react';
import { Image, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import {
  HEX_COLOR_PATTERN,
  READY_COLOURS,
  SWATCH_PALETTE,
  type SwatchPick,
} from '@lytronix/validators/common';
import { Field } from '../../hub/ui/field';
import { Btn, Chip, Icon, Sheet, T, Thumb } from '../../hub/ui/kit';
import { color } from '../../ui/theme';
import type { ValueChoice } from '../rules';
import { Switch } from '../ui';
import { cw } from '../words';

/** The sketch's `pfDash`: a dashed pill that adds ("+ সাইজ", "+ অন্য রং"). */
export function DashChip(props: { label: string; onPress: () => void }): React.JSX.Element {
  return (
    <Pressable accessibilityRole="button" onPress={props.onPress} style={styles.dash}>
      <Icon name="add" size={16} color="#003f3a" />
      <T size={14} weight={600} color="#003f3a" lines={1}>
        {props.label}
      </T>
    </Pressable>
  );
}

/** A swatch's colour or picture, as a dot (`pfChip`'s 14dp) or a larger round. */
export function SwatchDot(props: {
  pick: SwatchPick;
  image: string | null;
  size: number;
}): React.JSX.Element | null {
  const round = { width: props.size, height: props.size, borderRadius: props.size / 2 };
  if (props.pick.kind === 'picture')
    return props.image ? (
      <Image source={{ uri: props.image }} style={[round, styles.dotEdge]} />
    ) : (
      <View style={[round, styles.dotEdge, { backgroundColor: color.surfaceContainer }]} />
    );
  if (props.pick.kind === 'colour')
    return <View style={[round, styles.dotEdge, { backgroundColor: props.pick.hex }]} />;
  return null;
}

/** The sketch's `pfChip`: a value, on with its tick or its colour dot. */
export function ValueChip(props: {
  label: string;
  on: boolean;
  pick?: SwatchPick;
  image?: string | null;
  onPress?: () => void;
}): React.JSX.Element {
  const dot =
    props.pick && props.pick.kind !== 'none' ? (
      <SwatchDot pick={props.pick} image={props.image ?? null} size={14} />
    ) : null;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: props.on }}
      onPress={props.onPress}
      style={[styles.chip, props.on ? styles.chipOn : null]}
    >
      {dot ??
        (props.on ? <Icon name="check" size={16} color={color.onSecondaryContainer} /> : null)}
      <T
        size={13.5}
        weight={500}
        color={props.on ? color.onSecondaryContainer : color.onSurfaceVariant}
        lines={1}
      >
        {props.label}
      </T>
    </Pressable>
  );
}

/** PF-04's choices while its sheet is open (kept while PF-09 adds a colour). */
export interface OptionsDraft {
  sizes: string[];
  /** Sizes typed with "+ অন্য", drawn as chips after the ready ones. */
  extraSizes: string[];
  colours: ValueChoice[];
  chosenColours: string[];
}

const same = (a: string, b: string): boolean => a.trim().toLowerCase() === b.trim().toLowerCase();

/**
 * PF-04: a clothing shop's two ready options, sizes and colours, a tap each; "+ অন্য" types a size, "+ অন্য রং" opens
 * PF-09, "অন্য অপশন" PF-05. The line under them counts the items they make (the video is never one).
 */
export function SizeColourSheet(props: {
  open: boolean;
  draft: OptionsDraft;
  sizes: readonly string[];
  /** What the line counts besides the sizes and colours: the photos (designs), the seller's own options. */
  parts: { photos: number; others: { name: string; count: number }[] };
  video: boolean;
  colours: boolean;
  canOther: boolean;
  busy: boolean;
  onDraft: (draft: OptionsDraft) => void;
  onOtherColour: () => void;
  onOtherOption: () => void;
  onClose: () => void;
  onDone: () => void;
}): React.JSX.Element {
  const [typing, setTyping] = useState(false);
  const [typed, setTyped] = useState('');
  const { draft } = props;
  const toggleSize = (value: string): void => {
    props.onDraft({
      ...draft,
      sizes: draft.sizes.some((each) => same(each, value))
        ? draft.sizes.filter((each) => !same(each, value))
        : [...draft.sizes, value],
    });
  };
  const toggleColour = (value: string): void => {
    props.onDraft({
      ...draft,
      chosenColours: draft.chosenColours.some((each) => same(each, value))
        ? draft.chosenColours.filter((each) => !same(each, value))
        : [...draft.chosenColours, value],
    });
  };
  const offered = [
    ...props.sizes,
    ...draft.extraSizes.filter((value) => !props.sizes.some((each) => same(each, value))),
  ];
  const factors = [
    ...(props.parts.photos > 0 ? [cw('partPhotos', { n: props.parts.photos })] : []),
    ...(draft.sizes.length > 0 ? [cw('partSizes', { n: draft.sizes.length })] : []),
    ...(draft.chosenColours.length > 0
      ? [cw('partColours', { n: draft.chosenColours.length })]
      : []),
    ...props.parts.others.map((other) => cw('partOther', { n: other.count, name: other.name })),
  ];
  const items =
    Math.max(1, props.parts.photos) *
    Math.max(1, draft.sizes.length) *
    Math.max(1, draft.chosenColours.length) *
    props.parts.others.reduce((all, other) => all * Math.max(1, other.count), 1);
  return (
    <Sheet
      open={props.open}
      onClose={props.onClose}
      title={cw('sizeColour')}
      sub={cw('sizeColourSub')}
      scroll
    >
      <T size={14} weight={700} style={styles.head}>
        {cw('addSize')}
      </T>
      <View style={styles.chips}>
        {offered.map((value) => (
          <ValueChip
            key={value}
            label={value}
            on={draft.sizes.some((each) => same(each, value))}
            onPress={() => {
              toggleSize(value);
            }}
          />
        ))}
        <ValueChip
          label={cw('freeSize')}
          on={draft.sizes.length === 0}
          onPress={() => {
            props.onDraft({ ...draft, sizes: [] });
          }}
        />
        <DashChip
          label={cw('otherChip')}
          onPress={() => {
            setTyping(true);
          }}
        />
      </View>
      {typing ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', paddingRight: 16 }}>
          <Field
            label={cw('otherSizeField')}
            value={typed}
            onChange={setTyped}
            placeholder={cw('otherSizePh')}
            max={80}
            style={{ flex: 1 }}
          />
          <Btn
            small
            tone="outline"
            label={cw('add')}
            disabled={typed.trim() === ''}
            style={{ marginBottom: 14 }}
            onPress={() => {
              const value = typed.trim();
              if (value !== '')
                props.onDraft({
                  ...draft,
                  extraSizes: draft.extraSizes.some((each) => same(each, value))
                    ? draft.extraSizes
                    : [...draft.extraSizes, value],
                  sizes: draft.sizes.some((each) => same(each, value))
                    ? draft.sizes
                    : [...draft.sizes, value],
                });
              setTyped('');
              setTyping(false);
            }}
          />
        </View>
      ) : null}
      {props.colours ? (
        <>
          <T size={14} weight={700} style={styles.head}>
            {cw('addColour')}
          </T>
          <View style={styles.chips}>
            {draft.colours.map((choice) => (
              <ValueChip
                key={choice.value}
                label={choice.value}
                on={draft.chosenColours.some((each) => same(each, choice.value))}
                pick={choice.pick}
                image={choice.image}
                onPress={() => {
                  toggleColour(choice.value);
                }}
              />
            ))}
            <DashChip label={cw('otherColour')} onPress={props.onOtherColour} />
          </View>
        </>
      ) : null}
      <T
        size={13}
        color={color.onSurfaceVariant}
        style={{ paddingHorizontal: 20, paddingBottom: 12 }}
      >
        {cw('itemsMadeLong', { parts: factors.join(' × ') || '1', n: items })}
        {props.video ? (
          <T size={13} color={color.onSurfaceVariant}>
            {` ${cw('videoNotItem')}`}
          </T>
        ) : null}
      </T>
      <View style={styles.buttons}>
        {props.canOther ? (
          <Btn
            tone="outline"
            icon="add"
            label={cw('addOther')}
            style={{ flex: 1 }}
            onPress={props.onOtherOption}
          />
        ) : null}
        <Btn label={cw('ok')} busy={props.busy} style={{ flex: 1 }} onPress={props.onDone} />
      </View>
    </Sheet>
  );
}

/** A product photo the swatch sheets offer as a picture: its media id and its thumbnail. */
export interface PhotoPick {
  id: string;
  uri: string | null;
}

/** PF-09's colour while it is typed (kept while the shade picker is open). */
export interface ColourDraft {
  name: string;
  mode: 'colour' | 'picture';
  hex: string;
  picture: PhotoPick | null;
}

export const BLANK_COLOUR: ColourDraft = {
  name: '',
  mode: 'colour',
  hex: READY_COLOURS[1]?.hex ?? '#7A1F2B',
  picture: null,
};

/**
 * PF-09: a colour of the seller's: its name and its swatch, a colour from the palette (or any shade of their own), or
 * a picture (a print, a fabric) from the product's photos or a new one. Shoppers pick from these swatches.
 */
export function ColourSheet(props: {
  open: boolean;
  draft: ColourDraft;
  photos: readonly PhotoPick[];
  uploading: boolean;
  onDraft: (draft: ColourDraft) => void;
  onShade: () => void;
  onNewPicture: () => void;
  onClose: () => void;
  onAdd: (choice: ValueChoice) => void;
}): React.JSX.Element {
  const [tried, setTried] = useState(false);
  const [wasOpen, setWasOpen] = useState(false);
  if (props.open !== wasOpen) {
    setWasOpen(props.open);
    if (props.open) setTried(false);
  }
  const { draft } = props;
  const pick: SwatchPick =
    draft.mode === 'picture'
      ? draft.picture
        ? { kind: 'picture', mediaId: draft.picture.id }
        : { kind: 'none' }
      : { kind: 'colour', hex: draft.hex };
  const noName = draft.name.trim() === '';
  return (
    <Sheet
      open={props.open}
      onClose={props.onClose}
      title={cw('addColourTitle')}
      sub={cw('addColourSub')}
      scroll
    >
      <Field
        label={cw('colourName')}
        value={draft.name}
        onChange={(name) => {
          props.onDraft({ ...draft, name });
        }}
        placeholder={cw('colourNamePh')}
        max={80}
        error={tried && noName ? cw('errColourName') : undefined}
      />
      <T size={14} weight={700} style={{ paddingHorizontal: 20, paddingBottom: 8 }}>
        {cw('swatch')}
      </T>
      <View style={styles.modeChips}>
        <Chip
          label={cw('swatchColour')}
          height={34}
          on={draft.mode === 'colour'}
          onPress={() => {
            props.onDraft({ ...draft, mode: 'colour' });
          }}
        />
        <Chip
          label={cw('swatchPicture')}
          height={34}
          on={draft.mode === 'picture'}
          onPress={() => {
            props.onDraft({ ...draft, mode: 'picture' });
          }}
        />
      </View>
      {draft.mode === 'colour' ? (
        <>
          <View style={styles.palette}>
            {SWATCH_PALETTE.map((colourOf) => {
              const on = colourOf.hex.toUpperCase() === draft.hex.toUpperCase();
              return (
                <Pressable
                  key={colourOf.hex}
                  accessibilityRole="radio"
                  accessibilityLabel={colourOf.bn}
                  accessibilityState={{ checked: on }}
                  onPress={() => {
                    props.onDraft({ ...draft, hex: colourOf.hex });
                  }}
                  style={[styles.paletteRing, on ? styles.paletteOn : null]}
                >
                  <View style={[styles.paletteDot, { backgroundColor: colourOf.hex }]} />
                </Pressable>
              );
            })}
          </View>
          <Pressable accessibilityRole="button" onPress={props.onShade} style={styles.ownShade}>
            <T size={13.5} weight={700} color={color.primary}>
              {cw('ownShade')}
            </T>
            <T size={13.5} color={color.onSurfaceVariant}>
              {` ${cw('anyShade')}`}
            </T>
          </Pressable>
        </>
      ) : (
        <PhotoStrip
          photos={props.photos}
          chosen={draft.picture?.id ?? null}
          uploading={props.uploading}
          onPick={(photo) => {
            props.onDraft({ ...draft, picture: photo });
          }}
          onNew={props.onNewPicture}
        />
      )}
      <View style={styles.sees}>
        <T size={13.5} color={color.onSurfaceVariant}>
          {cw('shopperSees')}
        </T>
        <ValueChip
          label={draft.name.trim() || cw('colourNamePh')}
          on={false}
          pick={pick}
          image={draft.picture?.uri ?? null}
        />
      </View>
      <View style={{ paddingHorizontal: 16 }}>
        <Btn
          label={cw('addDo')}
          disabled={draft.mode === 'picture' && draft.picture === null}
          onPress={() => {
            setTried(true);
            if (noName) return;
            props.onAdd({ value: draft.name.trim(), pick, image: draft.picture?.uri ?? null });
          }}
        />
      </View>
    </Sheet>
  );
}

/** A colour as #RRGGBB from its hue (0–360), saturation and lightness (0–1). */
export function hexOfHsl(hue: number, saturation: number, lightness: number): string {
  const a = saturation * Math.min(lightness, 1 - lightness);
  const part = (n: number): string => {
    const k = (n + hue / 30) % 12;
    const value = lightness - a * Math.max(-1, Math.min(k - 3, 9 - k, 1));
    return Math.round(value * 255)
      .toString(16)
      .padStart(2, '0');
  };
  return `#${part(0)}${part(8)}${part(4)}`.toUpperCase();
}

/** The shade picker's colours: twelve hues, each at five lightnesses, then greys from black to white. */
const SHADES: readonly string[] = [
  ...[0.28, 0.4, 0.52, 0.66, 0.8].flatMap((lightness) =>
    Array.from({ length: 12 }, (_, at) => hexOfHsl(at * 30, 0.7, lightness)),
  ),
  ...[0, 0.18, 0.36, 0.55, 0.75, 1].map((lightness) => hexOfHsl(0, 0, lightness)),
];

/** "নিজের রং সিলেক্ট করুন" (the sketch's নিজের রং; the app says সিলেক্ট করুন): any shade, from the grid or by its code. */
export function ShadeSheet(props: {
  open: boolean;
  hex: string;
  onClose: () => void;
  onDone: (hex: string) => void;
}): React.JSX.Element {
  const [hex, setHex] = useState('');
  const [wasOpen, setWasOpen] = useState(false);
  if (props.open !== wasOpen) {
    setWasOpen(props.open);
    if (props.open) setHex(props.hex);
  }
  const valid = HEX_COLOR_PATTERN.test(hex.trim());
  return (
    <Sheet open={props.open} onClose={props.onClose} title={cw('shadeTitle')} scroll>
      <View style={styles.shades}>
        {SHADES.map((shade) => (
          <Pressable
            key={shade}
            accessibilityRole="radio"
            accessibilityLabel={shade}
            accessibilityState={{ checked: shade === hex.toUpperCase() }}
            onPress={() => {
              setHex(shade);
            }}
            style={[
              styles.shade,
              { backgroundColor: shade },
              shade === hex.toUpperCase() ? styles.shadeOn : null,
            ]}
          />
        ))}
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'center', paddingRight: 16 }}>
        <Field
          label={cw('hexField')}
          value={hex}
          onChange={setHex}
          placeholder="#7A1F2B"
          max={7}
          style={{ flex: 1 }}
        />
        <View
          style={[styles.preview, { backgroundColor: valid ? hex.trim() : color.surfaceContainer }]}
        />
      </View>
      <View style={{ paddingHorizontal: 16 }}>
        <Btn
          label={cw('ok')}
          disabled={!valid}
          onPress={() => {
            props.onDone(hex.trim().toUpperCase());
          }}
        />
      </View>
    </Sheet>
  );
}

/** PF-05's option while it is typed: a new one, or one the product has (its attribute). */
export interface OptionDraft {
  attributeId: string | null;
  name: string;
  values: string[];
  pictures: boolean;
}

/** PF-05: an option of the seller's own: its name, its values, and whether each takes a picture (PF-10 next). */
export function OptionSheet(props: {
  open: boolean;
  draft: OptionDraft;
  busy: boolean;
  onDraft: (draft: OptionDraft) => void;
  onClose: () => void;
  onDone: () => void;
}): React.JSX.Element {
  const [typing, setTyping] = useState(false);
  const [typed, setTyped] = useState('');
  const [tried, setTried] = useState(false);
  const [wasOpen, setWasOpen] = useState(false);
  if (props.open !== wasOpen) {
    setWasOpen(props.open);
    if (props.open) {
      setTyping(false);
      setTyped('');
      setTried(false);
    }
  }
  const { draft } = props;
  const add = (): void => {
    const value = typed.trim();
    if (value !== '' && !draft.values.some((each) => same(each, value)))
      props.onDraft({ ...draft, values: [...draft.values, value] });
    setTyped('');
  };
  return (
    <Sheet
      open={props.open}
      onClose={props.onClose}
      title={cw('ownOption')}
      sub={cw('ownOptionSub')}
      scroll
    >
      <Field
        label={cw('optionName')}
        value={draft.name}
        onChange={(name) => {
          props.onDraft({ ...draft, name });
        }}
        placeholder={cw('optionNamePh')}
        readOnly={draft.attributeId !== null}
        max={80}
        error={tried && draft.name.trim() === '' ? cw('errOptionName') : undefined}
      />
      <T size={14} weight={700} style={styles.head}>
        {cw('optionValues')}
      </T>
      <View style={styles.chips}>
        {draft.values.map((value) => (
          <ValueChip
            key={value}
            label={value}
            on
            onPress={() => {
              props.onDraft({ ...draft, values: draft.values.filter((each) => each !== value) });
            }}
          />
        ))}
        <DashChip
          label={cw('addDo')}
          onPress={() => {
            setTyping(true);
          }}
        />
      </View>
      {tried && draft.values.length === 0 ? (
        <T size={12.5} color={color.error} style={{ paddingHorizontal: 20, paddingBottom: 8 }}>
          {cw('errOptionValues')}
        </T>
      ) : null}
      {typing ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', paddingRight: 16 }}>
          <Field
            label={cw('valueField')}
            value={typed}
            onChange={setTyped}
            placeholder={cw('valuePh')}
            max={80}
            style={{ flex: 1 }}
          />
          <Btn
            small
            tone="outline"
            label={cw('add')}
            disabled={typed.trim() === ''}
            style={{ marginBottom: 14 }}
            onPress={add}
          />
        </View>
      ) : null}
      <View style={styles.switchRow}>
        <View style={{ flex: 1 }}>
          <T size={15} weight={500}>
            {cw('eachPicture')}
          </T>
          <T size={13} color={color.onSurfaceVariant}>
            {cw('eachPictureSub')}
          </T>
        </View>
        <Switch
          label={cw('eachPicture')}
          on={draft.pictures}
          onChange={(pictures) => {
            props.onDraft({ ...draft, pictures });
          }}
        />
      </View>
      <View style={{ paddingHorizontal: 16 }}>
        <Btn
          label={cw('ok')}
          busy={props.busy}
          onPress={() => {
            setTried(true);
            if (typed.trim() !== '') add();
            if (draft.name.trim() === '' || (draft.values.length === 0 && typed.trim() === ''))
              return;
            props.onDone();
          }}
        />
      </View>
    </Sheet>
  );
}

/** One value PF-10 gives a picture: its option, its name, and the picture chosen (none yet). */
export interface PictureValue {
  id: string;
  value: string;
  picture: PhotoPick | null;
}

/**
 * PF-10: a small round picture for each value of an option (a print, a fabric), from the product's photos or a new one;
 * shoppers pick from these. A value's ছবি দিন or বদলান marks it; the next photo tapped is its picture.
 */
export function PictureSheet(props: {
  open: boolean;
  title: string;
  values: readonly PictureValue[];
  photos: readonly PhotoPick[];
  uploading: boolean;
  busy: boolean;
  onValues: (values: PictureValue[]) => void;
  onNewPicture: (valueId: string) => void;
  onClose: () => void;
  onDone: () => void;
}): React.JSX.Element {
  const [active, setActive] = useState<string | null>(null);
  const [wasOpen, setWasOpen] = useState(false);
  if (props.open !== wasOpen) {
    setWasOpen(props.open);
    if (props.open) setActive(props.values.find((each) => each.picture === null)?.id ?? null);
  }
  const on = props.values.some((each) => each.picture !== null) || active !== null;
  const target = active ?? props.values.find((each) => each.picture === null)?.id ?? null;
  return (
    <Sheet
      open={props.open}
      onClose={props.onClose}
      title={props.title}
      sub={cw('pictureSub')}
      scroll
    >
      <View style={styles.switchRow}>
        <View style={{ flex: 1 }}>
          <T size={15} weight={500}>
            {cw('eachPicture')}
          </T>
          <T size={13} color={color.onSurfaceVariant}>
            {cw('pictureFrom')}
          </T>
        </View>
        <Switch
          label={cw('eachPicture')}
          on={on}
          onChange={(next) => {
            if (!next) {
              props.onValues(props.values.map((each) => ({ ...each, picture: null })));
              setActive(null);
            } else setActive(props.values[0]?.id ?? null);
          }}
        />
      </View>
      {props.values.map((value) => (
        <View
          key={value.id}
          style={[styles.valueRow, target === value.id ? styles.valueRowOn : null]}
        >
          {value.picture ? (
            <Thumb uri={value.picture.uri} size={44} radius={22} />
          ) : (
            <View style={styles.cameraRound}>
              <Icon name="camera" size={20} color={color.primary} />
            </View>
          )}
          <T size={15} weight={600} style={{ flex: 1 }}>
            {value.value}
          </T>
          <Pressable
            accessibilityRole="button"
            hitSlop={8}
            onPress={() => {
              setActive(value.id);
            }}
          >
            <T size={14} weight={600} color={color.primary}>
              {value.picture ? cw('change') : cw('addPhoto')}
            </T>
          </Pressable>
        </View>
      ))}
      <T
        size={13}
        color={color.onSurfaceVariant}
        style={{ paddingTop: 8, paddingHorizontal: 20, paddingBottom: 4 }}
      >
        {cw('fromProduct')}
      </T>
      <PhotoStrip
        photos={props.photos}
        chosen={null}
        uploading={props.uploading}
        onPick={(photo) => {
          if (target === null) return;
          props.onValues(
            props.values.map((each) => (each.id === target ? { ...each, picture: photo } : each)),
          );
          setActive(
            props.values.find((each) => each.id !== target && each.picture === null)?.id ?? null,
          );
        }}
        onNew={() => {
          if (target !== null) props.onNewPicture(target);
        }}
      />
      <View style={{ paddingHorizontal: 16 }}>
        <Btn label={cw('ok')} busy={props.busy} onPress={props.onDone} />
      </View>
    </Sheet>
  );
}

/** The product's photos to pick a picture from (56dp), and "নতুন" for a new one. */
function PhotoStrip(props: {
  photos: readonly PhotoPick[];
  chosen: string | null;
  uploading: boolean;
  onPick: (photo: PhotoPick) => void;
  onNew: () => void;
}): React.JSX.Element {
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={styles.strip}
    >
      {props.photos.map((photo) => (
        <Pressable
          key={photo.id}
          accessibilityRole="button"
          onPress={() => {
            props.onPick(photo);
          }}
          style={photo.id === props.chosen ? styles.stripOn : null}
        >
          <Thumb uri={photo.uri} size={56} radius={10} />
        </Pressable>
      ))}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={cw('newPicture')}
        disabled={props.uploading}
        onPress={props.onNew}
        style={styles.newTile}
      >
        <Icon name="camera" size={20} color={color.primary} />
        <T size={11} weight={700} color={color.primary}>
          {cw('newPicture')}
        </T>
      </Pressable>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  dash: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    height: 36,
    paddingHorizontal: 14,
    borderRadius: 18,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: color.outline,
  },
  dotEdge: { borderWidth: 1, borderColor: 'rgba(0,0,0,0.15)' },
  chip: {
    height: 34,
    paddingHorizontal: 12,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: color.outlineVariant,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: color.surface,
  },
  chipOn: { backgroundColor: color.secondaryContainer, borderColor: 'transparent', paddingLeft: 8 },
  head: { paddingHorizontal: 20, paddingBottom: 6 },
  chips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    paddingHorizontal: 16,
    paddingBottom: 12,
  },
  buttons: { flexDirection: 'row', gap: 10, paddingHorizontal: 16 },
  modeChips: { flexDirection: 'row', gap: 10, paddingHorizontal: 20, paddingBottom: 8 },
  palette: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    columnGap: 12,
    rowGap: 10,
    paddingTop: 6,
    paddingHorizontal: 18,
    paddingBottom: 12,
  },
  paletteRing: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: 'transparent',
  },
  paletteOn: { borderColor: color.primary },
  paletteDot: {
    width: 36,
    height: 36,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: 'rgba(0,0,0,0.18)',
  },
  ownShade: { flexDirection: 'row', paddingHorizontal: 20, paddingBottom: 14 },
  sees: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 20,
    paddingBottom: 14,
  },
  shades: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    paddingHorizontal: 16,
    paddingBottom: 12,
  },
  shade: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 1,
    borderColor: 'rgba(0,0,0,0.15)',
  },
  shadeOn: { borderWidth: 3, borderColor: color.primary },
  preview: {
    width: 40,
    height: 40,
    borderRadius: 20,
    marginBottom: 14,
    borderWidth: 1,
    borderColor: 'rgba(0,0,0,0.18)',
  },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingTop: 4,
    paddingHorizontal: 20,
    paddingBottom: 12,
  },
  valueRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 8,
    paddingHorizontal: 20,
  },
  valueRowOn: { backgroundColor: '#e6f4f1' },
  cameraRound: {
    width: 44,
    height: 44,
    borderRadius: 22,
    borderWidth: 2,
    borderStyle: 'dashed',
    borderColor: '#9fb0ae',
    alignItems: 'center',
    justifyContent: 'center',
  },
  strip: { gap: 8, paddingTop: 4, paddingHorizontal: 16, paddingBottom: 14 },
  stripOn: { borderRadius: 12, borderWidth: 2, borderColor: color.primary },
  newTile: {
    width: 56,
    height: 56,
    borderRadius: 10,
    borderWidth: 2,
    borderStyle: 'dashed',
    borderColor: '#9fb0ae',
    alignItems: 'center',
    justifyContent: 'center',
  },
});

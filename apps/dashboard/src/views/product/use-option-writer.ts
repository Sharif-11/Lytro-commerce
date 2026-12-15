import { AttributeDataType, swatchBody, type SwatchPick } from '@lytronix/validators';
import {
  useAddOptions,
  useCreateAttribute,
  useCreateOption,
  useUpdateOption,
} from '@/api/attributes';
import { findByName, findByValue } from '@/lib/product-form-v2';
import type { SplitAttribute } from '@/lib/variant-matrix';
import type { Attribute, AttributeOption } from '@/types/attribute';
import type { ImageView } from '@/types/me';
import type { UsedOption } from '@/types/product';

/** A colour as the size and colour sheet hands it on: its name and the swatch chosen for it. */
export interface ColourPick {
  value: string;
  pick: SwatchPick;
  /** A picture's own view, so the chip shows it before the attribute is read again. */
  picture: ImageView | null;
}

/** A custom option refused before anything is written: its name belongs to an attribute that can't split. */
export class OptionNameTaken extends Error {
  constructor(readonly taken: string) {
    super(taken);
  }
}

const used = (option: AttributeOption): UsedOption => ({
  id: option.id,
  value: option.value,
  swatchColor: option.swatchColor,
  swatchImage: option.swatchImage,
});

/** The split an attribute makes with these options. */
export const splitOf = (attribute: Attribute, options: UsedOption[]): SplitAttribute => ({
  attributeId: attribute.id,
  name: attribute.name,
  dataType: attribute.dataType,
  unitKind: attribute.unitKind,
  options,
});

/**
 * The product form v2's options, written to the shop's attributes the moment they are chosen (ATR-16, ATR-18), as the
 * built "+ সাইজ যোগ করুন" did: sizes added at once, a colour reused by its name or made with its swatch, a custom
 * option's attribute found by its name or made, and pictures put on its values. Each answers the options to split by.
 */
export function useOptionWriter() {
  const addOptions = useAddOptions();
  const createAttribute = useCreateAttribute();
  const createOption = useCreateOption();
  const updateOption = useUpdateOption();
  const busy =
    addOptions.isPending ||
    createAttribute.isPending ||
    createOption.isPending ||
    updateOption.isPending;

  /** Values by their text, in the order asked: one the attribute has comes back as it is, a new one is added. */
  async function values(attribute: Attribute, typed: readonly string[]): Promise<UsedOption[]> {
    if (typed.length === 0) return [];
    const made = await addOptions.mutateAsync({ attributeId: attribute.id, values: [...typed] });
    return typed.flatMap((value) => {
      const found = findByValue(made, value) ?? findByValue(attribute.options, value);
      return found ? [used(found)] : [];
    });
  }

  /** Colours by their names: one the attribute has is reused (a shop's own given the swatch chosen), a new one made. */
  async function colours(
    attribute: Attribute,
    picks: readonly ColourPick[],
  ): Promise<UsedOption[]> {
    const options: UsedOption[] = [];
    for (const colour of picks) {
      const body = swatchBody(colour.pick);
      const known = findByValue(attribute.options, colour.value);
      if (known) {
        const differs =
          colour.pick.kind !== 'none' &&
          (body.swatchColor !== (known.swatchColor?.toUpperCase() ?? null) ||
            body.swatchImageId !== (known.swatchImage?.id ?? null));
        if (known.scope === 'shop' && differs) {
          const changed = await updateOption.mutateAsync({
            attributeId: attribute.id,
            optionId: known.id,
            body,
          });
          options.push(used(changed));
        } else options.push(used(known));
        continue;
      }
      const made = await createOption.mutateAsync({
        attributeId: attribute.id,
        value: colour.value,
        ...body,
      });
      options.push({ ...used(made), swatchImage: made.swatchImage ?? colour.picture });
    }
    return options;
  }

  /** A custom option (`pfw-option`): the shop's attribute of that name, or a new one, and its values. */
  async function custom(
    attributes: readonly Attribute[],
    name: string,
    typed: readonly string[],
  ): Promise<SplitAttribute> {
    let attribute = findByName(attributes, name);
    if (attribute && attribute.dataType !== AttributeDataType.EnumSingle)
      throw new OptionNameTaken(name);
    attribute ??= await createAttribute.mutateAsync({
      name,
      dataType: AttributeDataType.EnumSingle,
      unitKind: null,
    });
    return splitOf(attribute, await values(attribute, typed));
  }

  /** Pictures on the shop's own values (`pfw-imgswatch`); a value of the platform's keeps its colour. */
  async function pictures(
    attribute: Attribute,
    changes: ReadonlyMap<string, string | null>,
  ): Promise<Map<string, UsedOption>> {
    const done = new Map<string, UsedOption>();
    for (const [optionId, mediaId] of changes) {
      const known = attribute.options.find((each) => each.id === optionId);
      // A value just made is the shop's own, though the attributes may not be read again yet.
      if (known && known.scope !== 'shop') continue;
      const changed = await updateOption.mutateAsync({
        attributeId: attribute.id,
        optionId,
        body: { swatchImageId: mediaId },
      });
      done.set(optionId, used(changed));
    }
    return done;
  }

  return { busy, values, colours, custom, pictures };
}

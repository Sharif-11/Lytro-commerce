import { useEffect, useState } from 'react';
import { ActivityIndicator, Image, Pressable, StyleSheet, View } from 'react-native';
import {
  ATTRIBUTE_NAME_MAX_LENGTH,
  OPTION_SET_NAME_MAX_LENGTH,
  OPTION_VALUE_MAX_LENGTH,
} from '@lytronix/validators/common';
import type { Failure } from '../../hub/hub-context';
import { TextButton } from '../../hub/ui/dialog';
import { ErrorNote } from '../../hub/ui/failure';
import { Field } from '../../hub/ui/field';
import { Btn, Chip, Icon, Sheet, T } from '../../hub/ui/kit';
import { Group, LeadTile } from '../../settings/kit';
import { color } from '../../ui/theme';
import type {
  Attribute,
  AttributeDataType,
  AttributeDraft,
  AttributeOption,
  OptionChange,
  OptionSet,
  UnitKind,
} from '../model';
import {
  attributeLists,
  insertOption,
  kindLine,
  optionChange,
  optionDraftOf,
  optionLists,
  PALETTE,
  sameColour,
  setLine,
  setProblems,
  takesOptions,
  typeLabel,
  withType,
  BLANK_ATTRIBUTE,
  type OptionDraft,
} from '../rules';
import { ATTRIBUTE_ICONS, ScopeTag, SearchBox, SheetLabel, ValueChip } from '../ui';
import { kw } from '../words';
import { uploadWord, type Pick, type Upload } from './category-sheets';

/**
 * The attributes (the web's Attributes page, ATL-01, ATR-01, ATR-10): searched by name, each opening its sheet; the
 * shop's own retired ones last, greyed, with ফিরিয়ে আনুন.
 */
export function AttributesTab(props: {
  attributes: readonly Attribute[];
  query: string;
  manage: boolean;
  busyId: string | null;
  onQuery: (text: string) => void;
  onOpen: (attribute: Attribute) => void;
  onBringBack: (attribute: Attribute) => void;
}): React.JSX.Element {
  const { live, retired } = attributeLists(props.attributes, props.query);
  return (
    <View>
      <SearchBox
        value={props.query}
        placeholder={kw('searchAttributes')}
        onChange={props.onQuery}
      />
      {live.length === 0 && retired.length === 0 ? (
        <T size={14} color={color.onSurfaceVariant} style={styles.note}>
          {kw('noAttributes')}
        </T>
      ) : null}
      {live.map((attribute) => (
        <Pressable
          key={attribute.id}
          accessibilityRole="button"
          onPress={() => {
            props.onOpen(attribute);
          }}
          android_ripple={{ color: 'rgba(22,29,28,0.08)' }}
          style={styles.row}
        >
          <LeadTile icon={ATTRIBUTE_ICONS[attribute.dataType]} />
          <View style={styles.tx}>
            <View style={styles.titleLine}>
              <T size={15} weight={500} line={1.35}>
                {attribute.name}
              </T>
              <ScopeTag scope={attribute.scope} />
            </View>
            <T size={13} color={color.onSurfaceVariant} line={1.4}>
              {kindLine(attribute)}
            </T>
          </View>
          <Icon name="chev" size={20} color={color.onSurfaceVariant} />
        </Pressable>
      ))}
      {retired.length > 0 ? <Group title={kw('retired')} /> : null}
      {retired.map((attribute) => (
        <View key={attribute.id} style={styles.row}>
          <View style={{ opacity: 0.6 }}>
            <LeadTile icon={ATTRIBUTE_ICONS[attribute.dataType]} />
          </View>
          <View style={styles.tx}>
            <View style={styles.titleLine}>
              <T size={15} weight={500} line={1.35} color={color.onSurfaceVariant}>
                {attribute.name}
              </T>
              <ScopeTag scope={attribute.scope} />
            </View>
            <T size={13} color={color.onSurfaceVariant} line={1.4}>
              {kindLine(attribute)}
            </T>
          </View>
          {props.manage ? (
            <Btn
              small
              tone="outline"
              label={kw('bringBack')}
              busy={props.busyId === attribute.id}
              onPress={() => {
                props.onBringBack(attribute);
              }}
            />
          ) : null}
        </View>
      ))}
      <T size={12.5} color={color.onSurfaceVariant} style={styles.note}>
        {kw('retiredHint')}
      </T>
    </View>
  );
}

/** The option sets (the web's Option sets page, ATR-16): each with its options; the shop's own deleted from its row. */
export function SetsTab(props: {
  sets: readonly OptionSet[];
  manage: boolean;
  busyId: string | null;
  onDelete: (set: OptionSet) => void;
}): React.JSX.Element {
  return (
    <View>
      {props.sets.length === 0 ? (
        <T size={14} color={color.onSurfaceVariant} style={styles.note}>
          {kw('noSets')}
        </T>
      ) : null}
      {props.sets.map((set) => (
        <View key={set.id} style={styles.row}>
          <View style={styles.tx}>
            <View style={styles.titleLine}>
              <T size={15} weight={500} line={1.35}>
                {set.name}
              </T>
              <ScopeTag scope={set.scope} />
            </View>
            <T size={13} color={color.onSurfaceVariant} line={1.4}>
              {setLine(set.options)}
            </T>
          </View>
          {set.scope === 'shop' && props.manage ? (
            props.busyId === set.id ? (
              <ActivityIndicator color={color.primary} />
            ) : (
              <TextButton
                label={kw('delete')}
                onPress={() => {
                  props.onDelete(set);
                }}
              />
            )
          ) : null}
        </View>
      ))}
      <T size={12.5} color={color.onSurfaceVariant} style={styles.note}>
        {kw('setHint')}
      </T>
    </View>
  );
}

/**
 * An attribute's sheet (the web's AttributeSheet; ATL-01, ATR-10, ATR-18). The shop's own: its name, its type (fixed),
 * its options each with এডিট, অপশন যোগ, the retired ones with ফিরিয়ে আনুন, Save and Retire. The library's: its name and
 * the library's options fixed, the shop's own values added and edited beside them. One option opens a step: its name,
 * a swatch, and Retire this option.
 */
export function AttributeSheet(props: {
  attribute: Attribute | null;
  readOnly: boolean;
  busy: 'save' | 'retire' | 'add' | 'option' | null;
  failure: Failure | null;
  pick: Pick;
  upload: Upload;
  onSave: (name: string) => void;
  onRetire: () => void;
  onAdd: (value: string, done: () => void) => void;
  onOption: (option: AttributeOption, change: OptionChange, done: () => void) => void;
  onClose: () => void;
}): React.JSX.Element {
  const attribute = props.attribute;
  const [name, setName] = useState('');
  const [adding, setAdding] = useState(false);
  const [typed, setTyped] = useState('');
  const [editing, setEditing] = useState<string | null>(null);
  const [draft, setDraft] = useState<OptionDraft | null>(null);
  const id = attribute?.id ?? null;
  useEffect(() => {
    if (id === null) return;
    setName(attribute?.name ?? '');
    setAdding(false);
    setTyped('');
    setEditing(null);
    setDraft(null);
  }, [id]);

  const own = attribute?.scope === 'shop';
  const option = attribute?.options.find((each) => each.id === editing) ?? null;

  if (attribute && option && draft) {
    const back = (): void => {
      setEditing(null);
    };
    return (
      <Sheet open onClose={back} title={option.value} scroll>
        <Field
          label={kw('optionName')}
          value={draft.value}
          max={OPTION_VALUE_MAX_LENGTH}
          labelBg={color.surfaceLowest}
          {...(draft.value.trim() === '' ? { error: kw('errName') } : {})}
          onChange={(value) => {
            setDraft({ ...draft, value });
          }}
        />
        <Swatches
          name={draft.value.trim() || option.value}
          draft={draft}
          busy={props.busy === 'option'}
          pick={props.pick}
          upload={props.upload}
          onPaint={setDraft}
        />
        <T size={13.5} color={color.onSurfaceVariant} style={styles.note}>
          {kw('retireOptionHint')}
        </T>
        <ErrorNote failure={props.failure} />
        <TextButton
          label={kw('retireOption')}
          onPress={() => {
            props.onOption(option, { retired: true }, back);
          }}
          style={{ marginLeft: 10 }}
        />
        <View style={styles.foot}>
          <Btn
            label={kw('save')}
            busy={props.busy === 'option'}
            disabled={draft.value.trim() === ''}
            onPress={() => {
              props.onOption(option, optionChange(option, draft), back);
            }}
          />
        </View>
      </Sheet>
    );
  }

  const lists = attribute ? optionLists(attribute) : { live: [], retired: [] };
  const insert = (): void => {
    const value = typed.trim();
    if (value === '') return;
    props.onAdd(value, () => {
      setTyped('');
    });
  };
  return (
    <Sheet
      open={attribute !== null}
      onClose={props.onClose}
      {...(attribute ? { title: attribute.name } : {})}
      scroll
    >
      {attribute ? (
        <>
          <Field
            label={kw('attrName')}
            value={own ? name : attribute.name}
            max={ATTRIBUTE_NAME_MAX_LENGTH}
            readOnly={!own || props.readOnly}
            labelBg={color.surfaceLowest}
            {...(own ? {} : { help: kw('libNameFixed') })}
            onChange={setName}
          />
          <Field
            label={kw('attrType')}
            value={typeLabel(attribute)}
            readOnly
            labelBg={color.surfaceLowest}
            {...(own ? { help: kw('typeLater') } : {})}
            style={{ marginTop: own ? 0 : 6 }}
          />
          {takesOptions(attribute.dataType) ? (
            <>
              <SheetLabel>{kw('typeOptions')}</SheetLabel>
              <View style={styles.box}>
                {lists.live.map((each, index) => (
                  <View key={each.id} style={[styles.optionRow, index > 0 ? styles.edge : null]}>
                    <View style={[styles.titleLine, { flex: 1 }]}>
                      <T size={15} weight={500}>
                        {each.value}
                      </T>
                      {own ? null : <ScopeTag scope={each.scope} />}
                    </View>
                    {!props.readOnly && each.scope === 'shop' ? (
                      <TextButton
                        label={kw('edit')}
                        onPress={() => {
                          setDraft(optionDraftOf(each));
                          setEditing(each.id);
                        }}
                      />
                    ) : null}
                  </View>
                ))}
                {props.readOnly ? null : adding ? (
                  <View style={[styles.addRow, lists.live.length > 0 ? styles.edge : null]}>
                    <Field
                      label={kw('addOption')}
                      value={typed}
                      max={OPTION_VALUE_MAX_LENGTH}
                      placeholder={kw('optionPh')}
                      labelBg={color.surfaceLowest}
                      style={{ flex: 1, marginHorizontal: 0, marginBottom: 0 }}
                      onChange={setTyped}
                    />
                    <Btn
                      small
                      tone="outline"
                      label={kw('insert')}
                      busy={props.busy === 'add'}
                      onPress={insert}
                    />
                  </View>
                ) : (
                  <Pressable
                    accessibilityRole="button"
                    onPress={() => {
                      setAdding(true);
                    }}
                    style={[styles.optionRow, lists.live.length > 0 ? styles.edge : null]}
                  >
                    <Icon name="add" size={20} color={color.primary} />
                    <T size={15} weight={600} color={color.primary}>
                      {kw('addOption')}
                    </T>
                  </Pressable>
                )}
              </View>
            </>
          ) : null}
          {lists.retired.length > 0 ? (
            <>
              <SheetLabel>{kw('retired')}</SheetLabel>
              <View style={styles.box}>
                {lists.retired.map((each, index) => (
                  <View key={each.id} style={[styles.optionRow, index > 0 ? styles.edge : null]}>
                    <T size={15} weight={500} color={color.onSurfaceVariant} style={{ flex: 1 }}>
                      {each.value}
                    </T>
                    {props.readOnly ? null : (
                      <Btn
                        small
                        tone="outline"
                        label={kw('bringBack')}
                        onPress={() => {
                          props.onOption(each, { retired: false }, () => undefined);
                        }}
                      />
                    )}
                  </View>
                ))}
              </View>
            </>
          ) : null}
          {own ? (
            <T size={13.5} color={color.onSurfaceVariant} style={styles.note}>
              {kw('retireNote')}
            </T>
          ) : null}
          <ErrorNote failure={props.failure} />
          <View style={[styles.foot, styles.footRow]}>
            {props.readOnly ? null : own ? (
              <>
                <Btn
                  label={kw('save')}
                  style={{ flex: 1 }}
                  busy={props.busy === 'save'}
                  disabled={name.trim() === ''}
                  onPress={() => {
                    if (name.trim() === attribute.name) props.onClose();
                    else props.onSave(name.trim());
                  }}
                />
                <Btn
                  tone="outline"
                  label={kw('retire')}
                  textColor={color.error}
                  style={{ flex: 1 }}
                  busy={props.busy === 'retire'}
                  onPress={props.onRetire}
                />
              </>
            ) : (
              <Btn label={kw('done')} style={{ flex: 1 }} onPress={props.onClose} />
            )}
          </View>
        </>
      ) : null}
    </Sheet>
  );
}

/**
 * An option's swatch (ATR-18, the web's palette): its six colours, a colour picked elsewhere shown as অন্য রং, a picture
 * from the phone, or none. What the choice does is the caller's (kept for the step's Save).
 */
function Swatches(props: {
  name: string;
  draft: OptionDraft;
  busy: boolean;
  pick: Pick;
  upload: Upload;
  onPaint: (draft: OptionDraft) => void;
}): React.JSX.Element {
  const [uploading, setUploading] = useState(false);
  const [refused, setRefused] = useState<string | null>(null);
  const draft = props.draft;
  const other =
    draft.swatchColor !== null && !PALETTE.some((each) => sameColour(draft.swatchColor, each));
  const off = props.busy || uploading;
  const paint = (swatchColor: string | null): void => {
    props.onPaint({ ...draft, swatchColor, swatchImage: null, swatchImageId: null });
  };
  return (
    <View style={styles.swatches}>
      <T size={13} weight={700} color={color.onSurfaceVariant} style={{ marginBottom: 8 }}>
        {kw('swatchFor', { name: props.name })}
      </T>
      <View style={[styles.chipRow, { paddingHorizontal: 0 }]}>
        {PALETTE.map((each) => {
          const on = sameColour(draft.swatchColor, each) && draft.swatchImage === null;
          return (
            <Pressable
              key={each}
              accessibilityRole="radio"
              accessibilityLabel={each}
              accessibilityState={{ checked: on, disabled: off }}
              disabled={off}
              onPress={() => {
                paint(each);
              }}
              style={[styles.colourChip, on ? styles.colourOn : null]}
            >
              <View style={[styles.dot, { backgroundColor: each }]} />
            </Pressable>
          );
        })}
        {other && draft.swatchColor ? (
          <View style={[styles.colourChip, styles.colourOn, { paddingHorizontal: 10, gap: 6 }]}>
            <View style={[styles.dot, { backgroundColor: draft.swatchColor }]} />
            <T size={13.5} weight={500} clip>
              {kw('otherColour')}
            </T>
          </View>
        ) : null}
        <Pressable
          accessibilityRole="button"
          disabled={off}
          onPress={() => {
            void props.pick().then((picked) => {
              if (!picked) return;
              setUploading(true);
              setRefused(null);
              props
                .upload(picked.uri, picked.mime, () => undefined)
                .then((media) => {
                  props.onPaint({
                    ...draft,
                    swatchColor: null,
                    swatchImage: media,
                    swatchImageId: media.id,
                  });
                })
                .catch((error: unknown) => {
                  setRefused(error instanceof Error ? error.message : 'not_uploaded');
                })
                .finally(() => {
                  setUploading(false);
                });
            });
          }}
          style={[
            styles.colourChip,
            { paddingHorizontal: 10, gap: 6 },
            draft.swatchImage !== null ? styles.colourOn : null,
          ]}
        >
          {uploading ? (
            <ActivityIndicator size="small" color={color.primary} />
          ) : draft.swatchImage ? (
            <Image source={{ uri: draft.swatchImage.urls.thumbnail }} style={styles.dot} />
          ) : (
            <Icon name="camera" size={16} color={color.onSurfaceVariant} />
          )}
          <T size={13.5} weight={500} clip>
            {uploading ? kw('upSending') : kw('fromPhoto')}
          </T>
        </Pressable>
        <Chip
          label={kw('noSwatch')}
          height={40}
          on={draft.swatchColor === null && draft.swatchImage === null}
          disabled={off}
          onPress={() => {
            paint(null);
          }}
        />
      </View>
      {refused ? (
        <T size={13} weight={500} color={color.error} style={{ marginTop: 6 }}>
          {uploadWord(refused)}
        </T>
      ) : null}
    </View>
  );
}

const TYPES: readonly AttributeDataType[] = [
  'enum_single',
  'enum_multi',
  'number_with_unit',
  'text',
  'boolean',
];
const KINDS: readonly UnitKind[] = ['weight', 'volume', 'count'];
const HELP: Record<AttributeDataType, Parameters<typeof kw>[0]> = {
  enum_single: 'helpOne',
  enum_multi: 'helpMany',
  number_with_unit: 'helpNumber',
  text: 'helpText',
  boolean: 'helpBool',
};
const KIND_WORD: Record<UnitKind, Parameters<typeof kw>[0]> = {
  weight: 'kindWeight',
  volume: 'kindVolume',
  count: 'kindCount',
};

/** New attribute (the web's NewAttributeSheet, ATR-01, UOM-02): its name, the five types, what a number measures. */
export function NewAttributeSheet(props: {
  open: boolean;
  busy: boolean;
  failure: Failure | null;
  onCreate: (draft: AttributeDraft) => void;
  onClose: () => void;
}): React.JSX.Element {
  const [draft, setDraft] = useState<AttributeDraft>(BLANK_ATTRIBUTE);
  useEffect(() => {
    if (props.open) setDraft(BLANK_ATTRIBUTE);
  }, [props.open]);
  return (
    <Sheet open={props.open} onClose={props.onClose} title={kw('newAttr')} scroll>
      <Field
        label={kw('attrName')}
        value={draft.name}
        max={ATTRIBUTE_NAME_MAX_LENGTH}
        placeholder={kw('attrNamePh')}
        labelBg={color.surfaceLowest}
        onChange={(name) => {
          setDraft({ ...draft, name });
        }}
      />
      <SheetLabel>{kw('attrType')}</SheetLabel>
      <View style={styles.chipRow}>
        {TYPES.map((type) => (
          <Chip
            key={type}
            label={typeLabel({ dataType: type, unitKind: null })}
            height={36}
            on={draft.dataType === type}
            onPress={() => {
              setDraft(withType(draft, type));
            }}
          />
        ))}
      </View>
      <T size={13} color={color.onSurfaceVariant} style={styles.note}>
        {kw(HELP[draft.dataType])}
      </T>
      {draft.dataType === 'number_with_unit' ? (
        <>
          <SheetLabel>{kw('measures')}</SheetLabel>
          <View style={styles.chipRow}>
            {KINDS.map((kind) => (
              <Chip
                key={kind}
                label={kw(KIND_WORD[kind])}
                height={36}
                on={draft.unitKind === kind}
                onPress={() => {
                  setDraft({ ...draft, unitKind: kind });
                }}
              />
            ))}
          </View>
        </>
      ) : null}
      <T size={13.5} color={color.onSurfaceVariant} style={styles.note}>
        {kw('typeLater')}
      </T>
      <ErrorNote failure={props.failure} />
      <View style={styles.foot}>
        <Btn
          label={kw('create')}
          busy={props.busy}
          disabled={draft.name.trim() === ''}
          onPress={() => {
            props.onCreate(draft);
          }}
        />
      </View>
    </Sheet>
  );
}

/**
 * New set (the web's NewSetSheet, ATR-16): a name and its options, typed and inserted, each taken off by its ×. A set is
 * never edited; one with a typo is deleted and made again.
 */
export function NewSetSheet(props: {
  open: boolean;
  busy: boolean;
  failure: Failure | null;
  onSave: (body: { name: string; options: string[] }) => void;
  onClose: () => void;
}): React.JSX.Element {
  const [name, setName] = useState('');
  const [options, setOptions] = useState<string[]>([]);
  const [typed, setTyped] = useState('');
  const [tried, setTried] = useState(false);
  useEffect(() => {
    if (!props.open) return;
    setName('');
    setOptions([]);
    setTyped('');
    setTried(false);
  }, [props.open]);
  const problems = tried ? setProblems(name, options) : {};
  return (
    <Sheet open={props.open} onClose={props.onClose} title={kw('newSet')} scroll>
      <Field
        label={kw('setName')}
        value={name}
        max={OPTION_SET_NAME_MAX_LENGTH}
        placeholder={kw('setNamePh')}
        labelBg={color.surfaceLowest}
        {...(problems.name ? { error: problems.name } : {})}
        onChange={setName}
      />
      <SheetLabel>{kw('setValues')}</SheetLabel>
      {options.length > 0 ? (
        <View style={styles.chipRow}>
          {options.map((each) => (
            <ValueChip
              key={each}
              label={each}
              onRemove={() => {
                setOptions(options.filter((option) => option !== each));
              }}
            />
          ))}
        </View>
      ) : problems.options ? (
        <T size={13} weight={500} color={color.error} style={styles.note}>
          {problems.options}
        </T>
      ) : null}
      <View style={[styles.addRow, { paddingHorizontal: 16 }]}>
        <Field
          label={kw('addOption')}
          value={typed}
          max={OPTION_VALUE_MAX_LENGTH}
          placeholder={kw('optionPh')}
          labelBg={color.surfaceLowest}
          style={{ flex: 1, marginHorizontal: 0, marginBottom: 0 }}
          onChange={setTyped}
        />
        <Btn
          small
          tone="outline"
          label={kw('insert')}
          onPress={() => {
            setOptions(insertOption(options, typed));
            setTyped('');
          }}
        />
      </View>
      <T size={13.5} color={color.onSurfaceVariant} style={[styles.note, { paddingTop: 12 }]}>
        {kw('setHint')}
      </T>
      <ErrorNote failure={props.failure} />
      <View style={styles.foot}>
        <Btn
          label={kw('save')}
          busy={props.busy}
          onPress={() => {
            setTried(true);
            if (name.trim() === '' || options.length === 0) return;
            props.onSave({ name: name.trim(), options });
          }}
        />
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingVertical: 9,
    paddingHorizontal: 16,
    minHeight: 56,
  },
  tx: { flex: 1, minWidth: 0 },
  titleLine: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6 },
  note: { paddingHorizontal: 20, paddingVertical: 8 },
  foot: { paddingHorizontal: 16, paddingTop: 8 },
  footRow: { flexDirection: 'row', gap: 10 },
  box: {
    marginHorizontal: 16,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: color.outlineVariant,
    borderRadius: 16,
    overflow: 'hidden',
  },
  optionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minHeight: 48,
    paddingHorizontal: 16,
    paddingVertical: 6,
  },
  addRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 12,
    paddingTop: 14,
    paddingBottom: 10,
  },
  edge: { borderTopWidth: 1, borderTopColor: color.outlineVariant },
  chipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    paddingHorizontal: 16,
    paddingBottom: 4,
  },
  swatches: {
    marginHorizontal: 16,
    marginBottom: 8,
    padding: 16,
    borderWidth: 1,
    borderColor: color.outlineVariant,
    borderRadius: 16,
  },
  colourChip: {
    height: 40,
    minWidth: 48,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: color.outlineVariant,
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
  },
  colourOn: { backgroundColor: color.secondaryContainer, borderColor: 'transparent' },
  dot: {
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: 'rgba(0,0,0,0.12)',
  },
});

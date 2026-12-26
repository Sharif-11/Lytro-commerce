import { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { CATEGORY_NAME_MAX_LENGTH } from '@lytronix/validators/common';
import { cw } from '../../catalogue/words';
import type { Failure } from '../../hub/hub-context';
import { Dialog, DialogText, TextButton } from '../../hub/ui/dialog';
import { ErrorNote } from '../../hub/ui/failure';
import { Field } from '../../hub/ui/field';
import { AppBar, Btn, Chip, Icon, MenuRow, Sheet, T } from '../../hub/ui/kit';
import { SwitchRow } from '../../settings/kit';
import { color } from '../../ui/theme';
import type { Attribute, Category, CategoryFields, ImageView, ShopPreset } from '../model';
import {
  canGrow,
  chartLine,
  chartOfCategory,
  deleteView,
  draftFor,
  hasChart,
  menuActions,
  nameProblem,
  parentChoices,
  positionsUnder,
  refusalOf,
  sheetTitle,
  startOfMove,
  toggled,
  treeOrder,
  typeName,
  BLANK_CHART,
  type ChartForm,
  type MenuAction,
  type Position,
  type SheetFor,
} from '../rules';
import { ChoiceRow, ScopeTag, SearchBox, SheetLabel, ValueChip } from '../ui';
import { kw } from '../words';

/** A picture picked from the phone and sent: where it stands while it goes, the media once it is ready. */
export type Upload = (
  uri: string,
  mime: string,
  onStage: (stage: 'sending' | 'preparing') => void,
) => Promise<ImageView>;

/** A picture picked from the phone's gallery, or null when none was. */
export type Pick = () => Promise<{ uri: string; mime: string } | null>;

/** An upload's tile, as the product photos' (§7.43): how far it is, or why it was refused. */
type Uploading = { stage: 'sending' | 'preparing' } | { stage: 'refused'; reason: string };

/** Why an upload was refused, in the catalogue's words. */
export function uploadWord(reason: string): string {
  switch (reason) {
    // OQ-S4: trial_full, a trial's storage is full (its sheet offered the plan).
    case 'storage_full':
    case 'trial_full':
      return cw('storageFull');
    case 'not_supported':
      return cw('upNotSupported');
    case 'too_large':
      return cw('upTooBig');
    case 'unreadable':
      return cw('upUnreadable');
    case 'not_uploaded':
      return cw('upNotSent');
    default:
      return cw('upFailed');
  }
}

/** What a category's Save sends, worked out by the screen: its fields, its suggestions and its chart. */
export interface CategorySave {
  draft: CategoryFields;
  suggested: string[];
  chart: ChartForm;
  charted: boolean;
}

type Step = 'form' | 'parent' | 'attrs' | 'behaves';

/**
 * New category, Add a sub-category and a category's own sheet (the web's CategorySheet; PRD-03, ATR-02, PST-06,
 * PRD-17): the name, its picture, where it sits (a step), shown on the storefront, the shop type it behaves like (a
 * step); an existing one also suggests attributes for its new products (a step), has its own size chart (a screen over
 * the page) and Delete category. Save sends what changed.
 */
export function CategorySheet(props: {
  open: boolean;
  of: SheetFor;
  categories: readonly Category[];
  attributes: readonly Attribute[];
  presets: readonly ShopPreset[];
  language: 'bn' | 'en';
  busy: boolean;
  failure: Failure | null;
  pick: Pick;
  upload: Upload;
  onSave: (save: CategorySave) => void;
  onDelete: (category: Category) => void;
  onClose: () => void;
}): React.JSX.Element {
  const editing = props.of.kind === 'edit' ? props.of.category : null;
  const [step, setStep] = useState<Step>('form');
  const [draft, setDraft] = useState<CategoryFields>(() => draftFor(props.of));
  const [suggested, setSuggested] = useState<string[]>(editing?.suggestedAttributeIds ?? []);
  const [chart, setChart] = useState<ChartForm>(() => chartOfCategory(editing));
  const [charted, setCharted] = useState(() => hasChart(chartOfCategory(editing)));
  const [charting, setCharting] = useState(false);
  const [search, setSearch] = useState('');
  const [tried, setTried] = useState(false);
  const [picture, setPicture] = useState<ImageView | null>(editing?.image ?? null);
  const [uploading, setUploading] = useState<Uploading | null>(null);

  useEffect(() => {
    if (!props.open) return;
    setStep('form');
    setDraft(draftFor(props.of));
    setSuggested(editing?.suggestedAttributeIds ?? []);
    setChart(chartOfCategory(editing));
    setCharted(hasChart(chartOfCategory(editing)));
    setCharting(false);
    setTried(false);
    setPicture(editing?.image ?? null);
    setUploading(null);
  }, [props.open]);

  const nameOf = (id: string): string =>
    props.attributes.find((each) => each.id === id)?.name ?? '';
  const parent = props.categories.find((each) => each.id === draft.parentId);
  const back = (): void => {
    setStep('form');
  };

  function choosePicture(): void {
    void props.pick().then((picked) => {
      if (!picked) return;
      setUploading({ stage: 'sending' });
      props
        .upload(picked.uri, picked.mime, (stage) => {
          setUploading({ stage });
        })
        .then((media) => {
          setUploading(null);
          setPicture(media);
          setDraft((current) => ({ ...current, imageId: media.id }));
        })
        .catch((error: unknown) => {
          setUploading({
            stage: 'refused',
            reason: error instanceof Error && error.message !== '' ? error.message : 'not_uploaded',
          });
        });
    });
  }

  if (step === 'parent') {
    return (
      <Sheet open={props.open} onClose={back} title={kw('catParentT')} scroll>
        <T size={13.5} color={color.onSurfaceVariant} style={styles.lead}>
          {`${kw('catDepthNote')}${editing ? ` ${kw('catMovesWith')}` : ''}`}
        </T>
        <ChoiceRow
          on={draft.parentId === null}
          title={kw('catTop')}
          onPress={() => {
            setDraft({ ...draft, parentId: null });
          }}
        />
        {parentChoices(props.categories, editing?.id ?? null).map(({ category, depth, why }) => (
          <ChoiceRow
            key={category.id}
            on={draft.parentId === category.id}
            title={category.name}
            sub={why}
            indent={(depth - 1) * 24}
            disabled={why !== null}
            onPress={() => {
              setDraft({ ...draft, parentId: category.id });
            }}
          />
        ))}
        <View style={styles.foot}>
          <Btn label={kw('done')} onPress={back} />
        </View>
      </Sheet>
    );
  }

  if (step === 'behaves') {
    return (
      <Sheet open={props.open} onClose={back} title={kw('catBehaves')} scroll>
        <ChoiceRow
          on={draft.behavesLike === null}
          title={kw('catFollow')}
          onPress={() => {
            setDraft({ ...draft, behavesLike: null });
          }}
        />
        {props.presets.map((preset) => (
          <ChoiceRow
            key={preset.key}
            on={draft.behavesLike === preset.key}
            title={props.language === 'bn' ? preset.labelBn : preset.labelEn}
            onPress={() => {
              setDraft({ ...draft, behavesLike: preset.key });
            }}
          />
        ))}
        <View style={styles.foot}>
          <Btn label={kw('done')} onPress={back} />
        </View>
      </Sheet>
    );
  }

  if (step === 'attrs') {
    const query = search.trim().toLowerCase();
    return (
      <Sheet open={props.open} onClose={back} title={kw('catSuggest')} sub={kw('catAttrsNote')}>
        <SearchBox value={search} placeholder={kw('searchAttr')} onChange={setSearch} />
        <ScrollView style={{ maxHeight: 360 }} keyboardShouldPersistTaps="handled">
          {props.attributes
            .filter((each) => !each.retired && each.name.toLowerCase().includes(query))
            .map((each) => {
              const on = suggested.includes(each.id);
              return (
                <Pressable
                  key={each.id}
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked: on }}
                  onPress={() => {
                    setSuggested((current) => toggled(current, each.id));
                  }}
                  style={styles.checkRow}
                >
                  <View style={[styles.box, on ? styles.boxOn : null]}>
                    {on ? <Icon name="check" size={16} color="#fff" /> : null}
                  </View>
                  <T size={15} weight={500} style={{ flexShrink: 1 }}>
                    {each.name}
                  </T>
                  <ScopeTag scope={each.scope} />
                </Pressable>
              );
            })}
        </ScrollView>
        <View style={styles.foot}>
          <Btn label={kw('done')} onPress={back} />
        </View>
      </Sheet>
    );
  }

  const isNew = editing === null;
  return (
    <>
      <Sheet
        open={props.open && !charting}
        onClose={props.onClose}
        title={sheetTitle(props.of)}
        scroll
      >
        <Field
          label={kw('catName')}
          value={draft.name}
          max={CATEGORY_NAME_MAX_LENGTH}
          placeholder={kw('catNamePh')}
          labelBg={color.surfaceLowest}
          {...(isNew ? { help: kw('catNameHelp', { max: CATEGORY_NAME_MAX_LENGTH }) } : {})}
          {...(nameProblem(draft, tried) ? { error: nameProblem(draft, tried) } : {})}
          onChange={(name) => {
            setDraft({ ...draft, name });
          }}
        />
        <SheetLabel>{kw('catPicture')}</SheetLabel>
        <View style={styles.pictureRow}>
          {uploading && uploading.stage !== 'refused' ? (
            <View style={[styles.tile, styles.tileCenter]}>
              <ActivityIndicator color={color.primary} />
              <T size={11} color={color.onSurfaceVariant}>
                {uploading.stage === 'sending' ? kw('upSending') : kw('upPreparing')}
              </T>
            </View>
          ) : picture ? (
            <Image source={{ uri: picture.urls.thumbnail }} style={styles.tile} />
          ) : (
            <Pressable
              accessibilityRole="button"
              onPress={choosePicture}
              style={[styles.tile, styles.tileCenter, styles.addTile]}
            >
              <Icon name="camera" size={22} color={color.primary} />
              <T size={12} weight={600} color={color.primary}>
                {kw('addPhoto')}
              </T>
            </Pressable>
          )}
          <T size={13} color={color.onSurfaceVariant} line={1.4} style={{ flex: 1 }}>
            {kw('catPictureHint')}
          </T>
        </View>
        {uploading?.stage === 'refused' ? (
          <View style={styles.pictureButtons}>
            <T size={13} weight={500} color={color.error} style={{ width: '100%' }}>
              {uploadWord(uploading.reason)}
            </T>
            <Btn
              small
              tone="outline"
              icon="camera"
              label={kw('upAnother')}
              onPress={choosePicture}
            />
          </View>
        ) : !uploading && picture ? (
          <View style={styles.pictureButtons}>
            <Btn small tone="outline" icon="camera" label={kw('replace')} onPress={choosePicture} />
            <Btn
              small
              tone="outline"
              label={kw('remove')}
              textColor={color.error}
              onPress={() => {
                setPicture(null);
                setDraft((current) => ({ ...current, imageId: null }));
              }}
            />
          </View>
        ) : null}
        <Field
          label={kw('catParent')}
          value={parent?.name ?? kw('catTop')}
          help={kw('catDepthNote')}
          labelBg={color.surfaceLowest}
          style={{ marginTop: 8 }}
          onPress={() => {
            setStep('parent');
          }}
        />
        <SwitchRow
          title={kw('catVisible')}
          on={draft.visible}
          onChange={(visible) => {
            setDraft({ ...draft, visible });
          }}
        />
        <Field
          label={kw('catBehaves')}
          value={
            draft.behavesLike === null
              ? kw('catFollow')
              : typeName(props.presets, draft.behavesLike, props.language)
          }
          help={isNew ? kw('catBehavesHelp') : kw('catBehavesEdit')}
          labelBg={color.surfaceLowest}
          style={{ marginTop: 8, marginBottom: 34 }}
          onPress={() => {
            setStep('behaves');
          }}
        />
        {editing ? (
          <>
            <SheetLabel>{kw('catSuggest')}</SheetLabel>
            <View style={styles.chips}>
              {suggested.map((id) => (
                <ValueChip
                  key={id}
                  label={nameOf(id)}
                  onRemove={() => {
                    setSuggested((current) => current.filter((each) => each !== id));
                  }}
                />
              ))}
              <Pressable
                accessibilityRole="button"
                onPress={() => {
                  setSearch('');
                  setStep('attrs');
                }}
                style={styles.addChip}
              >
                <Icon name="add" size={14} color={color.primary} />
                <T size={13.5} weight={600} color={color.primary} clip>
                  {kw('addAttribute')}
                </T>
              </Pressable>
            </View>
            <Pressable
              accessibilityRole="button"
              onPress={() => {
                setCharting(true);
              }}
              style={styles.chartRow}
            >
              <View style={{ flex: 1 }}>
                <T size={15} weight={500}>
                  {kw('catChart')}
                </T>
                <T size={13} color={color.onSurfaceVariant}>
                  {chartLine(chart, charted)}
                </T>
              </View>
              <Icon name="chev" size={20} color={color.onSurfaceVariant} />
            </Pressable>
            <View style={styles.pictureButtons}>
              <Btn
                small
                tone="outline"
                icon="delete"
                label={kw('catDelete')}
                textColor={color.error}
                onPress={() => {
                  props.onDelete(editing);
                }}
              />
            </View>
          </>
        ) : (
          <T size={13.5} color={color.onSurfaceVariant} style={styles.lead}>
            {kw('catSlugNote')}
          </T>
        )}
        <ErrorNote failure={props.failure} />
        <View style={styles.foot}>
          <Btn
            label={kw('save')}
            busy={props.busy}
            disabled={uploading !== null && uploading.stage !== 'refused'}
            onPress={() => {
              setTried(true);
              if (draft.name.trim() === '') return;
              props.onSave({ draft, suggested, chart, charted });
            }}
          />
        </View>
      </Sheet>
      {editing ? (
        <ChartScreen
          open={props.open && charting}
          name={draft.name.trim() || editing.name}
          chart={chart}
          charted={charted}
          pick={props.pick}
          upload={props.upload}
          onDone={(next) => {
            setChart(next);
            setCharted(hasChart(next));
            setCharting(false);
          }}
          onRemove={() => {
            setChart(chartOfCategory(null));
            setCharted(false);
            setCharting(false);
          }}
          onClose={() => {
            setCharting(false);
          }}
        />
      ) : null}
    </>
  );
}

/**
 * A category's own size chart (PRD-17, the web's SizeChartSheet for a category): a table or a picture of the shop's,
 * shown on every product here and below without a chart of its own; Remove the chart takes it off.
 */
export function ChartScreen(props: {
  open: boolean;
  name: string;
  chart: ChartForm;
  charted: boolean;
  pick: Pick;
  upload: Upload;
  onDone: (chart: ChartForm) => void;
  onRemove: () => void;
  onClose: () => void;
}): React.JSX.Element {
  const insets = useSafeAreaInsets();
  const [draft, setDraft] = useState<ChartForm>(props.chart);
  const [busy, setBusy] = useState(false);
  const [refused, setRefused] = useState<string | null>(null);
  useEffect(() => {
    if (props.open) {
      setDraft(props.chart);
      setRefused(null);
    }
  }, [props.open]);
  const rows = draft.rows.length > 0 ? draft.rows : BLANK_CHART;
  const width = Math.max(...rows.map((row) => row.length));
  const setCell = (r: number, c: number, value: string): void => {
    setDraft((before) => ({
      ...before,
      rows: rows.map((row, at) =>
        at === r
          ? Array.from({ length: width }, (_, col) => (col === c ? value : (row[col] ?? '')))
          : row,
      ),
    }));
  };
  return (
    <Modal
      visible={props.open}
      animationType="slide"
      onRequestClose={props.onClose}
      statusBarTranslucent
    >
      <View style={styles.screen}>
        <AppBar title={kw('catChart')} sub={props.name} onBack={props.onClose} />
        <ScrollView
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{ paddingBottom: 110 + insets.bottom }}
        >
          <T size={13.5} color={color.onSurfaceVariant} style={styles.lead}>
            {kw('catChartHint')}
          </T>
          <View style={styles.chips}>
            <Chip
              label={kw('chartTable')}
              on={draft.mode === 'table'}
              onPress={() => {
                setDraft((before) => ({ ...before, mode: 'table' }));
              }}
            />
            <Chip
              label={kw('chartPicture')}
              on={draft.mode === 'picture'}
              onPress={() => {
                setDraft((before) => ({ ...before, mode: 'picture' }));
              }}
            />
          </View>
          {draft.mode === 'table' ? (
            <>
              <T size={13} color={color.onSurfaceVariant} style={styles.lead}>
                {kw('chartNames')}
              </T>
              <ScrollView horizontal style={styles.table}>
                <View>
                  {rows.map((row, r) => (
                    <View key={String(r)} style={{ flexDirection: 'row' }}>
                      {Array.from({ length: width }, (_, c) => (
                        <TextInput
                          key={String(c)}
                          value={row[c] ?? ''}
                          onChangeText={(value) => {
                            setCell(r, c, value);
                          }}
                          maxLength={40}
                          style={[styles.cell, r === 0 || c === 0 ? styles.cellHead : null]}
                        />
                      ))}
                    </View>
                  ))}
                </View>
              </ScrollView>
              <View style={styles.pictureButtons}>
                <Btn
                  small
                  tone="outline"
                  icon="add"
                  label={kw('addRow')}
                  disabled={!canGrow(rows, 'row')}
                  onPress={() => {
                    setDraft((before) => ({
                      ...before,
                      rows: [...rows, Array.from({ length: width }, () => '')],
                    }));
                  }}
                />
                <Btn
                  small
                  tone="outline"
                  icon="add"
                  label={kw('addColumn')}
                  disabled={!canGrow(rows, 'column')}
                  onPress={() => {
                    setDraft((before) => ({ ...before, rows: rows.map((row) => [...row, '']) }));
                  }}
                />
              </View>
              <T size={12.5} color={color.onSurfaceVariant} style={styles.lead}>
                {kw('chartLimit')}
              </T>
            </>
          ) : (
            <View style={{ paddingHorizontal: 16, gap: 12 }}>
              <T size={13} color={color.onSurfaceVariant}>
                {kw('chartPicHint')}
              </T>
              {draft.image ? (
                <Image
                  source={{ uri: draft.image.urls.main }}
                  style={styles.chartImage}
                  resizeMode="contain"
                />
              ) : null}
              {refused ? (
                <T size={13} weight={500} color={color.error}>
                  {uploadWord(refused)}
                </T>
              ) : null}
              <Btn
                tone="outline"
                icon="camera"
                label={draft.image ? kw('replace') : kw('chartAddPicture')}
                busy={busy}
                onPress={() => {
                  void props.pick().then((picked) => {
                    if (!picked) return;
                    setBusy(true);
                    setRefused(null);
                    props
                      .upload(picked.uri, picked.mime, () => undefined)
                      .then((media) => {
                        setDraft((before) => ({ ...before, image: media }));
                      })
                      .catch((error: unknown) => {
                        setRefused(error instanceof Error ? error.message : 'not_uploaded');
                      })
                      .finally(() => {
                        setBusy(false);
                      });
                  });
                }}
              />
            </View>
          )}
          {props.charted ? (
            <TextButton
              label={kw('chartRemove')}
              icon="delete"
              onPress={props.onRemove}
              style={{ marginLeft: 10, marginTop: 8 }}
            />
          ) : null}
        </ScrollView>
        <View style={[styles.chartFoot, { paddingBottom: 12 + insets.bottom }]}>
          <Btn
            label={kw('done')}
            disabled={busy}
            style={{ flex: 1 }}
            onPress={() => {
              props.onDone(draft);
            }}
          />
        </View>
      </View>
    </Modal>
  );
}

const MENU_ICON: Record<MenuAction, string> = {
  edit: 'edit',
  sub: 'add',
  moveTo: 'open-with',
  up: 'arrow-upward',
  down: 'arrow-downward',
  visibility: 'visibility-off',
  delete: 'delete-outline',
};

/**
 * A category's ⋯ menu (the web's phone menu, Part 39's `p88-cat-menu`): Edit, Add a sub-category, Move to…, Move up,
 * Move down, Hide or Show on the storefront, Delete category; what can't be done here is left out.
 */
export function MenuSheet(props: {
  category: Category | null;
  categories: readonly Category[];
  onAction: (action: MenuAction) => void;
  onClose: () => void;
}): React.JSX.Element {
  const category = props.category;
  const label = (action: MenuAction): string => {
    switch (action) {
      case 'edit':
        return kw('edit');
      case 'sub':
        return kw('catSub');
      case 'moveTo':
        return kw('moveTo');
      case 'up':
        return kw('moveUp');
      case 'down':
        return kw('moveDown');
      case 'visibility':
        return category?.visible === false ? kw('catShow') : kw('catHide');
      case 'delete':
        return kw('catDelete');
    }
  };
  return (
    <Sheet
      open={category !== null}
      onClose={props.onClose}
      {...(category ? { title: category.name } : {})}
    >
      {category
        ? menuActions(props.categories, category.id).map((action) => (
            <MenuRow
              key={action}
              icon={action === 'visibility' && !category.visible ? 'visibility' : MENU_ICON[action]}
              label={label(action)}
              red={action === 'delete'}
              onPress={() => {
                props.onAction(action);
              }}
            />
          ))
        : null}
    </Sheet>
  );
}

/**
 * Move to… (D8-72, Part 39's `p88-cat-moveto`): the parent, those that can't take it greyed, and where in that parent's
 * list. Its sub-categories go with it; Done moves it in one request.
 */
export function MoveToSheet(props: {
  category: Category | null;
  categories: readonly Category[];
  busy: boolean;
  onMove: (category: Category, parentId: string | null, position: Position) => void;
  onClose: () => void;
}): React.JSX.Element {
  const id = props.category?.id ?? '';
  const [parentId, setParentId] = useState<string | null>(null);
  const [position, setPosition] = useState<Position>('last');
  useEffect(() => {
    if (!props.category) return;
    const start = startOfMove(props.categories, props.category.id);
    setParentId(start.parentId);
    setPosition(start.position);
  }, [props.category?.id]);
  const positions = positionsUnder(props.categories, id, parentId);
  return (
    <Sheet
      open={props.category !== null}
      onClose={props.onClose}
      title={kw('moveToT', { c: props.category?.name ?? '' })}
      sub={kw('moveNote')}
    >
      <ScrollView style={{ maxHeight: 300 }}>
        <ChoiceRow
          on={parentId === null}
          title={kw('catTop')}
          onPress={() => {
            setParentId(null);
            setPosition('last');
          }}
        />
        {treeOrder(props.categories).map(({ category, depth }) => (
          <ChoiceRow
            key={category.id}
            on={parentId === category.id}
            title={category.name}
            indent={(depth - 1) * 24}
            disabled={refusalOf(props.categories, id, category.id) !== null}
            onPress={() => {
              setParentId(category.id);
              setPosition('last');
            }}
          />
        ))}
      </ScrollView>
      <SheetLabel>{kw('where')}</SheetLabel>
      <View style={styles.chips}>
        {positions.map((each) => (
          <Chip
            key={each.key}
            label={each.label}
            on={position === each.key}
            onPress={() => {
              setPosition(each.key);
            }}
          />
        ))}
      </View>
      <View style={styles.foot}>
        <Btn
          label={kw('done')}
          busy={props.busy}
          onPress={() => {
            if (props.category) props.onMove(props.category, parentId, position);
          }}
        />
      </View>
    </Sheet>
  );
}

/** Delete category's dialog (PRD-03): can't yet with sub-categories; with products, they go to Uncategorized. */
export function DeleteDialog(props: {
  category: Category | null;
  subCount: number;
  busy: boolean;
  failure: Failure | null;
  onDelete: () => void;
  onClose: () => void;
}): React.JSX.Element | null {
  const category = props.category;
  if (!category) return null;
  const view = deleteView(category, props.subCount);
  return (
    <Dialog
      open
      onClose={props.onClose}
      title={view.title}
      buttons={
        view.button === null ? (
          <Btn tone="filled" label={kw('done')} onPress={props.onClose} />
        ) : (
          <>
            <Btn tone="danger" label={view.button} busy={props.busy} onPress={props.onDelete} />
            <Btn tone="text" label={kw('cancel')} onPress={props.onClose} />
          </>
        )
      }
    >
      <DialogText>{view.body}</DialogText>
      {props.failure ? (
        <T size={13.5} weight={500} color={color.error} style={{ marginTop: 8 }}>
          {props.failure.text}
        </T>
      ) : null}
    </Dialog>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: color.surface },
  lead: { paddingHorizontal: 20, paddingBottom: 12 },
  foot: { paddingHorizontal: 16, paddingTop: 8 },
  pictureRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 16,
    paddingBottom: 8,
  },
  tile: {
    width: 72,
    height: 72,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: color.outlineVariant,
    backgroundColor: color.surfaceContainer,
  },
  tileCenter: { alignItems: 'center', justifyContent: 'center', gap: 4 },
  addTile: { borderStyle: 'dashed', borderColor: color.outline, backgroundColor: color.surfaceLow },
  pictureButtons: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    paddingHorizontal: 16,
    paddingBottom: 12,
  },
  chips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    paddingHorizontal: 16,
    paddingBottom: 12,
  },
  addChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    height: 32,
    paddingHorizontal: 12,
    borderRadius: 8,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: color.outline,
  },
  chartRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginHorizontal: 16,
    marginBottom: 12,
    paddingVertical: 10,
    paddingHorizontal: 14,
    borderRadius: 12,
    backgroundColor: color.surfaceLow,
  },
  checkRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minHeight: 48,
    paddingHorizontal: 20,
    paddingVertical: 8,
  },
  box: {
    width: 20,
    height: 20,
    borderRadius: 4,
    borderWidth: 2,
    borderColor: color.outline,
    alignItems: 'center',
    justifyContent: 'center',
  },
  boxOn: { backgroundColor: color.primary, borderWidth: 0 },
  table: { marginHorizontal: 16, marginBottom: 12 },
  cell: {
    width: 86,
    minHeight: 40,
    borderWidth: 0.5,
    borderColor: color.outlineVariant,
    paddingHorizontal: 8,
    fontSize: 14,
    color: color.onSurface,
    backgroundColor: color.surfaceLowest,
  },
  cellHead: { backgroundColor: color.surfaceLow, fontWeight: '600' },
  chartImage: { width: '100%', height: 280, borderRadius: 12, backgroundColor: color.surfaceLow },
  chartFoot: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    paddingTop: 12,
    paddingHorizontal: 16,
    backgroundColor: color.surfaceContainer,
    flexDirection: 'row',
  },
});

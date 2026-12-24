import { useRoute, type RouteProp } from '@react-navigation/native';
import { ApiClientError } from '@lytronix/api-client';
import * as ImagePicker from 'expo-image-picker';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Segs } from '../../billing/ui';
import { refusalOf as uploadRefusal } from '../../catalogue/catalogue-api';
import type { MediaPurpose } from '../../catalogue/model';
import { failureOf, useHub, useLoad, type Failure, type RootParams } from '../../hub/hub-context';
import { allows } from '../../hub/rules';
import { Dialog, DialogText } from '../../hub/ui/dialog';
import { LoadFailed } from '../../hub/ui/failure';
import { Btn, Icon, Note, SkeletonRows, T } from '../../hub/ui/kit';
import { currentLanguage } from '../../i18n';
import { Card, EFab, Page } from '../../settings/kit';
import { color } from '../../ui/theme';
import { CategoriesApi } from '../categories-api';
import type { Attribute, AttributeOption, Category, OptionSet, ShopPreset } from '../model';
import {
  chartBody,
  chartOfCategory,
  changedFields,
  deletedText,
  fieldsOf,
  hasChart,
  movedText,
  placeAt,
  placeOf,
  seedBodies,
  stepPlace,
  subCount,
  treeOrder,
  typeName,
  type MenuAction,
  type SheetFor,
} from '../rules';
import { CategoryRow, UncategorizedRow } from '../ui';
import { kw } from '../words';
import {
  AttributeSheet,
  AttributesTab,
  NewAttributeSheet,
  NewSetSheet,
  SetsTab,
} from './attributes';
import {
  CategorySheet,
  DeleteDialog,
  MenuSheet,
  MoveToSheet,
  type CategorySave,
  type Pick,
  type Upload,
} from './category-sheets';
import { useCloseOnLeave } from '../../over-quota/limit-ask';

export type CategoriesTab = 'categories' | 'attributes' | 'option-sets';

/** A picture from the phone's gallery (the web's file input), or null when none was picked. */
const pickPicture: Pick = () =>
  ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.9 }).then((answer) => {
    const asset = answer.canceled ? undefined : answer.assets[0];
    return asset ? { uri: asset.uri, mime: asset.mimeType ?? 'image/jpeg' } : null;
  });

/**
 * F-29: categories, attributes and option sets, the web's three pages under the sketch's segments (views/categories,
 * views/attributes). The categories in the shop's order with their products, a switch that shows or hides one at once,
 * its ⋯ menu (edit, a sub-category, Move to…, up, down, hide, delete) and ক্যাটাগরি ছাড়া last; the attributes searched,
 * each opening its sheet; the option sets. Read by whoever may see products; changed by whoever may change them.
 */
export function CategoriesScreen(): React.JSX.Element {
  const hub = useHub();
  const route = useRoute<RouteProp<RootParams, 'Categories'>>();
  const api = useMemo(() => new CategoriesApi(hub.client), [hub.client]);
  const manage = allows(hub.viewer, 'products:manage');
  const language = currentLanguage();
  const [tab, setTab] = useState<CategoriesTab>(route.params?.tab ?? 'categories');
  useEffect(() => {
    if (route.params?.tab) setTab(route.params.tab);
  }, [route.params?.tab]);

  const read = useLoad(() => api.list(), []);
  const unfiled = useLoad(() => api.uncategorized(), []);
  const presets = useLoad(() => api.presets(), []);
  const attributes = useLoad(() => api.attributes(true), []);
  const sets = useLoad(() => api.optionSets(), []);
  // A move answers with the whole list, which takes the read one's place until the next read.
  const [list, setList] = useState<Category[] | null>(null);
  useEffect(() => {
    if (read.data) setList(read.data);
  }, [read.data]);
  const all = list ?? [];
  const none = list !== null && all.length === 0;
  const defaults = useLoad(
    () => (none && manage ? api.defaults() : Promise.resolve(null)),
    [none, manage],
  );

  const [fresh, setFresh] = useState<string | null>(null);
  const [moveFailed, setMoveFailed] = useState(false);
  const [sheet, setSheet] = useState<SheetFor | null>(null);
  const [menuFor, setMenuFor] = useState<Category | null>(null);
  const [moving, setMoving] = useState<Category | null>(null);
  const [deleting, setDeleting] = useState<Category | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  // The polish (the owner 2026-12-10): an option set is deleted only once asked.
  const [dropping, setDropping] = useState<OptionSet | null>(null);
  const [failure, setFailure] = useState<Failure | null>(null);
  const [query, setQuery] = useState('');
  const [openAttr, setOpenAttr] = useState<string | null>(null);
  const [making, setMaking] = useState<'attribute' | 'set' | null>(null);
  // OQ-S1: a picture past the storage asks over its sheet; going to the plans or the top-up closes the sheet first.
  useCloseOnLeave(() => {
    setSheet(null);
    setOpenAttr(null);
    setMaking(null);
  });

  const uploader = useCallback(
    (purpose: string): Upload =>
      (uri, mime, onStage) =>
        // The catalogue's upload names its own three purposes; the server takes these too (MediaPurpose).
        hub.catalogue
          .upload(uri, purpose as MediaPurpose, onStage, mime)
          .then((media) => ({ id: media.id, urls: media.urls ?? { main: uri, thumbnail: uri } }))
          .catch((error: unknown) => {
            throw new Error(uploadRefusal(error));
          }),
    [hub.catalogue],
  );

  const reloadAll = (): void => {
    read.reload();
    unfiled.reload();
  };

  /** Runs one change with its busy mark, keeping its failure for the sheet that asked. */
  async function run(mark: string, change: () => Promise<void>): Promise<boolean> {
    setBusy(mark);
    setFailure(null);
    try {
      await change();
      return true;
    } catch (error) {
      setFailure(failureOf(error));
      return false;
    } finally {
      setBusy(null);
    }
  }

  /** D8-72: one request moves it; the toast says where, with আগের মতো করুন (one more move back). */
  function moveTo(
    category: Category,
    place: { parentId: string | null; afterId: string | null },
    undoing = false,
  ): void {
    const from = placeOf(all, category.id);
    setMoveFailed(false);
    setBusy('move');
    api
      .move(category.id, place)
      .then((answer) => {
        setList(answer);
        setMoving(null);
        setFresh(category.id);
        const text = movedText(answer, category, from, place);
        hub.toast(
          text,
          undoing
            ? undefined
            : {
                label: kw('undo'),
                onPress: () => {
                  moveTo(category, from, true);
                },
              },
        );
      })
      .catch((error: unknown) => {
        setMoving(null);
        if (error instanceof ApiClientError && error.status === 409) setMoveFailed(true);
        else hub.toast(failureOf(error).text);
        read.reload();
      })
      .finally(() => {
        setBusy(null);
      });
  }

  function setVisible(category: Category, visible: boolean): void {
    setList((before) =>
      (before ?? []).map((each) => (each.id === category.id ? { ...each, visible } : each)),
    );
    api.update(category.id, { visible }).catch((error: unknown) => {
      hub.toast(failureOf(error).text);
      read.reload();
    });
  }

  function act(category: Category, action: MenuAction): void {
    setMenuFor(null);
    setFailure(null);
    switch (action) {
      case 'edit':
        setSheet({ kind: 'edit', category });
        break;
      case 'sub':
        setSheet({ kind: 'new', parentId: category.id });
        break;
      case 'moveTo':
        setMoving(category);
        break;
      case 'up':
      case 'down': {
        const place = stepPlace(all, category.id, action === 'up' ? -1 : 1);
        if (place) moveTo(category, place);
        break;
      }
      case 'visibility':
        setVisible(category, !category.visible);
        break;
      case 'delete':
        setDeleting(category);
        break;
    }
  }

  function save(of: SheetFor, done: CategorySave): void {
    void run('category', async () => {
      if (of.kind === 'new') {
        const made = await api.create({ ...done.draft, name: done.draft.name.trim() });
        setFresh(made.id);
        hub.toast(kw('catAddedToast', { name: made.name }));
      } else {
        const editing = of.category;
        const changed = changedFields(fieldsOf(editing), done.draft);
        if (Object.keys(changed).length > 0) await api.update(editing.id, changed);
        if (JSON.stringify(done.suggested) !== JSON.stringify(editing.suggestedAttributeIds))
          await api.suggest(editing.id, done.suggested);
        const kept = chartOfCategory(editing);
        const before = chartBody(kept, hasChart(kept));
        const next = chartBody(done.chart, done.charted);
        if (JSON.stringify(next) !== JSON.stringify(before)) await api.chart(editing.id, next);
      }
      setSheet(null);
      read.reload();
    });
  }

  function seed(names: readonly string[]): void {
    void run('seed', async () => {
      for (const body of seedBodies(names)) await api.create(body);
      hub.toast(kw('catSeededToast', { n: names.length }));
      read.reload();
    });
  }

  /** A row's own change (ফিরিয়ে আনুন, a set's ডিলিট): its spinner on the row, a failure in the toast. */
  function quick(mark: string, change: () => Promise<unknown>, after: () => void): void {
    setBusy(mark);
    change()
      .then(after)
      .catch((error: unknown) => {
        hub.toast(failureOf(error).text);
      })
      .finally(() => {
        setBusy(null);
      });
  }

  const attribute = attributes.data?.find((each) => each.id === openAttr) ?? null;
  const attributeChange = (
    mark: string,
    change: () => Promise<unknown>,
    after?: () => void,
  ): void => {
    void run(mark, async () => {
      await change();
      attributes.reload();
      after?.();
    });
  };
  const preset = defaults.data?.presetKey ?? null;
  const suggested =
    manage && preset && (defaults.data?.suggestedCategories.length ?? 0) > 0
      ? {
          type: typeName(presets.data ?? [], preset, language),
          names: defaults.data?.suggestedCategories ?? [],
        }
      : null;
  const shownFailure =
    tab === 'categories' ? read.error : tab === 'attributes' ? attributes.error : sets.error;
  const shownData =
    tab === 'categories' ? list : tab === 'attributes' ? attributes.data : sets.data;

  return (
    <CategoriesBody
      tab={tab}
      onTab={setTab}
      categories={list}
      unfiled={unfiled.data ?? 0}
      presets={presets.data ?? []}
      language={language}
      attributes={attributes.data}
      sets={sets.data}
      failure={shownFailure && !shownData ? failureOf(shownFailure) : null}
      onRetry={() => {
        reloadAll();
        attributes.reload();
        sets.reload();
      }}
      manage={manage}
      fresh={fresh}
      moveFailed={moveFailed}
      suggested={suggested}
      seeding={busy === 'seed'}
      onSeed={() => {
        if (suggested) seed(suggested.names);
      }}
      query={query}
      onQuery={setQuery}
      busyId={busy}
      onAdd={() => {
        setFailure(null);
        if (tab === 'categories') setSheet({ kind: 'new', parentId: null });
        else setMaking(tab === 'attributes' ? 'attribute' : 'set');
      }}
      onOpenCategory={(category) => {
        setFailure(null);
        setSheet({ kind: 'edit', category });
      }}
      onVisible={setVisible}
      onMenu={setMenuFor}
      onOpenAttribute={(each) => {
        setFailure(null);
        setOpenAttr(each.id);
      }}
      onBringBack={(each) => {
        quick(each.id, () => api.updateAttribute(each.id, { retired: false }), attributes.reload);
      }}
      onDeleteSet={setDropping}
      over={
        <>
          {sheet ? (
            <CategorySheet
              open
              of={sheet}
              categories={all}
              attributes={attributes.data ?? []}
              presets={presets.data ?? []}
              language={language}
              busy={busy === 'category'}
              failure={busy === null ? failure : null}
              pick={pickPicture}
              upload={uploader('category_image')}
              onSave={(done) => {
                save(sheet, done);
              }}
              onDelete={(category) => {
                setSheet(null);
                setFailure(null);
                setDeleting(category);
              }}
              onClose={() => {
                setSheet(null);
              }}
            />
          ) : null}
          <MenuSheet
            category={menuFor}
            categories={all}
            onAction={(action) => {
              if (menuFor) act(menuFor, action);
            }}
            onClose={() => {
              setMenuFor(null);
            }}
          />
          <MoveToSheet
            category={moving}
            categories={all}
            busy={busy === 'move'}
            onMove={(category, parentId, position) => {
              const place = placeAt(all, category.id, parentId, position);
              const now = placeOf(all, category.id);
              if (now.parentId === place.parentId && now.afterId === place.afterId) setMoving(null);
              else moveTo(category, place);
            }}
            onClose={() => {
              setMoving(null);
            }}
          />
          <Dialog
            open={dropping !== null}
            onClose={() => {
              setDropping(null);
            }}
            title={kw('setDeleteT', { name: dropping?.name ?? '' })}
            buttons={
              <>
                <Btn
                  tone="danger"
                  label={kw('deleteBtn')}
                  busy={dropping !== null && busy === dropping.id}
                  onPress={() => {
                    const gone = dropping;
                    if (!gone) return;
                    quick(
                      gone.id,
                      () => api.deleteOptionSet(gone.id),
                      () => {
                        setDropping(null);
                        sets.reload();
                      },
                    );
                  }}
                />
                <Btn
                  tone="text"
                  label={kw('cancel')}
                  onPress={() => {
                    setDropping(null);
                  }}
                />
              </>
            }
          >
            <DialogText>{kw('setDeleteP')}</DialogText>
          </Dialog>
          <DeleteDialog
            category={deleting}
            subCount={deleting ? subCount(all, deleting.id) : 0}
            busy={busy === 'delete'}
            failure={failure}
            onDelete={() => {
              const gone = deleting;
              if (!gone) return;
              void run('delete', async () => {
                await api.remove(gone.id, gone.productCount > 0);
                setDeleting(null);
                hub.toast(deletedText(gone));
                reloadAll();
              });
            }}
            onClose={() => {
              setDeleting(null);
              setFailure(null);
            }}
          />
          <AttributeSheet
            attribute={attribute}
            readOnly={!manage}
            busy={
              busy === 'attr-save'
                ? 'save'
                : busy === 'attr-retire'
                  ? 'retire'
                  : busy === 'attr-add'
                    ? 'add'
                    : busy === 'attr-option'
                      ? 'option'
                      : null
            }
            failure={busy === null ? failure : null}
            pick={pickPicture}
            upload={uploader('swatch_image')}
            onSave={(name) => {
              if (!attribute) return;
              attributeChange(
                'attr-save',
                () => api.updateAttribute(attribute.id, { name }),
                () => {
                  setOpenAttr(null);
                },
              );
            }}
            onRetire={() => {
              if (!attribute) return;
              attributeChange(
                'attr-retire',
                () => api.updateAttribute(attribute.id, { retired: true }),
                () => {
                  setOpenAttr(null);
                },
              );
            }}
            onAdd={(value, done) => {
              if (!attribute) return;
              attributeChange('attr-add', () => api.addOptions(attribute.id, [value]), done);
            }}
            onOption={(option: AttributeOption, change, done) => {
              if (!attribute) return;
              if (Object.keys(change).length === 0) {
                done();
                return;
              }
              attributeChange(
                'attr-option',
                () => api.updateOption(attribute.id, option.id, change),
                done,
              );
            }}
            onClose={() => {
              setOpenAttr(null);
              setFailure(null);
            }}
          />
          <NewAttributeSheet
            open={making === 'attribute'}
            busy={busy === 'attr-new'}
            failure={busy === null ? failure : null}
            onCreate={(draft) => {
              attributeChange(
                'attr-new',
                () => api.createAttribute(draft),
                () => {
                  setMaking(null);
                },
              );
            }}
            onClose={() => {
              setMaking(null);
              setFailure(null);
            }}
          />
          <NewSetSheet
            open={making === 'set'}
            busy={busy === 'set-new'}
            failure={busy === null ? failure : null}
            onSave={(body) => {
              void run('set-new', async () => {
                await api.saveOptionSet(body);
                sets.reload();
                setMaking(null);
              });
            }}
            onClose={() => {
              setMaking(null);
              setFailure(null);
            }}
          />
        </>
      }
    />
  );
}

/** F-29 as drawn, from what the screen holds (the preview build draws it with the sketch's values). */
export function CategoriesBody(props: {
  tab: CategoriesTab;
  onTab: (tab: CategoriesTab) => void;
  categories: readonly Category[] | null;
  unfiled: number;
  presets: readonly ShopPreset[];
  language: 'bn' | 'en';
  attributes: readonly Attribute[] | null;
  sets: readonly OptionSet[] | null;
  failure: Failure | null;
  onRetry: () => void;
  manage: boolean;
  fresh: string | null;
  moveFailed: boolean;
  suggested: { type: string; names: string[] } | null;
  seeding: boolean;
  onSeed: () => void;
  query: string;
  onQuery: (text: string) => void;
  busyId: string | null;
  onAdd: () => void;
  onOpenCategory: (category: Category) => void;
  onVisible: (category: Category, visible: boolean) => void;
  onMenu: (category: Category) => void;
  onOpenAttribute: (attribute: Attribute) => void;
  onBringBack: (attribute: Attribute) => void;
  onDeleteSet: (set: OptionSet) => void;
  over?: React.ReactNode;
}): React.JSX.Element {
  const tabs: { key: CategoriesTab; label: string }[] = [
    { key: 'categories', label: kw('tabCategories') },
    { key: 'attributes', label: kw('tabAttributes') },
    { key: 'option-sets', label: kw('tabSets') },
  ];
  const addLabel =
    props.tab === 'categories'
      ? kw('addCategory')
      : props.tab === 'attributes'
        ? kw('newAttr')
        : kw('newSet');
  const data =
    props.tab === 'categories'
      ? props.categories
      : props.tab === 'attributes'
        ? props.attributes
        : props.sets;
  const none = props.categories !== null && props.categories.length === 0;

  let body: React.ReactNode;
  if (props.failure) {
    body = <LoadFailed title={kw('loadFailed')} failure={props.failure} onRetry={props.onRetry} />;
  } else if (data === null) {
    body = <SkeletonRows rows={4} />;
  } else if (props.tab === 'attributes') {
    body = (
      <AttributesTab
        attributes={props.attributes ?? []}
        query={props.query}
        manage={props.manage}
        busyId={props.busyId}
        onQuery={props.onQuery}
        onOpen={props.onOpenAttribute}
        onBringBack={props.onBringBack}
      />
    );
  } else if (props.tab === 'option-sets') {
    body = (
      <SetsTab
        sets={props.sets ?? []}
        manage={props.manage}
        busyId={props.busyId}
        onDelete={props.onDeleteSet}
      />
    );
  } else if (none) {
    body = (
      <View>
        <View style={styles.empty}>
          <View style={styles.emptyCircle}>
            <Icon name="layers" size={44} color={color.onSecondaryContainer} />
          </View>
          <T size={14.5} color={color.onSurfaceVariant} line={1.5} style={styles.emptyText}>
            {kw('catEmpty')}
          </T>
        </View>
        {props.suggested ? (
          <Card style={styles.suggested}>
            <T size={17} weight={600}>
              {kw('catSuggestedT', {
                type:
                  props.language === 'bn'
                    ? props.suggested.type
                    : props.suggested.type.toLowerCase(),
              })}
            </T>
            <View style={styles.chips}>
              {props.suggested.names.map((name) => (
                <View key={name} style={styles.nameChip}>
                  <T size={13.5} weight={500} color={color.onSurfaceVariant} clip>
                    {name}
                  </T>
                </View>
              ))}
            </View>
            <Btn
              small
              label={kw('catSuggestedAdd', { n: props.suggested.names.length })}
              busy={props.seeding}
              onPress={props.onSeed}
              style={{ alignSelf: 'flex-start' }}
            />
            <T size={13} color={color.onSurfaceVariant} style={{ marginTop: 10 }}>
              {kw('catSuggestedNote')}
            </T>
          </Card>
        ) : null}
      </View>
    );
  } else {
    body = (
      <View>
        {treeOrder(props.categories ?? []).map(({ category, depth }) => (
          <CategoryRow
            key={category.id}
            category={category}
            depth={depth}
            behaves={
              category.behavesLike
                ? typeName(props.presets, category.behavesLike, props.language)
                : null
            }
            fresh={props.fresh === category.id}
            manage={props.manage}
            onOpen={() => {
              props.onOpenCategory(category);
            }}
            onVisible={(visible) => {
              props.onVisible(category, visible);
            }}
            onMenu={() => {
              props.onMenu(category);
            }}
          />
        ))}
        <UncategorizedRow count={props.unfiled} />
        <T size={12.5} color={color.onSurfaceVariant} style={styles.note}>
          {`${kw('catSwitchNote')} ${kw('catTreeNote')}`}
        </T>
      </View>
    );
  }

  return (
    <Page
      title={kw('title')}
      fab={props.manage ? <EFab label={addLabel} onPress={props.onAdd} /> : undefined}
      over={props.over}
    >
      <Segs
        items={tabs}
        on={props.tab}
        onPick={(key) => {
          props.onTab(key as CategoriesTab);
        }}
      />
      {props.moveFailed && props.tab === 'categories' ? (
        <Note kind="err" icon="warn">
          {kw('moveFailed')}
        </Note>
      ) : null}
      {body}
    </Page>
  );
}

const styles = StyleSheet.create({
  note: { paddingHorizontal: 20, paddingVertical: 8 },
  empty: { alignItems: 'center', paddingTop: 32, paddingHorizontal: 32, paddingBottom: 16 },
  emptyCircle: {
    width: 96,
    height: 96,
    borderRadius: 48,
    backgroundColor: color.secondaryContainer,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyText: { marginTop: 14, textAlign: 'center' },
  suggested: { padding: 16 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginVertical: 10 },
  nameChip: {
    height: 32,
    paddingHorizontal: 12,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: color.outlineVariant,
    justifyContent: 'center',
  },
});

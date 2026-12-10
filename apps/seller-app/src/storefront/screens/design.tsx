import { MaterialIcons } from '@expo/vector-icons';
import { useNavigation, type NavigationProp } from '@react-navigation/native';
import type { StorefrontDesign, StorefrontSection } from '@lytronix/validators/storefront';
import { StorefrontSectionKind } from '@lytronix/validators/storefront';
import { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { shopHost } from '../../catalogue/rules';
import { Dialog, DialogButton, Switch } from '../../catalogue/ui';
import { SITE_URL } from '../../config';
import { failureOf, useHub, useLoad, type RootParams } from '../../hub/hub-context';
import { goTo } from '../../hub/go';
import { routeOf } from '../../hub/links';
import { allows } from '../../hub/rules';
import { ErrorNote, LoadFailed } from '../../hub/ui/failure';
import { Btn, Icon, Note, Sheet, SkeletonRows, T } from '../../hub/ui/kit';
import { currentLanguage } from '../../i18n';
import { Lead, Page, SetRow, SwitchRow } from '../../settings/kit';
import { DragList } from '../../ui/drag-list';
import { HANG, color } from '../../ui/theme';
import { usePreviewToken, useDraftDesign } from '../draft';
import type { StorefrontCards, StorefrontEditor } from '../model';
import {
  ADDABLE,
  addSection,
  canAddSection,
  changesOf,
  fillsItself,
  moved,
  newSection,
  putSection,
  removeSection,
  sectionName,
  sectionRows,
  sectionSummary,
  toggleSection,
  wordsText,
  type AddableKind,
  type DesignChange,
  type SectionRow,
} from '../rules';
import { SectionGlyph, ShopPreview, previewUrl } from '../ui';
import { sw } from '../words';
import { SectionEditor, type EditorTarget } from './section';

type Nav = NavigationProp<RootParams>;

/** A random section ID, as the web's crypto.randomUUID (a v4 GUID the server's schema takes). */
export function newId(): string {
  const hex = (n: number): string =>
    Array.from({ length: n }, () => Math.floor(Math.random() * 16).toString(16)).join('');
  return `${hex(8)}-${hex(4)}-4${hex(3)}-${(8 + Math.floor(Math.random() * 4)).toString(16)}${hex(3)}-${hex(12)}`;
}

type Asking = { kind: 'back' } | { kind: 'discard' } | { kind: 'remove'; id: string } | null;

/**
 * F-24, F-25, F-27: the storefront's design (the web's settings/storefront/design, SB-7…SB-13). The logo and icon on
 * top, then the home page's sections as shoppers see them: pressed and dragged to a new place, switched off (keeping
 * what they hold) or opened to edit (F-25); "সব প্রোডাক্ট" stays after the last row of products. সেকশন যোগ করুন adds
 * one. Each change saves to the server's draft; প্রিভিউ shows the draft, and প্রকাশ করুন says what changes before
 * shoppers see it (F-27). Under the list: the cards' switch and their order (G-37), the draft dropped, or the design
 * before the live one back.
 */
export function DesignScreen(): React.JSX.Element {
  const hub = useHub();
  const read = useLoad(() => hub.storefront.editor(), []);
  if (!read.data) {
    return (
      <Page title={sw('sDesign')}>
        {read.error ? (
          <LoadFailed
            title={sw('loadFailed')}
            failure={failureOf(read.error)}
            onRetry={read.reload}
          />
        ) : (
          <SkeletonRows rows={6} />
        )}
      </Page>
    );
  }
  return <Design first={read.data} />;
}

function Design(props: { first: StorefrontEditor }): React.JSX.Element {
  const hub = useHub();
  const navigation = useNavigation<Nav>();
  const draft = useDraftDesign(hub.storefront, props.first);
  const settings = useLoad(() => hub.storefront.settings(), []);
  const offers = useLoad(() => hub.offers.list(), []);
  const cards = useLoad(() => hub.storefront.cards(), []);
  const [cardsNow, setCardsNow] = useState<StorefrontCards | null>(null);
  const [sheet, setSheet] = useState<'add' | 'publish' | 'all' | null>(null);
  const [target, setTarget] = useState<EditorTarget | null>(null);
  const [asking, setAsking] = useState<Asking>(null);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<ReturnType<typeof failureOf> | null>(null);
  const [previewing, setPreviewing] = useState(false);
  const token = usePreviewToken(hub.storefront, previewing);
  const { design, editor } = draft;
  const manage = allows(hub.viewer, 'settings:manage');
  const offerNames = useMemo(
    () => new Map((offers.data ?? []).map((each) => [each.id, each.name] as const)),
    [offers.data],
  );
  const changes = useMemo(
    () => changesOf(editor.live, design, currentLanguage()),
    [editor.live, design],
  );

  const run = (work: () => Promise<StorefrontEditor>, done: () => void): void => {
    setBusy(true);
    setFailure(null);
    work()
      .then((answer) => {
        draft.take(answer);
        done();
      })
      .catch((error: unknown) => {
        setFailure(failureOf(error));
      })
      .finally(() => {
        setBusy(false);
        setAsking(null);
        setSheet(null);
      });
  };

  const add = (kind: AddableKind): void => {
    setSheet(null);
    if (!fillsItself(kind)) {
      setTarget({ mode: 'new', kind, id: newId() });
      return;
    }
    const added = newSection(kind, newId());
    draft.change(addSection(design, added));
    hub.toast(
      sw(added.kind === StorefrontSectionKind.Announcement ? 'sdAddedTop' : 'sdAddedEnd', {
        name: wordsText(sectionName(added)),
      }),
    );
  };

  const remove = (id: string): void => {
    const gone = design.sections.find((each) => each.id === id);
    draft.change(removeSection(design, id));
    setAsking(null);
    setTarget(null);
    if (gone) hub.toast(sw('sdRemoved', { name: wordsText(sectionName(gone)) }));
  };

  const removing =
    asking?.kind === 'remove' ? design.sections.find((each) => each.id === asking.id) : undefined;
  const shownCards = cardsNow ?? cards.data;
  const off = busy || !manage;

  return (
    <DesignBody
      design={design}
      editor={editor}
      shopName={hub.me?.tenant?.shopName ?? ''}
      offers={offerNames}
      changes={changes}
      hasDraft={editor.hasDraft || draft.saving}
      saving={draft.saving}
      disabled={off}
      storeOff={settings.data?.storefrontEnabled === false}
      failure={failure ?? (draft.error ? failureOf(draft.error) : null)}
      cards={shownCards}
      onLogo={() => {
        goTo(navigation, routeOf(hub.slug, `/${hub.slug}/settings/storefront/design/brand`));
      }}
      onMove={(next) => {
        draft.change(next);
      }}
      onToggle={(id) => {
        draft.change(toggleSection(design, id));
      }}
      onOpen={(section) => {
        setTarget({ mode: 'edit', section });
      }}
      onAll={() => {
        setSheet('all');
      }}
      onAdd={() => {
        setSheet('add');
      }}
      onDesignCards={(on) => {
        hub.storefront
          .designCards(on)
          .then((answer) => {
            setCardsNow(answer);
            hub.toast(sw(on ? 'plSwitchedOn' : 'plSwitchedOff'));
          })
          .catch((error: unknown) => {
            hub.toast(failureOf(error).text);
          });
      }}
      onProductOrder={() => {
        navigation.navigate('StorefrontProductOrder');
      }}
      onDiscard={() => {
        setAsking({ kind: 'discard' });
      }}
      onBack={() => {
        setAsking({ kind: 'back' });
      }}
      onPreview={() => {
        setPreviewing(true);
      }}
      onPublish={() => {
        setSheet('publish');
      }}
      over={
        <>
          <AddSheet
            open={sheet === 'add'}
            full={!canAddSection(design)}
            onAdd={add}
            onClose={() => {
              setSheet(null);
            }}
          />
          <Sheet
            open={sheet === 'all'}
            title={sw('sdAll')}
            onClose={() => {
              setSheet(null);
            }}
          >
            <View style={styles.allBody}>
              <T size={14} line={1.55}>
                {sw('sdAllWhat')}
              </T>
              <T size={14} line={1.55}>
                {sw('sdAllWhy')}
              </T>
              <T size={13} color={color.onSurfaceVariant} line={1.5}>
                {sw('sdAllHow')}
              </T>
            </View>
            <View style={styles.sheetFoot}>
              <Btn
                label={sw('sdDone')}
                onPress={() => {
                  setSheet(null);
                }}
                style={{ flex: 1 }}
              />
            </View>
          </Sheet>
          <PublishDialog
            open={sheet === 'publish'}
            changes={changes}
            busy={busy}
            onPublish={() => {
              run(
                () => hub.storefront.publish(),
                () => {
                  hub.toast(sw('sdPublished'));
                },
              );
            }}
            onClose={() => {
              setSheet(null);
            }}
          />
          {target ? (
            <SectionEditor
              key={target.mode === 'edit' ? target.section.id : target.id}
              target={target}
              design={design}
              editor={editor}
              offers={offerNames}
              onSave={(section: StorefrontSection) => {
                const there = design.sections.some((each) => each.id === section.id);
                draft.change(putSection(design, section));
                setTarget(null);
                const name = wordsText(sectionName(section));
                hub.toast(there ? sw('ssSaved', { name }) : sw('sdAddedEnd', { name }));
              }}
              onRemove={(id) => {
                setAsking({ kind: 'remove', id });
              }}
              onClose={() => {
                setTarget(null);
              }}
            />
          ) : null}
          <Dialog
            open={asking?.kind === 'back'}
            title={sw('sdBackTitle')}
            body={sw(editor.hasDraft ? 'sdBackBodyDraft' : 'sdBackBody')}
            onClose={() => {
              setAsking(null);
            }}
          >
            <DialogButton
              label={sw('sdBackGo')}
              tone="filled"
              busy={busy}
              onPress={() => {
                run(
                  () => hub.storefront.back(),
                  () => {
                    hub.toast(sw('sdWentBack'));
                  },
                );
              }}
            />
            <DialogButton
              label={sw('cancel')}
              tone="text"
              onPress={() => {
                setAsking(null);
              }}
            />
          </Dialog>
          <Dialog
            open={asking?.kind === 'discard'}
            title={sw('sdDiscardTitle')}
            body={sw('sdDiscardBody')}
            onClose={() => {
              setAsking(null);
            }}
          >
            <DialogButton
              label={sw('sdDiscardGo')}
              tone="danger"
              busy={busy}
              onPress={() => {
                run(
                  () => hub.storefront.discardDraft(),
                  () => {
                    hub.toast(sw('sdDiscarded'));
                  },
                );
              }}
            />
            <DialogButton
              label={sw('cancel')}
              tone="text"
              onPress={() => {
                setAsking(null);
              }}
            />
          </Dialog>
          <Dialog
            open={removing !== undefined}
            title={removing ? sw('sdRemoveTitle', { name: wordsText(sectionName(removing)) }) : ''}
            body={sw('sdRemoveBody')}
            onClose={() => {
              setAsking(null);
            }}
          >
            <DialogButton
              label={sw('sdRemove')}
              tone="danger"
              onPress={() => {
                if (removing) remove(removing.id);
              }}
            />
            <DialogButton
              label={sw('cancel')}
              tone="text"
              onPress={() => {
                setAsking(null);
              }}
            />
          </Dialog>
          <ShopPreview
            open={previewing}
            url={token ? previewUrl(shopHost(hub.slug, null, SITE_URL), token, draft.saved) : null}
            onClose={() => {
              setPreviewing(false);
            }}
          />
        </>
      }
    />
  );
}

/** F-24 as drawn (the preview build draws it with the sketch's sections, and F-25 and F-27 over it). */
export function DesignBody(props: {
  design: StorefrontDesign;
  editor: Pick<StorefrontEditor, 'categories' | 'broken' | 'hasDraft' | 'canGoBack'>;
  shopName: string;
  offers: ReadonlyMap<string, string>;
  changes: readonly DesignChange[];
  hasDraft: boolean;
  saving: boolean;
  disabled: boolean;
  storeOff: boolean;
  failure: ReturnType<typeof failureOf> | null;
  cards: StorefrontCards | null;
  onLogo: () => void;
  onMove: (next: StorefrontDesign) => void;
  onToggle: (id: string) => void;
  onOpen: (section: StorefrontSection) => void;
  onAll: () => void;
  onAdd: () => void;
  onDesignCards: (on: boolean) => void;
  onProductOrder: () => void;
  onDiscard: () => void;
  onBack: () => void;
  onPreview: () => void;
  onPublish: () => void;
  over?: React.ReactNode;
}): React.JSX.Element {
  const insets = useSafeAreaInsets();
  const [holding, setHolding] = useState(false);
  const rows = sectionRows(props.design);
  const keyOf = (row: SectionRow): string => (row.kind === 'all' ? 'all' : row.section.id);
  return (
    <Page
      title={sw('sDesign')}
      {...(props.hasDraft && props.changes.length > 0
        ? { sub: sw('sdDraftChip', { count: props.changes.length }) }
        : {})}
      over={props.over}
      bare
      foot={
        <>
          <Btn
            tone="outline"
            label={sw('sdPreview')}
            onPress={props.onPreview}
            style={{ flex: 1 }}
          />
          <Btn
            label={sw('sdPublish')}
            disabled={!props.editor.hasDraft || props.saving || props.disabled}
            onPress={props.onPublish}
            style={{ flex: 1.3 }}
          />
        </>
      }
    >
      <ScrollView
        scrollEnabled={!holding}
        contentContainerStyle={{ paddingBottom: 96 + insets.bottom }}
      >
        <Lead size={13}>{sw('sdSectionsSub')}</Lead>
        {props.storeOff ? <Note kind="info">{sw('sdStoreOff')}</Note> : null}
        <ErrorNote failure={props.failure} />
        <SetRow
          icon="image"
          title={sw('sLogoIcon')}
          sub={`${props.shopName} · ${sw('sdEveryPlan')}`}
          onPress={props.onLogo}
        />
        <DragList
          items={rows}
          keyOf={keyOf}
          canLift={(item) => item.kind === 'section'}
          disabled={props.disabled}
          onHolding={setHolding}
          onMove={(from, to) => {
            const order = moved(rows, from, to).flatMap((row) =>
              row.kind === 'section' ? [row.section] : [],
            );
            props.onMove({ ...props.design, sections: order });
          }}
          render={(row, _at, lifted) =>
            row.kind === 'all' ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={sw('sdOpen', { name: sw('sdAll') })}
                onPress={props.onAll}
                style={styles.row}
              >
                <View style={styles.handle} />
                <View style={styles.tx}>
                  <T size={15} weight={500} line={1.35}>
                    {sw('sdAll')}
                  </T>
                  <T size={13} color={color.onSurfaceVariant} line={1.4}>
                    {sw('sdAllSum')}
                  </T>
                </View>
                <View style={styles.lock} accessibilityLabel={sw('sdAllLocked')}>
                  {/* The sketch's filled lock (the kit's lock is the outline). */}
                  <MaterialIcons name="lock" size={16} color={color.onSurfaceVariant} />
                </View>
              </Pressable>
            ) : (
              <SectionRowView
                section={row.section}
                line={
                  props.editor.broken.includes(row.section.id)
                    ? sw('sdBroken')
                    : wordsText(
                        sectionSummary(row.section, {
                          design: props.design,
                          categories: props.editor.categories,
                          offers: props.offers,
                        }),
                      )
                }
                warn={props.editor.broken.includes(row.section.id)}
                lifted={lifted}
                disabled={props.disabled}
                onOpen={() => {
                  props.onOpen(row.section);
                }}
                onToggle={() => {
                  props.onToggle(row.section.id);
                }}
              />
            )
          }
        />
        <View style={styles.add}>
          <Btn
            small
            tone="outline"
            icon="add"
            label={`${sw('sdAdd')}${HANG}`}
            disabled={props.disabled}
            onPress={props.onAdd}
          />
        </View>
        {props.cards ? (
          <View style={styles.cards}>
            <T size={13} weight={700} color={color.onSurfaceVariant} style={styles.group}>
              {sw('plCardsTitle')}
            </T>
            <SwitchRow
              title={sw('plSwitch')}
              sub={sw('plSwitchLine')}
              on={props.cards.designCards}
              disabled={props.disabled}
              onChange={props.onDesignCards}
            />
            <SetRow
              icon="reorder"
              title={sw('plOpen')}
              sub={sw('plOpenLine')}
              onPress={props.onProductOrder}
            />
            <Lead size={12.5}>{sw('plLive')}</Lead>
          </View>
        ) : null}
        {props.editor.hasDraft || props.editor.canGoBack ? (
          <View style={styles.links}>
            {props.editor.hasDraft ? (
              <Btn
                tone="text"
                label={`${sw('sdDiscard')}${HANG}`}
                disabled={props.disabled}
                onPress={props.onDiscard}
              />
            ) : null}
            {props.editor.canGoBack ? (
              <Btn
                tone="text"
                label={`${sw('sdBack')}${HANG}`}
                disabled={props.disabled}
                onPress={props.onBack}
              />
            ) : null}
          </View>
        ) : null}
      </ScrollView>
    </Page>
  );
}

/** A section's row (the sketch's F-24): the handle, its name and line, and its switch; a tap opens it (F-25). */
function SectionRowView(props: {
  section: StorefrontSection;
  line: string;
  warn: boolean;
  lifted: boolean;
  disabled: boolean;
  onOpen: () => void;
  onToggle: () => void;
}): React.JSX.Element {
  const name = wordsText(sectionName(props.section));
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={sw('sdOpen', { name })}
      onPress={props.onOpen}
      disabled={props.lifted}
      style={[styles.row, props.lifted ? styles.lifted : null]}
    >
      {/* The sketch's 18dp "⋮⋮", its dots at the row's edge: Material's mark keeps 4dp empty on its left (the polish). */}
      <View style={styles.handleBox}>
        <View style={{ marginLeft: -4 }}>
          <Icon name="drag-indicator" size={20} color={color.outline} />
        </View>
      </View>
      <View style={styles.tx}>
        <T
          size={15}
          weight={500}
          line={1.35}
          {...(props.section.visible ? {} : { color: color.onSurfaceVariant })}
        >
          {name}
        </T>
        <T size={13} color={props.warn ? '#8a5a00' : color.onSurfaceVariant} line={1.4}>
          {props.line}
        </T>
      </View>
      <Switch
        on={props.section.visible}
        label={sw('sdShow', { name })}
        onChange={() => {
          if (!props.disabled) props.onToggle();
        }}
      />
    </Pressable>
  );
}

/** SB-9: সেকশন যোগ করুন -- each kind with its line, none past twelve. */
function AddSheet(props: {
  open: boolean;
  full: boolean;
  onAdd: (kind: AddableKind) => void;
  onClose: () => void;
}): React.JSX.Element {
  return (
    <Sheet open={props.open} title={sw('sdAdd')} onClose={props.onClose} scroll>
      {props.full ? <Note kind="calm">{sw('sdFull')}</Note> : null}
      {ADDABLE.map((kind) => (
        <Pressable
          key={kind.kind}
          accessibilityRole="button"
          disabled={props.full}
          onPress={() => {
            props.onAdd(kind.kind);
          }}
          style={[styles.kind, props.full ? { opacity: 0.45 } : null]}
        >
          <View style={styles.kindIcon}>
            <SectionGlyph icon={kind.icon} size={22} />
          </View>
          <View style={styles.tx}>
            <T size={14.5} weight={700}>
              {sw(kind.name)}
            </T>
            <T size={12.5} color={color.onSurfaceVariant} line={1.4}>
              {sw(kind.line)}
            </T>
          </View>
          <T size={22} weight={600} color={color.primary}>
            +
          </T>
        </Pressable>
      ))}
      <Lead size={12.5}>{sw('sdAddLater')}</Lead>
    </Sheet>
  );
}

/**
 * F-27 (SB-12): প্রকাশ করবেন? -- what changes against what shoppers see now, then প্রকাশ করুন, an explicit tap; shoppers
 * see it within a minute, and the design before it can come back.
 */
export function PublishDialog(props: {
  open: boolean;
  changes: readonly DesignChange[];
  busy: boolean;
  onPublish: () => void;
  onClose: () => void;
}): React.JSX.Element {
  return (
    <Dialog
      open={props.open}
      title={sw('sdPublishTitle')}
      body={sw('sdPublishNote')}
      onClose={props.onClose}
    >
      {props.changes.length === 0 ? (
        <T size={14} color={color.onSurfaceVariant} style={{ paddingBottom: 8 }}>
          {sw('sdNoChanges')}
        </T>
      ) : (
        <View style={styles.changes}>
          {props.changes.slice(0, 6).map((change, at) => (
            <View key={at} style={styles.change}>
              <SectionGlyph icon={change.icon} size={18} />
              <T size={13.5} line={1.4} style={{ flex: 1 }}>
                {wordsText(change.words)}
              </T>
            </View>
          ))}
        </View>
      )}
      <DialogButton
        label={sw('sdPublish')}
        tone="filled"
        busy={props.busy}
        onPress={props.onPublish}
      />
      <DialogButton label={sw('cancel')} tone="text" onPress={props.onClose} />
    </Dialog>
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
    backgroundColor: color.surface,
  },
  lifted: { borderRadius: 12, marginHorizontal: 8, paddingHorizontal: 8, elevation: 8 },
  handle: { width: 18 },
  handleBox: { width: 18 },
  tx: { flex: 1, minWidth: 0 },
  lock: {
    width: 30,
    height: 30,
    borderRadius: 8,
    backgroundColor: color.surfaceLow,
    alignItems: 'center',
    justifyContent: 'center',
  },
  add: { flexDirection: 'row', paddingVertical: 8, paddingHorizontal: 16 },
  cards: { paddingTop: 8 },
  group: { paddingTop: 14, paddingHorizontal: 20, paddingBottom: 4 },
  links: { flexDirection: 'row', flexWrap: 'wrap', gap: 4, paddingHorizontal: 8, paddingTop: 8 },
  allBody: { paddingHorizontal: 20, gap: 10 },
  sheetFoot: { flexDirection: 'row', paddingHorizontal: 16, paddingTop: 16 },
  kind: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 11,
    paddingHorizontal: 20,
  },
  kindIcon: {
    width: 42,
    height: 42,
    borderRadius: 12,
    backgroundColor: color.secondaryContainer,
    alignItems: 'center',
    justifyContent: 'center',
  },
  changes: { gap: 8, paddingBottom: 10 },
  change: { flexDirection: 'row', gap: 10, alignItems: 'center' },
});

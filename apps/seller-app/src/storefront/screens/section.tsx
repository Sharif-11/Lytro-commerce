import { STOREFRONT_THEMES } from '@lytronix/validators/common';
import {
  AnnouncementItemKind,
  BANNER_LAYOUTS,
  BannerLayout,
  CategoryTileStyle,
  HeroDesign,
  ProductRowLayout,
  ProductRowSource,
  STOREFRONT_ABOUT_MAX,
  STOREFRONT_ANNOUNCEMENT_ITEMS_MAX,
  STOREFRONT_ANNOUNCEMENT_LINE_MAX,
  STOREFRONT_BUTTON_MAX,
  STOREFRONT_DESCRIPTION_MAX,
  STOREFRONT_HERO_SLIDES_MAX,
  STOREFRONT_KICKER_MAX,
  STOREFRONT_OFFER_BANNERS_MAX,
  STOREFRONT_PERSON_MAX,
  STOREFRONT_PICKED_PRODUCTS_MAX,
  STOREFRONT_PLACE_MAX,
  STOREFRONT_PHOTO_MIN_WIDTH,
  STOREFRONT_QUOTE_MAX,
  STOREFRONT_ROW_COUNTS,
  STOREFRONT_TESTIMONIALS_MAX,
  STOREFRONT_TITLE_MAX,
  StorefrontFill,
  StorefrontLinkKind,
  StorefrontSectionKind,
  bannerLayoutFor,
  storefrontPhotoFits,
  type HeroSource,
  type StorefrontCollection,
  type StorefrontDesign,
  type StorefrontLink,
  type StorefrontPhoto,
  type StorefrontSection,
} from '@lytronix/validators/storefront';
import * as ImagePicker from 'expo-image-picker';
import { useEffect, useMemo, useState } from 'react';
import {
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
  type LayoutChangeEvent,
} from 'react-native';

/** How tall a section's fields may stand before they scroll under the sheet's foot. */
const SHEET_BODY_MAX = 430;
import { Switch } from '../../catalogue/ui';
import { failureOf, useHub } from '../../hub/hub-context';
import { Segments } from '../../hub/ui/dialog';
import { Field } from '../../hub/ui/field';
import { Btn, Choice, Icon, Note, Sheet, T, Thumb } from '../../hub/ui/kit';
import { currentLanguage } from '../../i18n';
import { HANG, color } from '../../ui/theme';
import type { DesignTarget, ImageView, StorefrontEditor } from '../model';
import { TILE_WORDS, sectionName, wordsText, type WrittenKind } from '../rules';
import {
  HEADLINE_MAX,
  collectionLine,
  finishSection,
  itemDraftOf,
  itemLine,
  itemOf,
  itemProblems,
  linkWords,
  newItemDraft,
  quoteDraftOf,
  quoteOf,
  quoteProblems,
  sectionProblems,
  withSource,
  type ItemDraft,
  type ItemKind,
  type Names,
  type QuoteDraft,
  type SectionOf,
} from '../sections';
import { sw, type StorefrontWord } from '../words';

/** What a section's sheet opens on: a section of the design to change, or a new one that needs words or a photo. */
export type EditorTarget =
  { mode: 'edit'; section: StorefrontSection } | { mode: 'new'; kind: WrittenKind; id: string };

/** Where the sheet is: the section's own fields, or one of its items, or a picker for one. */
type Step =
  | { kind: 'main' }
  | { kind: 'item'; at: number | null; draft: ItemDraft; tried: boolean }
  | { kind: 'quote'; at: number | null; draft: QuoteDraft; tried: boolean }
  | { kind: 'line'; at: number | null; text: string; tried: boolean }
  | { kind: 'link'; back: Extract<Step, { kind: 'item' }> }
  | { kind: 'collection'; at: number; to: 'tiles' | 'collections' }
  | { kind: 'category' }
  | { kind: 'offer' }
  | { kind: 'products' };

/** A new written section, as its sheet starts it. */
function startOf(kind: WrittenKind, id: string): StorefrontSection {
  const base = { id, visible: true };
  if (kind === 'quotes')
    return {
      ...base,
      kind: StorefrontSectionKind.Testimonials,
      title: null,
      quotes: [],
    };
  if (kind === 'about')
    return { ...base, kind: StorefrontSectionKind.About, title: '', text: '', photo: null };
  return {
    ...base,
    kind: StorefrontSectionKind.WideBanner,
    banner: {
      photo: { mediaId: '', focusX: 50, focusY: 50 },
      kicker: null,
      headline: '',
      description: null,
      button: '',
      link: { kind: StorefrontLinkKind.JustIn },
    },
  };
}

/**
 * F-25: a section's sheet (the web's SectionEditor, SB-8, SB-9, SB-15, SB-16): its own fields by kind -- the hero's
 * slides or what fills it, a row's products, the categories' look, the banners, the bar's lines, the quotes, the shop's
 * story -- and an item's photo, words and button (the sketch's hero slide). হয়েছে puts it in the draft; a section can
 * be switched off here, or removed (asked first).
 */
export function SectionEditor(props: {
  target: EditorTarget;
  design: StorefrontDesign;
  editor: Pick<StorefrontEditor, 'categories' | 'products' | 'images'>;
  offers: ReadonlyMap<string, string>;
  onSave: (section: StorefrontSection) => void;
  onRemove: (id: string) => void;
  onClose: () => void;
  /** Opens on one of the hero's slides (the preview build's F-25, the sketch's slide 1). */
  openSlide?: number;
}): React.JSX.Element {
  const first =
    props.target.mode === 'edit'
      ? props.target.section
      : startOf(props.target.kind, props.target.id);
  const [section, setSection] = useState<StorefrontSection>(first);
  const wide = first.kind === StorefrontSectionKind.WideBanner;
  // A wide banner is one item: its sheet opens on the item itself.
  const [step, setStep] = useState<Step>(() => {
    if (first.kind === StorefrontSectionKind.WideBanner)
      return {
        kind: 'item',
        at: 0,
        draft:
          props.target.mode === 'edit' ? itemDraftOf(first.banner) : newItemDraft(sw('ssShop')),
        tried: false,
      };
    const slide =
      first.kind === StorefrontSectionKind.Hero && props.openSlide !== undefined
        ? first.slides[props.openSlide]
        : undefined;
    return slide && props.openSlide !== undefined
      ? { kind: 'item', at: props.openSlide, draft: itemDraftOf(slide), tried: false }
      : { kind: 'main' };
  });
  const [tried, setTried] = useState(false);
  const [images, setImages] = useState<Record<string, ImageView>>({});
  const [learned, setLearned] = useState<{
    categories: Record<string, string>;
    products: Record<string, string>;
  }>({
    categories: {},
    products: {},
  });
  const names: Names = useMemo(
    () => ({
      categories: new Map([
        ...props.editor.categories.map((each) => [each.id, each.name] as const),
        ...Object.entries(learned.categories),
      ]),
      products: new Map([
        ...props.editor.products.map((each) => [each.id, each.name] as const),
        ...Object.entries(learned.products),
      ]),
      offers: props.offers,
    }),
    [props.editor, props.offers, learned],
  );
  const imageOf = (photo: StorefrontPhoto | null): ImageView | null =>
    photo ? (images[photo.mediaId] ?? props.editor.images[photo.mediaId] ?? null) : null;
  const name = wordsText(sectionName(section));
  const problems = tried ? sectionProblems(section) : [];

  const done = (): void => {
    if (sectionProblems(section).length > 0) {
      setTried(true);
      return;
    }
    props.onSave(finishSection(section));
  };

  /** An item's হয়েছে: into its place in the section, or added; a wide banner saves the section with it. */
  const finishItem = (current: Extract<Step, { kind: 'item' }>): void => {
    const item = itemOf(current.draft);
    if (!item) {
      setStep({ ...current, tried: true });
      return;
    }
    if (section.kind === StorefrontSectionKind.WideBanner) {
      props.onSave({ ...section, banner: item });
      return;
    }
    if (section.kind === StorefrontSectionKind.Hero) {
      const slides = [...section.slides];
      if (current.at === null) slides.push(item);
      else slides[current.at] = item;
      setSection({ ...section, slides });
    }
    if (section.kind === StorefrontSectionKind.OfferBanners) {
      const banners = [...section.banners];
      if (current.at === null) banners.push(item);
      else banners[current.at] = item;
      setSection({ ...section, banners });
    }
    setStep({ kind: 'main' });
  };

  const removeItem = (at: number | null): void => {
    if (at === null) {
      setStep({ kind: 'main' });
      return;
    }
    if (section.kind === StorefrontSectionKind.Hero)
      setSection({ ...section, slides: section.slides.filter((_, index) => index !== at) });
    if (section.kind === StorefrontSectionKind.OfferBanners)
      setSection({ ...section, banners: section.banners.filter((_, index) => index !== at) });
    setStep({ kind: 'main' });
  };

  let title = name;
  let body: React.ReactNode = null;
  let foot: React.ReactNode = null;

  switch (step.kind) {
    case 'main':
      body = (
        <MainForm
          section={section}
          design={props.design}
          categories={props.editor.categories}
          names={names}
          problems={problems.map(wordsText)}
          edit={props.target.mode === 'edit'}
          onChange={setSection}
          onStep={setStep}
          imageOf={imageOf}
          onUploaded={(image) => {
            setImages((was) => ({ ...was, [image.id]: image }));
          }}
          onRemove={() => {
            props.onRemove(section.id);
          }}
        />
      );
      foot = <Btn label={sw('sdDone')} onPress={done} style={{ flex: 1 }} />;
      break;
    case 'item': {
      const kind: ItemKind = section.kind === StorefrontSectionKind.Hero ? 'slide' : 'banner';
      const count =
        section.kind === StorefrontSectionKind.Hero
          ? section.slides.length
          : section.kind === StorefrontSectionKind.OfferBanners
            ? section.banners.length
            : 0;
      const n = (step.at ?? count) + 1;
      title = wide ? name : `${name} · ${sw(kind === 'slide' ? 'ssSlideN' : 'ssBannerN', { n })}`;
      body = (
        <ItemForm
          draft={step.draft}
          kind={kind}
          tried={step.tried}
          image={imageOf(step.draft.photo)}
          leadsTo={wordsText(linkWords(step.draft.link, names))}
          onChange={(draft) => {
            setStep({ ...step, draft });
          }}
          onUploaded={(image) => {
            setImages((was) => ({ ...was, [image.id]: image }));
          }}
          onLink={() => {
            setStep({ kind: 'link', back: step });
          }}
        />
      );
      foot = (
        <>
          {wide ? (
            props.target.mode === 'edit' ? (
              <Btn
                tone="outline"
                label={sw('sdRemove')}
                onPress={() => {
                  props.onRemove(section.id);
                }}
                style={{ flex: 1 }}
              />
            ) : null
          ) : (
            <Btn
              tone="outline"
              label={sw('sdRemove')}
              onPress={() => {
                removeItem(step.at);
              }}
              style={{ flex: 1 }}
            />
          )}
          <Btn
            label={sw('sdDone')}
            onPress={() => {
              finishItem(step);
            }}
            style={{ flex: 1.3 }}
          />
        </>
      );
      break;
    }
    case 'quote': {
      title = `${name} · ${sw('ssQuoteN', { n: (step.at ?? (section.kind === StorefrontSectionKind.Testimonials ? section.quotes.length : 0)) + 1 })}`;
      const quoteProblemsNow = step.tried ? quoteProblems(step.draft) : [];
      body = (
        <View>
          <Field
            label={sw('ssName')}
            value={step.draft.name}
            max={STOREFRONT_PERSON_MAX}
            {...(quoteProblemsNow.includes('name') ? { error: sw('ssNeedName') } : {})}
            onChange={(text) => {
              setStep({ ...step, draft: { ...step.draft, name: text } });
            }}
          />
          <Field
            label={sw('ssPlace')}
            value={step.draft.place}
            max={STOREFRONT_PLACE_MAX}
            help={sw('ssPlaceHint')}
            onChange={(text) => {
              setStep({ ...step, draft: { ...step.draft, place: text } });
            }}
          />
          <Field
            label={sw('ssSaid')}
            value={step.draft.text}
            multiline
            max={STOREFRONT_QUOTE_MAX}
            {...(quoteProblemsNow.includes('text') ? { error: sw('ssNeedSaid') } : {})}
            onChange={(text) => {
              setStep({ ...step, draft: { ...step.draft, text } });
            }}
          />
        </View>
      );
      foot = (
        <>
          <Btn
            tone="outline"
            label={sw('sdRemove')}
            onPress={() => {
              if (step.at !== null && section.kind === StorefrontSectionKind.Testimonials)
                setSection({
                  ...section,
                  quotes: section.quotes.filter((_, index) => index !== step.at),
                });
              setStep({ kind: 'main' });
            }}
            style={{ flex: 1 }}
          />
          <Btn
            label={sw('sdDone')}
            onPress={() => {
              const quote = quoteOf(step.draft);
              if (!quote || section.kind !== StorefrontSectionKind.Testimonials) {
                setStep({ ...step, tried: true });
                return;
              }
              const quotes = [...section.quotes];
              if (step.at === null) quotes.push(quote);
              else quotes[step.at] = quote;
              setSection({ ...section, quotes });
              setStep({ kind: 'main' });
            }}
            style={{ flex: 1.3 }}
          />
        </>
      );
      break;
    }
    case 'line': {
      title = sw('ssLineTitle');
      body = (
        <View>
          <Field
            label={sw('ssYourLine')}
            value={step.text}
            max={STOREFRONT_ANNOUNCEMENT_LINE_MAX}
            help={sw('ssCount', { count: step.text.length, max: STOREFRONT_ANNOUNCEMENT_LINE_MAX })}
            {...(step.tried && step.text.trim() === '' ? { error: sw('ssNeedLine') } : {})}
            onChange={(text) => {
              setStep({ ...step, text });
            }}
          />
          <Note kind="calm">{sw('ssLineNote')}</Note>
        </View>
      );
      foot = (
        <>
          <Btn
            tone="outline"
            label={sw('sdRemove')}
            onPress={() => {
              if (step.at !== null && section.kind === StorefrontSectionKind.Announcement)
                setSection({
                  ...section,
                  items: section.items.filter((_, index) => index !== step.at),
                });
              setStep({ kind: 'main' });
            }}
            style={{ flex: 1 }}
          />
          <Btn
            label={sw('sdDone')}
            onPress={() => {
              if (step.text.trim() === '' || section.kind !== StorefrontSectionKind.Announcement) {
                setStep({ ...step, tried: true });
                return;
              }
              const line = { kind: AnnouncementItemKind.Own, text: step.text.trim() } as const;
              const items = [...section.items];
              if (step.at === null) items.push(line);
              else items[step.at] = line;
              setSection({ ...section, items });
              setStep({ kind: 'main' });
            }}
            style={{ flex: 1.3 }}
          />
        </>
      );
      break;
    }
    case 'link':
      title = sw('ssLeadsTo');
      body = (
        <LinkPicker
          link={step.back.draft.link}
          categories={props.editor.categories}
          offers={props.offers}
          onPick={(link, named) => {
            if (named) setLearned((was) => ({ ...was, products: { ...was.products, ...named } }));
            setStep({ ...step.back, draft: { ...step.back.draft, link } });
          }}
        />
      );
      break;
    case 'collection':
      title = sw(step.to === 'tiles' ? 'ssTileN' : 'ssBannerN', { n: step.at + 1 });
      body = (
        <CollectionPicker
          categories={props.editor.categories}
          onPick={(collection) => {
            if (section.kind === StorefrontSectionKind.Hero && step.to === 'tiles') {
              const tiles = [...section.tiles];
              tiles[step.at] = collection;
              setSection({ ...section, tiles });
            }
            if (section.kind === StorefrontSectionKind.OfferBanners) {
              const collections = [...section.collections];
              collections[step.at] = collection;
              setSection({ ...section, collections });
            }
            setStep({ kind: 'main' });
          }}
        />
      );
      break;
    case 'category':
      title = sw('ssChooseCategory');
      body = (
        <TargetList
          rows={props.editor.categories}
          empty={sw('ssNoCategories')}
          onPick={(id) => {
            if (section.kind === StorefrontSectionKind.Products)
              setSection(
                withSource(section, ProductRowSource.Category, { categoryId: id, productIds: [] }),
              );
            setStep({ kind: 'main' });
          }}
        />
      );
      break;
    case 'offer':
      title = sw('ssChooseOffer');
      body = (
        <OfferList
          onPick={(id) => {
            if (section.kind === StorefrontSectionKind.Products)
              setSection(
                withSource(section, ProductRowSource.Offer, {
                  categoryId: null,
                  productIds: [],
                  offerId: id,
                }),
              );
            setStep({ kind: 'main' });
          }}
        />
      );
      break;
    case 'products':
      title = sw('ssChooseProducts');
      body =
        section.kind === StorefrontSectionKind.Products ? (
          <ProductPicks
            chosen={section.productIds}
            names={names}
            onChange={(ids, named) => {
              setLearned((was) => ({ ...was, products: { ...was.products, ...named } }));
              setSection(
                withSource(section, ProductRowSource.Picked, { categoryId: null, productIds: ids }),
              );
            }}
          />
        ) : null;
      foot = (
        <Btn
          label={sw('sdDone')}
          onPress={() => {
            setStep({ kind: 'main' });
          }}
          style={{ flex: 1 }}
        />
      );
      break;
  }

  const back =
    step.kind === 'main' || (wide && step.kind === 'item')
      ? props.onClose
      : step.kind === 'link'
        ? () => {
            setStep(step.back);
          }
        : () => {
            setStep({ kind: 'main' });
          };

  return (
    <Sheet open onClose={back} title={title}>
      {/* The fields scroll; হয়েছে stays at the sheet's foot, as the sketch draws it. A first field's label sits above
          its box: room for it inside the scroll. */}
      <ScrollView
        keyboardShouldPersistTaps="handled"
        style={{ maxHeight: SHEET_BODY_MAX, marginTop: -10 }}
        contentContainerStyle={{ paddingTop: 10 }}
      >
        {body}
      </ScrollView>
      {foot ? <View style={styles.foot}>{foot}</View> : null}
    </Sheet>
  );
}

/** A pick of words (the sketch's `opt`), each a line under its name. */
function Options<K extends string | number>(props: {
  options: readonly { key: K; title: string; sub?: string }[];
  value: K | null;
  onChange: (key: K) => void;
}): React.JSX.Element {
  return (
    <View style={styles.picks}>
      {props.options.map((option) => (
        <Choice
          key={String(option.key)}
          on={option.key === props.value}
          title={option.title}
          {...(option.sub ? { sub: option.sub } : {})}
          onPress={() => {
            props.onChange(option.key);
          }}
        />
      ))}
    </View>
  );
}

/** A small heading inside the sheet. */
function Head(props: { children: string }): React.JSX.Element {
  return (
    <T size={13.5} weight={700} color={color.onSurfaceVariant} style={styles.head}>
      {props.children}
    </T>
  );
}

/** A row of the section's list (a slide, a banner, a quote, a line): its name and line, and the chevron. */
function ListRow(props: {
  title: string;
  sub?: string;
  image?: ImageView | null;
  right?: React.ReactNode;
  onPress?: () => void;
}): React.JSX.Element {
  return (
    <Pressable
      accessibilityRole="button"
      disabled={!props.onPress}
      onPress={props.onPress}
      android_ripple={{ color: 'rgba(22,29,28,0.08)' }}
      style={styles.listRow}
    >
      {props.image !== undefined ? (
        <Thumb uri={props.image?.urls.thumbnail} size={44} radius={8} />
      ) : null}
      <View style={{ flex: 1 }}>
        <T size={14.5} weight={600} line={1.4}>
          {props.title}
        </T>
        {props.sub ? (
          <T size={12.5} color={color.onSurfaceVariant} line={1.4}>
            {props.sub}
          </T>
        ) : null}
      </View>
      {props.right ??
        (props.onPress ? <Icon name="chev" size={20} color={color.onSurfaceVariant} /> : null)}
    </Pressable>
  );
}

/** An add button under a list. */
function AddButton(props: { label: string; onPress: () => void }): React.JSX.Element {
  return (
    <View style={styles.addRow}>
      <Btn
        small
        tone="outline"
        icon="add"
        label={`${props.label}${HANG}`}
        onPress={props.onPress}
      />
    </View>
  );
}

/** The section's own fields, by its kind. */
function MainForm(props: {
  section: StorefrontSection;
  design: StorefrontDesign;
  categories: readonly DesignTarget[];
  names: Names;
  problems: string[];
  edit: boolean;
  onChange: (section: StorefrontSection) => void;
  onStep: (step: Step) => void;
  imageOf: (photo: StorefrontPhoto | null) => ImageView | null;
  onUploaded: (image: ImageView) => void;
  onRemove: () => void;
}): React.JSX.Element {
  const { section, onChange } = props;
  const theme = STOREFRONT_THEMES[props.design.theme];
  const language = currentLanguage();
  let fields: React.ReactNode = null;
  switch (section.kind) {
    case StorefrontSectionKind.Announcement:
      fields = <BarForm section={section} onChange={onChange} onStep={props.onStep} />;
      break;
    case StorefrontSectionKind.Hero:
      fields = (
        <>
          <Segments
            options={[
              { key: StorefrontFill.Auto, label: sw('ssHeroAuto') },
              { key: StorefrontFill.Own, label: sw('ssHeroOwn') },
            ]}
            value={section.fill}
            onChange={(fill) => {
              onChange({ ...section, fill });
            }}
          />
          {section.fill === StorefrontFill.Auto ? (
            <>
              <Head>{sw('ssSlidesShow')}</Head>
              <Options<HeroSource>
                options={[
                  {
                    key: ProductRowSource.OnSale,
                    title: sw('ssSlidesOffers'),
                    sub: sw('ssSlidesOffersHint'),
                  },
                  {
                    key: ProductRowSource.Newest,
                    title: sw('ssSlidesNewest'),
                    sub: sw('ssSlidesNewestHint'),
                  },
                  {
                    key: ProductRowSource.BestSellers,
                    title: sw('ssSlidesBest'),
                    sub: sw('ssSlidesBestHint'),
                  },
                ]}
                value={section.source}
                onChange={(source) => {
                  onChange({ ...section, source });
                }}
              />
            </>
          ) : (
            <>
              <Head>{sw('ssSlides', { count: section.slides.length })}</Head>
              {section.slides.map((slide, at) => (
                <ListRow
                  key={at}
                  title={sw('ssSlideN', { n: at + 1 })}
                  sub={wordsText(itemLine(slide, props.names))}
                  image={props.imageOf(slide.photo)}
                  onPress={() => {
                    props.onStep({ kind: 'item', at, draft: itemDraftOf(slide), tried: false });
                  }}
                />
              ))}
              {section.slides.length < STOREFRONT_HERO_SLIDES_MAX ? (
                <AddButton
                  label={sw('ssAddSlide')}
                  onPress={() => {
                    props.onStep({
                      kind: 'item',
                      at: null,
                      draft: newItemDraft(sw('ssShopNow')),
                      tried: false,
                    });
                  }}
                />
              ) : null}
            </>
          )}
          <Head>{sw('ssLook')}</Head>
          <Options<HeroDesign | 'theme'>
            options={[
              {
                key: 'theme',
                title: sw('ssThemeOwn', {
                  theme: theme.name[language],
                  look: sw(HERO_LOOK[theme.hero]),
                }),
              },
              { key: HeroDesign.Split, title: sw('ssHeroSplit') },
              { key: HeroDesign.Overlay, title: sw('ssHeroOverlay') },
              { key: HeroDesign.SlideTiles, title: sw('ssHeroTiles') },
            ]}
            value={section.design ?? 'theme'}
            onChange={(look) => {
              onChange({ ...section, design: look === 'theme' ? null : look });
            }}
          />
          {(section.design ?? theme.hero) === HeroDesign.SlideTiles ? (
            <>
              <Head>{sw('ssTilesShow')}</Head>
              {section.tiles.map((tile, at) => (
                <ListRow
                  key={at}
                  title={`${sw('ssTileN', { n: at + 1 })} · ${wordsText(collectionName(tile, props.names))}`}
                  sub={wordsText(collectionLine(tile))}
                  onPress={() => {
                    props.onStep({ kind: 'collection', at, to: 'tiles' });
                  }}
                />
              ))}
              <Note kind="calm">{sw('ssTilesHint')}</Note>
            </>
          ) : null}
          {section.fill === StorefrontFill.Auto ? (
            <Note kind="calm">{sw('ssHeroNote')}</Note>
          ) : null}
        </>
      );
      break;
    case StorefrontSectionKind.Categories:
      fields = (
        <>
          <Field
            label={sw('ssTitleOptional')}
            value={section.title ?? ''}
            placeholder={sw('ssCatsDefault')}
            max={STOREFRONT_TITLE_MAX}
            help={sw('ssTitleEmpty')}
            onChange={(text) => {
              onChange({ ...section, title: text });
            }}
          />
          <Head>{sw('ssLook')}</Head>
          <Options<CategoryTileStyle | 'theme'>
            options={[
              {
                key: 'theme',
                title: sw('ssThemeOwn', {
                  theme: theme.name[language],
                  look: sw(TILE_WORDS[theme.categories]),
                }),
              },
              { key: CategoryTileStyle.Circle, title: sw('ssTileCircle') },
              { key: CategoryTileStyle.Square, title: sw('ssTileSquare') },
              { key: CategoryTileStyle.Tall, title: sw('ssTileTall') },
              { key: CategoryTileStyle.Pill, title: sw('ssTilePill') },
            ]}
            value={section.style ?? 'theme'}
            onChange={(style) => {
              onChange({ ...section, style: style === 'theme' ? null : style });
            }}
          />
          <Note kind="calm">{sw('ssCatsNote')}</Note>
        </>
      );
      break;
    case StorefrontSectionKind.Products:
      fields = (
        <RowForm
          section={section}
          categories={props.categories}
          names={props.names}
          onChange={onChange}
          onStep={props.onStep}
        />
      );
      break;
    case StorefrontSectionKind.OfferBanners: {
      const count =
        section.fill === StorefrontFill.Auto ? section.collections.length : section.banners.length;
      const layouts = BANNER_LAYOUTS[count] ?? [BannerLayout.Full];
      fields = (
        <>
          <Segments
            options={[
              { key: StorefrontFill.Auto, label: sw('ssBannersAuto') },
              { key: StorefrontFill.Own, label: sw('ssBannersOwn') },
            ]}
            value={section.fill}
            onChange={(fill) => {
              onChange({ ...section, fill });
            }}
          />
          {section.fill === StorefrontFill.Auto ? (
            <>
              <Head>{sw('ssBanners', { count: section.collections.length })}</Head>
              {section.collections.map((collection, at) => (
                <ListRow
                  key={at}
                  title={`${sw('ssBannerN', { n: at + 1 })} · ${wordsText(collectionName(collection, props.names))}`}
                  sub={wordsText(collectionLine(collection))}
                  onPress={() => {
                    props.onStep({ kind: 'collection', at, to: 'collections' });
                  }}
                />
              ))}
              {section.collections.length < STOREFRONT_OFFER_BANNERS_MAX ? (
                <AddButton
                  label={sw('ssAddBanner')}
                  onPress={() => {
                    props.onStep({
                      kind: 'collection',
                      at: section.collections.length,
                      to: 'collections',
                    });
                  }}
                />
              ) : null}
              <Note kind="calm">{sw('ssBannersAutoNote')}</Note>
            </>
          ) : (
            <>
              <Head>{sw('ssBanners', { count: section.banners.length })}</Head>
              {section.banners.map((banner, at) => (
                <ListRow
                  key={at}
                  title={sw('ssBannerN', { n: at + 1 })}
                  sub={wordsText(itemLine(banner, props.names))}
                  image={props.imageOf(banner.photo)}
                  onPress={() => {
                    props.onStep({ kind: 'item', at, draft: itemDraftOf(banner), tried: false });
                  }}
                />
              ))}
              {section.banners.length < STOREFRONT_OFFER_BANNERS_MAX ? (
                <AddButton
                  label={sw('ssAddBanner')}
                  onPress={() => {
                    props.onStep({
                      kind: 'item',
                      at: null,
                      draft: newItemDraft(sw('ssShop')),
                      tried: false,
                    });
                  }}
                />
              ) : null}
            </>
          )}
          {layouts.length > 1 ? (
            <>
              <Head>{sw('ssLayout')}</Head>
              <Options<BannerLayout>
                options={layouts.map((layout) => ({
                  key: layout,
                  title: sw(BANNER_WORDS[layout]),
                }))}
                value={bannerLayoutFor(count, section.layout)}
                onChange={(layout) => {
                  onChange({ ...section, layout });
                }}
              />
            </>
          ) : null}
        </>
      );
      break;
    }
    case StorefrontSectionKind.Trust:
      fields = <Note kind="calm">{sw('ssTrustNote')}</Note>;
      break;
    case StorefrontSectionKind.Testimonials:
      fields = (
        <>
          <Field
            label={sw('ssTitleOptional')}
            value={section.title ?? ''}
            placeholder={sw('ssQuotesDefault')}
            max={STOREFRONT_TITLE_MAX}
            onChange={(text) => {
              onChange({ ...section, title: text });
            }}
          />
          <Head>{sw('ssQuotes', { count: section.quotes.length })}</Head>
          {section.quotes.map((quote, at) => (
            <ListRow
              key={at}
              title={
                quote.place ? sw('ssWho', { name: quote.name, place: quote.place }) : quote.name
              }
              sub={quote.text}
              onPress={() => {
                props.onStep({ kind: 'quote', at, draft: quoteDraftOf(quote), tried: false });
              }}
            />
          ))}
          {section.quotes.length < STOREFRONT_TESTIMONIALS_MAX ? (
            <AddButton
              label={sw('ssAddQuote')}
              onPress={() => {
                props.onStep({ kind: 'quote', at: null, draft: quoteDraftOf(null), tried: false });
              }}
            />
          ) : null}
          <Note kind="calm">{sw('ssQuotesNote')}</Note>
        </>
      );
      break;
    case StorefrontSectionKind.About:
      fields = (
        <>
          <Field
            label={sw('ssTitle')}
            value={section.title}
            max={STOREFRONT_TITLE_MAX}
            onChange={(text) => {
              onChange({ ...section, title: text });
            }}
          />
          <Field
            label={sw('ssText')}
            value={section.text}
            multiline
            max={STOREFRONT_ABOUT_MAX}
            onChange={(text) => {
              onChange({ ...section, text });
            }}
          />
          <PhotoField
            label={sw('ssPhotoOptional')}
            photo={section.photo}
            image={props.imageOf(section.photo)}
            wide={false}
            hint={sw('ssAboutPhotoHint')}
            error={null}
            onChange={(photo) => {
              onChange({ ...section, photo });
            }}
            onUploaded={props.onUploaded}
          />
        </>
      );
      break;
    case StorefrontSectionKind.WideBanner:
      fields = null;
      break;
  }
  return (
    <View>
      {fields}
      {props.problems.map((problem) => (
        <T key={problem} size={13} color={color.error} style={styles.problem}>
          {problem}
        </T>
      ))}
      {props.edit ? (
        <View style={styles.shown}>
          <View style={{ flex: 1 }}>
            <T size={15} weight={500}>
              {sw(section.visible ? 'sdShown' : 'sdHidden')}
            </T>
            <T size={13} color={color.onSurfaceVariant} line={1.4}>
              {sw('sdHideKeeps')}
            </T>
          </View>
          <Switch
            on={section.visible}
            label={sw('sdShow', { name: wordsText(sectionName(section)) })}
            onChange={(visible) => {
              onChange({ ...section, visible });
            }}
          />
        </View>
      ) : null}
      {props.edit ? (
        <View style={styles.addRow}>
          <Btn
            tone="text"
            icon="delete"
            label={`${sw('ssRemoveSection')}${HANG}`}
            textColor={color.error}
            onPress={props.onRemove}
          />
        </View>
      ) : null}
    </View>
  );
}

const HERO_LOOK: Readonly<Record<HeroDesign, StorefrontWord>> = {
  [HeroDesign.Split]: 'ssHeroSplit',
  [HeroDesign.Overlay]: 'ssHeroOverlay',
  [HeroDesign.SlideTiles]: 'ssHeroTiles',
};

const BANNER_WORDS: Readonly<Record<BannerLayout, StorefrontWord>> = {
  [BannerLayout.Full]: 'ssLayoutFull',
  [BannerLayout.Side]: 'ssLayoutSide',
  [BannerLayout.BigTwo]: 'ssLayoutBigTwo',
};

/** A collection's name: its kind, or the category it names. */
function collectionName(collection: StorefrontCollection, names: Names) {
  return linkWords(collection, names);
}

/** BL-10: the bar's three automatic lines, each switched on or off, and the seller's own lines. */
function BarForm(props: {
  section: SectionOf<StorefrontSectionKind.Announcement>;
  onChange: (section: StorefrontSection) => void;
  onStep: (step: Step) => void;
}): React.JSX.Element {
  const { section } = props;
  const AUTO: Readonly<Record<string, StorefrontWord>> = {
    [AnnouncementItemKind.CashOnDelivery]: 'ssBarCod',
    [AnnouncementItemKind.Delivery]: 'ssBarDelivery',
    [AnnouncementItemKind.Offers]: 'ssBarOffers',
  };
  return (
    <>
      <Head>{sw('ssBarLines', { count: section.items.length })}</Head>
      {section.items.map((item, at) =>
        item.kind === AnnouncementItemKind.Own ? (
          <ListRow
            key={at}
            title={item.text}
            sub={sw('ssBarOwnLine')}
            onPress={() => {
              props.onStep({ kind: 'line', at, text: item.text, tried: false });
            }}
          />
        ) : (
          <ListRow
            key={at}
            title={sw(AUTO[item.kind] ?? 'ssBarCod')}
            sub={sw('ssBarAutoLine')}
            right={
              <Switch
                on={item.visible}
                label={sw(AUTO[item.kind] ?? 'ssBarCod')}
                onChange={(visible) => {
                  props.onChange({
                    ...section,
                    items: section.items.map((each, index) =>
                      index === at && each.kind !== AnnouncementItemKind.Own
                        ? { ...each, visible }
                        : each,
                    ),
                  });
                }}
              />
            }
          />
        ),
      )}
      {section.items.length < STOREFRONT_ANNOUNCEMENT_ITEMS_MAX ? (
        <AddButton
          label={sw('ssAddLine')}
          onPress={() => {
            props.onStep({ kind: 'line', at: null, text: '', tried: false });
          }}
        />
      ) : null}
      <Note kind="calm">{sw('ssBarNote')}</Note>
    </>
  );
}

/** SB-9: a row of products -- its title, which products, how they are laid out and how many. */
function RowForm(props: {
  section: SectionOf<StorefrontSectionKind.Products>;
  categories: readonly DesignTarget[];
  names: Names;
  onChange: (section: StorefrontSection) => void;
  onStep: (step: Step) => void;
}): React.JSX.Element {
  const { section } = props;
  const [kept, setKept] = useState({
    categoryId: section.categoryId,
    productIds: section.productIds,
    offerId: section.offerId ?? null,
  });
  useEffect(() => {
    setKept((was) => ({
      categoryId: section.categoryId ?? was.categoryId,
      productIds: section.productIds.length > 0 ? section.productIds : was.productIds,
      offerId: section.offerId ?? was.offerId,
    }));
  }, [section.categoryId, section.productIds, section.offerId]);
  const SOURCES: { key: ProductRowSource; title: StorefrontWord; sub: StorefrontWord }[] = [
    { key: ProductRowSource.Newest, title: 'ssSrcNewest', sub: 'ssSrcNewestLine' },
    { key: ProductRowSource.OnSale, title: 'ssSrcOnSale', sub: 'ssSrcOnSaleLine' },
    { key: ProductRowSource.BestSellers, title: 'ssSrcBest', sub: 'ssSrcBestLine' },
    { key: ProductRowSource.Category, title: 'ssSrcCategory', sub: 'ssSrcCategoryLine' },
    { key: ProductRowSource.Offer, title: 'ssSrcOffer', sub: 'ssSrcOfferLine' },
    { key: ProductRowSource.Picked, title: 'ssSrcPicked', sub: 'ssSrcPickedLine' },
  ];
  return (
    <>
      <Field
        label={sw('ssTitleOptional')}
        value={section.title ?? ''}
        max={STOREFRONT_TITLE_MAX}
        help={sw('ssTitleEmpty')}
        onChange={(text) => {
          props.onChange({ ...section, title: text });
        }}
      />
      <Head>{sw('ssWhichProducts')}</Head>
      <Options<ProductRowSource>
        options={SOURCES.map((source) => ({
          key: source.key,
          title: sw(source.title),
          sub: sw(source.sub),
        }))}
        value={section.source}
        onChange={(source) => {
          props.onChange(withSource(section, source, kept));
        }}
      />
      {section.source === ProductRowSource.Category ? (
        <ListRow
          title={sw('ssCategory')}
          sub={
            section.categoryId
              ? (props.names.categories.get(section.categoryId) ?? '…')
              : sw('ssChooseCategory')
          }
          onPress={() => {
            props.onStep({ kind: 'category' });
          }}
        />
      ) : null}
      {section.source === ProductRowSource.Offer ? (
        <ListRow
          title={sw('ssOffer')}
          sub={
            section.offerId ? (props.names.offers.get(section.offerId) ?? '…') : sw('ssChooseOffer')
          }
          onPress={() => {
            props.onStep({ kind: 'offer' });
          }}
        />
      ) : null}
      {section.source === ProductRowSource.Picked ? (
        <ListRow
          title={sw('ssChosenProducts')}
          sub={
            section.productIds.length > 0
              ? sw('ssChosen', { count: section.productIds.length })
              : sw('ssChosenNone')
          }
          onPress={() => {
            props.onStep({ kind: 'products' });
          }}
        />
      ) : null}
      <Head>{sw('ssLayout')}</Head>
      <Segments
        options={[
          { key: ProductRowLayout.Grid, label: sw('ssGrid') },
          { key: ProductRowLayout.Carousel, label: sw('ssCarousel') },
        ]}
        value={section.layout}
        onChange={(layout) => {
          props.onChange({ ...section, layout });
        }}
      />
      <Head>{sw('ssHowMany')}</Head>
      <Segments
        options={STOREFRONT_ROW_COUNTS.map((count) => ({
          key: String(count),
          label: String(count),
        }))}
        value={String(section.count)}
        onChange={(count) => {
          props.onChange({ ...section, count: Number(count) as 4 | 6 | 8 | 12 });
        }}
      />
      <Note kind="calm">{sw('ssBadgesNote')}</Note>
    </>
  );
}

/** A slide's or a banner's fields (the sketch's F-25): its photo, words, button and where it leads. */
function ItemForm(props: {
  draft: ItemDraft;
  kind: ItemKind;
  tried: boolean;
  image: ImageView | null;
  leadsTo: string;
  onChange: (draft: ItemDraft) => void;
  onUploaded: (image: ImageView) => void;
  onLink: () => void;
}): React.JSX.Element {
  const problems = props.tried ? itemProblems(props.draft) : [];
  const max = HEADLINE_MAX[props.kind];
  const photo = props.draft.photo && props.draft.photo.mediaId !== '' ? props.draft.photo : null;
  return (
    <View>
      <PhotoField
        label={sw('ssPhoto')}
        photo={photo}
        image={props.image}
        wide
        hint={sw('ssFocusHint')}
        error={problems.includes('photo') ? sw('ssNeedPhoto') : null}
        onChange={(next) => {
          props.onChange({ ...props.draft, photo: next });
        }}
        onUploaded={props.onUploaded}
      />
      <Field
        label={sw('ssHeadline')}
        value={props.draft.headline}
        max={max}
        labelBg="#fff"
        {...(problems.includes('headline') ? { error: sw('ssNeedHeadline') } : {})}
        onChange={(text) => {
          props.onChange({ ...props.draft, headline: text });
        }}
      />
      <Field
        label={sw('ssKicker')}
        value={props.draft.kicker}
        max={STOREFRONT_KICKER_MAX}
        labelBg="#fff"
        onChange={(text) => {
          props.onChange({ ...props.draft, kicker: text });
        }}
      />
      <Field
        label={sw('ssButton')}
        value={props.draft.button}
        max={STOREFRONT_BUTTON_MAX}
        labelBg="#fff"
        {...(problems.includes('button') ? { error: sw('ssNeedButton') } : {})}
        onChange={(text) => {
          props.onChange({ ...props.draft, button: text });
        }}
      />
      <Field label={sw('ssLeadsTo')} value={props.leadsTo} labelBg="#fff" onPress={props.onLink} />
      <Field
        label={sw('ssDescription')}
        value={props.draft.description}
        max={STOREFRONT_DESCRIPTION_MAX}
        labelBg="#fff"
        onChange={(text) => {
          props.onChange({ ...props.draft, description: text });
        }}
      />
    </View>
  );
}

/**
 * SB-15: a photo the seller uploads, with its focal point: a tap on the picture puts the point there, so a phone's crop
 * keeps it. A slide's or a banner's must be at least STOREFRONT_PHOTO_MIN_WIDTH wide once stored.
 */
function PhotoField(props: {
  label: string;
  photo: StorefrontPhoto | null;
  image: ImageView | null;
  wide: boolean;
  hint: string;
  error: string | null;
  onChange: (photo: StorefrontPhoto | null) => void;
  onUploaded: (image: ImageView) => void;
}): React.JSX.Element {
  const hub = useHub();
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [box, setBox] = useState({ width: 1, height: 1 });

  const pick = (): void => {
    setProblem(null);
    void ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.9 }).then(
      (answer) => {
        const asset = answer.canceled ? undefined : answer.assets[0];
        if (!asset) return;
        if (props.wide && !storefrontPhotoFits(asset.width, asset.height)) {
          setProblem(sw('ssPhotoNarrow', { min: STOREFRONT_PHOTO_MIN_WIDTH, width: asset.width }));
          return;
        }
        setBusy(true);
        hub.catalogue
          .upload(asset.uri, 'shop_logo', () => undefined, asset.mimeType ?? 'image/jpeg')
          .then((media) => {
            if (media.urls) props.onUploaded({ id: media.id, urls: media.urls });
            props.onChange({
              mediaId: media.id,
              focusX: props.photo?.focusX ?? 50,
              focusY: props.photo?.focusY ?? 50,
            });
          })
          .catch((error: unknown) => {
            setProblem(failureOf(error).text);
          })
          .finally(() => {
            setBusy(false);
          });
      },
    );
  };

  const clamp = (value: number): number => Math.max(0, Math.min(100, Math.round(value)));
  return (
    <View style={styles.photoWrap}>
      {/* A slide's or banner's photo stands under the sheet's title, unlabelled, as drawn; the story's is optional. */}
      {props.wide ? null : (
        <T size={12} color={color.onSurfaceVariant} style={{ paddingBottom: 4 }}>
          {props.label}
        </T>
      )}
      <Pressable
        accessibilityRole="imagebutton"
        accessibilityLabel={
          props.photo
            ? sw('ssFocus', { x: props.photo.focusX, y: props.photo.focusY })
            : props.label
        }
        onLayout={(event: LayoutChangeEvent) => {
          setBox({
            width: event.nativeEvent.layout.width,
            height: event.nativeEvent.layout.height,
          });
        }}
        onPress={(event) => {
          if (!props.photo) {
            pick();
            return;
          }
          props.onChange({
            ...props.photo,
            focusX: clamp((event.nativeEvent.locationX / box.width) * 100),
            focusY: clamp((event.nativeEvent.locationY / box.height) * 100),
          });
        }}
        style={styles.photo}
      >
        {props.image ? (
          <Image
            source={{ uri: props.image.urls.main }}
            style={StyleSheet.absoluteFill}
            resizeMode="cover"
          />
        ) : null}
        {props.photo && props.image ? (
          <View
            pointerEvents="none"
            style={[
              styles.focus,
              {
                left: (props.photo.focusX / 100) * box.width - 9,
                top: (props.photo.focusY / 100) * box.height - 9,
              },
            ]}
          />
        ) : null}
        <View style={styles.photoButton}>
          <Btn
            small
            tone="grey"
            icon="camera"
            busy={busy}
            label={`${sw(props.photo ? 'ssChangePhoto' : 'ssAddPhoto')}${HANG}`}
            onPress={pick}
            style={{ backgroundColor: '#fff' }}
            textColor={color.onSurface}
          />
        </View>
      </Pressable>
      <T
        size={12.5}
        color={problem || props.error ? color.error : color.onSurfaceVariant}
        line={1.45}
        style={{ marginTop: 6 }}
      >
        {problem ??
          props.error ??
          (props.photo
            ? props.hint
            : sw(props.wide ? 'ssNoPhotoWide' : 'ssNoPhoto', { min: STOREFRONT_PHOTO_MIN_WIDTH }))}
      </T>
      {props.photo && !props.wide ? (
        <Btn
          tone="text"
          label={`${sw('ssRemovePhoto')}${HANG}`}
          onPress={() => {
            props.onChange(null);
          }}
        />
      ) : null}
    </View>
  );
}

/** SB-16: where a button leads -- a collection, a category, an offer or a product -- chosen from a list, never typed. */
function LinkPicker(props: {
  link: StorefrontLink;
  categories: readonly DesignTarget[];
  offers: ReadonlyMap<string, string>;
  onPick: (link: StorefrontLink, named?: Record<string, string>) => void;
}): React.JSX.Element {
  const [open, setOpen] = useState<'category' | 'offer' | 'product' | null>(null);
  if (open === 'category')
    return (
      <TargetList
        rows={props.categories}
        empty={sw('ssNoCategories')}
        onPick={(categoryId) => {
          props.onPick({ kind: StorefrontLinkKind.Category, categoryId });
        }}
      />
    );
  if (open === 'offer')
    return (
      <OfferList
        onPick={(offerId) => {
          props.onPick({ kind: StorefrontLinkKind.Offer, offerId });
        }}
      />
    );
  if (open === 'product')
    return (
      <ProductSearch
        onPick={(id, productName) => {
          props.onPick({ kind: StorefrontLinkKind.Product, productId: id }, { [id]: productName });
        }}
      />
    );
  const now = props.link.kind;
  return (
    <View>
      <Note kind="calm">{sw('ssLeadsToHint')}</Note>
      <Options<StorefrontLinkKind>
        options={[
          {
            key: StorefrontLinkKind.OnSale,
            title: sw('ssLinkOnSale'),
            sub: sw('ssLinkOnSaleLine'),
          },
          {
            key: StorefrontLinkKind.JustIn,
            title: sw('ssLinkJustIn'),
            sub: sw('ssLinkJustInLine'),
          },
          {
            key: StorefrontLinkKind.BestSellers,
            title: sw('ssLinkBest'),
            sub: sw('ssLinkBestLine'),
          },
          { key: StorefrontLinkKind.Category, title: sw('ssLinkACategory') },
          { key: StorefrontLinkKind.Offer, title: sw('ssLinkAnOffer') },
          {
            key: StorefrontLinkKind.Product,
            title: sw('ssLinkAProduct'),
            sub: sw('ssLinkAProductLine'),
          },
        ]}
        value={now}
        onChange={(kind) => {
          if (kind === StorefrontLinkKind.Category) setOpen('category');
          else if (kind === StorefrontLinkKind.Offer) setOpen('offer');
          else if (kind === StorefrontLinkKind.Product) setOpen('product');
          else props.onPick({ kind });
        }}
      />
    </View>
  );
}

/** BL-3, BL-9: what a tile or a banner filling itself shows: a collection, or one category. */
function CollectionPicker(props: {
  categories: readonly DesignTarget[];
  onPick: (collection: StorefrontCollection) => void;
}): React.JSX.Element {
  const [categories, setCategories] = useState(false);
  if (categories)
    return (
      <TargetList
        rows={props.categories}
        empty={sw('ssNoCategories')}
        onPick={(categoryId) => {
          props.onPick({ kind: StorefrontLinkKind.Category, categoryId });
        }}
      />
    );
  return (
    <View>
      <Note kind="calm">{sw('ssCollectionNote')}</Note>
      <Options<StorefrontLinkKind>
        options={[
          {
            key: StorefrontLinkKind.OnSale,
            title: sw('ssLinkOnSale'),
            sub: sw('ssLinkOnSaleLine'),
          },
          {
            key: StorefrontLinkKind.JustIn,
            title: sw('ssLinkJustIn'),
            sub: sw('ssLinkJustInLine'),
          },
          {
            key: StorefrontLinkKind.BestSellers,
            title: sw('ssLinkBest'),
            sub: sw('ssLinkBestLine'),
          },
          { key: StorefrontLinkKind.Category, title: sw('ssLinkACategory') },
        ]}
        value={null}
        onChange={(kind) => {
          if (kind === StorefrontLinkKind.Category) setCategories(true);
          else if (
            kind === StorefrontLinkKind.OnSale ||
            kind === StorefrontLinkKind.JustIn ||
            kind === StorefrontLinkKind.BestSellers
          )
            props.onPick({ kind });
        }}
      />
    </View>
  );
}

/** The design's categories (as the editor read them), one tapped. */
function TargetList(props: {
  rows: readonly DesignTarget[];
  empty: string;
  onPick: (id: string) => void;
}): React.JSX.Element {
  if (props.rows.length === 0) return <Note kind="calm">{props.empty}</Note>;
  return (
    <View>
      {props.rows.map((row) => (
        <ListRow
          key={row.id}
          title={row.name}
          onPress={() => {
            props.onPick(row.id);
          }}
        />
      ))}
    </View>
  );
}

/** OFFERS-PLAN: the running offers, one tapped; an ended one can't be chosen (ssOfferOnly). */
function OfferList(props: { onPick: (id: string) => void }): React.JSX.Element {
  const hub = useHub();
  const [offers, setOffers] = useState<{ id: string; name: string; products: number }[] | null>(
    null,
  );
  useEffect(() => {
    hub.offers
      .list()
      .then((list) => {
        setOffers(
          list
            .filter((offer) => offer.state === 'running')
            .map((offer) => ({ id: offer.id, name: offer.name, products: offer.products })),
        );
      })
      .catch(() => {
        setOffers([]);
      });
  }, [hub]);
  if (offers === null) return <Note kind="calm">{sw('ssOfferOnly')}</Note>;
  if (offers.length === 0) return <Note kind="calm">{sw('ssNoOffers')}</Note>;
  return (
    <View>
      <Note kind="calm">{sw('ssOfferOnly')}</Note>
      {offers.map((offer) => (
        <ListRow
          key={offer.id}
          title={offer.name}
          sub={sw('ssOfferRunning', { count: offer.products })}
          onPress={() => {
            props.onPick(offer.id);
          }}
        />
      ))}
    </View>
  );
}

/** The shop's products found by name (GET /products?search=), one tapped. */
function ProductSearch(props: { onPick: (id: string, name: string) => void }): React.JSX.Element {
  const found = useProducts();
  return (
    <View>
      <Field
        label={sw('ssSearchProducts')}
        value={found.query}
        onChange={found.setQuery}
        labelBg="#fff"
      />
      {found.rows.length === 0 && found.done ? <Note kind="calm">{sw('ssNoProducts')}</Note> : null}
      {found.rows.map((product) => (
        <ListRow
          key={product.id}
          title={product.name}
          image={product.image}
          onPress={() => {
            props.onPick(product.id, product.name);
          }}
        />
      ))}
    </View>
  );
}

/** SB-9: a hand-picked row's products, ticked from a search, up to twelve, in the order ticked. */
function ProductPicks(props: {
  chosen: readonly string[];
  names: Names;
  onChange: (ids: string[], named: Record<string, string>) => void;
}): React.JSX.Element {
  const found = useProducts();
  return (
    <View>
      <Head>{sw('ssChosen', { count: props.chosen.length })}</Head>
      {props.chosen.map((id) => (
        <ListRow
          key={id}
          title={props.names.products.get(id) ?? '…'}
          right={
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={sw('ssUnpick', { name: props.names.products.get(id) ?? '' })}
              hitSlop={8}
              onPress={() => {
                props.onChange(
                  props.chosen.filter((each) => each !== id),
                  {},
                );
              }}
            >
              <Icon name="close" size={20} />
            </Pressable>
          }
        />
      ))}
      <Field
        label={sw('ssSearchProducts')}
        value={found.query}
        onChange={found.setQuery}
        labelBg="#fff"
      />
      {found.rows.map((product) => {
        const on = props.chosen.includes(product.id);
        return (
          <ListRow
            key={product.id}
            title={product.name}
            image={product.image}
            right={
              <Icon
                name={on ? 'check-box' : 'check-box-outline-blank'}
                size={22}
                color={on ? color.primary : color.onSurfaceVariant}
              />
            }
            onPress={() => {
              if (on)
                props.onChange(
                  props.chosen.filter((each) => each !== product.id),
                  {},
                );
              else if (props.chosen.length < STOREFRONT_PICKED_PRODUCTS_MAX)
                props.onChange([...props.chosen, product.id], { [product.id]: product.name });
            }}
          />
        );
      })}
    </View>
  );
}

/** The products a search finds, the first page of them. */
function useProducts(): {
  query: string;
  setQuery: (query: string) => void;
  rows: { id: string; name: string; image: ImageView | null }[];
  done: boolean;
} {
  const hub = useHub();
  const [query, setQuery] = useState('');
  const [rows, setRows] = useState<{ id: string; name: string; image: ImageView | null }[]>([]);
  const [done, setDone] = useState(false);
  useEffect(() => {
    let live = true;
    setDone(false);
    const wait = setTimeout(() => {
      const params = new URLSearchParams({
        page: '1',
        ...(query.trim() ? { search: query.trim() } : {}),
      });
      hub.catalogue
        .list(params.toString())
        .then((page) => {
          if (!live) return;
          setRows(
            page.products.map((product) => ({
              id: product.id,
              name: product.name,
              image: product.image,
            })),
          );
          setDone(true);
        })
        .catch(() => {
          if (live) setDone(true);
        });
    }, 300);
    return () => {
      live = false;
      clearTimeout(wait);
    };
  }, [hub, query]);
  return { query, setQuery, rows, done };
}

const styles = StyleSheet.create({
  foot: { flexDirection: 'row', gap: 10, paddingHorizontal: 16, paddingTop: 8 },
  picks: { gap: 8, paddingHorizontal: 16, paddingBottom: 8 },
  head: { paddingTop: 10, paddingHorizontal: 20, paddingBottom: 6 },
  listRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 10,
    paddingHorizontal: 20,
  },
  addRow: { flexDirection: 'row', paddingHorizontal: 16, paddingVertical: 8 },
  problem: { paddingHorizontal: 20, paddingBottom: 6 },
  shown: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingVertical: 9,
    paddingHorizontal: 20,
    marginTop: 8,
  },
  photoWrap: { paddingHorizontal: 16, paddingBottom: 12 },
  photo: {
    height: 120,
    borderRadius: 14,
    overflow: 'hidden',
    backgroundColor: color.surfaceContainer,
  },
  photoButton: { position: 'absolute', right: 8, bottom: 8 },
  focus: {
    position: 'absolute',
    width: 18,
    height: 18,
    borderRadius: 9,
    borderWidth: 3,
    borderColor: '#fff',
    backgroundColor: color.primary,
  },
});

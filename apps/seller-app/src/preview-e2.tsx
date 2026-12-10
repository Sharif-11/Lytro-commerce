import type { MetaConnectPageView, MetaConnectionView } from '@lytronix/validators';
import { DEFAULT_BRAND, brandContrast } from '@lytronix/validators/common';
import { BrandFont, StockState } from '@lytronix/validators/enums';
import {
  AnnouncementItemKind,
  CategoryTileStyle,
  ProductRowLayout,
  ProductRowSource,
  StorefrontFill,
  StorefrontLinkKind,
  StorefrontSectionKind,
  StorefrontThemeKey,
  STARTING_ANNOUNCEMENT_ITEMS,
  STARTING_HERO_TILES,
  type StorefrontDesign,
  type StorefrontSection,
} from '@lytronix/validators/storefront';
import { HubContext } from './hub/hub-context';
import { PREVIEW_HUB } from './hub/preview-hub';
import type { PreviewScreenId } from './lib/preview-link';
import { MetaBody } from './meta/screens/meta';
import { ForgotScreen } from './screens/sign-in/forgot';
import { HandoverWelcomeScreen, TakeOverScreen } from './screens/sign-in/handover';
import { NewPasswordScreen } from './screens/sign-in/new-password';
import { ShopPickerScreen } from './screens/sign-in/shops';
import { StaffSignInScreen } from './screens/sign-in/staff';
import type {
  BrandIdentity,
  DomainView,
  StorefrontCard,
  StorefrontEditor,
} from './storefront/model';
import { changesOf } from './storefront/rules';
import { BrandBody } from './storefront/screens/brand';
import { DesignBody, PublishDialog } from './storefront/screens/design';
import { DomainBody } from './storefront/screens/domain';
import { ProductOrderBody } from './storefront/screens/product-order';
import { SectionEditor } from './storefront/screens/section';
import { StorefrontBody } from './storefront/screens/storefront';
import { ThemesBody } from './storefront/screens/themes';

const nothing = (): void => undefined;

/** The sketch's shop (megh-fashion.lytro.app, 3 December 2026). */
const HOST = 'megh-fashion.lytro.app';
const ID = (n: number): string => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;

/** F-25's hero, its own three slides (the sketch's বড় ব্যানার · স্লাইড 1). */
const HERO: StorefrontSection = {
  id: ID(2),
  visible: true,
  kind: StorefrontSectionKind.Hero,
  fill: StorefrontFill.Own,
  source: ProductRowSource.OnSale,
  design: null,
  slides: [1, 2, 3].map((n) => ({
    photo: { mediaId: ID(100 + n), focusX: 50, focusY: 50 },
    kicker: n === 1 ? 'পাঞ্জাবি, শাড়ি আর কুর্তি' : null,
    headline: 'উৎসবের নতুন পোশাক',
    description: null,
    button: 'কালেকশন দেখুন',
    link: { kind: StorefrontLinkKind.Category, categoryId: ID(201) },
  })),
  tiles: [...STARTING_HERO_TILES],
};

/** F-24's sections as the sketch draws them, the web's own kinds. */
const DESIGN: StorefrontDesign = {
  theme: StorefrontThemeKey.Royal,
  palette: 0,
  sections: [
    {
      id: ID(1),
      visible: true,
      kind: StorefrontSectionKind.Announcement,
      // Two lines showing, as the sketch's: cash on delivery and the delivery charges.
      items: STARTING_ANNOUNCEMENT_ITEMS.map((item) =>
        item.kind === AnnouncementItemKind.Offers ? { ...item, visible: false } : item,
      ),
    },
    HERO,
    {
      id: ID(3),
      visible: true,
      kind: StorefrontSectionKind.Categories,
      title: null,
      style: CategoryTileStyle.Circle,
    },
    {
      id: ID(4),
      visible: true,
      kind: StorefrontSectionKind.Products,
      source: ProductRowSource.Newest,
      categoryId: null,
      productIds: [],
      title: null,
      layout: ProductRowLayout.Grid,
      count: 8,
    },
    {
      id: ID(5),
      visible: false,
      kind: StorefrontSectionKind.Testimonials,
      title: null,
      quotes: [1, 2, 3].map(() => ({ name: 'রুমানা', place: 'ঢাকা', text: 'খুব সুন্দর কাপড়' })),
    },
    {
      id: ID(6),
      visible: true,
      kind: StorefrontSectionKind.About,
      title: 'শপের গল্প',
      text: 'আমরা ঢাকার একটা ছোট শপ।',
      photo: null,
    },
  ],
};

const EDITOR: StorefrontEditor = {
  design: DESIGN,
  live: { ...DESIGN, sections: DESIGN.sections.slice(0, 5) },
  startingTheme: StorefrontThemeKey.Royal,
  hasDraft: true,
  isPublished: true,
  canGoBack: false,
  draftSavedAt: null,
  publishedAt: null,
  images: {},
  categories: [{ id: ID(201), slug: 'panjabi', name: 'পাঞ্জাবি', shown: true }],
  products: [],
  broken: [],
};

const DOMAIN: DomainView = {
  allowed: true,
  domain: {
    hostname: 'meghfashion.com',
    twin: 'www.meghfashion.com',
    state: 'pending',
    lost: false,
    twinActive: false,
    records: [{ type: 'A', name: '@', value: '169.40.116.71' }],
    twinRecords: [{ type: 'A', name: 'www', value: '169.40.116.71' }],
    addedAt: '2026-12-03T04:00:00.000Z',
    checkedAt: '2026-12-03T04:37:00.000Z',
    verifiedAt: null,
  },
};

const card = (
  n: number,
  name: string,
  price: string,
  extra: Partial<StorefrontCard> = {},
): StorefrontCard => ({
  productId: ID(300 + n),
  designId: null,
  name,
  designName: null,
  designNumber: null,
  price,
  stockState: StockState.In,
  active: true,
  image: null,
  placed: true,
  shown: true,
  mode: null,
  ...extra,
});

const CARDS: StorefrontCard[] = [
  card(1, 'চিকনকারি কুর্তি', '1250'),
  card(2, 'সুতি শাড়ি', '2450'),
  card(3, 'পাঞ্জাবি', '1850', { stockState: StockState.Out }),
  card(4, 'থ্রি পিস', '1450', { active: false }),
];

const BRAND: BrandIdentity = {
  ...DEFAULT_BRAND,
  mainColor: '#16213e',
  headingFont: BrandFont.HindSiliguriPlusJakartaSans,
  bodyFont: BrandFont.HindSiliguriPlusJakartaSans,
  darkLogo: null,
  icon: null,
};

const STEPS_DONE = { pixel: 'done', feed: 'done', link: 'done', page: 'done' } as const;

const CONNECTION: MetaConnectionView = {
  status: 'active',
  steps: STEPS_DONE,
  pageId: '1234567890',
  pageName: 'মেঘ ফ্যাশন',
  pagePictureUrl: null,
  businessId: null,
  pixelId: null,
  catalogId: '99887766',
  scopes: [],
  endedReason: null,
  connectedAt: '2026-12-03T04:00:00.000Z',
  lastCheckedAt: null,
};

/** The Meta page as F-18…F-21 draw it. */
function metaPage(id: PreviewScreenId): MetaConnectPageView {
  if (id === 'F-19')
    return {
      available: true,
      unavailable: null,
      manualPixelId: null,
      connection: {
        ...CONNECTION,
        status: 'setting_up',
        steps: { pixel: 'done', feed: 'done', link: 'pending', page: 'pending' },
      },
    };
  if (id === 'F-20')
    return {
      available: true,
      unavailable: null,
      manualPixelId: null,
      connection: { ...CONNECTION, pixelId: '1234567890123456' },
    };
  return { available: true, unavailable: null, manualPixelId: null, connection: null };
}

/**
 * LYTRO_PREVIEW builds only (E2): the storefront, Meta and the rest of sign-in with the sketch's own values
 * (docs/brand/lytro-seller-app-v2.html: F-18…F-27, F-30, G-34…G-37, C-06, C-08…C-10). Nothing here talks to a server.
 */
export function E2Preview(props: { id: PreviewScreenId }): React.JSX.Element | null {
  const { id } = props;
  switch (id) {
    case 'G-34':
      return (
        <StaffSignInScreen
          phone="01811223344"
          onPhone={nothing}
          password="12345678"
          onPassword={nothing}
          busy={false}
          error={null}
          phoneInvalid={false}
          onSignIn={nothing}
          onBack={nothing}
          initialFocus="password"
        />
      );
    case 'G-35':
    case 'G-36':
      return (
        <NewPasswordScreen
          for={id === 'G-35' ? 'staff' : 'reset'}
          password="megh2026ab"
          onPassword={nothing}
          busy={false}
          error={null}
          onSave={nothing}
          {...(id === 'G-36' ? { onBack: nothing } : {})}
          focused
        />
      );
    case 'C-06':
      return (
        <ForgotScreen
          phone="01711234567"
          onPhone={nothing}
          phoneInvalid={false}
          busy={false}
          error={null}
          onSend={nothing}
          onBack={nothing}
          focused
        />
      );
    case 'C-08':
      return (
        <ShopPickerScreen
          shops={[
            { slug: 'megh', shopName: 'মেঘ ফ্যাশন', role: 'owner' },
            { slug: 'rodh-fashion', shopName: 'রোধ ফ্যাশন', role: 'owner' },
            { slug: 'nayvella', shopName: 'নায়ভেলা', role: 'staff' },
          ]}
          onPick={nothing}
          site="https://lytro.app"
        />
      );
    case 'C-09':
      return (
        <HandoverWelcomeScreen
          welcome={{
            shopName: 'মেঘ ফ্যাশন',
            slug: 'megh',
            logo: null,
            photos: ['', '', '', ''].map((_, at) => `about:blank#${String(at)}`),
            productCount: 12,
            categoryCount: 4,
            termsOwed: true,
          }}
          onStart={nothing}
          site="https://lytro.app"
        />
      );
    case 'C-10':
      return (
        <TakeOverScreen
          password="megh2026ab"
          onPassword={nothing}
          agreed
          onAgreed={nothing}
          busy={false}
          error={null}
          onTake={nothing}
          onBack={nothing}
          focused
        />
      );
    default:
      return (
        <HubContext.Provider value={PREVIEW_HUB}>
          <ShopScreens id={id} />
        </HubContext.Provider>
      );
  }
}

function ShopScreens(props: { id: PreviewScreenId }): React.JSX.Element | null {
  const { id } = props;
  const design = (
    <DesignBody
      design={DESIGN}
      editor={EDITOR}
      shopName="মেঘ ফ্যাশন"
      offers={new Map()}
      changes={changesOf(EDITOR.live, DESIGN, 'bn')}
      hasDraft={false}
      saving={false}
      disabled={false}
      storeOff={false}
      failure={null}
      cards={null}
      onLogo={nothing}
      onMove={nothing}
      onToggle={nothing}
      onOpen={nothing}
      onAll={nothing}
      onAdd={nothing}
      onDesignCards={nothing}
      onProductOrder={nothing}
      onDiscard={nothing}
      onBack={nothing}
      onPreview={nothing}
      onPublish={nothing}
      over={
        id === 'F-25' ? (
          <SectionEditor
            target={{ mode: 'edit', section: HERO }}
            design={DESIGN}
            editor={EDITOR}
            offers={new Map()}
            onSave={nothing}
            onRemove={nothing}
            onClose={nothing}
            openSlide={0}
          />
        ) : id === 'F-27' ? (
          <PublishDialog
            open
            changes={changesOf(EDITOR.live, DESIGN, 'bn')}
            busy={false}
            onPublish={nothing}
            onClose={nothing}
          />
        ) : null
      }
    />
  );
  switch (id) {
    case 'F-22':
      return (
        <StorefrontBody
          host={HOST}
          settings={{ shopName: 'মেঘ ফ্যাশন', storefrontEnabled: true }}
          domain={DOMAIN}
          theme={StorefrontThemeKey.Royal}
          busy={false}
          onCopy={nothing}
          onShare={nothing}
          onOpen={nothing}
          onSwitch={nothing}
          onDesign={nothing}
          onThemes={nothing}
          onDomain={nothing}
        />
      );
    case 'F-23':
      return (
        <ThemesBody
          current={StorefrontThemeKey.Royal}
          currentPalette={0}
          picked={StorefrontThemeKey.Royal}
          palette={0}
          pictures={null}
          manage
          failure={null}
          onPick={nothing}
          onPalette={nothing}
          onPreview={nothing}
          onUse={nothing}
        />
      );
    case 'F-24':
    case 'F-25':
    case 'F-27':
      return design;
    case 'F-26':
      return (
        <BrandBody
          form={BRAND}
          state="on"
          contrast={brandContrast(BRAND)}
          addonEnds="3 জানুয়ারি"
          busy={false}
          uploading={null}
          manage
          failure={null}
          problem={null}
          onColour={nothing}
          onColours={nothing}
          onFont={nothing}
          onCorners={nothing}
          onSpacing={nothing}
          onLogo={nothing}
          onUpload={nothing}
          onSwitch={nothing}
          onSave={nothing}
          onBuy={nothing}
        />
      );
    case 'F-30':
      return (
        <DomainBody
          view={DOMAIN}
          address={HOST}
          typed=""
          problem={null}
          busy={null}
          manage
          onTyped={nothing}
          onAdd={nothing}
          onCheck={nothing}
          onRemove={nothing}
          onCopy={nothing}
          onPlans={nothing}
        />
      );
    case 'G-37':
      return (
        <ProductOrderBody
          cards={CARDS}
          modes={{}}
          query=""
          changes={0}
          saving={false}
          manage
          failure={null}
          onQuery={nothing}
          onMove={nothing}
          onCard={nothing}
          onSave={nothing}
          liftedAt={1}
        />
      );
    case 'F-18':
    case 'F-19':
    case 'F-20':
    case 'F-21':
      return (
        <MetaBody
          page={metaPage(id)}
          tracking={{
            metaPixelId: id === 'F-21' ? '1234567890123456' : null,
            conversionsApiConnected: false,
            updatedAt: null,
          }}
          feed={{
            url: `https://${HOST}/feed/meta.xml`,
            regeneratedAt: '2026-12-03T04:00:00.000Z',
          }}
          pixel={id === 'F-21' ? '1234567890123456' : ''}
          token={id === 'F-21' ? 'EAAGxxxxxxxxxxxx' : ''}
          replacing={false}
          advanced={id === 'F-21'}
          busy={null}
          manage
          failure={null}
          onPixel={nothing}
          onToken={nothing}
          onReplace={nothing}
          onRemoveToken={nothing}
          onSave={nothing}
          onCopyFeed={nothing}
          onRegenerate={nothing}
          onAdvanced={nothing}
          onConnect={nothing}
          onRetry={nothing}
          onLeave={nothing}
          onSeeOnFacebook={nothing}
        />
      );
    default:
      return null;
  }
}

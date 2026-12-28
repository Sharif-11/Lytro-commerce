// FACEBOOK-CONNECT-PLAN FC-20 to FC-37, FC-62 to FC-67: the import as the server answers it, drawn as the sketch's
// `fc-*` import screens draw it (Megh Fashion's page, 96 posts → 71 products, 13 needing a price), and the writes the
// screens make, kept so a read after shows what changed.

import type {
  FacebookDraftView,
  FacebookImportEstimateView,
  FacebookImportPageView,
  FacebookImportRunView,
  FacebookSkippedView,
  FacebookUndoPreview,
} from '@lytronix/validators';

export interface FacebookImportFixture {
  page: FacebookImportPageView;
  estimate: FacebookImportEstimateView;
  drafts: FacebookDraftView[];
  skipped: FacebookSkippedView[];
  undo: FacebookUndoPreview;
  /** The products made from a post (FC-35), by id. */
  fromFacebook: string[];
  /** What each write was sent, in order. */
  writes: { method: string; path: string; body: unknown }[];
}

const MB = 1024 * 1024;

/** The sketch's summary (`fc-import-summary`): 96 read → 71 products, 58 live, 13 need a price, 12 left out. */
export function doneRun(more: Partial<FacebookImportRunView> = {}): FacebookImportRunView {
  return {
    id: 'a1f0c3d2-7b6e-4c1a-9e2f-8d7c6b5a4f31',
    status: 'done',
    pausedReason: null,
    withoutAi: false,
    periodDays: 90,
    autoPublish: true,
    startedAt: '2026-12-02T08:40:00.000Z',
    finishedAt: '2026-12-02T08:52:00.000Z',
    undoneAt: null,
    counts: {
      read: 96,
      products: 71,
      live: 58,
      drafts: 13,
      skipped: 12,
      duplicates: 5,
      failed: 0,
      waiting: 0,
    },
    spend: { aiRead: 84, chargedBdt: '42.00', fromAllowanceBdt: '42.00', fromBalanceBdt: '0.00' },
    liveProducts: [],
    undoable: true,
    ...more,
  };
}

/** The sketch's `fc-importing`: the AI reading, 60 of 96. */
export function readingRun(): FacebookImportRunView {
  return doneRun({
    status: 'running',
    finishedAt: null,
    counts: {
      read: 60,
      products: 47,
      live: 38,
      drafts: 9,
      skipped: 13,
      duplicates: 0,
      failed: 0,
      waiting: 36,
    },
    spend: { aiRead: 48, chargedBdt: '24.00', fromAllowanceBdt: '24.00', fromBalanceBdt: '0.00' },
  });
}

/** The sketch's `fc-import-topup`: paused, the free AI used and the balance empty, 30 posts waiting. */
export function pausedRun(): FacebookImportRunView {
  return doneRun({
    status: 'paused',
    pausedReason: 'balance',
    finishedAt: null,
    counts: {
      read: 66,
      products: 56,
      live: 45,
      drafts: 11,
      skipped: 13,
      duplicates: 0,
      failed: 0,
      waiting: 30,
    },
    spend: { aiRead: 100, chargedBdt: '50.00', fromAllowanceBdt: '50.00', fromBalanceBdt: '0.00' },
  });
}

/** The sketch's `fc-storage-full`: stopped for storage. */
export function storageRun(): FacebookImportRunView {
  return doneRun({
    status: 'stopped',
    pausedReason: 'storage',
    finishedAt: null,
    counts: {
      read: 60,
      products: 47,
      live: 38,
      drafts: 9,
      skipped: 13,
      duplicates: 0,
      failed: 0,
      waiting: 36,
    },
  });
}

/** A paid shop's card: ৳50 free a month, ৳50 left, ৳0.50 a post. */
export function importPage(
  current: FacebookImportRunView | null,
  trial = false,
): FacebookImportPageView {
  return {
    connected: true,
    pageName: 'Megh Fashion',
    ai: {
      on: true,
      priceBdt: '0.50',
      monthlyBdt: trial ? null : '50.00',
      freeLeftBdt: trial ? '0.00' : '50.00',
      trialPosts: trial ? 1 : null,
      trialPostsLeft: trial ? 1 : null,
      payAsYouGo: false,
    },
    current,
    drafts: current?.counts.drafts ?? 0,
  };
}

/** The sketch's drafts (`fc-price`, `fc-price-two`, `fc-price-photo`). */
export function drawnDrafts(): FacebookDraftView[] {
  const base = {
    runId: doneRun().id,
    sizes: ['M', 'L', 'XL'],
    designs: ['ডিজাইন ১', 'ডিজাইন ২'],
    permalink: 'https://www.facebook.com/102345678901234/posts/1',
    image: null,
    aiFields: ['name'],
    photoPrice: null,
    prices: [],
    price: null,
  };
  return [
    {
      ...base,
      postId: 'p-palm',
      reason: 'no_price',
      name: 'পাম প্রিন্ট শার্ট',
      message: 'নতুন এসেছে 🌴 পাম প্রিন্ট শার্ট\nসাইজ M L XL\nঅর্ডার করতে ইনবক্স করুন',
    },
    {
      ...base,
      postId: 'p-three-piece',
      reason: 'two_prices',
      name: 'সুতি থ্রি-পিস',
      prices: ['1250.00', '990.00'],
      message: 'সুতি থ্রি-পিস\nরেগুলার ৳১২৫০ · অফার ৳৯৯০\nসাইজ M L XL',
    },
    {
      ...base,
      postId: 'p-jamdani',
      reason: 'photo_price',
      name: 'জামদানি শাড়ি',
      sizes: [],
      designs: [],
      photoPrice: '2450.00',
      aiFields: ['name', 'price'],
      message: 'জামদানি শাড়ি ✨ হাতে বোনা\nদাম ছবিতে দেওয়া আছে',
    },
  ];
}

export function drawnImport(
  current: FacebookImportRunView | null = doneRun(),
  trial = false,
): FacebookImportFixture {
  return {
    page: importPage(current, trial),
    estimate: {
      posts: 96,
      leftOut: 12,
      photos: 520,
      videos: 3,
      storageBytes: 210 * MB,
      storageLeftBytes: 320 * MB,
      aiPosts: 84,
      spend: { totalBdt: '42.00', fromFreeBdt: '42.00', fromBalanceBdt: '0.00' },
      overLimit: null,
    },
    drafts: drawnDrafts(),
    skipped: [
      {
        postId: 's-1',
        reason: 'delivery_proof',
        notProductReason: null,
        message: 'আজকের ডেলিভারি সম্পন্ন ✅ ধন্যবাদ সবাইকে',
        permalink: null,
      },
      {
        postId: 's-2',
        reason: 'review',
        notProductReason: null,
        message: 'আমাদের কাস্টমারের রিভিউ ❤️',
        permalink: null,
      },
      {
        postId: 's-3',
        reason: 'notice',
        notProductReason: null,
        message: 'ঈদ মোবারক! শুক্রবার অফিস বন্ধ থাকবে',
        permalink: null,
      },
      {
        postId: 's-4',
        reason: 'share',
        notProductReason: null,
        message: 'দেখুন আমাদের নতুন ভিডিও',
        permalink: null,
      },
      {
        postId: 's-5',
        reason: 'not_a_product',
        notProductReason: 'অর্ডারের স্ক্রিনশট',
        message: 'আলহামদুলিল্লাহ ২০০+ অর্ডার এই সপ্তাহে',
        permalink: null,
      },
    ],
    undo: {
      deleting: 69,
      keptWithOrders: [
        { productId: 'k-1', name: 'চিকনকারি কুর্তি' },
        { productId: 'k-2', name: 'পোলো শার্ট' },
      ],
      edited: 3,
      bytes: 132 * MB,
    },
    fromFacebook: [],
    writes: [],
  };
}

/** The import's reads, or undefined when the path is not the import's. */
export function facebookImportAnswer(path: string, fixture: FacebookImportFixture): unknown {
  if (path === '/facebook-import') return fixture.page;
  if (path === '/facebook-import/estimate') return fixture.estimate;
  if (path === '/facebook-import/drafts') return fixture.drafts;
  if (path === '/facebook-import/products') return { productIds: [] };
  if (path.startsWith('/facebook-import/products/')) {
    // Only the products the fixture names came from a post.
    if (!fixture.fromFacebook.includes(path.split('/').pop() ?? '')) {
      return { fromFacebook: false, permalink: null, aiFields: [] };
    }
    return {
      fromFacebook: true,
      permalink: 'https://www.facebook.com/102345678901234/posts/1',
      aiFields: ['name', 'designs'],
    };
  }
  const run = /^\/facebook-import\/runs\/([^/]+)(\/skipped|\/undo)?$/.exec(path);
  if (run) {
    if (run[2] === '/skipped') return fixture.skipped;
    if (run[2] === '/undo') return fixture.undo;
    return fixture.page.current ?? doneRun();
  }
  return undefined;
}

/** The import's writes, kept; undefined when the path is not the import's. */
export function facebookImportWrite(
  method: string,
  path: string,
  body: unknown,
  fixture: FacebookImportFixture,
): { data: unknown } | undefined {
  if (method !== 'POST' || !path.startsWith('/facebook-import')) return undefined;
  fixture.writes.push({ method, path, body });
  if (path === '/facebook-import') {
    fixture.page.current = readingRun();
    return { data: fixture.page.current };
  }
  const price = /^\/facebook-import\/posts\/([^/]+)\/price$/.exec(path);
  if (price) {
    fixture.drafts = fixture.drafts.filter((draft) => draft.postId !== price[1]);
    return { data: { productId: 'made-1' } };
  }
  if (/\/posts\/[^/]+\/product$/.test(path)) {
    fixture.skipped = fixture.skipped.filter((post) => !path.includes(`/posts/${post.postId}/`));
    return { data: { ok: true } };
  }
  if (path.endsWith('/undo')) {
    fixture.page.current = doneRun({ undoneAt: '2026-12-02T09:00:00.000Z', liveProducts: [] });
    return {
      data: {
        deleted: fixture.undo.deleting,
        bytes: fixture.undo.bytes,
        kept: fixture.undo.keptWithOrders,
      },
    };
  }
  if (path.endsWith('/resume') || path.endsWith('/without-ai')) {
    fixture.page.current = {
      ...(fixture.page.current ?? readingRun()),
      status: 'running',
      pausedReason: null,
      withoutAi: path.endsWith('/without-ai'),
    };
    return { data: fixture.page.current };
  }
  return undefined;
}

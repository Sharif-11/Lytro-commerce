import {
  SAMPLE_OPTION_NAME,
  sampleCategory,
  samplePriced,
  type SampleSet,
} from '../sample-products';

// Books and stationery: Bold theme. Pexels photos of notebooks, pens and art supplies; books only plain, never a real
// cover or title (SOURCES.md).
const NOTEBOOKS = sampleCategory(
  'books-notebooks',
  'খাতা ও ডায়েরি',
  'Notebooks and diaries',
  'books_stationery/hardcover-diary.webp',
);
const PENS = sampleCategory('books-pens', 'কলম', 'Pens', 'books_stationery/gel-pen-set.webp');
const ART = sampleCategory(
  'books-art',
  'আঁকার সরঞ্জাম',
  'Art supplies',
  'books_stationery/colour-pencils.webp',
);
const OFFICE = sampleCategory(
  'books-office',
  'অফিস সামগ্রী',
  'Office supplies',
  'books_stationery/sticky-notes.webp',
);
const SCHOOL = sampleCategory(
  'books-school',
  'স্কুলের জিনিস',
  'School supplies',
  'books_stationery/geometry-box.webp',
);
const BOOKS = sampleCategory('books-books', 'বই', 'Books', 'books_stationery/story-books.webp');

const { pack: PACK } = SAMPLE_OPTION_NAME;

export const BOOKS_STATIONERY_SET: SampleSet = {
  key: 'books_stationery',
  categories: [NOTEBOOKS, PENS, ART, OFFICE, SCHOOL, BOOKS],
  products: [
    {
      key: 'books-spiral-notebook',
      name: { bn: 'স্পাইরাল নোটবুক', en: 'Spiral notebook' },
      description: {
        bn: '২০০ পাতার রুলটানা স্পাইরাল নোটবুক, মোটা কাগজ।',
        en: 'A 200-page ruled spiral notebook on thick paper.',
      },
      price: 120,
      regularPrice: null,
      category: NOTEBOOKS.key,
      photo: 'books_stationery/spiral-notebook.webp',
      addedDaysAgo: 2,
      option: samplePriced(PACK, [
        ['১টি', '1 notebook', 120],
        ['৩টি', '3 notebooks', 330],
      ]),
    },
    {
      key: 'books-colour-pencils',
      name: { bn: 'রং পেন্সিল, ২৪ রং', en: 'Colour pencils, 24 colours' },
      description: {
        bn: 'উজ্জ্বল রঙের কাঠের রং পেন্সিল, সহজে ভাঙে না।',
        en: 'Bright wooden colour pencils that do not break easily.',
      },
      price: 320,
      regularPrice: 380,
      category: ART.key,
      photo: 'books_stationery/colour-pencils.webp',
      addedDaysAgo: 5,
    },
    {
      key: 'books-gel-pen-set',
      name: { bn: 'জেল পেন সেট, ১২ রং', en: 'Gel pen set, 12 colours' },
      description: {
        bn: 'মসৃণ লেখার রঙিন জেল পেন, নোট আর জার্নালের জন্য।',
        en: 'Smooth colourful gel pens for notes and journals.',
      },
      price: 250,
      regularPrice: 300,
      category: PENS.key,
      photo: 'books_stationery/gel-pen-set.webp',
      addedDaysAgo: 0,
    },
    {
      key: 'books-story-books',
      name: { bn: 'গল্পের বই, ৫টির সেট', en: 'Story books, set of 5' },
      description: {
        bn: 'ছোটদের জন্য বাছাই করা ৫টি গল্পের বই, হার্ডকভার।',
        en: 'Five hand-picked story books for children, hardcover.',
      },
      price: 1250,
      regularPrice: 1500,
      category: BOOKS.key,
      photo: 'books_stationery/story-books.webp',
      addedDaysAgo: 8,
    },
    {
      key: 'books-geometry-box',
      name: { bn: 'জ্যামিতি বক্স', en: 'Geometry box' },
      description: {
        bn: 'কম্পাস, চাঁদা, সেট স্কয়ার আর স্কেল, এক বক্সে।',
        en: 'Compass, protractor, set squares and a ruler in one box.',
      },
      price: 180,
      regularPrice: null,
      category: SCHOOL.key,
      photo: 'books_stationery/geometry-box.webp',
      addedDaysAgo: 12,
    },
    {
      key: 'books-calculator',
      name: { bn: 'ক্যালকুলেটর', en: 'Calculator' },
      description: {
        bn: 'বড় ডিসপ্লের ১২ ডিজিট ক্যালকুলেটর, দোকান আর অফিসের জন্য।',
        en: 'A 12-digit calculator with a big display, for shop and office.',
      },
      price: 450,
      regularPrice: null,
      category: OFFICE.key,
      photo: 'books_stationery/calculator.webp',
      addedDaysAgo: 15,
    },
    {
      key: 'books-hardcover-diary',
      name: { bn: 'হার্ডকভার ডায়েরি', en: 'Hardcover diary' },
      description: {
        bn: 'ইলাস্টিক বাঁধনের হার্ডকভার ডায়েরি, রিবন বুকমার্ক।',
        en: 'A hardcover diary with an elastic band and a ribbon bookmark.',
      },
      price: 350,
      regularPrice: 420,
      category: NOTEBOOKS.key,
      photo: 'books_stationery/hardcover-diary.webp',
      addedDaysAgo: 3,
    },
    {
      key: 'books-watercolour-set',
      name: { bn: 'ওয়াটার কালার সেট, ২৪ রং', en: 'Watercolour set, 24 colours' },
      description: {
        bn: 'তুলিসহ ওয়াটার কালার কেক, নতুন শেখার জন্য ভালো।',
        en: 'Watercolour cakes with a brush, good for beginners.',
      },
      price: 550,
      regularPrice: 650,
      category: ART.key,
      photo: 'books_stationery/watercolour-set.webp',
      addedDaysAgo: 10,
    },
    {
      key: 'books-ballpen-pack',
      name: { bn: 'বলপেন, ১০টির প্যাক', en: 'Ballpoint pens, pack of 10' },
      description: {
        bn: 'মসৃণ লেখার বলপেন, নীল কালি।',
        en: 'Smooth-writing ballpoint pens in blue ink.',
      },
      price: 100,
      regularPrice: null,
      category: PENS.key,
      photo: 'books_stationery/ballpen-pack.webp',
      addedDaysAgo: 20,
    },
    {
      key: 'books-sticky-notes',
      name: { bn: 'স্টিকি নোট', en: 'Sticky notes' },
      description: {
        bn: '৪ রঙের স্টিকি নোট, প্রতি রঙে ১০০ পাতা।',
        en: 'Sticky notes in four colours, 100 sheets each.',
      },
      price: 120,
      regularPrice: null,
      category: OFFICE.key,
      photo: 'books_stationery/sticky-notes.webp',
      addedDaysAgo: 25,
    },
    {
      key: 'books-pencil-box',
      name: { bn: 'টিনের পেন্সিল বক্স, রং পেন্সিলসহ', en: 'Pencil tin with colour pencils' },
      description: {
        bn: '৩৬টি রং পেন্সিলসহ মেটাল টিনের বক্স।',
        en: 'A metal tin with 36 colour pencils.',
      },
      price: 480,
      regularPrice: null,
      category: SCHOOL.key,
      photo: 'books_stationery/pencil-box.webp',
      addedDaysAgo: 18,
    },
    {
      key: 'books-open-book',
      name: { bn: 'ইংরেজি শেখার বই', en: 'English learning book' },
      description: {
        bn: 'সহজ বাংলায় ইংরেজি গ্রামার আর কথা বলা, অনুশীলনসহ।',
        en: 'English grammar and speaking in easy Bangla, with practice.',
      },
      price: 280,
      regularPrice: null,
      category: BOOKS.key,
      photo: 'books_stationery/open-book.webp',
      addedDaysAgo: 22,
    },
    {
      key: 'books-sketchbook',
      name: { bn: 'স্কেচবুক, A4', en: 'Sketchbook, A4' },
      description: {
        bn: 'পেন্সিল আর রঙের জন্য মোটা কাগজের স্কেচবুক।',
        en: 'A thick-paper sketchbook for pencil and paint.',
      },
      price: 280,
      regularPrice: null,
      category: NOTEBOOKS.key,
      photo: 'books_stationery/sketchbook.webp',
      addedDaysAgo: 28,
    },
    {
      key: 'books-marker-set',
      name: { bn: 'মার্কার সেট, ১২ রং', en: 'Marker set, 12 colours' },
      description: {
        bn: 'দুই মাথার রঙিন মার্কার, আঁকা আর লেখার জন্য।',
        en: 'Twin-tip colour markers for drawing and lettering.',
      },
      price: 350,
      regularPrice: 420,
      category: ART.key,
      photo: 'books_stationery/marker-set.webp',
      addedDaysAgo: 14,
    },
    {
      key: 'books-pencil-eraser',
      name: { bn: 'পেন্সিল, ইরেজার ও শার্পনার', en: 'Pencil, eraser and sharpener' },
      description: {
        bn: 'স্কুলের জন্য পেন্সিল, ইরেজার আর শার্পনারের সেট।',
        en: 'A pencil, eraser and sharpener set for school.',
      },
      price: 90,
      regularPrice: null,
      category: SCHOOL.key,
      photo: 'books_stationery/pencil-eraser.webp',
      addedDaysAgo: 6,
    },
    {
      key: 'books-colouring-book',
      name: { bn: 'বাচ্চাদের রং করার বই', en: 'Kids colouring book' },
      description: {
        bn: '৪০ পাতার রং করার বই, সাথে ক্রেয়ন।',
        en: 'A 40-page colouring book with crayons.',
      },
      price: 180,
      regularPrice: null,
      category: BOOKS.key,
      photo: 'books_stationery/colouring-book.webp',
      addedDaysAgo: 1,
    },
    {
      key: 'books-fountain-pen',
      name: { bn: 'ফাউন্টেন পেন', en: 'Fountain pen' },
      description: {
        bn: 'মেটাল নিবের ফাউন্টেন পেন, কালির কার্টিজসহ।',
        en: 'A fountain pen with a metal nib and ink cartridges.',
      },
      price: 450,
      regularPrice: null,
      category: PENS.key,
      photo: 'books_stationery/fountain-pen.webp',
      addedDaysAgo: 30,
      left: 3,
    },
    {
      key: 'books-stapler',
      name: { bn: 'স্টেপলার', en: 'Stapler' },
      description: {
        bn: 'মজবুত স্টেপলার, এক বক্স পিনসহ।',
        en: 'A sturdy stapler with a box of staples.',
      },
      price: 220,
      regularPrice: null,
      category: OFFICE.key,
      photo: 'books_stationery/stapler.webp',
      addedDaysAgo: 35,
    },
    {
      key: 'books-paint-brushes',
      name: { bn: 'পেইন্ট ব্রাশ সেট, ৬টি', en: 'Paint brush set, 6 brushes' },
      description: {
        bn: 'নানা সাইজের ৬টি পেইন্ট ব্রাশ।',
        en: 'Six paint brushes in different sizes.',
      },
      price: 250,
      regularPrice: null,
      category: ART.key,
      photo: 'books_stationery/paint-brushes.webp',
      addedDaysAgo: 40,
    },
    {
      key: 'books-file-folder',
      name: { bn: 'ফাইল ফোল্ডার', en: 'File folder' },
      description: {
        bn: 'ইলাস্টিক বাঁধনের পেপার ফাইল, কাগজপত্র গুছিয়ে রাখুন।',
        en: 'A paper file with an elastic band to keep papers tidy.',
      },
      price: 60,
      regularPrice: null,
      category: OFFICE.key,
      photo: 'books_stationery/file-folder.webp',
      addedDaysAgo: 45,
      option: samplePriced(PACK, [
        ['১টি', '1 folder', 60],
        ['১০টি', '10 folders', 550],
      ]),
      left: 0,
    },
  ],
};

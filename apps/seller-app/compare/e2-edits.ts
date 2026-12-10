/**
 * E2's changes to the sketch's screens before they are drawn (docs/brand/lytro-seller-app-v2.html: F-18…F-27, F-30,
 * G-34…G-37, C-06, C-08…C-10): what is built otherwise on purpose, each named in the PR -- mostly the web's own words
 * where the sketch draws others, and the web's parts the sketch leaves out. Runs in the page (Playwright's evaluate),
 * so it carries everything it uses.
 */
export function e2Edit(id: string): void {
  const phone = document.querySelector<HTMLElement>(`.device[data-id="${id}"] .phone`);
  if (!phone) return;
  const all = (selector: string): HTMLElement[] =>
    Array.from(phone.querySelectorAll<HTMLElement>(selector));
  /** The innermost element whose words are these. */
  const leaf = (text: string): HTMLElement | undefined =>
    all('div, span, label, b')
      .filter((node) => node.textContent.trim() === text)
      .sort((a, b) => a.querySelectorAll('*').length - b.querySelectorAll('*').length)[0];
  const swap = (from: string, to: string): void => {
    const node = leaf(from);
    if (node) node.innerHTML = to;
  };
  const drop = (text: string, selector = 'div'): void => {
    all(selector)
      .filter((node) => node.textContent.trim() === text)
      .sort((a, b) => a.querySelectorAll('*').length - b.querySelectorAll('*').length)[0]
      ?.remove();
  };
  /** The innermost element that passes the test (an outer box holds the same words). */
  const inner = (selector: string, test: (node: HTMLElement) => boolean): HTMLElement | undefined =>
    all(selector)
      .filter(test)
      .sort((a, b) => a.querySelectorAll('*').length - b.querySelectorAll('*').length)[0];
  const n = (digits: string): string => `<span class="num">${digits}</span>`;
  const sketch = (code: string): string =>
    // eslint-disable-next-line @typescript-eslint/no-implied-eval
    (new Function(`return ${code}`) as () => string)();
  const row = (title: string): HTMLElement | undefined =>
    all('.li').find((li) => li.querySelector('.h')?.textContent.trim() === title);
  const setRow = (title: string, next: string | null, sub: string | null): void => {
    const li = row(title);
    if (!li) return;
    const head = li.querySelector<HTMLElement>('.h');
    if (head && next !== null) head.innerHTML = next;
    const line = li.querySelector<HTMLElement>('.s');
    if (line && sub !== null) line.innerHTML = sub;
  };
  /** The sketch's own `.tf` label, as the app's field names it. */
  const label = (from: string, to: string): void => {
    const found = all('.tf label').find((node) => node.textContent.trim() === from);
    if (found) found.textContent = to;
  };

  switch (id) {
    // F-22: the web's words (sfLink, sfShare, sfOpen, sfSwitch, sfSwitchOn, sDesign, sdRowLine, sdTheme, dmRowWait).
    case 'F-22': {
      swap('আপনার দোকানের লিংক', 'আপনার স্টোরফ্রন্ট');
      const open = leaf('দোকানটা দেখুন');
      if (open) {
        open.textContent = 'শেয়ার';
        open.insertAdjacentHTML('afterend', '<span class="btn sm o">খুলুন</span>');
      }
      setRow('দোকান চালু', 'স্টোরফ্রন্ট চালু', 'লিংকটা যে খুলবে সে-ই আপনার শপ দেখবে।');
      setRow('ডিজাইন', 'স্টোরফ্রন্ট ডিজাইন', 'থিম, লোগো আর আইকন, হোম পেজের সেকশন');
      setRow('থিম বাছাই', null, 'থিম: রাজকীয়');
      setRow('নিজের ডোমেইন', null, 'meghfashion.com · রেকর্ডের অপেক্ষায়');
      break;
    }
    // F-23: the five real themes (validators' STOREFRONT_THEMES), each drawn in its hero colour and accent; under them
    // the chosen theme's three colour sets, and the web's note; "রাজকীয় থিম নিন".
    case 'F-23': {
      const themes: [string, string, string][] = [
        ['রাজকীয়', '#1c1915', '#c8a14b'],
        ['সতেজ', '#fff8ec', '#f08a1c'],
        ['উজ্জ্বল', '#e8efff', '#ffc61a'],
        ['কোমল', '#fde4ee', '#f2639e'],
        ['স্টুডিও', '#13213c', '#c9583a'],
      ];
      const grid = all('div').find((node) => node.style.gridTemplateColumns === '1fr 1fr');
      Array.from(grid?.children ?? []).forEach((tile, at) => {
        const theme = themes[at];
        if (!theme || !(tile instanceof HTMLElement)) return;
        const picture = tile.children[0] as HTMLElement | undefined;
        if (picture) {
          picture.style.background = theme[1];
          const pill = picture.children[1] as HTMLElement | undefined;
          if (pill) pill.style.background = theme[2];
        }
        const name = tile.children[1] as HTMLElement | undefined;
        if (name?.firstChild) name.firstChild.textContent = theme[0];
      });
      const note = leaf('থিম বদলালে আপনার লেখা আর ছবি থাকে; শুধু চেহারা বদলায়।');
      if (note) {
        note.innerHTML =
          'প্রতিটি থিম আলাদা চেহারা: ফন্ট, রং, হিরো, ক্যাটাগরি আর কার্ডের ধরন। থিম বদলালে লেখা, ছবি আর সেকশন থাকে, শুধু চেহারা বদলায়। প্রতি থিমে 3টি রঙের সেট ফ্রি; নিজের রং আর ফন্ট ব্র্যান্ড আইডেন্টিটি অ্যাড-অনে।';
        const dots = ['#c8a14b', '#d79aa3', '#1f6f5c']
          .map(
            (swatch, at) =>
              `<span style="width:30px;height:30px;border-radius:50%;display:flex;align-items:center;justify-content:center;${at === 0 ? 'box-shadow:inset 0 0 0 2px #006b63' : ''}"><i style="width:22px;height:22px;border-radius:50%;background:${swatch}"></i></span>`,
          )
          .join('');
        note.insertAdjacentHTML(
          'beforebegin',
          `<div style="display:flex;align-items:center;gap:10px;padding:14px 20px 6px"><span style="flex:1;font-size:13px;font-weight:700;color:#3a4644">রাজকীয় · রঙের সেট ${n('1')}</span>${dots}</div>`,
        );
        note.style.padding = '0 20px 8px';
      }
      // The theme in use can't be taken again: its button is off (the kit's 0.45).
      const take = leaf('এই থিম নিন');
      if (take) {
        take.textContent = 'রাজকীয় থিম নিন';
        take.style.opacity = '0.45';
      }
      break;
    }
    // F-24, F-25, F-27: the web's section names and lines (sdK*, sdSum*), its lead (sdSectionsSub), the logo row's line,
    // "সব প্রোডাক্ট" after the last row of products (SB-32), সেকশন যোগ করুন and প্রকাশ করুন.
    case 'F-24':
    case 'F-25':
    case 'F-27': {
      const tab = phone.querySelector<HTMLElement>('.tab .t');
      if (tab) tab.textContent = 'স্টোরফ্রন্ট ডিজাইন';
      swap(
        'ধরে টেনে সাজান · চাপলে এডিট',
        'উপর থেকে নিচে, যেমন ক্রেতা দেখবে। “অটো” মানে দোকানের তথ্য থেকে নিজে ভরে যায়।',
      );
      setRow('লোগো ও আইকন', null, 'মেঘ ফ্যাশন · সব প্ল্যানে');
      setRow('ঘোষণা বার', 'ঘোষণার লাইন', `${n('2')}টি লাইন, দুটো করে ঘোরে`);
      setRow('বড় ব্যানার', 'হিরো স্লাইড', `${n('3')}টি স্লাইড · নিজের ছবি`);
      setRow('ক্যাটাগরি অনুযায়ী কিনুন', 'ক্যাটাগরি', 'অটো: সব ক্যাটাগরি · গোল ছবি');
      setRow('নতুন প্রোডাক্ট', 'নতুন এসেছে', `অটো: নতুন ${n('8')}টি প্রোডাক্ট · গ্রিড`);
      setRow('কাস্টমারের কথা', 'ক্রেতাদের কথা', 'বন্ধ');
      setRow('আমাদের কথা', 'দোকানের কথা', '“শপের গল্প”');
      // Where the home puts it (SB-32): after the last row of products shown, so before the story (the quotes are off).
      row('দোকানের কথা')?.insertAdjacentHTML(
        'beforebegin',
        `<div class="li" style="padding:9px 16px"><span style="width:18px"></span><div class="tx"><div class="h" style="font-size:15px">সব প্রোডাক্ট</div><div class="s">সব সময় শেষে থাকে, বাকি সব প্রোডাক্ট এখানে</div></div><span style="width:30px;height:30px;border-radius:8px;background:#eef5f3;display:flex;align-items:center;justify-content:center;color:#3a4644">${sketch("ic('lock', 'xs')")}</span></div>`,
      );
      const add = all('span.btn').find((node) => node.textContent.trim() === 'সেকশন যোগ');
      if (add?.lastChild) add.lastChild.textContent = 'সেকশন যোগ করুন';
      // The draft's own link under the list (the web's খসড়া বাদ দিন).
      add?.parentElement?.insertAdjacentHTML(
        'afterend',
        '<div style="padding:8px 8px 0"><span class="tbtn" style="display:inline-flex;height:48px;align-items:center;padding:0 22px;font-size:15px">খসড়া বাদ দিন</span></div>',
      );
      swap('পাবলিশ করুন', 'প্রকাশ করুন');
      if (id === 'F-25') {
        swap(`বড় ব্যানার · স্লাইড ${n('1')}`, `হিরো স্লাইড · স্লাইড ${n('1')}`);
        const title = all('div').find(
          (node) => node.textContent.trim() === 'বড় ব্যানার · স্লাইড 1',
        );
        if (title) title.innerHTML = `হিরো স্লাইড · স্লাইড ${n('1')}`;
        label('ছোট লেখা', 'ছোট লেখা (ঐচ্ছিক)');
        label('বাটন', 'বোতামের লেখা');
        const button = all('.tf').find((node) => node.textContent.includes('কালেকশন দেখুন →'));
        if (button?.lastChild) button.lastChild.textContent = 'কালেকশন দেখুন';
        swap('ঠিক আছে', 'হয়েছে');
      }
      if (id === 'F-27') {
        const dialog = all('div').find((node) => node.style.transform === 'translateY(-50%)');
        if (dialog) {
          const [head, body, buttons] = Array.from(dialog.children) as HTMLElement[];
          if (head) head.textContent = 'প্রকাশ করবেন?';
          if (body)
            body.textContent =
              'ক্রেতারা এক মিনিটের মধ্যে নতুন ডিজাইন দেখবে। পছন্দ না হলে “আগের ডিজাইনে ফিরুন” এক চাপে।';
          buttons?.insertAdjacentHTML(
            'beforebegin',
            `<div style="display:flex;flex-direction:column;gap:8px;padding-top:18px;font-size:13.5px"><div style="display:flex;gap:10px;align-items:center"><span style="color:#006b63">${sketch("ic('add', 'xs')")}</span>“দোকানের কথা” যোগ হয়েছে</div></div>`,
          );
          const first = buttons?.children[0];
          if (first) first.textContent = 'প্রকাশ করুন';
          const second = buttons?.children[1];
          if (second) second.textContent = 'ক্যানসেল';
        }
      }
      break;
    }
    // F-26: the main colour's own shades (the web's BRAND_PALETTES), the fonts for headings and body text as the web
    // names them, the logo row's line (sdLogoSub), and the dark logo and icon rows; the state's line under the switch.
    case 'F-26': {
      const swatches = all('span').filter(
        (node) =>
          node.style.width === '40px' &&
          node.style.borderRadius === '50%' &&
          node.style.background !== '',
      );
      ['#16213e', '#0f6e6a', '#1d4ed8', '#6b2d6b', '#8a1c2b'].forEach((colour, at) => {
        const swatch = swatches[at];
        if (swatch) swatch.style.background = colour;
      });
      const fonts = all('div').find((node) => node.textContent.trim() === 'ফন্ট');
      const chips = fonts?.nextElementSibling as HTMLElement | null | undefined;
      if (fonts && chips) {
        const line = (on: string): string =>
          ['Noto Sans Bengali', 'Hind Siliguri', 'Anek Bangla', 'Baloo Da 2']
            .map((name) =>
              name === on
                ? `<span class="chip on">${sketch("ic('check', 'xs')")}${name}</span>`
                : `<span class="chip">${name}</span>`,
            )
            .join('');
        chips.outerHTML = `<div style="padding:0 20px 6px;font-size:12.5px;color:#3a4644">হেডিং</div><div style="display:flex;gap:8px;padding:0 16px 10px;white-space:nowrap;overflow:hidden">${line('Hind Siliguri')}</div><div style="padding:0 20px 6px;font-size:12.5px;color:#3a4644">বডি টেক্সট</div><div style="display:flex;gap:8px;padding:0 16px 10px;white-space:nowrap;overflow:hidden">${line('Hind Siliguri')}</div>`;
      }
      setRow('লোগো ও আইকন', null, 'দোকানের সব পেজের উপরে, ফুটারে আর অর্ডারের পেজে।');
      const ok = inner(
        'div',
        (node) =>
          node.textContent.includes('ব্র্যান্ড অ্যাড-অন চালু।') &&
          node.style.borderRadius === '12px',
      );
      ok?.remove();
      // The web's dark-ground logo and square icon (BRN-02), each uploaded with its own button.
      const picture = (title: string, hint: string): string =>
        `<div class="li" style="padding:9px 16px"><div style="width:40px;height:40px;border-radius:10px;background:#e8efed;flex:none"></div><div class="tx"><div class="h" style="font-size:15px">${title}</div><div class="s">${hint}</div></div><span class="btn sm o">আপলোড</span></div>`;
      row('লোগো ও আইকন')?.insertAdjacentHTML(
        'afterend',
        picture(
          'গাঢ় ব্যাকগ্রাউন্ডের লোগো',
          'স্টোরফ্রন্টের ফুটারের মতো গাঢ় জায়গায় দেখায়। স্বচ্ছ ব্যাকগ্রাউন্ডে সাদা বা হালকা রঙের লোগো সবচেয়ে ভালো লাগে।',
        ) +
          picture(
            'চৌকো আইকন',
            `ইনস্টল করা অ্যাপ আর ব্রাউজার ট্যাবের আইকন। চৌকো, অন্তত ${n('512')} × ${n('512')} px।`,
          ) +
          // The polish: the web's corners (brShape) next, as built, the soft ones chosen.
          `<div style="padding:0 20px 6px;font-size:14px;font-weight:700">কোণা</div><div style="display:flex;margin:0 16px 14px;border:1px solid var(--outline);border-radius:20px;overflow:hidden">${['চৌকো', '✓ নরম', 'গোল'].map((word, at) => `<span style="flex:1;text-align:center;padding:9px 0;font-size:14px;font-weight:600;${at === 1 ? 'background:#cde8e3;color:#06201c' : ''}">${word}</span>`).join('')}</div>`,
      );
      break;
    }
    // F-30: the web's field (dmField), its records note (dmAddThese, dmNoCname), the waiting line and its hint
    // (dmWaiting, dmWaitHint), and the twin's records apart, optional (dmTwinT, dmTwinHint); সরিয়ে দিন.
    case 'F-30': {
      label('ডোমেইন', 'আপনার ডোমেইন');
      // The app keeps 10dp under the bar for the first field's label (the polish).
      const field = all('.tf')[0];
      if (field) field.style.marginTop = '10px';
      const note = inner(
        'div',
        (node) =>
          node.textContent.trim().startsWith('ডোমেইনের DNS-এ এই রেকর্ডগুলো দিন।') &&
          node.children.length === 2,
      );
      const words = note?.lastElementChild as HTMLElement | null | undefined;
      if (words)
        words.innerHTML =
          'ডোমেইন যেখান থেকে কিনেছেন, সেখানে এই রেকর্ডগুলো যোগ করুন<div style="font-size:12.5px;margin-top:2px">www-এর জন্যও A রেকর্ড দিন, CNAME নয়। www-এ আগে থেকে CNAME থাকলে সেটা মুছে দিন।</div>';
      const table = all('div').find(
        (node) =>
          node.style.borderRadius === '12px' &&
          node.children.length === 2 &&
          node.textContent.includes('169.40.116.71'),
      );
      // The polish: each record copies with a tap, its mark at the row's end (as built).
      // eslint-disable-next-line @typescript-eslint/no-implied-eval
      const copy = (new Function("return ic('copy', 'xs', 'color:#3a4644')") as () => string)();
      for (const record of Array.from(table?.children ?? [])) {
        if (!(record instanceof HTMLElement)) continue;
        record.style.gridTemplateColumns = '44px 60px 1fr 16px';
        record.insertAdjacentHTML('beforeend', copy);
      }
      const www = table?.children[1] as HTMLElement | undefined;
      www?.remove();
      const status = inner('div', (node) => node.textContent.includes('রেকর্ডের অপেক্ষায় ·'));
      if (status) {
        status.style.alignItems = 'flex-start';
        const icon = status.firstElementChild?.outerHTML ?? '';
        status.innerHTML = `${icon}<div style="flex:1"><div style="font-weight:600">রেকর্ডের অপেক্ষায়</div><div style="font-size:13px;color:#3a4644">আমরা প্রতি ${n('10')} মিনিটে চেক করি। সাধারণত কয়েক মিনিট থেকে কয়েক ঘণ্টা লাগে।</div></div>`;
        status.insertAdjacentHTML(
          'afterend',
          `<div style="padding:14px 20px 8px"><div style="font-size:14px;font-weight:700">www.meghfashion.com-ও চালাতে চাইলে</div><div style="font-size:13px;color:#3a4644">এটা দিলে www.meghfashion.com খুললেও meghfashion.com-এ নিয়ে যাবে।</div></div><div style="margin:0 16px 12px;border-radius:12px;background:#fff;overflow:hidden">${www?.outerHTML ?? ''}</div>`,
        );
      }
      swap('ডোমেইন সরান', 'সরিয়ে দিন');
      break;
    }
    // G-37: the web's title (sProductList) and pane line (plPane).
    case 'G-37': {
      const tab = phone.querySelector<HTMLElement>('.tab .t');
      if (tab) tab.textContent = 'প্রোডাক্ট লিস্ট';
      swap('দোকানে যে ক্রমে দেখাবে · চেপে ধরে টেনে সরান', 'দোকানে যে ক্রমে দেখাবে · টেনে সরান');
      // Nothing moved yet, so ক্রম সেভ করুন is off (the kit's 0.45).
      const save = leaf('ক্রম সেভ করুন');
      if (save) save.style.opacity = '0.45';
      break;
    }
    // F-18: the web's longer lines (fcNever, fcAdvancedD).
    case 'F-18': {
      swap(
        'আপনি পেজের অ্যাডমিন হলে কাজ করবে। আমরা আপনার প্রোফাইল বা মেসেজ পড়ি না।',
        'আপনি পেজের অ্যাডমিন হলে কাজ করবে। আমরা আপনার প্রোফাইল, মেসেজ বা অন্য কারো পেজ পড়ি না। যখন খুশি ডিসকানেক্ট করা যায়।',
      );
      swap(
        'পিক্সেল আইডি, Conversions API টোকেন আর ক্যাটালগ ফিড লিংক',
        'পিক্সেল আইডি, Conversions API টোকেন আর ক্যাটালগ ফিড লিংক নিজে বসান — যেমন এখন',
      );
      break;
    }
    // F-19: the web's line in Latin digits.
    case 'F-19':
      break;
    // F-20: each part ticked as the web draws it, the pixel's ID named, and the feed Lytro added (fcFeedTitle, fcFeedP).
    case 'F-20': {
      // The polish: the tick as the app's (Material's check, the sketch's own ic('check')), and the web's date with its
      // year.
      // eslint-disable-next-line @typescript-eslint/no-implied-eval
      const check = (new Function("return ic('check', 'xs')") as () => string)();
      for (const tag of all('.st')) {
        tag.outerHTML = `<span style="width:24px;height:24px;border-radius:50%;background:#dcf2dc;color:#14521a;display:flex;align-items:center;justify-content:center;flex:none">${check}</span>`;
      }
      for (const line of all('div.muted')) {
        if (line.textContent.trim() === 'ফেসবুক পেজ · কানেক্ট হয়েছে 3 ডিসেম্বর')
          line.innerHTML = `ফেসবুক পেজ · কানেক্ট হয়েছে ${n('3')} ডিসেম্বর ${n('2026')}`;
      }
      setRow('পিক্সেল', null, `${n('1234567890123456')} · ব্রাউজার থেকে ইভেন্ট যাচ্ছে`);
      const leave = all('span.btn').find((node) => node.textContent.trim() === 'ডিসকানেক্ট');
      leave?.parentElement?.insertAdjacentHTML(
        'beforebegin',
        '<div style="margin:12px 16px;padding:10px 12px;border-radius:12px;background:#eef5f3"><div style="font-size:12px;color:#3a4644">ক্যাটালগ ফিড লিংক · ক্যাটালগে যোগ করা</div><div style="display:flex;gap:8px;align-items:center"><span style="flex:1;font:13.5px Roboto;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">megh-fashion.lytro.app/feed/meta.xml</span><span class="tbtn">কপি</span></div><div style="font-size:12.5px;color:#3a4644">কানেক্ট করার সময় লিট্রো এটা আপনার ক্যাটালগে প্রতি ঘণ্টায় পড়ার জন্য যোগ করেছে। নিজে কিছু করতে হবে না।</div></div>',
      );
      break;
    }
    // F-21: the web's fields (adPixel with its state, adCapi, adCapiHelp) and its feed card (fdTitle, fdSince, fdLead).
    case 'F-21': {
      drop('Facebook কানেক্ট করলে এগুলো নিজে বসে যায়। নিজে বসাতে চাইলে এখানে দিন।');
      label('পিক্সেল আইডি', 'Meta Pixel ID');
      const pixel = all('.tf').find((node) => node.textContent.includes('Meta Pixel ID'));
      pixel?.insertAdjacentHTML(
        'beforeend',
        '<span class="help" style="bottom:-19px">যুক্ত</span>',
      );
      // With the line above gone, the app keeps 10dp under the bar for the field's label (the polish).
      if (pixel) {
        pixel.style.marginTop = '10px';
        pixel.style.marginBottom = '28px';
      }
      const token = all('.tf').find((node) => node.textContent.includes('Conversions API টোকেন'));
      token?.insertAdjacentHTML(
        'afterend',
        '<div style="padding:0 20px 8px;font-size:12.5px;color:#3a4644">টোকেন সেভ করার পর আর দেখানো হবে না।</div>',
      );
      const feed = all('div').find(
        (node) => node.textContent.trim() === 'ক্যাটালগ ফিড লিংক' && node.children.length === 0,
      );
      if (feed) {
        feed.textContent = 'Meta ক্যাটালগ ফিড';
        feed.parentElement?.insertAdjacentHTML(
          'beforeend',
          `<div style="font-size:12px;color:#3a4644">লিংক বানানো ${n('3')} ডিসেম্বর ${n('2026')}</div>`,
        );
      }
      // The web's steps in Commerce Manager (fdSteps, fdS1…fdS4) and নতুন লিংক, under the feed's line.
      const lead = inner('div', (node) =>
        node.textContent.trim().startsWith('Commerce Manager-এ এই লিংক দিলে'),
      );
      const steps = [
        'Catalog → Data sources → Add items → Data feed',
        '"Use a URL" বেছে লিংকটা দিন, "Hourly" রাখুন',
        'Currency BDT রাখুন',
        'প্রথম সিঙ্কের পর শপে ভ্যারিয়েন্টগুলো মিলিয়ে দেখুন',
      ]
        .map(
          (step, at) =>
            `<div style="display:flex;gap:10px;padding:4px 20px;font-size:14px"><span style="width:22px;height:22px;border-radius:50%;background:#161d1c;color:#fff;font-size:12px;font-weight:700;display:flex;align-items:center;justify-content:center;flex:none">${n(String(at + 1))}</span><span style="flex:1">${step}</span></div>`,
        )
        .join('');
      lead?.insertAdjacentHTML(
        'afterend',
        `<div style="padding:10px 20px 6px;font-size:13px;font-weight:700;color:#3a4644">Commerce Manager-এ যা করবেন</div>${steps}<div style="padding:0 16px 8px"><span class="btn sm o">নতুন লিংক</span></div>`,
      );
      break;
    }
    // G-35: the web's lead (staffPwLead: সেট করুন).
    case 'G-35':
      swap(
        'শপের মালিক আপনাকে একটা অস্থায়ী পাসওয়ার্ড দিয়েছেন। চালিয়ে যেতে নিজের পাসওয়ার্ড দিন।',
        'শপের মালিক আপনাকে একটা অস্থায়ী পাসওয়ার্ড দিয়েছেন। চালিয়ে যেতে নিজের পাসওয়ার্ড সেট করুন।',
      );
      break;
    // G-36: the web's lead after a reset (pwLeadReq).
    case 'G-36':
      swap(`${n('01711234567')} নম্বরের কোড মিলেছে।`, 'এগিয়ে যেতে একটা নতুন পাসওয়ার্ড লাগবে।');
      for (const line of all('div')) {
        if (
          line.children.length === 1 &&
          line.textContent.trim() === '01711234567 নম্বরের কোড মিলেছে।'
        )
          line.textContent = 'এগিয়ে যেতে একটা নতুন পাসওয়ার্ড লাগবে।';
      }
      break;
    // C-06: the web's title (fpTitle) and its line (fpSame).
    case 'C-06':
      swap('পাসওয়ার্ড ভুলে গেছেন?', 'পাসওয়ার্ড রিসেট করুন');
      swap(
        'এই নম্বরে অ্যাকাউন্ট থাকলে কোড চলে যাবে। স্টাফ হলে শপের মালিককে বলুন, তিনি নতুন পাসওয়ার্ড দিতে পারবেন।',
        'এই নম্বরে অ্যাকাউন্ট থাকলে কোড চলে যাবে। কোড না এলে নম্বরটা আবার দেখুন।',
      );
      break;
    // C-08: the web's picker (shopsTitle, the role alone, no count, no "new shop"); each shop's tile in its own colour.
    case 'C-08': {
      swap('কোন শপে ঢুকবেন?', 'কোন শপে যাবেন?');
      const count = inner('div', (node) => node.textContent.trim() === 'আপনার নম্বরে 3টা শপ আছে');
      count?.remove();
      for (const badge of all('.cnt')) badge.remove();
      all('span.btn')
        .find((node) => node.textContent.includes('নতুন শপ খুলুন'))
        ?.parentElement?.remove();
      drop('পরে মেনু থেকে যেকোনো সময় শপ বদলাতে পারবেন');
      const role = inner('div', (node) => node.textContent.includes('স্টাফ · অর্ডার দেখেন'));
      if (role) role.textContent = role.textContent.replace('স্টাফ · অর্ডার দেখেন', 'স্টাফ');
      const tiles = ['megh', 'rodh-fashion', 'nayvella'];
      const colour = (slug: string): string => {
        let sum = 0;
        for (const character of slug) sum = (sum * 31 + (character.codePointAt(0) ?? 0)) % 9973;
        return (
          ['#0e6b66', '#7a4b9a', '#b5651d', '#1d4ed8', '#8a1c2b', '#1b5e3a'][sum % 6] ?? '#0e6b66'
        );
      };
      all('.li').forEach((li, at) => {
        const tile = li.firstElementChild as HTMLElement | null;
        const slug = tiles[at];
        if (tile && slug) tile.style.background = colour(slug);
      });
      break;
    }
    // C-09: the shop's name over the title, the web's words (csFirstTitle, csFirstLead, csReady, csYours, csStart), each
    // ready line on one line, the categories' line, and the courier.
    case 'C-09': {
      for (const photo of all('.ph')) photo.style.background = '#e8efed';
      const from = inner('div', (node) => node.textContent.trim() === 'লিট্রো টিম থেকে');
      if (from?.lastChild) from.lastChild.textContent = 'মেঘ ফ্যাশন';
      swap('লিট্রো আপনার জন্য এই শপ সাজিয়েছে', 'Lytro আপনার জন্য এই শপ সাজিয়েছে');
      swap(
        'আপনার ফেসবুক পেজের প্রোডাক্ট দিয়ে। দেখে নিন, তারপর শপটা আপনার করে নিন।',
        'আপনার ফেসবুক পেজের প্রোডাক্ট দিয়ে। দেখে নিন, তারপর শপটা আপনার।',
      );
      swap('যা রেডি আছে', 'তৈরি আছে');
      swap('যা আপনি নিজে দেবেন', 'যা শুধু আপনি দেবেন');
      const line = (from: string, to: string, sub: string | null): HTMLElement | undefined => {
        const li = all('.li').find((node) => node.querySelector('.h')?.textContent.trim() === from);
        const head = li?.querySelector<HTMLElement>('.h');
        if (head) head.innerHTML = to;
        const subLine = head?.nextElementSibling;
        if (subLine) {
          if (sub === null) subLine.remove();
          else subLine.innerHTML = sub;
        }
        return li;
      };
      const products = line(
        '12টা প্রোডাক্ট, ছবি আর দামসহ',
        `${n('12')}টি প্রোডাক্ট, ছবি, দাম, সাইজ আর স্টকসহ`,
        null,
      );
      products?.insertAdjacentHTML(
        'afterend',
        `<div class="li" style="padding:10px 0"><div class="lead" style="background:#cde8e3;color:#06201c;width:36px;height:36px">${sketch("ic('apps', 's')")}</div><div class="tx"><div class="h" style="font-size:15px">${n('4')}টি ক্যাটাগরি</div></div></div>`,
      );
      line('শপের ডিজাইন আর ব্যানার', 'শপের ডিজাইন আর লোগো', 'megh.lytro.app');
      line('ডেলিভারি চার্জ', 'ডেলিভারি চার্জ', null);
      const wallet = line('বিকাশ/নগদ নম্বর', 'বিকাশ/নগদ নম্বর, যেখানে টাকা আসবে', null);
      wallet?.insertAdjacentHTML(
        'afterend',
        `<div class="li" style="padding:10px 0"><div class="lead" style="background:#ffefcc;color:#5a3c00;width:36px;height:36px">${sketch("ic('truck', 's')")}</div><div class="tx"><div class="h" style="font-size:15px">কুরিয়ার সংযোগ</div></div></div>`,
      );
      swap('পরের ধাপ', 'শুরু করুন');
      break;
    }
    // C-10: the web's lead (csTermsLead), its password with the three rules (no strength bar, no phone box), the
    // terms (csTerms), the note (csTermsNote) and the button (csTake).
    case 'C-10': {
      swap(
        'এখন থেকে এই শপ শুধু আপনার। একটা নিজের পাসওয়ার্ড দিন, লিট্রোর দেওয়া অস্থায়ী পাসওয়ার্ড আর কাজ করবে না।',
        'নিজের পাসওয়ার্ড দিন; Lytro-র দেওয়া অস্থায়ী পাসওয়ার্ড আর কাজ করবে না।',
      );
      all('.tf')
        .find((node) => node.textContent.includes('ফোন নম্বর'))
        ?.remove();
      const bar = inner(
        'div',
        (node) => node.textContent.trim() === 'ভালো' && node.children.length > 3,
      );
      if (bar)
        bar.outerHTML = `<div style="padding:0 20px 14px;font-size:13.5px;line-height:1.9">${[`${n('8')} থেকে ${n('20')} অক্ষর`, 'অন্তত একটা সংখ্যা', 'আপনার ফোন নম্বর নয়'].map((rule) => `<div style="display:flex;gap:8px;align-items:center;color:#14521a">${sketch("ic('check', 'xs')")}${rule}</div>`).join('')}</div>`;
      const terms = inner(
        'div',
        (node) => node.textContent.includes('পড়েছি, মানছি।') && node.children.length === 2,
      );
      if (terms)
        terms.innerHTML =
          'আমি Lytro-র <span style="color:#006b63;text-decoration:underline">শর্তাবলি</span> আর <span style="color:#006b63;text-decoration:underline">প্রাইভেসি পলিসি</span> মেনে নিচ্ছি';
      swap(
        'শপ বুঝে নিলেই অর্ডার নেওয়া শুরু হবে, আর প্রতিটা নতুন অর্ডারে আপনার ফোনে SMS যাবে।',
        'অ্যাকাউন্ট খোলার সময় যেভাবে নেওয়া হয়, এখানেও তাই রেকর্ড হবে।',
      );
      swap('শপ বুঝে নিন', 'শপ নিন, অর্ডার নেওয়া শুরু করুন');
      break;
    }
    default:
      break;
  }
}

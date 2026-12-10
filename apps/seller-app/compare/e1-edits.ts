/**
 * E1's changes to the sketch's screens before they are drawn (docs/brand/lytro-seller-app-v2.html, F-01…F-38, O-25…O-27,
 * S-07): what is built otherwise on purpose, each named in the PR. Every edit runs in the page (Playwright's evaluate),
 * so it carries everything it uses.
 */

/**
 * F-01, F-02: the web's row words (menu `m*`, `s*D`, `ux2.m*S`; shell `sec*`, `s*`; tutorials `title`, `menuSub`) in
 * the sketch's groups. The menu's Facebook row is the web's বিজ্ঞাপন ও ফিড; ট্যাক্স shows its classes, as the web's row.
 */
export function e1Menu(id: string): void {
  const phone = document.querySelector<HTMLElement>(`.device[data-id="${id}"] .phone`);
  if (!phone) return;
  const row = (title: string): HTMLElement | undefined =>
    Array.from(phone.querySelectorAll<HTMLElement>('.li')).find(
      (li) => li.querySelector('.h')?.textContent === title,
    );
  const set = (title: string, next: string | null, sub: string | null): void => {
    const li = row(title);
    if (!li) return;
    const head = li.querySelector<HTMLElement>('.h');
    if (head && next !== null) head.textContent = next;
    if (sub === null) return;
    const line = li.querySelector<HTMLElement>('.s');
    if (line) line.textContent = sub;
    else head?.insertAdjacentHTML('afterend', `<div class="s">${sub}</div>`);
  };
  if (id === 'F-01') {
    set('টিম', null, '3/3 সিট');
    set('অ্যাক্টিভিটি', null, 'কে কী করেছে');
    set('ইউজেজ ও অ্যাড-অন', null, 'লিমিটের কতটা ব্যবহার হয়েছে');
    set('Lytro-র নোটিশ', 'নোটিশ', null);
    set('সেটিংস', null, 'শপ, ডেলিভারি, ব্র্যান্ড, API');
    set('Facebook ও Meta', 'বিজ্ঞাপন ও ফিড', 'Meta pixel, ক্যাটালগ ফিড');
    set('ভিডিও টিউটোরিয়াল', 'টিউটোরিয়াল', 'ভিডিও দেখে লিট্রো শিখুন');
    set('Lytro সাপোর্ট', null, 'WhatsApp বা কল · এখন খোলা');
    set('অ্যাকাউন্ট', null, 'লগইন ও সিকিউরিটি');
  }
  if (id === 'F-02') {
    set('শপের তথ্য', null, 'নাম, লোগো, ধরন, যোগাযোগ');
    set('ব্র্যান্ড আইডেন্টিটি', null, 'আপনার রং ও ফন্ট · অ্যাড-অন');
    set('ডেলিভারি', null, 'এলাকা ও চার্জ');
    set('কুরিয়ার', null, 'Steadfast, Pathao, RedX');
    set('পেমেন্ট মেথড', null, 'ওয়ালেট আর ব্যাংক অ্যাকাউন্ট');
    set('ট্যাক্স', null, 'স্ট্যান্ডার্ড VAT ডিফল্ট · 2টি ক্লাস');
    set('স্টোরফ্রন্ট', null, 'শপের লিংক, আর চালু বা বন্ধ');
    set('Facebook ও Meta', 'বিজ্ঞাপন ও ফিড', 'Meta pixel, ক্যাটালগ ফিড');
    set('লিসেনার ফোন', null, 'পেমেন্ট SMS মেলানো');
    set('API কী', null, 'আপনার ওয়েবসাইট বা অ্যাপের জন্য');
    set('ডেটা এক্সপোর্ট', null, 'CSV ও JSON');
  }
}

/**
 * F-03…F-07 as built (the web's team, team/roles and settings/shop):
 * - the team's lead is the web's "মালিকসহ Nটির মধ্যে Nটি সিট", and a row has the phone alone (the server keeps no last
 *   active time);
 * - F-04: the web's "স্টাফ যোগ করুন" sheet, its first password and its button;
 * - F-05: the web's 18 permissions under the sketch's groups and the web's fourth, with the ⋮ for rename and delete;
 * - F-06: the web's no-seat dialog (সিট কিনুন, প্ল্যান দেখুন);
 * - F-07: the web's labels and its line under the link.
 */
export function e1Team(id: string): void {
  const phone = document.querySelector<HTMLElement>(`.device[data-id="${id}"] .phone`);
  if (!phone) return;
  const all = (selector: string): HTMLElement[] =>
    Array.from(phone.querySelectorAll<HTMLElement>(selector));
  const sketch = (code: string): string =>
    // eslint-disable-next-line @typescript-eslint/no-implied-eval
    (new Function(`return ${code}`) as () => string)();
  const n = (digits: string): string => `<span class="num">${digits}</span>`;
  const label = (from: string, to: string): void => {
    const found = all('.tf label').find((node) => node.textContent === from);
    if (found) found.textContent = to;
  };
  if (id === 'F-03' || id === 'F-04' || id === 'F-06') {
    const lead = all('div').find(
      (node) =>
        node.children.length > 0 && node.textContent.endsWith('সিট ব্যবহার হচ্ছে (মালিকসহ)'),
    );
    if (lead) lead.innerHTML = `মালিকসহ ${n('3')}টির মধ্যে ${n('3')}টি সিট`;
    for (const line of all('.li .s')) line.innerHTML = line.innerHTML.replace(/ · .*$/, '');
  }
  if (id === 'F-04') {
    const sheet = phone.querySelector<HTMLElement>('.sheet');
    const [, title, lead] = Array.from(sheet?.children ?? []);
    if (title) title.textContent = 'স্টাফ যোগ করুন';
    if (lead)
      lead.textContent =
        'তিনি ফোন নম্বর আর এই প্রথম পাসওয়ার্ডে লগইন করবেন, তারপর নিজের পাসওয়ার্ড দেবেন।';
    label('নাম', 'নাম (অপশনাল)');
    label('অস্থায়ী পাসওয়ার্ড', 'প্রথম পাসওয়ার্ড');
    const button = all('.sheet .btn').find((node) => node.textContent === 'স্টাফ যোগ করুন');
    if (button) button.textContent = 'স্টাফ যোগ';
  }
  if (id === 'F-05') {
    phone
      .querySelector('.tab')
      ?.insertAdjacentHTML('beforeend', `<span class="ibtn">${sketch("ic('more')")}</span>`);
    const scroll = phone.querySelector<HTMLElement>('.scroll');
    for (const child of Array.from(scroll?.children ?? []).slice(2)) child.remove();
    const q = (text: string): string => JSON.stringify(text);
    const groups: [string, [string, boolean, string?][]][] = [
      [
        'অর্ডার',
        [
          ['অর্ডার দেখা', true],
          ['অর্ডার কনফার্ম, শিপ ও ক্যানসেল করা', true],
          ['ভুল অর্ডার ডিলিট করা', false],
          ['কাস্টমার দেখা', false],
          ['কাস্টমারের পাসওয়ার্ড দেওয়া ও তথ্য ডিলিট করা', false],
        ],
      ],
      [
        'প্রোডাক্ট',
        [
          ['প্রোডাক্ট দেখা', true],
          ['প্রোডাক্ট যোগ ও এডিট করা', false],
          ['স্টক দেখা', true],
          ['স্টক, কস্ট ও কেনাকাটা বদলানো', false],
        ],
      ],
      [
        'টাকা',
        [
          ['ক্রেডিট দেখা', false],
          ['ক্রেডিট টপ-আপ করা', false],
          ['প্ল্যান ও বিলিং দেখা', false],
          ['প্ল্যান, অ্যাড-অন ও প্যাকের পেমেন্ট করা', false, 'ক্রেডিট খরচ করে'],
        ],
      ],
      [
        'টিম ও শপ',
        [
          ['টিম দেখা', false],
          ['স্টাফ যোগ ও রোল বদলানো', false],
          ['অ্যাক্টিভিটি দেখা', false],
          ['শপ সেটিংস, ডেলিভারি ও ব্র্যান্ড বদলানো', false],
          ['API কী তৈরি ও ক্যানসেল করা', false],
        ],
      ],
    ];
    scroll?.insertAdjacentHTML(
      'beforeend',
      groups
        .map(
          ([title, rows]) =>
            sketch(`grp(${q(title)})`) +
            rows
              .map(([text, on, sub]) => sketch(`swRow(${q(text)}, ${q(sub ?? '')}, ${String(on)})`))
              .join(''),
        )
        .join(''),
    );
  }
  if (id === 'F-06') {
    const dialog = all('div').find((node) => node.style.transform === 'translateY(-50%)');
    const [title, body, buttons] = Array.from(dialog?.children ?? []);
    if (title) title.textContent = 'সিট খালি নেই';
    if (body)
      body.innerHTML = `মালিকসহ ${n('3')}টা সিটই ব্যবহার হচ্ছে। নতুন কাউকে যোগ করতে কাউকে ইনঅ্যাক্টিভ করুন, বা একটা সিট কিনুন (${n('৳149')}/মাস)।`;
    const [buy, plans] = Array.from(buttons?.children ?? []);
    if (buy) buy.textContent = 'সিট কিনুন';
    if (plans) plans.textContent = 'প্ল্যান দেখুন';
  }
  if (id === 'F-07') {
    label('ফোন নম্বর', 'সাপোর্ট ফোন');
    label('ঠিকানা', 'শপের ঠিকানা');
    label('ফেসবুক পেজের লিংক', 'Facebook পেজের লিংক');
    const line = all('div').find(
      (node) => node.children.length === 0 && node.textContent === 'লিংক এখন বদলানো যায় না',
    );
    if (line) line.textContent = 'লিংক একবারই ঠিক হয়; নাম বদলালেও বদলায় না।';
    const card = all('div').find(
      (node) => node.children.length > 0 && node.textContent === 'WhatsApp যোগ করুন',
    );
    if (card?.lastChild) card.lastChild.textContent = 'WhatsApp যোগ';
    const facebook = all('.tf').find((node) => node.textContent.includes('Facebook পেজের লিংক'));
    facebook?.insertAdjacentHTML(
      'afterend',
      sketch(
        `tfw('Messenger লিংক বা ইউজারনেম', '<span style="font-family:Roboto">m.me/ meghfashion</span>', false, 'var(--surface)')`,
      ) + sketch(`tfw('ইমেইল', '&nbsp;', false, 'var(--surface)')`),
    );
  }
}

/**
 * F-37b, F-38b as built (the web's settings/payment-methods): the web's lead, a bank with no account says so, the web's
 * cash-on-delivery line under the listener's note; the account sheet adds the web's hint, the number named by its
 * wallet, the account's name and the note for customers.
 */
export function e1Pay(id: string): void {
  const phone = document.querySelector<HTMLElement>(`.device[data-id="${id}"] .phone`);
  if (!phone) return;
  const all = (selector: string): HTMLElement[] =>
    Array.from(phone.querySelectorAll<HTMLElement>(selector));
  const sketch = (code: string): string =>
    // eslint-disable-next-line @typescript-eslint/no-implied-eval
    (new Function(`return ${code}`) as () => string)();
  const lead = all('.scroll > div.muted')[0];
  if (lead)
    lead.textContent =
      'কাস্টমার যেসব ওয়ালেট বা ব্যাংকে টাকা পাঠাবে। টাকা সরাসরি আপনার অ্যাকাউন্টে আসে, Lytro-র মাধ্যমে আসে না।';
  const bank = all('.li .s').find((node) => node.textContent.startsWith('ডাচ-বাংলা'));
  if (bank) bank.textContent = 'কোনো অ্যাকাউন্ট নেই';
  const note = all('.scroll > div').find((node) => node.textContent.startsWith('1টি ফোন পেয়ার'));
  note?.insertAdjacentHTML(
    'afterend',
    '<div style="padding:0 20px 8px;font-size:13.5px" class="muted">ক্যাশ অন ডেলিভারির জন্য এখানে কিছু সেট করতে হয় না। কোন প্রোডাক্টে অ্যাডভান্স লাগবে, সেটা প্রোডাক্টেই ঠিক করবেন।</div>',
  );
  if (id !== 'F-38b') return;
  const sheet = phone.querySelector<HTMLElement>('.sheet');
  const field = sheet?.querySelector<HTMLElement>('.tf');
  if (!field) return;
  field.insertAdjacentHTML(
    'beforebegin',
    '<div style="padding:0 20px 14px;font-size:13.5px" class="muted">কাস্টমার Send Money করবে।</div>',
  );
  const label = field.querySelector('label');
  if (label) label.textContent = 'Rocket নম্বর';
  field.insertAdjacentHTML(
    'afterend',
    sketch(`tfw('অ্যাকাউন্টের নাম', 'রুমানা আক্তার', false, '#fff')`) +
      sketch(`tfw('কাস্টমারের জন্য নোট (অপশনাল)', '&nbsp;', false, '#fff', 'min-height:76px')`),
  );
}

/**
 * F-08, F-09, F-16 as built (the web's settings/couriers and fraud rule): the web's lead and lines (each connected
 * courier's message line in green, Pathao's pickup store on a line of its own, RedX's needs); F-09's connect sheet (the
 * token masked, RedX's area note, "টেস্ট করে কানেক্ট করুন", no video link: the web's sheet has none); F-16's lead, switch,
 * the sources under their heading and the cost line.
 */
export function e1Couriers(id: string): void {
  const phone = document.querySelector<HTMLElement>(`.device[data-id="${id}"] .phone`);
  if (!phone) return;
  const all = (selector: string): HTMLElement[] =>
    Array.from(phone.querySelectorAll<HTMLElement>(selector));
  const sketch = (code: string): string =>
    // eslint-disable-next-line @typescript-eslint/no-implied-eval
    (new Function(`return ${code}`) as () => string)();
  const n = (digits: string): string => `<span class="num">${digits}</span>`;
  const green = (html: string): string =>
    `<div class="s" style="font-size:12.5px;color:#14521a">${html}</div>`;
  if (id === 'F-08' || id === 'F-09') {
    const lead = all('.scroll > div.muted')[0];
    if (lead)
      lead.textContent =
        'নিজের কুরিয়ার অ্যাকাউন্ট কানেক্ট করুন: এক ট্যাপে বুকিং, আর ডেলিভারির খবর নিজে থেকেই অর্ডারে আসবে। টাকা কুরিয়ার থেকে সরাসরি আপনার কাছে আসে।';
    const [steadfast, pathao, redx] = all('.scroll > .card');
    const s1 = steadfast?.querySelector('.s');
    if (s1) s1.outerHTML = green(`মেসেজ আসছে · শেষ ${n('2')} দিন আগে`);
    const s2 = pathao?.querySelector('.s');
    if (s2)
      s2.outerHTML = `<div class="s" style="font-size:12.5px;color:var(--on-surface-var)">পিকআপ স্টোর: মেঘ ফ্যাশন মিরপুর</div>${green(`মেসেজ আসছে · শেষ ${n('1')} ঘণ্টা আগে`)}`;
    const s3 = redx?.querySelector('.s');
    if (s3) s3.textContent = 'API token · প্রতি বুকিংয়ে এরিয়া লাগে';
    const button = redx?.querySelector('.btn');
    if (button) button.textContent = 'কানেক্ট করুন';
  }
  if (id === 'F-09') {
    const sheet = phone.querySelector<HTMLElement>('.sheet');
    if (!sheet) return;
    const lead = Array.from(sheet.children)[2];
    if (lead) lead.textContent = 'RedX-এর মার্চেন্ট প্যানেলের API সেকশন থেকে API token দিন।';
    const field = sheet.querySelector<HTMLElement>('.tf');
    if (field) {
      const label = field.querySelector('label');
      if (label) label.textContent = 'API token';
      const value = field.querySelector('span');
      if (value) value.textContent = '••••••••••';
      field.insertAdjacentHTML(
        'afterend',
        sketch("nt('RedX-এ প্রতিটি বুকিংয়ে তাদের একটি এরিয়া বাছতে হয়।', 'calm', 'info')"),
      );
    }
    const muted = Array.from(sheet.querySelectorAll<HTMLElement>('div.muted')).pop();
    if (muted)
      muted.textContent = 'কী ঠিক আছে কিনা Lytro একবার দেখে নেয়, কোনো পার্সেল তৈরি হয় না।';
    const buttons = Array.from(sheet.querySelectorAll<HTMLElement>('.btn'));
    if (buttons[0]) buttons[0].textContent = 'টেস্ট করে কানেক্ট করুন';
    buttons[1]?.remove();
  }
  if (id === 'F-16') {
    const lead = all('.scroll > div.muted')[0];
    if (lead)
      lead.textContent =
        'অর্ডারের ফোন নম্বর চেক হয় Steadfast-এর রেকর্ড আর আপনার শপের আগের অর্ডার দেখে: অর্ডারের পেজে “এই নম্বর চেক করুন” চাপলে। চাইলে নতুন COD অর্ডার নিজে থেকেও চেক করাতে পারেন। অর্ডার কখনো আটকায় না।';
    const [rule, steadfast, own] = all('.scroll > .li');
    const head = rule?.querySelector('.h');
    const sub = rule?.querySelector('.s');
    if (head) head.textContent = 'প্রতিটি নতুন COD অর্ডার চেক করুন';
    if (sub) sub.textContent = 'সব ডেলিভারি অর্ডার চেক হয়; টেকঅ্যাওয়ে আর ডাইন-ইন হয় না।';
    rule?.insertAdjacentHTML(
      'afterend',
      `<div style="padding:0 20px 8px;font-size:13px" class="muted">বন্ধ থাকলে অর্ডারের পেজ থেকে হাতে চেক করা যায়।</div>${sketch("grp('সংখ্যা কোথা থেকে আসে')")}`,
    );
    const sh = steadfast?.querySelector('.h');
    const ss = steadfast?.querySelector('.s');
    if (sh) sh.textContent = 'Steadfast';
    if (ss) ss.textContent = 'আপনার নিজের Steadfast কী দিয়ে';
    const tag = document.createElement('span');
    tag.innerHTML = sketch("tagS('কানেক্টেড')");
    if (tag.firstElementChild) steadfast?.lastElementChild?.replaceWith(tag.firstElementChild);
    const os = own?.querySelector('.s');
    if (os) os.textContent = 'সবসময়, কোনো খরচ ছাড়া';
    own?.lastElementChild?.remove();
    const foot = all('.scroll > div.muted').pop();
    if (foot) foot.textContent = 'এখন প্রতিটি চেক ফ্রি।';
  }
}

/**
 * F-12…F-14, F-15, F-17 as built (the web's settings/sms, notifications and tax):
 * - F-12: the web's lead in credits, the limit row in credits, each group's line and every SMS the server sends;
 * - F-13: the log is SMS's লগ tab, its states the web's (গেছে, ফেইলড) with what each cost, and the web's note;
 * - F-14: over F-12 as built, the web's sample order, its characters, parts and cost, and "শপের নাম ব্যবহার করুন";
 * - F-15: the web's one switch per kind (the server keeps no per-channel switch), money and account always on;
 * - F-17: the web's lead for the switch the server doesn't have, each class's rate, the default chip and the picker.
 */
export function e1Sms(id: string): void {
  const phone = document.querySelector<HTMLElement>(`.device[data-id="${id}"] .phone`);
  if (!phone) return;
  const all = (selector: string): HTMLElement[] =>
    Array.from(phone.querySelectorAll<HTMLElement>(selector));
  const sketch = (code: string): string =>
    // eslint-disable-next-line @typescript-eslint/no-implied-eval
    (new Function(`return ${code}`) as () => string)();
  const n = (digits: string): string => `<span class="num">${digits}</span>`;
  const q = (text: string): string => JSON.stringify(text);
  const leaf = (text: string): HTMLElement | undefined =>
    all('div, span').find((node) => node.children.length === 0 && node.textContent.trim() === text);
  const hint = (text: string): string =>
    `<div style="padding:0 16px 4px;font-size:13px;line-height:1.45;color:var(--on-surface-var)">${text}</div>`;
  const sw = (title: string, sub: string, on: boolean): string =>
    sketch(`swRow(${q(title)}, ${q(sub)}, ${String(on)})`);
  const settings = (): void => {
    const lead = all('div').find((node) => node.textContent.startsWith('অর্ডারের খবর কাস্টমারকে'));
    if (lead)
      lead.innerHTML = `অর্ডারের খবর কাস্টমারকে SMS-এ যায়, আপনার শপের নামে। প্রতিটি SMS ক্রেডিট থেকে কাটে: প্রতি ${n('67')} অক্ষরে এক পার্ট, পার্ট ${n('55')} ক্রেডিট।`;
    const name = all('.li .s').find((node) => node.textContent.startsWith('প্রতিটি SMS শুরু হয়'));
    if (name) name.textContent = 'প্রতিটি SMS শুরু হয় "মেঘ ফ্যাশন:" দিয়ে।';
    const cap = all('.li').find((node) => node.textContent.includes('মাসিক লিমিট'));
    const capTitle = cap?.querySelector('.h');
    if (capTitle) capTitle.textContent = 'মাসিক SMS লিমিট';
    const capLine = cap?.querySelector('.s');
    if (capLine) capLine.innerHTML = `${n('30,000')} ক্রেডিট · এই মাসের খরচ ${n('8,400')} ক্রেডিট`;
    for (const li of all('.li')) if (li.style.padding === '9px 20px') li.remove();
    leaf('কাস্টমারকে')?.insertAdjacentHTML(
      'afterend',
      hint('শুধু ডেলিভারি অর্ডারে যায়; টেকঅ্যাওয়ে আর ডাইন-ইনে যায় না।') +
        sw('অর্ডার পেয়েছি', 'অর্ডার তৈরি হলেই', true) +
        sw('পেমেন্ট পেয়েছি', 'পেমেন্ট ভেরিফাই হলে', false) +
        sw('অর্ডার পাঠানো হয়েছে', 'শিপ করলে, বা কুরিয়ার পার্সেল নিলে', true) +
        sw('ডেলিভারি হয়েছে', 'ডেলিভারি হলে', false) +
        sw('অর্ডার ক্যানসেল', 'ক্যানসেল হলে', false),
    );
    leaf('আপনাকে')?.insertAdjacentHTML(
      'afterend',
      hint(`মালিকের ফোনে, ${n('01711234567')}। স্টাফ এগুলো বেলে পান।`) +
        sw('নতুন অর্ডার এসেছে', 'স্টোরফ্রন্ট, ল্যান্ডিং পেজ বা API থেকে অর্ডার এলে', true) +
        sw('পেমেন্ট ভেরিফাই করুন', 'হাতে চেক করার মতো পেমেন্ট এলে', false),
    );
  };
  switch (id) {
    case 'F-12':
      settings();
      break;
    case 'F-13': {
      const title = phone.querySelector('.tab .t');
      if (title?.firstChild) title.firstChild.textContent = 'SMS';
      const tabs = ['সেটিংস', 'লগ', 'রিপোর্ট']
        .map(
          (word, index) =>
            `<span style="flex:1;text-align:center;padding:10px 0;font-size:14.5px;font-weight:600;${index === 1 ? 'color:#006b63;box-shadow:inset 0 -3px 0 #006b63' : 'color:#3a4644'}">${word}</span>`,
        )
        .join('');
      phone
        .querySelector('.tab')
        ?.insertAdjacentHTML(
          'afterend',
          `<div style="display:flex;gap:4px;padding:0 16px 8px;border-bottom:1px solid var(--outline-var)">${tabs}</div>`,
        );
      const after = [
        `· ${n('1')} পার্ট · ${n('55')} ক্রেডিট`,
        `· ${n('2')} পার্ট · ${n('110')} ক্রেডিট`,
        '· SMS সার্ভিস নেয়নি; টাকা কাটা হয়নি।',
      ];
      const rows = all('.li');
      rows.forEach((li, index) => {
        const state = li.querySelector<HTMLElement>('.st');
        if (!state) return;
        if (state.textContent === 'পৌঁছেছে') state.textContent = 'গেছে';
        if (state.textContent === 'পৌঁছায়নি') state.textContent = 'ফেইলড';
        const rest = state.nextElementSibling;
        const line = after[index];
        if (rest && line) rest.innerHTML = line;
      });
      rows[rows.length - 1]?.insertAdjacentHTML(
        'afterend',
        hint('"গেছে" মানে পাঠানো হয়েছে; ফোনে পৌঁছেছে কিনা জানা যায় না।'),
      );
      break;
    }
    case 'F-14': {
      settings();
      const sheet = phone.querySelector<HTMLElement>('.sheet');
      const label = sheet?.querySelector('.tf label');
      if (label) label.textContent = 'SMS-এর নাম';
      const box = Array.from(sheet?.querySelectorAll<HTMLElement>('div') ?? []).find((node) =>
        node.textContent.startsWith('মেঘ: আপনার অর্ডার'),
      );
      if (box) {
        const text = 'মেঘ: অর্ডার 261106-0017 পেয়েছি, মোট ৳1,250। ধন্যবাদ!';
        box.innerHTML = `${text}<div class="muted" style="font-size:12px;margin-top:2px">${n(String(Array.from(text).length))} অক্ষর · ${n('1')} পার্ট · প্রতিটি ${n('55')} ক্রেডিট</div>`;
        box.insertAdjacentHTML(
          'afterend',
          '<div style="margin:-6px 0 6px 6px;display:flex"><span class="tbtn" style="display:inline-flex;line-height:1.45">শপের নাম ব্যবহার করুন</span></div>',
        );
      }
      break;
    }
    case 'F-15': {
      const scroll = phone.querySelector<HTMLElement>('.scroll');
      const first = scroll?.querySelector<HTMLElement>('.li');
      let next = first?.nextElementSibling;
      while (next) {
        const gone = next;
        next = next.nextElementSibling;
        gone.remove();
      }
      const locked = (title: string): string =>
        `<div class="li" style="padding:9px 20px"><div class="tx"><div class="h" style="font-size:15px">${title}</div></div><span style="display:inline-flex;align-items:center;gap:4px;font-size:12px;font-weight:600;color:#3a4644">${sketch("ic('lock', 'xs')")}সবসময় চালু</span></div>`;
      const grp = (title: string): string => sketch(`grp(${q(title)})`);
      first?.insertAdjacentHTML(
        'afterend',
        '<div style="padding:0 20px 4px;font-size:13.5px;color:var(--on-surface-var)">কোন খবর নোটিফিকেশনে পাবেন, বেছে নিন। টাকা আর অ্যাকাউন্টের খবর সবসময় আসবে।</div>' +
          grp('অর্ডার') +
          sw('নতুন অর্ডার', 'স্টোরফ্রন্ট, ল্যান্ডিং পেজ বা API থেকে', true) +
          grp('পেমেন্ট') +
          locked('ভেরিফাই করার পেমেন্ট') +
          sw('নিজে থেকে ভেরিফাই হওয়া পেমেন্ট', 'লিসেনার ফোন বা গেটওয়ে যেগুলো মিলিয়েছে', true) +
          grp('কুরিয়ার') +
          sw('যে পার্সেল দেখতে হবে', '', true) +
          sw('পার্সেলের খবর', 'কুরিয়ারের কাছে, ডেলিভারি, ফেরত আসছে', false) +
          grp('স্টক') +
          sw('স্টক কম', '', true) +
          grp('অ্যাকাউন্ট') +
          locked('প্ল্যান ও অ্যাকাউন্টের খবর') +
          locked('Lytro-র নোটিশ'),
      );
      break;
    }
    case 'F-17': {
      const rows = all('.li');
      const switchRow = rows.find((li) => li.style.padding === '9px 20px');
      switchRow?.insertAdjacentHTML(
        'beforebegin',
        '<div style="padding:0 20px 8px;font-size:13.5px;color:var(--on-surface-var)">ট্যাক্স ক্লাস ঠিক করে দামের মধ্যে কতটা ট্যাক্স। মোট দাম বদলায় না।</div>',
      );
      switchRow?.remove();
      const classes = rows.filter((li) => li.style.padding === '9px 16px');
      const subs = [n('5%'), n('0%')];
      classes.forEach((li, index) => {
        const sub = li.querySelector('.s');
        const text = subs[index];
        if (sub && text) sub.innerHTML = text;
        const chev = li.lastElementChild;
        if (index !== 0 || !chev) return;
        const wrap = document.createElement('span');
        wrap.style.cssText = 'display:flex;align-items:center;gap:8px';
        wrap.innerHTML = sketch("tagS('ডিফল্ট', '#dde8ff', '#0b3a7a')");
        chev.replaceWith(wrap);
        wrap.appendChild(chev);
      });
      classes[classes.length - 1]?.insertAdjacentHTML(
        'afterend',
        `${sketch("grp('নতুন প্রোডাক্ট যে ক্লাস নিয়ে শুরু হবে')")}<div class="li" style="margin:4px 16px 0;padding:8px 14px;border-radius:12px;background:var(--surface-low);min-height:48px"><div class="tx"><div class="h">স্ট্যান্ডার্ড VAT</div></div>${sketch("ic('expand', 's', 'color:#3a4644')")}</div>`,
      );
      const fab = phone.querySelector('.efab');
      if (fab?.lastChild) fab.lastChild.textContent = 'ক্লাস যোগ করুন';
      break;
    }
  }
}

/**
 * F-28, F-29 as built (the web's delivery, categories): the web's "আপনার এলাকা" and the server's label, no days (the
 * server's zones have none), the web's per-kg row; categories as the web's phone rows (the switch and ⋯ in place of
 * the drag handle, which needs the owner's go), ক্যাটাগরি ছাড়া last, and the web's note.
 */
export function e1Catalogue(id: string): void {
  const phone = document.querySelector<HTMLElement>(`.device[data-id="${id}"] .phone`);
  if (!phone) return;
  const all = (selector: string): HTMLElement[] =>
    Array.from(phone.querySelectorAll<HTMLElement>(selector));
  const sketch = (code: string): string =>
    // eslint-disable-next-line @typescript-eslint/no-implied-eval
    (new Function(`return ${code}`) as () => string)();
  const n = (digits: string): string => `<span class="num">${digits}</span>`;
  if (id === 'F-28') {
    const leaves = all('div, span').filter((node) => node.children.length === 0);
    const set = (from: string, to: string): void => {
      const found = leaves.find((node) => node.textContent.trim() === from);
      if (found) found.textContent = to;
    };
    set('দোকানের এলাকা', 'আপনার এলাকা');
    set('ঢাকা', 'ঢাকা সিটি');
    for (const line of all('.li .s'))
      line.innerHTML = line.innerHTML.replace(
        / · <span class="num">\d<\/span>–<span class="num">\d<\/span> দিন/,
        '',
      );
    const zones = all('.li').filter((li) => li.querySelector('.lead'));
    zones[zones.length - 1]?.insertAdjacentHTML(
      'afterend',
      `<div class="li" style="padding:10px 16px"><div class="lead" style="background:var(--surface-low);color:#006b63"><svg class="ic i20" viewBox="0 0 24 24"><path d="M14 11V8c4.56-.58 8-3.1 8-6H2c0 2.9 3.44 5.42 8 6v3c-3.68.73-8 3.61-8 10h20c0-6.39-4.32-9.27-8-10z"/></svg></div><div class="tx"><div class="h">${n('1')} কেজির পর প্রতি কেজিতে বাড়তি</div></div><span class="num" style="font-weight:700">৳20</span></div>`,
    );
  }
  if (id === 'F-29') {
    const rows = all('.li').filter((li) =>
      (li.querySelector('.s')?.textContent ?? '').endsWith('টি প্রোডাক্ট'),
    );
    for (const li of rows) {
      li.firstElementChild?.remove();
      const chev = li.lastElementChild;
      if (!chev) continue;
      chev.insertAdjacentHTML(
        'beforebegin',
        `<span style="display:flex;flex:none;transform:scale(.85)">${sketch('msw(true)')}</span>`,
      );
      chev.insertAdjacentHTML('afterend', `<span class="ibtn">${sketch("ic('more')")}</span>`);
      chev.remove();
    }
    rows[rows.length - 1]?.insertAdjacentHTML(
      'afterend',
      `<div class="li" style="padding:9px 16px"><div class="tx"><div class="h" style="font-size:15px">ক্যাটাগরি ছাড়া</div><div class="s">${n('2')}টি প্রোডাক্ট</div></div></div>`,
    );
    const note = all('div').find(
      (node) => node.children.length === 0 && node.textContent.startsWith('দোকানে এই ক্রমেই'),
    );
    if (note)
      note.textContent =
        'সুইচ চাপলেই সেভ হয়। সাজানোর ক্রম বদলাতে ⋯ মেনু। চার লেভেল পর্যন্ত। প্রোডাক্ট থাকলে ডিলিটে সেগুলো "ক্যাটাগরি ছাড়া"-তে যায়।';
  }
}

/**
 * F-31…F-33 as built (the web's listener, api-keys and exports): the web's leads and lines; a key shows only its prefix
 * (the server keeps no end and no scope) with ক্যানসেল, the developer docs row under the lead, the web's FAB; the
 * export is the web's list of requests (the server's export takes no kind and no dates).
 */
export function e1Links(id: string): void {
  const phone = document.querySelector<HTMLElement>(`.device[data-id="${id}"] .phone`);
  if (!phone) return;
  const all = (selector: string): HTMLElement[] =>
    Array.from(phone.querySelectorAll<HTMLElement>(selector));
  const sketch = (code: string): string =>
    // eslint-disable-next-line @typescript-eslint/no-implied-eval
    (new Function(`return ${code}`) as () => string)();
  const n = (digits: string): string => `<span class="num">${digits}</span>`;
  switch (id) {
    case 'F-31': {
      const lead = all('div').find((node) => node.textContent.startsWith('শপের bKash নম্বরের SIM'));
      if (lead)
        lead.innerHTML = `শপের bKash নম্বরের SIM যে ফোনে আছে, সেই ফোনে Lytro Listener অ্যাপ চালালে SMS মিলিয়ে পেমেন্ট নিজে থেকেই ভেরিফাই হয়। ${n('2')}টির মধ্যে ${n('1')}টি ফোন পেয়ার করা আছে।`;
      const app = all('div').find((node) => node.textContent.startsWith('Play Store-এ নেই'));
      if (app)
        app.innerHTML = `Play Store-এ নেই, Lytro থেকে সরাসরি নিন। শুধু Android ফোনে চলে। ভার্সন ${n('1.0.0')} · ${n('5.2 MB')}`;
      break;
    }
    case 'F-32': {
      const lines = [
        `<span style="font-family:Roboto">lytro_pk_7f3a…</span> · শেষ ব্যবহার এইমাত্র`,
        `<span style="font-family:Roboto">lytro_pk_c21d…</span> · শেষ ব্যবহার ${n('7')} ডিসেম্বর`,
      ];
      all('.li').forEach((li, index) => {
        const sub = li.querySelector('.s');
        const line = lines[index];
        if (sub && line) sub.innerHTML = line;
        const cancel = document.createElement('span');
        cancel.className = 'tbtn';
        cancel.textContent = 'ক্যানসেল';
        li.lastElementChild?.replaceWith(cancel);
      });
      const note = all('div').find(
        (node) => node.children.length >= 1 && node.textContent.startsWith('এ মাসে'),
      );
      if (note) note.innerHTML = `এই সাইকেলে ${n('1,240')} / ${n('10,000')} রিকোয়েস্ট`;
      const fab = phone.querySelector('.efab');
      if (fab?.lastChild) fab.lastChild.textContent = 'নতুন কী';
      const lead = all('div').find((node) =>
        node.textContent.startsWith('আপনার ওয়েবসাইট বা অ্যাপ থেকে'),
      );
      if (lead) {
        lead.innerHTML = `নিজের ওয়েবসাইট বা অ্যাপ Lytro-র সাথে যুক্ত করার কী (api.lytro.app/v1)। একসাথে সর্বোচ্চ ${n('20')}টি চালু রাখা যায়।`;
        const code =
          '<svg class="ic i20" viewBox="0 0 24 24"><path d="M9.4 16.6L4.8 12l4.6-4.6L8 6l-6 6 6 6 1.4-1.4zm5.2 0l4.6-4.6-4.6-4.6L16 6l6 6-6 6-1.4-1.4z"/></svg>';
        lead.insertAdjacentHTML(
          'afterend',
          sketch(
            `setRow(${JSON.stringify(code)}, 'ডেভেলপার ডকস', 'প্রতিটি রুটের রিকোয়েস্ট আর রেসপন্সের নমুনা, curl আর JavaScript-এ।')`,
          ),
        );
      }
      break;
    }
    case 'F-33': {
      const bar = phone.querySelector('.scroll .tab');
      while (bar?.nextSibling) bar.nextSibling.remove();
      const row = (
        bg: string,
        fg: string,
        icon: string,
        title: string,
        sub: string,
        right: string,
      ): string =>
        `<div class="li" style="padding:10px 16px"><div class="lead" style="background:${bg};color:${fg}">${sketch(`ic('${icon}','s')`)}</div><div class="tx"><div class="h" style="font-size:15px">${title}</div><div class="s">${sub}</div></div>${right}</div>`;
      bar?.insertAdjacentHTML(
        'afterend',
        `<div style="padding:0 20px 8px;font-size:13.5px" class="muted">ইনভয়েস, অ্যাক্টিভিটি, প্রোডাক্ট আর স্টক CSV ও JSON হিসেবে। তৈরি হতে কয়েক মিনিট লাগে; লিংক ${n('24')} ঘণ্টা থাকে।</div>` +
          row(
            'var(--surface-low)',
            '#3a4644',
            'clock',
            `${n('10')} ডিসেম্বর ${n('2026')} · ${n('10:41')}`,
            'CSV + JSON',
            '<span class="st" style="background:#e8efed;color:#3a4644">তৈরি হচ্ছে</span>',
          ) +
          row(
            '#dcf2dc',
            '#14521a',
            'download',
            `${n('9')} ডিসেম্বর ${n('2026')} · ${n('18:20')}`,
            `CSV + JSON · ${n('2.1 MB')} · ${n('24')} ঘণ্টা থাকবে`,
            '<span class="btn sm f">ডাউনলোড</span>',
          ) +
          '<div style="padding:8px 20px;font-size:13.5px" class="muted">শুধু মালিক ডাউনলোড করতে পারেন।</div>',
      );
      const foot = all('span.btn.am').find((button) =>
        button.textContent.includes('এক্সপোর্ট করুন'),
      );
      if (foot?.lastChild) foot.lastChild.textContent = 'নতুন এক্সপোর্ট';
      break;
    }
  }
}

/**
 * F-34…F-36, O-26, O-27 as built (the web's tutorials, account and identities): Latin digits, the series' real names
 * and the web's lead; no নাম row (no route renames a person), লগআউট in place of "everywhere" (no such route); the web's
 * ইমেইল যোগ and কানেক্ট, and no refused-add box under Facebook (the app can't add it, so it can't be refused there).
 */
export function e1Profile(id: string): void {
  const phone = document.querySelector<HTMLElement>(`.device[data-id="${id}"] .phone`);
  if (!phone) return;
  const all = (selector: string): HTMLElement[] =>
    Array.from(phone.querySelectorAll<HTMLElement>(selector));
  const walker = document.createTreeWalker(phone, NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode(); node; node = walker.nextNode())
    node.textContent = (node.textContent ?? '').replace(/[০-৯]/g, (digit) =>
      String(digit.charCodeAt(0) - 0x09e6),
    );
  const leaf = (text: string): HTMLElement | undefined =>
    all('div, span, b').find(
      (node) => node.children.length === 0 && node.textContent.trim() === text,
    );
  const set = (from: string, to: string): void => {
    const found = leaf(from);
    if (found) found.textContent = to;
  };
  switch (id) {
    case 'F-34': {
      const title = phone.querySelector('.tab .t');
      if (title) title.textContent = 'টিউটোরিয়াল';
      set(
        'ছোট বাংলা ভিডিও, ফোনেই দেখুন',
        'ছোট ছোট ভিডিওতে ধাপে ধাপে লিট্রো চালানো শিখুন। ক্রম অনুযায়ী দেখলে সবচেয়ে সহজ হয়।',
      );
      set('লিট্রোতে শপ খোলা', 'শপ সাজানো');
      set('শপটা সাজানো', 'ক্যাটাগরি ম্যানেজমেন্ট');
      set('কীভাবে প্রোডাক্ট যোগ করবেন', 'প্রোডাক্ট যোগ');
      set('অর্ডার কনফার্ম আর কুরিয়ার', 'লিংক শেয়ার');
      break;
    }
    case 'F-35':
      set('কীভাবে প্রোডাক্ট যোগ করবেন', 'প্রোডাক্ট যোগ');
      break;
    case 'F-36': {
      all('.li')
        .find((li) => li.querySelector('.h')?.textContent === 'নাম')
        ?.remove();
      const ways = all('.li')
        .find((li) => li.querySelector('.h')?.textContent === 'লগইনের উপায়')
        ?.querySelector('.s');
      if (ways) ways.textContent = 'ফোন, ইমেইল, Google';
      const out = all('span.btn').find((button) => button.textContent === 'সব ডিভাইস থেকে লগআউট');
      if (out) out.textContent = 'লগআউট';
      break;
    }
    case 'O-26':
    case 'O-27': {
      const adds = all('span.btn.sm.o').filter((button) => button.textContent === 'যোগ করুন');
      if (adds[1]) adds[1].textContent = 'ইমেইল যোগ';
      if (adds[2]) adds[2].textContent = 'কানেক্ট';
      all('div')
        .find((node) => node.getAttribute('style')?.includes('margin:-6px 16px 12px 70px'))
        ?.remove();
      break;
    }
  }
}

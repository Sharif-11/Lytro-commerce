import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { envelope, SLUG } from './support/mock-api';
import { mockOnboarding, STARTER, TWELVE_MONTHS, typeCode } from './support/onboarding-api';

// TENANT-DASHBOARD-DESIGN §6, Slice 11.4a: the steps before a shop -- sign-in, the code, create-shop, the checkout,
// a password, set-up -- and the doors beside them (staff, a forgotten password, the shop picker), against a mocked
// API, on a phone and a desktop (playwright.config.ts).

const PHONE = '+8801711234567';

// TENANT-DASHBOARD-DESIGN §7.35 (the owner, 2026-12-03): no phone step after Google, Facebook or email.
test('takes an owner verified by Google straight to Create shop, keeping what they brought', async ({
  page,
}) => {
  const log = await mockOnboarding(page, { language: 'en', signedIn: true, noPhone: 'google' });
  await page.addInitScript(() => {
    sessionStorage.setItem(
      'lytro.sign-up-intent',
      JSON.stringify({ shop: 'megh', planId: null, termId: null }),
    );
  });
  await page.goto('/shops');
  await expect(page).toHaveURL('/create-shop');
  await expect(page.getByText('Your shop link will be megh.lytro.app')).toBeVisible();
  expect(log.calls.filter((call) => call.path === '/me/identities/code')).toHaveLength(0);
});

test('the old phone step, still reached with an old answer, says the same and goes on to Create shop', async ({
  page,
}) => {
  const log = await mockOnboarding(page, { language: 'en', signedIn: true, noPhone: 'google' });
  await page.addInitScript(() => {
    sessionStorage.setItem(
      'lytro.sign-up-intent',
      JSON.stringify({ shop: 'megh', planId: null, termId: null }),
    );
  });
  await page.goto('/verify-phone');
  await expect(page.getByRole('heading', { name: 'Add your phone number' })).toBeVisible();
  await expect(page.getByText("You're signed in with Google.", { exact: false })).toBeVisible();
  await expect(page.getByText('The code is free.', { exact: false })).toBeVisible();
  await expect(page.getByText('Your link: megh.lytro.app')).toBeVisible();
  await expect(page.getByRole('link', { name: 'Back to sign-in' })).toBeVisible();

  await page.getByLabel('Phone number').fill('12');
  await page.getByRole('button', { name: 'Continue' }).click();
  await expect(page.getByText('Enter a valid Bangladeshi mobile number')).toBeVisible();
  await page.getByLabel('Phone number').fill('1711234567');
  await page.getByRole('button', { name: 'Continue' }).click();
  await expect(page.getByText('+8801711234567', { exact: false })).toBeVisible();
  expect(log.sent('POST', '/me/identities/code')).toEqual({
    kind: 'phone',
    value: PHONE,
  });

  await typeCode(page, '000000');
  await page.getByRole('button', { name: 'Verify' }).click();
  await expect(page.getByText('Wrong code. 2 tries left.')).toBeVisible();
  for (const [index, digit] of ['1', '2', '3', '4', '5', '6'].entries()) {
    await page.getByRole('textbox', { name: new RegExp(`${String(index + 1)}/6$`) }).fill(digit);
  }
  await page.getByRole('button', { name: 'Verify' }).click();
  await expect(page).toHaveURL('/create-shop');
  await expect(page.getByText('Your shop link will be megh.lytro.app')).toBeVisible();
  expect(log.calls.filter((call) => call.path === '/me/identities/verify').at(-1)?.body).toEqual({
    kind: 'phone',
    value: PHONE,
    code: '123456',
  });
});

test('signs in by Google with no phone, and even an old phone-step answer lands on Create shop', async ({
  page,
}) => {
  await mockOnboarding(page, { language: 'en', noPhone: 'google' });
  await page.route('**/api/v1/auth/oauth/google/callback**', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: envelope({
        next: 'verify-phone',
        tenantId: null,
        csrfToken: 'csrf-e2e',
        recovery: null,
      }),
    }),
  );
  await page.goto('/auth/oauth/google/callback?code=c&state=s');
  await expect(page).toHaveURL('/create-shop');
});

test('names the way they signed up, and the step is accessible', async ({ page }) => {
  await mockOnboarding(page, { language: 'en', signedIn: true, noPhone: 'email' });
  await page.goto('/verify-phone');
  await expect(page.getByText("You're signed in with email.", { exact: false })).toBeVisible();
  const result = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21aa'])
    .analyze();
  expect(result.violations.map((each) => each.id)).toEqual([]);
});

test('a number on another account is refused after its code, and signs in with that code, no second text', async ({
  page,
}) => {
  const log = await mockOnboarding(page, { language: 'en', signedIn: true, noPhone: 'facebook' });
  await page.goto('/verify-phone');
  await expect(page.getByText("You're signed in with Facebook.", { exact: false })).toBeVisible();
  await page.getByLabel('Phone number').fill('1711234567');
  await page.getByRole('button', { name: 'Continue' }).click();
  await typeCode(page, '409409');
  await page.getByRole('button', { name: 'Verify' }).click();
  await expect(page.getByText('This number already has a Lytro account.')).toBeVisible();
  await expect(page.getByRole('link', { name: 'Back to sign-in' })).toBeVisible();

  await page.getByRole('button', { name: 'Sign in with this number' }).click();
  await expect(page).toHaveURL('/create-shop');
  expect(log.sent('POST', '/auth/phone/verify')).toEqual({ phone: PHONE, code: '409409' });
  expect(log.calls.filter((call) => call.path === '/me/identities/code')).toHaveLength(1);
  expect(log.calls.filter((call) => call.path === '/auth/phone/code')).toHaveLength(0);
});

test('signing in with a number whose account has a shop opens that shop, not Create shop', async ({
  page,
}) => {
  await mockOnboarding(page, {
    language: 'en',
    signedIn: true,
    noPhone: 'google',
    otherAccountHasShop: true,
  });
  await page.goto('/verify-phone');
  await page.getByLabel('Phone number').fill('1711234567');
  await page.getByRole('button', { name: 'Continue' }).click();
  await typeCode(page, '409409');
  await page.getByRole('button', { name: 'Verify' }).click();
  const visited: string[] = [];
  page.on('framenavigated', (frame) => visited.push(new URL(frame.url()).pathname));
  await page.getByRole('button', { name: 'Sign in with this number' }).click();
  await expect(page).toHaveURL(`/${SLUG}`);
  // Straight there: the account before must not answer for this one, even for a moment.
  expect(visited).not.toContain('/create-shop');
  expect(visited).not.toContain('/verify-phone');
});

test('Use another number starts the step again, and an account with a phone never sees it', async ({
  page,
}) => {
  await mockOnboarding(page, { language: 'en', signedIn: true, noPhone: 'google' });
  await page.goto('/verify-phone');
  await page.getByLabel('Phone number').fill('1711234567');
  await page.getByRole('button', { name: 'Continue' }).click();
  await page.getByRole('button', { name: 'Use another number' }).click();
  await expect(page.getByLabel('Phone number')).toHaveValue('');
});

test('the phone step is skipped for an account that has one', async ({ page }) => {
  await mockOnboarding(page, { language: 'en', signedIn: true });
  await page.goto('/verify-phone');
  await expect(page).toHaveURL('/create-shop');
});

test('a Facebook account that gave a phone is not told Facebook is its only way back in', async ({
  page,
}) => {
  await mockOnboarding(page, { language: 'en', signedIn: true, noPhone: 'facebook' });
  await page.addInitScript(() => {
    sessionStorage.setItem('lytro.recovery-note', 'facebook-only');
  });
  await page.goto('/verify-phone');
  await page.getByLabel('Phone number').fill('1711234567');
  await page.getByRole('button', { name: 'Continue' }).click();
  await typeCode(page, '123456');
  await page.getByRole('button', { name: 'Verify' }).click();
  await expect(page).toHaveURL('/create-shop');
  expect(await page.evaluate(() => sessionStorage.getItem('lytro.recovery-note'))).toBeNull();
});

test('the longest shop link stays inside its chip on a narrow phone', async ({ page }) => {
  // A shop address may be 30 letters (SLUG_MAX_LENGTH); at 360 pixels its link takes two lines.
  await page.setViewportSize({ width: 360, height: 740 });
  await mockOnboarding(page);
  await page.goto('/sign-in?shop=megh-fashion-house-chattogram');
  const link = page.getByText('আপনার লিংক: megh-fashion-house-chattogram.lytro.app');
  await expect(link).toBeVisible();
  const inside = await link.evaluate((text) => {
    let chip: Element | null = text;
    while (chip && getComputedStyle(chip).borderTopWidth === '0px') chip = chip.parentElement;
    const words = document.createRange();
    words.selectNodeContents(text);
    const drawn = words.getBoundingClientRect();
    const box = (chip ?? text).getBoundingClientRect();
    return (
      drawn.top >= box.top &&
      drawn.bottom <= box.bottom &&
      drawn.right <= box.right &&
      box.right <= window.innerWidth
    );
  });
  expect(inside).toBe(true);
});

// The owner, 2026-11-25: "the +88 is fixed since customer intrinsically start with 0" -- the box takes the number as
// people write it, and the server still gets +880….
test('signs in with the number typed from 0, with no fixed +880 before the box', async ({
  page,
}) => {
  const log = await mockOnboarding(page);
  await page.goto('/sign-in');
  const field = page.getByLabel('ফোন নম্বর');
  await expect(field).toHaveAttribute('placeholder', '01XXXXXXXXX');
  await expect(page.getByText('+880', { exact: true })).toHaveCount(0);
  await field.fill('01711234567');
  await page.getByRole('button', { name: 'এগিয়ে যান' }).click();
  await expect(
    page.getByText('+8801711234567 নম্বরে 6 সংখ্যার একটি কোড পাঠানো হয়েছে'),
  ).toBeVisible();
  expect(log.sent('POST', '/auth/phone/code')).toMatchObject({ phone: PHONE });
});

test('walks a new owner from the website to their shop: code, shop, checkout, password, set-up', async ({
  page,
}) => {
  const log = await mockOnboarding(page, { sampleProducts: true });
  await page.goto(`/sign-in?shop=megh&planId=${STARTER}&termId=${TWELVE_MONTHS}`);
  // What the guest chose on the website, named and promising nothing (decided 2026-10-23).
  await expect(page.getByText('আপনার লিংক: megh.lytro.app')).toBeVisible();
  await expect(page.getByText('প্ল্যান: Starter · 12 মাস')).toBeVisible();

  await page.getByLabel('ফোন নম্বর').fill('1711234567');
  await page.getByRole('button', { name: 'এগিয়ে যান' }).click();
  await expect(
    page.getByText('+8801711234567 নম্বরে 6 সংখ্যার একটি কোড পাঠানো হয়েছে'),
  ).toBeVisible();
  await typeCode(page, '123456');
  await page.getByRole('button', { name: 'ভেরিফাই করুন' }).click();

  // The address brought from the website stays; the name does not overwrite it.
  await expect(page).toHaveURL('/create-shop');
  await page.getByLabel('শপের নাম').fill('Rumana Fashion');
  await expect(page.getByText('আপনার শপের লিংক হবে megh.lytro.app')).toBeVisible();
  await page.getByLabel('আপনার নাম').fill('রুমানা আক্তার');
  await page.getByRole('button', { name: 'শপ তৈরি করুন' }).click();

  await expect(page).toHaveURL('/checkout');
  await expect(page.getByRole('button', { name: 'Starter' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await expect(page.getByRole('button', { name: '12 মাস · 12% ডিসকাউন্ট' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await expect(page.getByText('৳4,741').first()).toBeVisible();
  // The payment request is made on Continue, with the amount shown, never for each chip (BIL-09).
  expect(log.calls.some((call) => call.path === '/billing/quote')).toBe(false);
  await page.getByRole('button', { name: 'পেমেন্ট পেজে যান · ৳4,741' }).click();
  await expect(page).toHaveURL('https://pay.example.test/checkout-ref');
  expect(log.sent('POST', '/billing/quote')).toEqual({
    planId: STARTER,
    billingTermId: TWELVE_MONTHS,
    amount: 4741,
  });
  // Back from the payment page, paid, the plan is on and the next step follows.
  await page.goto('/checkout?session_id=p&status=verified');
  await expect(page.getByText('আপনার প্ল্যান চালু হয়েছে।')).toBeVisible();
  await page.getByRole('button', { name: 'এগিয়ে যান' }).click();

  await expect(page).toHaveURL('/set-password?required=false');
  await page.getByLabel('নতুন পাসওয়ার্ড').fill('megh2026');
  await page.getByRole('button', { name: 'পাসওয়ার্ড সেভ করুন' }).click();

  await expect(page).toHaveURL('/set-up');
  // UI/UX batch 2, item 1.6: only the shop type; the shop starts with the Dhaka city zones the server makes.
  await page.getByRole('button', { name: 'পোশাক' }).click();
  await page.getByRole('button', { name: 'সেভ করে ড্যাশবোর্ডে যান' }).click();

  // ONBOARDING-FLOW-DESIGN §7.6 (the owner, 2026-12-02): a brand-new shop sees its own shop first, with the samples;
  // the logo and quick add follow (welcome.spec.ts).
  await expect(page).toHaveURL(`/${SLUG}/welcome`);
  await expect(page.getByText('আপনার শপ এমন দেখাবে।', { exact: true })).toBeVisible();
  expect(log.sent('PUT', '/business-type')).toEqual({ businessType: 'clothing' });
  expect(log.sent('PUT', '/delivery-zones/home-area')).toBeUndefined();
  // Back leaves the tour for Home, never set-up again.
  await page.goBack();
  await expect(page).toHaveURL(`/${SLUG}`);
});

test('continues without paying from the checkout, on the trial, to the password step (AUTH-29)', async ({
  page,
}) => {
  const log = await mockOnboarding(page);
  await page.goto(`/sign-in?shop=megh&planId=${STARTER}&termId=${TWELVE_MONTHS}`);
  await page.getByLabel('ফোন নম্বর').fill('1711234567');
  await page.getByRole('button', { name: 'এগিয়ে যান' }).click();
  await typeCode(page, '123456');
  await page.getByRole('button', { name: 'ভেরিফাই করুন' }).click();
  await expect(page).toHaveURL('/create-shop');
  await page.getByLabel('শপের নাম').fill('Rumana Fashion');
  await page.getByLabel('আপনার নাম').fill('রুমানা আক্তার');
  await page.getByRole('button', { name: 'শপ তৈরি করুন' }).click();
  await expect(page).toHaveURL('/checkout');

  await page.getByRole('button', { name: 'পেমেন্ট ছাড়াই চালিয়ে যান' }).click();
  await expect(page).toHaveURL('/set-password?required=false');
  // Nothing was bought: no quote, no purchase.
  expect(log.calls.some((call) => call.method === 'POST' && call.path.startsWith('/billing'))).toBe(
    false,
  );
});

// ONBOARDING-FLOW-DESIGN §7.2 (the owner, 2026-11-30): no link field; the line under the name shows the link it makes.
test('makes the link from the name as it is typed, with no link field (AUTH-11)', async ({
  page,
}) => {
  const log = await mockOnboarding(page, { signedIn: true });
  await page.goto('/create-shop');
  await expect(page.getByLabel('শপের লিংক')).toHaveCount(0);
  await expect(
    page.getByText('শুধু শপের নাম দিন। লিংক নাম থেকে নিজে থেকেই তৈরি হবে।'),
  ).toBeVisible();
  const name = page.getByLabel('শপের নাম');
  await name.fill('Megh Fashion');
  await expect(page.getByText('আপনার শপের লিংক হবে megh-fashion.lytro.app')).toBeVisible();
  // One or two letters get "-shop"; nothing usable becomes shop- and four digits.
  await name.fill('ক');
  await expect(page.getByText('আপনার শপের লিংক হবে ko-shop.lytro.app')).toBeVisible();
  await name.fill('!!!');
  await expect(page.getByText(/আপনার শপের লিংক হবে shop-\d{4}\.lytro\.app/)).toBeVisible();
  // A name in Bangla is written in English letters (AUTH-11; the owner, 2026-11-28).
  await name.fill('মেঘ ফ্যাশন');
  await expect(page.getByText('আপনার শপের লিংক হবে megh-fashion.lytro.app')).toBeVisible();
  await page.getByLabel('আপনার নাম').fill('রুমানা আক্তার');
  await page.getByRole('button', { name: 'শপ তৈরি করুন' }).click();
  await expect
    .poll(() => log.sent('POST', '/shops'))
    .toEqual({
      ownerName: 'রুমানা আক্তার',
      shopName: 'মেঘ ফ্যাশন',
      address: 'megh-fashion',
    });
});

test("shows the server's next free link when the name's link is taken, and sends that one", async ({
  page,
}) => {
  const log = await mockOnboarding(page, { signedIn: true, takenAddresses: ['megh'] });
  await page.goto('/create-shop');
  await page.getByLabel('শপের নাম').fill('Megh');
  await expect(page.getByText('আপনার শপের লিংক হবে megh-2.lytro.app')).toBeVisible();
  await page.getByLabel('আপনার নাম').fill('রুমানা');
  await page.getByRole('button', { name: 'শপ তৈরি করুন' }).click();
  await expect.poll(() => log.sent('POST', '/shops')).toMatchObject({ address: 'megh-2' });
});

test("tells a returning owner the earlier shop's balance comes along, and keeps everything typed when refused", async ({
  page,
}) => {
  const log = await mockOnboarding(page, {
    signedIn: true,
    hasDeletedShop: true,
    refuseShop: true,
  });
  await page.goto('/create-shop');
  await expect(
    page.getByText('আগের শপের ইনভয়েস আর বাকি ব্যালেন্স নতুন শপে চলে আসবে।'),
  ).toBeVisible();
  await page.getByLabel('শপের নাম').fill('Megh Fashion');
  await page.getByLabel('আপনার নাম').fill('রুমানা');
  await expect(page.getByText('আপনার শপের লিংক হবে megh-fashion.lytro.app')).toBeVisible();
  await page.getByRole('button', { name: 'শপ তৈরি করুন' }).click();
  await expect(page.getByRole('alert').filter({ hasText: 'কিছু তৈরি হয়নি' })).toBeVisible();
  await expect(page.getByLabel('শপের নাম')).toHaveValue('Megh Fashion');
  await expect(page.getByLabel('আপনার নাম')).toHaveValue('রুমানা');
  expect(log.sent('POST', '/shops')).toEqual({
    ownerName: 'রুমানা',
    shopName: 'Megh Fashion',
    address: 'megh-fashion',
  });
});

test('turns the boxes red on a wrong code, and a password is one tap away with the number kept', async ({
  page,
}) => {
  await mockOnboarding(page, { wrongCode: true });
  await page.goto(
    `/verify-code?phone=${encodeURIComponent(PHONE)}&expiresInSeconds=300&resendAfterSeconds=60`,
  );
  await typeCode(page, '444444');
  await page.getByRole('button', { name: 'ভেরিফাই করুন' }).click();
  await expect(page.getByRole('alert')).toHaveText('ভুল কোড। আর 2 বার চেষ্টা করা যাবে।');
  await expect(page.getByText('5 বার ভুল হয়েছে। 15 মিনিট পর আবার ট্রাই করুন।')).toBeVisible();
  await page.getByRole('link', { name: 'পাসওয়ার্ড দিয়ে লগইন করুন' }).click();
  await expect(page.getByLabel('পাসওয়ার্ড')).toBeVisible();
  await expect(page.getByLabel('ফোন নম্বর')).toHaveValue('01711234567');
});

test('checks the three password rules as they are typed, and holds Save until all pass', async ({
  page,
}) => {
  const log = await mockOnboarding(page, { signedIn: true, hasShop: true });
  await page.goto('/set-password');
  const field = page.getByLabel('নতুন পাসওয়ার্ড');
  const rules = page.getByRole('listitem');
  await field.fill('01711234567');
  // Long enough and has a digit, but it is a phone number.
  await expect(rules.filter({ hasText: 'আপনার ফোন নম্বর নয়' })).not.toHaveClass(/text-success/);
  await page.getByRole('button', { name: 'পাসওয়ার্ড সেভ করুন' }).click();
  await expect(page.getByText('পাসওয়ার্ডটা নিয়ম অনুযায়ী হয়নি।')).toBeVisible();
  expect(log.sent('POST', '/auth/password')).toBeUndefined();
  await field.fill('megh2026');
  for (const rule of ['8 থেকে 20 অক্ষর', 'অন্তত একটা সংখ্যা', 'আপনার ফোন নম্বর নয়']) {
    await expect(rules.filter({ hasText: rule })).toHaveClass(/text-success/);
  }
  await page.getByRole('button', { name: 'পাসওয়ার্ড সেভ করুন' }).click();
  await expect(page).toHaveURL('/set-up');
  expect(log.sent('POST', '/auth/password')).toEqual({ newPassword: 'megh2026' });
});

// ONBOARDING-FLOW-DESIGN §7.2 (the owner, 2026-11-30): the password can wait; signing in is by code until then.
test('lets a new owner leave the password for later and go on to the shop type', async ({
  page,
}) => {
  const log = await mockOnboarding(page, { signedIn: true, hasShop: true });
  await page.goto('/set-password');
  await expect(
    page.getByText('পাসওয়ার্ড দিলে পরের বার কোড ছাড়াই লগইন করতে পারবেন।'),
  ).toBeVisible();
  await expect(
    page.getByText('পরে সেটিংস থেকে দিতে পারবেন। ততদিন কোড দিয়ে লগইন হবে।'),
  ).toBeVisible();
  await page.getByRole('button', { name: 'পরে করব' }).click();
  await expect(page).toHaveURL('/set-up');
  expect(log.sent('POST', '/auth/password')).toBeUndefined();
});

test('asks for a new password with no পরে করব after a reset (AUTH-19)', async ({ page }) => {
  await mockOnboarding(page, { signedIn: true, hasShop: true });
  await page.goto('/set-password?required=true');
  await expect(page.getByRole('heading', { name: 'নতুন পাসওয়ার্ড দিন' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'পরে করব' })).toHaveCount(0);
});

test('opens the one shop, or the picker with each shop and role when there are several (TEN-15)', async ({
  page,
}) => {
  await mockOnboarding(page, {
    signedIn: true,
    hasShop: true,
    shops: [
      { slug: SLUG, shopName: 'মেঘ ফ্যাশন', role: 'owner' },
      { slug: 'rahim-gadgets', shopName: 'রহিম গ্যাজেটস', role: 'staff' },
    ],
  });
  await page.goto('/shops');
  await expect(page.getByRole('heading', { name: 'কোন শপে যাবেন?' })).toBeVisible();
  await expect(page.getByRole('link', { name: /রহিম গ্যাজেটস/ })).toContainText(
    'rahim-gadgets.lytro.app · স্টাফ',
  );
  await page.getByRole('link', { name: /মেঘ ফ্যাশন/ }).click();
  await expect(page).toHaveURL(`/${SLUG}`);

  await page.unrouteAll();
  await mockOnboarding(page, { signedIn: true, hasShop: true });
  await page.goto('/shops');
  await expect(page).toHaveURL(`/${SLUG}`);
});

test('shows only the sign-in providers the server has', async ({ page }) => {
  await mockOnboarding(page, { providers: ['google'] });
  await page.goto('/sign-in');
  await expect(page.getByRole('button', { name: 'গুগল দিয়ে চালিয়ে যান' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'ফেসবুক দিয়ে চালিয়ে যান' })).toHaveCount(0);

  await page.unrouteAll();
  await mockOnboarding(page, { providers: [] });
  await page.goto('/sign-in');
  await expect(page.getByRole('button', { name: 'এগিয়ে যান' })).toBeVisible();
  await expect(page.getByText('অথবা', { exact: true })).toHaveCount(0);
});

test('accepting the terms is a box, ticked at first, and nothing goes on while it is unticked (LEG-01)', async ({
  page,
}) => {
  await mockOnboarding(page, { providers: ['google'] });
  await page.goto('/sign-in');
  const box = page.getByRole('checkbox', { name: /টার্মস আর প্রাইভেসি পলিসি মেনে নিচ্ছি/ });
  const go = page.getByRole('button', { name: 'এগিয়ে যান' });
  const google = page.getByRole('button', { name: 'গুগল দিয়ে চালিয়ে যান' });
  await expect(box).toBeChecked();
  await expect(go).toBeEnabled();
  await expect(page.getByRole('link', { name: 'টার্মস' })).toHaveAttribute('target', '_blank');

  await box.uncheck();
  await expect(go).toBeDisabled();
  await expect(google).toBeDisabled();
  await expect(page.getByRole('alert')).toHaveText(
    'চালিয়ে যেতে টার্মস আর প্রাইভেসি পলিসিতে টিক দিন।',
  );

  await box.check();
  await expect(go).toBeEnabled();
  await expect(google).toBeEnabled();
  await expect(page.getByRole('alert')).toHaveCount(0);
});

test("signs a staff member in, has them choose their own password, and opens the owner's shop (AUTH-31)", async ({
  page,
}) => {
  await mockOnboarding(page);
  await page.goto('/sign-in');
  await page.getByRole('link', { name: 'স্টাফ? এখানে লগইন করুন' }).click();
  // The owner's page has a phone field too: wait for the staff page before typing, or a slow load types into the old one.
  await expect(page.getByRole('heading', { name: 'স্টাফ লগইন' })).toBeVisible();
  await page.getByLabel('ফোন নম্বর').fill('1811223344');
  await page.getByLabel('পাসওয়ার্ড').fill('owner-set-1');
  await page.getByRole('button', { name: 'লগইন করুন' }).click();
  await expect(page).toHaveURL('/staff-set-password');
  await page.getByLabel('নতুন পাসওয়ার্ড').fill('kamal2026');
  await page.getByRole('button', { name: 'পাসওয়ার্ড সেভ করুন' }).click();
  await expect(page).toHaveURL(`/${SLUG}`);
});

test('passes an accessibility check on the steps', async ({ page }) => {
  for (const [path, journey] of [
    ['/sign-in', {}],
    ['/create-shop', { signedIn: true }],
    [`/checkout`, { signedIn: true, hasShop: true }],
    ['/set-up', { signedIn: true, hasShop: true }],
  ] as const) {
    await mockOnboarding(page, journey);
    await page.goto(path);
    await page.waitForLoadState('networkidle');
    const result = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21aa'])
      .analyze();
    expect(
      result.violations.map(
        (each) => `${each.id}: ${each.nodes.map((node) => node.target.join(' ')).join(', ')}`,
      ),
    ).toEqual([]);
    await page.unrouteAll();
  }
});

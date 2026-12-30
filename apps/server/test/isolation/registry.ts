// SEC-02: every shop-owned route and the isolation case that proves it refuses another shop's IDs.
//
// Add an entry in the same pull request as the route. The suite fails when:
//   - a shop-owned route has no entry (the endpoint shipped without its isolation case), or
//   - an entry has no matching route (the endpoint was removed or renamed).
//
// Key: "METHOD /path", exactly as the route is registered (for example "GET /orders/:id").
// Value: what the case checks. Every case expects `not_found` for another shop's ID (TEN-03).
//
// Since Slice 9.7, every dashboard route taking an ID is also called with another shop's real IDs, found in the running
// application rather than listed here, and must answer as it answers an ID that never existed (foreign-ids.e2e.spec.ts).
//
// GET /me: a dashboard call naming a shop the person doesn't belong to answers 404 (TEN-31), and the summary shows only
// the shop the call names. Checked over HTTP in test/dashboard.e2e.spec.ts and test/staff.e2e.spec.ts.
// The identity routes: a signed-in account can list, add and remove only its own identities (AUTH-26). Checked in
// test/identities.e2e.spec.ts, including a removal of another account's identity, which answers 404.
export const ISOLATION_REGISTRY: Readonly<Record<string, string>> = {
  'GET /me':
    'naming a shop the person does not belong to answers 404; summary shows only the named shop',
  'GET /me/identities': 'lists only the session account identities',
  // VISIT-COUNTER-PLAN §4, checked in test/visits.e2e.spec.ts: the marker names the shop the call names only, and on
  // another shop it is a visit like any other.
  'GET /me/open-marker': "marks the named shop's own link only; another shop counts the visit",
  'POST /me/identities/code': 'code is sent to the session account only',
  'POST /me/identities/verify':
    'adds an identity to the session account only; a held identity is refused',
  'POST /me/identities/oauth/:provider/start':
    'attaches the provider account to the session account only',
  'DELETE /me/identities/:id': 'another account identity answers 404; the last identity is refused',
  // The seller app's polish (F-36, O-26), checked in test/google-app-signin.e2e.spec.ts and test/me-account.e2e.spec.ts:
  // a nonce adds Google to the account it was issued to only, and a Google account another person holds is refused;
  // signing out everywhere ends only the session account's own other sessions; a name is kept on the session person's
  // own row in the named shop only.
  'POST /me/identities/google/nonce': 'the nonce adds Google to the session account only',
  'POST /me/identities/google/id-token':
    'adds Google to the session account only, with its own nonce; a held account is refused',
  'POST /me/signout-everywhere': "ends only the session account's own other sessions",
  'PUT /me/name': "keeps the name on the session person's own row in the named shop only",
  // App 1.0.2 (PLAY-RELEASE-PLAN), checked in test/account-deletion.e2e.spec.ts: a deletion is asked, coded, confirmed
  // and cancelled for the session account only; an owner's deletion takes the shops that account owns, never another's.
  'GET /me/deletion':
    "shows what the session account's own deletion would take, its own shops only",
  'POST /me/deletion/code': "sends the code to the session account's own phone or email only",
  'POST /me/deletion': 'deletes or schedules the session account only, with the shops it owns',
  'POST /me/deletion/cancel': "cancels the session account's own scheduled deletion only",
  // Slice 7.3, checked in test/email.e2e.spec.ts: the language is kept on the person's own row in the shop the call
  // names, the owner's row for an owner's session.
  'PUT /me/language': "keeps the language on the session person's own row in the named shop only",
  // Slice 7.3, checked in test/notifications.e2e.spec.ts: the bell and push are each person's own, in the named shop;
  // another person's notification is never marked read, and a subscription is only ever the session person's.
  'GET /notifications': "lists only the session person's own notifications in the named shop",
  'POST /notifications/read':
    "marks only the session person's own notifications; another's ID changes nothing",
  'GET /notifications/preferences': "shows only the session person's own switches",
  'PUT /notifications/preferences': "sets only the session person's own switches",
  'GET /push/key': "Lytro's public VAPID key, the same for every shop: nothing of a shop's",
  'POST /push/subscriptions': 'subscribes a browser for the session person only',
  'POST /push/subscriptions/check': "reads only the session person's own subscription",
  'DELETE /push/subscriptions': "removes only the session person's own subscription",
  'POST /push/test': "pushes only to the session person's own browsers",
  // Phase 7 Slice 7.4, checked in test/notices.e2e.spec.ts: the notices are Lytro's, platform-wide, but who a notice is
  // for is read from the session shop, and each read, closed banner and "I understand" is the session person's or shop's
  // own (NTC-18). Another shop's own notice answers 404 like one that never was.
  'GET /notices':
    "lists only the notices for the session shop, with the session person's own reads",
  'GET /notices/summary':
    "shows only the session shop's notices, the session person's banners and the shop's own acknowledgments",
  'GET /notices/:id': 'a notice for another shop only answers 404',
  'POST /notices/:id/read':
    "marks only the session person's own read; a notice for another shop only answers 404",
  'POST /notices/:id/dismiss':
    "closes only the session person's own banner; a notice for another shop only answers 404",
  'POST /notices/:id/acknowledge':
    'acknowledges for the session shop only; a notice for another shop only answers 404',
  // LIVE-CHAT-PLAN (PR 1), checked in test/live-chat.e2e.spec.ts: a shop's one chat with Lytro is always the session
  // shop's own -- its messages, its read mark (the session person's own), its photo uploads under its own prefix, and its
  // photos, where another shop's photo answers 404 like one that never was.
  'GET /chat': "shows only the session shop's chat, with the session person's own unread count",
  'POST /chat/messages':
    "writes only to the session shop's chat; another shop's photo upload is refused",
  'POST /chat/read': "marks only the session person's own read in the session shop",
  'POST /chat/photos': "signs an upload under the session shop's own prefix only",
  'GET /chat/photos/:id': "another shop's photo answers 404",
  // TENANT-DASHBOARD-DESIGN §7.49, checked in test/tutorials.e2e.spec.ts: the videos are Lytro's, platform-wide, but each
  // watched mark and hidden screen is the session person's own, in the session shop.
  'GET /tutorials': "shows the session person's own watched marks and hidden screens only",
  'POST /tutorials/:key/watched': "marks only the session person's own watch, in the session shop",
  'POST /tutorials/dismissals': "hides the screen's videos for the session person only",
  // ONBOARDING-FLOW-DESIGN §7.11, checked in test/tour-steps.e2e.spec.ts: a mark lands only in the session shop, for its owner.
  'POST /tour/steps':
    "records only the session shop's own owner's tour step; another shop's slug answers 404",
  // The staff routes: a shop lists, adds and changes only its own staff. Checked in test/staff.e2e.spec.ts.
  'GET /staff': 'lists only the session shop staff and seats',
  'POST /staff': 'creates staff in the session shop only; seats are counted in that shop',
  'PATCH /staff/:id': 'another shop staff member answers 404',
  // Checked in test/staff.e2e.spec.ts: another shop cannot reset a staff password.
  'POST /staff/:id/password': 'another shop staff member answers 404',
  // Checked in test/staff.e2e.spec.ts: roles are the shop's own, and a held role cannot be deleted.
  'GET /roles': 'lists only the session shop roles and holder counts',
  'POST /roles': 'creates a role in the session shop only',
  'PATCH /roles/:id': 'another shop role answers 404',
  'DELETE /roles/:id': 'another shop role answers 404; a held role is refused',
  // Checked in test/activity.e2e.spec.ts: a shop sees only its own activity log entries.
  'GET /activity': 'lists only the session shop activity log',
  // Checked in test/balance-ledger.e2e.spec.ts: a shop's balance and ledger are its own (BAL-01, tenant.balance_ledger's RLS).
  'GET /balance': "shows only the session shop's own balance and frozen flag",
  'GET /balance/ledger': "lists only the session shop's own ledger entries",
  'GET /balance/ledger/export': "exports only the session shop's own ledger entries",
  // Platform-wide data (control.rates), not tenant-owned: every shop sees the same values, so there is nothing
  // to isolate between tenants — included here only because the route is shop-reachable, not SkipTenant.
  'GET /balance/current-rates':
    'returns the same platform-wide rates regardless of which shop calls it',
  // Platform-wide data (control.platform_wallets), not tenant-owned, same reasoning as current-rates above
  // (BIL-02, BAL-03). Checked in test/platform-wallets.e2e.spec.ts.
  'GET /platform-wallets':
    'returns the same platform-wide enabled wallets regardless of which shop calls it',
  // Checked in test/essential-sms-usage.e2e.spec.ts: a shop's own sign-in-OTP usage never raises another shop's.
  'GET /balance/essential-sms': "shows only the session shop's own essential-SMS usage (AUTH-21)",
  // Checked in test/plan-purchase.e2e.spec.ts: a shop's quotes, invoices and top-ups are its own.
  'POST /balance/top-up/quote': 'creates a top-up quote scoped to the session shop only',
  'POST /balance/top-up/confirm': "another shop's top-up payment id answers not_found",
  // Checked in test/manual-entries.e2e.spec.ts: an upload is signed under the session shop, and another shop's is refused.
  'POST /balance/top-up/evidence': 'signs an upload under the session shop only',
  'POST /billing/payment-evidence': 'signs an upload under the session shop only',
  // Slice 8.8, checked in test/payment-screenshots.e2e.spec.ts: a screenshot goes only on the session shop's own payment.
  'POST /balance/top-up/:id/evidence': "another shop's top-up payment id answers not_found",
  'POST /billing/payments/:id/evidence': "another shop's payment id answers not_found",
  // Checked in test/payment-requests.e2e.spec.ts: a shop closes only its own request (BIL-19).
  'POST /balance/top-up/:id/cancel': "another shop's top-up payment id answers not_found",
  // Checked in test/lytro-payment-page.e2e.spec.ts: a shop opens the payment page only for its own payment.
  'POST /balance/top-up/:id/page': "another shop's top-up payment id answers not_found",
  // Checked in test/lytro-payment-page.e2e.spec.ts: the seller app's own payment screens (G-40…G-56) read and pay only
  // the session shop's own payment.
  'GET /balance/top-up/:id/pay': "another shop's top-up payment id answers not_found",
  'POST /balance/top-up/:id/pay': "another shop's top-up payment id answers not_found",
  'POST /billing/quote': 'creates a purchase quote scoped to the session shop only',
  'POST /billing/auto-renew': "toggles only the session shop's own auto-renew setting",
  'POST /billing/purchase': "another shop's payment id answers not_found",
  'GET /billing/invoices': "lists only the session shop's own invoices",
  'GET /billing/invoices/:id': "another shop's invoice id answers not_found",
  // Checked in test/billing-payments.e2e.spec.ts: a shop's payments to the platform are its own (BIL-19).
  'GET /billing/payments':
    "lists only the session shop's own payments (and its owner's earlier shops')",
  // Checked in test/payment-requests.e2e.spec.ts: a shop closes only its own request, and prices only its own plan.
  'POST /billing/payments/:id/cancel': "another shop's payment id answers not_found",
  'POST /billing/payments/:id/page': "another shop's payment id answers not_found",
  'GET /billing/payments/:id/pay': "another shop's payment id answers not_found",
  'POST /billing/payments/:id/pay': "another shop's payment id answers not_found",
  'GET /billing/prices': "prices against the session shop's own plan and add-ons only",
  'POST /billing/upgrade/quote': 'creates an upgrade quote scoped to the session shop only',
  'POST /billing/upgrade/confirm': "another shop's payment id answers not_found",
  // Checked in test/plan-downgrade.e2e.spec.ts: a shop schedules, previews, cancels and reads only its own.
  'POST /billing/downgrade/preview': "previews against the session shop's own plan only",
  'POST /billing/downgrade/schedule': 'schedules a downgrade scoped to the session shop only',
  'POST /billing/downgrade/cancel': "cancels only the session shop's own scheduled downgrade",
  'GET /billing/cancellation': "returns only the session shop's own cancellation status",
  'GET /billing/downgrade': "returns only the session shop's own scheduled downgrade",
  'POST /billing/close':
    "closes only the session shop's own pay-as-you-go shop, and only for its owner",
  // Checked in test/lifecycle.e2e.spec.ts: a shop cancels/undoes only its own subscription.
  'POST /billing/cancel': "cancels only the session shop's own subscription",
  'POST /billing/cancel/undo': "undoes only the session shop's own cancellation",
  // Checked in test/shop-settings.e2e.spec.ts: a shop's own contact details only (TEN-30).
  'GET /shop-settings': "reads only the session shop's own contact details",
  'PATCH /shop-settings': "shop A's owner naming shop B answers 404, never updates shop B",
  // SHOP-LINK-CHANGE-DESIGN, checked in test/shop-link.e2e.spec.ts: the card, the check and the change are always the
  // session shop's own; a name another shop holds (live or as an old link still working) is only ever reported taken.
  'GET /shop/link': "reads only the session shop's own link and its own old links",
  'GET /shop/link/check':
    "checks a name for the session shop only; another shop's link or old link reads as taken",
  'PUT /shop/link':
    "changes only the session shop's link; another shop's link or old link is refused",
  // Checked in test/data-export.e2e.spec.ts: a shop's own export requests and files only (LIF-16/17).
  'POST /exports': 'creates an export request scoped to the session shop only',
  'GET /exports': "lists only the session shop's own export requests",
  // Slice 11, checked in test/dashboard-reads.e2e.spec.ts: Home counts and the checklist's tick are the session shop's.
  'GET /home': "counts only the session shop's own products, batches, balance, payments and staff",
  'POST /home/link-shared': "records the share on the session shop's own settings only",
  // The seller app's polish: `?shop=` names only a shop the person owns; another shop's address answers 404, as does an
  // address and a header naming two shops (test/data-export.e2e.spec.ts).
  'GET /exports/:id/download':
    "another shop's export id answers not_found, never its content; ?shop= of another shop answers 404",
  // Checked in test/catalogue-products.e2e.spec.ts and test/catalogue-library.e2e.spec.ts (Phase 3 Slice 1), and at the
  // data layer in test/catalogue-db.e2e.spec.ts. GET /presets is platform data, the same for every shop.
  'GET /presets': 'returns the same platform-wide shop types regardless of which shop calls it',
  'GET /product-defaults':
    "the session shop's own business type, or its own category's behaves-like, decides the defaults; another shop's category answers 404",
  'PUT /business-type': "sets only the session shop's own business type",
  'GET /attributes':
    "lists the platform's attributes and only the session shop's own, never another shop's",
  'POST /attributes': 'creates an attribute in the session shop only',
  'PATCH /attributes/:id': "another shop's attribute (or a platform one) answers 404",
  'POST /attributes/:id/options':
    "another shop's attribute answers 404; the option is the session shop's own",
  'PATCH /attributes/:id/options/:optionId': "another shop's option answers 404",
  'GET /categories': "lists only the session shop's own categories",
  'POST /categories':
    'creates a category in the session shop only; another shop as parent answers not_found',
  'PATCH /categories/:id': "another shop's category answers 404",
  'POST /categories/:id/move':
    "another shop's category answers 404; another shop's as the parent or the place is a place this shop doesn't have (409)",
  'DELETE /categories/:id': "another shop's category answers 404",
  'PUT /categories/:id/attributes':
    "another shop's category answers 404; another shop's attribute is not_found",
  'GET /products': "lists only the session shop's own products",
  'POST /products':
    "creates in the session shop only; another shop's category, attribute or option ids are not_found",
  'GET /products/:id': "another shop's product answers 404",
  'GET /products/:id/combos': "another shop's product answers 404",
  'PATCH /products/:id': "another shop's product answers 404",
  'DELETE /products/:id': "another shop's product answers 404, archived or hard",
  'PUT /products/:id/variants': "another shop's product answers 404",
  'PUT /products/:id/attributes': "another shop's product answers 404",
  'PUT /products/:id/slug': "another shop's product answers 404",
  // Phase 3 Slice 1b, checked in test/catalogue-extras.e2e.spec.ts.
  'POST /attributes/:id/options/batch':
    "another shop's attribute answers 404; the values it adds are the session shop's own",
  'PUT /categories/:id/size-chart': "another shop's category answers 404",
  'DELETE /categories/:id/size-chart': "another shop's category answers 404",
  'POST /products/:id/duplicate':
    "another shop's product answers 404; the copy is the session shop's own",
  // Phase 3 Slice 11.7a, checked in test/catalogue-products.e2e.spec.ts.
  'POST /products/:id/restore': "another shop's product answers 404 and stays archived",
  // Slice 4.8c, covered in combos.e2e: another shop's parts come to nothing, and nothing is written.
  'POST /products/combo-quote': "another shop's variants read as if they were not there",
  'PUT /products/:id/size-chart': "another shop's product answers 404",
  'DELETE /products/:id/size-chart': "another shop's product answers 404",
  'GET /option-sets': "lists the platform's option sets and only the session shop's own",
  'POST /option-sets': 'saves the set in the session shop only',
  'DELETE /option-sets/:id': "another shop's set (or a platform one) answers 404",
  // Phase 3 Slice 1c, checked in test/delivery.e2e.spec.ts.
  'GET /locations': 'returns the same platform-wide list regardless of which shop calls it',
  'GET /delivery-zones': "lists only the session shop's own zones",
  'GET /delivery-zones/resolve': "resolves against the session shop's own zones only",
  'PUT /delivery-zones/home-area': "sets only the session shop's own home zone",
  'POST /delivery-zones': 'creates a zone in the session shop only',
  'PATCH /delivery-zones/:id': "another shop's zone answers 404",
  'PUT /delivery-zones/:id/areas': "another shop's zone answers 404",
  'DELETE /delivery-zones/:id': "another shop's zone answers 404",
  'PUT /products/:id/delivery-zones':
    "another shop's product answers 404; another shop's zone is not_found",
  // Phase 3 Slice 2a, checked in test/inventory.e2e.spec.ts.
  'GET /products/:id/stock': "another shop's product answers 404",
  'PUT /products/:id/variants/:variantId/stock': "another shop's product or variant answers 404",
  'PUT /products/:id/variants/:variantId/cost': "another shop's product or variant answers 404",
  'POST /products/:id/variants/:variantId/stock-additions':
    "another shop's product or variant answers 404",
  // Fixes 2026-11-14 (the quick stock boxes), checked in test/stock-additions.e2e.spec.ts.
  'POST /products/:id/stock-additions':
    "another shop's product, or a variant of it, answers 404 and adds nothing",
  // Quick add (TENANT-DASHBOARD-DESIGN 7.4b), checked in test/stock-split.e2e.spec.ts.
  'POST /products/:id/stock-split': "another shop's product answers 404 and keeps its shared stock",
  'GET /products/:id/variants/:variantId/stock-history':
    "another shop's product or variant answers 404",
  // Phase 3 Slice 2b, checked in test/inventory.e2e.spec.ts.
  'POST /stock-checks': "another shop's variant is not_found, and nothing is recorded",
  'GET /stock-checks': "lists only the session shop's own checks",
  'GET /stock-checks/:id': "another shop's check answers 404",
  'GET /inventory/figures': "sums only the session shop's own stock and movements",
  // Phase 3 Slice 11.9, checked in test/stock-page.e2e.spec.ts.
  'GET /inventory/stock': "lists only the session shop's own products and their stock",
  // Phase 3 Slice 3a, checked in test/inventory.e2e.spec.ts.
  'GET /products/:id/batches': "another shop's product answers 404",
  'POST /products/:id/batches/:batchId/write-off': "another shop's product or batch answers 404",
  'GET /batches': "lists only the session shop's own batches",
  // Phase 3 Slice 3b, checked in test/inventory.e2e.spec.ts.
  'GET /products/:id/variants/:variantId/serials': "another shop's product or variant answers 404",
  'POST /products/:id/variants/:variantId/serials': "another shop's product or variant answers 404",
  'PATCH /products/:id/serials/:serialId': "another shop's product or serial answers 404",
  'DELETE /products/:id/serials/:serialId': "another shop's product or serial answers 404",
  // Phase 3 Slice 11.7c, checked in test/inventory.e2e.spec.ts.
  'POST /serials/check': "only the session shop's units count as taken; another shop's never do",
  // Phase 3 Slice 4a, checked in test/purchasing.e2e.spec.ts.
  'GET /suppliers': "lists only the session shop's own suppliers",
  'POST /suppliers': 'creates a supplier in the session shop only; names are unique per shop',
  'GET /suppliers/:id': "another shop's supplier answers 404",
  'PATCH /suppliers/:id': "another shop's supplier answers 404",
  'GET /purchase-orders': "lists only the session shop's own purchases",
  'POST /purchase-orders': "another shop's variant or supplier is not_found, and nothing is saved",
  'GET /purchase-orders/:id': "another shop's purchase answers 404",
  'PATCH /purchase-orders/:id': "another shop's purchase, variant or supplier answers 404",
  'POST /purchase-orders/:id/place': "another shop's purchase answers 404",
  'POST /purchase-orders/:id/cancel': "another shop's purchase answers 404",
  'DELETE /purchase-orders/:id': "another shop's purchase answers 404",
  // Phase 3 Slice 4b, checked in test/purchasing.e2e.spec.ts.
  'POST /purchase-orders/:id/receipts':
    "another shop's purchase answers 404; another purchase's item is not_found",
  'POST /purchase-orders/:id/close': "another shop's purchase answers 404",
  'GET /products/:id/variants/:variantId/purchases':
    "another shop's product or variant answers 404",
  // Phase 3 Slice 8, checked in test/api-keys.e2e.spec.ts: a shop's API keys are its own.
  'GET /api-keys': "lists only the session shop's own keys",
  'POST /api-keys': 'makes a key for the session shop only; the 20-key limit counts that shop',
  'PATCH /api-keys/:id': "another shop's key answers 404",
  'POST /api-keys/:id/revoke': "another shop's key answers 404 and keeps working",
  // PAYG fair use (PF-36, PF-37), checked in test/payg-fair-use.e2e.spec.ts: the API's cost and cap are the shop's own.
  'GET /api-keys/charges': "the session shop's own requests, charges and cap only",
  'PUT /api-keys/cap': "sets the session shop's own cap only; another shop's stays as it was",
  // Phase 3 Slice 6a, checked in test/media.e2e.spec.ts: a shop's media is its own, and only its own ready images
  // can be attached anywhere (DAT-02, the database's media_ready_image).
  'POST /media/uploads':
    "starts an upload for the session shop only; another shop's place is not_found",
  'POST /media/:id/finish': "another shop's item answers 404",
  'GET /media': "lists only the session shop's own ready media",
  'GET /media/usage': "counts only the session shop's own stored files",
  // OVER-QUOTA-ORDERS-DESIGN OQ-D9, checked in test/over-limit-items.e2e.spec.ts: a fresh shop's list is its own two files
  // only, beside every other shop's media in the same database.
  'GET /media/biggest': "lists only the session shop's own files, the biggest first",
  'GET /media/:id': "another shop's item answers 404",
  'DELETE /media/:id': "another shop's item answers 404 and stays",
  'PUT /products/:id/images':
    "another shop's product answers 404; another shop's image is not_found",
  // Phase 3 Slice 6b, checked in test/media-video.e2e.spec.ts.
  'PUT /products/:id/video':
    "another shop's product answers 404; another shop's video is not_found",
  'PUT /shop-settings/logo': "sets only the session shop's logo; another shop's image is not_found",
  // Phase 3 Slice 10, checked in test/usage.e2e.spec.ts.
  'GET /usage': "counts only the session shop's own products, seats, media, requests and SMS",
  // Phase 3 Slice 10, checked in test/downgrade-checklist.e2e.spec.ts.
  'GET /billing/downgrade/checklist': "shows only the session shop's own downgrade and counts",
  // Phase 3 Slice 10a.1, checked in test/addons.e2e.spec.ts: the catalogue is platform-wide, the prices and purchases the
  // shop's own.
  'GET /addons':
    "prices the platform-wide catalogue against the session shop's own period and limits",
  // UI/UX batch 2, checked in test/addons.e2e.spec.ts: priced against the session shop's own period and limits.
  'GET /addons/price': "prices against the session shop's own period and limits only",
  'GET /addons/mine': "lists only the session shop's own add-ons",
  'POST /addons/quote': 'creates an add-on quote scoped to the session shop only',
  'POST /addons/purchase': "another shop's payment id answers not_found",
  // Phase 3 Slice 10a.2, checked in test/addon-renewal.e2e.spec.ts.
  'PATCH /addons/mine/:id': "another shop's add-on answers not_found",
  // Phase 3 Slice 10a.3, checked in test/addon-packs.e2e.spec.ts: packs and the switches are the session shop's own.
  'POST /addons/packs': "buys into the session shop's own balance and cycle only",
  'PATCH /addons/auto-buy': "sets only the session shop's own auto-buy switches",
  // The public API (API-10, TEN-02): the shop comes from the key alone, whatever the request names.
  'GET /public/shop': "answers the key's own shop only; a shop id sent with the request is ignored",
  // MORE-ORDERS-PLAN MO-1, checked in test/meta-shop-events.e2e.spec.ts: a shopper's browser event copied to the key's
  // own shop's pixel only; another shop's settings are never read.
  'POST /public/shop/meta-events': "queues a copy for the key's own shop only",
  // OPERATOR-CREATED-SHOPS-PLAN CS-11, checked in test/created-shops.e2e.spec.ts: counts an opening of the key's own
  // shop only, and nothing for a shop Lytro did not create.
  'POST /public/shop/opened': "counts an opening of the key's own shop only",
  // MORE-ORDERS-PLAN MO-4, checked in test/incomplete-orders.e2e.spec.ts: a draft lands in the key's own shop only; a
  // visit key another shop used is that shop's own draft, never touched.
  'POST /public/shop/order-drafts': "keeps a draft in the key's own shop only",
  // VISIT-COUNTER-PLAN VC-1, checked in test/visits.e2e.spec.ts: a view counts for the key's own shop only; a member or
  // link marker of another shop doesn't keep it out.
  'POST /public/shop/visits': "counts a view of the key's own shop only",
  // Phase 3 Slice 9a, checked in test/public-catalogue.e2e.spec.ts: the catalogue of the key's shop only.
  'GET /public/catalogue/version': "the key's own shop's version only",
  'GET /public/catalogue/products': "lists and searches only the key's own shop's active products",
  'GET /public/catalogue/products/:id': "another shop's product, by its link, is not found",
  // OFFERS-PLAN, checked in test/offers.e2e.spec.ts: an offer's link answers only on its own shop's key.
  'GET /public/catalogue/offers/:slug': "another shop's offer, by its link, is not found",
  'GET /public/catalogue/categories': "only the key's own shop's visible categories",
  // Load fix 3 (the owner, 2026-11-20), checked in test/storefront-catalogue-lists.e2e.spec.ts: the storefront's own
  // server only (StorefrontSecretGuard), each list read for the key's shop as GET /public/catalogue/products reads it.
  'POST /public/catalogue/lists':
    "lists only the key's own shop's active products; another shop's category answers null",
  // Phase 3 Slice 12a, checked in test/storefront.e2e.spec.ts: the delivery estimate prices the key's own shop's items
  // only; the thana list is the same platform-wide list for every shop.
  'GET /public/locations': 'returns the same platform-wide thana list whichever key asks',
  'POST /public/delivery-estimate':
    "another shop's variant is not_found; zones are the key's own shop's",
  // Phase 4 Slice 4.2, checked in test/public-orders.e2e.spec.ts.
  'POST /public/orders': "another shop's variant is not_found; the order is the key's own shop's",
  'GET /public/track/:trackingId': "another shop's order, by its tracking ID, is not_found",
  // Phase 3 Slice 9b, checked in test/ad-tracking-feed.e2e.spec.ts.
  'GET /ad-tracking': "shows only the session shop's own ad tracking",
  // FACEBOOK-CONNECT-PLAN FC-1 to FC-14: the session shop's own Facebook connection; Meta's state is bound to the shop
  // and the person, so another shop's state is refused (test/meta-connect.e2e.spec.ts).
  'GET /meta-connection': "shows only the session shop's own Facebook connection",
  'POST /meta-connection/start': "opens Meta's window for the session shop only",
  'POST /meta-connection/finish': 'finishes only with a state made for the session shop and person',
  'POST /meta-connection/retry': "retries only the session shop's own setup steps",
  'DELETE /meta-connection': "disconnects only the session shop's own connection",
  // FACEBOOK-CONNECT-PLAN FC-20 to FC-37 (PR 2), checked in test/facebook-import.e2e.spec.ts: the session shop's own
  // imports, post records and drafts, under row-level security; another shop's import or post answers 404.
  'GET /facebook-import': "shows only the session shop's own imports and drafts",
  'GET /facebook-import/estimate': "reads only the session shop's own connected page",
  'POST /facebook-import': "starts an import of the session shop's own page only",
  'GET /facebook-import/drafts': "lists only the session shop's own drafts",
  'GET /facebook-import/products': "lists only the session shop's own products from its page",
  'GET /facebook-import/products/:productId':
    "another shop's product shows no marks, as one that never was",
  'POST /facebook-import/posts/:postId/price': "another shop's post answers 404",
  'POST /facebook-import/posts/:postId/product': "another shop's post answers 404",
  'GET /facebook-import/runs/:runId': "another shop's import answers 404",
  'GET /facebook-import/runs/:runId/skipped': "another shop's import answers 404",
  'POST /facebook-import/runs/:runId/resume': "another shop's import answers 404",
  'POST /facebook-import/runs/:runId/without-ai': "another shop's import answers 404",
  'GET /facebook-import/runs/:runId/undo': "another shop's import answers 404",
  'POST /facebook-import/runs/:runId/undo': "another shop's import answers 404",
  'PUT /ad-tracking': "sets only the session shop's own ad tracking",
  'DELETE /ad-tracking': "removes only the session shop's own ad tracking",
  'GET /catalog-feed': "shows only the session shop's own feed link",
  'POST /catalog-feed/regenerate': "replaces only the session shop's own feed link",
  'GET /public/feeds/meta/:file':
    "a feed is the token's own shop's only; another token or none is not found",
  // Phase 3 Slice 11.2, checked in test/brand.e2e.spec.ts.
  'GET /brand': "reads only the session shop's own brand identity",
  'PUT /brand': "saves only the session shop's identity; another shop's image is not_found",
  'PUT /brand/switch': "switches only the session shop's own identity",
  // STOREFRONT-BUILDER-PLAN, checked in test/storefront-design.e2e.spec.ts: a shop's design and icon are its own.
  'GET /storefront/design': "reads only the session shop's own design",
  'PUT /storefront/design':
    "saves only the session shop's draft; another shop's photo, category or product is not_found",
  'DELETE /storefront/design/draft': "drops only the session shop's own draft",
  'POST /storefront/design/publish': "publishes only the session shop's own draft",
  'POST /storefront/design/back': "puts back only the session shop's own previous design",
  'POST /storefront/design/preview': "a preview link opens only the session shop's own draft",
  // STOREFRONT-BUILDER-PLAN DC-2, DC-6 to DC-8, checked in test/design-cards.e2e.spec.ts: a shop's cards are its own.
  'GET /storefront/design/cards': "lists only the session shop's own products and designs",
  'PUT /storefront/design/cards/order':
    "orders only the session shop's own cards; another shop's product or design is not_found",
  'PUT /storefront/design/cards/designs': "switches only the session shop's own design cards",
  'PUT /shop-settings/icon': "sets only the session shop's icon; another shop's image is not_found",
  // ONBOARDING-FLOW-DESIGN §7.2 (PR B), checked in test/sample-products.e2e.spec.ts: a preview opens only the shop its
  // link or token was made for, and only while the session that asked for it lasts and belongs to that shop; another
  // shop's link or token answers 404, as one that never was, and another shop's sample variant prices nothing.
  // ONBOARDING-FLOW-DESIGN §7.7, checked in test/hand-off.e2e.spec.ts: a link opens only the session person in the shop the
  // call names; another shop's slug answers 404. Its trade (POST /auth/hand-off, a platform route) opens nothing for
  // another shop's, a used, an expired or a made-up token -- the plain sign-in answer, never a 200.
  'POST /hand-off': 'links only the session person in the named shop; another shop answers 404',
  'POST /samples/preview': "a link opens only the session shop's own preview, for that session",
  'DELETE /samples': "removes only the session shop's own sample products",
  'POST /public/shop/preview': "another shop's link answers not_found, as an ended one",
  'GET /public/shop/preview': "another shop's preview token answers not_found, as an ended one",
  // Phase 3 Slice 13, checked in test/custom-domains.e2e.spec.ts: a shop's own domain is its own.
  'GET /domain': "reads only the session shop's own domain",
  'POST /domain': 'adds a domain to the session shop only; one active on another shop is taken',
  'POST /domain/check': "checks only the session shop's own domain",
  'DELETE /domain': "removes only the session shop's own domain; another shop's is untouched",
  // Phase 4 Slice 4.1, checked in test/orders.e2e.spec.ts: a shop's orders are its own.
  'GET /orders': "lists and searches only the session shop's own orders",
  'POST /orders':
    "another shop's variant is not_found and nothing is saved; a key is the session shop's own",
  'POST /orders/quote': "another shop's variant is not_found",
  // Phase 7 Slice 7.6, checked in test/address-reads.e2e.spec.ts: it names no shop's IDs. The read is charged to the
  // session shop, from its own balance or its own allowance, and its row is under that shop's RLS.
  'POST /orders/read-address':
    "charges only the session shop's own balance or allowance; it takes no other shop's IDs",
  'GET /orders/:id': "another shop's order answers 404",
  // MORE-ORDERS-PLAN MO-4, checked in test/incomplete-orders.e2e.spec.ts: a shop's incomplete orders are its own.
  'GET /orders/incomplete': "lists only the session shop's own incomplete orders",
  'GET /orders/incomplete/:incompleteId': "another shop's incomplete order answers 404",
  'DELETE /orders/incomplete/:incompleteId': "another shop's incomplete order answers 404",
  // Slice 4.8a, checked in test/orders.e2e.spec.ts: only the session shop's own couriers.
  'GET /orders/couriers': "lists only the session shop's own couriers",
  // Slice 4.8a, checked in test/order-fulfilment.e2e.spec.ts: another shop's order answers 404.
  'GET /orders/:id/serials': "another shop's order answers 404",
  // Slice 4.8a, checked in test/orders.e2e.spec.ts: only the session shop's products; another shop's answers 404.
  'GET /orders/picker': "lists only the session shop's own products",
  'GET /orders/picker/:productId': "another shop's product answers 404",
  'PATCH /orders/:id': "another shop's order answers 404",
  'POST /orders/:id/calls': "another shop's order answers 404",
  'POST /orders/:id/cancel': "another shop's order answers 404 and keeps its stock held",
  'POST /orders/:id/override': "another shop's order answers 404",
  // OVER-QUOTA-ORDERS-DESIGN OQ-3, OQ-12, checked in test/over-quota-orders.e2e.spec.ts.
  'POST /orders/:id/unlock': "another shop's order answers 404, shows nothing and charges nothing",
  'POST /orders/unlock-all':
    "opens only the session shop's own locked orders, charging its own credits; another shop's stay locked",
  // OQ-8, OQ-12, OQ-14, OQ-S4, checked in test/over-quota-orders.e2e.spec.ts and test/over-limit-items.e2e.spec.ts.
  'GET /over-quota': "counts only the session shop's own orders, credits and switches",
  'PUT /over-quota/settings':
    "sets the session shop's own switches only; another shop's stay as they were",
  // PAYG fair use (PF-2), checked in test/payg-fair-use.e2e.spec.ts.
  'POST /orders/:id/unlock-phone':
    "another shop's order answers 404, shows nothing and charges nothing",
  // Phase 4 Slice 4.3, checked in test/order-fulfilment.e2e.spec.ts.
  'POST /orders/:id/ship': "another shop's order answers 404 and keeps its stock held",
  // Phase 6 Slice 6.1, checked in test/courier-booking.e2e.spec.ts: a shop's parcels and connections are its own.
  'POST /orders/:id/book': "another shop's order answers 404, with nothing sent to any courier",
  'POST /orders/:id/parcel/settle': "another shop's order answers 404",
  'POST /orders/:id/parcel/sync':
    "another shop's order answers 404, with nothing asked of any courier",
  'GET /couriers/connections/:key/address': "shows only the session shop's own address and token",
  'POST /couriers/connections/:key/address':
    "replaces only the session shop's own address and token",
  'POST /orders/:id/parcel/cancel': "another shop's order answers 404",
  // Slice 6.7's build, checked in test/courier-screens.e2e.spec.ts.
  'POST /orders/:id/parcel/seen': "another shop's order answers 404 and keeps its attention",
  'GET /couriers/adapters':
    'returns the same platform-wide couriers regardless of which shop calls it',
  'GET /couriers/connections': "lists only the session shop's own connections",
  // Checked in test/sms-events.e2e.spec.ts (Slice 7.2): one shop's SMS settings, log and report never show another's.
  'GET /sms/settings': "shows only the session shop's own SMS settings and spend",
  'PATCH /sms/settings': "changes only the session shop's own SMS settings",
  'POST /sms/settings/templates/:event/reset': "resets only the session shop's own template",
  'GET /sms/report': "counts only the session shop's own SMS",
  'GET /sms/log': "lists only the session shop's own SMS; another shop's order ID lists none",
  // Phase 7 Slice 7.5, checked in test/fraud-checks.e2e.spec.ts: a shop's checks and rule are its own, under its RLS. A
  // check names a phone, not a shop's ID; it asks Steadfast with the session shop's own key and reuses only its own answers.
  'POST /fraud-checks':
    "checks with the session shop's own Steadfast key and own orders; reuses only its own answers",
  'GET /fraud-checks':
    "reads only the session shop's own checks; another shop's check of a phone shows none",
  // Slice 7.7, checked in test/fraud-checks.e2e.spec.ts: another shop's order answers 404; the check and why it
  // didn't run are read under the session shop's RLS.
  'GET /fraud-checks/orders/:orderId':
    "another shop's order answers 404; reads only the session shop's own order's automatic check",
  'GET /fraud-checks/rule': "reads only the session shop's own automatic check",
  'PUT /fraud-checks/rule': "changes only the session shop's own automatic check",
  'POST /couriers/connections': "saves only into the session shop's own connections",
  'DELETE /couriers/connections/:key': "removes only the session shop's own connection",
  'PUT /couriers/connections/:key/default': "changes only the session shop's own default",
  'GET /couriers/:key/areas': "offers areas only for the session shop's own order",
  'GET /couriers/:key/last-place': "another shop's order answers 404",
  'GET /couriers/:key/places': "another shop's order answers 404",
  'GET /couriers/connections/:key/stores': "lists the stores of the session shop's own connection",
  'GET /couriers/connections/:key/store-places':
    "lists the courier's places through the session shop's own connection",
  'POST /couriers/connections/:key/stores':
    "adds a store in the session shop's own courier account and chooses it there only",
  'PUT /couriers/connections/:key/store': "changes only the session shop's own pickup store",
  // Phase 6 Slice 6.5, checked in test/courier-money.e2e.spec.ts: a shop's courier payouts are its own.
  'GET /couriers/payouts': "lists only the session shop's own payouts",
  'GET /couriers/payouts/:id': "another shop's payout answers 404",
  'POST /orders/:id/hand-over': "another shop's order answers 404",
  'POST /orders/:id/deliver': "another shop's order answers 404",
  'POST /orders/:id/returns': "another shop's order answers 404",
  // Phase 4 Slice 4.4a, checked in test/customers.e2e.spec.ts.
  'GET /customers': "lists and searches only the session shop's own customers",
  'GET /customers/:id': "another shop's customer answers 404",
  'DELETE /customers/:id': "another shop's customer answers 404 and keeps its details",
  'POST /customers/:id/password': "another shop's customer answers 404 and their password stays",
  // OFFERS-PLAN, checked in test/offers.e2e.spec.ts: a shop's offers and the products they hold are its own.
  'GET /offers': "lists only the session shop's own offers",
  'GET /offers/pickable': "lists only the session shop's own products and the offers holding them",
  'POST /offers/preview': "another shop's product or design is not_found",
  'POST /offers': "another shop's product or design is not_found",
  'GET /offers/:id': "another shop's offer answers 404",
  'PATCH /offers/:id': "another shop's offer answers 404 and keeps its products and prices",
  'POST /offers/:id/start': "another shop's offer answers 404 and changes no price",
  'POST /offers/:id/end': "another shop's offer answers 404 and changes no price",
  'POST /offers/:id/copy': "another shop's offer answers 404",
  'DELETE /offers/:id': "another shop's offer answers 404 and stays",
  // Phase 4 Slice 4.6a, checked in test/tax-classes.e2e.spec.ts: a shop's tax classes are its own.
  'GET /tax-classes': "lists only the session shop's own classes and default",
  'POST /tax-classes': 'a name another shop uses is still free here',
  'PUT /tax-classes/default': "another shop's class answers not_found",
  'PATCH /tax-classes/:id': "another shop's class answers 404 and keeps its rate",
  'DELETE /tax-classes/:id': "another shop's class answers 404 and stays",
  // Phase 4 Slice 4.7, checked in test/sales-figures.e2e.spec.ts: a shop's sales are its own orders'.
  'GET /sales':
    "counts only the session shop's own orders; another shop's product sells nothing here",
  'GET /sales/best-sellers': "ranks only the session shop's own products",
  // Phase 4 Slice 4.4b, checked in test/shopper-accounts.e2e.spec.ts: a shopper belongs to the key's own shop.
  'POST /public/shopper/code':
    "a phone with an account in another shop still gets a code here; the cost is this shop's",
  'POST /public/shopper/signup': "another shop's code makes no account here",
  'POST /public/shopper/signin': "another shop's account does not sign in here",
  'POST /public/shopper/signout': "another shop's token is refused",
  'GET /public/shopper/me': "another shop's token is refused",
  'PATCH /public/shopper/me': "another shop's token is refused",
  'POST /public/shopper/password': "another shop's token is refused",
  'GET /public/shopper/addresses': "another shop's token is refused",
  'POST /public/shopper/addresses': "another shop's token is refused",
  'PATCH /public/shopper/addresses/:id': "another shopper's address answers 404",
  'DELETE /public/shopper/addresses/:id': "another shopper's address answers 404 and stays",
  'GET /public/shopper/orders': "lists only the key's own shop's orders with the shopper's phone",
  // Phase 4 Slice 4.3b, checked in test/order-payments.e2e.spec.ts.
  'POST /orders/:id/payments':
    "another shop's order answers 404; a transaction ID another shop recorded is refused",
  'POST /orders/:id/payments/:paymentId/void':
    "another shop's order or payment answers 404 and the payment stays live",
  'DELETE /orders/:id': "another shop's order answers 404 and is kept",
  // Phase 5 Slice 5.1, checked in test/payment-methods.e2e.spec.ts: a shop's payment accounts are its own.
  'GET /payment-methods': "lists only the session shop's own accounts",
  // Phase 5 Slice 5.7, checked in test/gateway.e2e.spec.ts.
  'PUT /payment-methods/:method/way': "changes only the session shop's own way",
  'PUT /payment-methods/accounts/:id/gateway': "another shop's account answers not_found",
  'DELETE /payment-methods/accounts/:id/gateway': "another shop's account answers not_found",
  'POST /payment-methods/accounts/:id/gateway/test': "another shop's account answers not_found",
  'POST /payment-methods/accounts/:id/automated': "another shop's account answers not_found",
  'POST /public/pay/:ref/checkout':
    "the reference names the shop; another shop's method isn't offered",
  'GET /public/pay/:ref/gateway-return':
    "the reference names the shop; another's paymentID changes nothing",
  'PUT /payment-methods/:method':
    "another shop's account answers not_found and stays; the same number is still free here",
  'GET /public/payment-methods': "shows only the key's own shop's active accounts",
  // Phase 5 Slice 5.2, checked in test/payment-sessions.e2e.spec.ts: a session's reference reaches its own shop only.
  'GET /public/pay/:ref':
    "an unknown reference answers 404; the page shows only its own shop's methods",
  'POST /public/pay/:ref/transaction':
    "an unknown reference answers 404; an ID another shop's payment holds is refused",
  // Phase 5 Slice 5.2b, checked in test/payment-links.e2e.spec.ts.
  'POST /orders/:id/payment-link': "another shop's order answers 404 and gets no link",
  'POST /public/pay/:ref/report':
    "an unknown reference answers 404; a report names the reference's own shop",
  // Phase 5 Slice 5.3, checked in test/payment-verify.e2e.spec.ts.
  'GET /payments': "lists only the session shop's payments",
  'GET /payments/export': "exports only the session shop's payments",
  'POST /payments/:id/verify': "another shop's payment answers 404 and stays waiting",
  'POST /payments/:id/reject': "another shop's payment answers 404 and its order stays",
  'POST /orders/:id/payments/:paymentId/refund':
    "another shop's order or payment answers 404 and the payment still counts",
  // Phase 5 Slice 5.4a, checked in test/listener-devices.e2e.spec.ts: a shop's listener phones are its own.
  'POST /listener/pairing-codes': 'a code pairs a phone with the session shop only',
  'GET /listener/devices': "lists only the session shop's phones",
  'PATCH /listener/devices/:id': "another shop's phone answers 404 and keeps its name",
  'POST /listener/devices/:id/revoke': "another shop's phone answers 404 and keeps working",
  'POST /public/listener/pair': "a code pairs a phone with the code's own shop only",
  'POST /public/listener/heartbeat': "a phone's token reaches its own shop only",
  // Phase 5 Slice 5.4b, checked in test/listener-receipts.e2e.spec.ts.
  'GET /listener/receipts': "lists only the session shop's receipts",
  'POST /public/listener/messages': "a phone's receipts meet only its own shop's payments (VER-05)",
  'GET /public/listener/messages': "shows a phone only its own shop's receipts",
  'POST /public/listener/test-mode': "a phone's token reaches its own shop only",
  'POST /public/listener/unpair': "a phone's token revokes that phone only",
  'PATCH /public/pay/:ref/transaction':
    "the reference names the session and its shop; never another shop's",
};

# Deployment

Status: built in Phase 9 Slice 9.1 (2026-11-12). Every container, the edge, the deploy and the server's setup are in
`deploy/` and `.github/workflows/deploy.yml`, proven by the deploy rehearsal on each change to them. `deploy/README.md`
is the procedure. Staging (`staging.lytro.app`, D9-9) runs on a 2 vCPU / 3 GB BDIX server; production comes with Slice
9.10 (D9-24).

## 1. Why this shape

Four apps are frontend-facing (`apps/website`, `apps/dashboard`, `apps/operator`, `apps/storefront`; the dashboard is `apps/admin` until Phase 3's Slice 0b renames it and moves the operator console out, D3-12), plus the backend
(`apps/server`) and Postgres. The budget constraint already stated in `ENGINEERING-STANDARDS.md` §0 (500
tenants, one VPS, no rewrite at 10,000) applies here exactly as it does to the backend: everything below runs
on one VPS, behind one reverse proxy, as containers — no per-service cloud platform, no CDN subscription, no
managed database, until real load or revenue justifies the cost.

## 2. Topology

Drawn, with what each part did under staging's load and which requests pass through Caddy: `SYSTEM-UNDER-LOAD.md`.

```
                    ┌──────────────────────────────────────────────────────┐
                    │                     Caddy (edge)                      │
                    │  TLS termination, wildcard cert, host routing,        │
                    │  adds the edge secret                                 │
                    └───┬─────────────┬─────────────┬─────────────┬─────────┘
                        │             │             │             │
                        ▼             ▼             ▼             ▼
                   dashboard      operator       website      storefront
                 app.lytro.app  admin.lytro.app  lytro.app    *.lytro.app
                  static dist/   static dist/   (Next, SSR)   (Next, SSR)
                  no process     no process     container     container
                        │             │             │             │
                        └──── /api ───┘             └──────┬──────┘
                               │                           │
                               └─────────────┬─────────────┘
                                             ▼
                                  server (NestJS, container)
                                             │
                                             ▼
                                   postgres (container)
```

**Two separate static apps (D3-12, Phase 3 Slice 0b).** The tenant dashboard and the operator console are
different builds, each with its own:
- host
- directory on disk
- Content Security Policy
- release

Neither app's files contain the other's screens or API calls. Each calls the backend through Caddy's `/api/*`
rule on its own host. Session cookies are host-only (`TEN-29`), so a seller's session exists only on
`app.lytro.app` and an operator's only on `admin.lytro.app`. `apps/dashboard` (built 2026-10-19 from the
onboarding design) serves `app.lytro.app`; `apps/operator` (built the same day, the inverted console of
BRAND-IDENTITY.md §8.4) serves `admin.lytro.app`.

## 3. Why Caddy, not nginx

`*.lytro.app` needs a **wildcard TLS certificate**, which needs the ACME **DNS-01** challenge, not the simpler
HTTP-01 one. Caddy does this natively — built-in ACME client, a DNS-provider plugin for the DNS-01 step,
automatic renewal, no cron job to maintain. nginx needs certbot bolted on as a second piece of software with
its own renewal hook to keep working. For a solo-maintained deployment, one less moving part to operate is
worth more here than nginx's larger ecosystem.

Caddy is open source (Apache 2.0), free for any use including commercial, with no license fee and no feature
gated behind payment — including the automatic-HTTPS/wildcard-cert support this plan relies on. (Its
maintainer separately sells paid support contracts; the server itself is not paid software.)

## 4. DNS records

The platform domain is `lytro.app` (decided 2026-10-18). Every host below is on it.

**Target layout (D3-11, decided 2026-10-18).** `deploy/Caddyfile`, the apps and the Phase 1–2 test plans still
implement the earlier path-split layout (the dashboard on the apex and on every shop's subdomain) until Phase
3's Slice 0 lands; that slice changes all of them together. The operator console moves to its own app,
`apps/operator`, in Slice 0b (D3-12), which also renames `apps/admin` to `apps/dashboard`.

| Record | Target | Purpose |
|---|---|---|
| `lytro.app` (apex) | VPS IP | marketing site (`apps/website`) only |
| `www.lytro.app` | VPS IP | redirects to the apex |
| `app.lytro.app` | VPS IP | sign-up, sign-in, create-shop and the tenant dashboard at `/<shop>` (`apps/dashboard`) |
| `admin.lytro.app` | VPS IP | operator console (`apps/operator`, its own build, D3-12) |
| `api.lytro.app` | VPS IP | the public API at `/v1/...` (`apps/server`), API keys only (API-14) |
| `pay.lytro.app` | VPS IP | the hosted payment page for manual payments, and the return address for wallet gateways (PAY-01, PAY-06); Phase 5 |
| `download.lytro.app` | the downloads bucket (an R2 custom domain, not the VPS) | the listener app's file and `latest.json` at its root (§8, SITE-PAGES-DESIGN §6); the seller app's in its folder `seller/` (deploy/README.md, "The seller app's release") |
| `media.lytro.app` | the media bucket's own custom domain behind Cloudflare's cache (not the VPS) | every shop's public media (MED-02, D9-31): Cloudflare's cache, then R2 on a miss; nothing is counted per shop |
| `*.lytro.app` (wildcard) | VPS IP, **proxied by Cloudflare** in production (D9-32, §9f); DNS only on staging | every shop's public pages: storefront and landing pages (`apps/storefront`) only. Covers every tenant automatically; no per-shop DNS entry is ever created. `app`, `admin` and `www` are reserved labels (TEN-26), so no shop can take them. |

## 5. Routing rules

**Correction, 2026-10-09:** the first draft of this section routed `/auth*` to `apps/admin`'s static build on
every host. That's wrong — the backend's own API routes live at that same prefix (`/auth/phone/code`,
`/auth/operator/signin`, ...), and the admin SPA calls them as same-origin, relative fetches (`/auth/...`).
The rule as first written would have swallowed every one of those calls into "serve `index.html`" instead of
reaching the backend at all. Fixed below by giving the backend its own reserved prefix, checked first, on
every host.

One `Caddyfile`, with a rule checked first on the two app hosts, `app.lytro.app` and `admin.lytro.app`:

- **`/api/*`** → reverse-proxy to `server` unchanged, with `x-lytronix-edge-secret` added (§6). This is how
  the dashboard and the operator console reach the backend: same-origin, relative fetches to `/api/v1/...` on
  their own host. **Updated 2026-10-14 (API-14):** the backend itself serves every route under `/api/v1/...`
  (the exact prefix the apps call), so Caddy strips nothing — a plain `handle`, not `handle_path`.
  **Corrected 2026-10-22 (KNOWN-GAPS §90):** each app's files and their `index.html` fallback sit in their own
  catch-all `handle`, so the `/api/*` rule is really checked first; at the top level Caddy's `try_files` had rewritten
  every API call to `index.html` before any `handle` ran.
- **Not on any other host (D3-11).** The apex serves the marketing site only, and a shop's host serves its
  public pages only, the storefront owning every path there (`TEN-08`, `SFT-02`), so neither forwards `/api`.
  The storefront and the website call the backend server-side, inside the deployment (§6), and code running
  in a shopper's browser uses the public API at `api.lytro.app` with a public key (`API-14`, D3-1). Until
  Slice 0 lands, `deploy/Caddyfile` still forwards `/api/*` on every host, as the earlier layout needed.

Then, per host, one rule each and no path lists:

- **`lytro.app`** → reverse-proxy to `website`. `www.lytro.app` redirects here.
- **`app.lytro.app`** → serve `apps/dashboard`'s static build, with a fallback to `index.html` for any unmatched
  path (the client-side router takes over): sign-up, sign-in, create-shop, the password screens, the
  dashboard at `/<shop>/...`, and the OAuth callback. `OAUTH_CALLBACK_BASE` is `https://app.lytro.app`:
  Google and Facebook send the browser back to `/auth/oauth/:provider/callback`, a route of the SPA, which
  reads `code`/`state` off its own URL and calls `/api/v1/auth/oauth/:provider/callback` itself, then routes
  on the response's `next` like a normal sign-in.
  **Added 2026-10-28 (Slice 11.13a, KNOWN-GAPS §65):** under its own Content Security Policy
  (`dashboard_csp`). Scripts, styles, fetches, the service worker and the shop's manifest come from the
  dashboard's own origin. The exceptions:
  - a shop's images and video from `MEDIA_PUBLIC_BASE_URL`;
  - uploads to `MEDIA_STORAGE_ENDPOINT`;
  - Google Fonts, for a shop's brand fonts;
  - `blob:` video, for the barcode reader's fallback.

  A Permissions-Policy keeps the camera for its own IMEI scanning and turns off the microphone, geolocation
  and payment.

  Caddy's environment therefore carries those two media settings, with the same values as the server's:
  - `MEDIA_PUBLIC_BASE_URL` is an origin with no path;
  - uploads are path-style, as R2 is used.

  Left unset, Caddy writes nothing there and the media sources fall away, as media itself is off.
- **`admin.lytro.app`** → serve `apps/operator`'s static build from its own directory, with a fallback to
  `index.html` for any unmatched path (the console's own router takes over), under its own strict Content
  Security Policy (`operator_csp` in `deploy/Caddyfile`). Scripts, styles, fetches, the service worker and the
  manifest come from the console's own origin only. The two exceptions are Google Fonts' stylesheet and font
  files, and `data:` images for the two-factor QR code. No inline script, no plugin, no framing. No
  operator code ships to sellers, and no seller code to operators (D3-12). The old `apps/admin` build that
  carried both was removed on 2026-10-19; `apps/operator` replaced it the same day.
- **`api.lytro.app`** → reverse-proxy every path to `server` as it came, with the edge secret added. The server serves
  `/v1/...` here from its public routes and refuses every other route on this host (`PublicApiHost`, `TenantGuard`):
  the public API with a key, a wallet gateway's return, the listener app, and couriers' and Resend's messages at
  `/v1/webhooks/...`. Keys only: the backend refuses a session cookie here (API-14). This is the one address in the
  public API's documentation. **Corrected 2026-11-10 (KNOWN-GAPS §141):** this rule rewrote `/v1/*` to `/api/v1/*`,
  which the server doesn't serve on this host, and answered every other path 404 itself, so nothing got through.
  Every host in `deploy/Caddyfile` is named from `PLATFORM_DOMAIN`, the server's own setting, `lytro.app` when unset,
  and `apps/server/test/caddy-edge.e2e.spec.ts` runs the file in Caddy in front of the server to prove these rules.
- **`pay.lytro.app`** → `server`, with the edge secret added: the hosted payment page, drawn by the backend, which sets a
  Content Security Policy allowing only the page's own files and the media address for a shop's logo (PAY-23). Every
  address on this host is one of the page's own routes (`PaymentPageHost`). A wallet gateway returns to the public API,
  which settles the payment and sends the shopper here, and the page redirects to the session's return address.
- **`*.lytro.app`** (any other single-label host, a shop's own subdomain) → reverse-proxy to `storefront`,
  which reads `Host` itself to resolve which tenant to render (SFT-01). Every path belongs to the storefront,
  including the shopper sign-in (SFT-09); nothing here serves the dashboard.

**Replaced 2026-10-18 (D3-11).** Until then the apex and every shop's subdomain split their paths between the
dashboard app and the website or storefront, using hand-maintained path lists that fell out of step with the
app's routes more than once (the 2026-10-09 correction, and staff sign-in, which no list covered). One rule per
host removes the lists. The earlier rules are in this file's git history, and the Phase 1 plan's slice 9
walkthrough still describes them.

## 6. The edge secret (already built, on the backend side)

`TenantGuard`/`EdgeSecret` (`apps/server/src/common/guards/edge-secret.ts`, header `x-lytronix-edge-secret`)
already requires a trusted edge to vouch for the `Host` header on every request reaching the backend — this
predates this document and isn't new. Caddy, as that edge, must:

- Pass `Host` through unmodified (its default `reverse_proxy` behavior — no explicit handling needed).
- Add `x-lytronix-edge-secret: <the configured secret>` on every proxied request to `server`, `website` and
  `storefront` (the two Next.js apps also call the backend, server-side, and need the same header on *their*
  outbound requests to it).
- The secret itself is a deployment secret (environment variable on the Caddy host and on each app container
  that calls the backend), never committed, matching how every other secret in this codebase is handled
  (`SEC-10`'s framing, even though this isn't a courier/gateway credential specifically).

## 7. Custom domains (`TEN-09`, `TEN-11`, `TEN-13`, `TEN-24`) — no manual mapping, ever

Built in `PHASE-3-PLAN.md` Slice 13 (D3-13): the records below, the checks, the ask endpoint and the Caddyfile's
on-demand TLS. The server's `PLATFORM_ADDRESSES` (comma-separated IPv4, required in production) is the VPS's public
address: what a root domain's A record must be, and what the Domain page tells the seller to enter.

A Growth/Pro tenant can point their own domain (e.g. `fashionhouse.com`) at their shop instead of
`fashion-house.lytro.app`. Nothing about this needs a human to edit Caddy's config per tenant — the mechanism
is fully automatic on the platform side, split across three pieces that are each already required by the SRS:

- **Tenant's own action (manual, unavoidable):** they add DNS records at their own registrar, pointing their domain
  at this platform and naming their shop: for a name like `www.megh.com`, one CNAME to `megh.lytro.app`; for a root
  domain like `megh.com`, the A record to `PLATFORM_ADDRESSES` and a TXT record `_lytro` = `lytro=megh`. The twin
  (the other of `megh.com` and `www.megh.com`) is optional: its CNAME or A record makes it lead to the domain too. True of every platform offering
  custom domains (Shopify, Wix, etc.) — there is no way around the tenant proving they control that domain by
  pointing its DNS somewhere.
- **Verification (`TEN-11`):** the backend checks every 10 minutes (the `domain_check_tick` job) whether the
  records exist, and flips the domain from `pending` to `active` on its own; 72 hours without them it is `failed`
  until the seller presses Check now. An active domain is checked daily; two checks running without its record send
  it back to `pending`, the subdomain serving again. A failed DNS lookup changes nothing. No operator review step.
- **Resolution (`TEN-24`, already built):** `HostClassifier`'s `'custom'` branch looks up *any* incoming
  hostname against the `tenant_domains` table — a database query, not a static file Caddy needs editing. A
  newly `active` domain works immediately, with no Caddy config change and no redeploy.
- **The certificate (`TEN-13`: *"issued automatically for each active custom domain"*):** Caddy's **On-Demand
  TLS** feature is the mechanism for this. Instead of a fixed list of hostnames to provision certificates for,
  Caddy requests one automatically the first time it sees a request for a hostname it doesn't yet have a
  certificate for — gated by an "ask" callback Caddy makes first, to confirm that hostname is legitimate
  before spending a Let's Encrypt rate-limit slot on it. That callback is `GET /api/v1/internal/domains/ask?domain=`
  on the backend, answering 200 or 404 from the same lookup `TEN-24` uses (an active domain, or its twin while the
  twin's record points here, of a shop whose plan includes one) -- not a new system, one more read of data that
  already exists. The Caddyfile's catch-all `https://` block serves any such name from the storefront. Once issued, Caddy
  renews that certificate on its own, same as the wildcard cert.

Net effect: adding a custom domain is a tenant-dashboard action (enter the domain, see DNS instructions, wait
for `active`) with zero infrastructure work on this platform's side per tenant.

## 8. Per-app build and runtime

| App | Served at | Build output | Runtime | Why |
|---|---|---|---|---|
| `apps/dashboard` | `app.lytro.app` | `vite build` → static `dist/` | **none** — Caddy serves the files directly | A pure client-rendered SPA; there is nothing to run once the files exist |
| `apps/operator` | `admin.lytro.app` | `vite build` → static `dist/` | **none** — Caddy serves the files directly | The operator console's own build, kept apart from the sellers' app (D3-12) |
| `apps/website` | `lytro.app` | Next.js, a standard server build (not a static export) | Node container, `next start` | Content is expected to grow (testimonials, a blog later per the landing-page plan); starting server-rendered avoids re-architecting the moment something dynamic is added, and costs little extra on a VPS already running two other Node processes |
| `apps/storefront` | `*.lytro.app`, custom domains | Next.js, standalone server build | Node container, `next start` | Must render dynamically per request — SFT-01 requires one shared app serving every tenant differently based on the request's `Host`, which a static export cannot do. Its service worker (`/sw.js`, CCH-10, Slice 12c) is versioned at build time by `STOREFRONT_BUILD_ID` (the commit; else the build's time) and served `no-cache`, so a deploy reaches installed apps on their next visit |

**The media address's setup** (once, in Cloudflare; D9-31, 2026-11-17, replacing Phase 3 Slice 7's media Worker):
1. Connect the custom domain `media.lytro.app` to the media bucket (R2 -> the bucket -> Settings -> Custom Domains).
   The bucket holds nothing but `tenants/<shop>/...` (MED-01), since its address serves any key in it. Keep its r2.dev
   address off.
2. Its CORS policy: `GET` and `HEAD` from any origin, the `Range` header allowed, and `Content-Length`, `Content-Range`,
   `Accept-Ranges` and `ETag` exposed (MED-13).
3. A Cache Rule for the media hosts, `(http.host in {"media.lytro.app" "media-staging.lytro.app"})`: **Eligible for
   cache**, Edge TTL **Use cache-control header if present, use default Cloudflare caching behavior if not**, Browser
   TTL **Respect origin**. Files are named by their content (MED-08) and stored with
   `Cache-Control: public, max-age=31536000, immutable`, so each is kept a year. Never set a fixed year instead: that
   would also keep a 404 (a file asked for before it is there) for a year. A Response Header Transform Rule on the same
   hosts adds `X-Content-Type-Options: nosniff`. Turn Smart Tiered Cache on for the zone; keep Always Online off.
4. The server's account API token (`CLOUDFLARE_API_TOKEN`, with `CLOUDFLARE_ACCOUNT_ID`): **Account Analytics: Read**
   (media costs) and **Zone: Cache Purge** on `lytro.app` (a lapsed shop's media, MED-10), the server's address only.
   Set `CLOUDFLARE_ZONE_ID` to lytro.app's zone id. Without it the server says so as it starts, and a lapsed shop's
   files stay in Cloudflare's cache until they expire. Record the token in RUNBOOKS §2.
5. Set the server's `MEDIA_PUBLIC_BASE_URL` to `https://media.lytro.app`.
6. Retire the media Worker: remove its custom domain first (step 1 needs the name), then delete the Worker, its KV
   namespace and its Analytics Engine dataset, and the Workers Paid plan if nothing else uses it.

**Staging's media** (Phase 9 Slice 9.1) is the same, apart in every part, so nothing staging does reaches production:
buckets `lytro-staging-uploads`, `lytro-staging-media` and `lytro-staging-evidence`, and `https://media-staging.lytro.app`
on the staging media bucket, one level under lytro.app so Cloudflare's own certificate covers it. The uploads bucket's
CORS policy allows `PUT` with `content-type` from `https://app.staging.lytro.app` and `https://admin.staging.lytro.app`
only. The processing and deletion keys are limited to the staging server's address; the signer's can't be (the browser
uses its links).

**Payment screenshots (Slice 8.5, D8-47).** Their own private bucket: make one named `lytro-evidence` (or set
`MEDIA_EVIDENCE_BUCKET`), with no public address and no custom domain, and add it to the processing and deletion keys
(RUNBOOKS' key inventory). It never gets a public address.

**The listener app's downloads (Slice 5.8, part 4).** Its own public R2 bucket, so nothing else is ever public by mistake:

1. Make a bucket named `lytro-downloads`, and connect the custom domain `download.lytro.app` to it. Keep its r2.dev address off.
2. Nothing else: no API token, no Worker and no setting on the server. The website asks `https://download.lytro.app`
   (`LISTENER_DOWNLOAD_URL` to change it). Until `latest.json` is there, `lytro.app/listener` says the app isn't ready.
3. For each release, `listenerRelease` (`apps/listener-android/README.md`) writes the two files. Upload the APK first and then
   `latest.json`, in Cloudflare's panel, so the page never offers a file that isn't there yet. Keep the old APKs: a shop may be
   part-way through a download. A new version's page shows within five minutes.
4. The seller app's files share the bucket, in its folder `seller/`, never at the root, where `latest.json` is the
   listener's (deploy/README.md, "The seller app's release"). `lytro.app/app` and the landing page's Android download
   buttons read `seller/latest.json` the same way (`SELLER_APP_DOWNLOAD_URL` to change it; SITE-PAGES-DESIGN §6b). Never
   delete an old APK there either: a page kept at the edge can link the previous file for a few minutes after a release.

**The server's fonts** (Phase 3 Slice 11.1b): the server draws each shop's app-icon monogram from the fonts in
`apps/server/assets/fonts` (TEN-17), found three folders above `dist/modules/shop-app`. The server's image carries
`apps/server/assets` beside `dist`.

**The storefront** (Phase 3 Slice 12a): its container needs `SERVER_URL` (the server inside the deployment),
`PLATFORM_DOMAIN`, `TRUSTED_EDGE_SECRET` (the edge's, so the server trusts the shopper's address the storefront passes
on), `CLIENT_IP_HEADER` (the header the edge puts the shopper's address in, as the server's) and `STOREFRONT_SECRET`.
That last one is a second long random value (at least 32 characters) set on the server and the storefront only, never
on Caddy: it is what lets the storefront's server read a shop's storefront key from
`/api/v1/internal/storefront/context`, so no request through the edge can. The server refuses to start in production
without it. The storefront calls the public API at the server's address with `Host: api.<PLATFORM_DOMAIN>`, so it
needs no route through Caddy. `apps/storefront/.env.example` lists them.

**The website** (Phase 8 Slice 8.8): the contact page, the footer and the listener page read Lytro's help line from the
server (`/api/v1/help-line`, kept five minutes), so its container needs `SERVER_URL`, the server inside the deployment.
`SUPPORT_WHATSAPP` and `SUPPORT_PHONE` are gone, as is the dashboard's `VITE_SUPPORT_WHATSAPP`: the numbers are set in the
console (RUNBOOKS §6). `SUPPORT_EMAIL` stays.

**The credential sealing key** (Phase 3 Slice 9b; SEC-10 as D9-8 amends it, Slice 9.7): 32 random bytes, base64, in
the root-only file `$LYTRO_HOME/env/data-encryption.key` (mode 600), never in an env file or a committed one.
`deploy/make-env.sh` writes it, and moves the key out of an older `server.env`. Compose hands it to the API and worker
containers as a secret; the image's entrypoint reads it as root into `DATA_ENCRYPTION_KEY` and then runs the server as
`node`. The server refuses to start in production without it, and `deploy.sh` stops before touching anything if the file
is missing. Its rotation, the re-seal job and the break-glass record are RUNBOOKS §3.

**SMS** (Phase 7 Slice 7.1, D7-21): set `BULKSMSBD_API_KEY` and `BULKSMSBD_SENDER_ID` on the server from a secrets
manager, never from a committed file. Production, staging included, sends every SMS for real and refuses to start
without them. BulkSMSBD is called over HTTPS only (`BULKSMSBD_BASE_URL`, default `https://bulksmsbd.net/api`). If the
account keeps an allowed-address list, the server's public address must be on it, or every SMS is refused (its code
1032). `CODE_SMS_PER_IP_PER_HOUR` (default 20 in production) caps the code SMS one client address may ask for in an
hour (SMS-11).

**Reading delivery details** (Phase 7 Slice 7.6, D7-22): set `GEMINI_API_KEY` on the server from a secrets manager,
never from a committed file. It must belong to a Google project with billing on: on Gemini's free tier Google may use
what it is sent, and shoppers' addresses go to it (D7-18). Production, staging included, reads with Gemini and refuses
to start without the key; development uses a stand-in that finds only a phone number unless `AI_FORCE_REAL=true`. Gemini
is called over HTTPS only (`GEMINI_BASE_URL`, default `https://generativelanguage.googleapis.com/v1beta`). The model is
an operator setting (`address_read_model`, seeded `gemini-3.5-flash-lite`), changed without a release.

## 9. Fits the existing CI/CD pipeline (`ENGINEERING-STANDARDS.md` §7) without changing it

That section already specifies build-once/promote-with-a-smoke-test/manual-production-approval. This section
only adds concrete artifacts to it, nothing new in process:

- **The build step produces one versioned artifact per app.**
  - `server`, `website` and `storefront` are container images.
  - `apps/dashboard` and `apps/operator` are each their own static build: baked into a small image alongside
    Caddy's config, or shipped as a plain build artifact that Caddy's container mounts at that app's
    directory.
  - Every artifact still goes staging → smoke test → manual production promotion.
  - **Phase 5's milestone (OBS-08):** with staging up, run
    `pnpm --filter @lytronix/server exec tsx scripts/order-payment-check.ts` against a demonstration shop on bKash's sandbox, once
    for a wallet the listener checks and once for one on automated checkout. Its settings are at the top of the script; it moves no
    money and exits 1 on the first step that fails. Monitored probes running it every [15] minutes are Phase 9's.
- **The two static apps release independently (D3-12).** A change to one doesn't rebuild or redeploy the
  other. A seller-dashboard release can never change the operator console, and the reverse.
- **A static app's deploy is cheaper than the others.** Its files are swapped behind the already-running
  edge, with no container restart at all. Rollback is simpler too: keep the previous build's directory and
  point back to it. The existing rollback story still applies (§7: "the previous container image stays
  available and redeployable in one step").

### 9a. As built (Slice 9.1)

- **Images** (`Dockerfile`, `deploy/caddy/Dockerfile`), built once per commit by the Deploy workflow and pushed to
  ghcr.io, public as the repository is:
  - `lytro-server`: the API or the worker by `SERVER_ROLE` (D9-11), and the migration step;
  - `lytro-website` and `lytro-storefront`: Next's standalone builds;
  - `lytro-static`: the dashboard's and console's files. A one-off container publishes them into the edge's volume
    and switches a `current` link in one step. The release before is kept for a rollback, and no container restarts
    (§9's "cheaper deploy");
  - `lytro-edge`: Caddy with the Cloudflare DNS plugin, tagged by a hash of its inputs, so it's replaced only when
    Caddy or the Caddyfile changes.
- **One server** (`deploy/compose.yml`):
  - two API processes and one worker (D9-11);
  - Caddy balances the API processes and checks each one's `/health`. An internal listener (`:8080`) does the same
    for the website's and storefront's own calls;
  - every process has a memory ceiling sized for staging's 3 GB; PostgreSQL has none and is killed last;
  - Redis runs, ready for Slice 9.4.
- **A deploy** (`deploy/scripts/deploy.sh`, D9-12):
  1. remove the images of every release but the running one and its own; stop, changing nothing, while the disk has
     less than 3 GB free (staging's 40 GB disk filled with old releases' images on 2026-11-19); pull the images;
  2. dump the database;
  3. migrate, then install pg-boss's schema, as the owner;
  4. replace the worker, `api-1` and `api-2` in turn, each healthy on the new release before the next;
  5. publish the static files and update the edge;
  6. replace the website and the storefront.

  GitHub reaches the server with a key whose only command is the deploy (`deploy/scripts/lytro-ssh`). Production
  takes only images that passed staging.
- **Certificates:** `*.<domain>` by DNS-01 through Cloudflare, with a token that can only edit lytro.app's DNS. It's
  set on each Lytro site, never as a global `acme_dns`, because that would also apply to shops' own domains (§7), whose
  DNS isn't ours. Since 2026-11-20 every Lytro site uses it, not only the wildcard, so production has all its
  certificates before its DNS points at it (`deploy/README.md` §1); the deploy's outside check reaches a name DNS
  doesn't answer yet at the server's address.

### 9b. As built (Slice 9.2, the database side)

- **PostgreSQL 17** on every server and in CI (Slice 9.2's read), for `transaction_timeout`. A developer's database
  may stay on 16; the server sends 17's setting only where it is configured.
- **PgBouncer** (`deploy/pgbouncer`), in transaction mode, in front of PostgreSQL for the API processes only (D9-13,
  DAT-11). The image is built from Alpine's package and tagged by a hash of its inputs, like the edge's; `deploy.sh`
  computes the same tag from the release's own files. The worker's job queue (pg-boss) and the migrations connect to
  PostgreSQL directly: pg-boss keeps state per session, and migrations run as the owner.
- **The limits** (DAT-23): every connection PgBouncer opens runs `SET statement_timeout = 10000; SET
  transaction_timeout = 5000` first (`connect_query`). PgBouncer in transaction mode refuses or drops limits a client
  sends when it connects, so the API sends none (`DATABASE_THROUGH_POOLER=true`). The worker, connecting directly,
  sends its own: the same 10-second statement limit and a 60-second transaction limit (`WORKER_TRANSACTION_TIMEOUT_MS`),
  since a background job (a shop's deletion, a night's purge) may hold a transaction longer than an API request, though
  never without end.
- **Two roles for the server:** `lytronix_app` (writes) and `lytronix_read` (DAT-45: SELECT only, read-only by default,
  under row-level security; `DATABASE-SCHEMA.md` §3). `deploy.sh` makes any that are missing before each migration run,
  so a database made before a role existed gets it on its next deploy.
- **The settings files:** `make-env.sh` adds `pgbouncer.env` (the two roles' passwords) and `server-api.env`, which the
  API containers read over `server.env`: their addresses through PgBouncer, for writes (`DATABASE_URL`) and reads
  (`DATABASE_READ_URL`, which the server uses from Slice 9.2's second part). A file kept from an earlier setup gets
  any line it lacks (the read role's password), and nothing in it changes.

### 9c. As built (Slice 9.2, the server side)

- **Two pools** (D9-13, DAT-44): the write pool (`DATABASE_URL`), which everything uses unless it says otherwise, and
  the read pool (`DATABASE_READ_URL`, the read-only role). The storefront's and public API's catalogue reads run on
  the read pool (Slice 9.2's read); a code check (`read-pool-reads.spec.ts`) finds any write or row lock in what they
  call, and the role refuses one at run time. A read whose connection was lost is tried once more (DAT-23).
- **The write pool's watch** (DAT-44): at start and every 30 seconds each process asks whether its write pool reaches
  the primary. `GET /health/ready` asks afresh; Caddy balances by it and `deploy.sh` waits for it before the next
  process (D9-12).
- **"Can't save"** (D9-14, DAT-42, DAT-47): while the write pool can't reach the primary, writes answer 503 with
  `Retry-After: 30` in the owner's words, and reads go on. Nothing is ever written to a standby: a write pool that
  reaches one makes the ready check fail.

### 9d. As built (Slice 9.3, backups and restores)

- **One image for the database and its backups** (`deploy/database`, tagged by a hash of its inputs like the pooler's):
  PostgreSQL 17 on Debian 13 (pinned, so text sorts as it did when the data was written), WAL-G, age and the scripts.
  The `postgres` service archives to R2 when `backup.env` holds the archive's settings (deploy.sh sets
  `PG_ARCHIVE_MODE`); the `backup` service runs the nightly dump and base backup at 05:30 Dhaka.
- **WAL-G, not pgBackRest** (D9-18 as amended; DAT-34 names both): R2 has no write-only key, so a bucket lock is what
  keeps backups from being deleted or replaced, and a lock refuses any overwrite. WAL-G writes each object once;
  pgBackRest rewrites its own manifest while a backup runs.
- **Keys** (DAT-28): `backup.env` reaches only the database and backup containers. Each bucket has its own
  IP-locked key. The archive's encryption key is on the server and in the owner's offline copy. The dump is encrypted
  to the owner's age public key, so the server can't read a dump back.
- **Restores** are scripts in the image, run beside a live database or anywhere with Docker: a dump into a scratch
  database, counted (`lytro-restore-dump`); the archive to a minute (`lytro-restore-pitr`), into scratch or a new
  server's volume; one shop's missing rows (`lytro-restore-shop`, through `deploy/restore/shop.sh`); failover and
  adding a replica (`lytro-db-failover`, `lytro-db-add-replica`). CI's `backups` job runs them all against a test S3
  store (Versity's gateway) on every change. `docs/RUNBOOKS.md` §10 is the operator's side; `docs/drills/` holds the
  drill records.

### 9e. As built (Slice 9.4, limits across servers)

- **One limit store** (D9-15, `modules/shared/limits`): every everyday rate limit asks one store, Redis-backed. It
  counts each bucket as an exact sliding window with one atomic Lua script, so every API process and server shares one
  count. Without `REDIS_URL` (development, tests) it counts in memory at the full limit. While Redis is down it counts
  in memory at half each, and the operators get one email when the outage starts and one when it ends
  (`control.service_states`).
- **Exact limits in PostgreSQL** (RED-11): orders per visitor and per shop, payment sessions (in the order's own
  transaction), shopper sign-up codes per visitor, and failed listener pairings. Each allowed request is a
  `control.limit_events` row under an advisory lock on its bucket.
- **Leases** (`control.leases`): a payment's start (a second tap waits its turn, §119), a wallet account's token fetch
  (§107, with the token itself shared sealed through Redis), a once-a-day notice, a capped shop's SMS sends (§136),
  and every scheduled pass (MON-04, `PgBossClient.workOnce`). A lease lapses by itself, so a stopped process never
  blocks for longer than its lease. Leases work through PgBouncer, where a session's advisory lock would not.
- **Redis** (RED-01 as amended): password from `redis.env` (given on standard input, never in a process list), the
  wiping and configuring commands switched off, no persistence, eviction only of keys with an expiry, and
  `REDIS_MAXMEMORY` from settings.env (64 MB on staging, 256 MB in production). `GET /health/ready` reports it.

### 9f. As built (Slice 9.10, shop pages at Cloudflare's edge, D9-32)

- **What's kept:** a shop's home, category, product, landing, new-arrivals and search pages on `<slug>.lytro.app`, for
  shoppers who aren't signed in and read Bangla: 5 minutes (search 1), then handed out stale for 10 more while a fresh
  copy is fetched, and for a day while the server is down or busy. One product's delivery charge
  (`GET /api/estimate?p=&v=&q=&a=`) is kept the same way, and so is the shop's `/sitemap.xml` (small-fixes batch 5,
  tagged as a list page, so a new product clears it). Nothing else is: the cart, checkout, account, orders,
  tracking, English and signed-in shoppers, and every shop's own domain. A shop's `/robots.txt` (its sitemap's
  address) says `max-age=300` to everyone.
- **Who decides:** the storefront. Its middleware renders a page it may keep once more inside itself (`lib/edge`) and
  answers with `Cloudflare-CDN-Cache-Control` and `Cache-Tag`, or with a 503 for a busy server's page. Browsers get
  `no-store`. Cloudflare's cache rule only makes shop hosts eligible and skips the two cookies; the origin's headers
  set every lifetime.
- **Purges:** the server queues tags in the change's own transaction (`EdgePurges`, the job outbox), and a worker sends
  them by tag every 12 seconds at most (`CLOUDFLARE_API_TOKEN` with Zone Cache Purge, `CLOUDFLARE_ZONE_ID`; the same
  ones that purge a lapsed shop's media). The tags are `lytro`, `s:<shop>`, `l:<shop>` and `p:<product>`. Without the
  token and zone nothing is purged, and a page lasts its 5 minutes.
- **Real addresses:** Caddy trusts `CF-Connecting-IP` only from Cloudflare's published ranges (global `servers`
  options) and hands the storefront that one address in `X-Forwarded-For`, so the per-visitor limits still see each
  shopper. The server's own `CLIENT_IP_HEADER` stays `x-forwarded-for`. Re-read cloudflare.com/ips when Cloudflare
  announces a change.
- **Staging** stays DNS only: `<slug>.staging.lytro.app` is two levels down, which Cloudflare's free certificate doesn't
  cover. The storefront still sends the headers there, and nothing reads them.
- **The storefront's own copies (D9-33):** behind the edge, the storefront keeps each page it drew for every shopper
  alike in its own Redis (`page-cache`, `PAGE_CACHE_REDIS_URL`; deploy/README.md "Redis"), English pages and shops' own
  domains included, and answers from there while the page is fresh (`x-lytro-page-cache: hit`). The purge job clears
  the same tags there first, then at Cloudflare, so the edge never fetches an old copy back; a copy handed to the edge
  carries only what is left of its time. Without that Redis, or while it doesn't answer, every page is drawn as before.
  Staging has it too, so it is proven there before the edge is.

**Switching it on in production** (the owner, in Cloudflare's dashboard, once the production server serves):
1. **DNS:** set the `*.lytro.app` record to **Proxied**. The apex, `www`, `app`, `admin`, `api` and `pay` keep their
   own records, as they are.
2. **SSL/TLS → Overview:** **Full (strict)**. Caddy's own wildcard certificate serves the Cloudflare-to-server leg.
3. **Caching → Configuration:** **Always Online off** (it switches off stale-while-revalidate); Browser Cache TTL
   **Respect existing headers**.
4. **Caching → Tiered Cache:** Smart Tiered Cache on (already on for media).
5. **Caching → Cache Rules**, two rules, in this order:
   - *Shop pages:* when the hostname ends with `.lytro.app`, isn't `media.lytro.app` or `download.lytro.app`, and the
     cookie contains neither `lytro-shopper=` nor `lytro-lang=en`, then **Eligible for cache**, Edge TTL **Use
     cache-control header if present, bypass cache if not**, Browser TTL **Respect origin**.
   - *Shop pages whatever their query:* the same hosts, and the URI path is `/` or starts with `/p/` or `/l/`, then
     Cache key → Query string → **Ignore query string**.
   If the Free plan refuses a cookie condition, stop and tell the developer: English and signed-in shoppers must
   never get a kept page. The seller's preview of their shop with its sample products (ONBOARDING-FLOW-DESIGN §7.2)
   rides the first condition on purpose: its cookie is `preview-lytro-shopper`, which contains `lytro-shopper=`, so a
   preview request always passes the edge to the storefront with no rule of its own. Keep its name ending in
   `lytro-shopper`.
6. **Check:** fetch a product page twice, `cf-cache-status` reads `MISS` then `HIT`; with the cookie `lytro-lang=en`
   it reads `BYPASS` or `DYNAMIC`; change the product's price in the dashboard and within about 20 seconds the next
   fetch reads `MISS` with the new price.

### 9g. As built (Slice 9.10, lytro.app behind Cloudflare, 2026-11-20)

For the owner's Facebook campaign: the marketing site's pages are kept at Cloudflare's edge, as shop pages are (§9f),
so an ad's visitors don't each make the website draw the page.

- **What's kept:** `/`, `/about`, `/listener`, `/app`, `/terms` and `/privacy` on `lytro.app` and `www.lytro.app`, for
  visitors who read Bangla: 5 minutes, then handed out stale for 10 more while a fresh copy is fetched, and for a day
  while the website is down (the shop pages' lifetime, `EDGE_LIFETIMES.page`). Each carries `Cache-Tag: site`.
- **What isn't:** English readers (the `lytro-lang=en` cookie gets `Cloudflare-CDN-Cache-Control: no-store`),
  `/contact` (its form posts to a Server Action whose name changes with each release), a past legal version's own
  address, form posts, a tap on a link (Next fetches the page's data at the same address: the browser says
  `Sec-Fetch-Dest: empty`, and the rule below skips `?_rsc=`), robots, the sitemap, and anything else.
- **Who decides:** the website's middleware (`apps/website/src/lib/edge/site-edge.ts`) adds the two headers. Browsers
  get Next's own `no-store`, since a purge can't reach them. No page sets a cookie, and no page reads its query, so
  `?fbclid=` and `?utm_*=` links are one kept page; `apps/website/test/edge-guards.test.ts` fails if either changes.
  The site's links are never prefetched: a prefetch goes to the website itself, past the edge.
- **No purge on a change:** plans, prices, rates and the help line reach the page through the website's own copies
  behind the edge (plans and rates 1 minute; the help line 5 minutes at the server and 5 at the website), so a purge
  sent with the change would fetch the old figures back. A price shows within about 6 minutes, the help line within
  about 15. For a change that can't wait: after those minutes, Caching → Configuration → Purge Cache → Custom Purge →
  **Tag** `site` (or **Hostname** `lytro.app` and `www.lytro.app`).
- **After a release**, a kept page names the previous build's script files for up to 15 minutes. Cloudflare keeps
  those files from earlier visits (a year, immutable), as for shop pages.
- **Staging** stays DNS only; the website sends the headers there, and nothing reads them.

**Switching it on in production** (the owner, in Cloudflare's dashboard, once the production website serves; it needs
nothing else from §9f and can go on by itself):
1. **DNS:** set the apex `lytro.app` and `www` records to **Proxied**.
2. **SSL/TLS → Overview:** **Full (strict)** (already, if §9f is on). Caddy's own certificate serves the
   Cloudflare-to-server leg.
3. **Caching → Configuration:** **Always Online off**; Browser Cache TTL **Respect existing headers** (as §9f).
4. **Caching → Cache Rules**, two rules, before §9f's:
   - *lytro.app English:* when the hostname is `lytro.app` or `www.lytro.app` and the cookie contains `lytro-lang=en`,
     then **Bypass cache**.
   - *lytro.app pages:* when the hostname is `lytro.app` or `www.lytro.app`, the cookie doesn't contain
     `lytro-lang=en`, and the query doesn't contain `_rsc=`, then **Eligible for cache**; Edge TTL **Use
     cache-control header if present, bypass cache if not**, with a **status code TTL** of **No store** for 400-599 (a
     failed page is never kept, whatever its headers); Browser TTL **Respect origin**; Cache key → Query string →
     **Ignore query string**.
   If the Free plan refuses the cookie condition, stop and tell the developer: English readers must never get a kept
   page.
5. **Check** (`curl -sI`, reading `cf-cache-status`):
   - `https://lytro.app/` twice: `MISS`, then `HIT`;
   - `https://lytro.app/?fbclid=IwAR0test&utm_source=facebook`: `HIT` (the same kept page);
   - with `-H 'Cookie: lytro-lang=en'`: `BYPASS`;
   - `https://lytro.app/contact`: `DYNAMIC`.

### 9h. As built (2026-11-24, Lytro's own Meta pixel, MKT-01 to MKT-06)

For the owner's Facebook ads: Lytro's own pixel measures them. It is apart from a shop's own pixel (LND-15 to LND-18).

- **lytro.app** loads the pixel when `website.env` names it (`META_PIXEL_ID`): `PageView` only, Meta's automatic
  configuration off, loaded after the page. The ID is read at run time, so the same image on staging loads nothing.
  The site sets no Content-Security-Policy, so nothing else changes; the page Cloudflare keeps (§9g) is the same for
  everyone, as before.
- **The dashboard loads no Meta code** and keeps its policy (§5, Slice 11.13a). It only keeps an ad's `?fbclid=` as
  Meta's `_fbc` cookie on the platform domain, so the server's events can name the click.
- **The server** (`server.env`: `LYTRO_META_PIXEL_ID`, `LYTRO_META_CAPI_TOKEN`) tells the pixel through Meta's
  Conversions API of a sign-up (`Lead`), a shop made (`CompleteRegistration`), a shop's first order (`ShopActivated`,
  a custom event) and its first paid plan (`Subscribe`, with the amount). Each is queued with what it is about
  (`platform_ad_event`) and sent apart from it; `control.platform_ad_events` keeps a shop's once-only ones. Unset,
  nothing is queued. Degraded mode holds the queue back, as Meta purchases. The token is never logged.

The privacy policy that names the pixel (version 2026-11-25) goes live with the deploy: migration 0151 makes it the
version a new account accepts. The pixel itself stays off until the lines below are set.

**Switching it on** (the owner; production only, never staging):
1. **Meta Events Manager**, in Lytro's Business account: **Connect data sources → Web**, name it *Lytro*. Note the
   pixel (dataset) ID, digits only. Link it to the ad account.
2. **Business settings → Brand safety → Domains:** add and verify `lytro.app` (the DNS TXT record Meta gives, at
   Cloudflare).
3. **Settings of the pixel → Conversions API → Generate access token.** Keep it in your password manager; never in
   chat, a ticket or the repository.
4. **On the production server**, add these lines yourself (each only once you have its value; a blank one is refused):
   - `/opt/lytro/env/website.env`: `META_PIXEL_ID=<the pixel ID>`;
   - `/opt/lytro/env/server.env`: `LYTRO_META_PIXEL_ID=<the pixel ID>` and `LYTRO_META_CAPI_TOKEN=<the token>`;
   - for the first test only, `LYTRO_META_TEST_EVENT_CODE=<the code from Events Manager → Test events>`.
   Then recreate the `website`, `api-1`, `api-2` and `worker` containers (or deploy), so they read them.
5. **Check** in Events Manager → **Test events**: open `https://lytro.app/` (a `PageView` from the browser), sign up
   with a phone you own (a `Lead`, then a `CompleteRegistration` when the shop is made, both "Server"). Then remove
   `LYTRO_META_TEST_EVENT_CODE` and recreate `api-1`, `api-2` and `worker` again, or the live events keep going to the
   test tab.
6. **In Ads Manager**, a campaign can optimise for `CompleteRegistration`, or for a custom conversion on
   `ShopActivated` once it has about 50 a week.

## 10. Open, deliberately deferred

Settled by Phase 9's plan and Slice 9.1:
- the VPS: staging on BDIX, 2 vCPU / 3 GB (D9-9), production 4 vCPU / 6 GB (D9-24);
- the website and the storefront: their own containers (D9-10);
- backups: the deploy dumps the database first; Slice 9.3 added WAL-G's archive and the nightly dump to R2 (D9-18,
  §9d).

Still open:

- **Cloudflare in front of the other hosts** (`app`, `admin`, `api`, `pay`): shop pages went behind it in Slice 9.10
  (§9f, D9-32), and the apex and `www` with them (§9g). The others stay DNS only; proxying one is a DNS switch, since Caddy already reads the
  shopper's address from Cloudflare (§9f).
- **Shops' own domains behind Cloudflare:** they need Cloudflare for SaaS (KNOWN-GAPS §150).

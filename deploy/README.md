# Running Lytro on a server

How staging (and later production) is set up and deployed (Phase 9 Slice 9.1). Everything a server runs is in this
folder; a server holds only its secrets (`/opt/lytro/env`) and what it has deployed. `docs/DEPLOYMENT.md` explains the
design; this is the procedure.

| File                                                             | What it is                                                                                                                                                                                             |
| ---------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `compose.yml`                                                    | Every container on one server: edge, two API processes, the worker, website, storefront, PostgreSQL, Redis                                                                                             |
| `Caddyfile`, `caddy/`                                            | The edge: every host's routing, certificates, and its image (Caddy with the Cloudflare DNS plugin)                                                                                                     |
| `postgres/10-app-role.sh`                                        | Makes the roles the app connects as (writes, and reads only): on first start, and before each migration. Each deploy copies it to `/opt/lytro/state/postgres-init`, the one folder the database mounts |
| `postgres/20-query-statistics.sh`, `postgres/30-monitor-role.sh` | Every statement's totals (`pg_stat_statements`, DAT-17), and the monitor's pg_monitor role (Slice 9.6); run as `10-app-role.sh` is                                                                     |
| `pgbouncer/`                                                     | The API's pooler: its image, and the start script that writes its settings and limits                                                                                                                  |
| `static/publish.sh`                                              | Publishes a release's dashboard and console files into the edge's volume                                                                                                                               |
| `alloy/config.alloy`                                             | The monitor: the server's, database's, Redis's and edge's figures to Grafana Cloud (Slice 9.6)                                                                                                         |
| `monitoring/`                                                    | The alerts Grafana evaluates (`alerts.yml`), the script that loads them, and the 15-minute order probe (`probe.js`)                                                                                    |
| `scripts/setup-server.sh`                                        | A fresh Ubuntu 24.04 server made ready, once, as root                                                                                                                                                  |
| `scripts/make-env.sh`                                            | The server's settings and secrets, written once                                                                                                                                                        |
| `scripts/lytro-ssh`                                              | The one command GitHub's deploy key may run on the server                                                                                                                                              |
| `scripts/deploy.sh`                                              | One deploy: pull, dump, migrate, replace each process in turn                                                                                                                                          |
| `scripts/firebase-key.sh`                                        | Lytro's Firebase key into `firebase.env`, for the seller app's push (SA.1)                                                                                                                             |
| `scripts/meta-secret.sh`                                         | Lytro's Meta app secret into `meta.env`, for Facebook connect (FC-40)                                                                                                                                  |
| `scripts/outside-check.sh`                                       | Every host checked from outside, after each deploy                                                                                                                                                     |

## What you need first

1. **The server's address** (its public IPv4), from the provider's welcome email.
2. **Your SSH key** on your computer: `C:\Users\<you>\.ssh\id_ed25519.pub`.
3. **A deploy key for GitHub**, made on your computer, used only for deploys:
   `ssh-keygen -t ed25519 -f lytro-github-deploy -N "" -C lytro-github-deploy`
   This makes `lytro-github-deploy` (private: goes into GitHub's secrets) and `lytro-github-deploy.pub` (public: goes
   onto the server).
4. **A Cloudflare API token that can edit lytro.app's DNS and nothing else.** Cloudflare → My Profile → API Tokens →
   Create Token → "Edit zone DNS" template → Zone Resources: Include, Specific zone, `lytro.app`. Never reuse the
   server's media token (`CLOUDFLARE_API_TOKEN`), which reads analytics and purges media's cache.
5. **Keys from outside services.** The server won't start without the first five:
   - BulkSMSBD: API key and sender ID;
   - Resend: API key and its webhook's signing secret;
   - Gemini: API key;
   - media (optional; Cloudflare R2): the bucket names and keys, as in `apps/server/.env.example`.

## 1. DNS (Cloudflare → lytro.app → DNS)

Two records, both **DNS only (grey cloud)**: Cloudflare's free certificate covers one level of names, and Caddy issues
its own for every staging name.

| Type | Name        | Content              |
| ---- | ----------- | -------------------- |
| A    | `staging`   | the server's address |
| A    | `*.staging` | the server's address |

`*.staging` covers `app.`, `admin.`, `api.`, `pay.` and every shop.

**Production adds no records before launch.** Every Lytro host gets its certificate through Cloudflare's DNS (the
`CLOUDFLARE_DNS_API_TOKEN` in `edge.env`), not by being reached, so the first deploy works with lytro.app's names
pointing nowhere. The deploy's outside check reaches each name DNS doesn't answer at `PRODUCTION_HOST`. The records go
in at the Cloudflare switch (`docs/DEPLOYMENT.md` §9f).

## 2. Your key on the server, and this folder

From PowerShell on your computer, in the repository's folder (the provider's root password is asked for once):

```
type $env:USERPROFILE\.ssh\id_ed25519.pub | ssh root@<address> "mkdir -p ~/.ssh && cat >> ~/.ssh/authorized_keys"
scp -r deploy root@<address>:/root/lytro-deploy
```

## 3. Set the server up

```
ssh root@<address>
ADMIN_KEY="$(head -1 ~/.ssh/authorized_keys)" DEPLOY_KEY="<the line in lytro-github-deploy.pub>" \
  bash /root/lytro-deploy/scripts/setup-server.sh
```

It ends by switching off root login and passwords. **Before closing that session**, check in a second terminal that
`ssh lytro@<address>` logs you in. From then on you log in as `lytro` and use `sudo`.

## 4. The server's settings

```
sudo PLATFORM_DOMAIN=staging.lytro.app PLATFORM_ADDRESSES=<address> ACME_EMAIL=<your email> ROBOTS=robots_noindex \
  bash /root/lytro-deploy/scripts/make-env.sh
```

It writes `/opt/lytro/env/*.env` with every secret Lytro makes itself, and never prints one. Each file lists every
setting its app reads, in three groups: made by the script (leave them), **required** (empty: fill each in), and
optional (commented, with where each comes from: remove the `#` to turn one on). Fill in the required ones with
`sudo nano /opt/lytro/env/server.env` (BulkSMSBD's key and sender ID, Resend's key and its webhook's secret, Gemini's
key) and `sudo nano /opt/lytro/env/edge.env` (the Cloudflare token). The sealing key is in
`/opt/lytro/env/data-encryption.key`, root's alone: copy it into your password manager once (a break-glass read, so
note it in RUNBOOKS §3's record). Without it, the couriers' and wallets' saved logins can't be read back.

For production, use `PLATFORM_DOMAIN=lytro.app`, leave out `ROBOTS`, and add this server's memory sizes to
`/opt/lytro/settings.env` (the names are in `compose.yml`).

## 5. GitHub

In the repository's Settings:

- **Environments → `staging`** (deploys from `main` only). Its secrets, so no other job ever sees the deploy key:
  - `STAGING_HOST`: the server's address;
  - `STAGING_SSH_KEY`: the whole of `lytro-github-deploy` (the private file);
  - `STAGING_KNOWN_HOSTS`: the output of `ssh-keyscan <address>`, every host key the server offers (a provider's image
    may hold only an RSA key).
- **Secrets and variables → Actions → Variables:**
  - `STAGING_DOMAIN`: `staging.lytro.app`;
  - `DEPLOY_ENABLED`: `true` (only once steps 1 to 4 are done).

Or with the GitHub CLI, from `cmd` (its `<` passes a file as it is):

```
gh secret set STAGING_HOST --env staging --body <address>
gh secret set STAGING_SSH_KEY --env staging < lytro-github-deploy
ssh-keyscan <address> > known_hosts.txt
gh secret set STAGING_KNOWN_HOSTS --env staging < known_hosts.txt
gh variable set STAGING_DOMAIN --body staging.lytro.app
```

### The bot check on code SMS (Turnstile, 2026-11-20)

Optional, and what raises the per-address limits (PHASE-9-PLAN, Slice 9.10). One widget serves both dashboards, since
one build serves both.

1. **Cloudflare → Turnstile → Add widget:** name it `Lytro dashboard`; hostnames `app.lytro.app` and
   `app.staging.lytro.app`; mode **Managed**. Cloudflare shows a site key (public) and a secret key.
2. **The site key**, as a repository variable: `gh variable set DASHBOARD_TURNSTILE_SITE_KEY --body <site key>`. The
   next deploy draws the widget.
3. **The secret key**, on each server, by you alone, never in a chat or a file in the repository:
   `sudo nano /opt/lytro/env/server.env`, set `TURNSTILE_SECRET_KEY=<secret key>`, then remake the API's
   containers ("Day to day" below, after changing an API setting). With it, every code request needs a token Cloudflare
   passes, and production's per-address limits are the raised ones. A server refuses to start with one of Cloudflare's test secrets.
4. **Check:** sign up on the dashboard with a new number: the code comes, and no `Turnstile` line in the server's log
   says `refused` or `couldn't say` for it.

Deploy the site key (step 2) before the secret (step 3): a server with the secret refuses every code request that
comes without a token. Removing the secret's line and restarting the API turns the check off and puts the strict
limits back. RUNBOOKS §14 has what to do while Cloudflare is down.

The first time the Deploy workflow builds on `main`, GitHub makes the five `lytro-*` packages **private**. Make each
public, once: your profile → Packages → the package → Package settings → Change visibility → Public. The server pulls
them without a token. They hold only the public repository's code, never a secret.

### The seller app's push (Firebase, SA.1)

Optional until the seller app ships (SELLER-APP-PLAN SA-8). Without it the server keeps each phone's token and sends
nothing to phones; the browsers' push goes on as before. The key is a secret: it never goes in a chat or the repository.

1. **Firebase console → Add project** (`Lytro`), then **Add app → Android** with the package `app.lytro.seller` (and
   `app.lytro.seller.staging` for the staging app, SA-15). Cloud Messaging is on by default.
2. **Project settings → Service accounts → Generate new private key.** Firebase downloads a JSON file. Copy it to the
   server yourself (`scp firebase-key.json lytro@<address>:/tmp/`).
3. **On the server:** `sudo bash /opt/lytro/state/current/scripts/firebase-key.sh /tmp/firebase-key.json`, then
   `sudo shred -u /tmp/firebase-key.json`. It writes `/opt/lytro/env/firebase.env` and prints nothing of the key.
4. **Remake `api-1`, `api-2` and `worker`** ("Day to day" below), or deploy again. Each process says once in its log
   `phone push is off: ...` with a code when it has no key or can't use it (`fcm_key_missing`, `fcm_key_not_base64`,
   `fcm_key_not_json`, `fcm_key_fields`), and nothing when push is on.

A new key replaces the old the same way (step 2 to 4); delete the old one in Firebase afterwards.

### Facebook connect (Meta app, FC-40)

Optional until Meta's review passes (FACEBOOK-CONNECT-PLAN §9). Without the secret, or with the console's switch off,
no shop sees "Facebook দিয়ে কানেক্ট করুন" and the hand-typed Pixel cards work as before. The app secret is a secret:
it never goes in a chat, the repository or the database.

1. **Business Verification** of the Lytro portfolio (business.facebook.com → Settings → Business info). The legal
   name matches the trade licence exactly. It is the slowest step; testers can connect without it.
2. **The app** (developers.facebook.com → My apps): a **Business**-type app owned by the Lytro portfolio. Add the
   **Facebook Login for Business** and **Meta Business Extension** products. Under **App settings → Basic**: App domains
   `lytro.app`, the privacy policy `https://lytro.app/privacy`, the terms `https://lytro.app/terms`, and **Data
   deletion → Data deletion callback URL** `https://api.lytro.app/v1/meta/data-deletion`.
3. **Facebook Login for Business → Settings:** Valid OAuth redirect URIs `https://app.lytro.app/auth/meta` (staging:
   its own `app.` host), and **Deauthorize callback URL** `https://api.lytro.app/v1/meta/deauthorize`.
4. **Facebook Login for Business → Configurations → Create:** the Meta Business Extension variation, a
   **System-user access token**, the assets Page, Pixel (dataset) and Catalog, and the permissions
   `manage_business_extension`, `business_management`, `catalog_management`, `pages_show_list`, `pages_read_engagement`
   (`ads_management` only when Lytro runs ads). Copy the **configuration ID**.
5. **App roles → Testers:** the owner and the pilot sellers (up to 50 before verification). Each accepts the invite at
   developers.facebook.com/requests. Until App Review passes, only people with a role on the app can connect.
6. **On the server:** `sudo bash /opt/lytro/state/current/scripts/meta-secret.sh`, then paste the secret from **App
   settings → Basic → App secret → Show** at the prompt (nothing shows). It writes `/opt/lytro/env/meta.env` and prints
   only the path. **Remake `api-1`, `api-2` and `worker`** ("Day to day" below), or deploy again.
7. **The console → Settings → Meta app:** the App ID and the configuration ID, the pilot sellers' shop links under
   "শুধু এই শপগুলো", then **"যাচাই করুন"**: `ok` means the ID and the secret belong together (`no_secret`,
   `no_app_id`, `refused`, `unreachable` otherwise). The switch starts on "শুধু এই শপগুলো".
8. **The privacy policy's new version** (the Facebook page paragraph): the console → Settings → Privacy version →
   `2026-12-03`, once this release is live.
9. **After testing in Development mode:** screencasts from the working build for **App Review** (each permission in
   use) and the Meta Business Extension's **Integration Review**, then Tech Provider access verification. Once they
   pass, the app goes **Live** and the console's switch goes to "সব শপ".

A new secret (App settings → Basic → Reset) replaces the old the same way (step 6). Deleting `meta.env` and remaking
the three turns connect off; connected shops keep their Pixel and feed, and their server events stop until it's back.

## 6. The first deploy

Re-run the latest Deploy workflow on `main` (Actions → Deploy → Re-run all jobs), or merge anything. Its staging job
deploys, then checks every host from outside. The first certificates can take a minute.

A run reads `DEPLOY_ENABLED` when it is queued, so one queued before the variable was `true` skips its staging job.
Re-running only that job reads the variable again: `gh run rerun <run id> --job <the deploy-staging job's id>` (the ids
are in `gh run view <run id> --json jobs`).

Then make the first operator (the console's sign-in), on the server. In a root shell: `settings.env` is readable by
root and the deploy group only.

```
sudo -s
cd /opt/lytro/state/current
set -a; . /opt/lytro/settings.env; . /opt/lytro/state/release.env; set +a
read -rs PASSWORD   # type it, then Enter; it isn't shown or kept in the history
docker compose --profile tools run --rm --no-deps migrate \
  node node_modules/@lytronix/db/dist/create-operator.js <your email> "$PASSWORD"
unset PASSWORD
exit
```

`--no-deps` leaves the running database alone. `release.env` also carries `PG_ARCHIVE_MODE`, so even a hand-run command
that recreates PostgreSQL keeps the point-in-time archive on, as the deploy started it.

## Moving PostgreSQL to a new major version

A data folder made by one major version doesn't open in the next (16 to 17 in Slice 9.2). Each deploy leaves a dump in
`/opt/lytro/backups/pre-deploy/`; with the newest one at hand, on the server:

```
cd /opt/lytro/state/current
set -a; . /opt/lytro/settings.env; . /opt/lytro/state/release.env; set +a
sudo -E docker compose stop
sudo -E docker compose rm -f postgres
sudo docker volume rm lytro_pgdata
```

Then deploy the release that names the new version (re-run its Deploy workflow). PostgreSQL starts empty, the roles
are made, and the migrations run. To keep the data, restore the dump before that deploy's migrations (Slice 9.2's
move of staging from 16 to 17 did: `docs/RUNBOOKS.md` §10.8), then take a new base backup (§10.8).

## Media (photos)

Optional, and best switched on once the first deploy works. In Cloudflare (`docs/DEPLOYMENT.md` §8, "Staging's media"):

1. **R2:** the three buckets; the uploads bucket's CORS policy; and three Account API tokens: the signer (Object Read &
   Write, uploads), the processor (the same, all three buckets, the server's address only) and the deleter (media and
   evidence, the server's address only).
2. **The media address (D9-31):** the media bucket alone is public, through its custom domain (`media-staging.lytro.app`;
   R2 -> the bucket -> Settings -> Custom Domains), with Cloudflare's cache in front of it. Its CORS policy allows `GET`
   and `HEAD` from any origin, with the `Range` header. The uploads and evidence buckets stay private.
3. **A token for the server:** Account Analytics Read (media costs) and Zone Cache Purge on `lytro.app` (a lapsed shop's
   media), the server's address only.
4. **The server:** fill the `MEDIA_` and `CLOUDFLARE_` lines in `server.env` (`CLOUDFLARE_ZONE_ID` is lytro.app's zone
   id) and the two `MEDIA_` lines in `edge.env`, remove their `#`, and deploy again.

## Redis

make-env.sh writes `redis.env` (its password) and puts `REDIS_URL` in `server.env`, adding it to a `server.env` an
earlier release made. Staging runs Redis with 64 MB. For production, put `REDIS_MAXMEMORY=256mb` and
`REDIS_MEMORY=320m` in `/opt/lytro/settings.env` (RED-01). If it stops answering, see `docs/RUNBOOKS.md` §11.

**The page cache (D9-33)** is a second Redis, `page-cache`, where the storefront keeps the shop pages it drew for every
shopper alike, so a page is drawn once while it's fresh, not on every visit. make-env.sh writes `page-cache.env` (its
password) and puts `PAGE_CACHE_REDIS_URL` in `storefront.env` and `server.env` (the worker clears pages there when a
seller's change purges them). A server set up before this release runs make-env.sh again to turn it on: until then
deploy.sh leaves it off and says so, and every page is drawn as before. It may lose everything at any time (a restart,
a full memory): pages are simply drawn again. Staging runs it with 64 MB. For production, put these in
`/opt/lytro/settings.env`:

```
PAGE_CACHE_MAXMEMORY=1gb
PAGE_CACHE_MEMORY=1200m
```

Each storefront process logs a line a minute, `page cache: N pages, X% from the copy, Y drawn, Z without Redis`
(`docker compose logs storefront | grep 'page cache'`), and marks each page it answered `x-lytro-page-cache: hit` or
`miss`.

## Using every core

One Node process uses about one core (Slice 9.10's staging recheck). The API containers and the storefront run as
`WORKERS` processes each on their port (`deploy/node/cluster.cjs`), one unless `/opt/lytro/settings.env` says more, and
each process has its own heap and its own pool of `DATABASE_POOL_MAX` connections (through PgBouncer). Staging keeps one.
For the production server (8 vCPU and 16 GB, D9-30), put these in `settings.env` and deploy again:

```
API_WORKERS=2           # in each of api-1 and api-2: 4 API processes
API_MEMORY=768m
STOREFRONT_WORKERS=3
STOREFRONT_MEMORY=900m
PGBOUNCER_POOL_SIZE=20  # at least 2 x API_WORKERS x DATABASE_POOL_MAX (5)
PG_MAX_CONNECTIONS=100  # PgBouncer's 2 x (20 + 2), the worker's and the queue's, backups and monitoring
```

PgBouncer's pool for each role must cover every API process's pool together: with fewer, a request waits in
PgBouncer's queue (up to two minutes) instead of being answered busy at once. Set `PG_MAX_CONNECTIONS` before the first
deploy; changing it later restarts the database. The job worker and the website stay one process each.
`docker compose top storefront` shows the processes.

## Backups

Set up once per server, best after the first deploy works (Phase 9 Slice 9.3; `docs/RUNBOOKS.md` §10 says what runs and
how to restore). Two buckets, each with its own key, and keys only the owner keeps.

1. **R2 buckets (Cloudflare → R2):** `<env>-pitr` and `<env>-dumps` (staging: `lytro-staging-pitr`,
   `lytro-staging-dumps`), neither public.
2. **Their locks and rules (each bucket → Settings):**
   - `…-pitr`: a bucket lock rule, no prefix, 14 days.
   - `…-dumps`: a bucket lock rule, no prefix, 29 days; and an object lifecycle rule deleting objects 29 days after
     upload. R2 removes an expired object within a day, so every dump is gone by day 30 (LIF-22, DAT-30).
3. **Three Account API tokens (R2 → Manage API tokens):**

   | Token                   | Permission          | Buckets               | Client IP                                           |
   | ----------------------- | ------------------- | --------------------- | --------------------------------------------------- |
   | `<env>-pitr`            | Object Read & Write | the pitr bucket only  | the server's address                                |
   | `<env>-dumps`           | Object Read & Write | the dumps bucket only | the server's address                                |
   | `<env>-backups-restore` | Object Read only    | both                  | none: it never goes on a server; the owner keeps it |

4. **The owner's age key, on the owner's computer** (the dumps are encrypted to it; its private half never touches a
   server): `docker run --rm --entrypoint age-keygen <REGISTRY>/lytro-database:<DATABASE_TAG>` prints both halves. Keep
   the whole output offline; the `age1…` line is the public key.
5. **On the server:** `sudo -s`, then `nano /opt/lytro/env/backup.env` (make-env.sh made it, with the archive's
   encryption key: keep an offline copy of `BACKUP_PITR_ENCRYPTION_KEY` too). Fill `BACKUP_R2_ENDPOINT`
   (`https://<account id>.r2.cloudflarestorage.com`), the two buckets, the two server tokens' key IDs and secrets, and
   `BACKUP_DUMP_RECIPIENT` (the `age1…` line).
6. **Deploy again** (re-run the latest Deploy workflow): deploy.sh sees the archive's settings, PostgreSQL restarts once
   with archiving on (a few seconds), and the backup service runs its first night at once. Check with
   `docs/RUNBOOKS.md` §10.1.

## Monitoring

The monitor, the alerts, the uptime checks, Sentry and the order probe (Phase 9 Slice 9.6) start once their accounts
exist: [RUNBOOKS.md §12](../docs/RUNBOOKS.md#12-monitoring-and-alerts-d9-3-d9-20-obs-01-to-obs-08-mon-01-mon-03-dat-17-dat-25-dat-27-dat-55)
says how, and what each alert means. Until then the monitor doesn't run, no error is sent anywhere, and the logs are
only on the server: JSON lines in its journal, kept 14 days (`journalctl CONTAINER_NAME=lytro-api-1-1`).

## Day to day

- **What runs:** `ssh lytro@<address>`, then `sudo docker ps`; or `cat /opt/lytro/state/release.env`.
- **A container's log:** `sudo docker logs --tail 100 lytro-api-1-1` (and `lytro-worker-1`, `lytro-edge-1`, ...).
- **After changing an API setting** (`/opt/lytro/env/server.env` or `server-api.env`): the API reads it only when its
  containers are made again. They are `api-1` and `api-2` (there is no `api`), from the release's folder, one at a
  time so the other keeps answering:
  ```
  sudo -s
  cd /opt/lytro/state/current
  set -a; . /opt/lytro/settings.env; . /opt/lytro/state/release.env; set +a
  docker compose up -d --no-deps --force-recreate --wait api-1
  docker compose up -d --no-deps --force-recreate --wait api-2
  exit
  ```
  `--wait` returns once each is healthy. The worker reads `server.env` too: for a setting it uses, do the same for
  `worker`. `firebase.env` (the seller app's push) and `meta.env` (Facebook connect) are read by all three.
- **Rolling back:** re-run an earlier commit's Deploy workflow (Actions → Deploy → that run → Re-run all jobs). It
  deploys that commit's images again. Migrations only ever add, so the older code runs on the newer database.
- **The dumps before each deploy:** `/opt/lytro/backups/pre-deploy/`, the last five, for a quick rollback on the server.
  The real backups are in R2 ("Backups" above; `docs/RUNBOOKS.md` §10).
- **Security updates** install themselves; the server restarts at 04:00 when one needs it, and every container comes
  back by itself.

## The listener app on staging

Staging's shops get their own copy of the listener app ("Lytro Listener (Staging)", its own app id, so it installs beside
the real one). It talks to staging only and is signed with a throwaway staging key that stays on your computer.

1. **Its downloads bucket, once.** Cloudflare → R2 → Create bucket `lytro-staging-downloads`; Settings → Custom
   Domains → `download-staging.lytro.app`; leave its r2.dev address off. On the server, in `website.env`, remove the `#` before
   `LISTENER_DOWNLOAD_URL=` and set it to `https://download-staging.lytro.app`; then deploy again.
2. **Each new version.** The Listener app workflow builds it unsigned on every change to the app: open the run, download
   `listener-staging-unsigned`, unzip it, and sign it on your computer:
   ```
   LYTRO_LISTENER_STAGING_KEY=<the staging key's .properties>      apps/listener-android/scripts/sign-staging.sh app-staging-unsigned.apk <a folder>
   ```
   It prints the key's fingerprint; check it against the one in your password manager. Upload the APK to the bucket
   first, then `latest.json` (the page reads `latest.json`, so it never points at a file not there yet).

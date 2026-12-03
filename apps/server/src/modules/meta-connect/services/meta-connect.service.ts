import { randomBytes } from 'node:crypto';
import { Inject, Injectable, Logger } from '@nestjs/common';
import type { SelectMetaConnection, Transaction } from '@lytronix/db';
import {
  AuditAction,
  META_CONNECT_STEPS,
  type MetaConnectionView,
  type MetaConnectPageView,
  type MetaConnectStep,
  type MetaConnectUnavailable,
  type MetaEndedReason,
  type MetaStepState,
  type OperatorMetaConnectionView,
} from '@lytronix/validators';
import { ApiError } from '../../../common/api-error';
import { MINUTE_MS } from '../../../common/time';
import type { Env } from '../../../config/env';
import { ENV } from '../../../config/tokens';
import { CatalogueActivity } from '../../catalogue/services/catalogue-activity';
import type { CatalogueActor } from '../../catalogue/types/catalogue';
import { AdTrackingService } from '../../public-api/services/ad-tracking.service';
import { CatalogFeedService } from '../../public-api/services/catalog-feed.service';
import { SecretBox, SecretPurpose } from '../../shared/secrets/secret-box';
import type { MetaConnectionStore } from '../ports/meta-connection-store';
import { type MetaGraph, MetaCallFailedError, MetaKeyEndedError } from '../ports/meta-graph';
import { META_CONNECTION_STORE, META_GRAPH } from '../tokens';
import { MetaConnectSettings } from './meta-connect-settings';

// FC-1: Meta's window has this long to come back.
const STATE_TTL_MS = 15 * MINUTE_MS;
// FC-14: shops that can't connect until they're active again.
const INACTIVE_STATES = new Set(['read_only', 'locked', 'archived', 'deleted']);
// FC-9: the permission page reading needs; without it importing is off.
const POST_READING = 'pages_read_engagement';
const SYSTEM: CatalogueActor = { userId: null, ip: null };

type Steps = Record<MetaConnectStep, MetaStepState>;

function stepsOf(row: SelectMetaConnection): Steps {
  const saved = row.steps;
  return Object.fromEntries(
    META_CONNECT_STEPS.map((step) => [step, saved[step] ?? 'pending']),
  ) as Steps;
}

function viewOf(row: SelectMetaConnection): MetaConnectionView {
  return {
    status: row.status as MetaConnectionView['status'],
    steps: stepsOf(row),
    pageId: row.pageId,
    pageName: row.pageName,
    pagePictureUrl: row.pagePictureUrl,
    businessId: row.businessId,
    pixelId: row.pixelId,
    catalogId: row.catalogId,
    scopes: row.scopes,
    endedReason: (row.endedReason as MetaEndedReason | null) ?? null,
    connectedAt: row.connectedAt?.toISOString() ?? null,
    lastCheckedAt: row.lastCheckedAt?.toISOString() ?? null,
  };
}

/**
 * FACEBOOK-CONNECT-PLAN FC-1 to FC-15 (the owner, 2026-12-02): a shop connects its own Facebook page in Meta's window
 * (Meta Business Extension); Lytro reads what the window set up and, with the business's own key, sets the shop's Pixel
 * and server events, adds its catalogue feed to the catalogue (hourly), links the Pixel to the catalogue and saves the
 * page. A step that fails is retried; what succeeded stays. Disconnecting deletes Lytro's key and keeps the Pixel and
 * the feed working (FC-11, the owner). Keys are sealed, never shown or logged.
 */
@Injectable()
export class MetaConnectService {
  private readonly logger = new Logger('MetaConnect');

  constructor(
    @Inject(META_CONNECTION_STORE) private readonly store: MetaConnectionStore,
    @Inject(META_GRAPH) private readonly graph: MetaGraph,
    @Inject(MetaConnectSettings) private readonly settings: MetaConnectSettings,
    @Inject(SecretBox) private readonly box: SecretBox,
    @Inject(AdTrackingService) private readonly adTracking: AdTrackingService,
    @Inject(CatalogFeedService) private readonly feeds: CatalogFeedService,
    @Inject(CatalogueActivity) private readonly activity: CatalogueActivity,
    @Inject(ENV) private readonly env: Pick<Env, 'OAUTH_CALLBACK_BASE'>,
  ) {}

  /** FC-1: where Meta's window sends the browser back: a dashboard page that hands the code to `finish`. */
  redirectUri(): string {
    return `${this.env.OAUTH_CALLBACK_BASE}/auth/meta`;
  }

  /** GET /meta-connection: the card's whole state. */
  async page(tenantId: string, setupMode: boolean): Promise<MetaConnectPageView> {
    const unavailable = await this.unavailable(tenantId, setupMode);
    const row = await this.store.run((tx) => this.store.find(tx, tenantId));
    const live = row !== null && row.status !== 'disconnected';
    return {
      available: unavailable === null,
      unavailable,
      connection: live ? viewOf(row) : null,
      manualPixelId: live ? null : (await this.adTracking.view(tenantId)).metaPixelId,
    };
  }

  /** FC-1: the address of Meta's window, with a one-time state bound to this shop and person. */
  async start(tenantId: string, userId: string, setupMode: boolean): Promise<{ url: string }> {
    await this.assertAvailable(tenantId, setupMode);
    const config = await this.settings.config();
    const shop = await this.store.run((tx) => this.store.shopOf(tx, tenantId));
    const state = `${shop?.slug ?? 'shop'}~${randomBytes(24).toString('base64url')}`;
    await this.store.run((tx) =>
      this.store.keepState(tx, {
        state,
        tenantId,
        userId,
        expiresAt: new Date(Date.now() + STATE_TTL_MS),
      }),
    );
    const extras = {
      setup: {
        external_business_id: this.externalIdOf(tenantId),
        timezone: 'Asia/Dhaka',
        currency: 'BDT',
        business_vertical: 'ECOMMERCE',
      },
      business_config: { business: { name: shop?.slug ?? 'Lytro shop' } },
      repeat: false,
    };
    const query = new URLSearchParams({
      client_id: config.appId ?? '',
      redirect_uri: this.redirectUri(),
      state,
      config_id: config.configId ?? '',
      response_type: 'code',
      override_default_response_type: 'true',
      extras: JSON.stringify(extras),
    });
    return {
      url: `https://www.facebook.com/${this.settings.graphVersion()}/dialog/oauth?${query.toString()}`,
    };
  }

  /** FC-1 to FC-6: Meta's code back from the window; the connection saved, then the four steps run. */
  async finish(
    tenantId: string,
    userId: string,
    setupMode: boolean,
    input: { code: string; state: string },
    actor: CatalogueActor,
  ): Promise<MetaConnectPageView> {
    await this.assertAvailable(tenantId, setupMode);
    const spent = await this.store.run((tx) => this.store.spendState(tx, input.state, new Date()));
    if (!spent || spent.tenantId !== tenantId || spent.userId !== userId) {
      throw new ApiError('conflict', 'MetaConnectStateInvalid', {});
    }
    const externalId = this.externalIdOf(tenantId);
    const person = await this.calling(() =>
      this.graph.exchangeCode(input.code, this.redirectUri()),
    );
    const install = await this.calling(() => this.graph.install(externalId, person.userToken));
    // FC-1's no-page case: nothing is kept, and the manual setup stays.
    if (!install.pageId) throw new ApiError('conflict', 'MetaNoPage', {});
    if (!install.businessId) throw new ApiError('service_unavailable', 'MetaUnavailable', {});
    const businessId = install.businessId;
    const businessToken = await this.calling(() =>
      this.graph.businessToken(businessId, externalId, person.userToken),
    );
    const pageId = install.pageId;
    await this.store.run(async (tx) => {
      // FC-3: a page belongs to one shop.
      if (await this.store.livePageElsewhere(tx, pageId, tenantId)) {
        throw new ApiError('conflict', 'MetaPageTaken', {});
      }
      await this.store.save(tx, {
        tenantId,
        externalBusinessId: externalId,
        businessId,
        pageId,
        pageName: null,
        pagePictureUrl: null,
        pixelId: install.pixelId,
        catalogId: install.catalogId,
        productFeedId: null,
        tokenSealed: this.box.seal(businessToken, SecretPurpose.MetaBusinessToken, tenantId),
        scopes: person.scopes,
        steps: {},
        status: 'setting_up',
        endedReason: null,
        lastError: null,
        fbUserId: person.fbUserId || null,
        connectedBy: userId,
        connectedAt: new Date(),
        lastCheckedAt: new Date(),
      });
      await this.record(tx, tenantId, actor, AuditAction.MetaConnected, {
        pageId,
        pixelId: install.pixelId,
        catalogId: install.catalogId,
      });
    });
    await this.runSteps(tenantId, actor);
    return this.page(tenantId, setupMode);
  }

  /** FC-5: the steps not done yet, tried again; the seller's "আবার চেষ্টা করুন", or the retry job. */
  async retry(tenantId: string, actor: CatalogueActor = SYSTEM): Promise<MetaConnectPageView> {
    await this.runSteps(tenantId, actor);
    return this.page(tenantId, false);
  }

  /** FC-5: retries every connection still setting up; a failed step is retried by itself for an hour. */
  async retryPending(now: Date = new Date()): Promise<number> {
    const rows = await this.store.run((tx) => this.store.listLive(tx));
    let tried = 0;
    for (const row of rows) {
      if (row.status !== 'setting_up') continue;
      if (row.connectedAt && now.getTime() - row.connectedAt.getTime() > 60 * MINUTE_MS) continue;
      tried += 1;
      await this.runSteps(row.tenantId, SYSTEM).catch(() => undefined);
    }
    return tried;
  }

  /** FC-11 (the owner): Lytro's key deleted and Lytro removed from the business; the Pixel ID and the feed stay. */
  async disconnect(tenantId: string, actor: CatalogueActor): Promise<void> {
    const row = await this.store.run((tx) => this.store.find(tx, tenantId));
    if (!row || row.status === 'disconnected') return;
    const token = this.tokenOf(row);
    if (token !== null) {
      await this.graph.uninstall(row.externalBusinessId, token).catch((error: unknown) => {
        this.logger.warn(
          `tenant ${tenantId}: Meta uninstall answered ${error instanceof MetaCallFailedError ? error.code : 'error'}`,
        );
      });
    }
    await this.dropServerKey(tenantId, actor);
    await this.store.run(async (tx) => {
      await this.store.update(tx, tenantId, {
        status: 'disconnected',
        tokenSealed: null,
        endedReason: null,
      });
      await this.record(tx, tenantId, actor, AuditAction.MetaDisconnected, { pageId: row.pageId });
    });
  }

  /** FC-10: the daily check; a key that no longer works ends its connection. */
  async checkAll(now: Date = new Date()): Promise<{ checked: number; ended: number }> {
    const rows = await this.store.run((tx) => this.store.listLive(tx));
    let ended = 0;
    for (const row of rows) {
      const token = this.tokenOf(row);
      const works = token === null ? false : await this.graph.keyWorks(token).catch(() => true);
      if (works) {
        await this.store.run((tx) => this.store.update(tx, row.tenantId, { lastCheckedAt: now }));
      } else {
        ended += 1;
        await this.end(row.tenantId, 'expired');
      }
    }
    return { checked: rows.length, ended };
  }

  /** FC-15: Meta's data-deletion request, or Lytro removed in Facebook: every connection that person made ends. */
  async endForFacebookUser(fbUserId: string, reason: MetaEndedReason): Promise<number> {
    const rows = await this.store.run((tx) => this.store.listByFacebookUser(tx, fbUserId));
    const live = rows.filter((row) => row.status === 'setting_up' || row.status === 'active');
    for (const row of live) await this.end(row.tenantId, reason);
    return live.length;
  }

  /** FC-10: a Graph call refused the page's key (code 190) during an import: the connection ends. */
  async keyEnded(tenantId: string): Promise<void> {
    const row = await this.store.run((tx) => this.store.find(tx, tenantId));
    if (row?.status === 'active' || row?.status === 'setting_up')
      await this.end(tenantId, 'expired');
  }

  /** FC-41: the console's read-only card. */
  async forOperator(tenantId: string): Promise<OperatorMetaConnectionView> {
    const row = await this.store.run((tx) => this.store.find(tx, tenantId));
    if (!row || row.status === 'disconnected') return { connection: null };
    return { connection: { ...viewOf(row), connectedBy: row.connectedBy } };
  }

  /** FC-10, FC-15: the key deleted and server events stopped; the Pixel keeps working, as it needs no key. */
  private async end(tenantId: string, reason: MetaEndedReason): Promise<void> {
    await this.dropServerKey(tenantId, SYSTEM);
    await this.store.run(async (tx) => {
      await this.store.update(tx, tenantId, {
        status: 'ended',
        endedReason: reason,
        tokenSealed: null,
      });
      await this.record(tx, tenantId, SYSTEM, AuditAction.MetaConnectionEnded, { reason });
    });
  }

  /** FC-5: the four steps; each one that is done stays done. */
  private async runSteps(tenantId: string, actor: CatalogueActor): Promise<void> {
    const row = await this.store.run((tx) => this.store.find(tx, tenantId));
    if (!row || (row.status !== 'setting_up' && row.status !== 'active')) return;
    const token = this.tokenOf(row);
    if (token === null) return;
    const steps = stepsOf(row);
    const changes: Partial<SelectMetaConnection> = {};
    let lastError: string | null = null;
    const attempt = async (step: MetaConnectStep, work: () => Promise<void>): Promise<void> => {
      if (steps[step] === 'done' || steps[step] === 'not_allowed') return;
      try {
        await work();
        steps[step] = 'done';
      } catch (error) {
        if (error instanceof MetaKeyEndedError) throw error;
        steps[step] = 'failed';
        lastError = error instanceof MetaCallFailedError ? error.code : 'error';
      }
    };
    try {
      // 1. The Pixel and the server events, with the business's own key (FC-6, FC-7).
      if (row.pixelId) {
        const pixelId = row.pixelId;
        await attempt('pixel', () =>
          this.adTracking
            .update(tenantId, { metaPixelId: pixelId, conversionsApiToken: token }, actor)
            .then(() => undefined),
        );
      } else steps.pixel = 'not_allowed';
      // 2. Lytro's feed into the catalogue, read every hour; 3. the Pixel linked to it.
      if (row.catalogId) {
        const catalogId = row.catalogId;
        await attempt('feed', async () => {
          if (row.productFeedId) return;
          const feed = await this.feeds.link(tenantId);
          changes.productFeedId = await this.graph.addFeed(catalogId, feed.url, token);
        });
        if (row.pixelId) {
          const pixelId = row.pixelId;
          await attempt('link', () => this.graph.linkPixel(catalogId, pixelId, token));
        } else steps.link = 'not_allowed';
      } else {
        steps.feed = 'not_allowed';
        steps.link = 'not_allowed';
      }
      // 4. The page, for the card and for importing; without post reading, importing stays off (FC-9).
      if (row.pageId) {
        const pageId = row.pageId;
        await attempt('page', async () => {
          const page = await this.graph.page(pageId, token);
          changes.pageName = page.name;
          changes.pagePictureUrl = page.pictureUrl;
        });
        if (steps.page === 'done' && !row.scopes.includes(POST_READING)) steps.page = 'not_allowed';
      }
    } catch (error) {
      if (error instanceof MetaKeyEndedError) {
        await this.end(tenantId, 'expired');
        return;
      }
      throw error;
    }
    const finished = META_CONNECT_STEPS.every(
      (step) => steps[step] === 'done' || steps[step] === 'not_allowed',
    );
    await this.store.run((tx) =>
      this.store.update(tx, tenantId, {
        ...changes,
        steps,
        status: finished ? 'active' : 'setting_up',
        lastError: finished ? null : lastError,
      }),
    );
  }

  /** FC-11, FC-10: the server key removed from the shop's ad tracking; the Pixel ID stays. */
  private async dropServerKey(tenantId: string, actor: CatalogueActor): Promise<void> {
    const current = await this.adTracking.view(tenantId);
    if (!current.conversionsApiConnected) return;
    await this.adTracking.update(
      tenantId,
      { metaPixelId: current.metaPixelId, conversionsApiToken: null },
      actor,
    );
  }

  private async unavailable(
    tenantId: string,
    setupMode: boolean,
  ): Promise<MetaConnectUnavailable | null> {
    const config = await this.settings.config();
    if (!config.appId || !config.configId || !config.secretSet) return 'not_configured';
    if (config.visibility === 'off') return 'off';
    const shop = await this.store.run((tx) => this.store.shopOf(tx, tenantId));
    if (config.visibility === 'listed' && !config.shops.includes(shop?.slug ?? '')) {
      return 'not_listed';
    }
    if (setupMode) return 'setup_mode';
    if (!shop || INACTIVE_STATES.has(shop.state)) return 'inactive';
    return null;
  }

  private async assertAvailable(tenantId: string, setupMode: boolean): Promise<void> {
    const reason = await this.unavailable(tenantId, setupMode);
    if (reason === 'setup_mode') throw new ApiError('forbidden', 'MetaConnectSetupMode', {});
    if (reason === 'inactive') throw new ApiError('conflict', 'MetaConnectShopInactive', {});
    if (reason !== null) throw new ApiError('not_found', 'MetaConnectOff', {});
  }

  /** A Graph call whose failure the seller is told about plainly; the code only is logged. */
  private async calling<T>(work: () => Promise<T>): Promise<T> {
    try {
      return await work();
    } catch (error) {
      const code =
        error instanceof MetaCallFailedError
          ? error.code
          : error instanceof MetaKeyEndedError
            ? 'key_ended'
            : 'error';
      this.logger.warn(`Meta answered ${code}`);
      throw new ApiError('service_unavailable', 'MetaUnavailable', {});
    }
  }

  /**
   * FACEBOOK-CONNECT-PLAN FC-20, FC-9: the page an import reads and the business key that reads it -- only for a live
   * connection that holds page reading. Null otherwise: the import is off until the seller connects or allows it.
   */
  async pageAccess(tenantId: string): Promise<{ pageId: string; token: string } | null> {
    const row = await this.store.run((tx) => this.store.find(tx, tenantId));
    if (!row || row.status !== 'active' || !row.pageId || !row.scopes.includes(POST_READING)) {
      return null;
    }
    const token = this.tokenOf(row);
    return token ? { pageId: row.pageId, token } : null;
  }

  private tokenOf(row: SelectMetaConnection): string | null {
    return row.tokenSealed
      ? this.box.open(row.tokenSealed, SecretPurpose.MetaBusinessToken, row.tenantId)
      : null;
  }

  private externalIdOf(tenantId: string): string {
    return `lytro-${tenantId}`;
  }

  private record(
    tx: Transaction,
    tenantId: string,
    actor: CatalogueActor,
    action: AuditAction,
    summary: Record<string, unknown>,
  ): Promise<void> {
    return this.activity
      .resolve(tenantId, actor)
      .then((who) =>
        this.activity.record(
          tx,
          tenantId,
          who,
          action,
          { type: 'meta_connection', id: tenantId },
          summary,
        ),
      );
  }
}

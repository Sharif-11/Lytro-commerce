import { createHmac } from 'node:crypto';
import { Inject, Injectable } from '@nestjs/common';
import {
  type MetaGraph,
  type MetaInstall,
  MetaCallFailedError,
  MetaKeyEndedError,
} from '../ports/meta-graph';
import { MetaConnectSettings } from './meta-connect-settings';

// A Graph call waits at most this long; Meta being slow never holds a request for longer.
const CALL_TIMEOUT_MS = 15_000;
// Meta's code for a key that no longer works (expired, revoked, the app removed).
const KEY_ENDED_CODE = 190;

interface GraphError {
  error?: { code?: number; error_subcode?: number; type?: string };
}

/**
 * FACEBOOK-CONNECT-PLAN §3: Meta's Graph API, as Facebook connect uses it. Every call made with a key carries the app
 * secret proof; keys and the secret are never logged, and a refusal is told by its code only (memory: key checks print
 * codes only). The field names are as Meta documents them; the plan's "confirm" items are checked in Development mode.
 */
@Injectable()
export class GraphMetaGraph implements MetaGraph {
  constructor(@Inject(MetaConnectSettings) private readonly settings: MetaConnectSettings) {}

  async exchangeCode(
    code: string,
    redirectUri: string,
  ): Promise<{ userToken: string; fbUserId: string; scopes: string[] }> {
    const { appId, secret } = await this.app();
    const token = await this.call<{ access_token?: string }>('GET', 'oauth/access_token', null, {
      client_id: appId,
      client_secret: secret,
      redirect_uri: redirectUri,
      code,
    });
    if (!token.access_token) throw new MetaCallFailedError('no_token');
    const userToken = token.access_token;
    const me = await this.call<{ id?: string }>('GET', 'me', userToken, { fields: 'id' });
    const granted = await this.call<{ data?: { permission?: string; status?: string }[] }>(
      'GET',
      'me/permissions',
      userToken,
      {},
    );
    return {
      userToken,
      fbUserId: me.id ?? '',
      scopes: (granted.data ?? [])
        .filter((each) => each.status === 'granted' && typeof each.permission === 'string')
        .map((each) => each.permission as string),
    };
  }

  async install(externalBusinessId: string, userToken: string): Promise<MetaInstall> {
    const answer = await this.call<{
      data?: {
        business_manager_id?: string;
        pixel_id?: string;
        catalog_id?: string;
        pages?: (string | { id?: string })[];
      }[];
    }>('GET', 'fbe_business/fbe_installs', userToken, {
      fbe_external_business_id: externalBusinessId,
    });
    const row = answer.data?.[0];
    const page = row?.pages?.[0];
    return {
      businessId: row?.business_manager_id ?? null,
      pageId: typeof page === 'string' ? page : (page?.id ?? null),
      pixelId: row?.pixel_id ?? null,
      catalogId: row?.catalog_id ?? null,
    };
  }

  async businessToken(
    businessId: string,
    externalBusinessId: string,
    userToken: string,
  ): Promise<string> {
    const answer = await this.call<{ access_token?: string }>(
      'POST',
      `${businessId}/system_user_access_tokens`,
      userToken,
      { fbe_external_business_id: externalBusinessId },
    );
    if (!answer.access_token) throw new MetaCallFailedError('no_business_token');
    return answer.access_token;
  }

  async page(pageId: string, token: string): Promise<{ name: string; pictureUrl: string | null }> {
    const answer = await this.call<{ name?: string; picture?: { data?: { url?: string } } }>(
      'GET',
      pageId,
      token,
      { fields: 'name,picture{url}' },
    );
    return { name: answer.name ?? '', pictureUrl: answer.picture?.data?.url ?? null };
  }

  async addFeed(catalogId: string, feedUrl: string, token: string): Promise<string> {
    const answer = await this.call<{ id?: string }>('POST', `${catalogId}/product_feeds`, token, {
      name: 'Lytro',
      schedule: JSON.stringify({ interval: 'HOURLY', url: feedUrl }),
    });
    if (!answer.id) throw new MetaCallFailedError('no_feed');
    return answer.id;
  }

  async linkPixel(catalogId: string, pixelId: string, token: string): Promise<void> {
    await this.call('POST', `${catalogId}/external_event_sources`, token, {
      external_event_sources: JSON.stringify([pixelId]),
    });
  }

  async keyWorks(token: string): Promise<boolean> {
    try {
      await this.call('GET', 'me', token, { fields: 'id' });
      return true;
    } catch (error) {
      if (error instanceof MetaKeyEndedError) return false;
      throw error;
    }
  }

  async uninstall(externalBusinessId: string, token: string): Promise<void> {
    try {
      await this.call('DELETE', 'fbe_business/fbe_installs', token, {
        fbe_external_business_id: externalBusinessId,
      });
    } catch (error) {
      if (error instanceof MetaKeyEndedError) return;
      throw error;
    }
  }

  async appWorks(): Promise<'ok' | 'refused' | 'unreachable'> {
    try {
      const { appId, secret } = await this.app();
      await this.call('GET', 'oauth/access_token', null, {
        client_id: appId,
        client_secret: secret,
        grant_type: 'client_credentials',
      });
      return 'ok';
    } catch (error) {
      return error instanceof MetaCallFailedError && error.code === 'unreachable'
        ? 'unreachable'
        : 'refused';
    }
  }

  private async app(): Promise<{ appId: string; secret: string }> {
    const config = await this.settings.config();
    const secret = this.settings.secret();
    if (!config.appId || !secret) throw new MetaCallFailedError('not_configured');
    return { appId: config.appId, secret };
  }

  private async call<T>(
    method: 'GET' | 'POST' | 'DELETE',
    path: string,
    token: string | null,
    params: Record<string, string>,
  ): Promise<T> {
    const query = new URLSearchParams(params);
    if (token !== null) {
      const secret = this.settings.secret();
      query.set('access_token', token);
      if (secret)
        query.set('appsecret_proof', createHmac('sha256', secret).update(token).digest('hex'));
    }
    const base = `https://graph.facebook.com/${this.settings.graphVersion()}/${path}`;
    let response: Response;
    try {
      response =
        method === 'POST'
          ? await fetch(base, {
              method,
              body: query,
              signal: AbortSignal.timeout(CALL_TIMEOUT_MS),
            })
          : await fetch(`${base}?${query.toString()}`, {
              method,
              signal: AbortSignal.timeout(CALL_TIMEOUT_MS),
            });
    } catch {
      throw new MetaCallFailedError('unreachable');
    }
    const body = (await response.json().catch(() => ({}))) as T & GraphError;
    if (!response.ok || body.error) {
      const code = body.error?.code;
      if (code === KEY_ENDED_CODE) throw new MetaKeyEndedError();
      throw new MetaCallFailedError(`meta_${String(code ?? response.status)}`);
    }
    return body;
  }
}

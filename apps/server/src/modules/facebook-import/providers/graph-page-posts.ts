import { createHmac } from 'node:crypto';
import { Inject, Injectable } from '@nestjs/common';
import { MetaConnectSettings } from '../../meta-connect/services/meta-connect-settings';
import {
  type FacebookPagePosts,
  type PagePost,
  PageKeyEndedError,
} from '../ports/facebook-import-ports';

// A Graph call waits at most this long; a download a little longer (a video).
const CALL_TIMEOUT_MS = 15_000;
const DOWNLOAD_TIMEOUT_MS = 60_000;
const KEY_ENDED_CODE = 190;
const POSTS_PER_PAGE = 25;
const POST_FIELDS =
  'id,message,created_time,permalink_url,status_type,attachments{type,media_type,media,target,subattachments.limit(50){type,media_type,media,target}}';

interface GraphMedia {
  image?: { src?: string };
  source?: string;
}
interface GraphAttachment {
  type?: string;
  media_type?: string;
  media?: GraphMedia;
  target?: { id?: string };
  subattachments?: { data?: GraphAttachment[] };
}
interface GraphPost {
  id?: string;
  message?: string;
  created_time?: string;
  permalink_url?: string;
  status_type?: string;
  attachments?: { data?: GraphAttachment[] };
}

/** A Graph call that failed for another reason; its code only, never a key. */
export class PagePostsCallError extends Error {
  constructor(readonly code: string) {
    super(`page_posts_failed:${code}`);
    this.name = 'PagePostsCallError';
  }
}

/**
 * FACEBOOK-CONNECT-PLAN FC-21, FC-31, §3: the page's published posts through Meta's Graph API, with the business key
 * Facebook connect holds and the app secret proof. Each photo's largest copy is asked for by its photo ID; a video's
 * file by its video ID. Keys are never logged; a refusal is told by its code only.
 */
@Injectable()
export class GraphPagePosts implements FacebookPagePosts {
  constructor(@Inject(MetaConnectSettings) private readonly settings: MetaConnectSettings) {}

  async posts(
    pageId: string,
    token: string,
    since: Date,
    next: string | null,
  ): Promise<{ posts: PagePost[]; next: string | null }> {
    const answer = await this.call<{
      data?: GraphPost[];
      paging?: { cursors?: { after?: string }; next?: string };
    }>(`${encodeURIComponent(pageId)}/published_posts`, token, {
      fields: POST_FIELDS,
      limit: String(POSTS_PER_PAGE),
      since: String(Math.floor(since.getTime() / 1000)),
      ...(next ? { after: next } : {}),
    });
    const posts: PagePost[] = [];
    for (const raw of answer.data ?? []) {
      const post = await this.read(raw, token);
      if (post) posts.push(post);
    }
    return { posts, next: answer.paging?.next ? (answer.paging.cursors?.after ?? null) : null };
  }

  async post(postId: string, token: string): Promise<PagePost | null> {
    try {
      const raw = await this.call<GraphPost>(encodeURIComponent(postId), token, {
        fields: POST_FIELDS,
      });
      return await this.read(raw, token);
    } catch (error) {
      if (error instanceof PagePostsCallError && error.code === 'meta_100') return null;
      throw error;
    }
  }

  async download(
    url: string,
    maxBytes: number,
  ): Promise<{ body: Buffer; contentType: string } | null> {
    if (!url.startsWith('https://')) return null;
    let response: Response;
    try {
      response = await fetch(url, { signal: AbortSignal.timeout(DOWNLOAD_TIMEOUT_MS) });
    } catch {
      throw new PagePostsCallError('download_unreachable');
    }
    if (response.status === 404 || response.status === 410) return null;
    if (!response.ok) throw new PagePostsCallError(`download_${String(response.status)}`);
    const declared = Number(response.headers.get('content-length') ?? '0');
    if (declared > maxBytes) return null;
    const body = Buffer.from(await response.arrayBuffer());
    if (body.length > maxBytes) return null;
    return {
      body,
      contentType: response.headers.get('content-type') ?? 'application/octet-stream',
    };
  }

  private async read(raw: GraphPost, token: string): Promise<PagePost | null> {
    if (!raw.id) return null;
    const attachments = raw.attachments?.data ?? [];
    const flat = attachments.flatMap((each) => [each, ...(each.subattachments?.data ?? [])]);
    const isShare =
      raw.status_type === 'shared_story' || attachments.some((each) => each.type === 'share');
    const photoUrls: string[] = [];
    let videoUrl: string | null = null;
    for (const each of flat) {
      const kind = (each.media_type ?? each.type ?? '').toLowerCase();
      if (kind === 'album') continue;
      if (kind.includes('photo')) {
        const largest = each.target?.id ? await this.largestPhoto(each.target.id, token) : null;
        const url = largest ?? each.media?.image?.src ?? null;
        if (url && !photoUrls.includes(url)) photoUrls.push(url);
      } else if (kind.includes('video') && videoUrl === null) {
        videoUrl = each.target?.id
          ? await this.videoFile(each.target.id, token)
          : (each.media?.source ?? null);
      }
    }
    return {
      id: raw.id,
      message: raw.message ?? '',
      createdAt: raw.created_time ? new Date(raw.created_time) : new Date(),
      permalink: raw.permalink_url ?? null,
      isShare,
      photoUrls,
      videoUrl,
    };
  }

  private async largestPhoto(photoId: string, token: string): Promise<string | null> {
    try {
      const answer = await this.call<{ images?: { source?: string; width?: number }[] }>(
        encodeURIComponent(photoId),
        token,
        { fields: 'images' },
      );
      const best = [...(answer.images ?? [])].sort((a, b) => (b.width ?? 0) - (a.width ?? 0))[0];
      return best?.source ?? null;
    } catch (error) {
      if (error instanceof PageKeyEndedError) throw error;
      return null;
    }
  }

  private async videoFile(videoId: string, token: string): Promise<string | null> {
    try {
      const answer = await this.call<{ source?: string }>(encodeURIComponent(videoId), token, {
        fields: 'source',
      });
      return answer.source ?? null;
    } catch (error) {
      if (error instanceof PageKeyEndedError) throw error;
      return null;
    }
  }

  private async call<T>(path: string, token: string, params: Record<string, string>): Promise<T> {
    const query = new URLSearchParams(params);
    query.set('access_token', token);
    const secret = this.settings.secret();
    if (secret)
      query.set('appsecret_proof', createHmac('sha256', secret).update(token).digest('hex'));
    let response: Response;
    try {
      response = await fetch(
        `https://graph.facebook.com/${this.settings.graphVersion()}/${path}?${query.toString()}`,
        { signal: AbortSignal.timeout(CALL_TIMEOUT_MS) },
      );
    } catch {
      throw new PagePostsCallError('unreachable');
    }
    const body = (await response.json().catch(() => ({}))) as T & { error?: { code?: number } };
    if (!response.ok || body.error) {
      const code = body.error?.code;
      if (code === KEY_ENDED_CODE) throw new PageKeyEndedError();
      throw new PagePostsCallError(`meta_${String(code ?? response.status)}`);
    }
    return body;
  }
}

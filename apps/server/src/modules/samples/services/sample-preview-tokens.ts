import { createHmac, hkdfSync, timingSafeEqual } from 'node:crypto';
import { Inject, Injectable } from '@nestjs/common';
import {
  SAMPLE_PREVIEW_HOURS,
  SAMPLE_PREVIEW_LINK_MINUTES,
  type SamplePreviewLink,
} from '@lytronix/validators';
import type { Env } from '../../../config/env';
import { ENV } from '../../../config/tokens';
import { HOUR_MS, MINUTE_MS } from '../../../common/time';

// Drawn from the server's OTP secret under a label of its own, so it signs nothing else and needs no setting of its
// own; a new secret ends every preview at once (as STOREFRONT_PREVIEW's links do).
const KEY_LABEL = 'lytro sample preview v1';

/** What a token is: the dashboard's link, opened once; or the browser's preview, which the storefront holds. */
export type SamplePreviewKind = 'link' | 'browser';

const KIND_MARK: Readonly<Record<SamplePreviewKind, string>> = { link: 'l', browser: 'b' };

interface Claims {
  /** The kind's mark. */
  k: string;
  /** The shop. */
  t: string;
  /** The dashboard session that asked for it: the preview lasts no longer than that sign-in. */
  s: string;
  /** When it stops working, in milliseconds since 1970. */
  e: number;
}

/** Whose preview a token opens: the shop, and the dashboard session it belongs to. */
export interface SamplePreviewHolder {
  tenantId: string;
  sessionId: string;
}

/**
 * ONBOARDING-FLOW-DESIGN §7.2: the signed tokens of a seller's preview with its sample products. The dashboard's link
 * (SAMPLE_PREVIEW_LINK_MINUTES) is opened once, on the shop's own host, and traded there for the browser's token
 * (SAMPLE_PREVIEW_HOURS), which the storefront keeps in an http-only cookie. Each names its kind, the shop and the
 * dashboard session it came from; nothing is stored, so a token is only as good as that session and its membership,
 * which the server checks on every use (SamplePreviews).
 */
@Injectable()
export class SamplePreviewTokens {
  private readonly key: Buffer;

  constructor(@Inject(ENV) env: Pick<Env, 'OTP_SECRET'>) {
    this.key = Buffer.from(hkdfSync('sha256', env.OTP_SECRET, '', KEY_LABEL, 32));
  }

  /** The dashboard's link for this shop and session. */
  link(holder: SamplePreviewHolder, now: Date): SamplePreviewLink {
    return this.make('link', holder, now.getTime() + SAMPLE_PREVIEW_LINK_MINUTES * MINUTE_MS);
  }

  /** The browser's token, for the same shop and session. */
  browser(holder: SamplePreviewHolder, now: Date): SamplePreviewLink {
    return this.make('browser', holder, now.getTime() + SAMPLE_PREVIEW_HOURS * HOUR_MS);
  }

  /** The session a token of this kind names for this shop, while it lasts; null for any other token. */
  read(token: string, kind: SamplePreviewKind, tenantId: string, now: Date): string | null {
    const [body, signature, extra] = token.split('.');
    if (body === undefined || signature === undefined || extra !== undefined) return null;
    const expected = Buffer.from(this.sign(body));
    const given = Buffer.from(signature);
    if (expected.length !== given.length || !timingSafeEqual(expected, given)) return null;
    const claims = claimsOf(body);
    if (claims === null || claims.k !== KIND_MARK[kind] || claims.t !== tenantId) return null;
    return claims.e > now.getTime() ? claims.s : null;
  }

  private make(kind: SamplePreviewKind, holder: SamplePreviewHolder, expires: number) {
    const claims: Claims = {
      k: KIND_MARK[kind],
      t: holder.tenantId,
      s: holder.sessionId,
      e: expires,
    };
    const body = Buffer.from(JSON.stringify(claims)).toString('base64url');
    return { token: `${body}.${this.sign(body)}`, expiresAt: new Date(expires).toISOString() };
  }

  private sign(body: string): string {
    return createHmac('sha256', this.key).update(body).digest('base64url');
  }
}

function claimsOf(body: string): Claims | null {
  try {
    const value: unknown = JSON.parse(Buffer.from(body, 'base64url').toString('utf8'));
    if (typeof value !== 'object' || value === null) return null;
    const { k, t, s, e } = value as Record<string, unknown>;
    return typeof k === 'string' &&
      typeof t === 'string' &&
      typeof s === 'string' &&
      typeof e === 'number'
      ? { k, t, s, e }
      : null;
  } catch {
    return null;
  }
}

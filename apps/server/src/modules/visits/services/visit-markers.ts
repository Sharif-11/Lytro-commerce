import { createHmac, hkdfSync, timingSafeEqual } from 'node:crypto';
import { Inject, Injectable } from '@nestjs/common';
import {
  MEMBER_MARKER_COOKIE,
  OPEN_MARKER_SECONDS,
  TEAM_MARKER_COOKIE,
} from '@lytronix/validators';
import type { Env } from '../../../config/env';
import { ENV } from '../../../config/tokens';
import { DAY_MS, SECOND_MS } from '../../../common/time';

// Drawn from the server's OTP secret under labels of their own, as the preview links are: they sign nothing else and
// need no setting of their own.
const MARKER_LABEL = 'lytro visit markers v1';
const PERSON_LABEL = 'lytro visit people v1';

// §4: a marker cookie lasts a year and is set again each time the console or dashboard loads.
const MARKER_DAYS = 365;
// A shop's mark in the member marker: 12 bytes of its keyed hash, base64url.
const SHOP_MARK_LENGTH = 16;
// The most shops one member marker names; a person belongs to a handful.
const MOST_SHOPS = 50;

/** §4: who a one-time link marker says opened the shop. */
export type OpenMarkerKind = 'team' | 'member';

interface OpenClaims {
  k: OpenMarkerKind;
  t: string;
  e: number;
}

/**
 * VISIT-COUNTER-PLAN VC-4, VC-8, §4: the marks that keep visits honest without storing anyone. The console's and the
 * dashboard's parent-domain marker cookies (never a sign-in: forging one only hides the forger's own visits), the
 * one-time link marker for a shop's own domain, and the day's salt a visitor's mark is hashed with before it is counted.
 */
@Injectable()
export class VisitMarkers {
  private readonly markerKey: Buffer;
  private readonly personKey: Buffer;
  private readonly secure: boolean;
  private readonly domain: string | null;

  constructor(@Inject(ENV) env: Pick<Env, 'OTP_SECRET' | 'NODE_ENV' | 'PLATFORM_DOMAIN'>) {
    this.markerKey = Buffer.from(hkdfSync('sha256', env.OTP_SECRET, '', MARKER_LABEL, 32));
    this.personKey = Buffer.from(hkdfSync('sha256', env.OTP_SECRET, '', PERSON_LABEL, 32));
    this.secure = env.NODE_ENV === 'production';
    // The parent domain reaches every <slug>.<PLATFORM_DOMAIN>; plain development's localhost takes no Domain.
    this.domain = this.secure && env.PLATFORM_DOMAIN !== 'localhost' ? env.PLATFORM_DOMAIN : null;
  }

  /** VC-4: the visitor's mark hashed with the day's salt, so no two days' marks can be joined. */
  personOf(visitor: string, day: string): string {
    return createHmac('sha256', this.personKey)
      .update(`${day}:${visitor}`)
      .digest('base64url')
      .slice(0, 22);
  }

  /** §4: the console's marker: this browser is the Lytro team's. */
  teamCookie(): string {
    return this.cookie(TEAM_MARKER_COOKIE, '1');
  }

  /** §4: the dashboard's marker: the shops this browser's person belongs to, each as its keyed mark. */
  memberCookie(tenantIds: readonly string[]): string {
    const marks = [...new Set(tenantIds)].slice(0, MOST_SHOPS).map((id) => this.shopMark(id));
    return this.cookie(MEMBER_MARKER_COOKIE, marks.join('.'));
  }

  /** Whether a member marker names the shop. */
  isMember(marker: string | undefined, tenantId: string): boolean {
    if (marker === undefined || marker === '') return false;
    const mark = this.shopMark(tenantId);
    return marker.split('.').some((each) => this.same(each, mark));
  }

  /** §4: a link marker for the console's or dashboard's "open the shop", good for OPEN_MARKER_SECONDS. */
  openMarker(kind: OpenMarkerKind, tenantId: string, now: Date): string {
    const claims: OpenClaims = {
      k: kind,
      t: tenantId,
      e: now.getTime() + OPEN_MARKER_SECONDS * SECOND_MS,
    };
    const body = Buffer.from(JSON.stringify(claims)).toString('base64url');
    return `${body}.${this.sign(body)}`;
  }

  /** Whether a link marker is one this server made, for this shop, and not yet ended. */
  opensAsSelf(marker: string | undefined, tenantId: string, now: Date): boolean {
    if (marker === undefined) return false;
    const [body, signature, extra] = marker.split('.');
    if (body === undefined || signature === undefined || extra !== undefined) return false;
    if (!this.same(signature, this.sign(body))) return false;
    const claims = this.claimsOf(body);
    return claims !== null && claims.t === tenantId && claims.e > now.getTime();
  }

  private shopMark(tenantId: string): string {
    return this.sign(`member:${tenantId}`).slice(0, SHOP_MARK_LENGTH);
  }

  private cookie(name: string, value: string): string {
    const parts = [
      `${name}=${value}`,
      'Path=/',
      `Max-Age=${String((MARKER_DAYS * DAY_MS) / SECOND_MS)}`,
      'HttpOnly',
      'SameSite=Lax',
    ];
    if (this.domain !== null) parts.push(`Domain=${this.domain}`);
    if (this.secure) parts.push('Secure');
    return parts.join('; ');
  }

  private sign(body: string): string {
    return createHmac('sha256', this.markerKey).update(body).digest('base64url');
  }

  private same(a: string, b: string): boolean {
    const left = Buffer.from(a);
    const right = Buffer.from(b);
    return left.length === right.length && timingSafeEqual(left, right);
  }

  private claimsOf(body: string): OpenClaims | null {
    try {
      const value: unknown = JSON.parse(Buffer.from(body, 'base64url').toString('utf8'));
      if (typeof value !== 'object' || value === null) return null;
      const { k, t, e } = value as Record<string, unknown>;
      return (k === 'team' || k === 'member') && typeof t === 'string' && typeof e === 'number'
        ? { k, t, e }
        : null;
    } catch {
      return null;
    }
  }
}

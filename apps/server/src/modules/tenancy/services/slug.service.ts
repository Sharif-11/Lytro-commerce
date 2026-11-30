import { randomInt } from 'node:crypto';
import { Inject, Injectable } from '@nestjs/common';
import { usableShopAddress } from '@lytronix/validators';
import { SlugFormat } from './slug-format';
import { SLUG_AVAILABILITY } from '../tokens';
import type { SlugAvailability } from '../ports/slug-availability';
import type { AddressCheck } from '../types/address-check';

// How many fresh "shop-NNNN" links are tried once every numbered one of a name is held.
const FRESH_TRIES = 5;

/**
 * AUTH-11: suggests and checks shop addresses. The database unique constraint is still the final
 * check when a shop is created, so two sign-ups racing for the same address cannot both succeed.
 */
@Injectable()
export class SlugService {
  constructor(
    @Inject(SLUG_AVAILABILITY) private readonly availability: SlugAvailability,
    @Inject(SlugFormat) private readonly format: SlugFormat,
  ) {}

  /** Pre-fills the address field. Null when the name has no Latin letters, or when no candidate is free. */
  async suggest(shopName: string): Promise<string | null> {
    const base = this.format.suggestBase(shopName);
    return base ? this.firstAvailable(base) : null;
  }

  /** Checks an address the owner typed or accepted. A taken or reserved address gets the next free suggestion. */
  async checkAddress(address: string): Promise<AddressCheck> {
    if (!this.format.isValid(address)) return { ok: false, reason: 'format', suggestion: null };

    const unavailable = await this.availability.findUnavailable([address]);
    if (!unavailable.has(address)) return { ok: true, address };

    const suggestion = await this.firstAvailable(this.format.stripNumericSuffix(address));
    return { ok: false, reason: 'unavailable', suggestion };
  }

  /**
   * AUTH-11 as amended by the onboarding ease (ONBOARDING-FLOW-DESIGN §7.2, the owner 2026-11-30): the link a new shop
   * gets, never a refusal. The wish is the link the dashboard showed (made from the name, or claimed on the website),
   * else the name's own English letters; one that is no link is finished by the shared rule; one taken or reserved
   * meanwhile gives way to the next free one, and nothing says so. Null only when no candidate at all is free.
   */
  async claimable(wish: string, shopName: string): Promise<string | null> {
    const base = wish.trim() !== '' ? wish : (this.format.suggestBase(shopName) ?? '');
    const check = await this.checkAddress(usableShopAddress(base, this.fourDigits()));
    if (check.ok) return check.address;
    if (check.suggestion !== null) return check.suggestion;
    for (let tries = 0; tries < FRESH_TRIES; tries += 1) {
      const fresh = usableShopAddress('', this.fourDigits());
      const unavailable = await this.availability.findUnavailable([fresh]);
      if (!unavailable.has(fresh)) return fresh;
    }
    return null;
  }

  /** One batch query for the base and all its suffixes; the first candidate nobody holds wins. */
  private async firstAvailable(base: string): Promise<string | null> {
    const candidates = [base, ...this.format.suffixCandidates(base)];
    const unavailable = await this.availability.findUnavailable(candidates);
    return candidates.find((candidate) => !unavailable.has(candidate)) ?? null;
  }

  /** Four digits for a link made without a name ("shop-0427"). */
  private fourDigits(): string {
    return String(randomInt(0, 10_000)).padStart(4, '0');
  }
}

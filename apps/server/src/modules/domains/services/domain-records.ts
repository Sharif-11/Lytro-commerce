import { Inject, Injectable } from '@nestjs/common';
import { DOMAIN_TXT_LABEL, domainRecordName, domainTxtValue } from '@lytronix/validators';
import type { Env } from '../../../config/env';
import { ENV } from '../../../config/tokens';
import type { DomainRecordView } from '../types/domain';

/**
 * TEN-11 (Slice 13's read, point 1, as batch 4 changed it, the owner's option B, 2026-12-02): what a domain must point at,
 * and the records its page asks for. Every name, a www one too: an A record to each of the platform's addresses and a
 * TXT record naming the shop. Never a CNAME to the shop's own address: lytro.app sits behind Cloudflare's proxy, which
 * answers a CNAME from a domain it doesn't know with Error 1001. The twin needs no TXT: it only leads to the domain
 * verified beside it.
 */
@Injectable()
export class DomainRecords {
  constructor(@Inject(ENV) private readonly env: Env) {}

  /** The platform's addresses a domain's A records must all be. */
  get addresses(): readonly string[] {
    return this.env.PLATFORM_ADDRESSES;
  }

  forDomain(hostname: string, slug: string): DomainRecordView[] {
    return [
      ...this.aRecords(hostname),
      {
        type: 'TXT',
        name: domainRecordName(`${DOMAIN_TXT_LABEL}.${hostname}`),
        value: domainTxtValue(slug),
      },
    ];
  }

  forTwin(twin: string): DomainRecordView[] {
    return this.aRecords(twin);
  }

  private aRecords(name: string): DomainRecordView[] {
    return this.addresses.map((address) => ({
      type: 'A',
      name: domainRecordName(name),
      value: address,
    }));
  }
}

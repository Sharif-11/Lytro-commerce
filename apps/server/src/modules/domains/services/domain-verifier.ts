import { Inject, Injectable } from '@nestjs/common';
import { DOMAIN_TXT_LABEL, domainTxtValue } from '@lytronix/validators';
import type { DnsLookup } from '../ports/dns-lookup';
import { DNS_LOOKUP } from '../tokens';
import type { DnsAnswer } from '../types/domain';
import { DomainRecords } from './domain-records';

/**
 * TEN-11, TEN-12: whether a domain's records point here for this shop: A records all the platform's with the TXT record
 * naming the shop, so only the shop its records name can verify it. Batch 4 (option B): a CNAME to the shop's own address
 * no longer counts -- it can't serve behind Cloudflare. A lookup that fails is 'unknown', never 'missing'.
 */
@Injectable()
export class DomainVerifier {
  constructor(
    @Inject(DNS_LOOKUP) private readonly dns: DnsLookup,
    @Inject(DomainRecords) private readonly records: DomainRecords,
  ) {}

  /**
   * `names`: what the TXT record may name for this shop -- its fixed code, and (SLC-13) the link it had when the record
   * was made: its link now, or for an active domain any link it left since.
   */
  async domain(hostname: string, names: readonly string[]): Promise<DnsAnswer> {
    try {
      const [addresses, texts] = await Promise.all([
        this.dns.addresses(hostname),
        this.dns.texts(`${DOMAIN_TXT_LABEL}.${hostname}`),
      ]);
      const named = names.some((name) => texts.includes(domainTxtValue(name)));
      return this.allOurs(addresses) && named ? 'found' : 'missing';
    } catch {
      return 'unknown';
    }
  }

  /** The twin leads here: A records all the platform's, or a CNAME to the domain itself (which is ours). */
  async twin(twin: string, hostname: string): Promise<DnsAnswer> {
    try {
      if (await this.cnamesTo(twin, [hostname])) return 'found';
      return this.allOurs(await this.dns.addresses(twin)) ? 'found' : 'missing';
    } catch {
      return 'unknown';
    }
  }

  private async cnamesTo(name: string, targets: string[]): Promise<boolean> {
    const cnames = await this.dns.cnames(name);
    return cnames.some((target) => targets.includes(target));
  }

  private allOurs(addresses: string[]): boolean {
    const ours = this.records.addresses;
    return addresses.length > 0 && addresses.every((address) => ours.includes(address));
  }
}

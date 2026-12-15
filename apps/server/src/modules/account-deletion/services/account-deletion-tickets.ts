import { Inject, Injectable } from '@nestjs/common';
import { MINUTE_MS } from '../../../common/time';
import { OneTimeCodeHasher } from '../../identity/services/one-time-code-hasher';
import { ACCOUNT_DELETION_CLOCK } from '../tokens';

const TICKET_MS = 15 * MINUTE_MS;
const PURPOSE = 'account-deletion-ticket';

/**
 * PLAY-RELEASE-PLAN §1.1 case 13: the web page's proof that a code was right. The code is spent on the step that shows
 * what goes; the confirm step that follows carries this instead -- the account and an expiry, signed with the codes'
 * own key, good for fifteen minutes.
 */
@Injectable()
export class AccountDeletionTickets {
  constructor(
    @Inject(OneTimeCodeHasher) private readonly hasher: OneTimeCodeHasher,
    @Inject(ACCOUNT_DELETION_CLOCK) private readonly clock: () => Date,
  ) {}

  issue(subscriberId: string): string {
    const body = `${subscriberId}.${String(this.clock().getTime() + TICKET_MS)}`;
    return `${body}.${this.hasher.hash(body, PURPOSE)}`;
  }

  /** The account the ticket is for, or null when it is forged or out of date. */
  read(ticket: string): string | null {
    const [subscriberId, expires, signature] = ticket.split('.');
    if (!subscriberId || !expires || !signature) return null;
    const body = `${subscriberId}.${expires}`;
    if (!this.hasher.matches(body, PURPOSE, signature)) return null;
    return Number(expires) > this.clock().getTime() ? subscriberId : null;
  }
}

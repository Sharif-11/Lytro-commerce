import { SetMetadata } from '@nestjs/common';

export const SETUP_REFUSED = 'setupRefused';

/**
 * OPERATOR-CREATED-SHOPS-PLAN CS-5 (decided, the owner 2026-11-30: "your recommendation about my scope is right"): what
 * only a shop's owner may change, so a Lytro setup session's write to it is refused with "এটা শপের মালিক নিজে দেবেন":
 * the balance, top-up, billing and plans; the team, the password and the phone; API keys and the domain; and wallet or
 * account numbers and courier keys. Reading stays open, since the dashboard's frame reads some of them on every screen.
 */
export const SetupRefused = (): ClassDecorator & MethodDecorator =>
  SetMetadata(SETUP_REFUSED, true);

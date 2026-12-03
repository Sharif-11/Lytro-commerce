/** FACEBOOK-CONNECT-PLAN §3: what Meta's install hands back for one shop, read by the ID Lytro gave its window. */
export interface MetaInstall {
  businessId: string | null;
  pageId: string | null;
  pixelId: string | null;
  catalogId: string | null;
}

/** A Graph call Meta refused because the key no longer works (FC-10): expired, revoked or the app removed. */
export class MetaKeyEndedError extends Error {
  constructor() {
    super('meta_key_ended');
    this.name = 'MetaKeyEndedError';
  }
}

/** A Graph call that failed for any other reason (Meta down, rate-limited, a refusal); `code` is safe to show and log. */
export class MetaCallFailedError extends Error {
  constructor(readonly code: string) {
    super(`meta_call_failed:${code}`);
    this.name = 'MetaCallFailedError';
  }
}

/**
 * FACEBOOK-CONNECT-PLAN FC-1 to FC-15: every call Lytro makes to Meta's Graph API for Facebook connect, behind one port
 * so tests use a fake and nothing in them reaches the network. Keys are passed in and never logged.
 */
export interface MetaGraph {
  /** FC-1: Meta's code from the window, exchanged for the person's key and who they are (app-scoped). */
  exchangeCode(
    code: string,
    redirectUri: string,
  ): Promise<{ userToken: string; fbUserId: string; scopes: string[] }>;
  /** §3: the assets Meta's window set up for this shop. */
  install(externalBusinessId: string, userToken: string): Promise<MetaInstall>;
  /** §3: the business's own key (a system-user token), which also reads the page. */
  businessToken(businessId: string, externalBusinessId: string, userToken: string): Promise<string>;
  /** FC-8: the page's name and picture. */
  page(pageId: string, token: string): Promise<{ name: string; pictureUrl: string | null }>;
  /** FC-5 step 2: Lytro's feed link added to the catalogue, read every hour. */
  addFeed(catalogId: string, feedUrl: string, token: string): Promise<string>;
  /** FC-5 step 3: the Pixel linked to the catalogue, so retargeting can match products. */
  linkPixel(catalogId: string, pixelId: string, token: string): Promise<void>;
  /** FC-10: whether the key still works. */
  keyWorks(token: string): Promise<boolean>;
  /** FC-11: Lytro removed from the seller's business. A key that no longer works is not an error. */
  uninstall(externalBusinessId: string, token: string): Promise<void>;
  /** FC-40: the console's check -- the app's ID and secret accepted by Meta. */
  appWorks(): Promise<'ok' | 'refused' | 'unreachable'>;
}

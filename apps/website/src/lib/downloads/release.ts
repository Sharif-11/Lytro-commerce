// An Android app's current release, as `latest.json` beside the file on the downloads bucket says: the listener app's at
// the bucket's root (SITE-PAGES-DESIGN §6) and the seller app's in its `seller/` folder (§6b), both read here the same
// way. What counts as a release is the one check the server's GET /listener/app shares (@lytronix/validators,
// `listenerReleaseOf`); the seller app's release script writes the same file.
import { listenerReleaseOf, type ListenerRelease } from '@lytronix/validators/common';

/** One release: its version, the file's address (always on the bucket), its checksum and its size. */
export type AppRelease = ListenerRelease;

const MEGABYTE = 1024 * 1024;

// How long a page keeps the answer before asking again, so a new release shows within minutes without a redeploy.
const REVALIDATE_SECONDS = 300;

/** The size as the page says it: `9 MB`, never less than 1. */
export function sizeInMegabytes(bytes: number): number {
  return Math.max(1, Math.round(bytes / MEGABYTE));
}

/**
 * Reads the current release in one folder of the downloads bucket (`base`). No file yet, or one that can't be read, is
 * null: the page then says the app isn't ready and a download button opens the app's page, rather than offer a link
 * that may not work.
 */
export class AppReleases {
  constructor(
    private readonly base: string,
    private readonly fetcher: typeof fetch = fetch,
  ) {}

  async latest(): Promise<AppRelease | null> {
    try {
      const response = await this.fetcher(`${this.base}/latest.json`, {
        next: { revalidate: REVALIDATE_SECONDS },
      });
      if (!response.ok) return null;
      return listenerReleaseOf(await response.json(), this.base);
    } catch {
      return null;
    }
  }
}

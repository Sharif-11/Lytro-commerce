import { listenerReleaseOf } from '@lytronix/validators/common';

/** The app's Play page: where the Update screen goes when the download's latest.json can't be read. */
export const PLAY_PAGE = 'https://play.google.com/store/apps/details?id=app.lytro.seller';

type Fetcher = (url: string) => Promise<{ ok: boolean; json: () => Promise<unknown> }>;

/**
 * SA-16, SA-33: where the Update screen sends a too-old app while there is no Play listing -- the newest APK, as the
 * latest.json beside it on the downloads bucket names it (deploy/README.md, "The seller app's release"), read with the
 * same check as the listener's. The file is always on that host, whatever the JSON holds. Play's page when it can't be
 * read.
 */
export async function newestAppUrl(base: string, fetcher: Fetcher): Promise<string> {
  const host = base.replace(/\/+$/, '');
  try {
    const response = await fetcher(`${host}/latest.json`);
    if (!response.ok) return PLAY_PAGE;
    return listenerReleaseOf(await response.json(), host)?.url ?? PLAY_PAGE;
  } catch {
    return PLAY_PAGE;
  }
}

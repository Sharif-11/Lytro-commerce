import type { ApiClient } from '@lytronix/api-client';
import type { TutorialsView } from './model';

/** The tutorials' calls (F-34, F-35): the ones the dashboard makes (apps/dashboard/src/api/tutorials.ts). */
export class TutorialsApi {
  constructor(private readonly api: ApiClient) {}

  /** GET /tutorials: the series with each part's file, this person's watched marks and the playlist. */
  list(): Promise<TutorialsView> {
    return this.api.get<TutorialsView>('/tutorials');
  }

  /** POST /tutorials/:key/watched: played to the end or past 90%; Home's head counts it too. */
  watched(key: string): Promise<unknown> {
    return this.api.post(`/tutorials/${encodeURIComponent(key)}/watched`);
  }
}

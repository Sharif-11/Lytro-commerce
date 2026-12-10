import type { ApiClient } from '@lytronix/api-client';
import type { Identity, NotificationSwitch } from './model';

/**
 * Settings › Notifications (F-15) and this phone's notifications (S-07): the calls the dashboard makes for the same
 * page (apps/dashboard/src/api/notifications.ts, identities.ts, me.ts). Each person's own, so no permission is needed.
 */
export class NoticesApi {
  constructor(private readonly api: ApiClient) {}

  preferences(): Promise<NotificationSwitch[]> {
    return this.api
      .get<{ kinds: NotificationSwitch[] }>('/notifications/preferences')
      .then((found) => found.kinds);
  }

  /** PUT /notifications/preferences: the whole list switched off; answers the kinds as they now are. */
  save(off: string[]): Promise<NotificationSwitch[]> {
    return this.api
      .put<{ kinds: NotificationSwitch[] }>('/notifications/preferences', { off })
      .then((saved) => saved.kinds);
  }

  /** The owner's email, where the money and plan mail goes (null without one). */
  email(): Promise<string | null> {
    return this.api
      .get<{ identities: Identity[] }>('/me/identities')
      .then((found) => found.identities.find((each) => each.kind === 'email')?.value ?? null);
  }

  /** I18N-01: the language email and push come in, as /me answers it in this shop. */
  language(): Promise<'bn' | 'en'> {
    return this.api
      .get<{ language?: 'bn' | 'en' | null }>('/me')
      .then((me) => (me.language === 'en' ? 'en' : 'bn'));
  }

  /** S-07: the bell's unread, the number on the app's icon. */
  unread(): Promise<number> {
    return this.api.get<{ unread: number }>('/notifications?limit=1').then((page) => page.unread);
  }
}

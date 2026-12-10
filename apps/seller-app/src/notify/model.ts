/**
 * GET /notifications/preferences as the dashboard reads it (apps/dashboard/src/types/notifications.ts; NTF-04, D7-40):
 * the kinds the person can hear, each one switch covering the bell and push on every device, money and account kinds
 * locked on.
 */
export type NotificationGroup = 'orders' | 'payments' | 'couriers' | 'stock' | 'media' | 'account';

export interface NotificationSwitch {
  kind: string;
  group: NotificationGroup;
  on: boolean;
  locked: boolean;
}

/** GET /me/identities: one way to sign in (the email the owner's mail goes to). */
export interface Identity {
  kind: string;
  value: string;
}

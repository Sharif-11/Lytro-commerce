import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';
import { APP_VERSION } from '../config';
import { currentLanguage } from '../i18n';
import type { AppSession } from '../session/app-session';
import { PHONE_CHANNELS } from './channels';
import { chatAlertLook, chatAlerts, isChatPush } from './chat-alerts';

export type PushPermission = 'granted' | 'denied' | 'undetermined';

// SELLER-APP-DESIGN §4.2: in the foreground the channel's own sound still plays (through the notification, so silent
// mode and Do Not Disturb are respected) and Android shows the alert. Lytro's chat answer (the owner, 2026-12-11) is
// quiet on the chat screen, which reads the thread again, and elsewhere plays its sound under the app's own banner.
Notifications.setNotificationHandler({
  handleNotification: (notification) => {
    const content = notification.request.content;
    if (!isChatPush(content.data)) {
      return Promise.resolve({
        shouldPlaySound: true,
        shouldSetBadge: true,
        shouldShowBanner: true,
        shouldShowList: true,
      });
    }
    const look = chatAlertLook(chatAlerts.chatOpen);
    chatAlerts.arrived({
      title: content.title ?? '',
      body: content.body ?? '',
      id: notification.request.identifier,
      at: Date.now(),
    });
    return Promise.resolve(look);
  },
});

/** SELLER-APP-DESIGN §4.2: the four channels, made at every start (Android keeps the first settings of each id). */
export async function makeChannels(): Promise<void> {
  if (Platform.OS !== 'android') return;
  for (const channel of PHONE_CHANNELS) {
    await Notifications.setNotificationChannelAsync(channel.id, {
      name: channel.name[currentLanguage()],
      importance: channel.high
        ? Notifications.AndroidImportance.HIGH
        : Notifications.AndroidImportance.DEFAULT,
      sound: channel.sound ?? 'default',
      ...(channel.vibration ? { vibrationPattern: channel.vibration, enableVibrate: true } : {}),
      showBadge: true,
    });
  }
}

export async function pushPermission(): Promise<PushPermission> {
  const state = await Notifications.getPermissionsAsync();
  if (state.granted) return 'granted';
  return state.canAskAgain ? 'undetermined' : 'denied';
}

/** O-11: Android 13+'s question; on a yes the phone's token goes to the server (SA.1's route). */
export async function askForPush(session: AppSession): Promise<PushPermission> {
  const answer = await Notifications.requestPermissionsAsync();
  if (!answer.granted) return answer.canAskAgain ? 'undetermined' : 'denied';
  await registerPhone(session);
  return 'granted';
}

/**
 * SA-8: the phone's FCM token, tied on the server to this session (a sign-out removes it). Without Lytro's Firebase file
 * in the build there is no token, and the app runs without push: nothing to tell the seller.
 */
export async function registerPhone(session: AppSession): Promise<boolean> {
  if ((await pushPermission()) !== 'granted') return false;
  try {
    const token = await Notifications.getDevicePushTokenAsync();
    await session.api.post('/push/subscriptions', {
      kind: 'fcm',
      token: String(token.data),
      appVersion: APP_VERSION,
    });
    return true;
  } catch {
    return false;
  }
}

/** SELLER-APP-DESIGN §4: the icon's count is the bell's unread. */
export async function refreshBadge(session: AppSession): Promise<void> {
  try {
    const page = await session.api.get<{ unread: number }>('/notifications?limit=1');
    await Notifications.setBadgeCountAsync(page.unread);
  } catch {
    // Offline or signed out: the count from the last alert stays.
  }
}

/** Where a tapped alert leads: its dashboard path (SA-8's `url`). */
export function pathOfResponse(response: Notifications.NotificationResponse): string | null {
  const url = (response.notification.request.content.data as { url?: unknown } | undefined)?.url;
  return typeof url === 'string' && url.startsWith('/') ? url : null;
}

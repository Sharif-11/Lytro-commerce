/**
 * The owner's app fixes (2026-12-11, item 3): Lytro's answer in the shop's chat while the app is open. The server pushes
 * it to the seller's phones (LC-13, SA-8: PushSender.chat, tag "chat", on the লিট্রো চ্যাট channel). With the chat
 * screen open, the thread is read again at once and nothing else shows; anywhere else in the app, the channel's message
 * sound plays and an in-app banner says it (a tap opens the chat). With the app closed, Android shows the push itself.
 */
export interface ChatAlert {
  title: string;
  body: string;
  /** The alert's own id, to clear it from the phone's list once the chat is opened. */
  id: string;
  at: number;
}

/** What the push carries (fcm-push.provider.ts `data`): its tag, and where it leads. */
export function isChatPush(data: unknown): boolean {
  if (typeof data !== 'object' || data === null) return false;
  const { tag, url } = data as { tag?: unknown; url?: unknown };
  return tag === 'chat' || (typeof url === 'string' && /[?&]chat=open(?:&|$)/.test(url));
}

/** How a chat alert shows while the app is open: quiet on the chat screen, else its sound and the app's banner. */
export function chatAlertLook(chatOpen: boolean): {
  shouldPlaySound: boolean;
  shouldSetBadge: boolean;
  shouldShowBanner: boolean;
  shouldShowList: boolean;
} {
  return chatOpen
    ? {
        shouldPlaySound: false,
        shouldSetBadge: false,
        shouldShowBanner: false,
        shouldShowList: false,
      }
    : // The app's own banner pops up instead of Android's; the alert stays in the list, and its channel's sound plays.
      // The icon's count stays the bell's (SELLER-APP-DESIGN §4): chat answers are never in the bell.
      {
        shouldPlaySound: true,
        shouldSetBadge: false,
        shouldShowBanner: false,
        shouldShowList: true,
      };
}

type Listener = (alert: ChatAlert) => void;

/** Whether the chat screen is open, and who hears of an answer: the chat screen, the shop's banner, Home's dot. */
export class ChatAlerts {
  private open = 0;
  private readonly listeners = new Set<Listener>();

  get chatOpen(): boolean {
    return this.open > 0;
  }

  /** The chat screen is showing; the answer it returns closes it again. */
  enterChat(): () => void {
    this.open += 1;
    let left = false;
    return () => {
      if (left) return;
      left = true;
      this.open -= 1;
    };
  }

  listen(listener: Listener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  arrived(alert: ChatAlert): void {
    for (const listener of [...this.listeners]) listener(alert);
  }
}

export const chatAlerts = new ChatAlerts();

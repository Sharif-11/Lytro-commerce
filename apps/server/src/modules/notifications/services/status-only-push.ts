import type { PushMessage } from '../ports/push-provider';

// PLAY-RELEASE-PLAN decision 11 (the owner, 2026-12-15): a push on the seller app's phone says how things stand, never
// asks to pay -- the Google Play build sells nothing, and one push goes to both builds. The bell, SMS and email keep
// their words and links; only the phones' copy drops a sentence that asks to renew, top up, buy or upgrade.
const ASKS_TO_PAY =
  /রিনিউ করুন|টপ-আপ করুন|টপ-আপ করে|কিনুন|প্ল্যান নিন|প্ল্যান নিলে|আপগ্রেড করুন|\brenew\b|\btop up\b|\bbuy\b|\bupgrade\b|take a plan/i;

/** The sentences of a text, each with its stop (। . ! ?). */
function sentencesOf(text: string): string[] {
  return (
    text
      .match(/[^।.!?]+[।.!?]*/g)
      ?.map((part) => part.trim())
      .filter((part) => part !== '') ?? []
  );
}

/** The phones' copy of a push: its sentences that ask to pay left out, and the title alone when nothing else is left. */
export function statusOnlyPush(message: PushMessage): PushMessage {
  if (!ASKS_TO_PAY.test(message.body)) return message;
  const kept = sentencesOf(message.body).filter((sentence) => !ASKS_TO_PAY.test(sentence));
  return { ...message, body: kept.join(' ') };
}

import { Logger } from '@nestjs/common';
import type { CircuitBreaker } from '../../../common/circuit-breaker';
import type { Env } from '../../../config/env';
import type { PhonePushProvider } from '../ports/phone-push-provider';
import type {
  PushMessage,
  PushOptions,
  PushOutcome,
  PushProvider,
  PushTarget,
} from '../ports/push-provider';
import { FcmPushProvider, FirebaseKeyReader } from './fcm-push.provider';
import { WebPushProvider, type PushFetch } from './web-push.provider';

export type PushMode = 'record' | 'log' | 'send';

/**
 * D7-22 (the owner's call, 2026-11-06), as D7-21 is for SMS: a push reaches a real person's phone, so where one goes
 * depends on the server's mode. Tests only record it. Development logs it, unless PUSH_FORCE_REAL is set. Production,
 * staging included, always sends, and the settings refuse to start it without the VAPID keys (config/env.ts).
 */
export function pushModeOf(env: Pick<Env, 'NODE_ENV' | 'PUSH_FORCE_REAL'>): PushMode {
  if (env.NODE_ENV === 'test') return 'record';
  if (env.NODE_ENV === 'production') return 'send';
  return env.PUSH_FORCE_REAL ? 'send' : 'log';
}

/** The stand-in: says what it would push, in development; silent in tests, where a spec replaces it to read pushes. */
export class ConsolePushProvider implements PushProvider {
  private readonly logger = new Logger('PushStub');

  constructor(
    readonly publicKey: string | null,
    private readonly quiet: boolean,
  ) {}

  send(target: PushTarget, message: PushMessage, options: PushOptions): Promise<PushOutcome> {
    if (!this.quiet) {
      this.logger.log(
        `to ${new URL(target.endpoint).hostname}: ${message.title} (${options.urgency}, ${message.url})`,
      );
    }
    return Promise.resolve('sent');
  }
}

/** The provider for the server's mode: the stand-in, or Web Push. */
export function pushProviderFor(
  env: Pick<
    Env,
    'NODE_ENV' | 'PUSH_FORCE_REAL' | 'VAPID_PUBLIC_KEY' | 'VAPID_PRIVATE_KEY' | 'VAPID_SUBJECT'
  >,
  fetchPush: PushFetch,
  breaker?: CircuitBreaker,
): PushProvider {
  const mode = pushModeOf(env);
  if (mode !== 'send')
    return new ConsolePushProvider(env.VAPID_PUBLIC_KEY ?? null, mode === 'record');
  if (!env.VAPID_PUBLIC_KEY || !env.VAPID_PRIVATE_KEY) {
    // The settings check makes this unreachable; kept so missing keys can never fall back to the stand-in quietly.
    throw new Error('VAPID keys missing: set VAPID_PUBLIC_KEY and VAPID_PRIVATE_KEY');
  }
  return new WebPushProvider(
    {
      publicKey: env.VAPID_PUBLIC_KEY,
      privateKey: env.VAPID_PRIVATE_KEY,
      subject: env.VAPID_SUBJECT,
    },
    fetchPush,
    breaker,
  );
}

/** SA-8: the phones' stand-in -- says what it would push, in development; silent in tests, where a spec replaces it. */
export class ConsolePhonePushProvider implements PhonePushProvider {
  readonly enabled = true;
  private readonly logger = new Logger('PhonePushStub');

  constructor(private readonly quiet: boolean) {}

  send(_token: string, message: PushMessage, options: PushOptions): Promise<PushOutcome> {
    if (!this.quiet) {
      this.logger.log(`to a phone: ${message.title} (${options.urgency}, ${message.url})`);
    }
    return Promise.resolve('sent');
  }
}

/** SA-8: no Firebase key yet, so nothing goes to phones; their tokens are kept for when it comes. */
export class OffPhonePushProvider implements PhonePushProvider {
  readonly enabled = false;

  send(): Promise<PushOutcome> {
    return Promise.reject(new Error('phone push is off: Lytro has no Firebase key'));
  }
}

/**
 * SA-8: the phones' provider for the server's mode, as the browsers' follows it (D7-22): recorded in tests, logged in
 * development unless forced; sending for real needs Lytro's Firebase key, and without one -- or with one that can't be
 * read -- phone push is off and says so once, by a code, while the browsers' push goes on.
 */
export function phonePushProviderFor(
  env: Pick<Env, 'NODE_ENV' | 'PUSH_FORCE_REAL' | 'FIREBASE_SERVICE_ACCOUNT_BASE64'>,
  fetchPush: PushFetch,
  breaker?: CircuitBreaker,
  keys: FirebaseKeyReader = new FirebaseKeyReader(),
): PhonePushProvider {
  const mode = pushModeOf(env);
  if (mode !== 'send') return new ConsolePhonePushProvider(mode === 'record');
  const logger = new Logger('PhonePush');
  const key = env.FIREBASE_SERVICE_ACCOUNT_BASE64?.trim() ?? '';
  if (key === '') {
    logger.warn('phone push is off: no Firebase key (fcm_key_missing)');
    return new OffPhonePushProvider();
  }
  const account = keys.read(key);
  if (typeof account === 'string') {
    logger.error(`phone push is off: the Firebase key can't be used (${account})`);
    return new OffPhonePushProvider();
  }
  return new FcmPushProvider(account, fetchPush, breaker);
}

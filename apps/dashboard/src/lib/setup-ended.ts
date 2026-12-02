import { ApiClientError } from '@lytronix/api-client';
import { SETUP_SESSION_ENDINGS, type SetupSessionEnding } from '@lytronix/validators';

/**
 * OPERATOR-CREATED-SHOPS-PLAN CS-6 (small-fixes batch 4): why a Lytro setup session this browser still holds has ended,
 * from the server's 401 (`details.setup`), or null for any other answer.
 */
export function setupEndingOf(error: unknown): SetupSessionEnding | null {
  if (!(error instanceof ApiClientError) || error.status !== 401) return null;
  const reason = error.details.setup;
  return SETUP_SESSION_ENDINGS.find((ending) => ending === reason) ?? null;
}

/**
 * What the dashboard last heard about the setup session ending: the reason, until the operator closes the dialog. The
 * query client reports into it (lib/query-client.ts); the shell's dialog reads it (shell/setup-ended-dialog.tsx).
 */
export class SetupEndedSignal {
  private reason: SetupSessionEnding | null = null;
  private readonly listeners = new Set<() => void>();

  readonly subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  /** The reason the setup session ended, or null while nothing says so. */
  readonly snapshot = (): SetupSessionEnding | null => this.reason;

  /** An answer said the setup session ended. */
  ended(reason: SetupSessionEnding): void {
    if (this.reason === reason) return;
    this.reason = reason;
    this.notify();
  }

  /** The operator closed the dialog. */
  dismiss(): void {
    if (this.reason === null) return;
    this.reason = null;
    this.notify();
  }

  private notify(): void {
    for (const listener of this.listeners) listener();
  }
}

/** The one the whole dashboard shares (main.tsx's query client reports into it). */
export const setupEndedSignal = new SetupEndedSignal();

/** The console's created shops, on the platform's admin host (app.lytro.app → admin.lytro.app). */
export function consoleCreatedShopsUrl(location: Pick<Location, 'protocol' | 'host'>): string {
  const host = location.host.startsWith('app.') ? `admin.${location.host.slice(4)}` : location.host;
  return `${location.protocol}//${host}/shops/created`;
}

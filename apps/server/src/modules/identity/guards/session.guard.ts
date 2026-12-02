import { CanActivate, ExecutionContext, Inject, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { ApiError } from '../../../common/api-error';
import { ALLOW_PENDING_PASSWORD } from '../../../common/decorators/allow-pending-password';
import { SETUP_REFUSED } from '../../../common/decorators/setup-refused';
import { RequestContext } from '../../../common/request-id/request-context';
import { headerValue } from '../../../common/http';
import type { SessionRecord } from '../ports/session-store';
import { SessionService } from '../services/session.service';

export const CSRF_HEADER = 'x-csrf-token';

const MUTATING_METHODS: ReadonlySet<string> = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

export interface SessionRequest {
  method: string;
  headers: Record<string, string | string[] | undefined>;
  session?: SessionRecord;
}

/** Requires a live session cookie (D1). */
@Injectable()
export class SessionGuard implements CanActivate {
  constructor(
    @Inject(SessionService) private readonly sessions: SessionService,
    @Inject(Reflector) private readonly reflector: Reflector,
    @Inject(RequestContext) private readonly context: RequestContext,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<SessionRequest>();
    const cookie = headerValue(request.headers.cookie);
    const session = await this.sessions.resolve(cookie);
    if (!session) {
      // CS-6 (small-fixes batch 4): a setup session that ended says why, so the screen can tell the operator.
      const ended = await this.sessions.endedSetup(cookie);
      if (ended !== null)
        throw new ApiError('unauthenticated', 'SetupSessionEnded', { setup: ended });
      throw new ApiError('unauthenticated', 'SignInToContinue', {});
    }

    const csrf = headerValue(request.headers[CSRF_HEADER]);
    if (MUTATING_METHODS.has(request.method) && !this.sessions.csrfMatches(session, csrf)) {
      throw new ApiError('forbidden', 'RequestNotAccepted', {});
    }
    // TEN-29: a shop's subdomain is the same site as the dashboard, so SameSite alone doesn't stop it.
    if (
      MUTATING_METHODS.has(request.method) &&
      !this.sessions.originAllowed(headerValue(request.headers.origin))
    ) {
      throw new ApiError('forbidden', 'RequestNotAccepted', {});
    }

    const allowedWhilePending = this.reflector.getAllAndOverride<boolean | undefined>(
      ALLOW_PENDING_PASSWORD,
      [context.getHandler(), context.getClass()],
    );
    if (session.mustSetPassword && !allowedWhilePending) {
      throw new ApiError('forbidden', 'SetPasswordToContinue', { next: 'set-password' });
    }

    // OPERATOR-CREATED-SHOPS-PLAN CS-4, CS-5: a Lytro setup session writes as Lytro, and never what only the owner may.
    if (session.setupOperatorId !== null) {
      const refused = this.reflector.getAllAndOverride<boolean | undefined>(SETUP_REFUSED, [
        context.getHandler(),
        context.getClass(),
      ]);
      if (refused === true && MUTATING_METHODS.has(request.method)) {
        throw new ApiError('forbidden', 'OwnerOnlyInSetupMode', { setup: true });
      }
      this.context.setSetupOperator(session.setupOperatorId);
    }

    request.session = session;
    return true;
  }
}

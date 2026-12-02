import { Injectable } from '@nestjs/common';
import { type HttpRequest, headerValue } from '../../../common/http';
import {
  metaCookieOrNull,
  metaPageOrNull,
  metaUserAgentOrNull,
} from '../../shared/meta-conversions/services/meta-user-data';
import type { AdVisit } from '../types/platform-ad';

/**
 * MKT-03: what Meta matches an event by, read from the request it happened in. The client's address and browser come
 * from the caller (the edge-aware ClientIp); the page is the Referer without its query, which on the sign-up pages can
 * hold a phone number.
 */
@Injectable()
export class AdVisitReader {
  read(request: HttpRequest, client: { ip: string | null; userAgent: string | null }): AdVisit {
    const cookies = this.cookiesOf(headerValue(request.headers.cookie));
    return {
      ip: client.ip,
      userAgent: metaUserAgentOrNull(client.userAgent),
      fbp: metaCookieOrNull(cookies.get('_fbp')),
      fbc: metaCookieOrNull(cookies.get('_fbc')),
      pageUrl: metaPageOrNull(headerValue(request.headers.referer)),
    };
  }

  private cookiesOf(header: string | undefined): Map<string, string> {
    const found = new Map<string, string>();
    for (const part of (header ?? '').split(';')) {
      const at = part.indexOf('=');
      if (at <= 0) continue;
      const name = part.slice(0, at).trim();
      if (name === '_fbp' || name === '_fbc') found.set(name, part.slice(at + 1).trim());
    }
    return found;
  }
}

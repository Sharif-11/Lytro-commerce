import { useEffect, useState } from 'react';
import { failureOf } from '../../hub/hub-context';
import { checkOf, readLocally, type LinkCard, type LinkCheck } from '../link-rules';
import type { ShopDetailsApi } from '../shop-details-api';

/** SLC-7: the server is asked 400 ms after typing stops. */
export const CHECK_AFTER_MS = 400;

/**
 * SLC-7, SLC-19: the live check of a typed link name. What can be read here is answered at once (empty, an email, too
 * short, nothing to make a link from, the link now, an own old link); any other link is asked of the server once typing
 * has paused, keyed by the link it makes, so a space or a capital more isn't asked again. `round` asks again (after a
 * refusal). Off (`on` false, or no card yet): nothing is asked and the box reads as empty.
 */
export function useLinkCheck(
  api: ShopDetailsApi,
  typed: string,
  card: LinkCard | null,
  on: boolean,
  round: number,
): LinkCheck {
  const local = card && on ? readLocally(typed, card) : ({ state: 'empty' } as const);
  const ask = local.state === 'ask' ? local.slug : null;
  const key = `${String(round)}|${ask ?? ''}`;
  const [answer, setAnswer] = useState<{ key: string; check: LinkCheck } | null>(null);

  useEffect(() => {
    if (ask === null) return undefined;
    let live = true;
    // What is typed when this link was first made: any spelling of it asks the same question.
    const address = typed;
    const timer = setTimeout(() => {
      api
        .checkLink(address)
        .then((found) => {
          if (live) setAnswer({ key, check: checkOf(found) });
        })
        .catch((error: unknown) => {
          if (live) setAnswer({ key, check: { state: 'failed', text: failureOf(error).text } });
        });
    }, CHECK_AFTER_MS);
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [api, key]);

  if (local.state !== 'ask') return local;
  return answer?.key === key ? answer.check : { state: 'checking', slug: local.slug };
}

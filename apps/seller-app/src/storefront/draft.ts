import type { StorefrontDesign } from '@lytronix/validators/storefront';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { StorefrontEditor } from './model';
import type { StorefrontApi } from './storefront-api';

/** The design as F-23 and F-24 show it, each change saved to the server's draft in turn. */
export interface DraftDesign {
  design: StorefrontDesign;
  /** Shows a change at once and saves it to the draft; a change made while one saves goes after it. */
  change: (next: StorefrontDesign) => void;
  /** The editor's read after the last save (hasDraft, what is live), or the one the screen opened with. */
  editor: StorefrontEditor;
  /** Takes a new editor read (Publish, Back, Discard answer with one). */
  take: (next: StorefrontEditor) => void;
  /** Bumps once each save lands, so a preview draws the draft again. */
  saved: number;
  saving: boolean;
  error: unknown;
}

/**
 * SB-12, as the web's useDraftDesign: the draft lives on the server, so the phone and a desktop see one draft. Each
 * change is saved whole, one save at a time and the newest last; one that is refused puts the screen back to the last
 * saved draft.
 */
export function useDraftDesign(api: StorefrontApi, first: StorefrontEditor): DraftDesign {
  const [editor, setEditor] = useState(first);
  const [design, setDesign] = useState(first.design);
  const [saved, setSaved] = useState(0);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const queue = useRef<{ busy: boolean; next: StorefrontDesign | null }>({
    busy: false,
    next: null,
  });
  const last = useRef(first.design);

  useEffect(() => {
    setEditor(first);
    last.current = first.design;
    if (!queue.current.busy) setDesign(first.design);
  }, [first]);

  const write = useCallback(
    (next: StorefrontDesign) => {
      queue.current.busy = true;
      setSaving(true);
      api
        .saveDraft(next)
        .then((answer) => {
          last.current = answer.design;
          setEditor(answer);
          setError(null);
        })
        .catch((failure: unknown) => {
          queue.current.next = null;
          setError(failure);
          setDesign(last.current);
        })
        .finally(() => {
          const waiting = queue.current.next;
          queue.current.next = null;
          if (waiting) {
            write(waiting);
            return;
          }
          queue.current.busy = false;
          setSaving(false);
          setSaved((count) => count + 1);
        });
    },
    [api],
  );

  const change = useCallback(
    (next: StorefrontDesign) => {
      setDesign(next);
      if (queue.current.busy) queue.current.next = next;
      else write(next);
    },
    [write],
  );

  const take = useCallback((next: StorefrontEditor) => {
    setEditor(next);
    last.current = next.design;
    if (!queue.current.busy) setDesign(next.design);
  }, []);

  return { design, change, editor, take, saved, saving, error };
}

/** SB-12: a preview link's token, asked when the screen wants one and again before 30 minutes run out. */
export function usePreviewToken(api: StorefrontApi, wanted: boolean): string | null {
  const [token, setToken] = useState<string | null>(null);
  useEffect(() => {
    if (!wanted) return undefined;
    let live = true;
    const ask = (): void => {
      api
        .previewLink()
        .then((link) => {
          if (live) setToken(link.token);
        })
        .catch(() => undefined);
    };
    ask();
    const every = setInterval(ask, RENEW_MS);
    return () => {
      live = false;
      clearInterval(every);
    };
  }, [api, wanted]);
  return token;
}

/** A preview link lasts 30 minutes (STOREFRONT_PREVIEW_MINUTES); a new one is asked a little before. */
const RENEW_MS = 25 * 60 * 1000;

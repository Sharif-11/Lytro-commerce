import { useRef } from 'react';

/** The last value that wasn't pending: a note that stays put while the next answer is on its way (the shop link's). */
export function useSteady<T>(value: T, pending: boolean): T {
  const last = useRef(value);
  if (!pending) last.current = value;
  return pending ? last.current : value;
}

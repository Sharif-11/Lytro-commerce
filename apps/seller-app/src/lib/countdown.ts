import { useEffect, useState } from 'react';

/**
 * Seconds left of a wait started at `seconds` (0 once over); starts again whenever `round` changes. A code's resend
 * waits on it (F-11's owner phone, DL-04 and DL-10's account deletion).
 */
export function useCountdown(seconds: number, round: number): number {
  const [left, setLeft] = useState(seconds);
  useEffect(() => {
    setLeft(seconds);
    if (seconds <= 0) return undefined;
    const started = Date.now();
    const every = setInterval(() => {
      const rest = Math.max(0, seconds - Math.floor((Date.now() - started) / 1000));
      setLeft(rest);
      if (rest === 0) clearInterval(every);
    }, 500);
    return () => {
      clearInterval(every);
    };
  }, [seconds, round]);
  return left;
}

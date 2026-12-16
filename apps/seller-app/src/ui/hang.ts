import { Children } from 'react';

// ui/text.tsx: the hanging space every text in the app ends in, kept apart from React Native so it can be tested.

/**
 * The words with the hanging space after the last of them (after a span, on its own). Words that already end in a space
 * keep theirs: a pill's hair space (theme's HANG) stays as narrow as the polish measured it.
 */
export function withHang(children: React.ReactNode): React.ReactNode {
  if (typeof children === 'string') return hung(children);
  if (typeof children === 'number') return `${String(children)} `;
  if (children === null || children === undefined || typeof children === 'boolean') return children;
  // Keys from Children.toArray, so a list made of the JSX children warns of nothing.
  const pieces = Children.toArray(children);
  const last = pieces.at(-1);
  if (last === undefined) return children;
  if (typeof last === 'string') return [...pieces.slice(0, -1), hung(last)];
  if (typeof last === 'number') return [...pieces.slice(0, -1), `${String(last)} `];
  return [...pieces, ' '];
}

function hung(words: string): string {
  return words === '' || /\s$/u.test(words) ? words : `${words} `;
}

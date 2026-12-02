'use client';

import { useEffect } from 'react';
import { trackSearch } from '@/lib/meta/shop-events';

/** MO-1: a shopper's search and the products it found, told to the shop's pixel (`Search`). */
export function SearchEvent({ words, productIds }: { words: string; productIds: string[] }) {
  const ids = productIds.join(',');
  useEffect(() => {
    trackSearch(words, ids === '' ? [] : ids.split(','));
  }, [words, ids]);
  return null;
}

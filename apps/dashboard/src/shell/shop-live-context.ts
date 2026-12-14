import { createContext, useContext } from 'react';
import type { ShopConnection } from '@/lib/shop-connection';

/** The tab's one live connection (ShopLive, mounted in the shell), and whether it is open now. */
export interface ShopLiveState {
  connection: ShopConnection;
  connected: boolean;
}

export const ShopLiveContext = createContext<ShopLiveState | null>(null);

/** The tab's live connection, for the chat and anything else that listens (inside the shop shell). */
export function useShopLive(): ShopLiveState {
  const live = useContext(ShopLiveContext);
  if (!live) throw new Error('useShopLive is for screens inside the shop shell');
  return live;
}

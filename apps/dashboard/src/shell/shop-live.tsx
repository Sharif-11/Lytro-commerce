import { useEffect, useState } from 'react';
import { useQueryClient, type QueryClient } from '@tanstack/react-query';
import { HOME_QUERY_KEY } from '@/api/home';
import { NOTIFICATIONS_QUERY_KEY } from '@/api/notifications';
import { ORDERS_QUERY_KEY } from '@/api/orders';
import { ShopConnection } from '@/lib/shop-connection';
import { useShell } from './shell-context';
import { ShopLiveContext } from './shop-live-context';

/** An order placed or changed: the lists, their tab counts, that order's page and Home read again. */
function ordersChanged(queryClient: QueryClient, orderId: string | null): void {
  void queryClient.invalidateQueries({ queryKey: [...ORDERS_QUERY_KEY, 'list'] });
  void queryClient.invalidateQueries({ queryKey: [...ORDERS_QUERY_KEY, 'count'] });
  if (orderId !== null)
    void queryClient.invalidateQueries({ queryKey: [...ORDERS_QUERY_KEY, orderId] });
  void queryClient.invalidateQueries({ queryKey: HOME_QUERY_KEY });
}

/** The bell's list and count read again; a newer unread notice chimes there (NotificationAlerts). */
function bellChanged(queryClient: QueryClient): void {
  void queryClient.invalidateQueries({ queryKey: [...NOTIFICATIONS_QUERY_KEY, 'list'] });
}

/**
 * The live orders (the owner, 2026-12-13), case 7: mounted once in the shell, the tab's live connection to its shop
 * while it is open -- every shop's, the chat's or not. A shopper's order, an order changed and a new notice read the
 * orders, Home and the bell again at once, and a new order's notice brings the bell's own sound. Each time the
 * connection opens again, all of them are read, for what it may have missed; while it is down, the pages read as they
 * always have (the bell every minute, a page coming back into view), so nothing is lost.
 */
export function ShopLive({ children }: { children: React.ReactNode }): React.JSX.Element {
  const { slug } = useShell();
  const queryClient = useQueryClient();
  const [connection] = useState(() => new ShopConnection());
  const [connected, setConnected] = useState(false);

  useEffect(() => {
    const off = connection.listen({
      onOrderPlaced: (orderId) => {
        ordersChanged(queryClient, orderId);
        bellChanged(queryClient);
      },
      onOrderChanged: (orderId) => {
        ordersChanged(queryClient, orderId);
      },
      onBell: () => {
        bellChanged(queryClient);
      },
      onState: (up) => {
        setConnected(up);
        if (!up) return;
        ordersChanged(queryClient, null);
        bellChanged(queryClient);
      },
    });
    connection.connect(slug);
    return () => {
      off();
      connection.close();
    };
  }, [connection, slug, queryClient]);

  return (
    <ShopLiveContext.Provider value={{ connection, connected }}>
      {children}
    </ShopLiveContext.Provider>
  );
}

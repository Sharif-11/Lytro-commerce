import type { NavigationProp } from '@react-navigation/native';
import { Linking } from 'react-native';
import { DEVELOPERS_URL, openInTab } from '../lib/custom-tab';
import type { RootParams } from './hub-context';
import type { NativeRoute } from './links';

/** Opens a link's screen: the native one where B, C or C2 draws it, else the dashboard's page inside the app. */
export function goTo(navigation: NavigationProp<RootParams>, route: NativeRoute): void {
  switch (route.screen) {
    case 'Home':
      navigation.navigate('Tabs', { screen: 'home' });
      return;
    case 'Chat':
      navigation.navigate('Chat');
      return;
    case 'Products':
    case 'Stock':
    case 'Offers':
    case 'Purchases':
      // The শপ tab's sections (C2): the products, the stock and the offers under the hub's chips.
      navigation.navigate('Tabs', {
        screen: 'shop',
        params: {
          section:
            route.screen === 'Stock'
              ? 'stock'
              : route.screen === 'Offers'
                ? 'offers'
                : route.screen === 'Purchases'
                  ? 'purchases'
                  : 'products',
          at: Date.now(),
        },
      });
      return;
    case 'StockCounts':
      navigation.navigate('StockCounts');
      return;
    case 'StockCount':
      navigation.navigate('StockCount', { at: Date.now() });
      return;
    case 'StockCheck':
      navigation.navigate('StockCheck', { id: route.id });
      return;
    case 'Offer':
      navigation.navigate('Offer', route.id === null ? { at: Date.now() } : { id: route.id });
      return;
    case 'Customers':
      navigation.navigate('Customers', route.q ? { q: route.q } : undefined);
      return;
    case 'Customer':
      navigation.navigate('Customer', { id: route.id });
      return;
    case 'Search':
      navigation.navigate('Search', route.q ? { q: route.q } : undefined);
      return;
    case 'Product':
      navigation.navigate('Product', { id: route.id });
      return;
    case 'ProductForm':
      if (route.id === null) navigation.navigate('Camera', { at: Date.now() });
      else navigation.navigate('ProductForm', { id: route.id, at: Date.now() });
      return;
    case 'Orders':
      navigation.navigate('Tabs', {
        screen: 'orders',
        params: {
          ...(route.tab ? { tab: route.tab } : {}),
          ...(route.search ? { search: true } : {}),
          at: Date.now(),
        },
      });
      return;
    case 'Order':
      navigation.navigate('Order', { id: route.id });
      return;
    case 'NewOrder':
      navigation.navigate('NewOrder', { paste: route.paste, shot: route.shot, at: Date.now() });
      return;
    case 'Incomplete':
      navigation.navigate('Incomplete', { id: route.id });
      return;
    case 'Wallet':
      navigation.navigate('Tabs', {
        screen: 'money',
        params: route.topUp ? { topUp: true, at: Date.now() } : { at: Date.now() },
      });
      return;
    case 'Plans':
      navigation.navigate('Plans');
      return;
    case 'Billing':
    case 'Usage':
    case 'Addons':
    case 'Invoices':
      navigation.navigate(route.screen);
      return;
    case 'BillingPayment':
      navigation.navigate('BillingPayment', { id: route.id });
      return;
    case 'Menu':
      navigation.navigate('Tabs', { screen: 'menu' });
      return;
    case 'Settings':
    case 'Team':
    case 'ShopDetails':
    case 'Couriers':
    case 'PaymentMethods':
    case 'NotificationPrefs':
    case 'FraudChecks':
    case 'Tax':
    case 'Delivery':
    case 'Listener':
    case 'ApiKeys':
    case 'Export':
    case 'Tutorials':
    case 'Account':
    case 'TeamRoles':
      navigation.navigate(route.screen);
      return;
    case 'Courier':
      navigation.navigate('Courier', { key: route.key });
      return;
    case 'Sms':
      navigation.navigate('Sms', { tab: route.tab });
      return;
    case 'Categories':
      navigation.navigate('Categories', { tab: route.tab });
      return;
    case 'Docs':
      openInTab(DEVELOPERS_URL);
      return;
    case 'Payments':
      navigation.navigate('Payments', route.tab ? { tab: route.tab, at: Date.now() } : undefined);
      return;
    case 'Sales':
    case 'Notices':
    case 'Activity':
    case 'Suppliers':
    case 'StockValue':
    case 'Expiring':
    case 'Storefront':
    case 'StorefrontDesign':
    case 'StorefrontThemes':
    case 'StorefrontDomain':
    case 'StorefrontProductOrder':
    case 'Brand':
    case 'Meta':
      navigation.navigate(route.screen);
      return;
    case 'ProductSales':
      navigation.navigate('ProductSales', { id: route.id });
      return;
    case 'Notice':
      navigation.navigate('Notice', { id: route.id });
      return;
    case 'Purchase':
      navigation.navigate('Purchase', { id: route.id });
      return;
    case 'Web':
      navigation.navigate('Web', { path: route.path });
      return;
  }
}

/**
 * C-32's call from outside its order -- the orders list's swipe, Home's stack (C-11d) -- as the order page's own call
 * button: the phone's dialler, then the order opens asking how the call went.
 */
export function callFrom(
  navigation: NavigationProp<RootParams>,
  order: { id: string; customerPhone: string | null },
): void {
  if (order.customerPhone === null) return;
  void Linking.openURL(`tel:${order.customerPhone}`);
  navigation.navigate('Order', { id: order.id, call: true });
}

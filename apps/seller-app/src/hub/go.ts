import type { NavigationProp } from '@react-navigation/native';
import type { RootParams } from './hub-context';
import type { NativeRoute } from './links';

/** Opens a link's screen: the native one where B or C draws it, else the dashboard's page inside the app. */
export function goTo(navigation: NavigationProp<RootParams>, route: NativeRoute): void {
  switch (route.screen) {
    case 'Home':
      navigation.navigate('Tabs', { screen: 'home' });
      return;
    case 'Products':
      navigation.navigate('Tabs', { screen: 'shop' });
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
    case 'Web':
      navigation.navigate('Web', { path: route.path });
      return;
  }
}

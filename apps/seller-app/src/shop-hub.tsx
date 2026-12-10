import { useRoute, type RouteProp } from '@react-navigation/native';
import { useEffect, useState } from 'react';
import { ProductsScreen } from './catalogue/screens/products';
import type { ShopSection, TabParams } from './hub/hub-context';
import { OffersScreen } from './offers/screens/offers';
import { PurchasesScreen } from './purchasing/screens/purchases';
import { StockScreen } from './stock/screens/stock';

/**
 * The শপ tab (the sketch's `shopPage`): one header and the hub's chips over a section -- the products (D-01, PR C), the
 * offers (D-26) or the stock (D-19, C2). A chip, a link (`/stock`, `/offers`) or a product just saved (D-14) picks it.
 */
export function ShopHub(): React.JSX.Element {
  const route = useRoute<RouteProp<TabParams, 'shop'>>();
  const [section, setSection] = useState<ShopSection>('products');
  const asked = route.params?.section ?? (route.params?.saved ? 'products' : null);
  useEffect(() => {
    if (asked) setSection(asked);
  }, [asked, route.params?.at]);
  if (section === 'stock') return <StockScreen />;
  if (section === 'offers') return <OffersScreen />;
  if (section === 'purchases') return <PurchasesScreen />;
  return <ProductsScreen />;
}

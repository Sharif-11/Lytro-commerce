import { useNavigation, type NavigationProp } from '@react-navigation/native';
import { useMemo } from 'react';
import { goTo } from '../../hub/go';
import { useHub, useLoad, type RootParams } from '../../hub/hub-context';
import { routeOf } from '../../hub/links';
import type { Viewer } from '../../hub/model';
import { Icon } from '../../hub/ui/kit';
import { Group, Page, SetRow } from '../../settings/kit';
import { TaxApi } from '../../tax/tax-api';
import { allowsAny, settingsGroups, taxLine, type SettingsTarget } from '../rules';
import { mw } from '../words';

/**
 * F-02, the settings (the web's `settings`, in the sketch's three groups): each row the web's, as its permission allows
 * (STF-11). A row opens its native screen (E1), or the dashboard's page inside the app for E2's storefront, brand,
 * domain and Meta.
 */
export function SettingsBody(props: {
  viewer: Viewer;
  taxSub: string;
  onOpen: (to: SettingsTarget) => void;
}): React.JSX.Element {
  const groups = settingsGroups(props.viewer, props.taxSub);
  return (
    <Page title={mw('settings')}>
      {groups
        .map((group) => <Group key={group.title} title={group.title} />)
        .flatMap((heading, index) => [
          heading,
          ...(groups[index]?.rows ?? []).map((row) => (
            <SetRow
              key={row.key}
              icon={row.icon === 'facebook' ? <Icon name="facebook" size={20} /> : row.icon}
              title={row.title}
              sub={row.sub}
              onPress={() => {
                props.onOpen(row.to);
              }}
            />
          )),
        ])}
    </Page>
  );
}

export function SettingsScreen(): React.JSX.Element {
  const hub = useHub();
  const navigation = useNavigation<NavigationProp<RootParams>>();
  const api = useMemo(() => new TaxApi(hub.client), [hub.client]);
  const readsTax = allowsAny(hub.viewer, ['settings:manage']);
  const taxes = useLoad(() => (readsTax ? api.classes() : Promise.resolve(null)), [api, readsTax]);
  return (
    <SettingsBody
      viewer={hub.viewer}
      taxSub={taxLine(taxes.data)}
      onOpen={(to) => {
        // E2's pages through the shared link router: the dashboard's page until a PR draws them.
        if ('web' in to) goTo(navigation, routeOf(hub.slug, `/${hub.slug}${to.web}`));
        else navigation.navigate(to.screen);
      }}
    />
  );
}

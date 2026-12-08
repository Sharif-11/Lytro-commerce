import { MaterialIcons } from '@expo/vector-icons';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import {
  createNavigationContainerRef,
  NavigationContainer,
  useIsFocused,
} from '@react-navigation/native';
import { useEffect, useRef } from 'react';
import { HUBS, hubPath, type HubId } from './lib/hubs';
import { currentLanguage } from './i18n';
import type { AppSession } from './session/app-session';
import { color } from './ui/theme';
import { WebScreen } from './web/web-screen';

const Tab = createBottomTabNavigator();

/** A tapped notification's target: the hub it belongs to and the path to open there. */
export interface Target {
  hub: HubId;
  path: string;
  /** Changes on every tap, so the same link tapped twice opens again. */
  at: number;
}

function HubPage(props: {
  session: AppSession;
  slug: string;
  hub: HubId;
  target: Target | null;
  onSignedOut: () => void;
}): React.JSX.Element {
  const focused = useIsFocused();
  return (
    <WebScreen
      session={props.session}
      path={hubPath(props.slug, props.hub)}
      goTo={props.target?.hub === props.hub ? props.target.path : null}
      focused={focused}
      onSignedOut={props.onSignedOut}
    />
  );
}

/**
 * SELLER-APP-PLAN SA-11, SA-25: the five tabs drawn natively (Home, Orders, Shop, Wallet, Menu) with the dashboard's
 * words, each opening its hub. Until a hub's screens are native (PRs B, C, D), the hub is the dashboard's own page
 * inside the app.
 */
export function ShopTabs(props: {
  session: AppSession;
  slug: string;
  target: Target | null;
  onSignedOut: () => void;
}): React.JSX.Element {
  const navigation = useRef(createNavigationContainerRef<Record<HubId, undefined>>()).current;
  const { target } = props;

  useEffect(() => {
    if (target && navigation.isReady()) navigation.navigate(target.hub);
  }, [navigation, target]);

  return (
    <NavigationContainer ref={navigation}>
      <Tab.Navigator
        screenOptions={{
          headerShown: false,
          tabBarActiveTintColor: color.onSecondaryContainer,
          tabBarInactiveTintColor: color.onSurfaceVariant,
          tabBarStyle: { backgroundColor: color.surfaceContainer, height: 64, paddingBottom: 8 },
          tabBarLabelStyle: { fontSize: 12, fontWeight: '600' },
        }}
      >
        {HUBS.map((hub) => (
          <Tab.Screen
            key={hub.id}
            name={hub.id}
            options={{
              title: hub.words[currentLanguage()],
              tabBarIcon: ({ color: tint, size }) => (
                <MaterialIcons name={hub.icon} size={size} color={tint} />
              ),
            }}
          >
            {() => (
              <HubPage
                session={props.session}
                slug={props.slug}
                hub={hub.id}
                target={target}
                onSignedOut={props.onSignedOut}
              />
            )}
          </Tab.Screen>
        ))}
      </Tab.Navigator>
    </NavigationContainer>
  );
}

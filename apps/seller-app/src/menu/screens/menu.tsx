import { useFocusEffect, useNavigation, type NavigationProp } from '@react-navigation/native';
import { useCallback, useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { goTo } from '../../hub/go';
import { useHub, useLoad, type RootParams } from '../../hub/hub-context';
import { routeOf } from '../../hub/links';
import type { ChatView, MeShop } from '../../hub/model';
import { HelpSheet } from '../../hub/screens/help-sheet';
import { AppBar, Icon, T } from '../../hub/ui/kit';
import { useLanguage } from '../../i18n';
import { Card, Group, SetRow, Tag } from '../../settings/kit';
import { TeamApi } from '../../team/team-api';
import { TutorialsApi } from '../../tutorials/tutorials-api';
import { color } from '../../ui/theme';
import { billingLine, menuRows, seatsLine, supportLine, tutorialsLine, whoLine } from '../rules';
import { mw } from '../words';

type Nav = NavigationProp<RootParams>;

/** What F-01 draws, read by the screen (or given by the preview). */
export interface MenuView {
  me: MeShop | null;
  shopName: string;
  seats: string;
  billing: string;
  notices: number;
  tutorials: string;
  /** Lytro's live chat is on: its row shows. */
  chat: boolean;
  /** The support line, when Lytro's help line has a number; null hides the row. */
  support: string | null;
  /** More than one shop to open: বদলান shows. */
  shops: boolean;
}

/** Where a row of F-01 goes. */
export type MenuTarget =
  | 'search'
  | 'shops'
  | 'team'
  | 'activity'
  | 'billing'
  | 'usage'
  | 'notices'
  | 'settings'
  | 'ads'
  | 'chat'
  | 'tutorials'
  | 'support'
  | 'account'
  | 'signOut';

/**
 * F-01, the মেনু hub (the web's `menu`, in the sketch's four groups): the shop with the person, their role and the plan;
 * running the shop (টিম, অ্যাক্টিভিটি, বিলিং, ইউজেজ ও অ্যাড-অন, নোটিশ), the settings, help (লিট্রো চ্যাট,
 * টিউটোরিয়াল, Lytro সাপোর্ট) and you (অ্যাকাউন্ট, লগআউট). Each row as its permission allows (STF-11).
 */
export function MenuBody(props: {
  view: MenuView;
  onOpen: (target: MenuTarget) => void;
}): React.JSX.Element {
  const { view } = props;
  const viewer = {
    isOwner: view.me?.isOwner ?? false,
    permissions: view.me?.permissions ?? [],
  };
  const rows = menuRows(viewer);
  const open = (target: MenuTarget) => () => {
    props.onOpen(target);
  };
  const initial = Array.from(view.shopName.trim())[0] ?? '';
  return (
    <View style={styles.page}>
      <AppBar
        title={mw('menu')}
        actions={[{ icon: 'search', label: mw('search'), onPress: open('search') }]}
      />
      <ScrollView contentContainerStyle={{ paddingBottom: 24 }}>
        <Card style={styles.shopCard}>
          <View style={styles.mark}>
            <T size={20} weight={700} color="#fff" line={1.2}>
              {initial}
            </T>
          </View>
          <View style={{ flex: 1, minWidth: 0 }}>
            <T size={16} weight={700} lines={1}>
              {view.shopName}
            </T>
            <T size={12.5} color={color.onSurfaceVariant} lines={1}>
              {whoLine(view.me)}
            </T>
          </View>
          {view.shops ? (
            <Pressable accessibilityRole="button" hitSlop={6} onPress={open('shops')}>
              <T size={14} weight={600} color={color.primary} style={styles.tbtn}>
                {mw('change')}
              </T>
            </Pressable>
          ) : null}
        </Card>
        {rows.team || rows.activity || rows.billing || rows.notices ? (
          <Group title={mw('gRun')} />
        ) : null}
        {rows.team ? (
          <SetRow icon="person" title={mw('team')} sub={view.seats} onPress={open('team')} />
        ) : null}
        {rows.activity ? (
          <SetRow
            icon="clock"
            title={mw('activity')}
            sub={mw('activitySub')}
            onPress={open('activity')}
          />
        ) : null}
        {rows.billing ? (
          <SetRow
            icon="receipt"
            title={mw('billing')}
            sub={view.billing}
            onPress={open('billing')}
          />
        ) : null}
        {rows.usage ? (
          <SetRow icon="flash" title={mw('usage')} sub={mw('usageSub')} onPress={open('usage')} />
        ) : null}
        {rows.notices ? (
          <SetRow
            icon="bell"
            title={mw('notices')}
            {...(view.notices > 0
              ? {
                  right: <Tag label={String(view.notices)} bg={color.error} fg="#fff" />,
                }
              : {})}
            onPress={open('notices')}
          />
        ) : null}
        <Group title={mw('gSettings')} />
        <SetRow
          icon="tune"
          title={mw('settings')}
          sub={mw('settingsSub')}
          onPress={open('settings')}
        />
        {rows.ads ? (
          <SetRow
            icon={<Icon name="facebook" size={20} />}
            title={mw('ads')}
            sub={mw('adsSub')}
            onPress={open('ads')}
          />
        ) : null}
        <Group title={mw('gHelp')} />
        {view.chat ? (
          <SetRow icon="chat" title={mw('chat')} sub={mw('chatSub')} onPress={open('chat')} />
        ) : null}
        <SetRow
          icon="play"
          title={mw('tutorials')}
          sub={view.tutorials}
          onPress={open('tutorials')}
        />
        {view.support !== null ? (
          <SetRow icon="call" title={mw('support')} sub={view.support} onPress={open('support')} />
        ) : null}
        <Group title={mw('gYou')} />
        <SetRow
          icon="person"
          title={mw('account')}
          sub={mw('accountSub')}
          onPress={open('account')}
        />
        <SetRow icon="logout" title={mw('signOut')} onPress={open('signOut')} />
      </ScrollView>
    </View>
  );
}

/** F-01 in the shop: the menu tab, its figures read as the web's menu reads them. */
export function MenuScreen(): React.JSX.Element {
  const hub = useHub();
  const navigation = useNavigation<Nav>();
  const language = useLanguage();
  const team = useMemo(() => new TeamApi(hub.client), [hub.client]);
  const tutorialsApi = useMemo(() => new TutorialsApi(hub.client), [hub.client]);
  const rows = menuRows(hub.viewer);
  const staff = useLoad(
    () => (rows.team ? team.staff() : Promise.resolve(null)),
    [team, rows.team],
  );
  const chat = useLoad(() => hub.api.chat(), [hub.api]);
  const tutorials = useLoad(() => tutorialsApi.list(), [tutorialsApi]);
  const [help, setHelp] = useState(false);
  const { reloadMe } = hub;
  const reloadStaff = staff.reload;
  const reloadTutorials = tutorials.reload;
  // Back from the team or a video, the seats and the ticks are read again.
  useFocusEffect(
    useCallback(() => {
      reloadStaff();
      reloadTutorials();
      void reloadMe();
    }, [reloadStaff, reloadTutorials, reloadMe]),
  );
  const chatView: ChatView | null = chat.data;
  const view: MenuView = {
    me: hub.me,
    shopName: hub.me?.tenant?.shopName ?? '',
    seats: seatsLine(staff.data?.seats ?? null),
    billing: billingLine(hub.me, new Date()),
    notices: hub.notices?.unread ?? 0,
    tutorials: tutorialsLine(tutorials.data?.parts ?? null),
    chat: chatView?.enabled === true,
    support:
      chatView !== null && chatView.whatsapp !== null
        ? supportLine(chatView.hours, language)
        : null,
    shops: (hub.me?.shops ?? []).length > 1,
  };
  // The shop's pages go through the shared link router: native where a PR draws them (the activity, the notices), the
  // dashboard's page inside the app where none does yet (Meta, E2).
  const open = (path: string): void => {
    goTo(navigation, routeOf(hub.slug, `/${hub.slug}${path}`));
  };
  return (
    <>
      <MenuBody
        view={view}
        onOpen={(target) => {
          switch (target) {
            case 'search':
              navigation.navigate('Search');
              return;
            case 'shops':
              // C-08, the shop picker, is E2's: the dashboard's page inside the app.
              navigation.navigate('Web', { path: '/shops' });
              return;
            case 'team':
              navigation.navigate('Team');
              return;
            case 'activity':
              open('/activity');
              return;
            case 'billing':
              navigation.navigate('Billing');
              return;
            case 'usage':
              navigation.navigate('Usage');
              return;
            case 'notices':
              open('/notices');
              return;
            case 'settings':
              navigation.navigate('Settings');
              return;
            case 'ads':
              open('/settings/meta');
              return;
            case 'chat':
              navigation.navigate('Chat');
              return;
            case 'tutorials':
              navigation.navigate('Tutorials');
              return;
            case 'support':
              setHelp(true);
              return;
            case 'account':
              navigation.navigate('Account');
              return;
            case 'signOut':
              hub.signOut();
              return;
          }
        }}
      />
      <HelpSheet
        open={help}
        onClose={() => {
          setHelp(false);
        }}
        chat={chatView}
      />
    </>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: color.surface },
  shopCard: {
    marginBottom: 4,
    paddingVertical: 12,
    paddingHorizontal: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  mark: {
    width: 48,
    height: 48,
    borderRadius: 14,
    backgroundColor: color.brand,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tbtn: { paddingVertical: 8, paddingHorizontal: 10 },
});

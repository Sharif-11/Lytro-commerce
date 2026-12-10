import { useFocusEffect, useNavigation, type NavigationProp } from '@react-navigation/native';
import * as Application from 'expo-application';
import * as IntentLauncher from 'expo-intent-launcher';
import * as Notifications from 'expo-notifications';
import { useCallback, useMemo, useState } from 'react';
import { AppState, Pressable, StyleSheet, View } from 'react-native';
import { useHub, type RootParams } from '../../hub/hub-context';
import { Btn, Icon, T } from '../../hub/ui/kit';
import { currentLanguage } from '../../i18n';
import { PHONE_CHANNELS, type ChannelSpec } from '../../push/channels';
import { askForPush, pushPermission, type PushPermission } from '../../push/push';
import { session } from '../../session/app-session';
import { Divider, LeadTile, Page } from '../../settings/kit';
import { Mark } from '../../ui/brand-bar';
import { color } from '../../ui/theme';
import { NotifyApi } from '../notify-api';
import { channelLine, channelLook } from '../rules';
import { nw } from '../words';

type Nav = NavigationProp<RootParams>;

const PACKAGE = Application.applicationId ?? 'app.lytro.seller';

/** The phone's own settings for one channel; the app's notification settings where a phone has no channel page. */
function openChannel(id: string | null): void {
  const app = { 'android.provider.extra.APP_PACKAGE': PACKAGE };
  const all = (): Promise<unknown> =>
    IntentLauncher.startActivityAsync(IntentLauncher.ActivityAction.APP_NOTIFICATION_SETTINGS, {
      extra: app,
    });
  if (id === null) {
    void all().catch(() => undefined);
    return;
  }
  IntentLauncher.startActivityAsync(IntentLauncher.ActivityAction.CHANNEL_NOTIFICATION_SETTINGS, {
    extra: { ...app, 'android.provider.extra.CHANNEL_ID': id },
  }).catch(() => all().catch(() => undefined));
}

/**
 * S-07 (SELLER-APP-DESIGN §4.2): this phone's notifications. Whether they are on (and the way to turn them on), the
 * number on the app's icon (the bell's unread), the four channels with how each sounds, a ▶ that posts a real test on
 * that channel, and "ফোনের সেটিংসে বদলান ↗" into the phone's own page for it; silent and Do Not Disturb are respected;
 * and the way back to which news comes (F-15).
 */
export function PhoneNotificationsScreen(): React.JSX.Element {
  const hub = useHub();
  const navigation = useNavigation<Nav>();
  const api = useMemo(() => new NotifyApi(hub.client), [hub.client]);
  const [permission, setPermission] = useState<PushPermission | null>(null);
  const [unread, setUnread] = useState<number | null>(null);
  const read = useCallback(() => {
    void pushPermission().then(setPermission);
    api
      .unread()
      .then(setUnread)
      .catch(() => undefined);
  }, [api]);
  // On focus, and back from the phone's own settings.
  useFocusEffect(
    useCallback(() => {
      read();
      const back = AppState.addEventListener('change', (state) => {
        if (state === 'active') read();
      });
      return () => {
        back.remove();
      };
    }, [read]),
  );
  return (
    <PhoneBody
      permission={permission}
      unread={unread}
      onTurnOn={() => {
        if (permission === 'undetermined') void askForPush(session).then(setPermission);
        else openChannel(null);
      }}
      onTest={(channel) => {
        if (permission !== 'granted') {
          hub.toast(nw('testOff'));
          return;
        }
        void Notifications.scheduleNotificationAsync({
          content: { title: channel.name[currentLanguage()], body: nw('testBody') },
          trigger: { channelId: channel.id },
        }).catch(() => undefined);
      }}
      onChange={(channel) => {
        openChannel(permission === 'granted' ? channel.id : null);
      }}
      onWhich={() => {
        const routes = navigation.getState().routes;
        if (routes[routes.length - 2]?.name === 'NotificationPrefs') navigation.goBack();
        else navigation.navigate('NotificationPrefs');
      }}
    />
  );
}

/** The app's icon with its count (the sketch's `lytroIc(36, n)`). */
function AppIcon(props: { count: number | null }): React.JSX.Element {
  return (
    <View style={styles.icon}>
      <View style={styles.iconTile}>
        <Mark size={17} />
      </View>
      {props.count ? (
        <View style={styles.iconBadge}>
          <T size={13} weight={600} color="#fff" line={1.2}>
            {props.count > 99 ? '99+' : String(props.count)}
          </T>
        </View>
      ) : null}
    </View>
  );
}

/** S-07's page, from its values (the preview draws the sketch's). */
export function PhoneBody(props: {
  permission: PushPermission | null;
  unread: number | null;
  onTurnOn: () => void;
  onTest: (channel: ChannelSpec) => void;
  onChange: (channel: ChannelSpec) => void;
  onWhich: () => void;
}): React.JSX.Element {
  const on = props.permission === 'granted';
  return (
    <Page title={nw('title')}>
      {props.permission === null ? null : on ? (
        <View style={[styles.state, { backgroundColor: '#dcf2e3' }]}>
          <View style={styles.stateMark}>
            <Icon name="check" size={20} color="#fff" />
          </View>
          <View style={{ flex: 1 }}>
            <T size={15} weight={700} color="#0d3b1c">
              {nw('phoneOn')}
            </T>
            <T size={12.5} color="#0d3b1c">
              {nw('phoneOnD')}
            </T>
          </View>
        </View>
      ) : (
        <View style={[styles.state, { backgroundColor: '#fff8e6', alignItems: 'flex-start' }]}>
          <View style={[styles.stateMark, { backgroundColor: '#8a5a00' }]}>
            <Icon name="notifications-off" size={20} color="#fff" />
          </View>
          <View style={{ flex: 1 }}>
            <T size={15} weight={700} color="#4a3200">
              {nw('phoneOff')}
            </T>
            <T size={12.5} color="#4a3200">
              {nw('phoneOffD')}
            </T>
            <View style={{ flexDirection: 'row', marginTop: 8 }}>
              <Btn
                small
                label={props.permission === 'undetermined' ? nw('turnOn') : nw('turnOnInSettings')}
                onPress={props.onTurnOn}
              />
            </View>
          </View>
        </View>
      )}
      <View style={[styles.tonal, { marginTop: 10 }]}>
        <AppIcon count={props.unread} />
        <View style={{ flex: 1, marginLeft: 4 }}>
          <T size={15} weight={500} line={1.35}>
            {nw('badgeT')}
          </T>
          <T size={12.5} color={color.onSurfaceVariant} line={1.4}>
            {nw('badgeD', { n: props.unread ?? 0 })}
          </T>
        </View>
      </View>
      <View style={styles.soundHead}>
        <T size={16} weight={700}>
          {nw('soundT')}
        </T>
        <T size={12.5} color={color.onSurfaceVariant}>
          {nw('soundHint')}
        </T>
      </View>
      {PHONE_CHANNELS.map((channel, index) => {
        const look = channelLook(channel.id);
        return (
          <View key={channel.id}>
            {index > 0 ? <Divider /> : null}
            <View style={styles.channel}>
              <LeadTile icon={look.icon} bg={look.bg} fg={look.fg} />
              <View style={{ flex: 1, minWidth: 0 }}>
                <T size={15} weight={500} line={1.35}>
                  {channel.name[currentLanguage()]}
                </T>
                <T size={12.5} color={color.onSurfaceVariant} line={1.4}>
                  {channelLine(channel.id)}
                </T>
                <Pressable
                  accessibilityRole="link"
                  hitSlop={6}
                  onPress={() => {
                    props.onChange(channel);
                  }}
                  style={{ marginTop: 2, alignSelf: 'flex-start' }}
                >
                  <T size={12.5} weight={600} color={color.primary}>
                    {nw('change')}
                  </T>
                </Pressable>
              </View>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`${nw('soundHint')} · ${channel.name[currentLanguage()]}`}
                onPress={() => {
                  props.onTest(channel);
                }}
                style={[
                  styles.play,
                  { backgroundColor: look.main ? color.accent : color.secondaryContainer },
                ]}
              >
                <Icon
                  name="play"
                  size={20}
                  color={look.main ? color.onAccent : color.onSecondaryContainer}
                />
              </Pressable>
            </View>
          </View>
        );
      })}
      <View style={styles.dnd}>
        <Icon name="infoFilled" size={20} color="#4a3200" />
        <T size={13} color="#4a3200" line={1.5} style={{ flex: 1 }}>
          {nw('dnd')}
        </T>
      </View>
      <Pressable
        accessibilityRole="button"
        onPress={props.onWhich}
        android_ripple={{ color: 'rgba(22,29,28,0.08)' }}
        style={[styles.tonal, styles.which]}
      >
        <View style={{ flex: 1 }}>
          <T size={15} weight={500} line={1.35}>
            {nw('whichT')}
          </T>
          <T size={12.5} color={color.onSurfaceVariant} line={1.4}>
            {nw('whichD')}
          </T>
        </View>
        <Icon name="chev" size={20} color={color.onSurfaceVariant} />
      </Pressable>
    </Page>
  );
}

const styles = StyleSheet.create({
  state: {
    marginHorizontal: 16,
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderRadius: 16,
    flexDirection: 'row',
    gap: 12,
    alignItems: 'center',
  },
  stateMark: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#2e8b57',
    alignItems: 'center',
    justifyContent: 'center',
  },
  tonal: {
    marginHorizontal: 16,
    paddingVertical: 10,
    paddingHorizontal: 14,
    borderRadius: 16,
    backgroundColor: color.surfaceLow,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    minHeight: 56,
  },
  which: { marginTop: 10, paddingVertical: 8 },
  icon: { width: 36, height: 36 },
  iconTile: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: color.brand,
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 2,
  },
  // The sketch's 22dp badge with its 2dp white ring outside it (a box-shadow), not inside (the polish, S-07).
  iconBadge: {
    position: 'absolute',
    top: -6,
    right: -8,
    minWidth: 26,
    height: 26,
    borderRadius: 13,
    paddingHorizontal: 6,
    backgroundColor: '#e4472f',
    borderWidth: 2,
    borderColor: '#fff',
    alignItems: 'center',
    justifyContent: 'center',
  },
  soundHead: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'baseline',
    paddingTop: 16,
    paddingHorizontal: 20,
    paddingBottom: 2,
  },
  channel: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingVertical: 10,
    paddingHorizontal: 16,
    minHeight: 56,
  },
  play: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  dnd: {
    marginTop: 10,
    marginHorizontal: 16,
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 12,
    backgroundColor: '#fff8e6',
    flexDirection: 'row',
    gap: 8,
    alignItems: 'flex-start',
  },
});

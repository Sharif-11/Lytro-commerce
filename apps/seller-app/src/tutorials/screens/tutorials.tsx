import { useNavigation, useIsFocused, type NavigationProp } from '@react-navigation/native';
import { useEffect, useMemo, useRef } from 'react';
import { Image, Linking, Pressable, StyleSheet, View } from 'react-native';
import { failureOf, useHub, useLoad, type RootParams } from '../../hub/hub-context';
import { LoadFailed } from '../../hub/ui/failure';
import { Icon, SkeletonRows, T } from '../../hub/ui/kit';
import { useLanguage } from '../../i18n';
import { Lead, Page } from '../../settings/kit';
import { color } from '../../ui/theme';
import { APP_HOST } from '../../config';
import { mediaUrl, tutorialRows, type TutorialRow } from '../rules';
import { TutorialsApi } from '../tutorials-api';
import { tw } from '../words';

/**
 * F-34 (the web's Menu › টিউটোরিয়াল, TENANT-DASHBOARD-DESIGN §7.49): every part in the series' order, its 9:16 cover
 * with ▶ and its length, পর্ব N and its name, and "✓ দেখা হয়েছে" once watched. A part with no file yet is greyed with
 * "শিগগিরই" and doesn't open. The page ends with the YouTube playlist while the console has one.
 */
export function TutorialsBody(props: {
  rows: TutorialRow[] | null;
  playlistUrl: string | null;
  onPlay: (key: string) => void;
  onPlaylist: (url: string) => void;
  failure?: React.ReactNode;
}): React.JSX.Element {
  return (
    <Page title={tw('title')}>
      <Lead size={13} bottom={6}>
        {tw('lead')}
      </Lead>
      {props.failure}
      {props.rows === null ? (
        props.failure ? null : (
          <SkeletonRows rows={4} />
        )
      ) : (
        props.rows.map((row) => (
          <EpisodeRow
            key={row.key}
            row={row}
            onPress={() => {
              props.onPlay(row.key);
            }}
          />
        ))
      )}
      {props.playlistUrl ? (
        <Pressable
          accessibilityRole="link"
          hitSlop={6}
          onPress={() => {
            if (props.playlistUrl) props.onPlaylist(props.playlistUrl);
          }}
          style={styles.playlist}
        >
          <Icon name="web" size={16} color={color.primary} />
          <T size={15} weight={600} color={color.primary}>
            {tw('youtube')}
          </T>
        </Pressable>
      ) : null}
    </Page>
  );
}

/** The sketch's `v(n, t, len, seen)`: the 62 × 92 poster, the part, the name and the watched tick. */
function EpisodeRow(props: { row: TutorialRow; onPress: () => void }): React.JSX.Element {
  const { row } = props;
  const body = (
    <>
      <View style={styles.poster}>
        {row.cover ? (
          <Image source={{ uri: row.cover }} style={StyleSheet.absoluteFill} resizeMode="cover" />
        ) : null}
        <Icon name={row.playable ? 'play' : 'clock'} size={20} color="#ffffff" />
        {row.length ? (
          <T size={10.5} color="#ffffff" line={1.2} style={styles.length}>
            {row.length}
          </T>
        ) : null}
      </View>
      <View style={{ flex: 1 }}>
        <T size={12} color={color.onSurfaceVariant}>
          {tw('part', { n: row.part })}
        </T>
        <T size={15} weight={700} line={1.35}>
          {row.name}
        </T>
        {row.watched ? (
          <View style={styles.seen}>
            <Icon name="check" size={16} color="#14521a" />
            <T size={12} color="#14521a">
              {` ${tw('watched')}`}
            </T>
          </View>
        ) : !row.playable ? (
          <T size={12} color={color.onSurfaceVariant} style={{ marginTop: 2 }}>
            {tw('soon')}
          </T>
        ) : null}
      </View>
    </>
  );
  return row.playable ? (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${tw('part', { n: row.part })} · ${row.name}`}
      onPress={props.onPress}
      android_ripple={{ color: 'rgba(22,29,28,0.08)' }}
      style={styles.row}
    >
      {body}
    </Pressable>
  ) : (
    <View accessibilityState={{ disabled: true }} style={[styles.row, styles.soon]}>
      {body}
    </View>
  );
}

/** F-34 on a shop: GET /tutorials, read again whenever the page comes back (a part just watched gets its tick). */
export function TutorialsScreen(): React.JSX.Element {
  const hub = useHub();
  const language = useLanguage();
  const navigation = useNavigation<NavigationProp<RootParams>>();
  const api = useMemo(() => new TutorialsApi(hub.client), [hub.client]);
  const focused = useIsFocused();
  const list = useLoad(() => api.list(), [api]);
  const { reload } = list;
  // Read again when the page comes back from the player (the first read is the load's own).
  const shown = useRef(false);
  useEffect(() => {
    if (!focused) return;
    if (shown.current) reload();
    shown.current = true;
  }, [focused, reload]);
  const rows = list.data
    ? tutorialRows(list.data, language).map((row) => ({
        ...row,
        cover: row.cover ? mediaUrl(row.cover, APP_HOST) : null,
      }))
    : null;
  return (
    <TutorialsBody
      rows={rows}
      playlistUrl={list.data?.playlistUrl ?? null}
      onPlay={(key) => {
        navigation.navigate('TutorialPlay', { id: key });
      }}
      onPlaylist={(url) => {
        void Linking.openURL(url).catch(() => undefined);
      }}
      failure={
        list.error && !list.data ? (
          <LoadFailed title={tw('loadFailed')} failure={failureOf(list.error)} onRetry={reload} />
        ) : null
      }
    />
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 8,
    paddingHorizontal: 16,
  },
  soon: { opacity: 0.55 },
  poster: {
    width: 62,
    height: 92,
    borderRadius: 12,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
    backgroundColor: '#0e7d74',
    backgroundImage: 'linear-gradient(160deg, #0a5953 0%, #17a89e 100%)',
  },
  length: { position: 'absolute', bottom: 4, right: 5, fontFamily: 'sans-serif' },
  seen: { flexDirection: 'row', alignItems: 'center', marginTop: 2 },
  playlist: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    alignSelf: 'flex-start',
    marginTop: 14,
    marginHorizontal: 18,
    paddingVertical: 4,
  },
});

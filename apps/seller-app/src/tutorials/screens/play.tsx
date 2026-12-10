import {
  useNavigation,
  useRoute,
  type NavigationProp,
  type RouteProp,
} from '@react-navigation/native';
import { useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, Share, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { APP_HOST } from '../../config';
import { useHub, useLoad, type RootParams } from '../../hub/hub-context';
import { Bar, Icon, IconButton, T } from '../../hub/ui/kit';
import { useLanguage } from '../../i18n';
import { color } from '../../ui/theme';
import { WebView, type WebViewHandle } from '../../web/webview';
import {
  countsAsWatched,
  lengthText,
  mediaUrl,
  nextPlayable,
  partNumber,
  playerPage,
  progressOf,
  readTick,
  seriesPart,
} from '../rules';
import { TutorialsApi } from '../tutorials-api';
import { tw } from '../words';

/**
 * F-35 (the web's own player, TENANT-DASHBOARD-DESIGN §7.49, never YouTube): the 9:16 video on the dark teal, close and
 * share on top, the part and its name under it with the amber progress and the times. `frame` is the video (a web
 * view playing the file, or the preview's tile); tapping it plays or pauses, tapping the bar seeks. At the end the
 * video dims under "আবার দেখুন" and the next part that has a file.
 */
export function TutorialPlayBody(props: {
  part: string;
  name: string;
  time: number;
  length: number;
  playing: boolean;
  ended: boolean;
  frame: React.ReactNode;
  next: { part: string; name: string } | null;
  onToggle: () => void;
  onSeek: (share: number) => void;
  onAgain: () => void;
  onNext: () => void;
  onClose: () => void;
  onShare: () => void;
}): React.JSX.Element {
  const insets = useSafeAreaInsets();
  const [track, setTrack] = useState(0);
  const share = progressOf(props.time, props.length);
  return (
    <View style={styles.page}>
      <Bar light />
      <View style={[styles.top, { top: insets.top + 4 }]}>
        <IconButton icon="close" label={tw('close')} tint="#ffffff" onPress={props.onClose} />
        <View style={{ flex: 1 }} />
        <IconButton icon="share" label={tw('share')} tint="#ffffff" onPress={props.onShare} />
      </View>
      <View style={[styles.frame, { top: insets.top + 108 }]}>
        {props.frame}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={props.playing ? tw('pause') : tw('play')}
          onPress={props.onToggle}
          style={StyleSheet.absoluteFill}
        >
          {props.ended ? <View style={styles.dim} /> : null}
          {!props.playing && !props.ended && props.time > 0 ? (
            <View style={styles.center}>
              <View style={styles.bigPlay}>
                <Icon name="play" size={36} color="#ffffff" />
              </View>
            </View>
          ) : null}
        </Pressable>
        {props.ended ? (
          <View style={styles.end} pointerEvents="box-none">
            <Pressable accessibilityRole="button" onPress={props.onAgain} style={styles.again}>
              <Icon name="refresh" size={16} color={color.onSurfaceVariant} />
              <T size={14} weight={600} color={color.onSurfaceVariant}>
                {tw('again')}
              </T>
            </Pressable>
            {props.next ? (
              <Pressable accessibilityRole="button" onPress={props.onNext} style={styles.next}>
                <T size={14} weight={600} color={color.onPrimary} lines={2}>
                  {`${tw('next')}: ${tw('part', { n: props.next.part })} · ${props.next.name}`}
                </T>
              </Pressable>
            ) : null}
          </View>
        ) : null}
      </View>
      <View style={[styles.foot, { bottom: 36 + insets.bottom }]}>
        <T size={12.5} color="#ffffff" style={{ opacity: 0.85 }}>
          {tw('part', { n: props.part })}
        </T>
        <T size={18} weight={700} color="#ffffff">
          {props.name}
        </T>
        <Pressable
          accessibilityRole="adjustable"
          accessibilityLabel={tw('seek')}
          accessibilityValue={{
            text: `${lengthText(props.time)} / ${lengthText(props.length)}`,
          }}
          hitSlop={{ top: 12, bottom: 12 }}
          onLayout={(event) => {
            setTrack(event.nativeEvent.layout.width);
          }}
          onPress={(event) => {
            if (track > 0)
              props.onSeek(Math.min(1, Math.max(0, event.nativeEvent.locationX / track)));
          }}
          style={styles.track}
        >
          <View style={[styles.fill, { width: `${String(share * 100)}%` }]} />
        </Pressable>
        <View style={styles.times}>
          <T size={12} color="#ffffff" line={1.17} style={styles.time}>
            {lengthText(props.time)}
          </T>
          <T size={12} color="#ffffff" line={1.17} style={styles.time}>
            {lengthText(props.length)}
          </T>
        </View>
      </View>
    </View>
  );
}

/** F-35 on a shop: the part's file played in a web view, its time posted back, watched once past 90% or ended. */
export function TutorialPlayScreen(): React.JSX.Element {
  const hub = useHub();
  const language = useLanguage();
  const navigation = useNavigation<NavigationProp<RootParams>>();
  const route = useRoute<RouteProp<RootParams, 'TutorialPlay'>>();
  const api = useMemo(() => new TutorialsApi(hub.client), [hub.client]);
  const list = useLoad(() => api.list(), [api]);
  const key = route.params.id;
  const part = seriesPart(key);
  const item = list.data?.parts.find((each) => each.key === key) ?? null;
  const video = item?.video ?? null;
  const next = list.data ? nextPlayable(list.data, key) : null;
  const player = useRef<WebViewHandle>(null);
  const counted = useRef(false);
  const [time, setTime] = useState(0);
  const [length, setLength] = useState<number | null>(null);
  const [playing, setPlaying] = useState(true);
  const [ended, setEnded] = useState(false);
  const total = length ?? video?.durationSeconds ?? 0;

  const command = (body: object): void => {
    player.current?.injectJavaScript(
      `window.lytroPlayer && window.lytroPlayer(${JSON.stringify(body)});true;`,
    );
  };
  const count = (): void => {
    if (counted.current) return;
    counted.current = true;
    void api.watched(key).catch(() => undefined);
  };
  const source = video
    ? { html: playerPage(mediaUrl(video.url, APP_HOST), mediaUrl(video.coverUrl, APP_HOST)) }
    : null;
  const name = part ? part.name[language] : '';
  const frame = source ? (
    <WebView
      ref={player}
      key={`${key}-${String(video?.version ?? 0)}`}
      source={{ ...source, baseUrl: APP_HOST }}
      originWhitelist={['*']}
      javaScriptEnabled
      allowsInlineMediaPlayback
      mediaPlaybackRequiresUserAction={false}
      setSupportMultipleWindows={false}
      onMessage={(event) => {
        const tick = readTick(event.nativeEvent.data);
        if (!tick) return;
        setTime(tick.time);
        if (tick.length > 0) setLength(tick.length);
        setPlaying(tick.playing);
        setEnded(tick.ended);
        if (countsAsWatched(tick.time, tick.length > 0 ? tick.length : total, tick.ended)) count();
      }}
      style={styles.web}
    />
  ) : (
    <View style={styles.center}>
      {list.data || list.error ? (
        <T size={14} color="#ffffff">
          {list.error && !list.data ? tw('loadFailed') : tw('soon')}
        </T>
      ) : (
        <ActivityIndicator color="#ffffff" />
      )}
    </View>
  );
  return (
    <TutorialPlayBody
      key={key}
      part={part ? partNumber(part, language) : ''}
      name={name}
      time={time}
      length={total}
      playing={playing}
      ended={ended}
      frame={frame}
      next={next ? { part: partNumber(next, language), name: next.name[language] } : null}
      onToggle={() => {
        command({ type: 'toggle' });
      }}
      onSeek={(share) => {
        command({ type: 'seek', time: share * total });
      }}
      onAgain={() => {
        setEnded(false);
        command({ type: 'seek', time: 0 });
      }}
      onNext={() => {
        if (!next) return;
        counted.current = false;
        setTime(0);
        setLength(null);
        setEnded(false);
        setPlaying(true);
        navigation.setParams({ id: next.key });
      }}
      onClose={() => {
        navigation.goBack();
      }}
      onShare={() => {
        if (!video) return;
        void Share.share({
          message: `${tw('part', { n: part ? partNumber(part, language) : '' })} · ${name}\n${mediaUrl(video.url, APP_HOST)}`,
        });
      }}
    />
  );
}

const styles = StyleSheet.create({
  page: {
    flex: 1,
    backgroundColor: '#08504b',
    backgroundImage: 'linear-gradient(180deg, #0a5953 0%, #063b37 100%)',
  },
  top: { position: 'absolute', left: 4, right: 4, flexDirection: 'row', alignItems: 'center' },
  frame: {
    position: 'absolute',
    left: 60,
    right: 60,
    height: 420,
    borderRadius: 24,
    overflow: 'hidden',
    backgroundColor: '#000000',
    elevation: 10,
  },
  web: { flex: 1, backgroundColor: '#000000' },
  center: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center' },
  dim: { ...StyleSheet.absoluteFill, backgroundColor: 'rgba(0,0,0,0.65)' },
  bigPlay: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: 'rgba(0,0,0,0.45)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  end: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
    paddingHorizontal: 16,
  },
  again: {
    height: 36,
    borderRadius: 18,
    paddingHorizontal: 14,
    backgroundColor: color.surface,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  next: {
    minHeight: 36,
    borderRadius: 18,
    paddingHorizontal: 14,
    paddingVertical: 6,
    backgroundColor: color.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  foot: { position: 'absolute', left: 20, right: 20 },
  track: {
    height: 4,
    borderRadius: 2,
    backgroundColor: 'rgba(255,255,255,0.3)',
    marginTop: 12,
    overflow: 'hidden',
  },
  fill: { height: 4, borderRadius: 2, backgroundColor: color.accent },
  times: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 4, opacity: 0.9 },
  time: { fontFamily: 'sans-serif' },
});

import { useNavigation } from '@react-navigation/native';
import { useEffect, useRef, useState } from 'react';
import {
  FlatList,
  Image,
  KeyboardAvoidingView,
  Pressable,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as ImagePicker from 'expo-image-picker';
import { putFile, type PickedImage } from '../../../modules/lytro-share/src';
import { API_BASE } from '../../config';
import { chatAlerts } from '../../push/chat-alerts';
import { MARK_PNG } from '../../ui/mark-image';
import { color, font } from '../../ui/theme';
import { failureOf, useHub } from '../hub-context';
import type { ChatMessage, ChatView } from '../model';
import { CHAT_PHOTOS_MAX as PHOTOS_MAX, clock, dayWord, photoRefused } from '../rules';
import { Bar, Icon, IconButton, Note, SkeletonRows, T } from '../ui/kit';
import { hw } from '../words';

const twelve = (hour: number): number => (hour % 12 === 0 ? 12 : hour % 12);

/**
 * C-31: লিট্রোর সাথে চ্যাট, the web's live chat (#456): the hours and whether someone is here, the thread by day, and
 * a message box with photos, as the web takes them (LC-8): up to three from the phone's photo picker, each sent to its
 * signed link before the message. Read again every 15 seconds while open; read marks it read.
 */
/**
 * C-31 (LC-8): up to `max` photos for Lytro chat from Android's photo picker, through expo-image-picker (the app's one
 * picker, the polish), each with its type and size so the chat refuses one it doesn't take before sending anything; the
 * file as picked (no editing), sent as it is by putFile. Cancelled: none.
 */
async function pickPhotos(max: number): Promise<PickedImage[]> {
  const answer = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ['images'],
    allowsMultipleSelection: max > 1,
    selectionLimit: max,
    quality: 1,
  });
  if (answer.canceled) return [];
  return Promise.all(
    answer.assets.map(async (asset) => ({
      uri: asset.uri,
      mime: asset.mimeType ?? 'image/jpeg',
      // The size the picker read, else the file's own (a provider that doesn't say).
      bytes: asset.fileSize ?? (await (await fetch(asset.uri)).blob()).size,
    })),
  );
}

export function ChatScreen(): React.JSX.Element {
  const hub = useHub();
  const navigation = useNavigation();
  const insets = useSafeAreaInsets();
  const [chat, setChat] = useState<ChatView | null>(null);
  const [typed, setTyped] = useState('');
  const [sending, setSending] = useState(false);
  const [photos, setPhotos] = useState<PickedImage[]>([]);
  const [error, setError] = useState<string | null>(null);
  const list = useRef<FlatList<ChatMessage>>(null);

  const { chatSeen } = hub;
  useEffect(() => {
    let live = true;
    const read = (): void => {
      hub.api
        .chat()
        .then((view) => {
          if (!live) return;
          setChat(view);
          if (view.unread > 0) {
            void hub.api
              .chatRead()
              .then(chatSeen)
              .catch(() => undefined);
          }
        })
        .catch((failure: unknown) => {
          if (live) setError(failureOf(failure).text);
        });
    };
    read();
    const every = setInterval(read, 15000);
    // The owner's fixes (item 3): an answer pushed while this screen is open is read at once, with no sound or banner.
    const leave = chatAlerts.enterChat();
    const heard = chatAlerts.listen(read);
    return () => {
      live = false;
      clearInterval(every);
      leave();
      heard();
    };
  }, [hub.api, chatSeen]);

  const canSend = (typed.trim() !== '' || photos.length > 0) && !sending;
  const send = (): void => {
    const body = typed.trim();
    if (!canSend) return;
    setSending(true);
    setError(null);
    const upload = async (): Promise<string[]> => {
      const keys: string[] = [];
      for (const photo of photos) {
        const started = await hub.api.chatPhoto(photo.mime, photo.bytes);
        const status = await putFile(
          photo.uri,
          started.upload.url,
          started.upload.headers,
          photo.bytes,
        );
        if (status < 200 || status >= 300) throw new Error('photo not sent');
        keys.push(started.key);
      }
      return keys;
    };
    upload()
      .then((keys) => hub.api.sendChat(body, keys))
      .then((message) => {
        setTyped('');
        setPhotos([]);
        setChat((view) => (view ? { ...view, messages: [...view.messages, message] } : view));
      })
      .catch((failure: unknown) => {
        setError(failureOf(failure).text);
      })
      .finally(() => {
        setSending(false);
      });
  };
  const addPhotos = (): void => {
    const room = PHOTOS_MAX - photos.length;
    if (room <= 0) {
      setError(hw('chatPhotosMax', { n: PHOTOS_MAX }));
      return;
    }
    void pickPhotos(room).then((picked) => {
      const fine = picked.filter((photo) => !photoRefused(photo));
      const all = [...photos, ...fine];
      setError(
        fine.length < picked.length
          ? hw('chatPhotoRefused')
          : all.length > PHOTOS_MAX
            ? hw('chatPhotosMax', { n: PHOTOS_MAX })
            : null,
      );
      setPhotos(all.slice(0, PHOTOS_MAX));
    });
  };

  const now = new Date();
  const messages = chat?.messages ?? [];
  const hours = chat?.hours;
  return (
    <KeyboardAvoidingView behavior="height" style={[styles.screen, { paddingTop: insets.top }]}>
      <Bar />
      <View style={styles.bar}>
        <IconButton
          icon="back"
          label="back"
          tint={color.onSurface}
          onPress={() => {
            navigation.goBack();
          }}
        />
        {/* The sketch's `mark(18)`: Lytro's L with the tick, white on the brand teal, as the app icon (owner item 1). */}
        <View style={styles.avatar}>
          <Image
            source={{ uri: MARK_PNG }}
            style={styles.avatarMark}
            accessibilityIgnoresInvertColors
          />
        </View>
        <View style={{ flex: 1 }}>
          <T size={17} weight={500} line={1.25}>
            {hw('chatT')}
          </T>
          {hours ? (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
              <View style={[styles.liveDot, !hours.open && { backgroundColor: color.outline }]} />
              <T size={12.5} weight={500} color={hours.open ? '#14521a' : color.onSurfaceVariant}>
                {hw(hours.open ? 'chatOpen' : 'chatClosed', {
                  o: twelve(hours.opensHour),
                  c: twelve(hours.closesHour),
                })}
              </T>
            </View>
          ) : null}
        </View>
      </View>
      {chat === null && error === null ? <SkeletonRows rows={3} /> : null}
      {chat?.enabled === false ? <Note kind="calm">{hw('chatOff')}</Note> : null}
      <FlatList
        ref={list}
        data={messages}
        keyExtractor={(message) => message.id}
        style={{ flex: 1 }}
        contentContainerStyle={{ gap: 8, paddingTop: 14, paddingHorizontal: 14, paddingBottom: 12 }}
        onContentSizeChange={() => list.current?.scrollToEnd({ animated: false })}
        renderItem={({ item, index }) => {
          const before = messages[index - 1];
          const day = dayWord(item.createdAt, now);
          const newDay = before === undefined || dayWord(before.createdAt, now) !== day;
          const mine = item.senderKind === 'owner' || item.senderKind === 'staff';
          return (
            <>
              {newDay ? (
                <View style={styles.dayPill}>
                  <T size={12} color={color.onSurfaceVariant}>
                    {day}
                  </T>
                </View>
              ) : null}
              {item.senderKind === 'system' ? (
                <T size={12.5} color={color.onSurfaceVariant} style={{ textAlign: 'center' }}>
                  {item.body}
                </T>
              ) : (
                <View style={[styles.bubble, mine ? styles.me : styles.them]}>
                  {!mine ? (
                    <T size={12.5} weight={700} color="#0e6b66">
                      {item.senderName ?? hw('chatLytro')}
                    </T>
                  ) : null}
                  {item.photos.map((photo) =>
                    photo.removed ? (
                      <T key={photo.id} size={12.5} color={color.onSurfaceVariant}>
                        {hw('chatPhotoGone')}
                      </T>
                    ) : (
                      <Image
                        key={photo.id}
                        source={{ uri: `${API_BASE}/chat/photos/${photo.id}` }}
                        style={styles.photo}
                      />
                    ),
                  )}
                  {item.body !== '' ? (
                    <T size={14.5} color={mine ? '#06201c' : color.onSurface}>
                      {item.body}
                    </T>
                  ) : null}
                  <T
                    size={11}
                    color={color.onSurfaceVariant}
                    style={{ textAlign: 'right', marginTop: 3 }}
                  >
                    {clock(item.createdAt)}
                  </T>
                </View>
              )}
            </>
          );
        }}
      />
      {error ? (
        <Note kind="err" icon="warn">
          {error}
        </Note>
      ) : null}
      {photos.length > 0 ? (
        <View style={styles.picked}>
          {photos.map((photo) => (
            <View key={photo.uri}>
              <Image source={{ uri: photo.uri }} style={styles.pickedPhoto} />
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={hw('chatPhotoRemove')}
                hitSlop={8}
                onPress={() => {
                  setPhotos(photos.filter((each) => each.uri !== photo.uri));
                }}
                style={styles.unpick}
              >
                <Icon name="close" size={14} color="#fff" />
              </Pressable>
            </View>
          ))}
        </View>
      ) : null}
      <View style={[styles.compose, { paddingBottom: 8 + Math.max(insets.bottom, 20) }]}>
        <IconButton
          icon="camera"
          label={hw('chatPhoto')}
          size={20}
          style={{ width: 44, height: 44 }}
          onPress={addPhotos}
        />
        <View style={styles.input}>
          <TextInput
            value={typed}
            onChangeText={setTyped}
            placeholder={hw('chatPh')}
            placeholderTextColor={color.onSurfaceVariant}
            multiline
            maxLength={2000}
            style={styles.inputText}
          />
        </View>
        {/* Owner item 2: the brand teal is the button's own box, never the pressable's: a borderless ripple took
            the pressable's background on Android and left a white arrow on white. Nothing to send: the same, muted. */}
        <View style={[styles.send, canSend ? null : styles.sendOff]}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={hw('chatSend')}
            accessibilityState={{ disabled: !canSend }}
            disabled={!canSend}
            onPress={send}
            android_ripple={{ color: 'rgba(255,255,255,0.28)' }}
            style={styles.sendTap}
          >
            <Icon name="send" size={20} color={color.onPrimary} />
          </Pressable>
        </View>
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#eef3f2' },
  bar: {
    height: 64,
    flexDirection: 'row',
    alignItems: 'center',
    paddingLeft: 4,
    paddingRight: 8,
    backgroundColor: color.surface,
  },
  avatar: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: color.brand,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 10,
  },
  avatarMark: { width: 18, height: 18 },
  liveDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: '#2e8b57' },
  dayPill: {
    alignSelf: 'center',
    backgroundColor: '#fff',
    borderRadius: 10,
    paddingVertical: 2,
    paddingHorizontal: 10,
  },
  bubble: { maxWidth: '76%', paddingVertical: 9, paddingHorizontal: 13, borderRadius: 18 },
  me: { alignSelf: 'flex-end', backgroundColor: '#cde8e3', borderBottomRightRadius: 6 },
  them: {
    alignSelf: 'flex-start',
    backgroundColor: '#fff',
    borderBottomLeftRadius: 6,
    elevation: 1,
  },
  photo: { width: 200, height: 120, borderRadius: 12, marginVertical: 4 },
  compose: {
    flexDirection: 'row',
    gap: 8,
    alignItems: 'center',
    paddingTop: 8,
    paddingHorizontal: 10,
    backgroundColor: color.surface,
  },
  input: {
    flex: 1,
    minHeight: 46,
    borderRadius: 23,
    backgroundColor: color.surfaceContainer,
    justifyContent: 'center',
    paddingHorizontal: 16,
  },
  inputText: {
    fontFamily: font.regular,
    fontSize: 14.5,
    color: color.onSurface,
    paddingVertical: 8,
    maxHeight: 120,
  },
  send: {
    width: 46,
    height: 46,
    borderRadius: 23,
    overflow: 'hidden',
    backgroundColor: color.brand,
  },
  sendOff: { opacity: 0.45 },
  sendTap: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  picked: {
    flexDirection: 'row',
    gap: 8,
    paddingTop: 8,
    paddingHorizontal: 14,
    backgroundColor: color.surface,
  },
  pickedPhoto: { width: 64, height: 64, borderRadius: 12, backgroundColor: color.surfaceContainer },
  unpick: {
    position: 'absolute',
    top: 4,
    right: 4,
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: 'rgba(0,0,0,0.55)',
    alignItems: 'center',
    justifyContent: 'center',
  },
});

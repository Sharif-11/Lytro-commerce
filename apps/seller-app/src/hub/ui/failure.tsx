import { Linking, Pressable, StyleSheet, View } from 'react-native';
import { copyText } from '../../../modules/lytro-share/src';
import { color } from '../../ui/theme';
import { useHub, type Failure } from '../hub-context';
import { whatsappLink } from '../rules';
import { shopLink } from '../screens/help-sheet';
import { hw } from '../words';
import { Btn, Icon, T } from './kit';

/**
 * C-99, C-100: the error ID's two buttons. কপি puts it on the clipboard; WhatsApp opens Lytro support's chat with the
 * shop's link and the ID written in (the web's `msgId`), the number read from the chat's settings when tapped.
 */
export function useErrorId(): { copy: (id: string) => void; whatsapp: (id: string) => void } {
  const hub = useHub();
  return {
    copy: (id) => {
      if (copyText(id)) hub.toast(hw('idCopied'));
    },
    whatsapp: (id) => {
      hub.api
        .chat()
        .then((chat) => {
          if (!chat.whatsapp) {
            hub.toast(hw('somethingWrong'));
            return;
          }
          const text = hw('msgId', { s: shopLink(hub.slug), id });
          void Linking.openURL(whatsappLink(chat.whatsapp, text));
        })
        .catch(() => {
          hub.toast(hw('offlineTap'));
        });
    },
  };
}

/**
 * C-100: a save that failed inside a sheet. The server's sentence after "সেভ হয়নি।", and when the server gave one, its
 * error ID with কপি and WhatsApp.
 */
export function ErrorNote(props: {
  failure: Failure | null;
  saving?: boolean;
}): React.JSX.Element | null {
  const ids = useErrorId();
  const failure = props.failure;
  if (!failure) return null;
  const id = failure.requestId;
  const text =
    failure.offline || props.saving === false
      ? failure.text
      : `${hw('saveFailed')} ${failure.text}`;
  return (
    <View style={styles.note}>
      <T size={13.5} color="#410002" line={1.5}>
        {text}
      </T>
      {id ? (
        <View style={styles.idRow}>
          <T size={13} weight={600} color="#410002" style={{ flex: 1 }} lines={1}>
            {`${hw('errId')} ${id}`}
          </T>
          <Pressable
            hitSlop={8}
            onPress={() => {
              ids.copy(id);
            }}
          >
            <T size={13.5} weight={700} color="#410002" style={styles.underline}>
              {hw('copy')}
            </T>
          </Pressable>
          <Pressable
            hitSlop={8}
            onPress={() => {
              ids.whatsapp(id);
            }}
          >
            <T size={13.5} weight={700} color="#410002" style={styles.underline}>
              {hw('whatsapp')}
            </T>
          </Pressable>
        </View>
      ) : null}
    </View>
  );
}

/**
 * C-99: a page that didn't load. What didn't load, the server's sentence, আবার ট্রাই করুন; and with an error ID, the box
 * to copy it or send it on WhatsApp.
 */
export function LoadFailed(props: {
  title: string;
  failure: Failure;
  onRetry: () => void;
}): React.JSX.Element {
  const ids = useErrorId();
  const id = props.failure.requestId;
  return (
    <View style={styles.card}>
      <View style={{ alignItems: 'center' }}>
        <Icon name="warn" size={32} color={color.error} />
      </View>
      <T size={17} weight={700} style={{ textAlign: 'center', marginTop: 8 }}>
        {props.title}
      </T>
      <T size={14} color={color.onSurfaceVariant} style={{ textAlign: 'center', marginTop: 4 }}>
        {props.failure.text}
      </T>
      <View style={{ alignItems: 'center', marginTop: 12 }}>
        <Btn tone="outline" icon="refresh" label={hw('tryAgain')} onPress={props.onRetry} />
      </View>
      {id ? (
        <View style={styles.idBox}>
          <T size={12.5} color={color.onSurfaceVariant}>
            {hw('errId')}
          </T>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <T size={14} weight={600} style={{ flex: 1 }} lines={1}>
              {id}
            </T>
            <Pressable
              hitSlop={8}
              style={styles.copy}
              onPress={() => {
                ids.copy(id);
              }}
            >
              <Icon name="copy" size={16} color={color.primary} />
              <T size={14} weight={600} color={color.primary}>
                {hw('copy')}
              </T>
            </Pressable>
          </View>
          <T size={12.5} color={color.onSurfaceVariant} line={1.45} style={{ marginTop: 6 }}>
            {hw('errAgain')}
          </T>
          <Pressable
            accessibilityRole="button"
            onPress={() => {
              ids.whatsapp(id);
            }}
            style={styles.wa}
          >
            <Icon name="whatsapp" size={16} color="#fff" />
            <T size={13.5} weight={600} color="#fff">
              {hw('sendWa')}
            </T>
          </Pressable>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  note: {
    marginHorizontal: 16,
    marginBottom: 12,
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 12,
    backgroundColor: '#ffdad6',
  },
  idRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 6 },
  underline: { textDecorationLine: 'underline' },
  card: {
    marginVertical: 6,
    marginHorizontal: 16,
    padding: 16,
    borderRadius: 16,
    backgroundColor: color.surfaceLowest,
  },
  idBox: {
    marginTop: 14,
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 12,
    backgroundColor: color.surfaceLow,
  },
  copy: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingVertical: 8,
    paddingHorizontal: 10,
  },
  wa: {
    marginTop: 8,
    height: 36,
    borderRadius: 18,
    paddingHorizontal: 14,
    backgroundColor: '#25D366',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    alignSelf: 'flex-start',
  },
});

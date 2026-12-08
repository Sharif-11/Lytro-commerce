import { Linking, Pressable, StyleSheet, View } from 'react-native';
import { color } from '../../ui/theme';
import { useHub } from '../hub-context';
import type { ChatView } from '../model';
import { whatsappLink } from '../rules';
import { Icon, Note, Sheet, T } from '../ui/kit';
import { hw } from '../words';

/** "সকাল 9টা" and "রাত 10টা" take the 12-hour clock. */
const twelve = (hour: number): number => (hour % 12 === 0 ? 12 : hour % 12);

/** The shop's own address, as a seller says it to Lytro (megh-fashion.lytro.app). */
export const shopLink = (slug: string): string => `${slug}.lytro.app`;

/**
 * C-102, Lytro সাপোর্ট: the hours and whether it is open now, WhatsApp with the shop's link written in, and a call.
 * Opened from Home's chat button while live chat is off, and from a failed save's WhatsApp.
 */
export function HelpSheet(props: {
  open: boolean;
  onClose: () => void;
  chat: ChatView | null;
}): React.JSX.Element {
  const hub = useHub();
  const support = props.chat?.whatsapp ?? null;
  const hours = props.chat?.hours ?? null;
  const hello = hw('helpHello', { l: shopLink(hub.slug) });
  return (
    <Sheet open={props.open} onClose={props.onClose} title={hw('helpT')} sub={hw('helpD')}>
      {hours ? (
        <Note kind="ok" icon="clock">
          {hw('helpHours', { o: twelve(hours.opensHour), c: twelve(hours.closesHour) })}
          <T size={13.5} weight={700} color="#14521a">
            {hours.open ? hw('helpOpen') : hw('helpClosed')}
          </T>
        </Note>
      ) : null}
      {support ? (
        <>
          <Row
            lead={<Icon name="whatsapp" size={22} color="#25D366" />}
            bg="#dcf7e6"
            title={hw('helpWa')}
            sub={hw('helpWaD')}
            onPress={() => {
              void Linking.openURL(whatsappLink(support, hello));
            }}
          />
          <Row
            lead={<Icon name="call" size={20} color="#043b36" />}
            bg="#d3f2ee"
            title={hw('helpCall')}
            sub={support}
            onPress={() => {
              void Linking.openURL(`tel:${support}`);
            }}
          />
          <T size={12.5} color={color.onSurfaceVariant} style={styles.starts}>
            {hw('helpStarts')}
          </T>
          <View style={styles.bubble}>
            <T size={14}>{hello}</T>
          </View>
        </>
      ) : (
        <Note kind="calm">{hw('chatOff')}</Note>
      )}
    </Sheet>
  );
}

function Row(props: {
  lead: React.ReactNode;
  bg: string;
  title: string;
  sub: string;
  onPress: () => void;
}): React.JSX.Element {
  return (
    <Pressable accessibilityRole="button" onPress={props.onPress} style={styles.row}>
      <View style={[styles.lead, { backgroundColor: props.bg }]}>{props.lead}</View>
      <View style={{ flex: 1 }}>
        <T size={15.5} weight={500} line={1.35}>
          {props.title}
        </T>
        <T size={13} color={color.onSurfaceVariant} line={1.4}>
          {props.sub}
        </T>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingVertical: 10,
    paddingHorizontal: 20,
  },
  lead: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  starts: { paddingTop: 6, paddingHorizontal: 22, paddingBottom: 4 },
  bubble: {
    marginHorizontal: 20,
    maxWidth: '82%',
    backgroundColor: '#dcf8c6',
    borderTopLeftRadius: 14,
    borderTopRightRadius: 14,
    borderBottomRightRadius: 14,
    borderBottomLeftRadius: 4,
    paddingVertical: 9,
    paddingHorizontal: 12,
  },
});

import {
  useNavigation,
  useRoute,
  type NavigationProp,
  type RouteProp,
} from '@react-navigation/native';
import { Linking, ScrollView, StyleSheet, View } from 'react-native';
import { color } from '../../ui/theme';
import { failureOf, useHub, useLoad, type RootParams } from '../hub-context';
import { allows, taka, whatsappLink } from '../rules';
import { AppBar, Btn, Note, SkeletonRows, T, Thumb } from '../ui/kit';
import { hw, hwOf } from '../words';

/**
 * G-25 (#477, MO-4): one incomplete order: what they wanted, who they are, where they stopped and came from. Call,
 * WhatsApp with the web's greeting, make the order (G-26, New order filled from it) or dismiss it.
 */
export function IncompleteScreen(): React.JSX.Element {
  const hub = useHub();
  const navigation = useNavigation<NavigationProp<RootParams>>();
  const route = useRoute<RouteProp<RootParams, 'Incomplete'>>();
  const loaded = useLoad(() => hub.api.incompleteOne(route.params.id), [route.params.id]);
  const item = loaded.data;
  const may = allows(hub.viewer, 'orders:manage');
  const first = item?.lines[0];
  return (
    <View style={styles.screen}>
      <AppBar
        title={hw('incOne')}
        onBack={() => {
          navigation.goBack();
        }}
      />
      {!item ? (
        loaded.error ? (
          <Note kind="err" icon="warn">
            {failureOf(loaded.error).text}
          </Note>
        ) : (
          <SkeletonRows rows={2} />
        )
      ) : (
        <ScrollView contentContainerStyle={{ paddingBottom: 32 }}>
          <View style={styles.card}>
            {item.lines.map((line) => (
              <View key={line.variantId} style={styles.line}>
                <Thumb uri={line.image} size={64} radius={12} />
                <View style={{ flex: 1 }}>
                  <T size={15} weight={600}>
                    {[line.productName, line.label].filter((part) => part !== '').join(' · ')}
                  </T>
                  <T size={13} color={color.onSurfaceVariant}>
                    {`${taka(line.price)}${line.quantity > 1 ? ` × ${String(line.quantity)}` : ''} · ${hw('incBeforeDelivery')}`}
                  </T>
                </View>
              </View>
            ))}
          </View>
          <View style={{ paddingHorizontal: 20 }}>
            <Row k={hw('name')} v={item.name ?? hw('incNoName')} />
            <Row k={hw('incPhone')} v={item.phone} />
            {item.delivery ? (
              <Row k={hw('incDelivery')} v={hwOf('incZone_', item.delivery)} />
            ) : null}
            {item.address ? <Row k={hw('address')} v={item.address} /> : null}
            <Row k={hw('incStopped')} v={hwOf('incStop_', item.stoppedAt)} />
            <Row
              k={hw('incFrom')}
              v={`${item.channel.charAt(0).toUpperCase()}${item.channel.slice(1)} · ${hwOf('incPage_', item.pageKind)}`}
            />
          </View>
          <View style={styles.buttons}>
            <Btn
              icon="call"
              label={hw('call')}
              onPress={() => {
                void Linking.openURL(`tel:${item.phone}`);
              }}
            />
            <Btn
              tone="outline"
              icon="whatsapp"
              label="WhatsApp"
              onPress={() => {
                const text = hw('incGreeting', {
                  shop: hub.me?.tenant?.shopName ?? '',
                  product: first?.productName ?? '',
                });
                void Linking.openURL(whatsappLink(item.phone, text));
              }}
            />
            {may ? (
              <>
                <Btn
                  tone="outline"
                  icon="add"
                  label={hw('incMake')}
                  onPress={() => {
                    navigation.navigate('NewOrder', { incompleteId: item.id, at: Date.now() });
                  }}
                />
                <Btn
                  tone="text"
                  label={hw('incDismiss')}
                  onPress={() => {
                    void hub.api
                      .dismissIncomplete(item.id)
                      .then(() => {
                        hub.toast(hw('incDismissed'));
                        hub.reloadHome();
                        navigation.goBack();
                      })
                      .catch((failure: unknown) => {
                        hub.toast(failureOf(failure).text);
                      });
                  }}
                />
              </>
            ) : null}
          </View>
          <T
            size={12.5}
            color={color.onSurfaceVariant}
            style={{ paddingVertical: 10, paddingHorizontal: 20 }}
          >
            {hw('incSelfGone')}
          </T>
        </ScrollView>
      )}
    </View>
  );
}

function Row(props: { k: string; v: string }): React.JSX.Element {
  return (
    <View style={styles.row}>
      <T size={13.5} color={color.onSurfaceVariant} style={{ width: 120 }}>
        {props.k}
      </T>
      <T size={14} weight={500} style={{ flex: 1 }}>
        {props.v}
      </T>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: color.surface },
  card: {
    marginHorizontal: 16,
    marginBottom: 12,
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderRadius: 16,
    backgroundColor: color.surfaceLowest,
    gap: 10,
  },
  line: { flexDirection: 'row', gap: 12 },
  row: {
    flexDirection: 'row',
    gap: 12,
    paddingVertical: 7,
    borderBottomWidth: 1,
    borderBottomColor: color.surfaceContainer,
  },
  buttons: { paddingTop: 14, paddingHorizontal: 16, gap: 10 },
});

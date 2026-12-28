import { useRoute, type RouteProp } from '@react-navigation/native';
import { useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { credits } from '../billing/rules';
import { MenuPage } from '../billing/ui';
import { failureOf, useHub, useLoad, type RootParams } from '../hub/hub-context';
import { Dialog, DialogText } from '../hub/ui/dialog';
import { Btn, Note, T, Thumb } from '../hub/ui/kit';
import { color } from '../ui/theme';
import type { BiggestFile } from './model';
import { OverQuotaApi } from './over-quota-api';
import { fileLabel, locative, megabytesOf, type FilesExtra } from './rules';
import { ow } from './words';

/**
 * OVER-QUOTA-ORDERS-DESIGN OQ-D9 ("বড় ফাইলগুলো", the sketch's OQ-F1, OQ-F2; the web's `oq-files`): the shop's files, the
 * biggest first, each with what it shows on, its MB and মুছুন, so a few videos lower the MB past a plan most; the banner
 * says what that extra costs a month. Opened from the plans screen's "বড় ফাইলগুলো দেখুন" (OQ-D1), which names the plan
 * the extra is counted against. Deleting asks first.
 */
export function FilesScreen(): React.JSX.Element {
  const hub = useHub();
  const route = useRoute<RouteProp<RootParams, 'Files'>>();
  const api = useMemo(() => new OverQuotaApi(hub.client), [hub.client]);
  const files = useLoad(() => api.biggest(), []);
  const storage = useLoad(() => hub.catalogue.storage().catch(() => null), []);
  const [deleting, setDeleting] = useState<BiggestFile | null>(null);
  const [busy, setBusy] = useState(false);
  return (
    <FilesBody
      extra={route.params?.extra ?? null}
      usedBytes={storage.data?.usedBytes ?? null}
      files={files.data ?? []}
      deleting={deleting}
      busy={busy}
      onDelete={setDeleting}
      onKeep={() => {
        setDeleting(null);
      }}
      onConfirm={() => {
        if (!deleting) return;
        setBusy(true);
        api
          .deleteFile(deleting.id)
          .then(() => {
            setDeleting(null);
            files.reload();
            storage.reload();
          })
          .catch((error: unknown) => {
            hub.toast(failureOf(error).text);
          })
          .finally(() => {
            setBusy(false);
          });
      }}
    />
  );
}

export function FilesBody(props: {
  extra: FilesExtra | null;
  usedBytes: number | null;
  files: readonly BiggestFile[];
  deleting: BiggestFile | null;
  busy: boolean;
  onDelete: (file: BiggestFile) => void;
  onKeep: () => void;
  onConfirm: () => void;
}): React.JSX.Element {
  const extra = props.extra;
  const used =
    props.usedBytes === null
      ? null
      : Math.ceil(props.usedBytes / (1024 * 1024)).toLocaleString('en-US');
  return (
    <>
      <MenuPage title={ow('fTitle')}>
        {extra ? (
          <Note kind="blue">
            {ow('fBanner', {
              in: locative(extra.planName),
              mb: extra.extraMb.toLocaleString('en-US'),
              credits: credits((extra.monthly / 100).toFixed(2)),
            })}
          </Note>
        ) : null}
        {used !== null ? (
          <T size={13} color={color.onSurfaceVariant} style={styles.head}>
            {extra && extra.limitMb !== null
              ? ow('fUsed', {
                  used,
                  in: locative(extra.planName),
                  limit: extra.limitMb.toLocaleString('en-US'),
                })
              : ow('fUsedAlone', { used })}
          </T>
        ) : null}
        {props.files.map((file) => (
          <View key={file.id} style={styles.row}>
            <Thumb uri={file.urls?.thumbnail} size={44} radius={10} />
            <View style={styles.tx}>
              <T size={15} weight={500} line={1.35} lines={1}>
                {fileLabel(file)}
              </T>
              <T size={13} color={color.onSurfaceVariant} line={1.4}>
                {ow('fMb', { mb: megabytesOf(file.bytes) })}
              </T>
            </View>
            <Btn
              tone="outline"
              small
              icon="delete"
              label={ow('fDelete')}
              onPress={() => {
                props.onDelete(file);
              }}
            />
          </View>
        ))}
      </MenuPage>
      <Dialog
        open={props.deleting !== null}
        onClose={props.onKeep}
        title={ow('fAsk')}
        buttons={
          <>
            <Btn
              tone="danger"
              label={ow('fDelete')}
              busy={props.busy}
              onPress={props.onConfirm}
              style={styles.wide}
            />
            <Btn tone="text" label={ow('fKeep')} onPress={props.onKeep} style={styles.wide} />
          </>
        }
      >
        <DialogText>
          {ow('fAskBody', { mb: props.deleting ? megabytesOf(props.deleting.bytes) : '' })}
        </DialogText>
      </Dialog>
    </>
  );
}

const styles = StyleSheet.create({
  head: { paddingHorizontal: 20, paddingBottom: 6 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 20,
    paddingVertical: 10,
    minHeight: 56,
  },
  tx: { flex: 1, minWidth: 0 },
  wide: { alignSelf: 'stretch' },
});

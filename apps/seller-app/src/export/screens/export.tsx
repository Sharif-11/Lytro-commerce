import { useFocusEffect } from '@react-navigation/native';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { WebView } from '../../web/webview';
import { API_BASE } from '../../config';
import { failureOf, useHub, type Failure } from '../../hub/hub-context';
import { ErrorNote, LoadFailed } from '../../hub/ui/failure';
import { Btn, SkeletonRows, T } from '../../hub/ui/kit';
import { LeadTile, Page, Tag } from '../../settings/kit';
import { color } from '../../ui/theme';
import { ExportApi } from '../export-api';
import type { DataExport } from '../model';
import { downloadUrl, exportLine, PREPARING_POLL_MS, preparing, requestedLine } from '../rules';
import { xw } from '../words';

/** The dashboard's shop header (@lytronix/shared-types SHOP_HEADER): the download names the shop it is for. */
const SHOP_HEADER = 'x-lytro-shop';
/** Long enough for Android's downloader to take the file over before the hidden page goes. */
const HAND_OVER_MS = 20_000;

/**
 * F-33, the data export (the web's settings/export, LIF-16): the owner asks for an export of invoices, activity,
 * products and stock as CSV and JSON, made in a few minutes; each request with its state -- being made (read again
 * every 30 seconds), ready to download for 24 hours, or failed with a way to ask again. The owner's alone.
 *
 * The file: the web fetches it with the session and saves it from the browser. The app has no file saver of its own,
 * so a ready export opens its download route in a hidden web view, which hands the file to Android's downloader (with
 * the session's cookie): it lands in Downloads and the notification opens it.
 */
export function ExportScreen(): React.JSX.Element {
  const hub = useHub();
  const api = useMemo(() => new ExportApi(hub.client), [hub.client]);
  const owner = hub.viewer.isOwner;
  const [exports, setExports] = useState<DataExport[] | null>(null);
  const [failure, setFailure] = useState<Failure | null>(null);
  const [requesting, setRequesting] = useState(false);
  const [requestFailure, setRequestFailure] = useState<Failure | null>(null);
  const [download, setDownload] = useState<{ url: string; at: number } | null>(null);

  const load = useCallback(() => {
    if (!owner) return;
    api
      .list()
      .then((answer) => {
        setExports(answer);
        setFailure(null);
      })
      .catch((error: unknown) => {
        setFailure(failureOf(error));
      });
  }, [api, owner]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  const waiting = preparing(exports);
  useEffect(() => {
    if (!waiting) return undefined;
    const again = setInterval(load, PREPARING_POLL_MS);
    return () => {
      clearInterval(again);
    };
  }, [waiting, load]);

  useEffect(() => {
    if (!download) return undefined;
    const gone = setTimeout(() => {
      setDownload(null);
    }, HAND_OVER_MS);
    return () => {
      clearTimeout(gone);
    };
  }, [download]);

  const ask = (): void => {
    setRequesting(true);
    setRequestFailure(null);
    api
      .request()
      .then(load)
      .catch((error: unknown) => {
        setRequestFailure(failureOf(error));
      })
      .finally(() => {
        setRequesting(false);
      });
  };

  return (
    <ExportBody
      exports={exports}
      owner={owner}
      failure={failure}
      requestFailure={requestFailure}
      requesting={requesting}
      onRetry={load}
      onRequest={ask}
      onDownload={(each) => {
        setDownload({ url: downloadUrl(API_BASE, each.id, hub.slug), at: Date.now() });
      }}
      hidden={
        download ? (
          <WebView
            key={download.at}
            source={{ uri: download.url, headers: { [SHOP_HEADER]: hub.slug } }}
            style={styles.hidden}
            downloadingMessage={xw('downloading')}
            lackPermissionToDownloadMessage={xw('noPermission')}
          />
        ) : null
      }
    />
  );
}

/** F-33 as built, from what the screen holds (the preview build draws it with sample requests). */
export function ExportBody(props: {
  exports: readonly DataExport[] | null;
  owner: boolean;
  failure: Failure | null;
  requestFailure: Failure | null;
  requesting: boolean;
  onRetry: () => void;
  onRequest: () => void;
  onDownload: (each: DataExport) => void;
  hidden?: React.ReactNode;
}): React.JSX.Element {
  return (
    <Page
      title={xw('title')}
      foot={
        props.owner ? (
          <Btn
            icon="download"
            label={xw('request')}
            busy={props.requesting}
            onPress={props.onRequest}
            style={{ flex: 1 }}
          />
        ) : undefined
      }
      over={props.hidden}
    >
      <View style={styles.lead}>
        <T size={13.5} color={color.onSurfaceVariant}>
          {xw('lead')}
        </T>
      </View>
      <ErrorNote failure={props.requestFailure} />
      {props.owner && props.failure && !props.exports ? (
        <LoadFailed title={xw('loadFailed')} failure={props.failure} onRetry={props.onRetry} />
      ) : null}
      {props.owner && !props.exports && !props.failure ? <SkeletonRows rows={2} /> : null}
      {props.exports && props.exports.length === 0 ? (
        <View style={styles.quiet}>
          <T size={14} color={color.onSurfaceVariant}>
            {xw('empty')}
          </T>
        </View>
      ) : null}
      {props.exports?.map((each) => (
        <ExportRow
          key={each.id}
          each={each}
          requesting={props.requesting}
          onDownload={() => {
            props.onDownload(each);
          }}
          onRequest={props.onRequest}
        />
      ))}
      <View style={styles.quiet}>
        <T size={13.5} color={color.onSurfaceVariant}>
          {xw('ownerOnly')}
        </T>
      </View>
    </Page>
  );
}

/** Each state's tile: ready to download, failed, or being made (the web's TILES). */
const TILES = {
  ready: { icon: 'download', bg: '#dcf2dc', fg: '#14521a' },
  failed: { icon: 'warn', bg: '#ffdad6', fg: '#7a1a12' },
  pending: { icon: 'clock', bg: color.surfaceLow, fg: color.onSurfaceVariant },
} as const;

/** One request: when it was asked, CSV + JSON with its size and 24 hours, and ডাউনলোড, ask again or তৈরি হচ্ছে. */
function ExportRow(props: {
  each: DataExport;
  requesting: boolean;
  onDownload: () => void;
  onRequest: () => void;
}): React.JSX.Element {
  const tile = TILES[props.each.status];
  return (
    <View style={styles.row}>
      <LeadTile icon={tile.icon} bg={tile.bg} fg={tile.fg} />
      <View style={{ flex: 1, minWidth: 0 }}>
        <T size={15} weight={500} line={1.35} lines={1}>
          {requestedLine(props.each)}
        </T>
        <T size={13} color={color.onSurfaceVariant} line={1.4} lines={2}>
          {exportLine(props.each)}
        </T>
      </View>
      {props.each.status === 'ready' ? (
        <Btn small tone="filled" label={xw('ready')} onPress={props.onDownload} />
      ) : props.each.status === 'failed' ? (
        <Btn
          small
          tone="outline"
          label={xw('failed')}
          busy={props.requesting}
          onPress={props.onRequest}
        />
      ) : (
        <Tag label={xw('pending')} bg="#e8efed" fg="#3a4644" />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  lead: { paddingHorizontal: 20, paddingBottom: 8 },
  quiet: { paddingHorizontal: 20, paddingVertical: 8 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingVertical: 10,
    paddingHorizontal: 16,
    minHeight: 56,
  },
  hidden: { position: 'absolute', width: 1, height: 1, opacity: 0 },
});

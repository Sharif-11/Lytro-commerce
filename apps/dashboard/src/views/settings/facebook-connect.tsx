import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { MetaConnectionView, MetaConnectPageView, MetaStepState } from '@lytronix/validators';
import {
  useDisconnectMeta,
  useFinishMetaConnect,
  useRetryMetaConnect,
  useStartMetaConnect,
} from '@/api/meta';
import { ErrorBanner } from '@/components/error-banner';
import { Icon, type IconName } from '@/components/icon';
import { Banner } from '@/components/ui/banner';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Sheet } from '@/components/ui/sheet';
import { StatusTag } from '@/components/ui/status-tag';
import { formatLongDate } from '@/lib/dates';
import { FacebookImportStartSheet } from '@/views/products/facebook-import';

/** FC-1: Meta's code and state, handed over by /auth/meta in the page's address. */
export interface MetaReturn {
  code: string;
  state: string;
}

const WHAT: readonly [IconName, string, string][] = [
  ['fbPage', 'fcWPage', 'fcWPageD'],
  ['fbPixel', 'fcWPixel', 'fcWPixelD'],
  ['fbServer', 'fcWSrv', 'fcWSrvD'],
  ['fbCatalogue', 'fcWCat', 'fcWCatD'],
];

/**
 * The sketch's `.fc-fbgo`, with the f, for every button that opens Meta's window: Facebook's own pressed-button blue
 * (#166FE5), a shade under the sketch's #1877F2, so white text on it passes contrast (4.7:1; #1877F2 gives 4.2:1).
 */
const FB_BUTTON = 'border-[#166FE5]! bg-[#166FE5]! text-white! gap-2';

/** The last four digits of a Pixel ID, as the replace confirm names it. */
function shortPixel(id: string): string {
  return id.length > 8 ? `${id.slice(0, 4)}…${id.slice(-4)}` : id;
}

/**
 * FACEBOOK-CONNECT-PLAN FC-1 to FC-11 (sketch `fc-meta-start`, `fc-setting-up`, `fc-meta-connected`, `fc-partial`,
 * `fc-expired`, `fc-disconnect`, `fc-replace-pixel`): the top card of Settings › Facebook ও Meta. Before connecting it
 * says what one tap sets up; Meta's window opens in this tab and comes back through /auth/meta; then the four steps
 * show as they finish, and the connected card shows the page, Pixel, server events and catalogue.
 */
export function FacebookConnectCard({
  page,
  returned,
  onReturned,
}: {
  page: MetaConnectPageView;
  returned: MetaReturn | null;
  onReturned: () => void;
}): React.JSX.Element {
  const { t } = useTranslation('menu');
  const start = useStartMetaConnect();
  const finish = useFinishMetaConnect();
  const retry = useRetryMetaConnect();
  const disconnect = useDisconnectMeta();
  const [replacing, setReplacing] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const handed = useRef(false);

  // FC-1: Meta's window came back here; the code is spent once.
  useEffect(() => {
    if (!returned || handed.current) return;
    handed.current = true;
    finish.mutate(returned, { onSettled: onReturned });
  }, [returned, finish, onReturned]);

  function open(): void {
    start.mutate(undefined, {
      onSuccess: ({ url }) => {
        window.location.assign(url);
      },
    });
  }

  const connection = page.connection;
  const error = start.error ?? finish.error ?? retry.error ?? disconnect.error;

  if (finish.isPending) return <SettingUp connection={null} busy />;
  if (connection?.status === 'setting_up') {
    return (
      <>
        {error ? <ErrorBanner error={error} /> : null}
        <SettingUp
          connection={connection}
          busy={retry.isPending}
          onRetry={() => {
            retry.mutate();
          }}
        />
      </>
    );
  }
  if (connection && (connection.status === 'active' || connection.status === 'ended')) {
    const ended = connection.status === 'ended';
    return (
      <>
        {ended ? (
          <Banner
            tone="bad"
            action={
              <button type="button" className="font-semibold underline" onClick={open}>
                {t('fcAgain')}
              </button>
            }
          >
            <b>{t('fcEndedH')}</b> {t('fcEndedP')}
          </Banner>
        ) : null}
        {error ? <ErrorBanner error={error} /> : null}
        <Connected
          connection={connection}
          onAgain={open}
          busy={start.isPending}
          onLeave={() => {
            setLeaving(true);
          }}
        />
        <Sheet
          open={leaving}
          title={t('fcLeaveTitle')}
          onClose={() => {
            setLeaving(false);
          }}
          footer={
            <Button
              tone="danger"
              wide
              busy={disconnect.isPending}
              onClick={() => {
                disconnect.mutate(undefined, {
                  onSuccess: () => {
                    setLeaving(false);
                  },
                });
              }}
            >
              {t('fcLeave')}
            </Button>
          }
        >
          <p className="font-semibold">{t('fcLeaveKeep')}</p>
          <ul className="mb-3 list-disc pl-5 text-[15px]">
            <li>{t('fcLeaveKeep1')}</li>
            <li>{t('fcLeaveKeep2')}</li>
          </ul>
          <p className="font-semibold">{t('fcLeaveStop')}</p>
          <ul className="list-disc pl-5 text-[15px]">
            <li>{t('fcLeaveStop1')}</li>
          </ul>
        </Sheet>
      </>
    );
  }
  return (
    <>
      {error ? <ErrorBanner error={error} /> : null}
      <Card className="flex flex-col gap-4">
        <div className="flex items-start gap-3">
          <FacebookMark />
          <div className="flex flex-col gap-1">
            <h2 className="text-[19px] font-semibold">{t('fcTitle')}</h2>
            <p className="text-[15px] text-fg-muted">{t('fcLead')}</p>
          </div>
        </div>
        <ul className="flex flex-col gap-3">
          {WHAT.map(([icon, head, detail]) => (
            <li key={head} className="flex items-start gap-3">
              <span className="flex size-[34px] flex-none items-center justify-center rounded-[10px] bg-neutral-50">
                <Icon name={icon} size={18} />
              </span>
              <span className="flex flex-col">
                <b className="text-[15px]">{t(head)}</b>
                <span className="text-[14px] text-fg-muted">{t(detail)}</span>
              </span>
            </li>
          ))}
        </ul>
        <Button
          wide
          className={FB_BUTTON}
          busy={start.isPending}
          onClick={() => {
            if (page.manualPixelId) setReplacing(true);
            else open();
          }}
        >
          <FacebookF />
          {t('fcGo')}
        </Button>
        <p className="flex items-start gap-1.5 text-[13px] text-fg-muted">
          <Icon name="lock" />
          <span>{t('fcNever')}</span>
        </p>
      </Card>
      <Sheet
        open={replacing}
        title={t('fcReplaceTitle')}
        onClose={() => {
          setReplacing(false);
        }}
        footer={
          <Button wide busy={start.isPending} onClick={open}>
            {t('fcReplaceGo')}
          </Button>
        }
      >
        <p className="text-[15px]">
          {t('fcReplaceP', { pixel: shortPixel(page.manualPixelId ?? '') })}
        </p>
      </Sheet>
    </>
  );
}

/** Facebook's f, in the colour of its text. */
function FacebookF({ size = 18 }: { size?: number }): React.JSX.Element {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} fill="currentColor" aria-hidden="true">
      <path d="M13.6 21v-7.2h2.5l.4-3h-2.9V9c0-.9.3-1.5 1.5-1.5h1.5V4.9c-.3 0-1.2-.1-2.2-.1-2.2 0-3.7 1.3-3.7 3.8v2.2H8.2v3h2.5V21z" />
    </svg>
  );
}

/** The sketch's `.fc-fbmark`: the f on Meta's blue, a rounded square. */
function FacebookMark(): React.JSX.Element {
  return (
    <span
      aria-hidden="true"
      className="flex size-12 flex-none items-center justify-center rounded-[14px] bg-[#1877F2] text-white"
    >
      <FacebookF size={26} />
    </span>
  );
}

const STEP_TEXT: Record<'pixel' | 'feed' | 'link' | 'page', string> = {
  pixel: 'fcStepPixel',
  feed: 'fcStepFeed',
  link: 'fcStepLink',
  page: 'fcStepPage',
};

/** FC-5 (sketch `fc-setting-up`, `fc-meta-down`): the four steps, each ticked as it finishes; a failed one retried. */
function SettingUp({
  connection,
  busy,
  onRetry,
}: {
  connection: MetaConnectionView | null;
  busy: boolean;
  onRetry?: () => void;
}): React.JSX.Element {
  const { t } = useTranslation('menu');
  const failed = connection
    ? Object.values(connection.steps).some((state) => state === 'failed')
    : false;
  return (
    <Card className="flex flex-col gap-4">
      <div className="flex items-start gap-3">
        <FacebookMark />
        <div className="flex flex-col gap-1">
          <h2 className="text-[19px] font-semibold">{failed ? t('fcNearly') : t('fcSetting')}</h2>
          <p className="text-[15px] text-fg-muted">{failed ? t('fcNearlyP') : t('fcSettingP')}</p>
        </div>
      </div>
      <ul className="flex flex-col gap-2.5">
        {(['pixel', 'feed', 'link', 'page'] as const).map((step) => {
          const state: MetaStepState = connection ? connection.steps[step] : 'pending';
          return (
            <li key={step} className="flex items-center gap-2.5 text-[15px]">
              <StepMark state={state} />
              <span className={state === 'pending' ? 'text-fg-muted' : ''}>
                {t(STEP_TEXT[step])}
              </span>
            </li>
          );
        })}
      </ul>
      {failed && onRetry ? (
        <Button tone="outline" busy={busy} onClick={onRetry}>
          {t('fcRetry')}
        </Button>
      ) : null}
    </Card>
  );
}

function StepMark({ state }: { state: MetaStepState }): React.JSX.Element {
  if (state === 'done' || state === 'not_allowed') {
    return (
      <span className="flex size-6 items-center justify-center rounded-full bg-success-soft text-success">
        <Icon name="check" />
      </span>
    );
  }
  if (state === 'failed') {
    return (
      <span className="flex size-6 items-center justify-center rounded-full bg-warning-soft text-warning">
        <Icon name="alert" />
      </span>
    );
  }
  return (
    <span
      aria-hidden="true"
      className="size-6 animate-spin rounded-full border-2 border-neutral-300 border-t-primary"
    />
  );
}

/** FC-8, FC-9, FC-10 (sketch `fc-meta-connected`, `fc-partial`, `fc-expired`): the page and what works. */
function Connected({
  connection,
  onAgain,
  busy,
  onLeave,
}: {
  connection: MetaConnectionView;
  onAgain: () => void;
  busy: boolean;
  onLeave: () => void;
}): React.JSX.Element {
  const { t, i18n } = useTranslation('menu');
  const ended = connection.status === 'ended';
  const posts = connection.steps.page === 'done';
  // FACEBOOK-CONNECT-PLAN FC-20: "পেজ থেকে প্রোডাক্ট আনুন" opens the start sheet.
  const [importing, setImporting] = useState(false);
  const initial = (connection.pageName ?? 'f').trim().charAt(0).toUpperCase();
  return (
    <Card className={['flex flex-col gap-4', ended ? 'opacity-80' : ''].join(' ')}>
      <div className="flex items-center gap-3">
        {connection.pagePictureUrl ? (
          <img
            src={connection.pagePictureUrl}
            alt=""
            className="size-12 rounded-full object-cover"
          />
        ) : (
          <span
            aria-hidden="true"
            className="flex size-12 flex-none items-center justify-center rounded-full bg-primary text-[18px] font-bold text-white"
          >
            {initial}
          </span>
        )}
        <span className="flex min-w-0 flex-1 flex-col">
          <b className="truncate text-[16px]">{connection.pageName ?? t('fcPageFallback')}</b>
          <span className="text-[14px] text-fg-muted">
            {connection.connectedAt
              ? t('fcConnectedOn', { date: formatLongDate(connection.connectedAt, i18n.language) })
              : t('fcPageFallback')}
          </span>
        </span>
        {ended ? (
          <StatusTag tone="bad">{t('fcEndedTag')}</StatusTag>
        ) : connection.pageId ? (
          <a
            className="flex items-center gap-1 text-[14px] font-semibold text-primary-text"
            href={`https://www.facebook.com/${connection.pageId}`}
            target="_blank"
            rel="noopener noreferrer"
          >
            {t('fcSeeOnFb')}
            <Icon name="external" />
          </a>
        ) : null}
      </div>
      <ul className="flex flex-col divide-y divide-line rounded-[10px] border border-line">
        <Row
          icon="fbPixel"
          label={t('fcWPixel')}
          value={
            connection.pixelId ? `${connection.pixelId} · ${t('fcPixelGoing')}` : t('fcMissing')
          }
          state={connection.pixelId ? 'ok' : 'warn'}
        />
        <Row
          icon="fbServer"
          label={t('fcWSrv')}
          value={ended ? t('fcSrvStopped') : t('fcSrvGoing')}
          state={ended ? 'off' : connection.pixelId ? 'ok' : 'warn'}
        />
        <Row
          icon="fbCatalogue"
          label={t('fcWCat')}
          value={
            connection.catalogId ? (ended ? t('fcCatKeeps') : t('fcCatHourly')) : t('fcMissing')
          }
          state={connection.catalogId ? 'ok' : 'warn'}
        />
        <Row
          icon="fbPage"
          label={t('fcWPosts')}
          value={ended ? t('fcPostsOff') : posts ? t('fcPostsReady') : t('fcPostsNotAllowed')}
          state={ended ? 'off' : posts ? 'ok' : 'warn'}
        />
      </ul>
      {ended ? (
        <Button wide className={FB_BUTTON} busy={busy} onClick={onAgain}>
          <FacebookF />
          {t('fcAgain')}
        </Button>
      ) : (
        <div className="flex flex-wrap gap-2">
          <Button
            tone={posts ? 'primary' : 'outline'}
            className="gap-2"
            disabled={!posts}
            onClick={() => {
              setImporting(true);
            }}
          >
            <Icon name="fbPage" size={18} />
            {t('fiImport')}
          </Button>
          {!posts ? (
            <Button tone="outline" busy={busy} onClick={onAgain}>
              {t('fcAllow')}
            </Button>
          ) : null}
          <Button tone="ghost" onClick={onLeave}>
            {t('fcLeave')}
          </Button>
        </div>
      )}
      <FacebookImportStartSheet
        open={importing}
        onClose={() => {
          setImporting(false);
        }}
      />
    </Card>
  );
}

/** The sketch's `.fc-r`: an icon, what it is and how it goes, and a tick or a tag. */
function Row({
  icon,
  label,
  value,
  state,
}: {
  icon: IconName;
  label: string;
  value: string;
  state: 'ok' | 'warn' | 'off';
}): React.JSX.Element {
  const { t } = useTranslation('menu');
  return (
    <li className="flex items-center gap-2.5 px-3 py-2.5">
      <span className="flex size-8 flex-none items-center justify-center rounded-[9px] bg-neutral-50">
        <Icon name={icon} size={18} />
      </span>
      <span className="flex min-w-0 flex-1 flex-col">
        <b className="text-[15px]">{label}</b>
        <span className="text-[14px] break-words text-fg-muted">{value}</span>
      </span>
      {state === 'ok' ? (
        <span className="flex size-6 flex-none items-center justify-center rounded-full bg-success-soft text-success">
          <Icon name="check" size={16} />
        </span>
      ) : state === 'warn' ? (
        <StatusTag tone="warn">{t('fcMissingTag')}</StatusTag>
      ) : (
        <StatusTag tone="neutral">{t('fcStoppedTag')}</StatusTag>
      )}
    </li>
  );
}

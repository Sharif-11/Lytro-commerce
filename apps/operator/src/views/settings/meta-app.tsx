import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { errorMessage } from '@lytronix/api-client';
import { Button } from '@lytronix/ui';
import {
  META_CONNECT_VISIBILITIES,
  type MetaConnectVisibility,
  PlatformSettingKey,
} from '@lytronix/validators';
import { useMetaAppCheck } from '@/api/meta';
import { useSettings, useUpdateSetting } from '@/api/settings';
import { ConsoleCard, ConsolePage, PageTitle, SectionTitle } from '@/components/ui/console-page';
import { LoadFailed } from '@/components/ui/load-failed';
import { useToast } from '@/components/ui/use-toast';

const LINE = 'flex flex-col gap-1.5 border-t border-line px-4 py-3';
const INPUT =
  'h-10 w-full rounded-[10px] border border-line bg-field px-3 font-mono text-[14px] outline-none focus:border-primary';
const REASON = 'Facebook connect';

/** A setting that reads back as a number (digits-only jsonb) shown as the digits it holds. */
function text(value: unknown): string {
  return typeof value === 'number' || typeof value === 'string' ? String(value) : '';
}

/**
 * FACEBOOK-CONNECT-PLAN FC-40 (the owner, 2026-12-02; sketch `fcc-settings`): who sees "Facebook কানেক্ট করুন" (off,
 * only the listed shops, every shop -- it starts on the listed shops until Meta's review passes), Lytro's Meta app (its
 * ID and Business Login's configuration ID), whether the secret is on the server, and a check that prints a result code,
 * never the secret.
 */
export function MetaAppSettings(): React.JSX.Element {
  const { t } = useTranslation();
  const settings = useSettings();
  const update = useUpdateSetting();
  const check = useMetaAppCheck();
  const toast = useToast();
  const rows = settings.data ?? [];
  const value = (key: string): unknown => rows.find((row) => row.key === key)?.value;
  const [visibility, setVisibility] = useState<MetaConnectVisibility>('listed');
  const [shops, setShops] = useState<string[]>([]);
  const [adding, setAdding] = useState('');
  const [appId, setAppId] = useState('');
  const [configId, setConfigId] = useState('');

  useEffect(() => {
    if (!settings.data) return;
    const shown = value(PlatformSettingKey.MetaConnectVisibility);
    setVisibility(
      (META_CONNECT_VISIBILITIES as readonly unknown[]).includes(shown)
        ? (shown as MetaConnectVisibility)
        : 'listed',
    );
    const listed = value(PlatformSettingKey.MetaConnectShops);
    setShops(Array.isArray(listed) ? listed.filter((each) => typeof each === 'string') : []);
    setAppId(text(value(PlatformSettingKey.MetaAppId)));
    setConfigId(text(value(PlatformSettingKey.MetaLoginConfigId)));
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the form starts from what the server holds
  }, [settings.data]);

  function save(key: string, next: string | string[]): void {
    update.mutate(
      { key, value: next, reason: REASON },
      {
        onSuccess: () => {
          toast(t('metaApp.saved'));
        },
        onError: (error) => {
          toast(errorMessage(error, t));
        },
      },
    );
  }

  function addShop(): void {
    const link = adding.trim().toLowerCase();
    if (!/^[a-z0-9-]{1,63}$/.test(link) || shops.includes(link)) return;
    const next = [...shops, link];
    setShops(next);
    setAdding('');
    save(PlatformSettingKey.MetaConnectShops, next);
  }

  return (
    <ConsolePage>
      <PageTitle title={t('metaApp.title')} lead={t('metaApp.lead')} />
      {settings.isError ? (
        <LoadFailed
          onRetry={() => {
            void settings.refetch();
          }}
        />
      ) : (
        <>
          <ConsoleCard className="p-0!">
            <div className="px-4 pt-4 pb-2">
              <SectionTitle>{t('metaApp.who')}</SectionTitle>
            </div>
            <label className={LINE}>
              <b className="text-[14px]">{t('metaApp.showTo')}</b>
              <span className="text-[13px] text-fg-muted">{t('metaApp.showToHint')}</span>
              <select
                className={INPUT.replace('font-mono ', '')}
                value={visibility}
                onChange={(event) => {
                  const next = event.target.value as MetaConnectVisibility;
                  setVisibility(next);
                  save(PlatformSettingKey.MetaConnectVisibility, next);
                }}
              >
                <option value="off">{t('metaApp.off')}</option>
                <option value="listed">{t('metaApp.listed')}</option>
                <option value="all">{t('metaApp.all')}</option>
              </select>
            </label>
            <div className={LINE}>
              <b className="text-[14px]">{t('metaApp.shops')}</b>
              <span className="text-[13px] text-fg-muted">{t('metaApp.shopsHint')}</span>
              <div className="flex flex-wrap gap-1.5">
                {shops.map((link) => (
                  <button
                    key={link}
                    type="button"
                    className="rounded-full bg-neutral-100 px-2.5 py-1 font-mono text-[13px]"
                    onClick={() => {
                      const next = shops.filter((each) => each !== link);
                      setShops(next);
                      save(PlatformSettingKey.MetaConnectShops, next);
                    }}
                  >
                    {link} ×
                  </button>
                ))}
              </div>
              <form
                className="flex gap-2"
                onSubmit={(event) => {
                  event.preventDefault();
                  addShop();
                }}
              >
                <input
                  className={INPUT}
                  value={adding}
                  placeholder={t('metaApp.addShop')}
                  onChange={(event) => {
                    setAdding(event.target.value);
                  }}
                />
                <Button type="submit" tone="outline" small fit>
                  {t('metaApp.add')}
                </Button>
              </form>
            </div>
          </ConsoleCard>
          <ConsoleCard className="p-0!">
            <div className="px-4 pt-4 pb-2">
              <SectionTitle>{t('metaApp.app')}</SectionTitle>
            </div>
            {(
              [
                [
                  PlatformSettingKey.MetaAppId,
                  'metaApp.appId',
                  'metaApp.appIdHint',
                  appId,
                  setAppId,
                ],
                [
                  PlatformSettingKey.MetaLoginConfigId,
                  'metaApp.configId',
                  'metaApp.configIdHint',
                  configId,
                  setConfigId,
                ],
              ] as const
            ).map(([key, label, hint, current, set]) => (
              <form
                key={key}
                className={LINE}
                onSubmit={(event) => {
                  event.preventDefault();
                  save(key, current.trim());
                }}
              >
                <b className="text-[14px]">{t(label)}</b>
                <span className="text-[13px] text-fg-muted">{t(hint)}</span>
                <div className="flex gap-2">
                  <input
                    className={INPUT}
                    aria-label={t(label)}
                    value={current}
                    inputMode="numeric"
                    onChange={(event) => {
                      set(event.target.value.replace(/\D/g, ''));
                    }}
                  />
                  <Button type="submit" tone="outline" small fit loading={update.isPending}>
                    {t('metaApp.save')}
                  </Button>
                </div>
              </form>
            ))}
            <div className={LINE}>
              <b className="text-[14px]">{t('metaApp.secret')}</b>
              <span className="text-[13px] text-fg-muted">{t('metaApp.secretHint')}</span>
              <span className="font-mono text-[13px]">META_APP_SECRET · meta.env</span>
            </div>
            <div className={`${LINE} flex-row flex-wrap items-center`}>
              <Button
                type="button"
                tone="ghost"
                small
                fit
                loading={check.isPending}
                onClick={() => {
                  check.mutate();
                }}
              >
                {t('metaApp.check')}
              </Button>
              {check.data ? (
                <span className="text-[14px]">
                  {t(`metaApp.code.${check.data.code}`)} ·{' '}
                  <span className="font-mono text-[13px]">{check.data.code}</span>
                </span>
              ) : null}
            </div>
          </ConsoleCard>
          <ConsoleCard>
            <SectionTitle>{t('metaApp.metaSide')}</SectionTitle>
            <p className="mt-1 text-[14px] text-fg-muted">{t('metaApp.metaSideHint')}</p>
          </ConsoleCard>
        </>
      )}
    </ConsolePage>
  );
}

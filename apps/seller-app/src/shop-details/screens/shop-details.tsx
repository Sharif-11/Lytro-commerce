import { ApiClientError } from '@lytronix/api-client';
import * as ImagePicker from 'expo-image-picker';
import { useEffect, useMemo, useState } from 'react';
import { Image, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { copyText } from '../../../modules/lytro-share/src';
import type { MediaPurpose } from '../../catalogue/model';
import { failureOf, useHub, useLoad } from '../../hub/hub-context';
import { shopLink } from '../../hub/screens/help-sheet';
import { Choice, Icon, Sheet, SkeletonRows, T, Btn } from '../../hub/ui/kit';
import { ErrorNote, LoadFailed } from '../../hub/ui/failure';
import { Field } from '../../hub/ui/field';
import { currentLanguage } from '../../i18n';
import { Group, Page } from '../../settings/kit';
import { color } from '../../ui/theme';
import type { ShopTypePreset } from '../model';
import {
  formOf,
  LOGO_TYPES,
  shopChange,
  whatsappOffer,
  type ShopErrors,
  type ShopForm,
} from '../rules';
import { ShopDetailsApi } from '../shop-details-api';
import { sw } from '../words';

/** The shop's logo is uploaded as the media manager uploads (MediaPurpose.ShopLogo, the server's `shop_logo`). */
const SHOP_LOGO = 'shop_logo' as unknown as MediaPurpose;

const EMPTY: ShopForm = {
  shopName: '',
  phone: '',
  whatsapp: '',
  messenger: '',
  facebookPage: '',
  email: '',
  address: '',
};

/**
 * F-07, the web's Shop details (TENANT-DASHBOARD-DESIGN §7.16, TEN-16, TEN-19, TEN-30, PST-01): the shop's name (its
 * link never changes, tapped to copy), the support phone, WhatsApp -- offered with one tap while there is none
 * ("এই নম্বরেই কি WhatsApp?") --, the address, the Facebook page and Messenger, the email, the logo and what the shop
 * mainly sells. One সেভ করুন for the page.
 */
export function ShopDetailsScreen(): React.JSX.Element {
  const hub = useHub();
  const api = useMemo(() => new ShopDetailsApi(hub.client), [hub.client]);
  const settings = useLoad(() => api.settings(), [api]);
  const presets = useLoad(() => api.presets(), [api]);
  const business = useLoad(() => api.businessType(), [api]);
  const [form, setForm] = useState<ShopForm>(EMPTY);
  const [type, setType] = useState('');
  const [errors, setErrors] = useState<ShopErrors>({});
  const [putAway, setPutAway] = useState(false);
  const [saving, setSaving] = useState(false);
  const [asking, setAsking] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [logoBusy, setLogoBusy] = useState(false);
  const [logoError, setLogoError] = useState<string | null>(null);
  const [picking, setPicking] = useState(false);
  const manage = hub.viewer.isOwner || hub.viewer.permissions.includes('settings:manage');

  useEffect(() => {
    if (settings.data) setForm(formOf(settings.data));
  }, [settings.data]);
  useEffect(() => {
    setType(business.data ?? '');
  }, [business.data]);

  if (!settings.data) {
    return (
      <Page title={sw('title')}>
        {settings.error ? (
          <LoadFailed
            title={sw('loadFailed')}
            failure={failureOf(settings.error)}
            onRetry={settings.reload}
          />
        ) : (
          <SkeletonRows rows={4} />
        )}
      </Page>
    );
  }

  const save = (): void => {
    const made = shopChange(form);
    setErrors(made.errors ?? {});
    if (made.change === null) return;
    setSaving(true);
    setError(null);
    api
      .save(made.change)
      .then(async () => {
        if (type !== '' && type !== business.data) await api.setBusinessType(type);
        hub.toast(sw('saved'));
        settings.reload();
        business.reload();
        void hub.reloadMe();
      })
      .catch((failure: unknown) => {
        setError(failure);
      })
      .finally(() => {
        setSaving(false);
      });
  };

  const offer = whatsappOffer(settings.data, form.whatsapp, putAway, manage);
  const problems = error instanceof ApiClientError ? error.fieldProblems() : {};

  const pickLogo = (): void => {
    void ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.9 }).then(
      (answer) => {
        const asset = answer.canceled ? undefined : answer.assets[0];
        if (!asset) return;
        const mime = asset.mimeType ?? 'image/jpeg';
        if (!LOGO_TYPES.includes(mime)) {
          setLogoError(sw('logoBadType'));
          return;
        }
        setLogoError(null);
        setLogoBusy(true);
        hub.catalogue
          .upload(asset.uri, SHOP_LOGO, undefined, mime)
          .then((media) => api.setLogo(media.id))
          .then(() => {
            hub.toast(sw('logoSaved'));
            void hub.reloadMe();
          })
          .catch(() => {
            setLogoError(sw('logoFailed'));
          })
          .finally(() => {
            setLogoBusy(false);
          });
      },
    );
  };

  return (
    <ShopDetailsBody
      slug={hub.slug}
      form={form}
      onForm={setForm}
      errors={{ ...errors, ...pick(problems) }}
      offer={offer}
      asking={asking}
      onYes={(number) => {
        setAsking(true);
        api
          .save({ whatsapp: number })
          .then(() => {
            hub.toast(sw('saved'));
            settings.reload();
            hub.reloadHome();
          })
          .catch((failure: unknown) => {
            setError(failure);
          })
          .finally(() => {
            setAsking(false);
          });
      }}
      onOther={() => {
        setPutAway(true);
      }}
      onCopy={() => {
        if (copyText(shopLink(hub.slug))) hub.toast(sw('copied'));
      }}
      logo={hub.me?.tenant?.logo?.urls.thumbnail ?? null}
      shopName={hub.me?.tenant?.shopName ?? settings.data.shopName}
      logoBusy={logoBusy}
      logoError={logoError}
      onLogo={manage ? pickLogo : null}
      typeLabel={labelOf(presets.data ?? [], type)}
      onType={() => {
        setPicking(true);
      }}
      saving={saving}
      error={Object.keys(problems).length === 0 ? error : null}
      onSave={save}
      over={
        <Sheet
          open={picking}
          onClose={() => {
            setPicking(false);
          }}
          title={sw('bizType')}
          sub={sw('bizNote')}
          scroll
        >
          {(presets.data ?? []).map((preset) => (
            <Choice
              key={preset.key}
              on={preset.key === type}
              title={currentLanguage() === 'bn' ? preset.labelBn : preset.labelEn}
              onPress={() => {
                setType(preset.key);
                setPicking(false);
              }}
            />
          ))}
        </Sheet>
      }
    />
  );
}

/** The server's field problems by the form's names. */
function pick(problems: Record<string, string>): ShopErrors {
  const named: ShopErrors = {};
  if (problems['contactPhone']) named.phone = problems['contactPhone'];
  if (problems['whatsapp']) named.whatsapp = problems['whatsapp'];
  if (problems['messenger']) named.messenger = problems['messenger'];
  if (problems['facebookPage']) named.facebookPage = problems['facebookPage'];
  return named;
}

/** A preset's words in the app's language, or nothing while none is chosen. */
function labelOf(presets: readonly ShopTypePreset[], key: string): string {
  const found = presets.find((preset) => preset.key === key);
  if (!found) return '';
  return currentLanguage() === 'bn' ? found.labelBn : found.labelEn;
}

/** F-07 itself, as the sketch lays it out, the web's other fields under it. */
export function ShopDetailsBody(props: {
  slug: string;
  form: ShopForm;
  onForm: (form: ShopForm) => void;
  errors: ShopErrors;
  /** The owner's phone offered for WhatsApp, or null when the WhatsApp field shows. */
  offer: string | null;
  asking: boolean;
  onYes: (number: string) => void;
  onOther: () => void;
  onCopy: () => void;
  logo: string | null;
  shopName: string;
  logoBusy: boolean;
  logoError: string | null;
  onLogo: (() => void) | null;
  typeLabel: string;
  onType: () => void;
  saving: boolean;
  error: unknown;
  onSave: () => void;
  over?: React.ReactNode;
}): React.JSX.Element {
  const { form, onForm, errors } = props;
  const insets = useSafeAreaInsets();
  const set = (key: keyof ShopForm) => (value: string) => {
    onForm({ ...form, [key]: value });
  };
  const digits = (key: 'phone' | 'whatsapp') => (value: string) => {
    onForm({ ...form, [key]: value.replace(/[^\d\s+-]/g, '') });
  };
  return (
    <Page
      title={sw('title')}
      foot={
        <Btn label={sw('save')} busy={props.saving} onPress={props.onSave} style={styles.grow} />
      }
      over={props.over}
      bare
    >
      {/* The first field's label sits over the bar's edge, as the sketch draws it: room for it inside the scroll. */}
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={{ paddingTop: 10, paddingBottom: 96 + insets.bottom }}
        keyboardShouldPersistTaps="handled"
      >
        <Field
          label={sw('shopName')}
          value={form.shopName}
          max={60}
          labelBg={color.surface}
          onChange={set('shopName')}
        />
        <Pressable
          accessibilityRole="button"
          accessibilityHint={sw('copied')}
          onPress={props.onCopy}
          style={styles.link}
        >
          <T size={12} color={color.onSurfaceVariant}>
            {sw('shopLink')}
          </T>
          <T size={13.5} weight={700}>
            {shopLink(props.slug)}
          </T>
          <T size={12} color={color.onSurfaceVariant}>
            {sw('shopLinkNote')}
          </T>
        </Pressable>
        <Field
          label={sw('supportPhone')}
          value={form.phone}
          placeholder="01XXXXXXXXX"
          keyboard="phone-pad"
          max={20}
          labelBg={color.surface}
          onChange={digits('phone')}
          {...(errors.phone ? { error: errors.phone } : {})}
        />
        {props.offer !== null ? (
          <WhatsAppAsk
            number={props.offer}
            busy={props.asking}
            onYes={() => {
              if (props.offer !== null) props.onYes(props.offer);
            }}
            onOther={props.onOther}
          />
        ) : (
          <Field
            label={sw('waL')}
            value={form.whatsapp}
            placeholder="01XXXXXXXXX"
            keyboard="phone-pad"
            max={20}
            labelBg={color.surface}
            help={sw('waH')}
            onChange={digits('whatsapp')}
            {...(errors.whatsapp ? { error: errors.whatsapp } : {})}
          />
        )}
        <Field
          label={sw('streetAddress')}
          value={form.address}
          max={300}
          labelBg={color.surface}
          onChange={set('address')}
        />
        <Field
          label={sw('fbL')}
          value={form.facebookPage}
          placeholder={sw('fbH')}
          keyboard="url"
          max={300}
          labelBg={color.surface}
          onChange={set('facebookPage')}
          {...(errors.facebookPage ? { error: errors.facebookPage } : {})}
        />
        <Field
          label={sw('msL')}
          value={form.messenger}
          placeholder={sw('msH')}
          prefix="m.me/"
          max={140}
          labelBg={color.surface}
          onChange={set('messenger')}
          {...(errors.messenger ? { error: errors.messenger } : {})}
        />
        <Field
          label={sw('email')}
          value={form.email}
          placeholder={`hello@${props.slug}.com`}
          keyboard="email-address"
          max={254}
          labelBg={color.surface}
          onChange={set('email')}
        />
        <Group title={sw('logo')} style={styles.logoHead} />
        <View style={styles.logoRow}>
          <ShopMark name={props.shopName} logo={props.logo} />
          <T size={13} color={color.onSurfaceVariant} line={1.4} style={styles.tx}>
            {sw('logoNote')}
          </T>
          {props.onLogo ? (
            <Btn
              small
              tone="outline"
              label={sw('logoUpload')}
              busy={props.logoBusy}
              onPress={props.onLogo}
            />
          ) : null}
        </View>
        {props.logoError ? (
          <T size={13} weight={500} color={color.error} style={styles.logoError}>
            {props.logoError}
          </T>
        ) : null}
        <Field
          label={sw('bizType')}
          value={props.typeLabel}
          labelBg={color.surface}
          help={sw('bizNote')}
          onPress={props.onType}
          style={styles.type}
        />
        <ErrorNote failure={props.error ? failureOf(props.error) : null} />
      </ScrollView>
    </Page>
  );
}

/**
 * F-07's WhatsApp card (the web's WhatsAppAsk, in the sketch's card): the owner's phone offered for WhatsApp, saved
 * only on "হ্যাঁ, এটাই"; "অন্য নম্বর" puts it away for the WhatsApp field.
 */
function WhatsAppAsk(props: {
  number: string;
  busy: boolean;
  onYes: () => void;
  onOther: () => void;
}): React.JSX.Element {
  return (
    <View style={styles.ask}>
      <View style={styles.askHead}>
        <Icon name="whatsapp" size={20} />
        <T size={14.5} weight={700}>
          {sw('waAskTitle')}
        </T>
      </View>
      <T size={13} line={1.45} style={{ marginTop: 4 }}>
        {`${sw('waAskLead')} ${sw('waAskQ')} `}
        <T size={13} weight={700} line={1.45}>
          {props.number}
        </T>
      </T>
      <View style={styles.askButtons}>
        <Btn small tone="filled" label={sw('waAskYes')} busy={props.busy} onPress={props.onYes} />
        <Btn
          small
          tone="outline"
          label={sw('waAskOther')}
          disabled={props.busy}
          onPress={props.onOther}
        />
      </View>
    </View>
  );
}

/** The shop's mark: its logo, else its first letter on the brand's tile (the web's ShopMark). */
function ShopMark(props: { name: string; logo: string | null }): React.JSX.Element {
  return props.logo ? (
    <Image source={{ uri: props.logo }} style={styles.mark} />
  ) : (
    <View style={[styles.mark, styles.markLetter]}>
      <T size={18} weight={700} color="#ffffff">
        {Array.from(props.name.trim())[0] ?? '?'}
      </T>
    </View>
  );
}

const styles = StyleSheet.create({
  grow: { flex: 1 },
  tx: { flex: 1, minWidth: 0 },
  scroll: { marginTop: -10 },
  link: {
    marginHorizontal: 16,
    marginBottom: 14,
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 12,
    backgroundColor: color.surfaceLow,
  },
  ask: {
    marginHorizontal: 16,
    marginBottom: 14,
    padding: 12,
    borderRadius: 14,
    backgroundColor: '#eef8f1',
  },
  askHead: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  askButtons: { flexDirection: 'row', gap: 8, marginTop: 8 },
  logoHead: { paddingTop: 0 },
  logoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 20,
    paddingVertical: 8,
    minHeight: 56,
  },
  logoError: { paddingHorizontal: 20, paddingBottom: 8 },
  mark: { width: 40, height: 40, borderRadius: 12, backgroundColor: color.surfaceContainer },
  markLetter: { backgroundColor: color.brand, alignItems: 'center', justifyContent: 'center' },
  type: { marginTop: 8 },
});

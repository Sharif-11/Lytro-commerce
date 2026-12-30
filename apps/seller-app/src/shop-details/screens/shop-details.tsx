import { ApiClientError } from '@lytronix/api-client';
import { useFocusEffect, useNavigation, type NavigationProp } from '@react-navigation/native';
import * as ImagePicker from 'expo-image-picker';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Image, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { copyText } from '../../../modules/lytro-share/src';
import type { MediaPurpose } from '../../catalogue/model';
import { failureOf, useHub, useLoad, type RootParams } from '../../hub/hub-context';
import type { ChatView } from '../../hub/model';
import { HelpSheet } from '../../hub/screens/help-sheet';
import { Choice, Icon, Sheet, SkeletonRows, T, Btn } from '../../hub/ui/kit';
import { ErrorNote, LoadFailed } from '../../hub/ui/failure';
import { Field } from '../../hub/ui/field';
import { currentLanguage } from '../../i18n';
import { Group, Page } from '../../settings/kit';
import { color } from '../../ui/theme';
import {
  blockOf,
  breakable,
  followAddress,
  followOf,
  followSaveOn,
  followSlug,
  linkHost,
  readsCardAgain,
  takeBackOf,
  type Follow,
  type LinkBlock,
  type LinkCheck,
  type OldLink,
} from '../link-rules';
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
import { FollowBlock, LinkBlockView, LinkConfirm } from './shop-link';
import { useLinkCheck } from './use-link-check';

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
 * F-07, the web's Shop details (TENANT-DASHBOARD-DESIGN §7.16, TEN-16, TEN-30, PST-01): the shop's name, its link (tapped
 * to copy; SHOP-LINK-CHANGE-DESIGN: the owner changes it on its own page, takes an old one back while it works, and a
 * new name takes its link along, SLC-19), the support phone, WhatsApp -- offered with one tap while there is none
 * ("এই নম্বরেই কি WhatsApp?") --, the address, the Facebook page and Messenger, the email, the logo and what the shop
 * mainly sells. One সেভ করুন for the page.
 */
export function ShopDetailsScreen(): React.JSX.Element {
  const hub = useHub();
  const navigation = useNavigation<NavigationProp<RootParams>>();
  const api = useMemo(() => new ShopDetailsApi(hub.client), [hub.client]);
  const settings = useLoad(() => api.settings(), [api]);
  const presets = useLoad(() => api.presets(), [api]);
  const business = useLoad(() => api.businessType(), [api]);
  const card = useLoad(() => api.link(), [api]);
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
  // SHOP-LINK-CHANGE-DESIGN: the tip right after a change, the old link being taken back, Lytro's support, and the
  // new name's link (SLC-19): "পুরনো লিংকই রাখুন", the box's own name, and a round to check again after a refusal.
  const [tip, setTip] = useState(false);
  const [back, setBack] = useState<OldLink | null>(null);
  const [backBusy, setBackBusy] = useState(false);
  const [help, setHelp] = useState<{ chat: ChatView | null } | null>(null);
  const [keep, setKeep] = useState(false);
  const [boxTyped, setBoxTyped] = useState('');
  const [round, setRound] = useState(0);
  const manage = hub.viewer.isOwner || hub.viewer.permissions.includes('settings:manage');

  useEffect(() => {
    if (settings.data) setForm(formOf(settings.data));
  }, [settings.data]);
  useEffect(() => {
    setType(business.data ?? '');
  }, [business.data]);
  // SL-10: the card read with another link than it first showed (a change here, on the page, or by a new name) shows
  // the owner's tip until the page is left.
  const shownSlug = useRef<string | null>(null);
  useEffect(() => {
    const now = card.data?.slug;
    if (now === undefined) return;
    if (shownSlug.current !== null && shownSlug.current !== now) setTip(true);
    shownSlug.current = now;
  }, [card.data]);
  // Back from the link's page: the card is read again.
  const focusedOnce = useRef(false);
  useFocusEffect(
    useCallback(() => {
      if (focusedOnce.current) card.reload();
      focusedOnce.current = true;
    }, [card.reload]),
  );

  const view = card.data;
  const readOnly = hub.viewer.readOnly === true;
  const savedName = settings.data?.shopName ?? '';
  const nameChanged = form.shopName.trim() !== savedName.trim();
  const followable = view?.owner === true && !readOnly && nameChanged;
  const nameCheck = useLinkCheck(
    api,
    form.shopName,
    view,
    followable && view.nextChangeOn === null,
    round,
  );
  const follow = followOf({
    card: view,
    readOnly,
    savedName,
    typedName: form.shopName,
    nameCheck,
  });
  const boxCheck = useLinkCheck(api, boxTyped, view, follow.kind === 'problem', round);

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
    const field = { typed: boxTyped, check: boxCheck };
    const address = followAddress(follow, keep, form.shopName, field);
    const movedTo = followSlug(follow, keep, field.check);
    setSaving(true);
    setError(null);
    api
      .save(address === undefined ? made.change : { ...made.change, address })
      .then(async () => {
        if (type !== '' && type !== business.data) await api.setBusinessType(type);
        hub.toast(
          movedTo === null ? sw('saved') : sw('savedLink', { host: breakable(linkHost(movedTo)) }),
        );
        settings.reload();
        business.reload();
        card.reload();
        setKeep(false);
        setBoxTyped('');
        // `me` answers with the shop's link: after a new one the app moves to it.
        void hub.reloadMe();
      })
      .catch((failure: unknown) => {
        setError(failure);
        if (address !== undefined && readsCardAgain(failure)) {
          card.reload();
          setRound((n) => n + 1);
        }
      })
      .finally(() => {
        setSaving(false);
      });
  };

  const takeBack = (): void => {
    if (back === null) return;
    setBackBusy(true);
    setError(null);
    api
      .changeLink(back.slug)
      .then((changed) => {
        setBack(null);
        hub.toast(sw('linkChanged'), {
          label: sw('copy'),
          onPress: () => {
            if (copyText(linkHost(changed.slug))) hub.toast(sw('copied'));
          },
        });
        card.reload();
        void hub.reloadMe();
      })
      .catch((failure: unknown) => {
        setBack(null);
        setError(failure);
        if (readsCardAgain(failure)) card.reload();
      })
      .finally(() => {
        setBackBusy(false);
      });
  };

  const support = (): void => {
    // Home's way: Lytro's chat while it is on, else the support sheet (WhatsApp, a call).
    hub.api
      .chat()
      .then((chat) => {
        if (chat.enabled) navigation.navigate('Chat');
        else setHelp({ chat });
      })
      .catch(() => {
        setHelp({ chat: null });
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
      link={blockOf(view, hub.slug, { tip, readOnly })}
      onLinkChange={() => {
        navigation.navigate('ShopLink');
      }}
      onTakeBack={setBack}
      onSupport={support}
      follow={follow}
      keep={keep}
      onKeep={setKeep}
      box={{ typed: boxTyped, check: boxCheck }}
      onBox={setBoxTyped}
      saveOff={!followSaveOn(follow, keep, boxCheck)}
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
        if (copyText(linkHost(view?.slug ?? hub.slug))) hub.toast(sw('copied'));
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
        <>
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
          {view && back ? (
            <LinkConfirm
              open
              from={view.slug}
              to={back.slug}
              check={takeBackOf(back)}
              busy={backBusy}
              onYes={takeBack}
              onNo={() => {
                setBack(null);
              }}
            />
          ) : null}
          <HelpSheet
            open={help !== null}
            onClose={() => {
              setHelp(null);
            }}
            chat={help?.chat ?? null}
          />
        </>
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
  /** SHOP-LINK-CHANGE-DESIGN: the link block (SL-01, SL-10…SL-12), its button, its old links and Lytro's support. */
  link: LinkBlock;
  onLinkChange: () => void;
  onTakeBack: (old: OldLink) => void;
  onSupport: () => void;
  /** SLC-19: a new name's link under the name (SL-13, SL-14, SL-16), its keep and its own box. */
  follow: Follow;
  keep: boolean;
  onKeep: (keep: boolean) => void;
  box: { typed: string; check: LinkCheck };
  onBox: (typed: string) => void;
  /** Save waits for a new name's link to be settled (SLC-19, Q9). */
  saveOff: boolean;
  /** The preview's name field drawn focused, as the sketch draws a name being typed (SL-13, SL-14, SL-16). */
  nameFocused?: boolean;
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
        <Btn
          label={sw('save')}
          busy={props.saving}
          disabled={props.saveOff}
          onPress={props.onSave}
          style={styles.grow}
        />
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
          focusLook={props.nameFocused === true}
          onChange={set('shopName')}
        />
        <FollowBlock
          follow={props.follow}
          keep={props.keep}
          onKeep={props.onKeep}
          field={props.box}
          onField={props.onBox}
        />
        <LinkBlockView
          block={props.link}
          onCopy={props.onCopy}
          onChange={props.onLinkChange}
          onTakeBack={props.onTakeBack}
          onSupport={props.onSupport}
        />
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
          placeholder={`hello@${props.link.slug}.com`}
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

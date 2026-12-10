import { useNavigation, type NavigationProp } from '@react-navigation/native';
import {
  BRAND_ICON_MIN_PX,
  BRAND_PAIR_COLOR,
  brandContrast,
  type BrandColors,
  type BrandContrast,
} from '@lytronix/validators/common';
import {
  BRAND_IDENTITY_ADDON,
  BrandCorners,
  BrandPair,
  BrandSpacing,
  type BrandFont,
} from '@lytronix/validators/enums';
import * as ImagePicker from 'expo-image-picker';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Dialog, DialogButton } from '../../catalogue/ui';
import { failureOf, useHub, useLoad, type RootParams } from '../../hub/hub-context';
import { goTo } from '../../hub/go';
import { routeOf } from '../../hub/links';
import { allows } from '../../hub/rules';
import { Segments } from '../../hub/ui/dialog';
import { Field } from '../../hub/ui/field';
import { ErrorNote, LoadFailed } from '../../hub/ui/failure';
import { Btn, Chip, Icon, Note, Sheet, SkeletonRows, T, Thumb } from '../../hub/ui/kit';
import { Page, SetRow, SwitchRow } from '../../settings/kit';
import { HANG, color } from '../../ui/theme';
import type { BrandEditor, BrandIdentity, ImageView } from '../model';
import {
  BRAND_PALETTES,
  COLOURS,
  brandInput,
  brandIsOn,
  brandState,
  colourOf,
  fontChoices,
  fontLabel,
  sameIdentity,
  type BrandState,
} from '../rules';
import { sw, type StorefrontWord } from '../words';

type Nav = NavigationProp<RootParams>;

/** How many of the main colour's swatches sit in F-26's row before its +. */
const ROW_SWATCHES = 5;

/** Each pair's words on the page (the web's PAIR_WORDS). */
const PAIR_WORDS: Readonly<Record<BrandPair, StorefrontWord>> = {
  [BrandPair.TextOnMain]: 'brPairMain',
  [BrandPair.TextOnAccent]: 'brPairAccent',
  [BrandPair.TextOnBackground]: 'brPairBg',
  [BrandPair.MainOnBackground]: 'brPairMainBg',
  [BrandPair.StatusOnBackground]: 'brPairStatus',
};

/** The saved-toast for each way of saving (the web's persist). */
type Saved = 'brSavedOn' | 'brApplied' | 'brSavedOff' | 'brSavedLapsed' | 'brSavedTrial';

/**
 * F-26: brand identity (the web's settings/brand, §7.28; BRN-02…BRN-07): the shop's colours, fonts, corners and spacing,
 * its dark-ground logo and square icon, and the switch that shows them everywhere. Nothing changes for shoppers until
 * সেভ করুন or অ্যাপ্লাই করুন -- the server keeps no draft -- and leaving with changes asks first. A colour pair too faint
 * to read holds the save, naming a shade that passes.
 */
export function BrandScreen(): React.JSX.Element {
  const hub = useHub();
  const read = useLoad(() => hub.storefront.brand(), []);
  if (!read.data) {
    return (
      <Page title={sw('sBrand')}>
        {read.error ? (
          <LoadFailed
            title={sw('loadFailed')}
            failure={failureOf(read.error)}
            onRetry={read.reload}
          />
        ) : (
          <SkeletonRows rows={4} />
        )}
      </Page>
    );
  }
  return <Brand first={read.data} />;
}

function Brand(props: { first: BrandEditor }): React.JSX.Element {
  const hub = useHub();
  const navigation = useNavigation<Nav>();
  const mine = useLoad(() => hub.storefront.myAddons(), []);
  const [editor, setEditor] = useState(props.first);
  const [form, setForm] = useState<BrandIdentity>(props.first.identity);
  const [busy, setBusy] = useState(false);
  const [uploading, setUploading] = useState<'darkLogo' | 'icon' | null>(null);
  const [failure, setFailure] = useState<ReturnType<typeof failureOf> | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [colours, setColours] = useState(false);
  const [leaving, setLeaving] = useState<(() => void) | null>(null);
  const left = useRef(false);
  const addon = mine.data?.addons.find((each) => each.key === BRAND_IDENTITY_ADDON) ?? null;
  const state = brandState(editor, hub.me?.tenant?.state === 'trial', addon !== null);
  const contrast = useMemo(
    () =>
      brandContrast({
        mainColor: form.mainColor,
        accentColor: form.accentColor,
        backgroundColor: form.backgroundColor,
      }),
    [form.mainColor, form.accentColor, form.backgroundColor],
  );
  const dirty = !sameIdentity(editor.identity, form) || uploading !== null;

  useEffect(() => {
    const off = navigation.addListener('beforeRemove', (event) => {
      if (left.current || !dirty) return;
      event.preventDefault();
      setLeaving(() => () => {
        navigation.dispatch(event.data.action);
      });
    });
    return off;
  }, [navigation, dirty]);

  const persist = (useBrand: boolean | undefined, saved: Saved): void => {
    setBusy(true);
    setFailure(null);
    hub.storefront
      .saveBrand(brandInput(form, useBrand))
      .then((answer) => {
        setEditor(answer);
        setForm(answer.identity);
        hub.toast(sw(saved));
      })
      .catch((error: unknown) => {
        setFailure(failureOf(error));
      })
      .finally(() => {
        setBusy(false);
      });
  };

  const upload = (slot: 'darkLogo' | 'icon'): void => {
    setProblem(null);
    void ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 1 }).then(
      (answer) => {
        const asset = answer.canceled ? undefined : answer.assets[0];
        if (!asset) return;
        if (slot === 'icon' && (asset.width !== asset.height || asset.width < BRAND_ICON_MIN_PX)) {
          setProblem(sw('brIconBad', { width: asset.width, height: asset.height }));
          return;
        }
        setUploading(slot);
        hub.catalogue
          .upload(asset.uri, 'shop_logo', () => undefined, asset.mimeType ?? 'image/png')
          .then((media) => {
            if (!media.urls) return;
            const image: ImageView = { id: media.id, urls: media.urls };
            setForm((current) => ({ ...current, [slot]: image }));
          })
          .catch((error: unknown) => {
            setProblem(failureOf(error).text);
          })
          .finally(() => {
            setUploading(null);
          });
      },
    );
  };

  return (
    <BrandBody
      form={form}
      state={state}
      contrast={contrast}
      addonEnds={addon ? dayMonth(addon.expiresAt) : null}
      busy={busy}
      uploading={uploading}
      manage={allows(hub.viewer, 'settings:manage')}
      failure={failure}
      problem={problem}
      onColour={(colour, value) => {
        setForm((current) => ({ ...current, [colour]: value }));
      }}
      onColours={() => {
        setColours(true);
      }}
      onFont={(which, font) => {
        setForm((current) => ({
          ...current,
          [which === 'heading' ? 'headingFont' : 'bodyFont']: font,
        }));
      }}
      onCorners={(corners) => {
        setForm((current) => ({ ...current, corners }));
      }}
      onSpacing={(spacing) => {
        setForm((current) => ({ ...current, spacing }));
      }}
      onLogo={() => {
        goTo(navigation, routeOf(hub.slug, `/${hub.slug}/settings/storefront/design/brand`));
      }}
      onUpload={upload}
      onSwitch={(on) => {
        if (on) {
          persist(true, 'brApplied');
          return;
        }
        setBusy(true);
        hub.storefront
          .switchBrand(false)
          .then(setEditor)
          .catch((error: unknown) => {
            setFailure(failureOf(error));
          })
          .finally(() => {
            setBusy(false);
          });
      }}
      onSave={persist}
      onBuy={() => {
        goTo(navigation, routeOf(hub.slug, `/${hub.slug}/addons?buy=${BRAND_IDENTITY_ADDON}`));
      }}
      over={
        <>
          <ColourSheet
            open={colours}
            form={form}
            contrast={contrast}
            onColour={(colour, value) => {
              setForm((current) => ({ ...current, [colour]: value }));
            }}
            onClose={() => {
              setColours(false);
            }}
          />
          <Dialog
            open={leaving !== null}
            title={sw('lvTitle')}
            body={sw('brLeave')}
            onClose={() => {
              setLeaving(null);
            }}
          >
            <DialogButton
              label={sw('lvLeave')}
              tone="danger"
              onPress={() => {
                left.current = true;
                const go = leaving;
                setLeaving(null);
                go?.();
              }}
            />
            <DialogButton
              label={sw('lvStay')}
              tone="text"
              onPress={() => {
                setLeaving(null);
              }}
            />
          </Dialog>
        </>
      }
    />
  );
}

/** "3 ডিসেম্বর", as the web's formatDayMonth. */
function dayMonth(iso: string): string {
  const months = [
    'জানুয়ারি',
    'ফেব্রুয়ারি',
    'মার্চ',
    'এপ্রিল',
    'মে',
    'জুন',
    'জুলাই',
    'আগস্ট',
    'সেপ্টেম্বর',
    'অক্টোবর',
    'নভেম্বর',
    'ডিসেম্বর',
  ];
  const dhaka = new Date(new Date(iso).getTime() + 6 * 60 * 60 * 1000);
  return `${String(dhaka.getUTCDate())} ${months[dhaka.getUTCMonth()] ?? ''}`;
}

/** F-26 as drawn (the preview build draws it with the sketch's colours and fonts). */
export function BrandBody(props: {
  form: BrandIdentity;
  state: BrandState;
  contrast: BrandContrast;
  addonEnds: string | null;
  busy: boolean;
  uploading: 'darkLogo' | 'icon' | null;
  manage: boolean;
  failure: ReturnType<typeof failureOf> | null;
  problem: string | null;
  onColour: (colour: keyof BrandColors, value: string) => void;
  onColours: () => void;
  onFont: (which: 'heading' | 'body', font: BrandFont) => void;
  onCorners: (corners: BrandCorners) => void;
  onSpacing: (spacing: BrandSpacing) => void;
  onLogo: () => void;
  onUpload: (slot: 'darkLogo' | 'icon') => void;
  onSwitch: (on: boolean) => void;
  onSave: (useBrand: boolean | undefined, saved: Saved) => void;
  onBuy: () => void;
  over?: React.ReactNode;
}): React.JSX.Element {
  const { form, state } = props;
  const failing = !props.contrast.passes;
  const off = props.busy || props.uploading !== null || !props.manage;
  const main = BRAND_PALETTES.mainColor;
  const row = main.includes(form.mainColor)
    ? main.slice(0, ROW_SWATCHES)
    : [form.mainColor, ...main.slice(0, ROW_SWATCHES - 1)];
  if (!row.includes(form.mainColor)) row[0] = form.mainColor;
  const banner =
    state === 'lapsed' ? (
      <Note kind="info">{sw('brLapsed')}</Note>
    ) : state === 'trial' ? (
      <Note kind="calm">{sw('brTrialNotePlain')}</Note>
    ) : state === 'noaddon' ? (
      <Note kind="calm">{sw('brNoAddonPlain')}</Note>
    ) : failing ? (
      <Note kind="err" icon="warn">
        {sw('brFailBanner')}
      </Note>
    ) : null;
  const foot = brandIsOn(state) ? (
    <Btn
      label={sw('save')}
      busy={props.busy}
      disabled={failing || off}
      onPress={() => {
        props.onSave(undefined, 'brSavedOn');
      }}
      style={{ flex: 1 }}
    />
  ) : state === 'off' ? (
    <>
      <Btn
        tone="outline"
        label={sw('brSaveDraft')}
        disabled={off}
        onPress={() => {
          props.onSave(undefined, 'brSavedOff');
        }}
        style={{ flex: 1 }}
      />
      <Btn
        label={sw('brApply')}
        busy={props.busy}
        disabled={failing || off}
        onPress={() => {
          props.onSave(true, 'brApplied');
        }}
        style={{ flex: 1.3 }}
      />
    </>
  ) : state === 'lapsed' ? (
    <>
      <Btn
        tone="outline"
        label={sw('save')}
        disabled={failing || off}
        onPress={() => {
          props.onSave(undefined, 'brSavedLapsed');
        }}
        style={{ flex: 1 }}
      />
      <Btn label={sw('brBuyAgainPlain')} onPress={props.onBuy} style={{ flex: 1.3 }} />
    </>
  ) : (
    <Btn
      label={sw('brSaveDraft')}
      busy={props.busy}
      disabled={off}
      onPress={() => {
        props.onSave(undefined, 'brSavedTrial');
      }}
      style={{ flex: 1 }}
    />
  );
  const stateLine =
    state === 'on'
      ? sw('brUseOn', { date: props.addonEnds ?? '' })
      : state === 'plan'
        ? sw('brUseOnPlan')
        : state === 'noaddon' || state === 'trial'
          ? sw('brBuyToOn')
          : sw('brUseOff');
  return (
    <Page title={sw('sBrand')} over={props.over} foot={foot}>
      {banner}
      <ErrorNote failure={props.failure} />
      <T size={14} weight={700} style={styles.head}>
        {sw('brColours')}
      </T>
      <View style={styles.swatches}>
        {row.map((swatch) => (
          <Pressable
            key={swatch}
            accessibilityRole="radio"
            accessibilityLabel={swatch}
            accessibilityState={{ selected: swatch === form.mainColor }}
            disabled={!props.manage}
            onPress={() => {
              props.onColour('mainColor', swatch);
            }}
            style={styles.swatchRing}
          >
            <View style={[styles.swatch, { backgroundColor: swatch }]} />
            {swatch === form.mainColor ? <View style={styles.ring} pointerEvents="none" /> : null}
          </Pressable>
        ))}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={sw('brOther')}
          disabled={!props.manage}
          onPress={props.onColours}
          style={styles.more}
        >
          <Icon name="add" size={20} color={color.onSurfaceVariant} />
        </Pressable>
      </View>
      {failing
        ? props.contrast.pairs
            .filter((pair) => !pair.passes)
            .map((pair) => {
              const colour = BRAND_PAIR_COLOR[pair.pair];
              const suggestion = props.contrast.suggestions[colour] ?? null;
              return (
                <View key={pair.pair} style={styles.pair}>
                  <T size={13} color={color.error} style={{ flex: 1 }}>
                    {`${sw(PAIR_WORDS[pair.pair])} · ${sw('brNeeds', { needs: pair.needs })}`}
                  </T>
                  {suggestion ? (
                    <Btn
                      small
                      tone="text"
                      label={`${sw('brUseShade', { colour: suggestion })}${HANG}`}
                      onPress={() => {
                        props.onColour(colour, suggestion);
                      }}
                    />
                  ) : null}
                </View>
              );
            })
        : null}
      <T size={14} weight={700} style={styles.head}>
        {sw('brFonts')}
      </T>
      <FontRow
        label={sw('bfHeading')}
        kind="heading"
        chosen={form.headingFont}
        disabled={!props.manage}
        onPick={(font) => {
          props.onFont('heading', font);
        }}
      />
      <FontRow
        label={sw('bfBody')}
        kind="body"
        chosen={form.bodyFont}
        disabled={!props.manage}
        onPick={(font) => {
          props.onFont('body', font);
        }}
      />
      <SetRow icon="image" title={sw('sLogoIcon')} sub={sw('sdLogoSub')} onPress={props.onLogo} />
      <ImageRow
        title={sw('brDarkTitle')}
        hint={sw('brDarkHint')}
        image={form.darkLogo}
        busy={props.uploading === 'darkLogo'}
        disabled={off}
        onUpload={() => {
          props.onUpload('darkLogo');
        }}
      />
      <ImageRow
        title={sw('brIconTitle')}
        hint={sw('brIconHint')}
        image={form.icon}
        busy={props.uploading === 'icon'}
        disabled={off}
        onUpload={() => {
          props.onUpload('icon');
        }}
      />
      {props.problem ? (
        <T size={13} color={color.error} style={styles.problem}>
          {props.problem}
        </T>
      ) : null}
      <T size={14} weight={700} style={styles.head}>
        {sw('brShape')}
      </T>
      <Segments
        options={[
          { key: BrandCorners.Square, label: sw('brSquare') },
          { key: BrandCorners.Soft, label: sw('brSoft') },
          { key: BrandCorners.Round, label: sw('brRound') },
        ]}
        value={form.corners}
        onChange={props.onCorners}
      />
      <T size={14} weight={700} style={styles.head}>
        {sw('brSpacing')}
      </T>
      <Segments
        options={[
          { key: BrandSpacing.Compact, label: sw('brCompact') },
          { key: BrandSpacing.Comfortable, label: sw('brComfortable') },
          { key: BrandSpacing.Airy, label: sw('brAiry') },
        ]}
        value={form.spacing}
        onChange={props.onSpacing}
      />
      <SwitchRow
        title={sw('brUse')}
        sub={stateLine}
        on={state === 'on' || state === 'plan' || state === 'lapsed'}
        disabled={off || state === 'trial' || state === 'noaddon' || (failing && !brandIsOn(state))}
        onChange={props.onSwitch}
      />
      {brandIsOn(state) ? (
        <Note kind="ok" icon="check">
          {stateLine}
        </Note>
      ) : null}
    </Page>
  );
}

/** A font's chips, Lytro's first: the Bangla face's name, the chosen one ticked. */
function FontRow(props: {
  label: string;
  kind: 'heading' | 'body';
  chosen: BrandFont;
  disabled: boolean;
  onPick: (font: BrandFont) => void;
}): React.JSX.Element {
  return (
    <View style={{ paddingBottom: 10 }}>
      <T size={12.5} color={color.onSurfaceVariant} style={styles.fontLabel}>
        {props.label}
      </T>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.chips}
      >
        {fontChoices(props.kind).map((pair) => (
          <Chip
            key={pair.id}
            label={fontLabel(pair.id)}
            on={pair.id === props.chosen}
            disabled={props.disabled}
            onPress={() => {
              props.onPick(pair.id);
            }}
          />
        ))}
      </ScrollView>
    </View>
  );
}

/** BRN-02's two pictures: the dark-ground logo and the square icon, each uploaded with a tap. */
function ImageRow(props: {
  title: string;
  hint: string;
  image: ImageView | null;
  busy: boolean;
  disabled: boolean;
  onUpload: () => void;
}): React.JSX.Element {
  return (
    <View style={styles.imageRow}>
      <Thumb uri={props.image?.urls.thumbnail} size={40} radius={10} />
      <View style={{ flex: 1 }}>
        <T size={15} weight={500} line={1.35}>
          {props.title}
        </T>
        <T size={13} color={color.onSurfaceVariant} line={1.4}>
          {props.hint}
        </T>
      </View>
      <Btn
        small
        tone="outline"
        busy={props.busy}
        disabled={props.disabled}
        label={`${sw(props.image ? 'bfChange' : 'brUpload')}${HANG}`}
        onPress={props.onUpload}
      />
    </View>
  );
}

/** The three colours, each from its offered shades or its code (#rrggbb), and what it answers for. */
function ColourSheet(props: {
  open: boolean;
  form: BrandIdentity;
  contrast: BrandContrast;
  onColour: (colour: keyof BrandColors, value: string) => void;
  onClose: () => void;
}): React.JSX.Element {
  const [typed, setTyped] = useState<Partial<Record<keyof BrandColors, string>>>({});
  return (
    <Sheet open={props.open} title={sw('brColours')} onClose={props.onClose} scroll>
      {COLOURS.map((each) => {
        const value = props.form[each.colour];
        const text = typed[each.colour] ?? value;
        const bad = text !== value && colourOf(text) === null;
        return (
          <View key={each.colour} style={{ paddingBottom: 6 }}>
            <T size={15} weight={700} style={styles.sheetHead}>
              {sw(each.title)}
            </T>
            <T size={13} color={color.onSurfaceVariant} style={styles.sheetHint}>
              {sw(each.hint)}
            </T>
            <View style={styles.swatches}>
              {BRAND_PALETTES[each.colour].map((swatch) => (
                <Pressable
                  key={swatch}
                  accessibilityRole="radio"
                  accessibilityLabel={swatch}
                  accessibilityState={{ selected: swatch === value }}
                  onPress={() => {
                    setTyped((was) => ({ ...was, [each.colour]: swatch }));
                    props.onColour(each.colour, swatch);
                  }}
                  style={styles.swatchRing}
                >
                  <View style={[styles.swatch, styles.swatchSmall, { backgroundColor: swatch }]} />
                  {swatch === value ? <View style={styles.ringSmall} pointerEvents="none" /> : null}
                </Pressable>
              ))}
            </View>
            <Field
              label={sw('brHex')}
              value={text}
              max={7}
              {...(bad ? { error: sw('brHex') } : {})}
              onChange={(next) => {
                setTyped((was) => ({ ...was, [each.colour]: next }));
                const colour = colourOf(next);
                if (colour) props.onColour(each.colour, colour);
              }}
            />
          </View>
        );
      })}
      <View style={styles.sheetFoot}>
        <Btn label={sw('sdDone')} onPress={props.onClose} style={{ flex: 1 }} />
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  head: { paddingTop: 4, paddingHorizontal: 20, paddingBottom: 6 },
  swatches: {
    flexDirection: 'row',
    gap: 12,
    paddingTop: 4,
    paddingHorizontal: 20,
    paddingBottom: 14,
  },
  swatchRing: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  // The sketch's ring (box-shadow 0 0 0 3px #fff, 0 0 0 5px teal) sits outside the swatch, taking no room.
  ring: {
    position: 'absolute',
    top: -5,
    left: -5,
    width: 50,
    height: 50,
    borderRadius: 25,
    borderWidth: 2,
    borderColor: color.primary,
  },
  ringSmall: {
    position: 'absolute',
    top: -1,
    left: -1,
    width: 42,
    height: 42,
    borderRadius: 21,
    borderWidth: 2,
    borderColor: color.primary,
  },
  swatch: {
    width: 40,
    height: 40,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: 'rgba(0,0,0,0.08)',
  },
  swatchSmall: { width: 32, height: 32, borderRadius: 16 },
  more: {
    width: 40,
    height: 40,
    borderRadius: 20,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: color.outline,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pair: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 20, paddingBottom: 6 },
  fontLabel: { paddingHorizontal: 20, paddingBottom: 6 },
  chips: { gap: 8, paddingHorizontal: 16 },
  imageRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingVertical: 9,
    paddingHorizontal: 16,
    minHeight: 56,
  },
  problem: { paddingHorizontal: 20, paddingBottom: 8 },
  sheetHead: { paddingHorizontal: 20, paddingTop: 6 },
  sheetHint: { paddingHorizontal: 20, paddingBottom: 8 },
  sheetFoot: { flexDirection: 'row', paddingHorizontal: 16, paddingTop: 8 },
});

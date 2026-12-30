import * as Notifications from 'expo-notifications';
import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { HubContext } from '../hub/hub-context';
import { PREVIEW_HUB } from '../hub/preview-hub';
import { Toast, type ToastLine } from '../hub/ui/kit';
import {
  blockOf,
  breakable,
  linkHost,
  takeBackOf,
  type Follow,
  type LinkCheck,
} from './link-rules';
import type { ShopLinkView } from './model';
import type { ShopForm } from './rules';
import { ShopDetailsBody } from './screens/shop-details';
import { LinkConfirm, ShopLinkBody } from './screens/shop-link';
import { sw } from './words';

const nothing = (): void => undefined;

/** F-07's fields as the sketch fills them: মেঘ ফ্যাশন, the owner's 01711234567 offered for WhatsApp. */
const FORM: ShopForm = {
  shopName: 'মেঘ ফ্যাশন',
  phone: '01711234567',
  whatsapp: '',
  messenger: 'meghfashion',
  facebookPage: 'facebook.com/meghfashion',
  email: '',
  address: 'মিরপুর ১০, ঢাকা',
};

/**
 * F-07 with the sketch's values: মেঘ ফ্যাশন at megh-fashion.lytro.app, the owner's 01711234567 offered for WhatsApp, the
 * link's button on (LYTRO_PREVIEW builds only; nothing talks to a server).
 */
export function ShopDetailsPreview(): React.JSX.Element {
  return <F07 link={card('megh-fashion')} />;
}

// SHOP-LINK-CHANGE-DESIGN's example (§4.1): মেঘ ফ্যাশন's sign-up link from an email, changed on 29 Dec 2026; the old link
// works until 28 Jan 2027 (the hold, 30 days) and the next change can be made from 29 Mar 2027 (the wait, 90 days).
const OLD = 'meghfashion981-gmail-com';
const NEW = 'megh-fashion';
const BD = 'megh-fashion-bd';
const HOUSE = 'megh-fashion-house';
const LAST_DAY = '2027-01-28';
const NEXT = '2027-03-29';

function card(slug: string, olds: string[] = [], next: string | null = null): ShopLinkView {
  return {
    slug,
    owner: true,
    nextChangeOn: next,
    olds: olds.map((old) => ({ slug: old, lastDay: LAST_DAY })),
    holdDays: 30,
    waitDays: 90,
  };
}

/** The screens of SHOP-LINK-CHANGE-DESIGN §4.2, by the sketch's ids. */
export type ShopLinkPreviewId =
  | 'SL-01'
  | 'SL-02'
  | 'SL-03'
  | 'SL-04'
  | 'SL-05'
  | 'SL-06'
  | 'SL-07'
  | 'SL-08'
  | 'SL-09'
  | 'SL-10'
  | 'SL-11'
  | 'SL-12'
  | 'SL-13'
  | 'SL-14'
  | 'SL-15'
  | 'SL-16'
  | 'SL-17'
  | 'SL-18'
  | 'SL-19';

/**
 * SL-01…SL-19 with the sketch's values (LYTRO_PREVIEW builds only). SL-02 is the box emptied: the page itself opens with
 * the shop's name in it (SLC-8). SL-18 posts the reminder as the server's push files it (the "অন্যান্য" channel, F-07's
 * link) for the phone's lock screen, and shows F-07 as the push opens it.
 */
export function ShopLinkPreview(props: { id: ShopLinkPreviewId }): React.JSX.Element {
  switch (props.id) {
    case 'SL-01':
      return <F07 link={card(OLD)} />;
    case 'SL-02':
      return <Page typed="" check={{ state: 'empty' }} focusLook />;
    case 'SL-03':
      return <Page typed="Megh Fashion" check={{ state: 'free', slug: NEW }} />;
    case 'SL-04':
      return <Page typed="Megh" check={{ state: 'taken', suggestion: 'megh-2' }} />;
    case 'SL-05':
      return <Page typed="support" check={{ state: 'reserved' }} />;
    case 'SL-06':
      return <Page typed="mf" check={{ state: 'short' }} />;
    case 'SL-07':
      return <Page typed="মেঘ ফ্যাশন" check={{ state: 'free', slug: NEW }} />;
    case 'SL-08':
      return <Page typed="meghfashion981@gmail.com" check={{ state: 'email' }} />;
    case 'SL-19':
      return <Page typed="★★★" check={{ state: 'none' }} />;
    case 'SL-09':
      return <Page typed="Megh Fashion" check={{ state: 'free', slug: NEW }} confirm />;
    case 'SL-10':
      return (
        <F07
          link={card(NEW, [OLD], NEXT)}
          tip
          toast={{ text: sw('linkChanged'), action: { label: sw('copy'), onPress: nothing } }}
        />
      );
    case 'SL-11':
      return <F07 link={card(NEW, [OLD], NEXT)} />;
    case 'SL-12':
      return <F07 link={{ ...card(OLD), owner: false }} />;
    case 'SL-13':
      return <F07 link={card(OLD)} name="মেঘ ফ্যাশন হাউস" follow={{ kind: 'free', slug: HOUSE }} />;
    case 'SL-14':
      return (
        <F07
          link={card(OLD)}
          name="মেঘ"
          follow={{
            kind: 'problem',
            check: { state: 'taken', suggestion: 'megh-2' },
            suggestion: 'megh-2',
          }}
        />
      );
    case 'SL-15':
      return (
        <F07
          link={card(HOUSE, [OLD], NEXT)}
          form={{ ...FORM, shopName: 'মেঘ ফ্যাশন হাউস' }}
          tip
          toast={{ text: sw('savedLink', { host: breakable(linkHost(HOUSE)) }) }}
        />
      );
    case 'SL-16':
      return (
        <F07
          link={card(NEW, [OLD], NEXT)}
          name="মেঘ ফ্যাশন হাউস"
          follow={{ kind: 'wait', date: '29 Mar 2027' }}
        />
      );
    case 'SL-17':
      return <F07 link={card(BD, [NEW], NEXT)} takeBack={NEW} />;
    case 'SL-18':
      return <Reminder />;
  }
}

/** F-07 in one of its link states; `name` puts a new name in the field, focused, as it is being typed. */
function F07(props: {
  link: ShopLinkView;
  tip?: boolean;
  name?: string;
  form?: ShopForm;
  follow?: Follow;
  toast?: Omit<ToastLine, 'at'>;
  takeBack?: string;
}): React.JSX.Element {
  const follow = props.follow ?? { kind: 'none' };
  const form = props.form ?? (props.name ? { ...FORM, shopName: props.name } : FORM);
  return (
    <HubContext.Provider value={PREVIEW_HUB}>
      <View style={{ flex: 1 }}>
        <ShopDetailsBody
          link={blockOf(props.link, props.link.slug, { tip: props.tip === true, readOnly: false })}
          onLinkChange={nothing}
          onTakeBack={nothing}
          onSupport={nothing}
          follow={follow}
          keep={false}
          onKeep={nothing}
          box={{ typed: '', check: { state: 'empty' } }}
          onBox={nothing}
          saveOff={follow.kind === 'problem'}
          nameFocused={props.name !== undefined}
          form={form}
          onForm={nothing}
          errors={{}}
          offer="01711234567"
          asking={false}
          onYes={nothing}
          onOther={nothing}
          onCopy={nothing}
          logo={null}
          shopName={form.shopName}
          logoBusy={false}
          logoError={null}
          onLogo={nothing}
          typeLabel="পোশাক"
          onType={nothing}
          saving={false}
          error={null}
          onSave={nothing}
          over={
            props.takeBack ? (
              <LinkConfirm
                open
                from={props.link.slug}
                to={props.takeBack}
                check={takeBackOf({ slug: props.takeBack })}
                busy={false}
                onYes={nothing}
                onNo={nothing}
              />
            ) : null
          }
        />
        {props.toast ? <KeptToast line={props.toast} /> : null}
      </View>
    </HubContext.Provider>
  );
}

/** The change page with a name typed and its check (SL-02…SL-08, SL-19), and SL-09's confirm over it. */
function Page(props: {
  typed: string;
  check: LinkCheck;
  focusLook?: boolean;
  confirm?: boolean;
}): React.JSX.Element {
  const saveOn = props.check.state === 'free' || props.check.state === 'own_old';
  return (
    <HubContext.Provider value={PREVIEW_HUB}>
      <ShopLinkBody
        current={OLD}
        typed={props.typed}
        onTyped={nothing}
        check={props.check}
        waitDays={90}
        saveOn={saveOn}
        onSave={nothing}
        error={null}
        focusLook={props.focusLook === true}
        over={
          props.confirm ? (
            <LinkConfirm
              open
              from={OLD}
              to={NEW}
              check={props.check}
              busy={false}
              onYes={nothing}
              onNo={nothing}
            />
          ) : null
        }
      />
    </HubContext.Provider>
  );
}

/**
 * SL-18: the one reminder, 7 days before the old link stops, as the server's push shows on the phone (title "শপের লিংক",
 * the old link's date and the owner's line; the "অন্যান্য" channel; F-07's link), and F-07 under it, where a tap leads.
 */
function Reminder(): React.JSX.Element {
  useEffect(() => {
    void Notifications.scheduleNotificationAsync({
      content: {
        title: sw('shopLink'),
        body: `${sw('linkOldUntil', { date: '28 Jan 2027' })} ${sw('linkUseNew')}`,
        data: { url: `/${NEW}/settings/shop`, kind: 'account_notice' },
      },
      trigger: { channelId: 'other_v1' },
    }).catch(nothing);
  }, []);
  return <F07 link={card(NEW, [OLD], NEXT)} />;
}

/** A toast hides after four seconds; the comparison shoots later, so the preview shows it again before it goes. */
function KeptToast(props: { line: Omit<ToastLine, 'at'> }): React.JSX.Element {
  const [line, setLine] = useState<ToastLine>({ ...props.line, at: Date.now() });
  useEffect(() => {
    const timer = setInterval(() => {
      setLine({ ...props.line, at: Date.now() });
    }, 3000);
    return () => {
      clearInterval(timer);
    };
  }, [props.line]);
  return <Toast toast={line} bottom={110} />;
}

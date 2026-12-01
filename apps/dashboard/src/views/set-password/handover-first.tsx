import { useState, type SyntheticEvent } from 'react';
import { PASSWORD_MAX_LENGTH } from '@lytronix/validators';
import { useNavigate } from '@tanstack/react-router';
import { Trans, useTranslation } from 'react-i18next';
import { useSetPassword } from '@/api/auth';
import type { HandoverWelcome } from '@/api/setup';
import { ErrorBanner } from '@/components/error-banner';
import { OnboardingFrame } from '@/components/onboarding/frame';
import { PasswordRules } from '@/components/onboarding/password-rules';
import { Icon } from '@/components/icon';
import { Button } from '@/components/ui/button';
import { CheckBox } from '@/components/ui/check-row';
import { Field } from '@/components/ui/field';
import { appConfig } from '@/lib/app-config';
import { checkPassword, passesEveryRule } from '@/lib/password-rules';
import { handoverWelcomeCard } from '@/session/handover-welcome-card';

/** The thumbnails beside the "+N" of the rest (the sketch's `.cs-thumbs`). */
function Thumbs({ welcome }: { welcome: HandoverWelcome }): React.JSX.Element | null {
  if (welcome.photos.length === 0) return null;
  const rest = welcome.productCount - welcome.photos.length;
  return (
    <div className="flex items-center gap-1.5">
      {welcome.photos.map((url) => (
        <img key={url} src={url} alt="" className="size-[52px] rounded-lg object-cover" />
      ))}
      {rest > 0 ? (
        <span className="flex size-[52px] items-center justify-center rounded-lg bg-neutral-100 font-bold text-fg-muted">
          +{rest}
        </span>
      ) : null}
    </div>
  );
}

function List({
  items,
  icon,
  tone,
}: {
  items: string[];
  icon: 'check' | 'key';
  tone: string;
}): React.JSX.Element {
  return (
    <ul className="m-0 flex list-none flex-col gap-1.5 p-0 text-[14px]">
      {items.map((item) => (
        <li key={item} className="flex items-start gap-2">
          <span className={`mt-0.5 flex-none ${tone}`}>
            <Icon name={icon} size={16} />
          </span>
          <span>{item}</span>
        </li>
      ))}
    </ul>
  );
}

/**
 * OPERATOR-CREATED-SHOPS-PLAN CS-8 (the sketch's `cs-first`, `cs-first-terms`): the seller's first sign-in to a shop
 * Lytro set up -- what is ready and what only they add, then the terms, recorded as at sign-up, with their own
 * password. The temporary password stops working once theirs is set; Home then says the shop is theirs.
 */
export function HandoverFirst({ welcome }: { welcome: HandoverWelcome }): React.JSX.Element {
  const { t } = useTranslation('onboarding');
  const navigate = useNavigate();
  const [step, setStep] = useState<'look' | 'terms'>('look');
  const [password, setPassword] = useState('');
  const [agreed, setAgreed] = useState(true);
  const [rulesError, setRulesError] = useState<string | null>(null);
  const check = checkPassword(password);
  const save = useSetPassword(() => {
    handoverWelcomeCard.mark(welcome.slug);
    void navigate({ to: '/$shop', params: { shop: welcome.slug } });
  });

  if (step === 'look') {
    const ready = [
      ...(welcome.productCount > 0 ? [t('csReadyProducts', { count: welcome.productCount })] : []),
      ...(welcome.categoryCount > 0
        ? [t('csReadyCategories', { count: welcome.categoryCount })]
        : []),
      t('csReadyDesign'),
      t('csReadyDelivery'),
    ];
    return (
      <OnboardingFrame title={t('csFirstTitle')} lead={t('csFirstLead')}>
        <div className="flex items-center gap-3">
          {welcome.logo ? (
            <img
              src={welcome.logo.urls.thumbnail}
              alt=""
              className="size-11 flex-none rounded-xl object-cover"
            />
          ) : (
            <span className="flex size-11 flex-none items-center justify-center rounded-xl bg-primary text-[20px] font-extrabold text-on-primary">
              {welcome.shopName.trim().charAt(0).toUpperCase()}
            </span>
          )}
          <span>
            <b className="block text-[17px]">{welcome.shopName}</b>
            <span className="text-[13px] text-fg-muted">{appConfig.shopHost(welcome.slug)}</span>
          </span>
        </div>
        <Thumbs welcome={welcome} />
        <div className="text-[14px] font-bold">{t('csReady')}</div>
        <List items={ready} icon="check" tone="text-primary" />
        <div className="text-[14px] font-bold">{t('csYours')}</div>
        <List items={[t('csYoursWallet'), t('csYoursCourier')]} icon="key" tone="text-[#b45309]" />
        <Button
          wide
          onClick={() => {
            setStep('terms');
          }}
        >
          {t('csStart')}
        </Button>
      </OnboardingFrame>
    );
  }

  function handleSubmit(event: SyntheticEvent<HTMLFormElement>): void {
    event.preventDefault();
    if (!agreed) return;
    if (!passesEveryRule(check)) {
      setRulesError(t('pwRulesNotMet'));
      return;
    }
    setRulesError(null);
    save.mutate({ newPassword: password, acceptTerms: true });
  }

  return (
    <OnboardingFrame title={t('csTermsTitle')} lead={t('csTermsLead')}>
      <form className="flex flex-col gap-3.5" onSubmit={handleSubmit} noValidate>
        <Field
          label={t('pwNew')}
          name="newPassword"
          type="password"
          maxLength={PASSWORD_MAX_LENGTH}
          autoComplete="new-password"
          value={password}
          error={rulesError}
          suffix={
            <span className="text-fg-muted">
              <Icon name="lock" size={16} />
            </span>
          }
          onChange={(event) => {
            setPassword(event.target.value);
            setRulesError(null);
          }}
        />
        {/* Named deviation from the sketch: the three rules show as they are typed, as on every password screen. */}
        <PasswordRules check={check} />
        <div className="flex flex-col gap-1">
          <label className="flex cursor-pointer items-start gap-2.5 text-[14px] leading-[1.5] [&_a]:text-primary [&_a]:underline">
            <span className="pt-px">
              <CheckBox
                checked={agreed}
                onChange={() => {
                  setAgreed(!agreed);
                }}
              />
            </span>
            <span>
              <Trans
                t={t}
                i18nKey="csTerms"
                components={{
                  terms: (
                    <a href={appConfig.termsUrl()} target="_blank" rel="noopener noreferrer" />
                  ),
                  privacy: (
                    <a href={appConfig.privacyUrl()} target="_blank" rel="noopener noreferrer" />
                  ),
                }}
              />
            </span>
          </label>
          {agreed ? null : (
            <p role="alert" className="text-[14px] text-danger">
              {t('termsNeeded')}
            </p>
          )}
        </div>
        <p className="text-[13px] text-fg-muted">{t('csTermsNote')}</p>
        {save.isError ? <ErrorBanner error={save.error} /> : null}
        <Button type="submit" wide busy={save.isPending} disabled={!agreed}>
          {t('csTake')}
        </Button>
      </form>
    </OnboardingFrame>
  );
}

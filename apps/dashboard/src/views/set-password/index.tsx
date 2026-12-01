import { useState, type SyntheticEvent } from 'react';
import { PASSWORD_MAX_LENGTH } from '@lytronix/validators';
import { useNavigate, useSearch } from '@tanstack/react-router';
import { useTranslation } from 'react-i18next';
import { RECOVERY_NOTE_KEY, useSetPassword } from '@/api/auth';
import { useHandoverWelcome } from '@/api/setup';
import { ErrorBanner } from '@/components/error-banner';
import { OnboardingFrame, Spinner } from '@/components/onboarding/frame';
import { Notice } from '@/components/onboarding/notice';
import { PasswordRules } from '@/components/onboarding/password-rules';
import { Button } from '@/components/ui/button';
import { Field } from '@/components/ui/field';
import { checkPassword, passesEveryRule } from '@/lib/password-rules';
import { HandoverFirst } from './handover-first';

function readRecoveryNote(): boolean {
  try {
    return sessionStorage.getItem(RECOVERY_NOTE_KEY) === 'facebook-only';
  } catch {
    return false;
  }
}

/**
 * Step 3 (AUTH-19, 20, 27, 28; the prototype's `ux-password`, then the onboarding ease's `oe-password`): a new owner
 * may set a password, with the three rules checked as they type, or tap পরে করব and go on to the shop type, signing in
 * by code until one is set (the owner, 2026-11-30; ONBOARDING-FLOW-DESIGN §7.2). After a reset (AUTH-19) the session
 * must set one, with no পরে করব, and the owner's steps are over. A Facebook-only account is told that Facebook is its
 * only way back in.
 */
export function SetPassword(): React.JSX.Element {
  const { t } = useTranslation('onboarding');
  const search = useSearch({ from: '/set-password' });
  // OPERATOR-CREATED-SHOPS-PLAN CS-8: the first sign-in to a shop Lytro set up welcomes its seller and takes the terms.
  const welcome = useHandoverWelcome(search.required);
  if (search.required && welcome.isPending) {
    return (
      <OnboardingFrame title={t('pwTitleReq')}>
        <Spinner />
      </OnboardingFrame>
    );
  }
  if (welcome.data?.termsOwed === true) return <HandoverFirst welcome={welcome.data} />;
  return <OwnPassword required={search.required} />;
}

function OwnPassword({ required }: { required: boolean }): React.JSX.Element {
  const { t } = useTranslation('onboarding');
  const navigate = useNavigate();
  const search = { required };
  const [password, setPassword] = useState('');
  const [rulesError, setRulesError] = useState<string | null>(null);
  const facebookOnly = readRecoveryNote();
  const check = checkPassword(password);

  const goOn = (): void => {
    void navigate({ to: search.required ? '/shops' : '/set-up' });
  };
  const save = useSetPassword(goOn);

  function handleSubmit(event: SyntheticEvent<HTMLFormElement>): void {
    event.preventDefault();
    if (!passesEveryRule(check)) {
      setRulesError(t('pwRulesNotMet'));
      return;
    }
    setRulesError(null);
    save.mutate(password);
  }

  return (
    <OnboardingFrame
      step={search.required ? undefined : 2}
      title={search.required ? t('pwTitleReq') : t('pwTitle')}
      lead={search.required ? t('pwLeadReq') : t('pwLead')}
    >
      {facebookOnly ? <Notice tone="warn">{t('fbOnly')}</Notice> : null}
      <form className="flex flex-col gap-3.5" onSubmit={handleSubmit} noValidate>
        <Field
          label={t('pwNew')}
          name="newPassword"
          type="password"
          maxLength={PASSWORD_MAX_LENGTH}
          autoComplete="new-password"
          value={password}
          error={rulesError}
          onChange={(event) => {
            setPassword(event.target.value);
            setRulesError(null);
          }}
        />
        <PasswordRules check={check} />
        {save.isError ? <ErrorBanner error={save.error} /> : null}
        <Button type="submit" wide busy={save.isPending}>
          {t('pwSave')}
        </Button>
        {search.required ? null : (
          <>
            <Button
              tone="outline"
              wide
              className="-mt-1"
              onClick={() => {
                void navigate({ to: '/set-up' });
              }}
            >
              {t('pwLater')}
            </Button>
            <p className="-mt-0.5 text-[14px] text-fg-muted">{t('pwLaterNote')}</p>
          </>
        )}
      </form>
    </OnboardingFrame>
  );
}

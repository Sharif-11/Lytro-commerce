import { useState, type SyntheticEvent } from 'react';
import { Navigate, useNavigate } from '@tanstack/react-router';
import { useQueryClient } from '@tanstack/react-query';
import { Trans, useTranslation } from 'react-i18next';
import { NAME_MAX_LENGTH, usableShopAddress } from '@lytronix/validators';
import { ApiClientError } from '@lytronix/api-client';
import { useCreateShop } from '@/api/auth';
import { ME_QUERY_KEY, useMe } from '@/api/me';
import { useAddressCheck } from '@/api/shop-setup';
import { ErrorBanner } from '@/components/error-banner';
import { OnboardingFrame } from '@/components/onboarding/frame';
import { Notice } from '@/components/onboarding/notice';
import { Button } from '@/components/ui/button';
import { Field } from '@/components/ui/field';
import { useDebouncedValue } from '@/hooks/use-debounced-value';
import { appConfig } from '@/lib/app-config';
import { shopSlug } from '@/lib/slug';
import { signUpIntent } from '@/session/sign-up-intent';

// How long typing rests before the link is asked about (AUTH-11's live verdict).
const TYPING_REST_MS = 400;

/** Four digits for a link made from a name with no usable letters ("shop-0427"), drawn once per visit. */
function fourDigits(): string {
  return String(Math.floor(Math.random() * 10_000)).padStart(4, '0');
}

/**
 * Step 2 (AUTH-10, 23, 28, 30; ONBOARDING-FLOW-DESIGN §7.2, the sketch's `oe-create`, the owner 2026-11-30): the shop's
 * name in any script and the owner's name, and no link field. The link is made from the name (its Bangla written in
 * English letters, #458) or from the address claimed on the website, finished by the shared rule when it is too short,
 * and asked about as the owner pauses: a taken or reserved one shows the server's next free one. The line under the
 * name shows it as it will be; the server keeps that link, or quietly takes the next free one if it went meanwhile. A
 * refusal keeps everything typed (AUTH-30); an owner whose earlier shop was deleted is told its balance comes along
 * (LIF-21). An account with no phone gives one first (AUTH-28, TVR-01).
 */
export function CreateShop(): React.JSX.Element {
  const { t } = useTranslation('onboarding');
  const me = useMe();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const claimed = signUpIntent.read().shop;
  const [digits] = useState(fourDigits);
  const [shopName, setShopName] = useState('');
  const [ownerName, setOwnerName] = useState('');
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  const named = shopName.trim() !== '' || claimed !== null;
  const link = usableShopAddress(claimed ?? shopSlug.suggest(shopName), digits);
  const settled = useDebouncedValue(link, TYPING_REST_MS);
  const check = useAddressCheck(settled, { enabled: named && shopSlug.isWellFormed(settled) });
  const create = useCreateShop();

  // The server's verdict on the link as it now stands: free, or its next free one.
  const verdict = check.data && settled === link ? check.data : null;
  const shown = verdict?.available === false && verdict.suggestion ? verdict.suggestion : link;

  function handleSubmit(event: SyntheticEvent<HTMLFormElement>): void {
    event.preventDefault();
    const errors: Record<string, string> = {};
    if (shopName.trim() === '') errors.shopName = t('required');
    if (ownerName.trim() === '') errors.ownerName = t('required');
    setFieldErrors(errors);
    if (Object.keys(errors).length > 0) return;
    create.mutate(
      { ownerName: ownerName.trim(), shopName: shopName.trim(), address: shown },
      {
        onError: (error) => {
          // The phone step was left by another way in: the server sends them back to it.
          if (error instanceof ApiClientError && error.details.next === 'verify-phone') {
            void queryClient.invalidateQueries({ queryKey: ME_QUERY_KEY, exact: true });
            void navigate({ to: '/verify-phone' });
          }
        },
      },
    );
  }

  const failure = create.error instanceof ApiClientError ? create.error : null;
  const refused = failure?.code === 'rate_limited' || failure?.code === 'forbidden';
  const otherFailure = create.isError && !refused;

  if (me.data?.needsPhone) return <Navigate to="/verify-phone" replace />;

  return (
    <OnboardingFrame step={1} title={t('csTitle')} lead={t('csLead')}>
      <form className="flex flex-col gap-3.5" onSubmit={handleSubmit} noValidate>
        {me.data?.hasDeletedShop ? <Notice tone="info">{t('csReturning')}</Notice> : null}
        <Field
          label={t('csName')}
          name="shopName"
          autoComplete="organization"
          maxLength={NAME_MAX_LENGTH}
          value={shopName}
          error={fieldErrors.shopName}
          help={t('csNameHelp', { max: NAME_MAX_LENGTH })}
          onChange={(event) => {
            setShopName(event.target.value);
          }}
        />
        {named ? (
          <p className="num -mt-1 mb-1 text-[14px] text-fg-muted" data-testid="shop-link-line">
            <Trans
              t={t}
              i18nKey="csLinkWillBe"
              values={{ host: appConfig.shopHost(shown) }}
              components={{ b: <b className="break-all text-fg" /> }}
            />
          </p>
        ) : null}
        <Field
          label={t('csOwner')}
          name="ownerName"
          autoComplete="name"
          maxLength={NAME_MAX_LENGTH}
          value={ownerName}
          error={fieldErrors.ownerName}
          onChange={(event) => {
            setOwnerName(event.target.value);
          }}
        />
        {refused ? <Notice tone="warn">{t('csRefused')}</Notice> : null}
        {otherFailure ? <ErrorBanner error={create.error} /> : null}
        <Button type="submit" wide busy={create.isPending}>
          {t('csSubmit')}
        </Button>
      </form>
    </OnboardingFrame>
  );
}

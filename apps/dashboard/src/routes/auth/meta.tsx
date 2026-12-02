import { createFileRoute, useNavigate } from '@tanstack/react-router';
import { useEffect } from 'react';
import { z } from 'zod';

// FACEBOOK-CONNECT-PLAN FC-1: Meta's window sends the browser back here (OAUTH_CALLBACK_BASE + /auth/meta). The state
// starts with the shop's link, so the code and state go on to that shop's Facebook ও Meta page, which hands them to
// the server; the server checks the state belongs to that shop and person.
const searchSchema = z.object({
  code: z.string().max(2048).optional(),
  state: z.string().max(200).optional(),
});

function MetaReturnPage(): React.JSX.Element {
  const { code, state } = Route.useSearch();
  const navigate = useNavigate();
  useEffect(() => {
    const shop = state?.split('~')[0] ?? '';
    if (!code || !state || !/^[a-z0-9-]{1,63}$/.test(shop)) {
      void navigate({ to: '/' });
      return;
    }
    void navigate({
      to: '/$shop/settings/meta',
      params: { shop },
      search: { fbcode: code, fbstate: state },
      replace: true,
    });
  }, [code, state, navigate]);
  return <div className="min-h-dvh bg-page" />;
}

export const Route = createFileRoute('/auth/meta')({
  validateSearch: searchSchema,
  component: MetaReturnPage,
});

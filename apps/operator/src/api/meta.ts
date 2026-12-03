import { useMutation, useQuery } from '@tanstack/react-query';
import type { MetaAppCheckCode, OperatorMetaConnectionView } from '@lytronix/validators';
import { operatorSession } from '@/session/operator-session';

/** FACEBOOK-CONNECT-PLAN FC-40: Lytro's Meta app checked with Meta; a result code, never the secret. */
export function useMetaAppCheck() {
  return useMutation({
    mutationFn: () =>
      operatorSession.client.post<{ code: MetaAppCheckCode }>('/operator/meta/check'),
  });
}

/** FC-41: a shop's Facebook connection, read-only. */
export function useShopMetaConnection(tenantId: string) {
  return useQuery({
    queryKey: ['operator-meta-connection', tenantId],
    queryFn: () =>
      operatorSession.client.get<OperatorMetaConnectionView>(`/operator/meta/tenants/${tenantId}`),
  });
}

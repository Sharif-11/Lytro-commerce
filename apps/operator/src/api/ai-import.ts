import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type {
  AiImportReportView,
  AiImportSettingsInput,
  AiImportSettingsView,
} from '@lytronix/validators';
import { operatorSession } from '@/session/operator-session';

const KEY = ['operator-ai-import'] as const;

/** FACEBOOK-CONNECT-PLAN FC-42, FC-65: the AI import's settings, with this month's spend against the cap. */
export function useAiImportSettings() {
  return useQuery({
    queryKey: KEY,
    queryFn: () => operatorSession.client.get<AiImportSettingsView>('/operator/ai-import'),
  });
}

/** FC-42: saved together; each change in the platform audit log. */
export function useSaveAiImportSettings() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: AiImportSettingsInput) =>
      operatorSession.client.put<AiImportSettingsView>('/operator/ai-import', input),
    onSuccess: (data) => {
      queryClient.setQueryData(KEY, data);
    },
  });
}

/** FC-44: one month's spend, per shop. */
export function useAiImportReport(month: string | undefined) {
  return useQuery({
    queryKey: [...KEY, 'report', month ?? 'now'],
    queryFn: () =>
      operatorSession.client.get<AiImportReportView>(
        `/operator/ai-import/report${month ? `?month=${month}` : ''}`,
      ),
  });
}

import { createFileRoute } from '@tanstack/react-router';
import { AiImportSettingsView } from '@/views/ai-import/ai-import-settings';

// FACEBOOK-CONNECT-PLAN FC-42 (the sketch's `fcc-ai-settings`): the AI that reads Facebook posts, its rates and the cap.
export const Route = createFileRoute('/_console/settings_/ai-import')({
  component: AiImportSettingsView,
});

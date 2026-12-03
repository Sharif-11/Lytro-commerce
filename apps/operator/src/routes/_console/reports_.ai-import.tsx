import { createFileRoute } from '@tanstack/react-router';
import { AiImportReportPage } from '@/views/ai-import/ai-import-report';

// FACEBOOK-CONNECT-PLAN FC-44 (the sketch's `fcc-ai-report`): AI import spend, real cost against what was charged.
export const Route = createFileRoute('/_console/reports_/ai-import')({
  component: AiImportReportPage,
});

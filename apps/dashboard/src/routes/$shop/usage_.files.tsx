import { createFileRoute } from '@tanstack/react-router';
import { z } from 'zod';
import { BiggestFilesView } from '@/views/usage/files';

// OVER-QUOTA-ORDERS-DESIGN OQ-D9 ("বড় ফাইলগুলো", the sketch's `oq-files`): the shop's files, the biggest first, under
// Usage. ?plan=<id> is the plan whose storage the extra is counted against (a smaller plan's card leads here).
export const Route = createFileRoute('/$shop/usage_/files')({
  validateSearch: z.object({ plan: z.string().optional().catch(undefined) }),
  staticData: { screen: { hub: 'money', section: 'usage', title: 'secUsage' } },
  component: FilesRoute,
});

function FilesRoute(): React.JSX.Element {
  const { plan } = Route.useSearch();
  return <BiggestFilesView planId={plan ?? null} />;
}

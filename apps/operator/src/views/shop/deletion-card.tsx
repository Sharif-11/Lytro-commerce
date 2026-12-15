import { useQuery } from '@tanstack/react-query';
import { ConsoleCard } from '@/components/ui/console-page';
import { formatDay } from '@/lib/format';
import { operatorSession } from '@/session/operator-session';

interface ShopDeletion {
  deletion: {
    requestedAt: string;
    deletesAt: string;
    cancelledAt: string | null;
    doneAt: string | null;
  } | null;
}

/**
 * PLAY-RELEASE-PLAN §1.2: read only. When the shop's owner asked to delete their account, the console says so --
 * scheduled for a day, cancelled, or done -- and nothing here changes it. No card at all for a shop never asked about.
 */
export function DeletionCard({ shopId }: { shopId: string }): React.JSX.Element | null {
  const read = useQuery({
    queryKey: ['shop', shopId, 'account-deletion'],
    queryFn: () =>
      operatorSession.client.get<ShopDeletion>(`/operator/tenants/${shopId}/account-deletion`),
  });
  const deletion = read.data?.deletion ?? null;
  if (deletion === null) return null;
  const line =
    deletion.doneAt !== null
      ? `Deleted on ${formatDay(deletion.doneAt)}: the owner deleted their account.`
      : deletion.cancelledAt !== null
        ? `The owner asked to delete their account on ${formatDay(deletion.requestedAt)}, then cancelled on ${formatDay(deletion.cancelledAt)}.`
        : `Deletion scheduled on ${formatDay(deletion.deletesAt)}: the owner asked to delete their account on ${formatDay(deletion.requestedAt)}. The shop is offline; signing in and cancelling brings it back.`;
  return (
    <ConsoleCard
      className={deletion.doneAt === null && deletion.cancelledAt === null ? 'border-danger' : ''}
    >
      <h3 className="text-[15px] font-semibold">Account deletion</h3>
      <p className="mt-1 text-[14px] text-fg-muted">{line}</p>
    </ConsoleCard>
  );
}

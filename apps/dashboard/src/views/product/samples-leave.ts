import { useEffect, useRef } from 'react';
import { Permission } from '@lytronix/validators';
import { useRemoveSamples } from '@/api/samples';
import { allows } from '@/shell/hubs';
import { useShell } from '@/shell/shell-context';

/**
 * ONBOARDING-FLOW-DESIGN §7.10 (the owner, 2026-12-03: "When anyone land on product add screen all samples are deleted
 * automatically"): opening the add form, on the first landing or any later visit, takes the sample products away
 * for good -- once, silently, by the same DELETE /samples স্যাম্পল প্রোডাক্ট সরান uses. Only for someone who may manage
 * products, while the shop still shows them, and never in a Lytro setup session (the seller gets the shop with its
 * samples at hand-over). The form never waits on it; one that fails is tried again on the next visit.
 */
export function useSamplesLeaveOnAdd(adding: boolean): void {
  const { slug, tenant, viewer, setup } = useShell();
  const remove = useRemoveSamples(slug);
  const may =
    adding &&
    tenant.sampleProducts === true &&
    !setup &&
    allows(viewer, [Permission.ProductsManage]);
  const asked = useRef(false);
  useEffect(() => {
    if (!may || asked.current) return;
    asked.current = true;
    remove.mutate();
  }, [may, remove]);
}

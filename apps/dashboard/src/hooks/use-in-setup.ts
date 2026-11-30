import { useShell } from '@/shell/shell-context';

/** Whether this is a Lytro setup session (OPERATOR-CREATED-SHOPS-PLAN CS-4). */
export function useInSetup(): boolean {
  return Boolean(useShell().setup);
}

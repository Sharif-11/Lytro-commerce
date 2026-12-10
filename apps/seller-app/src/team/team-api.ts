import type { ApiClient } from '@lytronix/api-client';
import type {
  RoleBody,
  RoleSummary,
  StaffBody,
  StaffChange,
  StaffList,
  StaffMember,
  UsageSuggestions,
} from './model';

/**
 * E1 (F-03…F-06): the team's calls, each the one the dashboard makes for the same screen (apps/dashboard/src/api/staff.ts,
 * views/team): the people and their seats, the roles, adding, changing and resetting staff, and the usage's
 * suggestions for the seat-full dialog.
 */
export class TeamApi {
  constructor(private readonly api: ApiClient) {}

  staff(): Promise<StaffList> {
    return this.api.get<StaffList>('/staff');
  }

  roles(): Promise<RoleSummary[]> {
    return this.api.get<RoleSummary[]>('/roles');
  }

  /** STF-01: refused with `plan_limit_reached` when no seat is free. */
  addStaff(body: StaffBody): Promise<StaffMember> {
    return this.api.post<StaffMember>('/staff', body);
  }

  /** STF-03…STF-05: the name, the roles, or deactivating and reactivating (a seat is needed to come back). */
  changeStaff(id: string, change: StaffChange): Promise<StaffMember> {
    return this.api.patch<StaffMember>(`/staff/${encodeURIComponent(id)}`, change);
  }

  /** STF-13: a new first password; the member's sessions end and they choose their own next time. */
  resetPassword(id: string, newPassword: string): Promise<{ ok: true }> {
    return this.api.post<{ ok: true }>(`/staff/${encodeURIComponent(id)}/password`, {
      newPassword,
    });
  }

  addRole(body: RoleBody): Promise<RoleSummary> {
    return this.api.post<RoleSummary>('/roles', body);
  }

  changeRole(id: string, body: RoleBody): Promise<RoleSummary> {
    return this.api.patch<RoleSummary>(`/roles/${encodeURIComponent(id)}`, body);
  }

  /** STF-09: refused with 409 `conflict` and `holders` in the details while someone holds the role. */
  deleteRole(id: string): Promise<{ ok: true }> {
    return this.api.delete<{ ok: true }>(`/roles/${encodeURIComponent(id)}`);
  }

  /** STF-04: the ways to a seat GET /usage suggests, for whoever may pay. */
  usage(): Promise<UsageSuggestions> {
    return this.api.get<UsageSuggestions>('/usage');
  }
}

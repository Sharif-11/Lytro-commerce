import type { OverLimitYes } from '../over-quota/model';

/**
 * The team's shapes as the server answers them (apps/server/src/modules/staff/types/staff.ts and role.ts; the
 * dashboard's types/staff.ts mirrors them too).
 */

/** A member of the shop's team: the owner's own row, or a staff account with the roles it holds. */
export interface StaffMember {
  id: string;
  /** As the server keeps it, +8801XXXXXXXXX; null for an owner who signed up without one. */
  phone: string | null;
  name: string | null;
  isOwner: boolean;
  active: boolean;
  createdAt: string;
  /** STF-13, AUTH-31: the owner set the password and the member has not yet chosen their own. */
  mustSetPassword: boolean;
  roleIds: string[];
}

/** STF-02: seats in use (active people, the owner included) against the plan's; a null total is unlimited (PLN-19). */
export interface SeatUsage {
  used: number;
  total: number | null;
}

/** GET /staff. */
export interface StaffList {
  seats: SeatUsage;
  staff: StaffMember[];
}

/** GET /roles: a role, what it allows and how many hold it. */
export interface RoleSummary {
  id: string;
  name: string;
  permissions: string[];
  holders: number;
}

/** POST /staff (createStaffSchema): the phone as +8801XXXXXXXXX, the first password, a name if given, the roles. */
export interface StaffBody {
  phone: string;
  password: string;
  name?: string;
  roleIds: string[];
  /** Decision 22 (OQ-ST1): past the plan's seats, the seller's yes on the seat's sheet. */
  overLimit?: OverLimitYes;
}

/** PATCH /staff/:id (updateStaffSchema): any of the name, the roles and whether they may sign in. */
export interface StaffChange {
  name?: string | null;
  roleIds?: string[];
  active?: boolean;
  /** Decision 22: reactivating past the plan's seats is charged like adding someone (the same sheet's yes). */
  overLimit?: OverLimitYes;
}

/** POST and PATCH /roles. */
export interface RoleBody {
  name: string;
  permissions: string[];
}

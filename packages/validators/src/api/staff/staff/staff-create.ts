import { z } from 'zod';
import { NAME_MAX_LENGTH, PASSWORD_MAX_LENGTH, PASSWORD_MIN_LENGTH } from '../../../common/limits';
import { FieldProblemCode } from '../../../validation/field-problem';
import { overLimitField } from '../../billing/over-limit';

// POST staff: the owner adds a staff member with a phone and a password (STF-01). The phone is normalised on the server.
export const createStaffSchema = z.object({
  phone: z.string().trim().min(1).max(20),
  password: z.string().min(PASSWORD_MIN_LENGTH).max(PASSWORD_MAX_LENGTH),
  name: z.string().trim().min(1).max(NAME_MAX_LENGTH).optional(),
  roleIds: z.array(z.guid()).max(20).default([]),
  // Decision 22: the seller's yes on the seat sheet -- a staff member past the plan's seats, for these credits at most.
  overLimit: overLimitField,
});
export type CreateStaffInput = z.infer<typeof createStaffSchema>;

// PATCH staff/:id: deactivate or reactivate a staff member (STF-03, STF-04), change the roles they hold (STF-07), or
// rename them -- null clears the name, as an unnamed member was added.
export const updateStaffSchema = z
  .object({
    active: z.boolean().optional(),
    roleIds: z.array(z.guid()).max(20).optional(),
    name: z.string().trim().min(1).max(NAME_MAX_LENGTH).nullable().optional(),
    // Decision 22: reactivated past the plan's seats, the seller's yes on the seat sheet.
    overLimit: overLimitField,
  })
  .refine(
    (value) =>
      value.active !== undefined || value.roleIds !== undefined || value.name !== undefined,
    {
      message: 'nothing to change',
      params: { problem: FieldProblemCode.NothingToChange },
    },
  );
export type UpdateStaffInput = z.infer<typeof updateStaffSchema>;

// The staff id in PATCH staff/:id. Anything that is not an id is simply no such staff member.
export const staffIdSchema = z.guid();

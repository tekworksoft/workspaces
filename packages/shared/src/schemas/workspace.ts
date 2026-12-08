import { z } from 'zod';
import { METHODOLOGIES, ORGANIZATION_TYPES, TEAM_SIZES } from '../defaults.js';
import { INVITABLE_ROLES } from '../permissions.js';
import { isValidWorkspaceSlug } from '../utils/slug.js';

export const createWorkspaceSchema = z.object({
  name: z.string().trim().min(2).max(80),
  slug: z
    .string()
    .trim()
    .toLowerCase()
    .refine(isValidWorkspaceSlug, 'Use 3–48 lowercase letters, numbers or single hyphens'),
  organizationType: z.enum(ORGANIZATION_TYPES),
  teamSize: z.enum(TEAM_SIZES),
  timezone: z
    .string()
    .max(64)
    .refine((tz) => {
      try {
        new Intl.DateTimeFormat('en', { timeZone: tz });
        return true;
      } catch {
        return false;
      }
    }, 'Unknown timezone'),
  language: z.string().regex(/^[a-z]{2}(-[A-Z]{2})?$/),
  methodology: z.enum(METHODOLOGIES),
});
export type CreateWorkspaceInput = z.infer<typeof createWorkspaceSchema>;

export const inviteMembersSchema = z.object({
  invitations: z
    .array(
      z.object({
        email: z.email().max(254).toLowerCase(),
        role: z.enum(INVITABLE_ROLES),
      }),
    )
    .min(1)
    .max(50),
});
export type InviteMembersInput = z.infer<typeof inviteMembersSchema>;

export const acceptInvitationSchema = z.object({
  token: z.string().min(32).max(128),
});

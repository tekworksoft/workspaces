/**
 * Workspace permission catalog. Authorization is deny-by-default: a member can do
 * something only if their role grants the permission. Platform Super Admin rights
 * live in a separate table (`platform_admins`) and are never derived from these.
 */
export const PERMISSIONS = [
  'workspace.read',
  'workspace.update',
  'workspace.delete',
  'workspace.billing.manage',
  'workspace.branding.manage',
  'workspace.settings.manage',
  'members.read',
  'members.invite',
  'members.remove',
  'members.role.assign',
  'roles.manage',
  'projects.read',
  'projects.create',
  'projects.update',
  'projects.archive',
  'projects.delete',
  'projects.members.manage',
  'tasks.read',
  'tasks.create',
  'tasks.update',
  'tasks.update.assigned',
  'tasks.delete',
  'tasks.assign',
  'tasks.resolve',
  'tasks.review',
  'tasks.approve',
  'tasks.complete',
  'tasks.reopen',
  'comments.create',
  'comments.moderate',
  'attachments.upload',
  'sprints.manage',
  'time.track',
  'time.approve',
  'ai.use',
  'ai.settings.manage',
  'imports.run',
  'exports.run',
  'automation.manage',
  'reports.view',
  'audit.read',
] as const;

export type Permission = (typeof PERMISSIONS)[number];

export const SYSTEM_ROLES = ['owner', 'admin', 'project_manager', 'member', 'guest'] as const;
export type SystemRole = (typeof SYSTEM_ROLES)[number];

const ALL = new Set<Permission>(PERMISSIONS);

const OWNER_ONLY: ReadonlySet<Permission> = new Set<Permission>([
  'workspace.delete',
  'workspace.billing.manage',
]);

const MEMBER_PERMISSIONS: readonly Permission[] = [
  'workspace.read',
  'members.read',
  'projects.read',
  'tasks.read',
  'tasks.create',
  'tasks.update.assigned',
  'tasks.resolve',
  'tasks.complete',
  'comments.create',
  'attachments.upload',
  'time.track',
  'ai.use',
  'exports.run',
  'reports.view',
];

const PROJECT_MANAGER_PERMISSIONS: readonly Permission[] = [
  ...MEMBER_PERMISSIONS,
  'projects.create',
  'projects.update',
  'projects.archive',
  'projects.members.manage',
  'tasks.update',
  'tasks.delete',
  'tasks.assign',
  'tasks.review',
  'tasks.approve',
  'tasks.reopen',
  'sprints.manage',
  'time.approve',
  'imports.run',
];

export const SYSTEM_ROLE_PERMISSIONS: Readonly<Record<SystemRole, ReadonlySet<Permission>>> = {
  owner: ALL,
  admin: new Set([...ALL].filter((p) => !OWNER_ONLY.has(p))),
  project_manager: new Set(PROJECT_MANAGER_PERMISSIONS),
  member: new Set(MEMBER_PERMISSIONS),
  // Guests hold no projects.read: they only see projects they are explicitly added to.
  guest: new Set<Permission>(['workspace.read', 'comments.create']),
};

export function isPermission(value: string): value is Permission {
  return (PERMISSIONS as readonly string[]).includes(value);
}

export function hasPermission(granted: Iterable<Permission>, required: Permission): boolean {
  for (const p of granted) if (p === required) return true;
  return false;
}

/** Roles that may be granted through an invitation. Ownership is only ever transferred. */
export const INVITABLE_ROLES = ['admin', 'project_manager', 'member', 'guest'] as const;
export type InvitableRole = (typeof INVITABLE_ROLES)[number];

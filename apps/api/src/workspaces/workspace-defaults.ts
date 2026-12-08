import {
  DEFAULT_PRIORITIES,
  DEFAULT_STATUSES,
  DEFAULT_TASK_TYPES,
  DEFAULT_WORKFLOW_SETTINGS,
  SYSTEM_ROLE_PERMISSIONS,
  SYSTEM_ROLES,
  type SystemRole,
} from '@taskforge/shared';

const ROLE_NAMES: Record<SystemRole, string> = {
  owner: 'Owner',
  admin: 'Admin',
  project_manager: 'Project Manager',
  member: 'Team Member',
  guest: 'Guest',
};

/** Payload for app.create_workspace; the shared package is the single source of defaults. */
export function buildWorkspaceDefaults() {
  return {
    workflow: DEFAULT_WORKFLOW_SETTINGS,
    roles: SYSTEM_ROLES.map((key) => ({
      key,
      name: ROLE_NAMES[key],
      permissions: [...SYSTEM_ROLE_PERMISSIONS[key]].sort(),
    })),
    statuses: DEFAULT_STATUSES,
    priorities: DEFAULT_PRIORITIES,
    types: DEFAULT_TASK_TYPES,
  };
}

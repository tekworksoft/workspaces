import { INVITABLE_ROLES } from '@taskforge/shared';

export const ROLE_LABELS: Readonly<Record<string, string>> = {
  owner: 'Owner',
  admin: 'Admin',
  project_manager: 'Project manager',
  member: 'Member',
  guest: 'Guest',
};

export const ROLE_DESCRIPTIONS: Readonly<Record<string, string>> = {
  admin: 'Manages members, projects and settings. Cannot delete the workspace or change billing.',
  project_manager: 'Creates projects, manages sprints and approves resolutions.',
  member: 'Works on tasks, comments, tracks time and uses AI.',
  guest: 'Sees only what is shared with them and can comment.',
};

export const INVITE_ROLE_OPTIONS = INVITABLE_ROLES.map((r) => ({
  value: r,
  label: ROLE_LABELS[r] ?? r,
}));

export function roleLabel(role: string): string {
  return ROLE_LABELS[role] ?? role.replaceAll('_', ' ');
}

export const LIMIT_MESSAGES: Readonly<Record<string, { title: string; noun: string }>> = {
  SEAT_LIMIT_REACHED: {
    title: 'Your workspace has no seats left',
    noun: 'seats (members and pending invitations)',
  },
  PROJECT_LIMIT_REACHED: { title: 'Project limit reached', noun: 'projects' },
  ACTIVE_TASK_LIMIT_REACHED: { title: 'Active task limit reached', noun: 'active tasks' },
  'QUOTA_EXCEEDED:ai_request': {
    title: 'Monthly AI requests used up',
    noun: 'AI requests this month',
  },
  'QUOTA_EXCEEDED:ai_document_analysis': {
    title: 'Document analyses used up',
    noun: 'document analyses this month',
  },
  'QUOTA_EXCEEDED:import': { title: 'Monthly imports used up', noun: 'imports this month' },
  'QUOTA_EXCEEDED:export': { title: 'Monthly exports used up', noun: 'exports this month' },
  STORAGE_LIMIT_REACHED: { title: 'File storage is full', noun: 'file storage' },
  IMPORT_TOO_LARGE: { title: 'This import is too large for your plan', noun: 'rows per import' },
};

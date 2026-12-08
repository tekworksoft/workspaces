export const ACTIVITY_SOURCES = ['user', 'automation', 'import', 'ai', 'system'] as const;
export type ActivitySource = (typeof ACTIVITY_SOURCES)[number];

export const TASK_ACTIVITY_ACTIONS = [
  'task.created',
  'task.title_changed',
  'task.description_changed',
  'task.status_changed',
  'task.priority_changed',
  'task.type_changed',
  'task.assignee_added',
  'task.assignee_removed',
  'task.due_date_changed',
  'task.start_date_changed',
  'task.estimate_changed',
  'task.story_points_changed',
  'task.sprint_changed',
  'task.moved',
  'task.comment_added',
  'task.attachment_added',
  'task.attachment_removed',
  'task.checklist_updated',
  'task.subtask_created',
  'task.time_logged',
  'task.work_started',
  'task.resolved',
  'task.resolution_reviewed',
  'task.approved',
  'task.changes_requested',
  'task.completed',
  'task.reopened',
  'task.description_restored',
  'task.ai_change_accepted',
  'task.imported',
  'task.exported',
  'task.deleted',
] as const;
export type TaskActivityAction = (typeof TASK_ACTIVITY_ACTIONS)[number];

export interface ActivityEntry {
  id: string;
  workspaceId: string;
  taskId: string;
  actorId: string | null;
  actorName: string | null;
  actorAvatarUrl: string | null;
  action: TaskActivityAction;
  source: ActivitySource;
  field: string | null;
  oldValue: unknown;
  newValue: unknown;
  metadata: Record<string, unknown>;
  createdAt: string;
}

const LABELS: Partial<Record<TaskActivityAction, string>> = {
  'task.created': 'created this task',
  'task.title_changed': 'changed the title',
  'task.description_changed': 'updated the description',
  'task.status_changed': 'changed the status',
  'task.priority_changed': 'changed the priority',
  'task.assignee_added': 'added an assignee',
  'task.assignee_removed': 'removed an assignee',
  'task.due_date_changed': 'changed the due date',
  'task.comment_added': 'commented',
  'task.attachment_added': 'attached a file',
  'task.attachment_removed': 'removed an attachment',
  'task.work_started': 'started working on this task',
  'task.resolved': 'resolved this task',
  'task.approved': 'approved the resolution',
  'task.changes_requested': 'requested changes to the resolution',
  'task.completed': 'completed this task',
  'task.reopened': 'reopened this task',
  'task.ai_change_accepted': 'accepted an AI suggestion',
  'task.description_restored': 'restored an earlier description',
  'task.type_changed': 'changed the type',
  'task.start_date_changed': 'changed the start date',
  'task.estimate_changed': 'changed the estimate',
  'task.story_points_changed': 'changed the story points',
  'task.sprint_changed': 'moved this task to another sprint',
  'task.moved': 'moved this task',
  'task.checklist_updated': 'updated the checklist',
  'task.subtask_created': 'added a subtask',
  'task.time_logged': 'logged time',
  'task.resolution_reviewed': 'reviewed the resolution',
  'task.imported': 'imported this task',
  'task.exported': 'exported this task',
  'task.deleted': 'deleted this task',
};

export function describeActivity(action: TaskActivityAction): string {
  return LABELS[action] ?? action.replace(/^task\./, '').replaceAll('_', ' ');
}

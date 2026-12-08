export type StatusCategory = 'backlog' | 'todo' | 'in_progress' | 'review' | 'done' | 'cancelled';

export interface DefaultStatus {
  key: string;
  name: string;
  category: StatusCategory;
  color: string;
}

export const DEFAULT_STATUSES: readonly DefaultStatus[] = [
  { key: 'new', name: 'New', category: 'backlog', color: '#64748b' },
  { key: 'backlog', name: 'Backlog', category: 'backlog', color: '#94a3b8' },
  { key: 'todo', name: 'To Do', category: 'todo', color: '#3b82f6' },
  { key: 'in_progress', name: 'In Progress', category: 'in_progress', color: '#8b5cf6' },
  { key: 'in_review', name: 'In Review', category: 'review', color: '#f59e0b' },
  { key: 'testing', name: 'Testing', category: 'review', color: '#06b6d4' },
  { key: 'blocked', name: 'Blocked', category: 'in_progress', color: '#ef4444' },
  { key: 'on_hold', name: 'On Hold', category: 'in_progress', color: '#a3a3a3' },
  { key: 'resolved', name: 'Resolved', category: 'review', color: '#22c55e' },
  { key: 'completed', name: 'Completed', category: 'done', color: '#16a34a' },
  { key: 'reopened', name: 'Reopened', category: 'todo', color: '#f97316' },
  { key: 'cancelled', name: 'Cancelled', category: 'cancelled', color: '#525252' },
];

export interface DefaultPriority {
  key: string;
  name: string;
  rank: number;
  color: string;
}

export const DEFAULT_PRIORITIES: readonly DefaultPriority[] = [
  { key: 'critical', name: 'Critical', rank: 0, color: '#b91c1c' },
  { key: 'urgent', name: 'Urgent', rank: 1, color: '#ef4444' },
  { key: 'high', name: 'High', rank: 2, color: '#f97316' },
  { key: 'medium', name: 'Medium', rank: 3, color: '#eab308' },
  { key: 'low', name: 'Low', rank: 4, color: '#22c55e' },
  { key: 'none', name: 'No Priority', rank: 5, color: '#94a3b8' },
];

export interface DefaultTaskType {
  key: string;
  name: string;
  icon: string;
  color: string;
}

export const DEFAULT_TASK_TYPES: readonly DefaultTaskType[] = [
  { key: 'task', name: 'Task', icon: 'square-check', color: '#3b82f6' },
  { key: 'bug', name: 'Bug', icon: 'bug', color: '#ef4444' },
  { key: 'story', name: 'Story', icon: 'bookmark', color: '#22c55e' },
  { key: 'epic', name: 'Epic', icon: 'zap', color: '#8b5cf6' },
  { key: 'feature', name: 'Feature', icon: 'sparkles', color: '#06b6d4' },
  { key: 'improvement', name: 'Improvement', icon: 'trending-up', color: '#f59e0b' },
  { key: 'subtask', name: 'Subtask', icon: 'list-tree', color: '#64748b' },
];

export const METHODOLOGIES = ['kanban', 'scrum', 'agile', 'waterfall', 'custom'] as const;
export type Methodology = (typeof METHODOLOGIES)[number];

export const ORGANIZATION_TYPES = [
  'software',
  'marketing',
  'agency',
  'education',
  'finance',
  'hr',
  'operations',
  'nonprofit',
  'personal',
  'other',
] as const;

export const TEAM_SIZES = ['1', '2-5', '6-15', '16-50', '51-200', '201+'] as const;

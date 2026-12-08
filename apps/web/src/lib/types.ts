import type {
  ActivitySource,
  AiSuggestion,
  Permission,
  PlanCode,
  ProjectSettings,
  ResolutionState,
  RichTextNode,
  StatusCategory,
  UsageSummary,
  WorkflowSettings,
} from '@taskforge/shared';

export interface Workspace {
  id: string;
  slug: string;
  name: string;
  logoPath: string | null;
  role: string;
  permissions: Permission[];
  planCode: PlanCode;
  timezone: string;
  methodology: string;
}

export interface SeatUsage {
  used: number;
  limit: number | null;
  activeMembers: number;
  pendingInvitations: number;
}

export interface EntitlementsResponse {
  entitlements: Record<string, unknown>;
  usage: {
    aiRequests: UsageSummary;
    aiDocumentAnalyses: UsageSummary;
    storage?: { used: number; limit: number | null };
  };
}

export interface Member {
  userId: string;
  displayName: string;
  email: string;
  avatarUrl: string | null;
  role: string;
  roleName: string;
  status: string;
  joinedAt: string;
}

export interface Invitation {
  id: string;
  email: string;
  role: string;
  status: string;
  expiresAt: string;
  createdAt: string;
}

export interface Project {
  id: string;
  workspaceId: string;
  key: string;
  name: string;
  description: RichTextNode | null;
  color: string | null;
  isPrivate: boolean;
  status: string;
  startDate: string | null;
  endDate: string | null;
  icon: string | null;
  createdAt: string;
  taskCount: number;
  completedCount: number;
  settings: ProjectSettings;
  activeSprint: { id: string; name: string; endDate: string | null } | null;
}

export interface Sprint {
  id: string;
  projectId: string;
  name: string;
  goal: string | null;
  status: 'planned' | 'active' | 'completed';
  startDate: string | null;
  endDate: string | null;
  completedAt: string | null;
  createdAt: string;
  taskCount: number;
  doneCount: number;
  points: number;
  donePoints: number;
}

export interface Assignee {
  userId: string;
  displayName: string;
  avatarUrl: string | null;
}

export interface Task {
  id: string;
  workspaceId: string;
  projectId: string;
  projectKey: string;
  number: number;
  displayId: string;
  parentTaskId: string | null;
  title: string;
  typeKey: string;
  statusKey: string;
  priorityKey: string;
  startDate: string | null;
  dueDate: string | null;
  estimateMinutes: number | null;
  storyPoints: number | null;
  sprintId: string | null;
  labels: string[];
  position: number;
  resolutionState: ResolutionState;
  version: number;
  startedAt: string | null;
  completedAt: string | null;
  createdAt: string;
  updatedAt: string;
  createdBy: string;
  assignees: Assignee[];
  subtaskCount: number;
  commentCount: number;
}

export interface ChecklistItem {
  id: string;
  text: string;
  isDone: boolean;
  position: number;
}

export interface Resolution {
  id: string;
  state: 'submitted' | 'approved' | 'changes_requested' | 'superseded';
  summary: RichTextNode;
  rootCause: RichTextNode | null;
  changes: RichTextNode | null;
  testing: RichTextNode | null;
  remainingConcerns: RichTextNode | null;
  links: { kind: string; url: string; label?: string }[];
  hasTestingEvidence: boolean;
  submittedBy: string;
  reviewedBy: string | null;
  reviewComment: RichTextNode | null;
  createdAt: string;
  reviewedAt: string | null;
}

export interface TaskDetail extends Task {
  description: RichTextNode | null;
  checklist: ChecklistItem[] | null;
  resolution: Resolution | null;
}

export interface WorkflowConfig {
  statuses: {
    key: string;
    name: string;
    category: StatusCategory;
    color: string;
    position: number;
  }[];
  priorities: { key: string; name: string; rank: number; color: string }[];
  types: { key: string; name: string; icon: string; color: string }[];
  workflow: Partial<WorkflowSettings> | null;
}

export interface Activity {
  id: string;
  actorId: string | null;
  actorName: string | null;
  actorAvatarUrl: string | null;
  action: string;
  source: ActivitySource;
  field: string | null;
  oldValue: unknown;
  newValue: unknown;
  metadata: Record<string, unknown> | null;
  createdAt: string;
}

export interface DescriptionVersion {
  id: string;
  content: RichTextNode;
  contentText: string;
  authorId: string | null;
  authorName: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface Comment {
  id: string;
  parentCommentId: string | null;
  authorId: string;
  authorName: string;
  authorAvatarUrl: string | null;
  body: RichTextNode;
  editedAt: string | null;
  createdAt: string;
}

export interface AiConversation {
  id: string;
  title: string | null;
  visibility: 'private' | 'shared';
  ownerId: string;
  ownerName?: string;
  createdAt: string;
  updatedAt?: string;
}

export interface AiMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  quickAction: string | null;
  suggestions: AiSuggestion[];
  status: 'pending' | 'streaming' | 'complete' | 'failed' | 'cancelled';
  errorCode: string | null;
  createdAt: string;
}

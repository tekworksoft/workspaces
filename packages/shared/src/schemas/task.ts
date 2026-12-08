import { z } from 'zod';
import { isoDate, richTextDoc, uuid } from './common.js';

export const PROJECT_ICONS = [
  'folder',
  'rocket',
  'code',
  'bug',
  'palette',
  'megaphone',
  'briefcase',
  'graduation-cap',
  'heart',
  'shopping-cart',
  'wrench',
  'book',
] as const;
export type ProjectIcon = (typeof PROJECT_ICONS)[number];

export const BOARD_GROUP_BY = ['none', 'assignee', 'priority', 'type'] as const;
export const CARD_FIELDS = [
  'priority',
  'assignees',
  'dueDate',
  'labels',
  'type',
  'storyPoints',
  'counts',
] as const;

/** Per-project board configuration; every field has a default so partial objects are valid. */
export const projectSettingsSchema = z
  .object({
    methodology: z.enum(['kanban', 'scrum']).default('kanban'),
    hiddenStatuses: z.array(z.string().max(40)).max(50).default([]),
    hideEmptyColumns: z.boolean().default(false),
    groupBy: z.enum(BOARD_GROUP_BY).default('none'),
    cardFields: z
      .array(z.enum(CARD_FIELDS))
      .max(CARD_FIELDS.length)
      .default([...CARD_FIELDS]),
    wipLimits: z.record(z.string().max(40), z.number().int().min(1).max(999)).default({}),
    compactCards: z.boolean().default(false),
  })
  .strict();
export type ProjectSettings = z.infer<typeof projectSettingsSchema>;

export function readProjectSettings(value: unknown): ProjectSettings {
  const parsed = projectSettingsSchema.safeParse(value ?? {});
  return parsed.success ? parsed.data : projectSettingsSchema.parse({});
}

export const PROJECT_TEMPLATES = {
  kanban: {
    label: 'Kanban',
    description: 'Continuous flow with columns',
    settings: { methodology: 'kanban' },
  },
  scrum: {
    label: 'Scrum',
    description: 'Sprints, backlog and story points',
    settings: { methodology: 'scrum', hiddenStatuses: ['new'] },
  },
  bugs: {
    label: 'Bug tracking',
    description: 'Triage, fix and verify issues',
    settings: {
      methodology: 'kanban',
      groupBy: 'priority',
      hiddenStatuses: ['backlog', 'on_hold'],
    },
  },
  simple: {
    label: 'Simple to-do',
    description: 'Just To Do, In Progress and Done',
    settings: {
      methodology: 'kanban',
      hiddenStatuses: [
        'new',
        'backlog',
        'in_review',
        'testing',
        'blocked',
        'on_hold',
        'resolved',
        'reopened',
        'cancelled',
      ],
      compactCards: true,
    },
  },
} as const satisfies Record<
  string,
  { label: string; description: string; settings: Partial<ProjectSettings> }
>;
export type ProjectTemplate = keyof typeof PROJECT_TEMPLATES;

export const createProjectSchema = z.object({
  name: z.string().trim().min(1).max(120),
  key: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z][A-Z0-9]{1,9}$/, 'Use 2–10 letters or digits, starting with a letter'),
  description: richTextDoc.optional(),
  color: z
    .string()
    .regex(/^#[0-9a-fA-F]{6}$/)
    .optional(),
  isPrivate: z.boolean().default(false),
  startDate: isoDate.optional(),
  endDate: isoDate.optional(),
  icon: z.enum(PROJECT_ICONS).default('folder'),
  template: z.enum(['kanban', 'scrum', 'bugs', 'simple']).default('kanban'),
});
export type CreateProjectInput = z.infer<typeof createProjectSchema>;

export const updateProjectSchema = z
  .object({
    name: z.string().trim().min(1).max(120),
    description: richTextDoc.nullable(),
    color: z.string().regex(/^#[0-9a-fA-F]{6}$/),
    icon: z.enum(PROJECT_ICONS),
    isPrivate: z.boolean(),
    startDate: isoDate.nullable(),
    endDate: isoDate.nullable(),
    settings: projectSettingsSchema,
  })
  .partial()
  .strict();
export type UpdateProjectInput = z.infer<typeof updateProjectSchema>;

export const createSprintSchema = z.object({
  name: z.string().trim().min(1).max(120),
  goal: z.string().trim().max(2000).optional(),
  startDate: isoDate.optional(),
  endDate: isoDate.optional(),
});
export type CreateSprintInput = z.infer<typeof createSprintSchema>;

export const updateSprintSchema = z
  .object({
    name: z.string().trim().min(1).max(120),
    goal: z.string().trim().max(2000).nullable(),
    startDate: isoDate.nullable(),
    endDate: isoDate.nullable(),
  })
  .partial()
  .strict();
export type UpdateSprintInput = z.infer<typeof updateSprintSchema>;

export const startSprintSchema = z.object({
  startDate: isoDate.optional(),
  endDate: isoDate.optional(),
});
export const completeSprintSchema = z.object({ moveToSprintId: uuid.nullable().default(null) });

export const createTaskSchema = z.object({
  projectId: uuid,
  parentTaskId: uuid.optional(),
  title: z.string().trim().min(1).max(500),
  description: richTextDoc.optional(),
  typeKey: z.string().max(40).optional(),
  statusKey: z.string().max(40).optional(),
  priorityKey: z.string().max(40).optional(),
  assigneeIds: z.array(uuid).max(20).default([]),
  startDate: isoDate.nullable().optional(),
  dueDate: isoDate.nullable().optional(),
  estimateMinutes: z.number().int().min(0).max(1_000_000).nullable().optional(),
  storyPoints: z.number().min(0).max(1000).nullable().optional(),
  sprintId: uuid.nullable().optional(),
  labels: z.array(z.string().trim().min(1).max(40)).max(30).optional(),
});
export type CreateTaskInput = z.infer<typeof createTaskSchema>;

export const updateTaskSchema = z
  .object({
    title: z.string().trim().min(1).max(500),
    description: richTextDoc,
    typeKey: z.string().max(40),
    statusKey: z.string().max(40),
    priorityKey: z.string().max(40),
    startDate: isoDate.nullable(),
    dueDate: isoDate.nullable(),
    estimateMinutes: z.number().int().min(0).max(1_000_000).nullable(),
    storyPoints: z.number().min(0).max(1000).nullable(),
    sprintId: uuid.nullable(),
    labels: z.array(z.string().trim().min(1).max(40)).max(30),
    /** Board ordering; fractional so a card can be placed between two others. */
    position: z.number().min(-1e12).max(1e12),
    /** Optimistic concurrency: the `version` the client last saw. */
    expectedVersion: z.number().int().min(1),
  })
  .partial()
  .required({ expectedVersion: true })
  .strict();
export type UpdateTaskInput = z.infer<typeof updateTaskSchema>;

export const setAssigneesSchema = z.object({ assigneeIds: z.array(uuid).max(20) });

export const resolveTaskSchema = z.object({
  summary: richTextDoc,
  rootCause: richTextDoc.optional(),
  changes: richTextDoc.optional(),
  testing: richTextDoc.optional(),
  remainingConcerns: richTextDoc.optional(),
  links: z
    .array(
      z.object({
        kind: z.enum(['pull_request', 'commit', 'document', 'other']),
        url: z.url({ protocol: /^https?$/ }).max(2048),
        label: z.string().max(200).optional(),
      }),
    )
    .max(50)
    .default([]),
  attachmentIds: z.array(uuid).max(50).default([]),
});
export type ResolveTaskInput = z.infer<typeof resolveTaskSchema>;

export const reviewResolutionSchema = z.object({
  decision: z.enum(['approve', 'request_changes']),
  comment: richTextDoc.optional(),
});
export type ReviewResolutionInput = z.infer<typeof reviewResolutionSchema>;

export const reopenTaskSchema = z.object({
  reason: z.string().trim().max(2000).optional(),
  statusKey: z.string().max(40).optional(),
});
export type ReopenTaskInput = z.infer<typeof reopenTaskSchema>;

export const createCommentSchema = z.object({
  body: richTextDoc,
  parentCommentId: uuid.optional(),
});

export const activityQuerySchema = z.object({
  actorId: uuid.optional(),
  action: z.string().max(60).optional(),
  from: z.iso.datetime({ offset: true }).optional(),
  to: z.iso.datetime({ offset: true }).optional(),
  limit: z.coerce.number().int().min(1).max(200).default(50),
  before: z.iso.datetime({ offset: true }).optional(),
});
export type ActivityQuery = z.infer<typeof activityQuerySchema>;

export const listTasksQuerySchema = z.object({
  projectId: uuid.optional(),
  statusKey: z.string().max(40).optional(),
  assigneeId: uuid.optional(),
  /** A sprint id, or "backlog" for tasks not planned into any sprint. */
  sprintId: z.union([uuid, z.literal('backlog')]).optional(),
  search: z.string().trim().max(200).optional(),
  limit: z.coerce.number().int().min(1).max(200).default(100),
  offset: z.coerce.number().int().min(0).max(100_000).default(0),
});
export type ListTasksQuery = z.infer<typeof listTasksQuerySchema>;

/** Types that could run script when opened from storage are refused outright. */
export const BLOCKED_ATTACHMENT_TYPES = [
  'text/html',
  'application/xhtml+xml',
  'image/svg+xml',
  'application/javascript',
  'text/javascript',
  'application/x-msdownload',
  'application/x-sh',
] as const;
export const MAX_ATTACHMENT_BYTES = 25 * 1024 * 1024;

export function isAllowedAttachmentType(mime: string): boolean {
  return !(BLOCKED_ATTACHMENT_TYPES as readonly string[]).includes(
    mime.toLowerCase().split(';')[0]?.trim() ?? '',
  );
}

export const registerAttachmentSchema = z.object({
  path: z
    .string()
    .max(600)
    .regex(/^[0-9a-f-]{36}\/[0-9a-f-]{36}\/[0-9a-f-]{36}\/[^/]{1,255}$/, 'Invalid storage path'),
  fileName: z.string().trim().min(1).max(255),
  mimeType: z
    .string()
    .trim()
    .min(1)
    .max(255)
    .refine(isAllowedAttachmentType, 'This file type is not allowed'),
  sizeBytes: z.number().int().min(0).max(MAX_ATTACHMENT_BYTES),
});
export type RegisterAttachmentInput = z.infer<typeof registerAttachmentSchema>;

/** Storage object names: keep letters, digits, dot, dash and underscore. */
export function safeStorageName(fileName: string): string {
  const cleaned = fileName
    .normalize('NFKD')
    .replace(/[^\w.-]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^[-.]+/, '')
    .slice(-120);
  return cleaned || 'file';
}

/** File types tasks can be exported to. */
export const EXPORT_FORMATS = ['csv', 'xlsx', 'pdf', 'docx', 'pptx'] as const;
export type ExportFormat = (typeof EXPORT_FORMATS)[number];

export const IMPORT_FIELDS = [
  'title',
  'description',
  'status',
  'priority',
  'type',
  'assigneeEmail',
  'dueDate',
  'startDate',
  'storyPoints',
  'estimateHours',
  'labels',
] as const;
export type ImportField = (typeof IMPORT_FIELDS)[number];

export const importTaskRowSchema = z.object({
  title: z.string().trim().min(1, 'Title is required').max(500),
  description: z.string().max(50_000).optional(),
  status: z.string().trim().max(60).optional(),
  priority: z.string().trim().max(60).optional(),
  type: z.string().trim().max(60).optional(),
  assigneeEmail: z.string().trim().max(254).optional(),
  dueDate: isoDate.optional(),
  startDate: isoDate.optional(),
  storyPoints: z.number().min(0).max(1000).optional(),
  estimateHours: z.number().min(0).max(100_000).optional(),
  labels: z.array(z.string().trim().min(1).max(40)).max(30).optional(),
});
export type ImportTaskRow = z.infer<typeof importTaskRowSchema>;

export const importTasksSchema = z.object({
  projectId: uuid,
  /** Validate and report problems without creating anything or using quota. */
  dryRun: z.boolean().default(false),
  rows: z.array(z.unknown()).min(1).max(10_000),
});

import { z } from 'zod';
import { isoDate, richTextDoc, uuid } from './common.js';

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
});
export type CreateProjectInput = z.infer<typeof createProjectSchema>;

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
  search: z.string().trim().max(200).optional(),
  limit: z.coerce.number().int().min(1).max(200).default(100),
  offset: z.coerce.number().int().min(0).max(100_000).default(0),
});
export type ListTasksQuery = z.infer<typeof listTasksQuerySchema>;

import { z } from 'zod';
import { isoDate, uuid } from './common.js';

export const AI_QUICK_ACTIONS = [
  'explain',
  'how_to_complete',
  'implementation_steps',
  'analyze_attachments',
  'generate_subtasks',
  'generate_checklist',
  'find_issues',
  'suggest_solution',
  'generate_test_cases',
  'review_work',
  'write_resolution',
  'summarize_progress',
  'next_step',
] as const;
export type AiQuickAction = (typeof AI_QUICK_ACTIONS)[number];

export const AI_QUICK_ACTION_LABELS: Readonly<Record<AiQuickAction, string>> = {
  explain: 'Explain this task',
  how_to_complete: 'How should I complete this task?',
  implementation_steps: 'Create implementation steps',
  analyze_attachments: 'Analyze attachments',
  generate_subtasks: 'Generate subtasks',
  generate_checklist: 'Generate a checklist',
  find_issues: 'Find possible issues',
  suggest_solution: 'Suggest a solution',
  generate_test_cases: 'Generate test cases',
  review_work: 'Review my work',
  write_resolution: 'Write resolution notes',
  summarize_progress: 'Summarize task progress',
  next_step: 'What should I do next?',
};

export const createConversationSchema = z.object({
  visibility: z.enum(['private', 'shared']).default('private'),
  title: z.string().trim().max(200).optional(),
});

/** Most characters of one attachment's text sent with a message. */
export const AI_DOCUMENT_MAX_CHARS = 60_000;
/** Most attachments read for one message. */
export const AI_DOCUMENTS_MAX = 8;

/** Text the browser extracted from one of the task's attachments. */
export const aiDocumentSchema = z.object({
  attachmentId: uuid,
  text: z.string().max(AI_DOCUMENT_MAX_CHARS),
});
export type AiDocument = z.infer<typeof aiDocumentSchema>;

export const sendAiMessageSchema = z
  .object({
    content: z.string().trim().max(8000).optional(),
    quickAction: z.enum(AI_QUICK_ACTIONS).optional(),
    documents: z.array(aiDocumentSchema).max(AI_DOCUMENTS_MAX).optional(),
  })
  .refine((v) => Boolean(v.content) || Boolean(v.quickAction), {
    error: 'Provide a message or a quick action',
  });
export type SendAiMessageInput = z.infer<typeof sendAiMessageSchema>;

/** Structured suggestions the AI may propose; applying one always needs user confirmation. */
export const aiSuggestionSchema = z.discriminatedUnion('kind', [
  z.object({
    kind: z.literal('subtasks'),
    items: z
      .array(z.object({ title: z.string().min(1).max(500) }))
      .min(1)
      .max(30),
  }),
  z.object({
    kind: z.literal('checklist'),
    items: z
      .array(z.object({ text: z.string().min(1).max(500) }))
      .min(1)
      .max(50),
  }),
  z.object({ kind: z.literal('comment'), markdown: z.string().min(1).max(20_000) }),
  z.object({ kind: z.literal('description'), markdown: z.string().min(1).max(50_000) }),
  z.object({ kind: z.literal('resolution'), markdown: z.string().min(1).max(50_000) }),
  z.object({ kind: z.literal('priority'), priorityKey: z.string().max(40) }),
  z.object({
    kind: z.literal('update'),
    /** Any combination of task fields; keys must be the workspace's own keys. */
    changes: z
      .object({
        title: z.string().trim().min(1).max(500),
        statusKey: z.string().max(40),
        priorityKey: z.string().max(40),
        typeKey: z.string().max(40),
        startDate: isoDate.nullable(),
        dueDate: isoDate.nullable(),
        storyPoints: z.number().min(0).max(1000).nullable(),
        estimateHours: z.number().min(0).max(10_000).nullable(),
        labels: z.array(z.string().trim().min(1).max(40)).max(30),
        assigneeEmails: z.array(z.email()).max(20),
      })
      .partial()
      .strict()
      .refine((c) => Object.keys(c).length > 0, { error: 'No changes' }),
  }),
  z.object({
    kind: z.literal('checklist_done'),
    items: z
      .array(z.object({ text: z.string().min(1).max(500), done: z.boolean() }))
      .min(1)
      .max(50),
  }),
]);

/** Most proposals one reply may carry (each of a different kind). */
export const AI_MAX_SUGGESTIONS = 3;
export type AiSuggestion = z.infer<typeof aiSuggestionSchema>;

export const applyAiSuggestionSchema = z.object({
  messageId: uuid,
  suggestion: aiSuggestionSchema,
});
export type ApplyAiSuggestionInput = z.infer<typeof applyAiSuggestionSchema>;

import { z } from 'zod';
import { uuid } from './common.js';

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

export const sendAiMessageSchema = z
  .object({
    content: z.string().trim().max(8000).optional(),
    quickAction: z.enum(AI_QUICK_ACTIONS).optional(),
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
]);
export type AiSuggestion = z.infer<typeof aiSuggestionSchema>;

export const applyAiSuggestionSchema = z.object({
  messageId: uuid,
  suggestion: aiSuggestionSchema,
});
export type ApplyAiSuggestionInput = z.infer<typeof applyAiSuggestionSchema>;

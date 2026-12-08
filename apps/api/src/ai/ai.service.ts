import {
  ForbiddenException,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import {
  markdownToDoc,
  type AiSuggestion,
  type ApplyAiSuggestionInput,
  type SendAiMessageInput,
} from '@taskforge/shared';
import { isDeepStrictEqual } from 'node:util';
import type { AuthUser } from '../auth/auth-user.js';
import { DatabaseService } from '../db/database.service.js';
import { PlanLimitException, withPgErrors } from '../db/pg-errors.js';
import { TasksService } from '../tasks/tasks.service.js';
import { AiRouterService } from './ai-router.service.js';
import { buildTaskContext } from './context-builder.js';
import { quickActionPrompt, SYSTEM_PROMPT } from './prompt.js';
import {
  costMicros,
  type AiChatMessage,
  type AiUsage,
  type ProviderConfig,
} from './providers/types.js';
import { extractSuggestions } from './suggestions.js';
import { many, required } from '../db/query.js';

export type ChatStreamEvent =
  | { type: 'start'; userMessageId: string; assistantMessageId: string }
  | { type: 'delta'; text: string }
  | {
      type: 'done';
      messageId: string;
      content: string;
      suggestions: AiSuggestion[];
      usage: unknown;
    }
  | { type: 'error'; code: string; message: string };

const HISTORY_MESSAGES = 12;
const CHARS_PER_TOKEN = 3.5;

export interface UsageSummaryRow {
  used: number;
  limit: number | null;
  remaining: number | null;
  resetsAt: string;
}

interface ConversationRow {
  id: string;
  workspace_id: string;
  task_id: string;
  owner_id: string;
  visibility: 'private' | 'shared';
}

@Injectable()
export class AiService {
  private readonly log = new Logger(AiService.name);

  constructor(
    @Inject(DatabaseService) private readonly db: DatabaseService,
    @Inject(AiRouterService) private readonly router: AiRouterService,
    @Inject(TasksService) private readonly tasks: TasksService,
  ) {}

  /**
   * Explains whether AI can be used in a workspace right now, and if not, why:
   * missing permission, no provider configured on the platform, a plan without
   * AI, or the monthly allowance used up (with the reset date).
   */
  async status(user: AuthUser, workspaceId: string) {
    const row = await withPgErrors(
      this.db.asUser(user, async (db) => {
        const member = await many<{ ok: boolean }>(db, 'select app.is_member($1) as ok', [
          workspaceId,
        ]);
        if (!member[0]?.ok) return null;
        const rows = await many<{ allowed: boolean; usage: UsageSummaryRow | null }>(
          db,
          `select app.has_permission($1, 'ai.use') as allowed,
                  app.usage_summary($1, 'ai_request', 'aiRequestsPerMonth') as usage`,
          [workspaceId],
        );
        return rows[0] ?? null;
      }),
    );
    if (!row) throw new NotFoundException({ code: 'NOT_FOUND' });
    const providers = await this.router.usable();
    const reasons: { code: string; message: string }[] = [];
    if (!row.allowed) {
      reasons.push({
        code: 'NO_PERMISSION',
        message:
          'Your role in this workspace does not include the AI assistant. Ask an admin to change your role.',
      });
    }
    if (providers.length === 0) {
      reasons.push({
        code: 'AI_NOT_CONFIGURED',
        message:
          'AI is not set up on this platform yet. A platform administrator needs to add an AI provider key on the server.',
      });
    }
    const usage = row.usage;
    if (usage?.limit === 0) {
      reasons.push({
        code: 'PLAN_EXCLUDES_AI',
        message: 'Your current plan does not include AI requests.',
      });
    } else if (usage && usage.limit !== null && usage.remaining === 0) {
      reasons.push({
        code: 'QUOTA_EXHAUSTED',
        message: `All ${usage.limit} AI requests for this month are used. The allowance resets on ${new Date(
          usage.resetsAt,
        ).toDateString()}, or upgrade for more.`,
      });
    }
    return {
      available: reasons.length === 0,
      reasons,
      usage,
      providers: providers.map((p) => ({ provider: p.provider, model: p.model })),
    };
  }

  async listConversations(user: AuthUser, taskId: string) {
    return this.db.asUser(user, async (db) => {
      const rows = await many(
        db,
        `select c.id, c.title, c.visibility, c.owner_id as "ownerId", p.display_name as "ownerName",
                c.created_at as "createdAt", c.updated_at as "updatedAt"
           from public.ai_conversations c join public.profiles p on p.id = c.owner_id
          where c.task_id = $1 order by c.updated_at desc`,
        [taskId],
      );
      return rows;
    });
  }

  async createConversation(
    user: AuthUser,
    taskId: string,
    visibility: 'private' | 'shared',
    title?: string,
  ) {
    return withPgErrors(
      this.db.asUser(user, async (db) => {
        const rows = await many(
          db,
          `insert into public.ai_conversations (workspace_id, task_id, owner_id, visibility, title)
           select t.workspace_id, t.id, auth.uid(), $2, $3 from public.tasks t where t.id = $1
           returning id, title, visibility, owner_id as "ownerId", created_at as "createdAt"`,
          [taskId, visibility, title ?? null],
        );
        if (!rows[0]) throw new NotFoundException({ code: 'NOT_FOUND' });
        return rows[0];
      }),
    );
  }

  async updateConversation(
    user: AuthUser,
    conversationId: string,
    patch: { visibility?: 'private' | 'shared'; deleted?: boolean },
  ) {
    const updated = await withPgErrors(
      this.db.asUser(user, async (db) => {
        const rows = await many<{ ok: boolean }>(
          db,
          'select app.update_ai_conversation($1, $2, $3) as ok',
          [conversationId, patch.visibility ?? null, patch.deleted ?? false],
        );
        return rows[0]?.ok ? 1 : 0;
      }),
    );
    if (updated === 0) throw new NotFoundException({ code: 'NOT_FOUND' });
  }

  async messages(user: AuthUser, conversationId: string) {
    return this.db.asUser(user, async (db) => {
      const visible = await many(db, 'select 1 from public.ai_conversations where id = $1', [
        conversationId,
      ]);
      if (visible.length === 0) throw new NotFoundException({ code: 'NOT_FOUND' });
      const rows = await many(
        db,
        `select id, role, content, quick_action as "quickAction", suggestions, status, error_code as "errorCode",
                created_at as "createdAt"
           from public.ai_messages where conversation_id = $1 order by created_at, role desc`,
        [conversationId],
      );
      return rows;
    });
  }

  /**
   * Streams one assistant reply. Order of operations:
   *  1. As the user (RLS): check the conversation and `ai.use`, build the task context.
   *  2. As the service: reserve one AI request from the workspace quota and record the
   *     user message plus an assistant placeholder.
   *  3. Stream from the provider, forwarding text deltas.
   *  4. Commit the reservation when output was produced, release it otherwise, and
   *     record tokens and cost.
   */
  async *sendMessage(
    user: AuthUser,
    conversationId: string,
    input: SendAiMessageInput,
    signal: AbortSignal,
  ): AsyncGenerator<ChatStreamEvent> {
    const provider = await this.router.primary();
    const contextBudget = Math.floor(provider.maxInputTokens * CHARS_PER_TOKEN * 0.6);
    const prompt = input.quickAction ? quickActionPrompt(input.quickAction) : null;
    const userText = input.content ?? prompt?.label ?? '';
    const providerText = [
      prompt?.prompt,
      input.content && prompt ? `Additional notes: ${input.content}` : input.content,
    ]
      .filter(Boolean)
      .join('\n\n');

    const prepared = await withPgErrors(
      this.db.asUser(user, async (db) => {
        const rows = await many<ConversationRow>(
          db,
          'select id, workspace_id, task_id, owner_id, visibility from public.ai_conversations where id = $1',
          [conversationId],
        );
        const conversation = rows[0];
        if (!conversation) throw new NotFoundException({ code: 'NOT_FOUND' });
        const allowed = await many<{ ok: boolean }>(
          db,
          `select app.has_permission($1, 'ai.use') as ok`,
          [conversation.workspace_id],
        );
        if (!allowed[0]?.ok) throw new ForbiddenException({ code: 'FORBIDDEN', detail: 'ai.use' });
        if (conversation.owner_id !== user.id && conversation.visibility !== 'shared') {
          throw new NotFoundException({ code: 'NOT_FOUND' });
        }
        // Attachment text comes from the browser; keep only files of this task the caller can read.
        const sent = input.documents ?? [];
        const files = sent.length
          ? await many<{ id: string; file_name: string; mime_type: string }>(
              db,
              `select id, file_name, mime_type from public.attachments
                where id = any($1::uuid[]) and task_id = $2 and deleted_at is null`,
              [sent.map((d) => d.attachmentId), conversation.task_id],
            )
          : [];
        const documents = sent.flatMap((d) => {
          const file = files.find((f) => f.id === d.attachmentId);
          return file && d.text.trim()
            ? [{ fileName: file.file_name, mimeType: file.mime_type, text: d.text }]
            : [];
        });
        const history = await many<AiChatMessage>(
          db,
          `select role, content from (
             select role, content, created_at from public.ai_messages
              where conversation_id = $1 and status = 'complete' and content <> ''
              order by created_at desc limit $2) h order by created_at`,
          [conversationId, HISTORY_MESSAGES],
        );
        return { conversation, documents, history };
      }),
    );

    const { conversation } = prepared;
    // Reading attachments uses one document analysis from the plan; without one left,
    // the reply goes ahead with file names only and the model is told why.
    let documentReservation: string | null = null;
    let documentNote: string | undefined;
    if (prepared.documents.length > 0) {
      try {
        documentReservation = await withPgErrors(
          this.db.asService(async (db) => {
            const rows = await many<{ id: string }>(
              db,
              `select app_private.reserve_usage($1, 'ai_document_analysis', 'aiDocumentAnalysesPerMonth', 1) as id`,
              [conversation.workspace_id],
            );
            return required(rows[0]?.id, 'reservation id');
          }),
        );
      } catch (err) {
        if (!(err instanceof PlanLimitException)) throw err;
        documentNote =
          'File contents were not included: the workspace has used its monthly AI document analyses. Tell the user this if they ask about the files.';
      }
    }
    const usedDocuments = documentReservation ? prepared.documents : [];
    const context = await withPgErrors(
      this.db.asUser(user, (db) =>
        buildTaskContext(db, conversation.task_id, contextBudget, usedDocuments, documentNote),
      ),
    );
    if (!context) throw new NotFoundException({ code: 'NOT_FOUND' });
    const reserveRequest = () =>
      withPgErrors(
        this.db.asService(async (db) => {
          const reservation = await many<{ id: string }>(
            db,
            `select app_private.reserve_usage($1, 'ai_request', 'aiRequestsPerMonth', 1) as id`,
            [conversation.workspace_id],
          );
          const ids = await many<{ id: string; role: string }>(
            db,
            `insert into public.ai_messages (workspace_id, conversation_id, role, author_id, content, quick_action, status, created_at)
           values ($1, $2, 'user', $3, $4, $5, 'complete', clock_timestamp()),
                  ($1, $2, 'assistant', null, '', null, 'streaming', clock_timestamp() + interval '1 millisecond')
           returning id, role`,
            [
              conversation.workspace_id,
              conversationId,
              user.id,
              userText,
              input.quickAction ?? null,
            ],
          );
          await db.query(
            `update public.ai_conversations
              set updated_at = now(), title = coalesce(title, left($2, 80)) where id = $1`,
            [conversationId, userText],
          );
          return {
            reservationId: required(reservation[0]?.id, 'reservation id'),
            userMessageId: required(ids.find((r) => r.role === 'user')?.id, 'user message id'),
            assistantMessageId: required(
              ids.find((r) => r.role === 'assistant')?.id,
              'assistant message id',
            ),
          };
        }),
      );
    let reserved: Awaited<ReturnType<typeof reserveRequest>>;
    try {
      reserved = await reserveRequest();
    } catch (err) {
      if (documentReservation) {
        const held = documentReservation;
        await this.db.asService((db) =>
          db.query('select app_private.settle_usage($1, false)', [held]),
        );
      }
      throw err;
    }

    yield {
      type: 'start',
      userMessageId: reserved.userMessageId,
      assistantMessageId: reserved.assistantMessageId,
    };

    const messages: AiChatMessage[] = [
      ...prepared.history,
      { role: 'user', content: `${context}\n\n${providerText}` },
    ];
    let content = '';
    let usage: AiUsage = { inputTokens: 0, outputTokens: 0 };
    let used: ProviderConfig | null = null;
    let model = provider.model;
    let status: 'complete' | 'failed' | 'cancelled' = 'complete';
    let errorCode: string | null = null;
    const started = Date.now();

    try {
      for await (const { event, config } of this.router.stream({
        system: SYSTEM_PROMPT,
        messages,
        signal,
      })) {
        used = config;
        if (event.type === 'text') {
          content += event.text;
          yield { type: 'delta', text: event.text };
        } else {
          usage = event.usage;
          model = event.model;
        }
      }
    } catch (err) {
      if (signal.aborted) {
        status = 'cancelled';
      } else {
        status = 'failed';
        errorCode = 'AI_PROVIDER_ERROR';
        this.log.warn(`AI reply failed: ${(err as Error).message}`);
      }
    }

    const { text, suggestions } = extractSuggestions(content);
    const billable = status === 'complete' || content.length > 0;
    const cost = used ? costMicros(used, usage) : 0;
    await this.db.asService(async (db) => {
      await db.query('select app_private.settle_usage($1, $2)', [reserved.reservationId, billable]);
      if (documentReservation)
        await db.query('select app_private.settle_usage($1, $2)', [documentReservation, billable]);
      await db.query(
        `update public.ai_messages
            set content = $2, suggestions = $3, status = $4, error_code = $5, provider = $6, model = $7,
                input_tokens = $8, output_tokens = $9, cost_micros = $10
          where id = $1`,
        [
          reserved.assistantMessageId,
          text,
          JSON.stringify(suggestions),
          status,
          errorCode,
          used?.provider ?? null,
          model,
          usage.inputTokens,
          usage.outputTokens,
          cost,
        ],
      );
      if (used) {
        await db.query(
          `insert into public.ai_usage_events (workspace_id, user_id, message_id, provider, model, input_tokens,
                                               output_tokens, cost_micros, latency_ms, outcome)
           values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
          [
            conversation.workspace_id,
            user.id,
            reserved.assistantMessageId,
            used.provider,
            model,
            usage.inputTokens,
            usage.outputTokens,
            cost,
            Date.now() - started,
            status === 'complete' ? 'success' : status,
          ],
        );
      }
    });

    if (status === 'failed') {
      yield {
        type: 'error',
        code: 'AI_PROVIDER_ERROR',
        message:
          'The AI provider did not answer. Please try again; if it keeps failing, a platform administrator can see the reason under Super Admin → AI providers.',
      };
      return;
    }
    const summary = await this.db.asUser(user, async (db) => {
      const rows = await many<{ usage: unknown }>(
        db,
        `select app.usage_summary($1, 'ai_request', 'aiRequestsPerMonth') as usage`,
        [conversation.workspace_id],
      );
      return rows[0]?.usage;
    });
    yield {
      type: 'done',
      messageId: reserved.assistantMessageId,
      content: text,
      suggestions,
      usage: summary,
    };
  }

  /**
   * Applies a suggestion the user confirmed in the preview. The suggestion must
   * match one stored on an assistant message of a conversation on this task that
   * the caller can see, so changes attributed to AI really came from the AI.
   */
  async applySuggestion(user: AuthUser, taskId: string, input: ApplyAiSuggestionInput) {
    const stored = await this.db.asUser(user, async (db) => {
      const rows = await many<{ suggestions: unknown[] }>(
        db,
        `select m.suggestions from public.ai_messages m
           join public.ai_conversations c on c.id = m.conversation_id
          where m.id = $1 and c.task_id = $2 and m.role = 'assistant'`,
        [input.messageId, taskId],
      );
      return rows[0]?.suggestions ?? null;
    });
    if (!stored) throw new NotFoundException({ code: 'NOT_FOUND' });
    if (!stored.some((s) => isDeepStrictEqual(s, input.suggestion))) {
      throw new UnprocessableEntityException({ code: 'SUGGESTION_MISMATCH' });
    }

    const s = input.suggestion;
    const ai = { activitySource: 'ai' as const };
    let result: unknown;
    switch (s.kind) {
      case 'subtasks': {
        const task = await this.tasks.get(user, taskId);
        const created = [];
        for (const item of s.items) {
          created.push(
            await this.tasks.create(
              user,
              (task as { workspaceId: string }).workspaceId,
              {
                projectId: (task as { projectId: string }).projectId,
                parentTaskId: taskId,
                title: item.title,
                assigneeIds: [],
              },
              ai,
            ),
          );
        }
        result = { created: created.length };
        break;
      }
      case 'checklist':
        result = await this.tasks.addChecklistItems(
          user,
          taskId,
          s.items.map((i) => i.text),
          ai,
        );
        break;
      case 'comment':
        result = await this.tasks.addComment(
          user,
          taskId,
          markdownToDoc(s.markdown),
          undefined,
          ai,
        );
        break;
      case 'description': {
        const task = (await this.tasks.get(user, taskId)) as { version: number };
        result = await this.tasks.update(
          user,
          taskId,
          { description: markdownToDoc(s.markdown), expectedVersion: task.version },
          ai,
        );
        break;
      }
      case 'priority': {
        const task = (await this.tasks.get(user, taskId)) as { version: number };
        result = await this.tasks.update(
          user,
          taskId,
          { priorityKey: s.priorityKey, expectedVersion: task.version },
          ai,
        );
        break;
      }
      case 'update':
        result = await this.applyUpdate(user, taskId, s.changes);
        break;
      case 'checklist_done': {
        const task = (await this.tasks.get(user, taskId)) as {
          checklist: { id: string; text: string; isDone: boolean }[] | null;
        };
        const items = task.checklist ?? [];
        let changed = 0;
        for (const wanted of s.items) {
          const key = wanted.text.trim().toLowerCase();
          const item = items.find((i) => i.text.trim().toLowerCase() === key);
          if (item && item.isDone !== wanted.done) {
            await this.tasks.toggleChecklistItem(user, taskId, item.id, wanted.done);
            changed += 1;
          }
        }
        result = { changed };
        break;
      }
      case 'resolution':
        // Resolving is a workflow step the user completes in the resolution form.
        return { kind: 'resolution', draft: markdownToDoc(s.markdown) };
    }
    await withPgErrors(
      this.db.asUser(user, (db) =>
        db.query('select app.record_ai_acceptance($1, $2, $3)', [taskId, input.messageId, s.kind]),
      ),
    );
    return { kind: s.kind, result };
  }

  /**
   * Applies field changes the user confirmed. Runs as the user, so permissions,
   * workflow transitions and completion rules apply exactly as for manual edits.
   */
  private async applyUpdate(
    user: AuthUser,
    taskId: string,
    changes: Extract<AiSuggestion, { kind: 'update' }>['changes'],
  ) {
    const task = (await this.tasks.get(user, taskId)) as { version: number; workspaceId: string };
    const { assigneeEmails, estimateHours, ...fields } = changes;
    let assigneeIds: string[] | null = null;
    if (assigneeEmails) {
      const emails = assigneeEmails.map((e) => e.toLowerCase());
      const members = await this.db.asUser(user, (db) =>
        many<{ id: string; email: string }>(
          db,
          `select m.user_id as id, lower(p.email) as email from public.workspace_members m
             join public.profiles p on p.id = m.user_id
            where m.workspace_id = $1 and m.status = 'active' and lower(p.email) = any($2::text[])`,
          [task.workspaceId, emails],
        ),
      );
      const unknown = emails.filter((e) => !members.some((m) => m.email === e));
      if (unknown.length > 0) {
        throw new UnprocessableEntityException({
          code: 'UNKNOWN_ASSIGNEE',
          message: `Not members of this workspace: ${unknown.join(', ')}`,
        });
      }
      assigneeIds = members.map((m) => m.id);
    }
    const patch = {
      ...fields,
      ...(estimateHours === undefined
        ? {}
        : { estimateMinutes: estimateHours === null ? null : Math.round(estimateHours * 60) }),
    };
    let detail: unknown = null;
    if (Object.keys(patch).length > 0) {
      detail = await this.tasks.update(
        user,
        taskId,
        { ...patch, expectedVersion: task.version },
        { activitySource: 'ai' },
      );
    }
    if (assigneeIds) detail = await this.tasks.setAssignees(user, taskId, assigneeIds);
    return detail;
  }
}

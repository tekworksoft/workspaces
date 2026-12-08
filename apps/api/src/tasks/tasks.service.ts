import {
  ConflictException,
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  type ActivityQuery,
  type CreateTaskInput,
  type ListTasksQuery,
  type ResolveTaskInput,
  type ReopenTaskInput,
  type ReviewResolutionInput,
  type UpdateTaskInput,
} from '@taskforge/shared';
import type { AuthUser } from '../auth/auth-user.js';
import { cleanOptionalRichText, cleanRichText } from '../common/rich-text.js';
import { type Db, DatabaseService, type TxOptions } from '../db/database.service.js';
import { withPgErrors } from '../db/pg-errors.js';
import { inSequence, many, single } from '../db/query.js';

const TASK_COLUMNS = `t.id, t.workspace_id as "workspaceId", t.project_id as "projectId", p.key as "projectKey",
  t.number, p.key || '-' || t.number as "displayId", t.parent_task_id as "parentTaskId", t.title,
  t.type_key as "typeKey", t.status_key as "statusKey", t.priority_key as "priorityKey",
  t.start_date as "startDate", t.due_date as "dueDate", t.estimate_minutes as "estimateMinutes",
  t.story_points::float as "storyPoints", t.sprint_id as "sprintId", t.labels, t.position,
  t.resolution_state as "resolutionState", t.version, t.started_at as "startedAt",
  t.completed_at as "completedAt", t.created_at as "createdAt", t.updated_at as "updatedAt",
  t.created_by as "createdBy",
  coalesce((select json_agg(json_build_object('userId', a.user_id, 'displayName', pr.display_name,
            'avatarUrl', pr.avatar_url) order by pr.display_name)
     from public.task_assignees a join public.profiles pr on pr.id = a.user_id where a.task_id = t.id), '[]') as assignees,
  (select count(*)::int from public.tasks s where s.parent_task_id = t.id and s.deleted_at is null) as "subtaskCount",
  (select count(*)::int from public.comments c where c.task_id = t.id and c.deleted_at is null) as "commentCount"`;

const FIELD_COLUMNS: Record<string, string> = {
  title: 'title',
  typeKey: 'type_key',
  statusKey: 'status_key',
  priorityKey: 'priority_key',
  startDate: 'start_date',
  dueDate: 'due_date',
  estimateMinutes: 'estimate_minutes',
  storyPoints: 'story_points',
  sprintId: 'sprint_id',
  labels: 'labels',
  position: 'position',
};

@Injectable()
export class TasksService {
  constructor(@Inject(DatabaseService) private readonly db: DatabaseService) {}

  async list(user: AuthUser, workspaceId: string, q: ListTasksQuery) {
    return this.db.asUser(user, async (db) => {
      const where = ['t.workspace_id = $1', 't.deleted_at is null'];
      const params: unknown[] = [workspaceId];
      const add = (sql: string, value: unknown) => {
        params.push(value);
        where.push(sql.replace('?', `$${params.length}`));
      };
      if (q.projectId) add('t.project_id = ?', q.projectId);
      if (q.statusKey) add('t.status_key = ?', q.statusKey);
      if (q.sprintId === 'backlog') where.push('t.sprint_id is null');
      else if (q.sprintId) add('t.sprint_id = ?', q.sprintId);
      if (q.assigneeId)
        add(
          'exists (select 1 from public.task_assignees a where a.task_id = t.id and a.user_id = ?)',
          q.assigneeId,
        );
      if (q.search) add(`t.search @@ websearch_to_tsquery('simple', ?)`, q.search);
      params.push(q.limit, q.offset);
      const rows = await many(
        db,
        `select ${TASK_COLUMNS} from public.tasks t join public.projects p on p.id = t.project_id
          where ${where.join(' and ')}
          order by t.position, t.created_at desc
          limit $${params.length - 1} offset $${params.length}`,
        params,
      );
      return rows;
    });
  }

  async get(user: AuthUser, taskId: string) {
    const task = await this.db.asUser(user, (db) => this.fetchDetail(db, taskId));
    if (!task) throw new NotFoundException({ code: 'NOT_FOUND' });
    return task;
  }

  private async fetchDetail(db: Db, taskId: string) {
    const rows = await many(
      db,
      `select ${TASK_COLUMNS}, t.description,
              (select json_agg(json_build_object('id', c.id, 'text', c.text, 'isDone', c.is_done, 'position', c.position)
                       order by c.position, c.created_at)
                 from public.checklist_items c where c.task_id = t.id) as checklist,
              (select row_to_json(r) from (
                 select tr.id, tr.state, tr.summary, tr.root_cause as "rootCause", tr.changes, tr.testing,
                        tr.remaining_concerns as "remainingConcerns", tr.links,
                        tr.has_testing_evidence as "hasTestingEvidence", tr.submitted_by as "submittedBy",
                        tr.reviewed_by as "reviewedBy", tr.review_comment as "reviewComment",
                        tr.created_at as "createdAt", tr.reviewed_at as "reviewedAt"
                   from public.task_resolutions tr where tr.task_id = t.id and tr.state <> 'superseded'
                  order by tr.created_at desc limit 1) r) as resolution
         from public.tasks t join public.projects p on p.id = t.project_id
        where t.id = $1`,
      [taskId],
    );
    return rows[0] ?? null;
  }

  async create(user: AuthUser, workspaceId: string, input: CreateTaskInput, opts: TxOptions = {}) {
    const description = cleanOptionalRichText(input.description);
    return withPgErrors(
      this.db.asUser(
        user,
        async (db) => {
          const row = await single<{ id: string }>(
            db,
            `insert into public.tasks (workspace_id, project_id, parent_task_id, title, description, description_text,
                                       type_key, status_key, priority_key, start_date, due_date, estimate_minutes,
                                       story_points, sprint_id, labels, reporter_id, created_by, position)
             values ($1, $2, $3, $4, $5, $6, coalesce($7, 'task'),
                     coalesce($8, (select key from public.task_statuses where workspace_id = $1
                                    order by (category = 'todo') desc, position limit 1)),
                     coalesce($9, 'none'), $10, $11, $12, $13, $14, coalesce($15::text[], '{}'), auth.uid(), auth.uid(),
                     extract(epoch from clock_timestamp()))
             returning id`,
            [
              workspaceId,
              input.projectId,
              input.parentTaskId ?? null,
              input.title,
              description?.doc ?? null,
              description?.text ?? '',
              input.typeKey ?? (input.parentTaskId ? 'subtask' : null),
              input.statusKey ?? null,
              input.priorityKey ?? null,
              input.startDate ?? null,
              input.dueDate ?? null,
              input.estimateMinutes ?? null,
              input.storyPoints ?? null,
              input.sprintId ?? null,
              input.labels ?? null,
            ],
          );
          const id = row.id;
          for (const assignee of new Set(input.assigneeIds)) {
            await db.query(
              'insert into public.task_assignees (workspace_id, task_id, user_id) values ($1, $2, $3)',
              [workspaceId, id, assignee],
            );
          }
          return this.fetchDetail(db, id);
        },
        opts,
      ),
    );
  }

  async update(
    user: AuthUser,
    taskId: string,
    input: Omit<UpdateTaskInput, 'description'> & { description?: unknown },
    opts: TxOptions = {},
  ) {
    const sets: string[] = [];
    const params: unknown[] = [taskId, input.expectedVersion];
    for (const [field, column] of Object.entries(FIELD_COLUMNS)) {
      const value = (input as Record<string, unknown>)[field];
      if (value === undefined) continue;
      params.push(value);
      sets.push(`${column} = $${params.length}`);
    }
    if (input.description !== undefined) {
      const description = cleanRichText(input.description);
      params.push(description.doc, description.text);
      sets.push(`description = $${params.length - 1}`, `description_text = $${params.length}`);
    }
    if (sets.length === 0) return this.get(user, taskId);

    return withPgErrors(
      this.db.asUser(
        user,
        async (db) => {
          const { rowCount } = await db.query(
            `update public.tasks set ${sets.join(', ')} where id = $1 and version = $2`,
            params,
          );
          if (rowCount === 0) await this.explainMissedUpdate(db, taskId);
          return this.fetchDetail(db, taskId);
        },
        opts,
      ),
    );
  }

  /** Distinguishes a stale version from a task the caller cannot see or edit. */
  private async explainMissedUpdate(db: Db, taskId: string): Promise<never> {
    const rows = await many<{ version: number; editable: boolean }>(
      db,
      `select version, app.can_edit_task(workspace_id, id, project_id) as editable from public.tasks where id = $1`,
      [taskId],
    );
    const row = rows[0];
    if (!row) throw new NotFoundException({ code: 'NOT_FOUND' });
    if (!row.editable) throw new ForbiddenException({ code: 'FORBIDDEN' });
    throw new ConflictException({ code: 'VERSION_CONFLICT', currentVersion: row.version });
  }

  async setAssignees(user: AuthUser, taskId: string, assigneeIds: string[]) {
    return withPgErrors(
      this.db.asUser(user, async (db) => {
        const rows = await many<{ workspace_id: string }>(
          db,
          'select workspace_id from public.tasks where id = $1',
          [taskId],
        );
        if (!rows[0]) throw new NotFoundException({ code: 'NOT_FOUND' });
        const wanted = [...new Set(assigneeIds)];
        await db.query(
          'delete from public.task_assignees where task_id = $1 and not (user_id = any($2::uuid[]))',
          [taskId, wanted],
        );
        await db.query(
          `insert into public.task_assignees (workspace_id, task_id, user_id)
           select $1, $2, u from unnest($3::uuid[]) u on conflict do nothing`,
          [rows[0].workspace_id, taskId, wanted],
        );
        return this.fetchDetail(db, taskId);
      }),
    );
  }

  async resolve(user: AuthUser, taskId: string, input: ResolveTaskInput) {
    const summary = cleanRichText(input.summary);
    const optional = {
      rootCause: cleanOptionalRichText(input.rootCause),
      changes: cleanOptionalRichText(input.changes),
      testing: cleanOptionalRichText(input.testing),
      remainingConcerns: cleanOptionalRichText(input.remainingConcerns),
    };
    if (!summary.text.trim()) {
      throw new ConflictException({ code: 'RESOLUTION_SUMMARY_REQUIRED' });
    }
    const hasTestingEvidence =
      Boolean(optional.testing?.text.trim()) || input.attachmentIds.length > 0;
    const payload = {
      summary: summary.doc,
      rootCause: optional.rootCause?.doc ?? null,
      changes: optional.changes?.doc ?? null,
      testing: optional.testing?.doc ?? null,
      remainingConcerns: optional.remainingConcerns?.doc ?? null,
      links: input.links,
      attachmentIds: input.attachmentIds,
    };
    return withPgErrors(
      this.db.asUser(user, async (db) => {
        await db.query('select app.resolve_task($1, $2, $3)', [
          taskId,
          payload,
          hasTestingEvidence,
        ]);
        return this.fetchDetail(db, taskId);
      }),
    );
  }

  async review(user: AuthUser, taskId: string, input: ReviewResolutionInput) {
    const comment = cleanOptionalRichText(input.comment);
    return withPgErrors(
      this.db.asUser(user, async (db) => {
        await db.query('select app.review_resolution($1, $2, $3)', [
          taskId,
          input.decision,
          comment?.doc ?? null,
        ]);
        return this.fetchDetail(db, taskId);
      }),
    );
  }

  async reopen(user: AuthUser, taskId: string, input: ReopenTaskInput) {
    return withPgErrors(
      this.db.asUser(user, async (db) => {
        await db.query('select app.reopen_task($1, $2, $3)', [
          taskId,
          input.reason ?? null,
          input.statusKey ?? null,
        ]);
        return this.fetchDetail(db, taskId);
      }),
    );
  }

  async remove(user: AuthUser, taskId: string): Promise<void> {
    await withPgErrors(
      this.db.asUser(user, (db) => db.query('select app.delete_task($1)', [taskId])),
    );
  }

  async activity(user: AuthUser, taskId: string, q: ActivityQuery) {
    return this.db.asUser(user, async (db) => {
      const where = ['a.task_id = $1'];
      const params: unknown[] = [taskId];
      const add = (sql: string, value: unknown) => {
        params.push(value);
        where.push(sql.replace('?', `$${params.length}`));
      };
      if (q.actorId) add('a.actor_id = ?', q.actorId);
      if (q.action) add('a.action = ?', q.action);
      if (q.from) add('a.created_at >= ?', q.from);
      if (q.to) add('a.created_at <= ?', q.to);
      if (q.before) add('a.created_at < ?', q.before);
      params.push(q.limit);
      const rows = await many(
        db,
        `select a.id::text, a.workspace_id as "workspaceId", a.task_id as "taskId", a.actor_id as "actorId",
                p.display_name as "actorName", p.avatar_url as "actorAvatarUrl", a.action, a.source, a.field,
                a.old_value as "oldValue", a.new_value as "newValue", a.metadata, a.created_at as "createdAt"
           from public.task_activities a left join public.profiles p on p.id = a.actor_id
          where ${where.join(' and ')}
          order by a.created_at desc, a.id desc
          limit $${params.length}`,
        params,
      );
      return rows;
    });
  }

  async descriptionVersions(user: AuthUser, taskId: string) {
    return this.db.asUser(user, async (db) => {
      const rows = await many(
        db,
        `select v.id, v.content, v.content_text as "contentText", v.author_id as "authorId",
                p.display_name as "authorName", v.created_at as "createdAt", v.updated_at as "updatedAt"
           from public.task_description_versions v left join public.profiles p on p.id = v.author_id
          where v.task_id = $1 order by v.created_at desc limit 100`,
        [taskId],
      );
      return rows;
    });
  }

  async restoreDescription(user: AuthUser, taskId: string, versionId: string) {
    return withPgErrors(
      this.db.asUser(
        user,
        async (db) => {
          const rows = await many<{ content: unknown }>(
            db,
            'select content from public.task_description_versions where id = $1 and task_id = $2',
            [versionId, taskId],
          );
          if (!rows[0]) throw new NotFoundException({ code: 'NOT_FOUND' });
          const description = cleanRichText(rows[0].content);
          const { rowCount } = await db.query(
            'update public.tasks set description = $2, description_text = $3 where id = $1',
            [taskId, description.doc, description.text],
          );
          if (rowCount === 0) await this.explainMissedUpdate(db, taskId);
          return this.fetchDetail(db, taskId);
        },
        { settings: { 'app.description_restored_from': versionId } },
      ),
    );
  }

  async comments(user: AuthUser, taskId: string) {
    return this.db.asUser(user, async (db) => {
      const rows = await many(
        db,
        `select c.id, c.parent_comment_id as "parentCommentId", c.author_id as "authorId",
                p.display_name as "authorName", p.avatar_url as "authorAvatarUrl", c.body,
                c.edited_at as "editedAt", c.created_at as "createdAt"
           from public.comments c join public.profiles p on p.id = c.author_id
          where c.task_id = $1 order by c.created_at`,
        [taskId],
      );
      return rows;
    });
  }

  async addComment(
    user: AuthUser,
    taskId: string,
    body: unknown,
    parentCommentId: string | undefined,
    opts: TxOptions = {},
  ) {
    const clean = cleanRichText(body);
    if (!clean.text.trim()) throw new ConflictException({ code: 'COMMENT_EMPTY' });
    return withPgErrors(
      this.db.asUser(
        user,
        async (db) => {
          const rows = await many<{ id: string }>(
            db,
            `insert into public.comments (workspace_id, task_id, parent_comment_id, author_id, body, body_text)
             select t.workspace_id, t.id, $2, auth.uid(), $3, $4 from public.tasks t
              where t.id = $1 and ($2::uuid is null or exists (
                      select 1 from public.comments pc where pc.id = $2 and pc.task_id = t.id))
             returning id`,
            [taskId, parentCommentId ?? null, clean.doc, clean.text],
          );
          if (!rows[0]) throw new NotFoundException({ code: 'NOT_FOUND' });
          return { id: rows[0].id };
        },
        opts,
      ),
    );
  }

  async addChecklistItems(user: AuthUser, taskId: string, items: string[], opts: TxOptions = {}) {
    return withPgErrors(
      this.db.asUser(
        user,
        async (db) => {
          await db.query(
            `insert into public.checklist_items (workspace_id, task_id, text, position, created_by)
             select t.workspace_id, t.id, item, extract(epoch from clock_timestamp()) + ord, auth.uid()
               from public.tasks t, unnest($2::text[]) with ordinality as x(item, ord)
              where t.id = $1`,
            [taskId, items],
          );
          return this.fetchDetail(db, taskId);
        },
        opts,
      ),
    );
  }

  async toggleChecklistItem(user: AuthUser, taskId: string, itemId: string, isDone: boolean) {
    return withPgErrors(
      this.db.asUser(user, async (db) => {
        const { rowCount } = await db.query(
          'update public.checklist_items set is_done = $3 where id = $2 and task_id = $1',
          [taskId, itemId, isDone],
        );
        if (rowCount === 0) throw new NotFoundException({ code: 'NOT_FOUND' });
        return this.fetchDetail(db, taskId);
      }),
    );
  }

  async workflowConfig(user: AuthUser, workspaceId: string) {
    return this.db.asUser(user, async (db) => {
      const [statuses, priorities, types, settings] = await inSequence(
        () =>
          many(
            db,
            `select key, name, category, color, position from public.task_statuses where workspace_id = $1 order by position`,
            [workspaceId],
          ),
        () =>
          many(
            db,
            `select key, name, rank, color from public.task_priorities where workspace_id = $1 order by rank`,
            [workspaceId],
          ),
        () =>
          many(
            db,
            `select key, name, icon, color from public.task_types where workspace_id = $1 order by name`,
            [workspaceId],
          ),
        () =>
          many<{ workflow: unknown }>(
            db,
            `select settings -> 'workflow' as workflow from public.workspaces where id = $1`,
            [workspaceId],
          ),
      );
      return {
        statuses,
        priorities,
        types,
        workflow: settings[0]?.workflow ?? null,
      };
    });
  }
}

import { ForbiddenException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import {
  importTaskRowSchema,
  markdownToDoc,
  richTextToPlainText,
  sanitizeRichText,
  toCsv,
  type ExportFormat,
  type ImportTaskRow,
} from '@taskforge/shared';
import type { AuthUser } from '../auth/auth-user.js';
import { type Db, DatabaseService } from '../db/database.service.js';
import { withPgErrors } from '../db/pg-errors.js';
import { many, single } from '../db/query.js';
import { toDocx, toPdf, toPptx, toXlsx, type ExportTable } from './exporters.js';

const MIME: Record<ExportFormat, string> = {
  csv: 'text/csv; charset=utf-8',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  pdf: 'application/pdf',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
};

/** ID, Title, Project, Status, Priority, Assignees, Due date: what fits on a page or slide. */
const SUMMARY_COLUMNS = [0, 1, 2, 3, 4, 6, 9] as const;

const EXPORT_HEADERS = [
  'ID',
  'Title',
  'Project',
  'Status',
  'Priority',
  'Type',
  'Assignees',
  'Labels',
  'Start date',
  'Due date',
  'Story points',
  'Estimate (hours)',
  'Sprint',
  'Created',
  'Completed',
  'Description',
] as const;

export interface ImportRowError {
  row: number;
  message: string;
}

interface WorkflowLookup {
  statuses: Map<string, string>;
  priorities: Map<string, string>;
  types: Map<string, string>;
  members: Map<string, string>;
}

/** Matches either the key or the display name, case-insensitively. */
function lookup(map: Map<string, string>, value: string | undefined): string | undefined | null {
  if (!value) return undefined;
  return map.get(value.trim().toLowerCase()) ?? null;
}

/**
 * CSV export and import, and the numbers behind dashboards. Everything runs as
 * the requesting user, so RLS limits it to what they can see; exports and
 * imports are metered against the plan's monthly allowance.
 */
@Injectable()
export class DataService {
  constructor(@Inject(DatabaseService) private readonly db: DatabaseService) {}

  private async requirePermission(db: Db, workspaceId: string, permission: string) {
    const rows = await many<{ member: boolean; ok: boolean }>(
      db,
      'select app.is_member($1) as member, app.has_permission($1, $2) as ok',
      [workspaceId, permission],
    );
    if (!rows[0]?.member) throw new NotFoundException({ code: 'NOT_FOUND' });
    if (!rows[0].ok) throw new ForbiddenException({ code: 'FORBIDDEN', detail: permission });
  }

  /** Reserves one unit of a monthly quota; returns the reservation to settle. */
  private reserve(workspaceId: string, metric: string, entitlement: string): Promise<string> {
    return withPgErrors(
      this.db.asService(async (db) => {
        const row = await single<{ id: string }>(
          db,
          'select app_private.reserve_usage($1, $2, $3, 1) as id',
          [workspaceId, metric, entitlement],
        );
        return row.id;
      }),
    );
  }

  private settle(reservationId: string, commit: boolean) {
    return this.db.asService((db) =>
      db.query('select app_private.settle_usage($1, $2)', [reservationId, commit]),
    );
  }

  async exportTasks(
    user: AuthUser,
    workspaceId: string,
    projectId: string | undefined,
    format: ExportFormat = 'csv',
  ) {
    await this.db.asUser(user, (db) => this.requirePermission(db, workspaceId, 'exports.run'));
    const reservation = await this.reserve(workspaceId, 'export', 'exportsPerMonth');
    try {
      const rows = await this.db.asUser(user, (db) =>
        many<Record<string, unknown>>(
          db,
          `select p.key || '-' || t.number as id, t.title, p.name as project,
                  coalesce(st.name, t.status_key) as status, coalesce(pr.name, t.priority_key) as priority,
                  coalesce(ty.name, t.type_key) as type,
                  (select string_agg(pf.email, '; ' order by pf.email) from public.task_assignees a
                     join public.profiles pf on pf.id = a.user_id where a.task_id = t.id) as assignees,
                  array_to_string(t.labels, '; ') as labels,
                  to_char(t.start_date, 'YYYY-MM-DD') as start_date, to_char(t.due_date, 'YYYY-MM-DD') as due_date,
                  t.story_points::float as story_points,
                  round(t.estimate_minutes / 60.0, 2)::float as estimate_hours,
                  s.name as sprint, to_char(t.created_at, 'YYYY-MM-DD') as created,
                  to_char(t.completed_at, 'YYYY-MM-DD') as completed, t.description_text as description
             from public.tasks t
             join public.projects p on p.id = t.project_id
             left join public.task_statuses st on st.workspace_id = t.workspace_id and st.key = t.status_key
             left join public.task_priorities pr on pr.workspace_id = t.workspace_id and pr.key = t.priority_key
             left join public.task_types ty on ty.workspace_id = t.workspace_id and ty.key = t.type_key
             left join public.sprints s on s.id = t.sprint_id
            where t.workspace_id = $1 and t.deleted_at is null and ($2::uuid is null or t.project_id = $2)
            order by p.key, t.number`,
          [workspaceId, projectId ?? null],
        ),
      );
      const cells = rows.map((r) => [
        r.id,
        r.title,
        r.project,
        r.status,
        r.priority,
        r.type,
        r.assignees,
        r.labels,
        r.start_date,
        r.due_date,
        r.story_points,
        r.estimate_hours,
        r.sprint,
        r.created,
        r.completed,
        r.description,
      ]) as ExportTable['rows'];
      const meta = await this.exportMeta(user, workspaceId, projectId, rows);
      const table: ExportTable = {
        title: meta.title,
        subtitle: meta.subtitle,
        headers: EXPORT_HEADERS,
        rows: cells,
        summaryColumns: SUMMARY_COLUMNS,
        highlights: meta.highlights,
      };
      const body =
        format === 'xlsx'
          ? Buffer.from(toXlsx(table))
          : format === 'pptx'
            ? Buffer.from(toPptx(table))
            : format === 'pdf'
              ? await toPdf(table)
              : format === 'docx'
                ? await toDocx(table)
                : // A byte-order mark makes Excel open UTF-8 CSV correctly.
                  `\uFEFF${toCsv(EXPORT_HEADERS, cells)}`;
      await this.settle(reservation, true);
      return { body, contentType: MIME[format], extension: format, count: rows.length };
    } catch (err) {
      await this.settle(reservation, false);
      throw err;
    }
  }

  /** Title, subtitle and headline counts for page-based exports. */
  private async exportMeta(
    user: AuthUser,
    workspaceId: string,
    projectId: string | undefined,
    rows: Record<string, unknown>[],
  ) {
    const names = await this.db.asUser(user, (db) =>
      single<{ workspace: string; project: string | null }>(
        db,
        `select w.name as workspace, (select p.name from public.projects p where p.id = $2) as project
           from public.workspaces w where w.id = $1`,
        [workspaceId, projectId ?? null],
      ),
    );
    const byStatus = new Map<string, number>();
    for (const r of rows) {
      const status = typeof r.status === 'string' ? r.status : 'Unknown';
      byStatus.set(status, (byStatus.get(status) ?? 0) + 1);
    }
    const date = new Date().toISOString().slice(0, 10);
    return {
      title: names.project ? `${names.project} tasks` : `${names.workspace} tasks`,
      subtitle: `${names.workspace} · ${String(rows.length)} tasks · exported ${date}`,
      highlights: [
        { label: 'Tasks', value: rows.length },
        ...[...byStatus.entries()]
          .sort((a, b) => b[1] - a[1])
          .slice(0, 3)
          .map(([label, value]) => ({ label, value })),
      ],
    };
  }

  private async workflowLookup(db: Db, workspaceId: string): Promise<WorkflowLookup> {
    const index = (rows: { key: string; name: string }[]) => {
      const m = new Map<string, string>();
      for (const r of rows) {
        m.set(r.key.toLowerCase(), r.key);
        m.set(r.name.toLowerCase(), r.key);
      }
      return m;
    };
    const statuses = await many<{ key: string; name: string; category: string }>(
      db,
      'select key, name, category from public.task_statuses where workspace_id = $1 order by position',
      [workspaceId],
    );
    const priorities = await many<{ key: string; name: string }>(
      db,
      'select key, name from public.task_priorities where workspace_id = $1',
      [workspaceId],
    );
    const types = await many<{ key: string; name: string }>(
      db,
      'select key, name from public.task_types where workspace_id = $1',
      [workspaceId],
    );
    const members = await many<{ email: string; id: string }>(
      db,
      `select lower(p.email) as email, m.user_id as id from public.workspace_members m
         join public.profiles p on p.id = m.user_id where m.workspace_id = $1 and m.status = 'active'`,
      [workspaceId],
    );
    const statusMap = index(statuses);
    // Generic words from other tools map to the first status of that category.
    const CATEGORY_WORDS: Record<string, string[]> = {
      done: ['done', 'complete', 'completed', 'closed', 'finished', 'resolved'],
      todo: ['todo', 'to do', 'to-do', 'open', 'not started'],
      in_progress: ['in progress', 'in_progress', 'doing', 'wip', 'started', 'active'],
      review: ['review', 'in review', 'qa'],
      backlog: ['backlog', 'icebox', 'later'],
      cancelled: ['cancelled', 'canceled', "won't do", 'wont do'],
    };
    for (const [category, words] of Object.entries(CATEGORY_WORDS)) {
      const first = statuses.find((s) => s.category === category);
      if (!first) continue;
      for (const w of words) if (!statusMap.has(w)) statusMap.set(w, first.key);
    }
    return {
      statuses: statusMap,
      priorities: index(priorities),
      types: index(types),
      members: new Map(members.map((m) => [m.email, m.id])),
    };
  }

  /**
   * Imports tasks into a project. All-or-nothing: any invalid row, or hitting
   * a plan limit part-way, rolls the whole import back. A dry run validates and
   * reports without creating anything or using quota.
   */
  async importTasks(
    user: AuthUser,
    workspaceId: string,
    projectId: string,
    rawRows: unknown[],
    dryRun: boolean,
  ): Promise<{ valid: number; errors: ImportRowError[]; created: number; dryRun: boolean }> {
    const limit = await this.db.asUser(user, async (db) => {
      await this.requirePermission(db, workspaceId, 'imports.run');
      const project = await many(
        db,
        'select 1 from public.projects where id = $1 and workspace_id = $2',
        [projectId, workspaceId],
      );
      if (project.length === 0) throw new NotFoundException({ code: 'NOT_FOUND' });
      const row = await single<{ v: number | null }>(
        db,
        `select app.limit_of($1, 'recordsPerImport')::int as v`,
        [workspaceId],
      );
      return row.v;
    });
    if (limit !== null && rawRows.length > limit) {
      throw new ForbiddenException({
        code: 'IMPORT_TOO_LARGE',
        error: 'PlanLimit',
        limit,
        used: rawRows.length,
        message: `Your plan allows ${limit} rows per import; this file has ${rawRows.length}.`,
      });
    }

    const errors: ImportRowError[] = [];
    const parsed: { row: number; data: ImportTaskRow }[] = [];
    rawRows.forEach((raw, i) => {
      const result = importTaskRowSchema.safeParse(raw);
      if (!result.success) {
        errors.push({
          row: i + 1,
          message: result.error.issues
            .map((x) => `${x.path.join('.') || 'row'}: ${x.message}`)
            .join('; '),
        });
      } else {
        parsed.push({ row: i + 1, data: result.data });
      }
    });

    const resolved = await this.db.asUser(user, async (db) => {
      const wf = await this.workflowLookup(db, workspaceId);
      return parsed.map(({ row, data }) => {
        const status = lookup(wf.statuses, data.status);
        const priority = lookup(wf.priorities, data.priority);
        const type = lookup(wf.types, data.type);
        const assignee = data.assigneeEmail
          ? (wf.members.get(data.assigneeEmail.toLowerCase()) ?? null)
          : undefined;
        const problems: string[] = [];
        if (status === null) problems.push(`unknown status "${data.status ?? ''}"`);
        if (priority === null) problems.push(`unknown priority "${data.priority ?? ''}"`);
        if (type === null) problems.push(`unknown type "${data.type ?? ''}"`);
        if (assignee === null)
          problems.push(`${data.assigneeEmail ?? ''} is not a member of this workspace`);
        if (problems.length) errors.push({ row, message: problems.join('; ') });
        return { row, data, status, priority, type, assignee };
      });
    });

    errors.sort((a, b) => a.row - b.row);
    if (dryRun || errors.length > 0) {
      return { valid: rawRows.length - errors.length, errors, created: 0, dryRun: true };
    }

    const reservation = await this.reserve(workspaceId, 'import', 'importsPerMonth');
    try {
      const created = await withPgErrors(
        this.db.asUser(
          user,
          async (db) => {
            let count = 0;
            for (const r of resolved) {
              const doc = r.data.description
                ? sanitizeRichText(markdownToDoc(r.data.description))
                : null;
              const task = await single<{ id: string }>(
                db,
                `insert into public.tasks (workspace_id, project_id, title, description, description_text, type_key,
                                           status_key, priority_key, start_date, due_date, estimate_minutes,
                                           story_points, labels, reporter_id, created_by, position)
                 values ($1, $2, $3, $4, $5, coalesce($6, 'task'),
                         coalesce($7, (select key from public.task_statuses where workspace_id = $1
                                        order by (category = 'todo') desc, position limit 1)),
                         coalesce($8, 'none'), $9, $10, $11, $12, coalesce($13::text[], '{}'), auth.uid(), auth.uid(),
                         extract(epoch from clock_timestamp()))
                 returning id`,
                [
                  workspaceId,
                  projectId,
                  r.data.title,
                  doc,
                  doc ? richTextToPlainText(doc) : '',
                  r.type ?? null,
                  r.status ?? null,
                  r.priority ?? null,
                  r.data.startDate ?? null,
                  r.data.dueDate ?? null,
                  r.data.estimateHours === undefined ? null : Math.round(r.data.estimateHours * 60),
                  r.data.storyPoints ?? null,
                  r.data.labels ?? null,
                ],
              );
              if (r.assignee) {
                await db.query(
                  'insert into public.task_assignees (workspace_id, task_id, user_id) values ($1, $2, $3)',
                  [workspaceId, task.id, r.assignee],
                );
              }
              count++;
            }
            return count;
          },
          { activitySource: 'import' },
        ),
      );
      await this.settle(reservation, true);
      return { valid: created, errors: [], created, dryRun: false };
    } catch (err) {
      await this.settle(reservation, false);
      throw err;
    }
  }

  /** Numbers for the workspace (or one project) dashboard, limited by RLS to visible tasks. */
  async dashboard(user: AuthUser, workspaceId: string, projectId: string | undefined) {
    return this.db.asUser(user, async (db) => {
      await this.requirePermission(db, workspaceId, 'reports.view');
      const scope = `t.workspace_id = $1 and t.deleted_at is null and ($2::uuid is null or t.project_id = $2)`;
      const params = [workspaceId, projectId ?? null];
      const totals = await single<Record<string, number>>(
        db,
        `select count(*)::int as total,
                count(*) filter (where st.category not in ('done', 'cancelled'))::int as open,
                count(*) filter (where st.category = 'done')::int as done,
                count(*) filter (where st.category not in ('done', 'cancelled') and t.due_date < current_date)::int as overdue,
                count(*) filter (where st.category not in ('done', 'cancelled')
                                   and not exists (select 1 from public.task_assignees a where a.task_id = t.id))::int as unassigned,
                count(*) filter (where t.completed_at > now() - interval '7 days')::int as "doneThisWeek"
           from public.tasks t
           join public.task_statuses st on st.workspace_id = t.workspace_id and st.key = t.status_key
          where ${scope}`,
        params,
      );
      const byStatus = await many(
        db,
        `select st.key, st.name, st.color, st.category, count(t.id)::int as count
           from public.task_statuses st
           left join public.tasks t on t.workspace_id = st.workspace_id and t.status_key = st.key
                                   and t.deleted_at is null and ($2::uuid is null or t.project_id = $2)
          where st.workspace_id = $1
          group by st.key, st.name, st.color, st.category, st.position order by st.position`,
        params,
      );
      const byPriority = await many(
        db,
        `select pr.key, pr.name, pr.color, count(t.id)::int as count
           from public.task_priorities pr
           left join public.tasks t on t.workspace_id = pr.workspace_id and t.priority_key = pr.key
                                   and t.deleted_at is null and ($2::uuid is null or t.project_id = $2)
                                   and t.completed_at is null
          where pr.workspace_id = $1
          group by pr.key, pr.name, pr.color, pr.rank order by pr.rank desc`,
        params,
      );
      const byAssignee = await many(
        db,
        `select p.id as "userId", p.display_name as name,
                count(*) filter (where st.category not in ('done', 'cancelled'))::int as open,
                count(*) filter (where st.category = 'done')::int as done,
                count(*) filter (where st.category not in ('done', 'cancelled') and t.due_date < current_date)::int as overdue
           from public.tasks t
           join public.task_assignees a on a.task_id = t.id
           join public.profiles p on p.id = a.user_id
           join public.task_statuses st on st.workspace_id = t.workspace_id and st.key = t.status_key
          where ${scope}
          group by p.id, p.display_name order by open desc, name limit 20`,
        params,
      );
      const weekly = await many(
        db,
        `select to_char(w, 'YYYY-MM-DD') as week,
                (select count(*) from public.tasks t where ${scope}
                    and t.created_at >= w and t.created_at < w + interval '7 days')::int as created,
                (select count(*) from public.tasks t where ${scope}
                    and t.completed_at >= w and t.completed_at < w + interval '7 days')::int as completed
           from generate_series(date_trunc('week', now()) - interval '11 weeks', date_trunc('week', now()), interval '1 week') w
          order by w`,
        params,
      );
      const projects = await many(
        db,
        `select p.id, p.name, p.color, p.icon,
                count(t.id)::int as total, count(t.id) filter (where st.category = 'done')::int as done,
                count(t.id) filter (where st.category not in ('done', 'cancelled') and t.due_date < current_date)::int as overdue
           from public.projects p
           left join public.tasks t on t.project_id = p.id and t.deleted_at is null
           left join public.task_statuses st on st.workspace_id = t.workspace_id and st.key = t.status_key
          where p.workspace_id = $1 and p.status = 'active' and ($2::uuid is null or p.id = $2)
          group by p.id order by p.name`,
        params,
      );
      const dueSoon = await many(
        db,
        `select t.id, p.key || '-' || t.number as "displayId", t.title, to_char(t.due_date, 'YYYY-MM-DD') as "dueDate"
           from public.tasks t
           join public.projects p on p.id = t.project_id
           join public.task_statuses st on st.workspace_id = t.workspace_id and st.key = t.status_key
          where ${scope} and st.category not in ('done', 'cancelled')
            and t.due_date between current_date - 30 and current_date + 7
          order by t.due_date limit 10`,
        params,
      );
      return { totals, byStatus, byPriority, byAssignee, weekly, projects, dueSoon };
    });
  }
}

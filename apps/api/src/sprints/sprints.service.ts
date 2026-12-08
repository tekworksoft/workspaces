import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import {
  markdownToDoc,
  richTextToPlainText,
  sanitizeRichText,
  type CreateSprintInput,
  type UpdateSprintInput,
} from '@taskforge/shared';
import type { AuthUser } from '../auth/auth-user.js';
import { DatabaseService } from '../db/database.service.js';
import { withPgErrors } from '../db/pg-errors.js';
import { many, single } from '../db/query.js';

interface SprintRow {
  id: string;
  projectId: string;
  name: string;
  goal: unknown;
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

const SPRINT_COLUMNS = `s.id, s.project_id as "projectId", s.name, s.goal, s.status,
  to_char(s.start_date, 'YYYY-MM-DD') as "startDate", to_char(s.end_date, 'YYYY-MM-DD') as "endDate",
  s.completed_at as "completedAt", s.created_at as "createdAt",
  count(t.id)::int as "taskCount",
  count(t.id) filter (where st.category = 'done')::int as "doneCount",
  coalesce(sum(t.story_points), 0)::float as points,
  coalesce(sum(t.story_points) filter (where st.category = 'done'), 0)::float as "donePoints"`;

const SPRINT_FROM = `from public.sprints s
  left join public.tasks t on t.sprint_id = s.id and t.deleted_at is null
  left join public.task_statuses st on st.workspace_id = t.workspace_id and st.key = t.status_key`;

function goalDoc(goal: string | null | undefined): unknown {
  return goal ? sanitizeRichText(markdownToDoc(goal)) : null;
}

function present(row: SprintRow) {
  return {
    ...row,
    goal: row.goal ? richTextToPlainText(sanitizeRichText(row.goal)) : null,
  };
}

@Injectable()
export class SprintsService {
  constructor(@Inject(DatabaseService) private readonly db: DatabaseService) {}

  async list(user: AuthUser, projectId: string) {
    return this.db.asUser(user, async (db) => {
      const rows = await many<SprintRow>(
        db,
        `select ${SPRINT_COLUMNS} ${SPRINT_FROM}
          where s.project_id = $1
          group by s.id
          order by case s.status when 'active' then 0 when 'planned' then 1 else 2 end,
                   s.start_date nulls last, s.created_at`,
        [projectId],
      );
      return rows.map(present);
    });
  }

  async get(user: AuthUser, sprintId: string) {
    const row = await this.db.asUser(user, async (db) => {
      const rows = await many<SprintRow>(
        db,
        `select ${SPRINT_COLUMNS} ${SPRINT_FROM} where s.id = $1 group by s.id`,
        [sprintId],
      );
      return rows[0];
    });
    if (!row) throw new NotFoundException({ code: 'NOT_FOUND' });
    return present(row);
  }

  async create(user: AuthUser, projectId: string, input: CreateSprintInput) {
    const id = await withPgErrors(
      this.db.asUser(user, async (db) => {
        const rows = await many<{ id: string }>(
          db,
          `insert into public.sprints (workspace_id, project_id, name, goal, start_date, end_date)
           select p.workspace_id, p.id, $2, $3, $4, $5 from public.projects p where p.id = $1
           returning id`,
          [
            projectId,
            input.name,
            goalDoc(input.goal),
            input.startDate ?? null,
            input.endDate ?? null,
          ],
        );
        if (!rows[0]) throw new NotFoundException({ code: 'NOT_FOUND' });
        return rows[0].id;
      }),
    );
    return this.get(user, id);
  }

  async update(user: AuthUser, sprintId: string, input: UpdateSprintInput) {
    const sets: string[] = [];
    const params: unknown[] = [sprintId];
    const set = (column: string, value: unknown) => {
      params.push(value);
      sets.push(`${column} = $${params.length}`);
    };
    if (input.name !== undefined) set('name', input.name);
    if (input.goal !== undefined) set('goal', goalDoc(input.goal));
    if (input.startDate !== undefined) set('start_date', input.startDate);
    if (input.endDate !== undefined) set('end_date', input.endDate);
    if (sets.length > 0) {
      const updated = await withPgErrors(
        this.db.asUser(user, async (db) => {
          const { rowCount } = await db.query(
            `update public.sprints set ${sets.join(', ')} where id = $1`,
            params,
          );
          return rowCount ?? 0;
        }),
      );
      if (updated === 0) throw new NotFoundException({ code: 'NOT_FOUND' });
    }
    return this.get(user, sprintId);
  }

  /** Only planned sprints can be deleted; their tasks return to the backlog. */
  async remove(user: AuthUser, sprintId: string): Promise<void> {
    const deleted = await withPgErrors(
      this.db.asUser(user, async (db) => {
        const { rowCount } = await db.query(
          `delete from public.sprints where id = $1 and status = 'planned'`,
          [sprintId],
        );
        return rowCount ?? 0;
      }),
    );
    if (deleted === 0) throw new NotFoundException({ code: 'NOT_FOUND' });
  }

  async start(user: AuthUser, sprintId: string, startDate?: string, endDate?: string) {
    await withPgErrors(
      this.db.asUser(user, (db) =>
        db.query('select app.start_sprint($1, $2, $3)', [
          sprintId,
          startDate ?? null,
          endDate ?? null,
        ]),
      ),
    );
    return this.get(user, sprintId);
  }

  async complete(user: AuthUser, sprintId: string, moveToSprintId: string | null) {
    const moved = await withPgErrors(
      this.db.asUser(user, async (db) => {
        const row = await single<{ moved: number }>(
          db,
          'select app.complete_sprint($1, $2) as moved',
          [sprintId, moveToSprintId],
        );
        return row.moved;
      }),
    );
    return { sprint: await this.get(user, sprintId), movedTasks: moved };
  }
}

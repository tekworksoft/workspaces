import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import {
  PROJECT_TEMPLATES,
  projectSettingsSchema,
  readProjectSettings,
  type CreateProjectInput,
  type UpdateProjectInput,
} from '@taskforge/shared';
import type { AuthUser } from '../auth/auth-user.js';
import { cleanOptionalRichText } from '../common/rich-text.js';
import { DatabaseService } from '../db/database.service.js';
import { withPgErrors } from '../db/pg-errors.js';
import { many, single } from '../db/query.js';

const UPDATE_COLUMNS: Record<string, string> = {
  name: 'name',
  color: 'color',
  icon: 'icon',
  isPrivate: 'is_private',
  startDate: 'start_date',
  endDate: 'end_date',
};

function withSettings<T extends { settings?: unknown }>(row: T): T {
  return { ...row, settings: readProjectSettings(row.settings) };
}

const PROJECT_COLUMNS = `p.id, p.workspace_id as "workspaceId", p.key, p.name, p.description, p.color, p.icon,
  p.is_private as "isPrivate", p.status, p.start_date as "startDate", p.end_date as "endDate",
  p.created_at as "createdAt", p.settings,
  (select json_build_object('id', s.id, 'name', s.name, 'endDate', s.end_date) from public.sprints s
    where s.project_id = p.id and s.status = 'active') as "activeSprint",
  (select count(*)::int from public.tasks t where t.project_id = p.id and t.deleted_at is null) as "taskCount",
  (select count(*)::int from public.tasks t where t.project_id = p.id and t.deleted_at is null
     and t.completed_at is not null) as "completedCount"`;

@Injectable()
export class ProjectsService {
  constructor(@Inject(DatabaseService) private readonly db: DatabaseService) {}

  async list(user: AuthUser, workspaceId: string, includeArchived: boolean) {
    return this.db.asUser(user, async (db) => {
      const rows = await many(
        db,
        `select ${PROJECT_COLUMNS} from public.projects p
          where p.workspace_id = $1 and ($2 or p.status = 'active') order by p.name`,
        [workspaceId, includeArchived],
      );
      return rows.map(withSettings);
    });
  }

  async get(user: AuthUser, projectId: string) {
    const row = await this.db.asUser(user, async (db) => {
      const rows = await many(
        db,
        `select ${PROJECT_COLUMNS} from public.projects p where p.id = $1`,
        [projectId],
      );
      return rows[0];
    });
    if (!row) throw new NotFoundException({ code: 'NOT_FOUND' });
    return withSettings(row);
  }

  async create(user: AuthUser, workspaceId: string, input: CreateProjectInput) {
    const description = cleanOptionalRichText(input.description);
    const id = await withPgErrors(
      this.db.asUser(user, async (db) => {
        const row = await single<{ id: string }>(
          db,
          `insert into public.projects (workspace_id, key, name, description, color, is_private, start_date, end_date,
                                        created_by, icon, settings)
           values ($1, $2, $3, $4, coalesce($5, '#6366f1'), $6, $7, $8, auth.uid(), $9, $10) returning id`,
          [
            workspaceId,
            input.key,
            input.name,
            description?.doc ?? null,
            input.color ?? null,
            input.isPrivate,
            input.startDate ?? null,
            input.endDate ?? null,
            input.icon,
            projectSettingsSchema.parse(PROJECT_TEMPLATES[input.template].settings),
          ],
        );
        return row.id;
      }),
    );
    return this.get(user, id);
  }

  async update(user: AuthUser, projectId: string, input: UpdateProjectInput) {
    const sets: string[] = [];
    const params: unknown[] = [projectId];
    for (const [field, column] of Object.entries(UPDATE_COLUMNS)) {
      const value = (input as Record<string, unknown>)[field];
      if (value === undefined) continue;
      params.push(value);
      sets.push(`${column} = $${params.length}`);
    }
    if (input.description !== undefined) {
      params.push(cleanOptionalRichText(input.description ?? undefined)?.doc ?? null);
      sets.push(`description = $${params.length}`);
    }
    if (input.settings !== undefined) {
      params.push(input.settings);
      sets.push(`settings = $${params.length}`);
    }
    if (sets.length > 0) {
      const updated = await withPgErrors(
        this.db.asUser(user, async (db) => {
          const { rowCount } = await db.query(
            `update public.projects set ${sets.join(', ')}, updated_at = now() where id = $1`,
            params,
          );
          return rowCount ?? 0;
        }),
      );
      if (updated === 0) throw new NotFoundException({ code: 'NOT_FOUND' });
    }
    return this.get(user, projectId);
  }

  async setArchived(user: AuthUser, projectId: string, archived: boolean) {
    const updated = await withPgErrors(
      this.db.asUser(user, async (db) => {
        const { rowCount } = await db.query(
          `update public.projects set status = $2, archived_at = case when $2 = 'archived' then now() end,
                  updated_at = now() where id = $1`,
          [projectId, archived ? 'archived' : 'active'],
        );
        return rowCount ?? 0;
      }),
    );
    if (updated === 0) throw new NotFoundException({ code: 'NOT_FOUND' });
    return this.get(user, projectId);
  }

  async filePaths(user: AuthUser, projectId: string) {
    const row = await withPgErrors(
      this.db.asUser(user, (db) =>
        single<{ v: string[] }>(db, 'select app.project_file_paths($1) as v', [projectId]),
      ),
    );
    return { paths: row.v };
  }

  /** Deletes an archived project after the caller repeats its key (see app.delete_project). */
  async remove(user: AuthUser, projectId: string, confirm: string) {
    await withPgErrors(
      this.db.asUser(user, (db) =>
        db.query('select app.delete_project($1, $2)', [projectId, confirm]),
      ),
    );
    return { deleted: true };
  }
}

import { afterAll, describe, expect, it } from 'vitest';
import {
  addMember,
  as,
  asService,
  createProject,
  createTask,
  createUser,
  createWorkspace,
  expectPgError,
  one,
  pool,
} from './helpers.js';

afterAll(() => pool.end());

describe('deleting a project', () => {
  it('needs projects.delete, an archived project and the typed key', async () => {
    const owner = await createUser();
    const ws = await createWorkspace(owner);
    const member = await addMember(owner, ws, 'member');
    const project = await createProject(owner, ws, 'DEL');
    const task = await createTask(owner, ws, project);
    await asService((db) =>
      db.query(
        `insert into public.attachments (workspace_id, task_id, storage_path, file_name, mime_type, size_bytes, uploaded_by)
         values ($1::uuid, $2::uuid, $1::text || '/' || $2::text || '/x/a.pdf', 'a.pdf', 'application/pdf', 10, $3::uuid)`,
        [ws, task, owner],
      ),
    );

    await expectPgError(
      as(member, (db) => db.query(`select app.delete_project($1, 'DEL')`, [project])),
      '42501',
      'FORBIDDEN',
    );
    await expectPgError(
      as(member, (db) => db.query('select app.project_file_paths($1)', [project])),
      '42501',
      'FORBIDDEN',
    );
    await expectPgError(
      as(owner, (db) => db.query(`select app.delete_project($1, 'DEL')`, [project])),
      '22023',
      'PROJECT_NOT_ARCHIVED',
    );

    await as(owner, (db) =>
      db.query(
        `update public.projects set status = 'archived', archived_at = now() where id = $1`,
        [project],
      ),
    );
    const paths = await as(
      owner,
      async (db) =>
        (await one<{ v: string[] }>(db, 'select app.project_file_paths($1) as v', [project])).v,
    );
    expect(paths).toHaveLength(1);

    await expectPgError(
      as(owner, (db) => db.query(`select app.delete_project($1, 'WRONG')`, [project])),
      '22023',
      'CONFIRMATION_MISMATCH',
    );
    await as(owner, (db) => db.query(`select app.delete_project($1, 'DEL')`, [project]));

    const left = await asService(async (db) =>
      one<{ projects: string; tasks: string; files: string; audit: string }>(
        db,
        `select (select count(*) from public.projects where id = $1) as projects,
                (select count(*) from public.tasks where project_id = $1) as tasks,
                (select count(*) from public.attachments where task_id = $2) as files,
                (select count(*) from public.security_audit_logs
                  where action = 'project.deleted' and target_id = $1::text) as audit`,
        [project, task],
      ),
    );
    expect(left).toEqual({ projects: '0', tasks: '0', files: '0', audit: '1' });
  });
});

import { afterAll, describe, expect, it } from 'vitest';
import {
  addMember,
  as,
  createProject,
  createTask,
  createUser,
  createWorkspace,
  expectPgError,
  one,
  pool,
} from './helpers.js';

afterAll(() => pool.end());

async function setup() {
  const owner = await createUser();
  const ws = await createWorkspace(owner);
  const dev = await addMember(owner, ws, 'member');
  const project = await createProject(owner, ws, 'APP');
  const other = await createProject(owner, ws, 'OPS');
  return { owner, ws, dev, project, other };
}

const newSprint = (userId: string, ws: string, project: string, name: string) =>
  as(
    userId,
    async (db) =>
      (
        await one<{ id: string }>(
          db,
          `insert into sprints (workspace_id, project_id, name) values ($1, $2, $3) returning id`,
          [ws, project, name],
        )
      ).id,
  );

const plan = (userId: string, task: string, sprint: string | null) =>
  as(userId, (db) => db.query('update tasks set sprint_id = $2 where id = $1', [task, sprint]));

describe('sprints', () => {
  it('only members with sprints.manage can create sprints', async () => {
    const { owner, ws, dev, project } = await setup();
    await expectPgError(newSprint(dev, ws, project, 'Sprint 1'), '42501');
    expect(await newSprint(owner, ws, project, 'Sprint 1')).toMatch(/[0-9a-f-]{36}/);
  });

  it('keeps tasks within sprints of their own project', async () => {
    const { owner, ws, project, other } = await setup();
    const sprint = await newSprint(owner, ws, other, 'Ops sprint');
    const task = await createTask(owner, ws, project);
    await expectPgError(plan(owner, task, sprint), '22023', 'SPRINT_PROJECT_MISMATCH');
  });

  it('runs one sprint at a time and carries unfinished work over', async () => {
    const { owner, ws, project } = await setup();
    const s1 = await newSprint(owner, ws, project, 'Sprint 1');
    const s2 = await newSprint(owner, ws, project, 'Sprint 2');
    const done = await createTask(owner, ws, project, 'Done task');
    const open = await createTask(owner, ws, project, 'Open task');
    await plan(owner, done, s1);
    await plan(owner, open, s1);

    await as(owner, (db) => db.query('select app.start_sprint($1, null, null)', [s1]));
    await expectPgError(
      as(owner, (db) => db.query('select app.start_sprint($1, null, null)', [s2])),
      '22023',
      'SPRINT_ALREADY_ACTIVE',
    );
    // Status changes go through the lifecycle functions only.
    await expectPgError(
      as(owner, (db) => db.query(`update sprints set status = 'completed' where id = $1`, [s1])),
      '42501',
    );

    await as(owner, (db) =>
      db.query(`update tasks set status_key = 'cancelled' where id = $1`, [done]),
    );
    const moved = await as(
      owner,
      async (db) =>
        (await one<{ n: number }>(db, 'select app.complete_sprint($1, $2) as n', [s1, s2])).n,
    );
    expect(moved).toBe(1);

    const state = await as(owner, (db) =>
      db
        .query<{ id: string; sprint_id: string | null }>(
          'select id, sprint_id from tasks where id = any($1)',
          [[done, open]],
        )
        .then((r) => Object.fromEntries(r.rows.map((row) => [row.id, row.sprint_id]))),
    );
    expect(state[done]).toBe(s1);
    expect(state[open]).toBe(s2);
    const status = await as(
      owner,
      async (db) =>
        (await one<{ status: string }>(db, 'select status from sprints where id = $1', [s1]))
          .status,
    );
    expect(status).toBe('completed');

    // Nothing new can be planned into a finished sprint.
    const late = await createTask(owner, ws, project);
    await expectPgError(plan(owner, late, s1), '22023', 'SPRINT_COMPLETED');
  });

  it('stores board settings per project', async () => {
    const { owner, dev, project } = await setup();
    await as(owner, (db) =>
      db.query(`update projects set settings = $2 where id = $1`, [
        project,
        { methodology: 'scrum', groupBy: 'assignee' },
      ]),
    );
    const settings = await as(
      dev,
      async (db) =>
        (
          await one<{ settings: unknown }>(db, 'select settings from projects where id = $1', [
            project,
          ])
        ).settings,
    );
    expect(settings).toMatchObject({ methodology: 'scrum', groupBy: 'assignee' });
    await expectPgError(
      as(owner, (db) => db.query(`update projects set settings = '[]' where id = $1`, [project])),
      '23514',
    );
  });
});

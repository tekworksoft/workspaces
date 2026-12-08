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

describe('workspace creation', () => {
  it('creates defaults, a free subscription and the owner membership', async () => {
    const owner = await createUser();
    const ws = await createWorkspace(owner);
    const summary = await as(owner, (db) =>
      one<{
        statuses: number;
        priorities: number;
        types: number;
        roles: number;
        plan: string;
        role: string;
      }>(
        db,
        `select (select count(*)::int from task_statuses where workspace_id = $1) as statuses,
                (select count(*)::int from task_priorities where workspace_id = $1) as priorities,
                (select count(*)::int from task_types where workspace_id = $1) as types,
                (select count(*)::int from roles where workspace_id = $1) as roles,
                (select plan_code from subscriptions where workspace_id = $1) as plan,
                (select r.key from workspace_members m join roles r on r.id = m.role_id
                  where m.workspace_id = $1 and m.user_id = auth.uid()) as role`,
        [ws],
      ),
    );
    expect(summary).toEqual({
      statuses: 12,
      priorities: 6,
      types: 7,
      roles: 5,
      plan: 'free',
      role: 'owner',
    });
  });

  it('rejects duplicate slugs', async () => {
    const owner = await createUser();
    await createWorkspace(owner, 'unique-slug-test');
    await expectPgError(createWorkspace(owner, 'unique-slug-test'), '23505', 'SLUG_TAKEN');
  });

  it('writes a tamper-evident audit entry', async () => {
    const owner = await createUser();
    const ws = await createWorkspace(owner);
    const audit = await as(owner, (db) =>
      one<{ action: string }>(
        db,
        'select action from security_audit_logs where workspace_id = $1',
        [ws],
      ),
    );
    expect(audit.action).toBe('workspace.created');
  });
});

describe('tenant isolation', () => {
  it('hides other workspaces entirely', async () => {
    const a = await createUser();
    const b = await createUser();
    const wsA = await createWorkspace(a);
    await createWorkspace(b);
    const projectA = await createProject(a, wsA);
    await createTask(a, wsA, projectA);

    const seen = await as(b, (db) =>
      one<{ ws: number; projects: number; tasks: number; members: number; roles: number }>(
        db,
        `select (select count(*)::int from workspaces where id = $1) as ws,
                (select count(*)::int from projects where workspace_id = $1) as projects,
                (select count(*)::int from tasks where workspace_id = $1) as tasks,
                (select count(*)::int from workspace_members where workspace_id = $1) as members,
                (select count(*)::int from roles where workspace_id = $1) as roles`,
        [wsA],
      ),
    );
    expect(seen).toEqual({ ws: 0, projects: 0, tasks: 0, members: 0, roles: 0 });
  });

  it('blocks writes into another workspace', async () => {
    const a = await createUser();
    const b = await createUser();
    const wsA = await createWorkspace(a);
    const projectA = await createProject(a, wsA);
    const taskA = await createTask(a, wsA, projectA);

    await expectPgError(createTask(b, wsA, projectA), '42501');
    await expectPgError(createProject(b, wsA, 'HACK'), '42501');
    const updated = await as(b, (db) =>
      db.query(`update tasks set title = 'pwned' where id = $1`, [taskA]),
    );
    expect(updated.rowCount).toBe(0);
    await expectPgError(
      as(b, (db) =>
        db.query(`select app.invite_member($1, 'x@example.com', 'admin', 'tok-x')`, [wsA]),
      ),
      '42501',
    );
  });

  it('prevents cross-workspace references even for members of both', async () => {
    const a = await createUser();
    const wsA = await createWorkspace(a);
    const wsB = await createWorkspace(a);
    const projectB = await createProject(a, wsB);
    // A task in workspace A cannot point at a project in workspace B (RLS rejects it
    // first; the composite foreign key would reject it otherwise).
    await expectPgError(createTask(a, wsA, projectB), '42501');
    await expectPgError(
      pool.query(
        `insert into tasks (workspace_id, project_id, title, status_key, created_by) values ($1, $2, 'x', 'todo', $3)`,
        [wsA, projectB, a],
      ),
      '23503',
    );
    const outsider = await addMember(a, wsB, 'member');
    const projectA = await createProject(a, wsA);
    const taskA = await createTask(a, wsA, projectA);
    // A member of workspace B cannot be assigned to a task in workspace A.
    await expectPgError(
      as(a, (db) =>
        db.query(
          'insert into task_assignees (workspace_id, task_id, user_id) values ($1, $2, $3)',
          [wsA, taskA, outsider],
        ),
      ),
      '23503',
    );
  });

  it('keeps privileged tables closed to users', async () => {
    const a = await createUser();
    const ws = await createWorkspace(a);
    await expectPgError(
      as(a, (db) =>
        db.query(`update subscriptions set plan_code = 'enterprise' where workspace_id = $1`, [ws]),
      ),
      '42501',
    );
    await expectPgError(
      as(a, (db) => db.query(`insert into platform_admins (user_id) values (auth.uid())`)),
      '42501',
    );
    await expectPgError(
      as(a, (db) =>
        db.query(`update workspaces set owner_id = gen_random_uuid() where id = $1`, [ws]),
      ),
      '42501',
    );
    await expectPgError(
      as(a, (db) =>
        db.query(`select app_private.reserve_usage($1, 'ai_request', 'aiRequestsPerMonth', -100)`, [
          ws,
        ]),
      ),
      '42501',
    );
  });
});

describe('roles and permissions', () => {
  it('stops members from inviting or changing roles', async () => {
    const owner = await createUser();
    const ws = await createWorkspace(owner);
    const member = await addMember(owner, ws, 'member');
    await expectPgError(
      as(member, (db) =>
        db.query(`select app.invite_member($1, 'n@example.com', 'member', 'tok-m1')`, [ws]),
      ),
      '42501',
    );
    await expectPgError(
      as(member, (db) => db.query(`select app.change_member_role($1, auth.uid(), 'admin')`, [ws])),
      '42501',
    );
  });

  it('never lets anyone grant the owner role or touch the owner', async () => {
    const owner = await createUser();
    const ws = await createWorkspace(owner);
    const admin = await addMember(owner, ws, 'admin');
    await expectPgError(
      as(admin, (db) =>
        db.query(`select app.invite_member($1, 'o@example.com', 'owner', 'tok-o1')`, [ws]),
      ),
      '22023',
      'INVALID_ROLE',
    );
    await expectPgError(
      as(admin, (db) => db.query(`select app.change_member_role($1, $2, 'member')`, [ws, owner])),
      '42501',
      'OWNER_ROLE_LOCKED',
    );
    await expectPgError(
      as(admin, (db) => db.query(`select app.remove_member($1, $2)`, [ws, owner])),
      '42501',
    );
  });

  it('limits guests to explicitly shared projects', async () => {
    const owner = await createUser();
    const ws = await createWorkspace(owner);
    const guest = await addMember(owner, ws, 'guest');
    const shared = await createProject(owner, ws, 'SHR');
    await createProject(owner, ws, 'OTH');
    await as(owner, (db) =>
      db.query(
        `insert into project_members (workspace_id, project_id, user_id, role) values ($1, $2, $3, 'viewer')`,
        [ws, shared, guest],
      ),
    );
    const keys = await as(
      guest,
      async (db) => (await db.query<{ key: string }>('select key from projects order by key')).rows,
    );
    expect(keys).toEqual([{ key: 'SHR' }]);
  });

  it('hides private projects from members who are not on them', async () => {
    const owner = await createUser();
    const ws = await createWorkspace(owner);
    const member = await addMember(owner, ws, 'member');
    const priv = await createProject(owner, ws, 'SEC', true);
    await createTask(owner, ws, priv, 'Secret');
    const counts = await as(member, (db) =>
      one<{ p: number; t: number }>(
        db,
        `select (select count(*)::int from projects where id = $1) as p,
                (select count(*)::int from tasks where project_id = $1) as t`,
        [priv],
      ),
    );
    expect(counts).toEqual({ p: 0, t: 0 });
  });

  it('suspends access when the workspace is suspended', async () => {
    const owner = await createUser();
    const ws = await createWorkspace(owner);
    await asService((db) =>
      db.query(`update workspaces set status = 'suspended' where id = $1`, [ws]),
    );
    const seen = await as(owner, (db) =>
      one<{ n: number }>(db, 'select count(*)::int as n from workspaces where id = $1', [ws]),
    );
    expect(seen.n).toBe(0);
  });
});

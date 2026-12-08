import { afterAll, describe, expect, it } from 'vitest';
import { addMember, as, createUser, createWorkspace, expectPgError, one, pool } from './helpers.js';

afterAll(() => pool.end());

async function makeAdmin(): Promise<string> {
  const id = await createUser();
  await pool.query('insert into platform_admins (user_id) values ($1)', [id]);
  return id;
}

describe('platform administration', () => {
  it('is refused to ordinary users, including workspace owners', async () => {
    const owner = await createUser();
    await createWorkspace(owner);
    await expectPgError(
      as(owner, (db) => db.query('select app.admin_overview()')),
      '42501',
      'PLATFORM_ADMIN_REQUIRED',
    );
    const role = await as(
      owner,
      async (db) => (await one<{ r: string | null }>(db, 'select app.my_platform_role() as r')).r,
    );
    expect(role).toBeNull();
  });

  it('lists workspaces across tenants and changes plans with an audited reason', async () => {
    const admin = await makeAdmin();
    const owner = await createUser();
    const ws = await createWorkspace(owner);
    await addMember(owner, ws, 'member');

    const rows = await as(admin, (db) =>
      db
        .query<{ id: string; members: string; plan_code: string }>(
          'select * from app.admin_workspaces(null, 200, 0)',
        )
        .then((r) => r.rows),
    );
    const row = rows.find((r) => r.id === ws);
    expect(row).toMatchObject({ plan_code: 'free' });
    expect(Number(row?.members)).toBe(2);

    await expectPgError(
      as(admin, (db) => db.query(`select app.admin_set_plan($1, 'starter', null, '  ')`, [ws])),
      '22023',
      'REASON_REQUIRED',
    );
    await as(admin, (db) =>
      db.query(`select app.admin_set_plan($1, 'starter', null, 'Bank transfer verified')`, [ws]),
    );
    const seats = await as(
      owner,
      async (db) =>
        (await one<{ v: { limit: number } }>(db, 'select app.seat_usage($1) as v', [ws])).v,
    );
    expect(seats.limit).toBe(15);

    const audit = await as(
      admin,
      async (db) =>
        (
          await one<{ v: { action: string; actor: string }[] }>(
            db,
            'select app.admin_audit_log(50) as v',
          )
        ).v,
    );
    expect(audit.some((a) => a.action === 'admin.plan_changed')).toBe(true);
  });

  it('suspends a workspace without deleting it', async () => {
    const admin = await makeAdmin();
    const owner = await createUser();
    const ws = await createWorkspace(owner);
    await as(admin, (db) =>
      db.query(`select app.admin_set_workspace_status($1, 'suspended', 'Abuse report')`, [ws]),
    );
    const visible = await as(
      owner,
      async (db) => (await one<{ m: boolean }>(db, 'select app.is_member($1) as m', [ws])).m,
    );
    expect(visible).toBe(false);
    await as(admin, (db) =>
      db.query(`select app.admin_set_workspace_status($1, 'active', 'Resolved')`, [ws]),
    );
    const restored = await as(
      owner,
      async (db) => (await one<{ m: boolean }>(db, 'select app.is_member($1) as m', [ws])).m,
    );
    expect(restored).toBe(true);
  });

  it('only accepts environment-variable key references for AI providers', async () => {
    const admin = await makeAdmin();
    await expectPgError(
      as(admin, (db) =>
        db.query('select app.admin_save_ai_provider(null, $1)', [
          { provider: 'openai', model: 'gpt-x', label: 'x', apiKeyRef: 'sk-live-123' },
        ]),
      ),
      '22023',
      'INVALID_KEY_REFERENCE',
    );
    const id = await as(
      admin,
      async (db) =>
        (
          await one<{ id: string }>(db, 'select app.admin_save_ai_provider(null, $1) as id', [
            {
              provider: 'openai',
              model: 'test-model',
              label: 'OpenAI test',
              apiKeyRef: 'OPENAI_API_KEY',
              priority: 50,
            },
          ])
        ).id,
    );
    await as(admin, (db) => db.query('select app.admin_delete_ai_provider($1)', [id]));
  });

  it('cannot remove its own admin rights', async () => {
    const admin = await makeAdmin();
    await expectPgError(
      as(admin, (db) => db.query('select app.admin_set_platform_admin($1, false)', [admin])),
      '22023',
      'CANNOT_REMOVE_SELF',
    );
  });
});

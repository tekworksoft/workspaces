import { randomUUID } from 'node:crypto';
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
          await one<{ v: { items: { action: string; actor: string }[] } }>(
            db,
            'select app.admin_audit_page($1) as v',
            [{ category: 'admin', limit: 50 }],
          )
        ).v.items,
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

  it('pages, sorts and filters workspaces in the database', async () => {
    const admin = await makeAdmin();
    const tag = randomUUID().slice(0, 6);
    const owner = await createUser(`${tag}-owner@example.com`);
    const a = await createWorkspace(owner, `${tag}-alpha`);
    const b = await createWorkspace(owner, `${tag}-beta`);
    await addMember(owner, b, 'member');
    await as(admin, (db) =>
      db.query(`select app.admin_set_plan($1, 'starter', null, 'Test upgrade')`, [b]),
    );
    type Page = {
      total: number;
      items: { id: string; members: number; planCode: string; storageBytes: number }[];
    };
    const page = (q: Record<string, unknown>) =>
      as(
        admin,
        async (db) =>
          (await one<{ v: Page }>(db, 'select app.admin_workspaces_page($1) as v', [q])).v,
      );

    const byMembers = await page({ search: tag, sort: 'members', dir: 'desc', limit: 10 });
    expect(byMembers.total).toBe(2);
    expect(byMembers.items.map((w) => w.id)).toEqual([b, a]);
    expect(byMembers.items[0]?.storageBytes).toBe(0);

    const second = await page({ search: tag, sort: 'name', dir: 'asc', limit: 1, offset: 1 });
    expect(second.total).toBe(2);
    expect(second.items.map((w) => w.id)).toEqual([b]);

    const starter = await page({ search: tag, plan: 'starter' });
    expect(starter.items.map((w) => w.id)).toEqual([b]);

    // An unknown sort key is not placed in the query; it falls back to newest first.
    const odd = await page({ search: tag, sort: 'name; drop table public.workspaces' });
    expect(odd.total).toBe(2);

    await expectPgError(page({ status: 'deleted' }), '22023', 'INVALID_FILTER');
  });

  it('pages users and audit events and refuses non-admins', async () => {
    const admin = await makeAdmin();
    const tag = randomUUID().slice(0, 6);
    const owner = await createUser(`${tag}-x@example.com`);
    await createWorkspace(owner, `${tag}-gamma`);

    const users = await as(
      admin,
      async (db) =>
        (
          await one<{ v: { total: number; items: { id: string }[] } }>(
            db,
            'select app.admin_users_page($1) as v',
            [{ search: tag, admin: 'regular' }],
          )
        ).v,
    );
    expect(users.items.map((u) => u.id)).toEqual([owner]);

    const audit = await as(
      admin,
      async (db) =>
        (
          await one<{ v: { total: number; items: { action: string }[] } }>(
            db,
            'select app.admin_audit_page($1) as v',
            [{ category: 'workspace', days: 1, limit: 5 }],
          )
        ).v,
    );
    expect(audit.items.length).toBeGreaterThan(0);
    expect(audit.items.every((e) => e.action.startsWith('workspace.'))).toBe(true);

    for (const fn of ['admin_users_page', 'admin_audit_page', 'admin_workspaces_page']) {
      await expectPgError(
        as(owner, (db) => db.query(`select app.${fn}('{}'::jsonb)`)),
        '42501',
        'PLATFORM_ADMIN_REQUIRED',
      );
    }
    await expectPgError(
      as(owner, (db) => db.query('select app.admin_storage_summary()')),
      '42501',
      'PLATFORM_ADMIN_REQUIRED',
    );
  });

  it('applies a custom storage limit to the workspace and audits it', async () => {
    const admin = await makeAdmin();
    const owner = await createUser();
    const ws = await createWorkspace(owner);
    const fiftyGb = 50 * 1024 ** 3;
    await as(admin, (db) =>
      db.query(`select app.admin_set_overrides($1, $2, 'Annual contract')`, [
        ws,
        { storageBytes: fiftyGb },
      ]),
    );
    const limit = await as(
      owner,
      async (db) =>
        (await one<{ v: string }>(db, `select app.limit_of($1, 'storageBytes') as v`, [ws])).v,
    );
    expect(Number(limit)).toBe(fiftyGb);
    const detail = await as(
      admin,
      async (db) =>
        (
          await one<{
            v: { entitlements: { storageBytes: number }; audit: { action: string }[] };
          }>(db, 'select app.admin_workspace($1) as v', [ws])
        ).v,
    );
    expect(detail.entitlements.storageBytes).toBe(fiftyGb);
    expect(detail.audit.some((a) => a.action === 'admin.overrides_changed')).toBe(true);
  });
});

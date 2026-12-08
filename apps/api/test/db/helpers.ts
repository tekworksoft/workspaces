import { randomUUID } from 'node:crypto';
import pg from 'pg';

export const url = process.env.TEST_DATABASE_URL;
if (!url)
  throw new Error('TEST_DATABASE_URL is not set; run `pnpm test:db` from the repository root');

export const pool = new pg.Pool({ connectionString: url, max: 30 });

export interface PgError {
  code: string;
  message: string;
  detail?: string;
}

export async function createUser(
  email = `${randomUUID().slice(0, 8)}@example.com`,
): Promise<string> {
  const { rows } = await pool.query<{ id: string }>(
    `insert into auth.users (email, raw_user_meta_data) values ($1, $2) returning id`,
    [email, { display_name: email.split('@')[0] }],
  );
  return rows[0]!.id;
}

async function tx<T>(
  setup: string[],
  params: unknown[][],
  fn: (db: pg.PoolClient) => Promise<T>,
): Promise<T> {
  const client = await pool.connect();
  try {
    await client.query('begin');
    for (const [i, sql] of setup.entries()) await client.query(sql, params[i]);
    const result = await fn(client);
    await client.query('commit');
    return result;
  } catch (err) {
    await client.query('rollback');
    throw err;
  } finally {
    client.release();
  }
}

export function as<T>(
  userId: string,
  fn: (db: pg.PoolClient) => Promise<T>,
  settings: Record<string, string> = {},
) {
  const extra = Object.entries(settings);
  return tx(
    [
      `select set_config('request.jwt.claims', $1, true), set_config('request.jwt.claim.sub', $2, true)`,
      ...extra.map(() => 'select set_config($1, $2, true)'),
      'set local role authenticated',
    ],
    [[JSON.stringify({ sub: userId, role: 'authenticated' }), userId], ...extra, []],
    fn,
  );
}

export function asService<T>(fn: (db: pg.PoolClient) => Promise<T>) {
  return tx(['set local role service_role'], [[]], fn);
}

export async function one<T = Record<string, unknown>>(
  db: pg.PoolClient,
  sql: string,
  params: unknown[] = [],
): Promise<T> {
  const { rows } = await db.query(sql, params);
  return rows[0] as T;
}

export async function expectPgError(
  promise: Promise<unknown>,
  code: string,
  message?: string,
): Promise<PgError> {
  try {
    await promise;
  } catch (err) {
    const e = err as PgError;
    if (e.code !== code || (message && !e.message.includes(message))) {
      throw new Error(`Expected ${code} ${message ?? ''} but got ${e.code} ${e.message}`, {
        cause: err,
      });
    }
    return e;
  }
  throw new Error(`Expected error ${code} ${message ?? ''} but the operation succeeded`);
}

export const DEFAULTS = await import('../../dist/workspaces/workspace-defaults.js').then((m) =>
  m.buildWorkspaceDefaults(),
);

export async function createWorkspace(
  ownerId: string,
  slug = `ws-${randomUUID().slice(0, 8)}`,
): Promise<string> {
  return as(ownerId, async (db) => {
    const row = await one<{ id: string }>(db, 'select app.create_workspace($1, $2) as id', [
      {
        name: `Workspace ${slug}`,
        slug,
        organizationType: 'software',
        teamSize: '2-5',
        timezone: 'UTC',
        language: 'en',
        methodology: 'kanban',
      },
      DEFAULTS,
    ]);
    return row.id;
  });
}

/** Adds a member directly through the invitation flow. */
export async function addMember(
  ownerId: string,
  workspaceId: string,
  role: string,
): Promise<string> {
  const email = `${randomUUID().slice(0, 8)}@example.com`;
  const userId = await createUser(email);
  const token = `tok-${randomUUID()}`;
  await as(ownerId, (db) =>
    db.query('select app.invite_member($1, $2, $3, $4)', [workspaceId, email, role, token]),
  );
  await as(userId, (db) => db.query('select app.accept_invitation($1)', [token]));
  return userId;
}

export async function createProject(
  userId: string,
  workspaceId: string,
  key = 'PRJ',
  isPrivate = false,
): Promise<string> {
  return as(userId, async (db) => {
    const row = await one<{ id: string }>(
      db,
      `insert into public.projects (workspace_id, key, name, is_private, created_by)
       values ($1, $2, $3, $4, auth.uid()) returning id`,
      [workspaceId, key, `Project ${key}`, isPrivate],
    );
    return row.id;
  });
}

export async function createTask(
  userId: string,
  workspaceId: string,
  projectId: string,
  title = 'Task',
): Promise<string> {
  return as(userId, async (db) => {
    const row = await one<{ id: string }>(
      db,
      `insert into public.tasks (workspace_id, project_id, title, status_key, created_by)
       values ($1, $2, $3, 'todo', auth.uid()) returning id`,
      [workspaceId, projectId, title],
    );
    return row.id;
  });
}

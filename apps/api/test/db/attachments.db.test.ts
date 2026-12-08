import { randomUUID } from 'node:crypto';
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
  const guest = await addMember(owner, ws, 'guest');
  const project = await createProject(owner, ws);
  const task = await createTask(owner, ws, project, 'Spec review');
  return { owner, ws, dev, guest, project, task };
}

const pathFor = (ws: string, task: string, name = 'spec.pdf') =>
  `${ws}/${task}/${randomUUID()}/${name}`;

/** Simulates the browser upload: a storage row inserted under the user's own session. */
const upload = (userId: string, path: string, size: number) =>
  as(userId, (db) =>
    db.query(
      `insert into storage.objects (bucket_id, name, metadata) values ('attachments', $1, $2)`,
      [path, { size, mimetype: 'application/pdf' }],
    ),
  );

const register = (userId: string, task: string, path: string, claimedSize: number) =>
  as(
    userId,
    async (db) =>
      (
        await one<{ id: string }>(
          db,
          `select app.register_attachment($1, $2, 'spec.pdf', 'application/pdf', $3) as id`,
          [task, path, claimedSize],
        )
      ).id,
  );

describe('attachments', () => {
  it('lets members upload to tasks they can see and records the real size', async () => {
    const { ws, dev, task } = await setup();
    const path = pathFor(ws, task);
    await upload(dev, path, 2048);
    // The browser claims 1 byte; storage says 2048. Storage wins.
    const id = await register(dev, task, path, 1);
    const size = await as(
      dev,
      async (db) =>
        (
          await one<{ size_bytes: string }>(
            db,
            'select size_bytes from attachments where id = $1',
            [id],
          )
        ).size_bytes,
    );
    expect(Number(size)).toBe(2048);
    const activity = await as(
      dev,
      async (db) =>
        (
          await one<{ n: number }>(
            db,
            `select count(*)::int as n from task_activities where task_id = $1 and action = 'task.attachment_added'`,
            [task],
          )
        ).n,
    );
    expect(activity).toBe(1);
  });

  it('refuses uploads from outsiders, guests and into other tasks paths', async () => {
    const { ws, guest, dev, task, owner, project } = await setup();
    const outsider = await createUser();
    await expectPgError(upload(outsider, pathFor(ws, task), 10), '42501');
    await expectPgError(upload(guest, pathFor(ws, task), 10), '42501');
    // A path naming another task cannot be registered against this one.
    const other = await createTask(owner, ws, project, 'Other');
    const path = pathFor(ws, other);
    await upload(dev, path, 10);
    await expectPgError(register(dev, task, path, 10), '22023', 'INVALID_ATTACHMENT_PATH');
    // Registering requires the object to exist in storage.
    await expectPgError(
      register(dev, task, pathFor(ws, task), 10),
      '22023',
      'ATTACHMENT_NOT_UPLOADED',
    );
  });

  it('enforces the plan storage limit', async () => {
    const { ws, dev, task } = await setup();
    await pool.query(
      `update subscriptions set entitlement_overrides = '{"storageBytes": 5000}' where workspace_id = $1`,
      [ws],
    );
    const first = pathFor(ws, task);
    await upload(dev, first, 4000);
    await register(dev, task, first, 4000);
    const second = pathFor(ws, task);
    await upload(dev, second, 2000);
    const err = await expectPgError(
      register(dev, task, second, 2000),
      'TFQ01',
      'STORAGE_LIMIT_REACHED',
    );
    expect(JSON.parse(err.detail ?? '{}')).toMatchObject({ limit: 5000, used: 4000 });
  });

  it('lets only the uploader or task editors remove an attachment', async () => {
    const { ws, owner, dev, task } = await setup();
    const other = await addMember(owner, ws, 'member');
    const path = pathFor(ws, task);
    await upload(dev, path, 100);
    const id = await register(dev, task, path, 100);
    await expectPgError(
      as(other, (db) => db.query('select app.remove_attachment($1)', [id])),
      '42501',
    );
    const removed = await as(
      dev,
      async (db) => (await one<{ p: string }>(db, 'select app.remove_attachment($1) as p', [id])).p,
    );
    expect(removed).toBe(path);
    const visible = await as(dev, (db) =>
      db.query('select 1 from attachments where id = $1', [id]),
    );
    expect(visible.rowCount).toBe(0);
  });
});

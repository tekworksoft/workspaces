import { randomUUID } from 'node:crypto';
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
  type PgError,
} from './helpers.js';

afterAll(() => pool.end());

const invite = (owner: string, ws: string, email = `${randomUUID().slice(0, 8)}@example.com`) =>
  as(owner, (db) =>
    db.query(`select app.invite_member($1, $2, 'member', $3)`, [ws, email, `tok-${randomUUID()}`]),
  );

describe('free plan seat limit', () => {
  it('allows the owner plus four members, then blocks with usage details', async () => {
    const owner = await createUser();
    const ws = await createWorkspace(owner);
    await addMember(owner, ws, 'member');
    await addMember(owner, ws, 'member');
    await invite(owner, ws);
    await invite(owner, ws);
    const err = await expectPgError(invite(owner, ws), 'TFQ01', 'SEAT_LIMIT_REACHED');
    expect(JSON.parse(err.detail ?? '{}')).toEqual({ limit: 5, used: 5 });
    const usage = await as(owner, (db) =>
      one<{ u: unknown }>(db, 'select app.seat_usage($1) as u', [ws]),
    );
    expect(usage.u).toEqual({ used: 5, limit: 5, activeMembers: 3, pendingInvitations: 2 });
  });

  it('holds under concurrent invitations', async () => {
    const owner = await createUser();
    const ws = await createWorkspace(owner);
    const results = await Promise.allSettled(Array.from({ length: 12 }, () => invite(owner, ws)));
    const ok = results.filter((r) => r.status === 'fulfilled').length;
    const limited = results.filter(
      (r) => r.status === 'rejected' && (r.reason as PgError).message === 'SEAT_LIMIT_REACHED',
    ).length;
    expect(ok).toBe(4);
    expect(limited).toBe(8);
  });

  it('frees the seat when an invitation is revoked or expires', async () => {
    const owner = await createUser();
    const ws = await createWorkspace(owner);
    for (let i = 0; i < 4; i++) await invite(owner, ws);
    const pending = await as(owner, (db) =>
      one<{ id: string }>(db, `select id from invitations where workspace_id = $1 limit 1`, [ws]),
    );
    await as(owner, (db) => db.query('select app.revoke_invitation($1)', [pending.id]));
    await invite(owner, ws);
    await asService((db) =>
      db.query(
        `update invitations set expires_at = now() - interval '1 minute' where workspace_id = $1 and status = 'pending'
                and id = (select id from invitations where workspace_id = $1 and status = 'pending' limit 1)`,
        [ws],
      ),
    );
    await invite(owner, ws);
  });

  it('only lets the invited email accept', async () => {
    const owner = await createUser();
    const ws = await createWorkspace(owner);
    const stranger = await createUser();
    await as(owner, (db) =>
      db.query(`select app.invite_member($1, 'invitee@example.org', 'member', 'tok-email')`, [ws]),
    );
    await expectPgError(
      as(stranger, (db) => db.query(`select app.accept_invitation('tok-email')`)),
      '42501',
      'INVITATION_EMAIL_MISMATCH',
    );
  });

  it('respects plan changes made by the platform', async () => {
    const owner = await createUser();
    const ws = await createWorkspace(owner);
    await asService((db) =>
      db.query(`update subscriptions set plan_code = 'starter' where workspace_id = $1`, [ws]),
    );
    for (let i = 0; i < 14; i++) await invite(owner, ws);
    await expectPgError(invite(owner, ws), 'TFQ01', 'SEAT_LIMIT_REACHED');
    // A lapsed subscription falls back to the free plan without deleting anyone.
    await asService((db) =>
      db.query(`update subscriptions set status = 'expired' where workspace_id = $1`, [ws]),
    );
    await expectPgError(invite(owner, ws), 'TFQ01', 'SEAT_LIMIT_REACHED');
    const pending = await as(owner, (db) =>
      one<{ n: number }>(
        db,
        `select count(*)::int as n from invitations where workspace_id = $1 and status = 'pending'`,
        [ws],
      ),
    );
    expect(pending.n).toBe(14);
  });
});

describe('project and task limits', () => {
  it('blocks the fourth active project on the free plan', async () => {
    const owner = await createUser();
    const ws = await createWorkspace(owner);
    for (const key of ['AA', 'BB', 'CC']) await createProject(owner, ws, key);
    await expectPgError(createProject(owner, ws, 'DD'), 'TFQ01', 'PROJECT_LIMIT_REACHED');
  });

  it('blocks new active tasks over the limit', async () => {
    const owner = await createUser();
    const ws = await createWorkspace(owner);
    const project = await createProject(owner, ws);
    await asService((db) =>
      db.query(
        `update subscriptions set entitlement_overrides = '{"maxActiveTasks": 2}' where workspace_id = $1`,
        [ws],
      ),
    );
    await createTask(owner, ws, project);
    await createTask(owner, ws, project);
    await expectPgError(createTask(owner, ws, project), 'TFQ01', 'ACTIVE_TASK_LIMIT_REACHED');
  });

  it('treats a missing entitlement as denied', async () => {
    const owner = await createUser();
    const ws = await createWorkspace(owner);
    const limit = await as(owner, (db) =>
      one<{ l: string }>(db, `select app.limit_of($1, 'doesNotExist') as l`, [ws]),
    );
    expect(Number(limit.l)).toBe(0);
  });
});

describe('metered AI usage', () => {
  it('reserves atomically under concurrency and settles idempotently', async () => {
    const owner = await createUser();
    const ws = await createWorkspace(owner);
    const reserve = () =>
      asService((db) =>
        one<{ id: string }>(
          db,
          `select app_private.reserve_usage($1, 'ai_request', 'aiRequestsPerMonth', 1) as id`,
          [ws],
        ),
      );
    const results = await Promise.allSettled(Array.from({ length: 30 }, reserve));
    const ok = results.filter(
      (r): r is PromiseFulfilledResult<{ id: string }> => r.status === 'fulfilled',
    );
    // The Free plan allows 15 AI requests a month.
    expect(ok).toHaveLength(15);

    // Release five (cancelled requests), commit the rest; settling twice is a no-op.
    for (const [i, r] of ok.entries()) {
      await asService((db) =>
        db.query('select app_private.settle_usage($1, $2)', [r.value.id, i >= 5]),
      );
      await asService((db) =>
        db.query('select app_private.settle_usage($1, $2)', [r.value.id, true]),
      );
    }
    const usage = await as(owner, (db) =>
      one<{ u: { used: number; remaining: number; limit: number } }>(
        db,
        `select app.usage_summary($1, 'ai_request', 'aiRequestsPerMonth') as u`,
        [ws],
      ),
    );
    expect(usage.u.used).toBe(10);
    expect(usage.u.remaining).toBe(5);
  });

  it('cleans up reservations abandoned by crashed workers', async () => {
    const owner = await createUser();
    const ws = await createWorkspace(owner);
    await asService((db) =>
      db.query(`select app_private.reserve_usage($1, 'ai_request', 'aiRequestsPerMonth', 3)`, [ws]),
    );
    await asService((db) =>
      db.query(
        `update usage_reservations set created_at = now() - interval '1 hour' where workspace_id = $1`,
        [ws],
      ),
    );
    const released = await asService((db) =>
      one<{ n: number }>(db, `select app_private.release_stale_reservations() as n`),
    );
    expect(released.n).toBeGreaterThanOrEqual(1);
    const usage = await as(owner, (db) =>
      one<{ u: { used: number } }>(
        db,
        `select app.usage_summary($1, 'ai_request', 'aiRequestsPerMonth') as u`,
        [ws],
      ),
    );
    expect(usage.u.used).toBe(0);
  });
});

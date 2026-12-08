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

async function setup() {
  const owner = await createUser();
  const ws = await createWorkspace(owner);
  const pm = await addMember(owner, ws, 'project_manager');
  const dev = await addMember(owner, ws, 'member');
  const project = await createProject(owner, ws);
  const task = await createTask(owner, ws, project, 'Fix login');
  await as(owner, (db) =>
    db.query('insert into task_assignees (workspace_id, task_id, user_id) values ($1, $2, $3)', [
      ws,
      task,
      dev,
    ]),
  );
  return { owner, ws, pm, dev, project, task };
}

const actions = async (userId: string, taskId: string) =>
  as(userId, async (db) =>
    (
      await db.query<{ action: string }>(
        'select action from task_activities where task_id = $1 order by id',
        [taskId],
      )
    ).rows.map((r) => r.action),
  );

const setStatus = (
  userId: string,
  taskId: string,
  status: string,
  settings: Record<string, string> = {},
) =>
  as(
    userId,
    (db) => db.query('update tasks set status_key = $2 where id = $1', [taskId, status]),
    settings,
  );

describe('task numbering and activity', () => {
  it('numbers tasks per project and records attributed history', async () => {
    const { owner, ws, project, task, dev } = await setup();
    const second = await createTask(owner, ws, project);
    const numbers = await as(owner, (db) =>
      db.query<{ number: number }>('select number from tasks where id = any($1) order by number', [
        [task, second],
      ]),
    );
    expect(numbers.rows.map((r) => r.number)).toEqual([1, 2]);

    await setStatus(dev, task, 'in_progress');
    await as(dev, (db) => db.query(`update tasks set priority_key = 'high' where id = $1`, [task]));
    expect(await actions(dev, task)).toEqual([
      'task.created',
      'task.assignee_added',
      'task.status_changed',
      'task.work_started',
      'task.priority_changed',
    ]);
    const change = await as(dev, (db) =>
      one<{ actor_id: string; old_value: string; new_value: string; source: string }>(
        db,
        `select actor_id, old_value, new_value, source from task_activities where task_id = $1 and action = 'task.priority_changed'`,
        [task],
      ),
    );
    expect(change).toEqual({ actor_id: dev, old_value: 'none', new_value: 'high', source: 'user' });
  });

  it('coalesces rapid description edits into one version', async () => {
    const { dev, task } = await setup();
    for (const text of ['a', 'ab', 'abc']) {
      await as(dev, (db) =>
        db.query('update tasks set description = $2, description_text = $3 where id = $1', [
          task,
          { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text }] }] },
          text,
        ]),
      );
    }
    const versions = await as(dev, (db) =>
      db.query<{ content_text: string }>(
        'select content_text from task_description_versions where task_id = $1',
        [task],
      ),
    );
    expect(versions.rows).toEqual([{ content_text: 'abc' }]);
    expect((await actions(dev, task)).filter((a) => a === 'task.description_changed')).toHaveLength(
      1,
    );
  });

  it('does not let users forge or edit history', async () => {
    const { owner, ws, task } = await setup();
    await expectPgError(
      as(owner, (db) =>
        db.query(
          `insert into task_activities (workspace_id, task_id, action) values ($1, $2, 'task.approved')`,
          [ws, task],
        ),
      ),
      '42501',
    );
    await expectPgError(
      as(owner, (db) => db.query('delete from task_activities where task_id = $1', [task])),
      '42501',
    );
    await expectPgError(
      as(owner, (db) =>
        db.query(`update tasks set resolution_state = 'approved' where id = $1`, [task]),
      ),
      '42501',
    );
    await expectPgError(
      as(owner, (db) => db.query('delete from security_audit_logs')),
      '42501',
    );
  });

  it('hides activity older than the plan retention window', async () => {
    const { owner, ws, task } = await setup();
    await asService((db) =>
      db.query(
        `insert into task_activities (workspace_id, task_id, action, created_at)
         values ($1, $2, 'task.title_changed', now() - interval '45 days')`,
        [ws, task],
      ),
    );
    const old = await as(owner, (db) =>
      one<{ n: number }>(
        db,
        `select count(*)::int as n from task_activities where task_id = $1 and created_at < now() - interval '30 days'`,
        [task],
      ),
    );
    expect(old.n).toBe(0);
  });
});

describe('resolution workflow', () => {
  it('requires approval when configured and forbids self-review', async () => {
    const { owner, ws, pm, dev, task } = await setup();
    await as(owner, (db) =>
      db.query(
        `update workspaces set settings = jsonb_set(settings, '{workflow}', settings->'workflow' || '{"requireReviewerApproval": true, "requireResolutionNotes": true}') where id = $1`,
        [ws],
      ),
    );
    const blocked = await expectPgError(
      setStatus(dev, task, 'completed'),
      'TFW02',
      'COMPLETION_BLOCKED',
    );
    expect(JSON.parse(blocked.detail ?? '[]')).toEqual([
      'resolution_notes_required',
      'reviewer_approval_required',
    ]);

    const summary = {
      type: 'doc',
      content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Fixed' }] }],
    };
    await as(dev, (db) => db.query('select app.resolve_task($1, $2, false)', [task, { summary }]));
    const resolved = await as(dev, (db) =>
      one<{ status_key: string; resolution_state: string }>(
        db,
        'select status_key, resolution_state from tasks where id = $1',
        [task],
      ),
    );
    expect(resolved).toEqual({ status_key: 'resolved', resolution_state: 'submitted' });

    await expectPgError(
      as(dev, (db) => db.query(`select app.review_resolution($1, 'approve', null)`, [task])),
      '42501',
    );
    await expectPgError(setStatus(pm, task, 'completed'), 'TFW02', 'COMPLETION_BLOCKED');
    await as(pm, (db) => db.query(`select app.review_resolution($1, 'approve', null)`, [task]));
    await setStatus(pm, task, 'completed');

    // Reopening needs a reason when configured.
    await expectPgError(setStatus(pm, task, 'todo'), 'TFW03', 'REOPEN_REASON_REQUIRED');
    await as(pm, (db) =>
      db.query(`select app.reopen_task($1, 'Regression found in staging', null)`, [task]),
    );
    const reopened = await as(pm, (db) =>
      one<{ status_key: string; resolution_state: string; completed_at: string | null }>(
        db,
        'select status_key, resolution_state, completed_at from tasks where id = $1',
        [task],
      ),
    );
    expect(reopened).toEqual({
      status_key: 'reopened',
      resolution_state: 'none',
      completed_at: null,
    });

    const log = await actions(pm, task);
    expect(log.slice(-5)).toEqual([
      'task.approved',
      'task.status_changed',
      'task.completed',
      'task.status_changed',
      'task.reopened',
    ]);
    expect(log).toContain('task.resolved');
    const reason = await as(pm, (db) =>
      one<{ metadata: { reason: string } }>(
        db,
        `select metadata from task_activities where task_id = $1 and action = 'task.reopened'`,
        [task],
      ),
    );
    expect(reason.metadata.reason).toBe('Regression found in staging');
  });

  it('enforces configured transitions', async () => {
    const { owner, ws, dev, task } = await setup();
    await as(owner, (db) =>
      db.query(
        `insert into workflow_transitions (workspace_id, from_key, to_key) values ($1, 'todo', 'in_progress')`,
        [ws],
      ),
    );
    await expectPgError(setStatus(dev, task, 'testing'), 'TFW01', 'TRANSITION_NOT_ALLOWED');
    await setStatus(dev, task, 'in_progress');
  });

  it('lets assignees but not other members edit a task', async () => {
    const { owner, ws, dev, task } = await setup();
    const other = await addMember(owner, ws, 'member');
    const byOther = await as(other, (db) =>
      db.query(`update tasks set title = 'x' where id = $1`, [task]),
    );
    expect(byOther.rowCount).toBe(0);
    const byAssignee = await as(dev, (db) =>
      db.query(`update tasks set title = 'y' where id = $1`, [task]),
    );
    expect(byAssignee.rowCount).toBe(1);
  });
});

describe('AI conversation privacy', () => {
  it('keeps private conversations private and shares shared ones', async () => {
    const { owner, ws, dev, task } = await setup();
    const priv = await as(dev, (db) =>
      one<{ id: string }>(
        db,
        `insert into ai_conversations (workspace_id, task_id, owner_id, visibility) values ($1, $2, auth.uid(), 'private') returning id`,
        [ws, task],
      ),
    );
    const shared = await as(dev, (db) =>
      one<{ id: string }>(
        db,
        `insert into ai_conversations (workspace_id, task_id, owner_id, visibility) values ($1, $2, auth.uid(), 'shared') returning id`,
        [ws, task],
      ),
    );
    await asService((db) =>
      db.query(
        `insert into ai_messages (workspace_id, conversation_id, role, content) values ($1, $2, 'user', 'secret'), ($1, $3, 'user', 'hello')`,
        [ws, priv.id, shared.id],
      ),
    );
    const ownerSees = await as(owner, (db) =>
      db.query<{ content: string }>(
        'select content from ai_messages where conversation_id = any($1)',
        [[priv.id, shared.id]],
      ),
    );
    expect(ownerSees.rows).toEqual([{ content: 'hello' }]);
    await expectPgError(
      as(dev, (db) =>
        db.query(
          `insert into ai_messages (workspace_id, conversation_id, role, content) values ($1, $2, 'assistant', 'x')`,
          [ws, priv.id],
        ),
      ),
      '42501',
    );
  });
});

describe('security audit chain', () => {
  it('detects a modified record', async () => {
    const owner = await createUser();
    await createWorkspace(owner);
    const clean = await asService((db) =>
      db.query('select * from app_private.verify_audit_chain()'),
    );
    expect(clean.rows).toEqual([]);
    const client = await pool.connect();
    try {
      await client.query('alter table security_audit_logs disable trigger audit_append_only');
      await client.query(
        `update security_audit_logs set action = 'tampered' where id = (select min(id) from security_audit_logs)`,
      );
      await client.query('alter table security_audit_logs enable trigger audit_append_only');
      const broken = await client.query<{ first_broken_id: string }>(
        'select * from app_private.verify_audit_chain()',
      );
      expect(broken.rows).toHaveLength(1);
      await client.query('alter table security_audit_logs disable trigger audit_append_only');
      await client.query(
        `update security_audit_logs set action = 'workspace.created' where action = 'tampered'`,
      );
      await client.query('alter table security_audit_logs enable trigger audit_append_only');
    } finally {
      client.release();
    }
  });
});

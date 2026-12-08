import { richTextToPlainText, sanitizeRichText } from '@taskforge/shared';
import type { Db } from '../db/database.service.js';
import { fenceUntrusted } from './prompt.js';
import { inSequence, many } from '../db/query.js';

interface Section {
  title: string;
  body: string;
  /** Lower numbers are kept first when the budget is tight. */
  priority: number;
}

const docText = (doc: unknown) => (doc ? richTextToPlainText(sanitizeRichText(doc)) : '');

/**
 * Builds the task context with the caller's own database session, so row-level
 * security limits it to what the caller may see. Sections are trimmed to fit
 * a character budget derived from the model's input limit.
 */
/** Attachment text the caller is allowed to read, already verified against the task. */
export interface ContextDocument {
  fileName: string;
  mimeType: string;
  text: string;
}

export async function buildTaskContext(
  db: Db,
  taskId: string,
  maxChars: number,
  documents: ContextDocument[] = [],
  documentNote?: string,
): Promise<string | null> {
  const rows = await many<{
    workspace_id: string;
    title: string;
    display_id: string;
    project: string;
    description: unknown;
    type: string;
    status: string;
    priority: string;
    due_date: string | null;
    start_date: string | null;
    story_points: number | null;
    estimate_minutes: number | null;
    labels: string[];
    resolution_state: string;
    sprint: string | null;
    created_at: Date;
    completed_at: Date | null;
  }>(
    db,
    `select t.workspace_id, t.title, p.key || '-' || t.number as display_id, p.name as project, t.description,
            ty.name as type, st.name as status, pr.name as priority, t.due_date::text, t.start_date::text,
            t.story_points::float, t.estimate_minutes, t.labels, t.resolution_state, s.name as sprint,
            t.created_at, t.completed_at
       from public.tasks t
       join public.projects p on p.id = t.project_id
       left join public.sprints s on s.id = t.sprint_id
       left join public.task_types ty on ty.workspace_id = t.workspace_id and ty.key = t.type_key
       left join public.task_statuses st on st.workspace_id = t.workspace_id and st.key = t.status_key
       left join public.task_priorities pr on pr.workspace_id = t.workspace_id and pr.key = t.priority_key
      where t.id = $1`,
    [taskId],
  );
  const task = rows[0];
  if (!task) return null;

  const [
    priorities,
    statuses,
    types,
    members,
    files,
    assignees,
    checklist,
    subtasks,
    comments,
    resolution,
    activity,
    deps,
  ] = await inSequence(
    () =>
      many<{ key: string; name: string }>(
        db,
        'select key, name from public.task_priorities where workspace_id = $1 order by rank',
        [task.workspace_id],
      ),
    () =>
      many<{ key: string; name: string; category: string }>(
        db,
        'select key, name, category from public.task_statuses where workspace_id = $1 order by position',
        [task.workspace_id],
      ),
    () =>
      many<{ key: string; name: string }>(
        db,
        'select key, name from public.task_types where workspace_id = $1 order by name',
        [task.workspace_id],
      ),
    () =>
      many<{ name: string; email: string }>(
        db,
        `select p.display_name as name, p.email from public.workspace_members m
             join public.profiles p on p.id = m.user_id
            where m.workspace_id = $1 and m.status = 'active' order by p.display_name limit 100`,
        [task.workspace_id],
      ),
    () =>
      many<{ file_name: string; mime_type: string; size_bytes: string }>(
        db,
        `select file_name, mime_type, size_bytes from public.attachments
            where task_id = $1 and deleted_at is null order by created_at limit 50`,
        [taskId],
      ),
    () =>
      many<{ name: string; email: string }>(
        db,
        `select p.display_name as name, p.email from public.task_assignees a join public.profiles p on p.id = a.user_id
        where a.task_id = $1`,
        [taskId],
      ),
    () =>
      many<{ text: string; is_done: boolean }>(
        db,
        'select text, is_done from public.checklist_items where task_id = $1 order by position',
        [taskId],
      ),
    () =>
      many<{ title: string; status: string }>(
        db,
        `select title, status_key as status from public.tasks where parent_task_id = $1 and deleted_at is null
        order by position limit 50`,
        [taskId],
      ),
    () =>
      many<{ author: string; body_text: string; created_at: Date }>(
        db,
        `select p.display_name as author, c.body_text, c.created_at from public.comments c
         join public.profiles p on p.id = c.author_id
        where c.task_id = $1 and c.deleted_at is null order by c.created_at desc limit 20`,
        [taskId],
      ),
    () =>
      many<{ summary: unknown; testing: unknown; root_cause: unknown; state: string }>(
        db,
        `select summary, testing, root_cause, state from public.task_resolutions
        where task_id = $1 and state <> 'superseded' order by created_at desc limit 1`,
        [taskId],
      ),
    () =>
      many<{
        action: string;
        actor: string | null;
        old_value: unknown;
        new_value: unknown;
        created_at: Date;
      }>(
        db,
        `select a.action, p.display_name as actor, a.old_value, a.new_value, a.created_at
         from public.task_activities a left join public.profiles p on p.id = a.actor_id
        where a.task_id = $1 order by a.created_at desc limit 30`,
        [taskId],
      ),
    () =>
      many<{ kind: string; title: string; status: string }>(
        db,
        `select d.kind, t.title, t.status_key as status from public.task_dependencies d
         join public.tasks t on t.id = d.depends_on_task_id where d.task_id = $1`,
        [taskId],
      ),
  );

  const latestResolution = resolution[0];
  const sections: Section[] = [
    {
      title: 'Task',
      priority: 0,
      body: [
        `ID: ${task.display_id}`,
        `Title: ${task.title}`,
        `Project: ${task.project}`,
        `Type: ${task.type} · Status: ${task.status} · Priority: ${task.priority}`,
        `Start date: ${task.start_date ?? 'none'} · Due date: ${task.due_date ?? 'none'}`,
        `Story points: ${task.story_points ?? 'none'} · Estimate: ${
          task.estimate_minutes === null ? 'none' : `${String(task.estimate_minutes / 60)} hours`
        }`,
        `Labels: ${task.labels.length ? task.labels.join(', ') : 'none'}`,
        `Sprint: ${task.sprint ?? 'none'}`,
        assignees.length
          ? `Assignees: ${assignees.map((a) => `${a.name} <${a.email}>`).join(', ')}`
          : 'Assignees: none',
        `Created: ${task.created_at.toISOString().slice(0, 10)}${
          task.completed_at ? ` · Completed: ${task.completed_at.toISOString().slice(0, 10)}` : ''
        }`,
        `Resolution state: ${task.resolution_state}`,
      ]
        .filter(Boolean)
        .join('\n'),
    },
    {
      title: 'Workflow keys (use these exact keys in proposals)',
      priority: 0,
      body: [
        `Status keys: ${statuses.map((x) => `${x.key} (${x.name}, ${x.category})`).join(', ')}`,
        `Priority keys: ${priorities.map((x) => `${x.key} (${x.name})`).join(', ')}`,
        `Type keys: ${types.map((x) => `${x.key} (${x.name})`).join(', ')}`,
        `Members who can be assigned: ${members.map((m) => `${m.name} <${m.email}>`).join(', ')}`,
      ].join('\n'),
    },
    { title: 'Description', priority: 1, body: docText(task.description) || '(no description)' },
    {
      title: 'Checklist',
      priority: 2,
      body: checklist.map((c) => `${c.is_done ? '[x]' : '[ ]'} ${c.text}`).join('\n'),
    },
    {
      title: 'Subtasks',
      priority: 2,
      body: subtasks.map((s) => `- ${s.title} (${s.status})`).join('\n'),
    },
    {
      title: 'Dependencies',
      priority: 3,
      body: deps.map((d) => `- ${d.kind}: ${d.title} (${d.status})`).join('\n'),
    },
    {
      title: 'Latest resolution',
      priority: 3,
      body: latestResolution
        ? [
            `State: ${latestResolution.state}`,
            `Summary: ${docText(latestResolution.summary)}`,
            latestResolution.root_cause
              ? `Root cause: ${docText(latestResolution.root_cause)}`
              : '',
            latestResolution.testing ? `Testing: ${docText(latestResolution.testing)}` : '',
          ]
            .filter(Boolean)
            .join('\n')
        : '',
    },
    {
      title: 'Recent comments (newest first)',
      priority: 4,
      body: comments
        .map(
          (c) =>
            `[${c.created_at.toISOString().slice(0, 16)}] ${c.author}: ${c.body_text.slice(0, 2000)}`,
        )
        .join('\n'),
    },
    {
      title: 'Recent activity (newest first)',
      priority: 5,
      body: activity
        .map((a) => {
          const change =
            a.old_value !== null || a.new_value !== null
              ? ` (${JSON.stringify(a.old_value)} → ${JSON.stringify(a.new_value)})`
              : '';
          return `[${a.created_at.toISOString().slice(0, 16)}] ${a.actor ?? 'system'}: ${a.action}${change}`;
        })
        .join('\n'),
    },
    {
      title: 'Attachments',
      priority: 2,
      body: files.length
        ? files
            .map(
              (f) =>
                `- ${f.file_name} (${f.mime_type}, ${String(Math.ceil(Number(f.size_bytes) / 1024))} KB)`,
            )
            .join('\n') + (documentNote ? `\n${documentNote}` : '')
        : '(no attachments)',
    },
    {
      title: 'Attachment contents',
      priority: 3,
      body: documents.map((d) => `### ${d.fileName} (${d.mimeType})\n${d.text}`).join('\n\n'),
    },
  ].filter((s) => s.body.trim().length > 0);

  // Allocate the budget by priority; lower-priority sections are trimmed first.
  let remaining = maxChars;
  const kept = new Map<Section, string>();
  for (const section of [...sections].sort((a, b) => a.priority - b.priority)) {
    if (remaining <= 200) break;
    const body =
      section.body.length > remaining
        ? `${section.body.slice(0, remaining - 20)}\n…(truncated)`
        : section.body;
    kept.set(section, body);
    remaining -= body.length + section.title.length + 10;
  }
  const text = sections
    .filter((s) => kept.has(s))
    .map((s) => `## ${s.title}\n${kept.get(s)}`)
    .join('\n\n');
  return `<task_data>\n${fenceUntrusted(text)}\n</task_data>`;
}

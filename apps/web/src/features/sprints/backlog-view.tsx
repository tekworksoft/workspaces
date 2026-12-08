import { useMutation } from '@tanstack/react-query';
import {
  CalendarRange,
  CheckCircle2,
  MoreHorizontal,
  Pencil,
  Play,
  Plus,
  Target,
  Trash2,
} from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { Link } from 'react-router';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { DatePicker } from '@/components/ui/date-picker';
import { Dialog } from '@/components/ui/dialog';
import { Field, Input, NativeSelect, Textarea } from '@/components/ui/input';
import { Menu, MenuItem } from '@/components/ui/menu';
import { Badge, EmptyState, ErrorState, ProgressBar } from '@/components/ui/misc';
import { PageLoader } from '@/components/ui/spinner';
import { confirmAction } from '@/lib/confirm';
import { api, errorMessage } from '@/lib/api';
import type { Project, Sprint, Task, TaskDetail, WorkflowConfig } from '@/lib/types';
import { cn, formatDate } from '@/lib/utils';
import { useInvalidateSprints, useSprints } from '../projects/hooks';
import { useTasks } from '../tasks/hooks';
import { AssigneeStack, PriorityLabel, StatusBadge, TypeIcon } from '../tasks/task-bits';
import { useCan, useWorkspace } from '../workspaces/hooks';

/** Today plus `days`, as YYYY-MM-DD. */
function isoDaysFromNow(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return d.toISOString().slice(0, 10);
}

function daysLeft(endDate: string | null): string | null {
  if (!endDate) return null;
  const diff = Math.ceil(
    (new Date(`${endDate}T23:59:59`).getTime() - new Date().getTime()) / 86_400_000,
  );
  if (diff < 0) return `${-diff} day${diff === -1 ? '' : 's'} overdue`;
  if (diff === 0) return 'Ends today';
  return `${diff} day${diff === 1 ? '' : 's'} left`;
}

function SprintFormDialog({
  project,
  sprint,
  open,
  onOpenChange,
  suggestedName,
}: {
  project: Project;
  sprint?: Sprint;
  open: boolean;
  onOpenChange: (o: boolean) => void;
  suggestedName: string;
}) {
  const invalidate = useInvalidateSprints(project);
  const [name, setName] = useState(sprint?.name ?? suggestedName);
  const [goal, setGoal] = useState(sprint?.goal ?? '');
  const [startDate, setStartDate] = useState(() => sprint?.startDate ?? isoDaysFromNow(0));
  const [endDate, setEndDate] = useState(() => sprint?.endDate ?? isoDaysFromNow(14));
  const save = useMutation({
    mutationFn: () =>
      sprint
        ? api<Sprint>(`/sprints/${sprint.id}`, {
            method: 'PATCH',
            body: {
              name,
              goal: goal.trim() || null,
              startDate: startDate || null,
              endDate: endDate || null,
            },
          })
        : api<Sprint>(`/projects/${project.id}/sprints`, {
            method: 'POST',
            body: {
              name,
              ...(goal.trim() ? { goal: goal.trim() } : {}),
              ...(startDate ? { startDate } : {}),
              ...(endDate ? { endDate } : {}),
            },
          }),
    onSuccess: () => {
      invalidate();
      toast.success(sprint ? 'Sprint updated' : 'Sprint created');
      onOpenChange(false);
    },
  });
  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title={sprint ? 'Edit sprint' : 'New sprint'}
      description="Plan a time-boxed iteration. Move tasks into it from the backlog."
      footer={
        <>
          <Button
            variant="secondary"
            onClick={() => {
              onOpenChange(false);
            }}
          >
            Cancel
          </Button>
          <Button
            loading={save.isPending}
            disabled={!name.trim()}
            onClick={() => {
              save.mutate();
            }}
          >
            {sprint ? 'Save' : 'Create sprint'}
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <Field label="Name">
          {(p) => (
            <Input
              {...p}
              value={name}
              maxLength={120}
              onChange={(e) => {
                setName(e.target.value);
              }}
            />
          )}
        </Field>
        <Field label="Sprint goal" hint="What should this sprint achieve?">
          {(p) => (
            <Textarea
              {...p}
              value={goal}
              maxLength={2000}
              onChange={(e) => {
                setGoal(e.target.value);
              }}
            />
          )}
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Start">
            {(p) => (
              <DatePicker
                id={p.id}
                label="Sprint start"
                value={startDate || null}
                onChange={(v) => {
                  setStartDate(v ?? '');
                }}
              />
            )}
          </Field>
          <Field label="End">
            {(p) => (
              <DatePicker
                id={p.id}
                label="Sprint end"
                value={endDate || null}
                min={startDate || undefined}
                onChange={(v) => {
                  setEndDate(v ?? '');
                }}
              />
            )}
          </Field>
        </div>
      </div>
    </Dialog>
  );
}

function CompleteSprintDialog({
  project,
  sprint,
  planned,
  open,
  onOpenChange,
}: {
  project: Project;
  sprint: Sprint;
  planned: Sprint[];
  open: boolean;
  onOpenChange: (o: boolean) => void;
}) {
  const invalidate = useInvalidateSprints(project);
  const [target, setTarget] = useState('');
  const unfinished = sprint.taskCount - sprint.doneCount;
  const complete = useMutation({
    mutationFn: () =>
      api<{ movedTasks: number }>(`/sprints/${sprint.id}/complete`, {
        method: 'POST',
        body: { moveToSprintId: target || null },
      }),
    onSuccess: (res) => {
      invalidate();
      toast.success(
        res.movedTasks > 0
          ? `Sprint completed. ${res.movedTasks} unfinished task${res.movedTasks === 1 ? '' : 's'} moved.`
          : 'Sprint completed',
      );
      onOpenChange(false);
    },
  });
  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title={`Complete ${sprint.name}`}
      description={`${sprint.doneCount} of ${sprint.taskCount} tasks are done${
        sprint.points ? ` (${sprint.donePoints} of ${sprint.points} points)` : ''
      }.`}
      footer={
        <>
          <Button
            variant="secondary"
            onClick={() => {
              onOpenChange(false);
            }}
          >
            Cancel
          </Button>
          <Button
            loading={complete.isPending}
            onClick={() => {
              complete.mutate();
            }}
          >
            <CheckCircle2 aria-hidden /> Complete sprint
          </Button>
        </>
      }
    >
      {unfinished > 0 ? (
        <Field label={`Move ${unfinished} unfinished task${unfinished === 1 ? '' : 's'} to`}>
          {(p) => (
            <NativeSelect
              {...p}
              value={target}
              onChange={(e) => {
                setTarget(e.target.value);
              }}
            >
              <option value="">Backlog</option>
              {planned.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </NativeSelect>
          )}
        </Field>
      ) : (
        <p className="text-sm">Everything in this sprint is finished. 🎉</p>
      )}
    </Dialog>
  );
}

function TaskRow({
  task,
  config,
  href,
  sprints,
  canPlan,
  onMove,
}: {
  task: Task;
  config: WorkflowConfig | undefined;
  href: string;
  sprints: Sprint[];
  canPlan: boolean;
  onMove: (sprintId: string | null) => void;
}) {
  return (
    <li className="flex items-center gap-3 border-b border-border px-3 py-2 text-sm last:border-0 hover:bg-surface-muted/60">
      <TypeIcon typeKey={task.typeKey} config={config} />
      <span className="w-16 shrink-0 font-mono text-xs text-fg-muted">{task.displayId}</span>
      <Link to={href} className="min-w-0 flex-1 truncate hover:underline">
        {task.title}
      </Link>
      <span className="hidden md:inline">
        <PriorityLabel priorityKey={task.priorityKey} config={config} />
      </span>
      {task.storyPoints !== null ? (
        <span className="rounded bg-surface-muted px-1.5 text-xs text-fg-muted">
          {task.storyPoints} pt
        </span>
      ) : null}
      <StatusBadge statusKey={task.statusKey} config={config} />
      <span className="hidden sm:inline">
        <AssigneeStack assignees={task.assignees} max={2} />
      </span>
      {canPlan ? (
        <>
          <label htmlFor={`move-${task.id}`} className="sr-only">
            Move {task.displayId} to
          </label>
          <NativeSelect
            id={`move-${task.id}`}
            className="h-7 w-36 text-xs"
            value={task.sprintId ?? ''}
            onChange={(e) => {
              onMove(e.target.value || null);
            }}
          >
            <option value="">Backlog</option>
            {sprints.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
                {s.status === 'active' ? ' (active)' : ''}
              </option>
            ))}
          </NativeSelect>
        </>
      ) : null}
    </li>
  );
}

function Section({
  title,
  meta,
  actions,
  children,
  accent,
}: {
  title: ReactNode;
  meta?: ReactNode;
  actions?: ReactNode;
  children: ReactNode;
  accent?: boolean;
}) {
  return (
    <section
      className={cn(
        'overflow-hidden rounded-xl border bg-surface-raised',
        accent ? 'border-brand-500/50' : 'border-border',
      )}
    >
      <header
        className={cn(
          'flex flex-wrap items-center gap-3 px-4 py-3',
          accent && 'bg-brand-50/60 dark:bg-brand-500/10',
        )}
      >
        <div className="min-w-0 flex-1">
          <h2 className="flex items-center gap-2 font-semibold">{title}</h2>
          {meta ? <div className="mt-0.5 text-xs text-fg-muted">{meta}</div> : null}
        </div>
        {actions}
      </header>
      {children}
    </section>
  );
}

export function BacklogView({
  project,
  config,
}: {
  project: Project;
  config: WorkflowConfig | undefined;
}) {
  const ws = useWorkspace();
  const canPlan = useCan('sprints.manage');
  const sprints = useSprints(project.id);
  const tasks = useTasks(ws.id, { projectId: project.id });
  const invalidate = useInvalidateSprints(project);
  const [creating, setCreating] = useState(false);
  const [editing, setEditing] = useState<Sprint | null>(null);
  const [completing, setCompleting] = useState<Sprint | null>(null);

  const move = useMutation({
    mutationFn: ({ task, sprintId }: { task: Task; sprintId: string | null }) =>
      api<TaskDetail>(`/tasks/${task.id}`, {
        method: 'PATCH',
        body: { expectedVersion: task.version, sprintId },
      }),
    onSuccess: () => {
      invalidate();
    },
  });
  const start = useMutation({
    mutationFn: (s: Sprint) =>
      api<Sprint>(`/sprints/${s.id}/start`, {
        method: 'POST',
        body: {
          ...(s.startDate ? { startDate: s.startDate } : {}),
          ...(s.endDate ? { endDate: s.endDate } : {}),
        },
      }),
    onSuccess: (s) => {
      invalidate();
      toast.success(`${s.name} started`);
    },
  });
  const remove = useMutation({
    mutationFn: (s: Sprint) => api<undefined>(`/sprints/${s.id}`, { method: 'DELETE' }),
    onSuccess: () => {
      invalidate();
      toast.success('Sprint deleted; its tasks are back in the backlog');
    },
  });

  if (sprints.isPending || tasks.isPending) return <PageLoader />;
  if (sprints.error)
    return <ErrorState error={errorMessage(sprints.error)} retry={() => void sprints.refetch()} />;
  if (tasks.error)
    return <ErrorState error={errorMessage(tasks.error)} retry={() => void tasks.refetch()} />;

  const open = sprints.data.filter((s) => s.status !== 'completed');
  const active = open.find((s) => s.status === 'active');
  const planned = open.filter((s) => s.status === 'planned');
  const completed = sprints.data.filter((s) => s.status === 'completed');
  const tasksIn = (id: string | null) =>
    tasks.data.filter((t) => t.sprintId === id && !t.parentTaskId);
  const backlog = tasksIn(null).filter((t) => {
    const cat = config?.statuses.find((s) => s.key === t.statusKey)?.category;
    return cat !== 'done' && cat !== 'cancelled';
  });
  const href = (t: Task) => `/w/${ws.slug}/tasks/${t.id}`;
  const rows = (list: Task[]) =>
    list.length === 0 ? (
      <p className="border-t border-border px-4 py-6 text-center text-sm text-fg-muted">
        No tasks here yet. Use the “Move to” menu on a task to plan it.
      </p>
    ) : (
      <ul className="border-t border-border">
        {list.map((t) => (
          <TaskRow
            key={t.id}
            task={t}
            config={config}
            href={href(t)}
            sprints={open}
            canPlan={canPlan}
            onMove={(sprintId) => {
              move.mutate({ task: t, sprintId });
            }}
          />
        ))}
      </ul>
    );

  const sprintMenu = (s: Sprint) =>
    canPlan ? (
      <Menu
        trigger={
          <Button variant="ghost" size="icon" aria-label={`${s.name} actions`}>
            <MoreHorizontal aria-hidden />
          </Button>
        }
      >
        <MenuItem
          onSelect={() => {
            setEditing(s);
          }}
        >
          <Pencil aria-hidden /> Edit
        </MenuItem>
        {s.status === 'planned' ? (
          <MenuItem
            danger
            onSelect={() => {
              void confirmAction({
                title: `Delete ${s.name}?`,
                description: 'Its tasks go back to the backlog. No task is deleted.',
                confirmLabel: 'Delete sprint',
              }).then((ok) => {
                if (ok) remove.mutate(s);
              });
            }}
          >
            <Trash2 aria-hidden /> Delete
          </MenuItem>
        ) : null}
      </Menu>
    ) : null;

  return (
    <div className="mx-auto max-w-5xl space-y-5 p-4 md:p-6">
      <div className="flex flex-wrap items-center gap-3">
        <div className="flex-1">
          <h2 className="text-lg font-semibold">Backlog & sprints</h2>
          <p className="text-sm text-fg-muted">
            Plan work into time-boxed sprints. The board shows the active sprint.
          </p>
        </div>
        {canPlan ? (
          <Button
            onClick={() => {
              setCreating(true);
            }}
          >
            <Plus aria-hidden /> New sprint
          </Button>
        ) : null}
      </div>

      {open.length === 0 ? (
        <EmptyState
          icon={<CalendarRange />}
          title="No sprints yet"
          action={
            canPlan ? (
              <Button
                onClick={() => {
                  setCreating(true);
                }}
              >
                Plan your first sprint
              </Button>
            ) : undefined
          }
        >
          Create a sprint, move tasks from the backlog into it, then start it.
        </EmptyState>
      ) : null}

      {active ? (
        <Section
          accent
          title={
            <>
              {active.name}{' '}
              <Badge className="border-brand-500/40 text-brand-700 dark:text-brand-100">
                Active
              </Badge>
            </>
          }
          meta={
            <div className="space-y-1.5">
              <span>
                {formatDate(active.startDate)} – {formatDate(active.endDate)} ·{' '}
                {daysLeft(active.endDate)} · {active.doneCount}/{active.taskCount} done
                {active.points ? ` · ${active.donePoints}/${active.points} pts` : ''}
              </span>
              {active.goal ? (
                <span className="flex items-center gap-1">
                  <Target className="size-3" aria-hidden /> {active.goal}
                </span>
              ) : null}
              <ProgressBar
                value={active.doneCount}
                max={Math.max(active.taskCount, 1)}
                label={`${active.name} progress`}
              />
            </div>
          }
          actions={
            <>
              {canPlan ? (
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => {
                    setCompleting(active);
                  }}
                >
                  <CheckCircle2 aria-hidden /> Complete sprint
                </Button>
              ) : null}
              {sprintMenu(active)}
            </>
          }
        >
          {rows(tasksIn(active.id))}
        </Section>
      ) : null}

      {planned.map((s) => (
        <Section
          key={s.id}
          title={s.name}
          meta={
            <>
              {s.startDate ? `${formatDate(s.startDate)} – ${formatDate(s.endDate)} · ` : ''}
              {s.taskCount} task{s.taskCount === 1 ? '' : 's'}
              {s.points ? ` · ${s.points} pts` : ''}
              {s.goal ? ` · Goal: ${s.goal}` : ''}
            </>
          }
          actions={
            <>
              {canPlan ? (
                <Button
                  size="sm"
                  disabled={Boolean(active)}
                  title={active ? 'Complete the active sprint first' : undefined}
                  loading={start.isPending && start.variables.id === s.id}
                  onClick={() => {
                    start.mutate(s);
                  }}
                >
                  <Play aria-hidden /> Start sprint
                </Button>
              ) : null}
              {sprintMenu(s)}
            </>
          }
        >
          {rows(tasksIn(s.id))}
        </Section>
      ))}

      <Section
        title="Backlog"
        meta={`${backlog.length} open task${backlog.length === 1 ? '' : 's'} not in a sprint`}
      >
        {rows(backlog)}
      </Section>

      {completed.length > 0 ? (
        <details className="rounded-xl border border-border bg-surface-raised">
          <summary className="cursor-pointer px-4 py-3 text-sm font-medium">
            Completed sprints ({completed.length})
          </summary>
          <ul className="border-t border-border text-sm">
            {completed.map((s) => (
              <li
                key={s.id}
                className="flex items-center gap-3 border-b border-border px-4 py-2 last:border-0"
              >
                <CheckCircle2 className="size-4 text-success" aria-hidden />
                <span className="flex-1">{s.name}</span>
                <span className="text-xs text-fg-muted">
                  {s.doneCount}/{s.taskCount} done{s.points ? ` · ${s.donePoints} pts` : ''} ·
                  finished {s.completedAt ? formatDate(s.completedAt) : ''}
                </span>
              </li>
            ))}
          </ul>
        </details>
      ) : null}

      {creating ? (
        <SprintFormDialog
          project={project}
          open
          onOpenChange={setCreating}
          suggestedName={`Sprint ${sprints.data.length + 1}`}
        />
      ) : null}
      {editing ? (
        <SprintFormDialog
          project={project}
          sprint={editing}
          open
          suggestedName={editing.name}
          onOpenChange={(o) => {
            if (!o) setEditing(null);
          }}
        />
      ) : null}
      {completing ? (
        <CompleteSprintDialog
          project={project}
          sprint={completing}
          planned={planned}
          open
          onOpenChange={(o) => {
            if (!o) setCompleting(null);
          }}
        />
      ) : null}
    </div>
  );
}

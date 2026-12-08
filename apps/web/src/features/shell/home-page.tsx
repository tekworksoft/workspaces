import { CalendarClock, CircleCheck, FolderKanban, LayoutDashboard, ListTodo } from 'lucide-react';
import { Link } from 'react-router';
import { Card, EmptyState, ErrorState } from '@/components/ui/misc';
import { PageLoader } from '@/components/ui/spinner';
import { errorMessage } from '@/lib/api';
import type { Task } from '@/lib/types';
import { displayNameOf, useAuth } from '../auth/auth-context';
import { useProjects } from '../projects/hooks';
import { ProjectIcon } from '../projects/project-icon';
import { useTasks } from '../tasks/hooks';
import { DueDate, isOverdue, PriorityLabel, StatusBadge } from '../tasks/task-bits';
import { useWorkflow, useWorkspace } from '../workspaces/hooks';

function greeting(): string {
  const hour = new Date().getHours();
  return hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening';
}

function completedWithinDays(task: Task, days: number): boolean {
  return (
    task.completedAt !== null &&
    Date.now() - new Date(task.completedAt).getTime() < days * 86_400_000
  );
}

export function HomePage() {
  const ws = useWorkspace();
  const { user } = useAuth();
  const workflow = useWorkflow(ws.id);
  const mine = useTasks(ws.id, { assigneeId: user?.id }, Boolean(user));
  const projects = useProjects(ws.id);
  if (mine.isPending || workflow.isPending) return <PageLoader />;
  if (mine.error)
    return (
      <div className="p-6">
        <ErrorState error={errorMessage(mine.error)} retry={() => void mine.refetch()} />
      </div>
    );

  const category = (t: Task) =>
    workflow.data?.statuses.find((s) => s.key === t.statusKey)?.category;
  const open = mine.data.filter((t) => category(t) !== 'done' && category(t) !== 'cancelled');
  const overdue = open.filter((t) => isOverdue(t.dueDate, t.completedAt));
  const doneThisWeek = mine.data.filter((t) => completedWithinDays(t, 7));
  const sorted = [...open].sort((a, b) => (a.dueDate ?? '9999').localeCompare(b.dueDate ?? '9999'));

  return (
    <div className="mx-auto max-w-5xl space-y-6 p-6">
      <section className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-brand-600 via-brand-500 to-[oklch(0.62_0.17_300)] p-6 text-white shadow-lg">
        <div className="relative z-10 flex flex-wrap items-end gap-4">
          <div className="flex-1">
            <p className="text-sm text-white/80">{greeting()}</p>
            <h1 className="text-2xl font-semibold">{displayNameOf(user)}</h1>
            <p className="mt-1 text-sm text-white/85">
              {open.length === 0
                ? 'You are all caught up.'
                : `You have ${open.length} open task${open.length === 1 ? '' : 's'}${
                    overdue.length ? `, ${overdue.length} overdue` : ''
                  }.`}
            </p>
          </div>
          <div className="flex gap-2">
            <Link
              to={`/w/${ws.slug}/dashboard`}
              className="inline-flex items-center gap-1.5 rounded-md bg-white/15 px-3 py-2 text-sm font-medium backdrop-blur hover:bg-white/25"
            >
              <LayoutDashboard className="size-4" aria-hidden /> Dashboard
            </Link>
            <Link
              to={`/w/${ws.slug}/projects`}
              className="inline-flex items-center gap-1.5 rounded-md bg-white px-3 py-2 text-sm font-medium text-brand-700 hover:bg-white/90"
            >
              <FolderKanban className="size-4" aria-hidden /> Projects
            </Link>
          </div>
        </div>
        <div
          className="pointer-events-none absolute -top-16 -right-16 size-56 rounded-full bg-white/10"
          aria-hidden
        />
        <div
          className="pointer-events-none absolute -bottom-20 left-1/3 size-48 rounded-full bg-white/5"
          aria-hidden
        />
      </section>
      <div className="grid gap-4 sm:grid-cols-3">
        {(
          [
            ['Open tasks assigned to you', open.length, ListTodo],
            ['Overdue', overdue.length, CalendarClock],
            ['Completed in the last 7 days', doneThisWeek.length, CircleCheck],
          ] as const
        ).map(([label, value, Icon]) => (
          <Card key={label} className="flex items-center gap-3">
            <Icon className="size-6 text-brand-600" aria-hidden />
            <div>
              <div className="text-2xl font-semibold">{value}</div>
              <div className="text-xs text-fg-muted">{label}</div>
            </div>
          </Card>
        ))}
      </div>
      {(projects.data ?? []).length > 0 ? (
        <section>
          <h2 className="mb-3 font-semibold">Your projects</h2>
          <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {(projects.data ?? []).slice(0, 8).map((p) => (
              <li key={p.id}>
                <Link
                  to={`/w/${ws.slug}/projects/${p.id}`}
                  className="flex items-center gap-3 rounded-xl border border-border bg-surface-raised p-3 transition-shadow hover:shadow-md"
                >
                  <ProjectIcon icon={p.icon} color={p.color} />
                  <span className="min-w-0">
                    <span className="block truncate text-sm font-medium">{p.name}</span>
                    <span className="text-xs text-fg-muted">
                      {p.completedCount}/{p.taskCount} done
                      {p.activeSprint ? ` · ${p.activeSprint.name}` : ''}
                    </span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
      <section>
        <h2 className="mb-3 font-semibold">My work</h2>
        {sorted.length === 0 ? (
          <EmptyState title="Nothing assigned to you" icon={<CircleCheck />}>
            Tasks assigned to you across all projects show up here.
          </EmptyState>
        ) : (
          <Card className="p-0">
            <ul>
              {sorted.map((t) => (
                <li
                  key={t.id}
                  className="flex items-center gap-3 border-b border-border px-4 py-2.5 text-sm last:border-0"
                >
                  <span className="w-20 shrink-0 font-mono text-xs text-fg-muted">
                    {t.displayId}
                  </span>
                  <Link
                    to={`/w/${ws.slug}/tasks/${t.id}`}
                    className="min-w-0 flex-1 truncate hover:underline"
                  >
                    {t.title}
                  </Link>
                  <PriorityLabel priorityKey={t.priorityKey} config={workflow.data} />
                  <StatusBadge statusKey={t.statusKey} config={workflow.data} />
                  <span className="w-28 text-right">
                    <DueDate dueDate={t.dueDate} completedAt={t.completedAt} />
                  </span>
                </li>
              ))}
            </ul>
          </Card>
        )}
      </section>
    </div>
  );
}

import { CalendarClock, CircleCheck, ListTodo } from 'lucide-react';
import { Link } from 'react-router';
import { Card, EmptyState, ErrorState } from '@/components/ui/misc';
import { PageLoader } from '@/components/ui/spinner';
import { errorMessage } from '@/lib/api';
import type { Task } from '@/lib/types';
import { displayNameOf, useAuth } from '../auth/auth-context';
import { useTasks } from '../tasks/hooks';
import { DueDate, isOverdue, PriorityLabel, StatusBadge } from '../tasks/task-bits';
import { useWorkflow, useWorkspace } from '../workspaces/hooks';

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
    <div className="mx-auto max-w-4xl space-y-6 p-6">
      <h1 className="text-2xl font-semibold">Welcome back, {displayNameOf(user)}</h1>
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

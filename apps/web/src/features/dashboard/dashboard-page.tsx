import { useQuery } from '@tanstack/react-query';
import {
  AlertTriangle,
  CalendarClock,
  CheckCircle2,
  CircleDot,
  Download,
  LayoutDashboard,
  UserX,
} from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router';
import { BarList, ChartCard, StatTile, TrendChart } from '@/components/charts';
import { Button } from '@/components/ui/button';
import { Select } from '@/components/ui/select';
import { Card, ErrorState, ProgressBar } from '@/components/ui/misc';
import { PageLoader } from '@/components/ui/spinner';
import { api, errorMessage } from '@/lib/api';
import { formatDate } from '@/lib/utils';
import { useProjects } from '../projects/hooks';
import { ProjectIcon } from '../projects/project-icon';
import { useCan, useWorkspace } from '../workspaces/hooks';
import { useExportTasks } from './export';

interface Dashboard {
  totals: {
    total: number;
    open: number;
    done: number;
    overdue: number;
    unassigned: number;
    doneThisWeek: number;
  };
  byStatus: { key: string; name: string; color: string; category: string; count: number }[];
  byPriority: { key: string; name: string; color: string; count: number }[];
  byAssignee: { userId: string; name: string; open: number; done: number; overdue: number }[];
  weekly: { week: string; created: number; completed: number }[];
  projects: {
    id: string;
    name: string;
    color: string;
    icon: string;
    total: number;
    done: number;
    overdue: number;
  }[];
  dueSoon: { id: string; displayId: string; title: string; dueDate: string }[];
}

function weekLabel(iso: string): string {
  return new Date(`${iso}T00:00:00`).toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
  });
}

function isPast(iso: string): boolean {
  return new Date(`${iso}T23:59:59`).getTime() < Date.now();
}

export function DashboardPage() {
  const ws = useWorkspace();
  const canExport = useCan('exports.run');
  const projects = useProjects(ws.id);
  const [projectId, setProjectId] = useState('');
  const exportTasks = useExportTasks(ws.id);
  const q = useQuery({
    queryKey: ['dashboard', ws.id, projectId],
    placeholderData: (prev) => prev,
    queryFn: () =>
      api<Dashboard>(`/workspaces/${ws.id}/dashboard${projectId ? `?projectId=${projectId}` : ''}`),
  });

  return (
    <div className="mx-auto max-w-6xl space-y-5 p-6">
      <div className="flex flex-wrap items-center gap-3">
        <div className="flex-1">
          <h1 className="text-3xl font-bold tracking-tight">Dashboard</h1>
          <p className="mt-1 text-fg-muted">
            How work is moving across {projectId === '' ? 'all projects' : 'this project'}.
          </p>
        </div>
        <Select
          id="dash-project"
          label="Project"
          className="w-56"
          value={projectId === '' ? 'all' : projectId}
          onChange={(v) => {
            setProjectId(v === 'all' ? '' : v);
          }}
          options={[
            { value: 'all', label: 'All projects', icon: <LayoutDashboard aria-hidden /> },
            ...(projects.data ?? []).map((p) => ({
              value: p.id,
              label: p.name,
              icon: <ProjectIcon icon={p.icon} color={p.color} size="sm" />,
            })),
          ]}
        />
        {canExport ? (
          <Button
            variant="secondary"
            loading={exportTasks.isPending}
            onClick={() => {
              exportTasks.mutate(projectId || undefined);
            }}
          >
            <Download aria-hidden /> Export CSV
          </Button>
        ) : null}
      </div>

      {q.error ? <ErrorState error={errorMessage(q.error)} retry={() => void q.refetch()} /> : null}
      {!q.data ? (
        q.isPending ? (
          <PageLoader />
        ) : null
      ) : (
        <>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <StatTile
              icon={<CircleDot />}
              label="Open tasks"
              value={q.data.totals.open}
              hint={`${q.data.totals.total} in total`}
            />
            <StatTile
              icon={<CheckCircle2 />}
              accent="emerald"
              label="Completed this week"
              value={q.data.totals.doneThisWeek}
              hint={`${q.data.totals.done} done overall`}
            />
            <StatTile
              icon={<AlertTriangle />}
              accent="rose"
              label="Overdue"
              value={q.data.totals.overdue}
              tone={q.data.totals.overdue > 0 ? 'danger' : 'default'}
              hint="Open tasks past their due date"
            />
            <StatTile
              icon={<UserX />}
              accent="amber"
              label="Unassigned"
              value={q.data.totals.unassigned}
              hint="Open tasks without an owner"
            />
          </div>

          <div className="grid gap-4 lg:grid-cols-3">
            <ChartCard
              className="lg:col-span-2"
              title="Created vs completed"
              subtitle="Tasks per week, last 12 weeks"
              table={{
                columns: ['Week of', 'Created', 'Completed'],
                rows: q.data.weekly.map((w) => [w.week, w.created, w.completed]),
              }}
            >
              <TrendChart
                data={q.data.weekly.map((w) => ({
                  week: weekLabel(w.week),
                  created: w.created,
                  completed: w.completed,
                }))}
                xKey="week"
                series={[
                  { key: 'created', label: 'Created', slot: 1 },
                  { key: 'completed', label: 'Completed', slot: 2 },
                ]}
              />
            </ChartCard>
            <ChartCard
              title="Tasks by status"
              table={{
                columns: ['Status', 'Tasks'],
                rows: q.data.byStatus.map((s) => [s.name, s.count]),
              }}
            >
              <BarList
                valueLabel="tasks"
                items={q.data.byStatus
                  .filter((s) => s.count > 0)
                  .map((s) => ({ key: s.key, label: s.name, value: s.count, swatch: s.color }))}
              />
            </ChartCard>
          </div>

          <div className="grid gap-4 lg:grid-cols-3">
            <ChartCard
              title="Workload by person"
              subtitle="Open tasks assigned"
              table={{
                columns: ['Person', 'Open', 'Overdue', 'Done'],
                rows: q.data.byAssignee.map((a) => [a.name, a.open, a.overdue, a.done]),
              }}
            >
              <BarList
                valueLabel="open tasks"
                items={q.data.byAssignee.map((a) => ({
                  key: a.userId,
                  label: a.name,
                  value: a.open,
                  ...(a.overdue ? { hint: `${a.overdue} overdue` } : {}),
                }))}
              />
            </ChartCard>
            <ChartCard
              title="Open tasks by priority"
              table={{
                columns: ['Priority', 'Open tasks'],
                rows: q.data.byPriority.map((p) => [p.name, p.count]),
              }}
            >
              <BarList
                valueLabel="open tasks"
                items={q.data.byPriority.map((p) => ({
                  key: p.key,
                  label: p.name,
                  value: p.count,
                  swatch: p.color,
                }))}
              />
            </ChartCard>
            <Card className="p-4">
              <h2 className="mb-3 flex items-center gap-2 text-sm font-semibold">
                <CalendarClock className="size-4" aria-hidden /> Due soon & overdue
              </h2>
              {q.data.dueSoon.length === 0 ? (
                <p className="py-6 text-center text-sm text-fg-muted">
                  Nothing due in the next 7 days.
                </p>
              ) : (
                <ul className="space-y-2 text-sm">
                  {q.data.dueSoon.map((t) => (
                    <li key={t.id} className="flex items-center gap-2">
                      <span className="w-16 shrink-0 font-mono text-xs text-fg-muted">
                        {t.displayId}
                      </span>
                      <Link
                        to={`/w/${ws.slug}/tasks/${t.id}`}
                        className="min-w-0 flex-1 truncate hover:underline"
                      >
                        {t.title}
                      </Link>
                      <span
                        className={
                          isPast(t.dueDate)
                            ? 'text-xs font-medium text-danger'
                            : 'text-xs text-fg-muted'
                        }
                      >
                        {formatDate(t.dueDate)}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </Card>
          </div>

          <Card className="p-4">
            <h2 className="mb-3 text-sm font-semibold">Project progress</h2>
            <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {q.data.projects.map((p) => (
                <li key={p.id}>
                  <Link
                    to={`/w/${ws.slug}/projects/${p.id}`}
                    className="flex items-center gap-2 text-sm font-medium hover:underline"
                  >
                    <ProjectIcon icon={p.icon} color={p.color} size="sm" /> {p.name}
                  </Link>
                  <div className="mt-2">
                    <ProgressBar
                      value={p.done}
                      max={Math.max(p.total, 1)}
                      label={`${p.name} progress`}
                    />
                  </div>
                  <p className="mt-1 text-xs text-fg-muted">
                    {p.done} of {p.total} done
                    {p.total ? ` (${Math.round((p.done / p.total) * 100)}%)` : ''}
                    {p.overdue ? <span className="text-danger"> · {p.overdue} overdue</span> : null}
                  </p>
                </li>
              ))}
            </ul>
          </Card>
        </>
      )}
    </div>
  );
}

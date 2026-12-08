import { FolderKanban, Lock, Plus, Search, Timer } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge, EmptyState, ErrorState, ProgressBar } from '@/components/ui/misc';
import { Skeleton } from '@/components/ui/skeleton';
import { Switch } from '@/components/ui/switch';
import { errorMessage } from '@/lib/api';
import { useCan, useWorkspace } from '../workspaces/hooks';
import { CreateProjectDialog } from './create-project-dialog';
import { useProjects } from './hooks';
import { ProjectIcon } from './project-icon';

export function ProjectsPage() {
  const ws = useWorkspace();
  const canCreate = useCan('projects.create');
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [showArchived, setShowArchived] = useState(false);
  const { data, isPending, error, refetch } = useProjects(ws.id, showArchived);
  const needle = query.trim().toLowerCase();
  const shown = (data ?? []).filter(
    (p) =>
      needle === '' ||
      p.name.toLowerCase().includes(needle) ||
      p.key.toLowerCase().includes(needle),
  );
  const openDialog = () => {
    setOpen(true);
  };
  return (
    <div className="mx-auto max-w-6xl space-y-8 p-6 lg:p-8">
      <div className="flex flex-wrap items-end justify-between gap-4 animate-fade-up">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Projects</h1>
          <p className="mt-1 text-fg-muted">
            {data
              ? `${String(data.length)} ${data.length === 1 ? 'project' : 'projects'} in ${ws.name}`
              : `Everything your team is working on in ${ws.name}`}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <label className="flex items-center gap-2 text-sm text-fg-muted">
            <Switch
              label="Show archived projects"
              checked={showArchived}
              onChange={setShowArchived}
            />
            Show archived
          </label>
          {data && data.length > 3 ? (
            <div className="relative">
              <Search
                className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-fg-muted"
                aria-hidden
              />
              <Input
                aria-label="Find a project"
                placeholder="Find a project"
                className="w-56 pl-8"
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                }}
              />
            </div>
          ) : null}
          {canCreate ? (
            <Button onClick={openDialog}>
              <Plus aria-hidden /> New project
            </Button>
          ) : null}
        </div>
      </div>
      {isPending ? (
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3" aria-label="Loading projects">
          {[0, 1, 2].map((i) => (
            <li key={i}>
              <Skeleton className="h-40 rounded-2xl" />
            </li>
          ))}
        </ul>
      ) : error ? (
        <ErrorState error={errorMessage(error)} retry={() => void refetch()} />
      ) : data.length === 0 ? (
        <EmptyState
          icon={<FolderKanban />}
          title="No projects yet"
          action={
            canCreate ? (
              <Button onClick={openDialog}>
                <Plus aria-hidden /> Create your first project
              </Button>
            ) : undefined
          }
        >
          Projects group related tasks, sprints and people. Each one gets its own board.
        </EmptyState>
      ) : (
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {shown.map((p, i) => {
            const color = p.color ?? '#6366f1';
            const pct = p.taskCount === 0 ? 0 : Math.round((p.completedCount / p.taskCount) * 100);
            return (
              <li
                key={p.id}
                className="animate-fade-up"
                style={{ animationDelay: `${String(i * 50)}ms`, animationFillMode: 'both' }}
              >
                <Link
                  to={`/w/${ws.slug}/projects/${p.id}`}
                  className="group relative flex h-full flex-col overflow-hidden rounded-2xl border border-border bg-surface-raised p-5 shadow-[var(--shadow-soft)] transition duration-200 hover:-translate-y-1 hover:shadow-[var(--shadow-lift)] focus-visible:ring-2 focus-visible:ring-brand-500 focus-visible:outline-none"
                >
                  <span
                    aria-hidden
                    className="pointer-events-none absolute inset-x-0 top-0 h-24 opacity-70 transition-opacity group-hover:opacity-100"
                    style={{
                      background: `linear-gradient(to bottom, color-mix(in oklab, ${color} 16%, transparent), transparent)`,
                    }}
                  />
                  <div className="relative flex items-start gap-3">
                    <ProjectIcon icon={p.icon} color={p.color} />
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center gap-1.5">
                        <span className="truncate text-base font-semibold">{p.name}</span>
                        {p.status === 'archived' ? (
                          <span className="rounded-md bg-warning/15 px-1.5 text-[11px] font-semibold text-warning">
                            Archived
                          </span>
                        ) : null}
                        {p.isPrivate ? (
                          <Lock className="size-3.5 shrink-0 text-fg-muted" aria-label="Private" />
                        ) : null}
                      </span>
                      <span className="font-mono text-xs text-fg-muted">{p.key}</span>
                    </span>
                    <Badge>{p.settings.methodology === 'scrum' ? 'Scrum' : 'Kanban'}</Badge>
                  </div>
                  <div className="relative mt-auto pt-5">
                    {p.activeSprint ? (
                      <p className="mb-2 flex items-center gap-1.5 text-xs font-medium text-brand-700 dark:text-brand-100">
                        <Timer className="size-3.5" aria-hidden /> {p.activeSprint.name} in progress
                      </p>
                    ) : null}
                    <div className="mb-1.5 flex items-center justify-between text-xs">
                      <span className="text-fg-muted">
                        {p.completedCount} of {p.taskCount} tasks done
                      </span>
                      <span className="font-semibold">{pct}%</span>
                    </div>
                    <ProgressBar
                      value={p.completedCount}
                      max={Math.max(p.taskCount, 1)}
                      label={`${p.name} progress`}
                    />
                  </div>
                </Link>
              </li>
            );
          })}
          {canCreate && needle === '' ? (
            <li
              className="animate-fade-up"
              style={{
                animationDelay: `${String(shown.length * 50)}ms`,
                animationFillMode: 'both',
              }}
            >
              <button
                type="button"
                onClick={openDialog}
                className="flex h-full min-h-40 w-full flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-border text-sm font-medium text-fg-muted transition hover:border-brand-400 hover:bg-brand-50/60 hover:text-brand-700 focus-visible:ring-2 focus-visible:ring-brand-500 focus-visible:outline-none dark:hover:bg-brand-500/10"
              >
                <span className="flex size-10 items-center justify-center rounded-full bg-surface-raised shadow-[var(--shadow-soft)]">
                  <Plus className="size-5" aria-hidden />
                </span>
                New project
              </button>
            </li>
          ) : null}
          {shown.length === 0 ? (
            <li className="col-span-full py-10 text-center text-sm text-fg-muted">
              No project matches “{query}”.
            </li>
          ) : null}
        </ul>
      )}
      <CreateProjectDialog open={open} onOpenChange={setOpen} />
    </div>
  );
}

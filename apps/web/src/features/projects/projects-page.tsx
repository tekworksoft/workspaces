import { FolderKanban, Lock, Plus } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router';
import { Button } from '@/components/ui/button';
import { EmptyState, ErrorState, ProgressBar } from '@/components/ui/misc';
import { PageLoader } from '@/components/ui/spinner';
import { errorMessage } from '@/lib/api';
import { useCan, useWorkspace } from '../workspaces/hooks';
import { CreateProjectDialog } from './create-project-dialog';
import { useProjects } from './hooks';
import { ProjectIcon } from './project-icon';

export function ProjectsPage() {
  const ws = useWorkspace();
  const canCreate = useCan('projects.create');
  const [open, setOpen] = useState(false);
  const { data, isPending, error, refetch } = useProjects(ws.id);
  return (
    <div className="mx-auto max-w-5xl space-y-6 p-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-semibold">Projects</h1>
        {canCreate ? (
          <Button
            onClick={() => {
              setOpen(true);
            }}
          >
            <Plus aria-hidden /> New project
          </Button>
        ) : null}
      </div>
      {isPending ? (
        <PageLoader />
      ) : error ? (
        <ErrorState error={errorMessage(error)} retry={() => void refetch()} />
      ) : data.length === 0 ? (
        <EmptyState
          icon={<FolderKanban />}
          title="No projects yet"
          action={
            canCreate ? (
              <Button
                onClick={() => {
                  setOpen(true);
                }}
              >
                Create your first project
              </Button>
            ) : undefined
          }
        >
          Projects group related tasks, sprints and people.
        </EmptyState>
      ) : (
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {data.map((p) => (
            <li key={p.id}>
              <Link
                to={`/w/${ws.slug}/projects/${p.id}`}
                className="group relative block overflow-hidden rounded-xl border border-border bg-surface-raised p-4 transition-shadow hover:shadow-md"
              >
                <span
                  className="absolute inset-x-0 top-0 h-1"
                  style={{ backgroundColor: p.color ?? '#6366f1' }}
                  aria-hidden
                />
                <div className="flex items-center gap-3">
                  <ProjectIcon icon={p.icon} color={p.color} />
                  <span className="min-w-0">
                    <span className="block truncate font-medium">{p.name}</span>
                    <span className="text-xs text-fg-muted">
                      {p.settings.methodology === 'scrum' ? 'Scrum' : 'Kanban'}
                      {p.activeSprint ? ` · ${p.activeSprint.name}` : ''}
                    </span>
                  </span>
                  {p.isPrivate ? (
                    <Lock className="size-3.5 text-fg-muted" aria-label="Private" />
                  ) : null}
                  <span className="ml-auto font-mono text-xs text-fg-muted">{p.key}</span>
                </div>
                <div className="mt-4 space-y-1">
                  <ProgressBar
                    value={p.completedCount}
                    max={Math.max(p.taskCount, 1)}
                    label={`${p.name} progress`}
                  />
                  <p className="text-xs text-fg-muted">
                    {p.completedCount} of {p.taskCount} tasks done
                  </p>
                </div>
              </Link>
            </li>
          ))}
        </ul>
      )}
      <CreateProjectDialog open={open} onOpenChange={setOpen} />
    </div>
  );
}

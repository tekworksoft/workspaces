import { Columns3, List, Lock, Search } from 'lucide-react';
import { useState } from 'react';
import { useParams, useSearchParams } from 'react-router';
import { ErrorState } from '@/components/ui/misc';
import { Input, NativeSelect } from '@/components/ui/input';
import { PageLoader } from '@/components/ui/spinner';
import { errorMessage } from '@/lib/api';
import { useDebounced } from '@/lib/hooks';
import { qk } from '@/lib/query';
import type { Task } from '@/lib/types';
import { cn } from '@/lib/utils';
import { useAuth } from '../auth/auth-context';
import { BoardView } from '../tasks/board-view';
import { useTasks } from '../tasks/hooks';
import { ListView } from '../tasks/list-view';
import { QuickAddTask } from '../tasks/quick-add';
import { useCan, useMembers, useWorkflow, useWorkspace } from '../workspaces/hooks';
import { useProject } from './hooks';

type View = 'board' | 'list';

export function ProjectPage() {
  const ws = useWorkspace();
  const { projectId = '' } = useParams();
  const { user } = useAuth();
  const [params, setParams] = useSearchParams();
  const view: View = params.get('view') === 'list' ? 'list' : 'board';
  const assigneeId = params.get('assignee') ?? '';
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebounced(search, 300);
  const canCreate = useCan('tasks.create');
  const project = useProject(projectId);
  const workflow = useWorkflow(ws.id);
  const members = useMembers(ws.id);
  const filters = {
    projectId,
    search: debouncedSearch.trim() || undefined,
    assigneeId: assigneeId === 'me' ? user?.id : assigneeId || undefined,
  };
  const tasks = useTasks(ws.id, filters);
  const hrefFor = (t: Task) => `/w/${ws.slug}/tasks/${t.id}`;

  const setParam = (key: string, value: string) => {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value);
    else next.delete(key);
    setParams(next, { replace: true });
  };

  if (project.isPending) return <PageLoader />;
  if (project.error)
    return <ErrorState error={errorMessage(project.error)} retry={() => void project.refetch()} />;

  return (
    <div className="flex h-full flex-col">
      <header className="flex flex-wrap items-center gap-3 border-b border-border px-4 py-3">
        <span
          className="size-3 rounded-full"
          style={{ backgroundColor: project.data.color ?? '#6366f1' }}
          aria-hidden
        />
        <h1 className="text-lg font-semibold">{project.data.name}</h1>
        {project.data.isPrivate ? (
          <Lock className="size-4 text-fg-muted" aria-label="Private project" />
        ) : null}
        <div
          className="ml-2 flex rounded-lg border border-border p-0.5"
          role="group"
          aria-label="View"
        >
          {(
            [
              ['board', 'Board', Columns3],
              ['list', 'List', List],
            ] as const
          ).map(([value, label, Icon]) => (
            <button
              key={value}
              type="button"
              aria-pressed={view === value}
              onClick={() => {
                setParam('view', value === 'board' ? '' : value);
              }}
              className={cn(
                'flex items-center gap-1.5 rounded-md px-2.5 py-1 text-sm text-fg-muted',
                view === value && 'bg-surface-muted font-medium text-fg',
              )}
            >
              <Icon className="size-4" aria-hidden /> {label}
            </button>
          ))}
        </div>
        <div className="ml-auto flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search
              className="pointer-events-none absolute top-2.5 left-2.5 size-4 text-fg-muted"
              aria-hidden
            />
            <label htmlFor="task-search" className="sr-only">
              Search tasks
            </label>
            <Input
              id="task-search"
              className="w-52 pl-8"
              placeholder="Search tasks"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
              }}
            />
          </div>
          <label htmlFor="assignee-filter" className="sr-only">
            Assignee
          </label>
          <NativeSelect
            id="assignee-filter"
            className="w-40"
            value={assigneeId}
            onChange={(e) => {
              setParam('assignee', e.target.value);
            }}
          >
            <option value="">Everyone</option>
            <option value="me">Assigned to me</option>
            {(members.data ?? []).map((m) => (
              <option key={m.userId} value={m.userId}>
                {m.displayName}
              </option>
            ))}
          </NativeSelect>
          {canCreate ? <QuickAddTask workspaceId={ws.id} projectId={projectId} /> : null}
        </div>
      </header>
      <div className="min-h-0 flex-1">
        {tasks.isPending || workflow.isPending ? (
          <PageLoader />
        ) : tasks.error ? (
          <div className="p-4">
            <ErrorState error={errorMessage(tasks.error)} retry={() => void tasks.refetch()} />
          </div>
        ) : view === 'board' ? (
          <BoardView
            tasks={tasks.data}
            config={workflow.data}
            queryKey={qk.tasks(ws.id, { ...filters })}
            hrefFor={hrefFor}
          />
        ) : (
          <ListView tasks={tasks.data} config={workflow.data} hrefFor={hrefFor} />
        )}
      </div>
    </div>
  );
}

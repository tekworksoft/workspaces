import {
  CalendarRange,
  Columns3,
  Download,
  Inbox,
  Layers,
  List,
  Lock,
  Repeat,
  Search,
  Settings2,
  Timer,
  Upload,
  UserRound,
  Users,
  Zap,
} from 'lucide-react';
import { useState } from 'react';
import { useParams, useSearchParams } from 'react-router';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Avatar, Badge, EmptyState, ErrorState } from '@/components/ui/misc';
import { PageLoader } from '@/components/ui/spinner';
import { errorMessage } from '@/lib/api';
import { useDebounced } from '@/lib/hooks';
import { qk } from '@/lib/query';
import type { Task } from '@/lib/types';
import { cn, formatDate } from '@/lib/utils';
import { useAuth } from '../auth/auth-context';
import { useExportTasks } from '../dashboard/export';
import { ImportDialog } from '../dashboard/import-dialog';
import { BacklogView } from '../sprints/backlog-view';
import { BoardView } from '../tasks/board-view';
import { useTasks } from '../tasks/hooks';
import { ListView } from '../tasks/list-view';
import { QuickAddTask } from '../tasks/quick-add';
import { useCan, useMembers, useWorkflow, useWorkspace } from '../workspaces/hooks';
import { BoardSettingsDialog } from './board-settings-dialog';
import { useProject, useSprints } from './hooks';
import { ArchivedBanner, ProjectActionsMenu } from './project-actions';
import { ProjectIcon } from './project-icon';

type View = 'board' | 'list' | 'backlog';

export function ProjectPage() {
  const ws = useWorkspace();
  const { projectId = '' } = useParams();
  const { user } = useAuth();
  const [params, setParams] = useSearchParams();
  const assigneeId = params.get('assignee') ?? '';
  const [search, setSearch] = useState('');
  const [settingsOpen, setSettingsOpen] = useState(false);
  const debouncedSearch = useDebounced(search, 300);
  const canCreate = useCan('tasks.create');
  const canConfigure = useCan('projects.update');
  const canImport = useCan('imports.run');
  const canExport = useCan('exports.run');
  const [importOpen, setImportOpen] = useState(false);
  const exportTasks = useExportTasks(ws.id);
  const project = useProject(projectId);
  const workflow = useWorkflow(ws.id);
  const members = useMembers(ws.id);
  const scrum = project.data?.settings.methodology === 'scrum';
  const sprints = useSprints(projectId, scrum);

  const requestedView = params.get('view');
  const view: View =
    requestedView === 'list' ? 'list' : requestedView === 'backlog' && scrum ? 'backlog' : 'board';
  // Scrum boards show the active sprint unless the user picks another scope.
  const sprintScope = params.get('sprint') ?? (scrum ? 'active' : 'all');
  const activeSprintId = project.data?.activeSprint?.id;
  const sprintFilter =
    sprintScope === 'all'
      ? undefined
      : sprintScope === 'active'
        ? (activeSprintId ?? 'none')
        : sprintScope;

  const filters = {
    projectId,
    search: debouncedSearch.trim() || undefined,
    assigneeId: assigneeId === 'me' ? user?.id : assigneeId || undefined,
    sprintId: sprintFilter === 'none' ? undefined : sprintFilter,
  };
  const tasks = useTasks(ws.id, filters, view !== 'backlog' && sprintFilter !== 'none');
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
  const p = project.data;
  const accent = p.color ?? '#6366f1';
  const views: [View, string, typeof Columns3][] = [
    ['board', 'Board', Columns3],
    ['list', 'List', List],
    ...(scrum
      ? ([['backlog', 'Backlog & sprints', CalendarRange]] as [View, string, typeof Columns3][])
      : []),
  ];

  return (
    <div className="flex h-full flex-col">
      <ArchivedBanner project={p} />
      <header
        className="border-b border-border px-4 pt-4"
        style={{ backgroundImage: `linear-gradient(180deg, ${accent}14, transparent)` }}
      >
        <div className="flex flex-wrap items-center gap-3">
          <ProjectIcon icon={p.icon} color={p.color} size="lg" />
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h1 className="truncate text-xl font-semibold">{p.name}</h1>
              {p.isPrivate ? (
                <Lock className="size-4 text-fg-muted" aria-label="Private project" />
              ) : null}
              <Badge>{scrum ? 'Scrum' : 'Kanban'}</Badge>
            </div>
            <p className="text-xs text-fg-muted">
              <span className="font-mono">{p.key}</span> · {p.taskCount} tasks · {p.completedCount}{' '}
              done
              {scrum && p.activeSprint ? (
                <>
                  {' · '}
                  <span
                    className="inline-flex items-center gap-1 font-medium"
                    style={{ color: accent }}
                  >
                    <Timer className="size-3" aria-hidden /> {p.activeSprint.name}
                    {p.activeSprint.endDate ? ` ends ${formatDate(p.activeSprint.endDate)}` : ''}
                  </span>
                </>
              ) : null}
            </p>
          </div>
          <div className="ml-auto flex flex-wrap gap-2">
            {canImport ? (
              <Button
                variant="secondary"
                size="sm"
                onClick={() => {
                  setImportOpen(true);
                }}
              >
                <Upload aria-hidden /> Import
              </Button>
            ) : null}
            {canExport ? (
              <Button
                variant="secondary"
                size="sm"
                loading={exportTasks.isPending}
                onClick={() => {
                  exportTasks.mutate(projectId);
                }}
              >
                <Download aria-hidden /> Export
              </Button>
            ) : null}
            {canConfigure ? (
              <Button
                variant="secondary"
                size="sm"
                onClick={() => {
                  setSettingsOpen(true);
                }}
              >
                <Settings2 aria-hidden /> Board settings
              </Button>
            ) : null}
            <ProjectActionsMenu project={p} />
          </div>
        </div>
        <nav className="mt-3 flex gap-1" aria-label="Project views">
          {views.map(([value, label, Icon]) => (
            <button
              key={value}
              type="button"
              aria-current={view === value ? 'page' : undefined}
              onClick={() => {
                setParam('view', value === 'board' ? '' : value);
              }}
              className={cn(
                '-mb-px flex items-center gap-1.5 border-b-2 px-3 py-2 text-sm text-fg-muted hover:text-fg',
                view === value ? 'border-current font-medium text-fg' : 'border-transparent',
              )}
              style={view === value ? { color: accent } : undefined}
            >
              <Icon className="size-4" aria-hidden />{' '}
              <span className={cn(view === value && 'text-fg')}>{label}</span>
            </button>
          ))}
        </nav>
      </header>

      {view === 'backlog' ? (
        <div className="min-h-0 flex-1 overflow-y-auto">
          <BacklogView project={p} config={workflow.data} />
        </div>
      ) : (
        <>
          <div className="flex flex-wrap items-center gap-2 border-b border-border px-4 py-2">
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
            <Select
              id="assignee-filter"
              label="Assignee"
              className="w-48"
              value={assigneeId === '' ? 'all' : assigneeId}
              onChange={(v) => {
                setParam('assignee', v === 'all' ? '' : v);
              }}
              options={[
                { value: 'all', label: 'Everyone', icon: <Users aria-hidden /> },
                { value: 'me', label: 'Assigned to me', icon: <UserRound aria-hidden /> },
                ...(members.data ?? []).map((m) => ({
                  value: m.userId,
                  label: m.displayName,
                  icon: <Avatar name={m.displayName} url={m.avatarUrl} size={18} />,
                })),
              ]}
            />
            {scrum ? (
              <Select
                id="sprint-filter"
                label="Sprint"
                className="w-48"
                value={sprintScope}
                onChange={(v) => {
                  setParam('sprint', v === 'active' ? '' : v);
                }}
                options={[
                  { value: 'active', label: 'Active sprint', icon: <Zap aria-hidden /> },
                  ...(sprints.data ?? [])
                    .filter((sp) => sp.status !== 'active')
                    .map((sp) => ({
                      value: sp.id,
                      label: sp.status === 'completed' ? `${sp.name} (done)` : sp.name,
                      icon: <Repeat aria-hidden />,
                    })),
                  { value: 'backlog', label: 'Backlog only', icon: <Inbox aria-hidden /> },
                  { value: 'all', label: 'All tasks', icon: <Layers aria-hidden /> },
                ]}
              />
            ) : null}
            {canCreate ? (
              <div className="ml-auto">
                <QuickAddTask
                  workspaceId={ws.id}
                  projectId={projectId}
                  {...(sprintFilter && sprintFilter !== 'none' && sprintFilter !== 'backlog'
                    ? { sprintId: sprintFilter }
                    : {})}
                />
              </div>
            ) : null}
          </div>
          <div className="min-h-0 flex-1">
            {sprintFilter === 'none' ? (
              <div className="p-6">
                <EmptyState
                  icon={<Timer />}
                  title="No active sprint"
                  action={
                    <Button
                      onClick={() => {
                        setParam('view', 'backlog');
                      }}
                    >
                      Go to backlog & sprints
                    </Button>
                  }
                >
                  This is a Scrum project. Plan a sprint and start it to see its tasks here, or
                  choose “All tasks”.
                </EmptyState>
              </div>
            ) : tasks.isPending || workflow.isPending ? (
              <PageLoader />
            ) : tasks.error ? (
              <div className="p-4">
                <ErrorState error={errorMessage(tasks.error)} retry={() => void tasks.refetch()} />
              </div>
            ) : view === 'board' ? (
              <BoardView
                tasks={tasks.data}
                config={workflow.data}
                settings={p.settings}
                queryKey={qk.tasks(ws.id, { ...filters })}
                hrefFor={hrefFor}
              />
            ) : (
              <ListView tasks={tasks.data} config={workflow.data} hrefFor={hrefFor} />
            )}
          </div>
        </>
      )}
      {importOpen ? (
        <ImportDialog
          workspaceId={ws.id}
          projectId={p.id}
          projectName={p.name}
          open
          onOpenChange={setImportOpen}
        />
      ) : null}
      {settingsOpen ? (
        <BoardSettingsDialog
          project={p}
          config={workflow.data}
          open
          onOpenChange={setSettingsOpen}
        />
      ) : null}
    </div>
  );
}

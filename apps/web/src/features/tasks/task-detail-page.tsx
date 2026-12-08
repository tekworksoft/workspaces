import { hasPermission } from '@taskforge/shared';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, Bot, Check, MoreHorizontal, RotateCcw, Trash2, UserPlus } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input, NativeSelect } from '@/components/ui/input';
import { Menu, MenuItem } from '@/components/ui/menu';
import { Avatar, Badge, ErrorState } from '@/components/ui/misc';
import { PageLoader } from '@/components/ui/spinner';
import { Tabs } from '@/components/ui/tabs';
import { api, errorMessage } from '@/lib/api';
import { qk } from '@/lib/query';
import { useUi } from '@/lib/theme';
import type { Member, TaskDetail } from '@/lib/types';
import { formatDate } from '@/lib/utils';
import { useAuth } from '../auth/auth-context';
import { useSprints } from '../projects/hooks';
import { AiPanel } from '../ai/ai-panel';
import { useMembers, useWorkflow, useWorkspace } from '../workspaces/hooks';
import { ActivitySection } from './activity-section';
import { AttachmentsSection } from './attachments-section';
import { ChecklistSection } from './checklist-section';
import { CommentsSection } from './comments-section';
import { DescriptionSection } from './description-section';
import { useInvalidateTask, useTask, useUpdateTask, type TaskPatch } from './hooks';
import { ReopenDialog, ResolutionSection } from './resolution-section';
import { RESOLUTION_LABELS, TypeIcon } from './task-bits';

function Prop({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="grid grid-cols-[7rem_1fr] items-center gap-2 text-sm">
      <span className="text-fg-muted">{label}</span>
      <div className="min-w-0">{children}</div>
    </div>
  );
}

/** Sprint picker; only shown for projects that use sprints (or tasks already in one). */
function SprintField({
  task,
  editable,
  save,
}: {
  task: TaskDetail;
  editable: boolean;
  save: (p: TaskPatch) => void;
}) {
  const sprints = useSprints(task.projectId);
  const open = (sprints.data ?? []).filter(
    (s) => s.status !== 'completed' || s.id === task.sprintId,
  );
  if (open.length === 0 && !task.sprintId) return null;
  return (
    <Prop label="Sprint">
      <NativeSelect
        aria-label="Sprint"
        className="h-8"
        value={task.sprintId ?? ''}
        disabled={!editable}
        onChange={(e) => {
          save({ sprintId: e.target.value || null });
        }}
      >
        <option value="">Backlog (no sprint)</option>
        {open.map((s) => (
          <option key={s.id} value={s.id} disabled={s.status === 'completed'}>
            {s.name}
            {s.status === 'active' ? ' (active)' : s.status === 'completed' ? ' (completed)' : ''}
          </option>
        ))}
      </NativeSelect>
    </Prop>
  );
}

function TitleEditor({
  task,
  editable,
  save,
}: {
  task: TaskDetail;
  editable: boolean;
  save: (p: TaskPatch) => void;
}) {
  const [value, setValue] = useState<string | null>(null);
  if (!editable) return <h1 className="text-2xl font-semibold">{task.title}</h1>;
  const commit = () => {
    const next = value?.trim();
    if (next && next !== task.title) save({ title: next });
    setValue(null);
  };
  return (
    <>
      <label htmlFor="task-title" className="sr-only">
        Title
      </label>
      <input
        id="task-title"
        className="-mx-1 w-full rounded-md px-1 text-2xl font-semibold hover:bg-surface-muted focus:bg-surface focus:outline-2 focus:outline-brand-500"
        value={value ?? task.title}
        maxLength={500}
        onChange={(e) => {
          setValue(e.target.value);
        }}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === 'Enter') e.currentTarget.blur();
          if (e.key === 'Escape') {
            setValue(null);
            e.currentTarget.blur();
          }
        }}
      />
    </>
  );
}

function AssigneePicker({
  task,
  members,
  editable,
}: {
  task: TaskDetail;
  members: Member[];
  editable: boolean;
}) {
  const qc = useQueryClient();
  const invalidate = useInvalidateTask();
  const set = useMutation({
    mutationFn: (assigneeIds: string[]) =>
      api<TaskDetail>(`/tasks/${task.id}/assignees`, { method: 'PUT', body: { assigneeIds } }),
    onSuccess: (updated) => {
      qc.setQueryData(qk.task(updated.id), updated);
      invalidate(updated);
    },
  });
  const ids = task.assignees.map((a) => a.userId);
  const list = (
    <span className="flex flex-wrap items-center gap-1.5">
      {task.assignees.length === 0 ? <span className="text-fg-muted">Unassigned</span> : null}
      {task.assignees.map((a) => (
        <span key={a.userId} className="flex items-center gap-1">
          <Avatar name={a.displayName} url={a.avatarUrl} size={20} />
          {a.displayName}
        </span>
      ))}
    </span>
  );
  if (!editable) return list;
  return (
    <Menu
      align="start"
      trigger={
        <button
          type="button"
          className="-mx-1 flex items-center gap-1 rounded-md px-1 py-0.5 text-left hover:bg-surface-muted"
          aria-label="Change assignees"
        >
          {list}
          <UserPlus className="size-3.5 text-fg-muted" aria-hidden />
        </button>
      }
    >
      {members
        .filter((m) => m.status === 'active' && m.role !== 'guest')
        .map((m) => {
          const assigned = ids.includes(m.userId);
          return (
            <MenuItem
              key={m.userId}
              onSelect={() => {
                set.mutate(assigned ? ids.filter((i) => i !== m.userId) : [...ids, m.userId]);
              }}
            >
              <Avatar name={m.displayName} url={m.avatarUrl} size={18} />
              <span className="flex-1">{m.displayName}</span>
              {assigned ? <Check aria-label="Assigned" /> : null}
            </MenuItem>
          );
        })}
    </Menu>
  );
}

export function TaskDetailPage() {
  const ws = useWorkspace();
  const { taskId = '' } = useParams();
  const { user } = useAuth();
  const navigate = useNavigate();
  const aiOpen = useUi((s) => s.aiPanelOpen);
  const setAiOpen = useUi((s) => s.setAiPanelOpen);
  const [tab, setTab] = useState('overview');
  const [reopenOpen, setReopenOpen] = useState(false);
  const task = useTask(taskId);
  const workflow = useWorkflow(ws.id);
  const members = useMembers(ws.id);
  const update = useUpdateTask(task.data);
  const invalidate = useInvalidateTask();
  const remove = useMutation({
    mutationFn: () => api<undefined>(`/tasks/${taskId}`, { method: 'DELETE' }),
    onSuccess: () => {
      if (task.data) invalidate(task.data);
      toast.success('Task deleted');
      void navigate(task.data ? `/w/${ws.slug}/projects/${task.data.projectId}` : `/w/${ws.slug}`);
    },
  });

  if (task.isPending) return <PageLoader />;
  if (task.error)
    return (
      <div className="p-6">
        <ErrorState error={errorMessage(task.error)} retry={() => void task.refetch()} />
      </div>
    );

  const t = task.data;
  const can = (p: Parameters<typeof hasPermission>[1]) => hasPermission(ws.permissions, p);
  const assigned = t.assignees.some((a) => a.userId === user?.id);
  const editable = can('tasks.update') || (can('tasks.update.assigned') && assigned);
  const config = workflow.data;
  const isDone = config?.statuses.find((s) => s.key === t.statusKey)?.category === 'done';
  const save = (patch: TaskPatch) => {
    update.mutate(patch);
  };
  const memberList = members.data ?? [];

  return (
    <div className="flex h-full min-h-0">
      <div className="min-w-0 flex-1 overflow-y-auto">
        <div className="mx-auto max-w-4xl space-y-6 p-6">
          <div className="flex items-center gap-2 text-sm text-fg-muted">
            <Link
              to={`/w/${ws.slug}/projects/${t.projectId}`}
              className="flex items-center gap-1 hover:text-fg"
            >
              <ArrowLeft className="size-4" aria-hidden /> Back to project
            </Link>
            <span aria-hidden>·</span>
            <TypeIcon typeKey={t.typeKey} config={config} />
            <span className="font-mono">{t.displayId}</span>
            {t.resolutionState !== 'none' ? (
              <Badge>{RESOLUTION_LABELS[t.resolutionState]}</Badge>
            ) : null}
            <div className="ml-auto flex items-center gap-1">
              {isDone && can('tasks.reopen') ? (
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => {
                    setReopenOpen(true);
                  }}
                >
                  <RotateCcw aria-hidden /> Reopen
                </Button>
              ) : null}
              {!aiOpen && can('ai.use') ? (
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => {
                    setAiOpen(true);
                  }}
                >
                  <Bot aria-hidden /> AI assistant
                </Button>
              ) : null}
              {can('tasks.delete') ? (
                <Menu
                  trigger={
                    <Button variant="ghost" size="icon" aria-label="More actions">
                      <MoreHorizontal aria-hidden />
                    </Button>
                  }
                >
                  <MenuItem
                    danger
                    onSelect={() => {
                      if (
                        window.confirm(
                          `Delete ${t.displayId}? It is removed from views; its history is kept for auditing.`,
                        )
                      )
                        remove.mutate();
                    }}
                  >
                    <Trash2 aria-hidden /> Delete task
                  </MenuItem>
                </Menu>
              ) : null}
            </div>
          </div>

          <TitleEditor key={t.version} task={t} editable={editable} save={save} />

          <div className="grid gap-x-8 gap-y-2 rounded-xl border border-border p-4 md:grid-cols-2">
            <Prop label="Status">
              <NativeSelect
                aria-label="Status"
                className="h-8"
                value={t.statusKey}
                disabled={!editable || update.isPending}
                onChange={(e) => {
                  save({ statusKey: e.target.value });
                }}
              >
                {(config?.statuses ?? []).map((s) => (
                  <option key={s.key} value={s.key}>
                    {s.name}
                  </option>
                ))}
              </NativeSelect>
            </Prop>
            <Prop label="Priority">
              <NativeSelect
                aria-label="Priority"
                className="h-8"
                value={t.priorityKey}
                disabled={!editable || update.isPending}
                onChange={(e) => {
                  save({ priorityKey: e.target.value });
                }}
              >
                {(config?.priorities ?? []).map((p) => (
                  <option key={p.key} value={p.key}>
                    {p.name}
                  </option>
                ))}
              </NativeSelect>
            </Prop>
            <Prop label="Type">
              <NativeSelect
                aria-label="Type"
                className="h-8"
                value={t.typeKey}
                disabled={!editable || update.isPending}
                onChange={(e) => {
                  save({ typeKey: e.target.value });
                }}
              >
                {(config?.types ?? []).map((p) => (
                  <option key={p.key} value={p.key}>
                    {p.name}
                  </option>
                ))}
              </NativeSelect>
            </Prop>
            <Prop label="Assignees">
              <AssigneePicker
                task={t}
                members={memberList}
                editable={editable && (can('tasks.assign') || can('tasks.update'))}
              />
            </Prop>
            <Prop label="Start date">
              <Input
                aria-label="Start date"
                type="date"
                className="h-8"
                value={t.startDate ?? ''}
                disabled={!editable}
                onChange={(e) => {
                  save({ startDate: e.target.value || null });
                }}
              />
            </Prop>
            <Prop label="Due date">
              <Input
                aria-label="Due date"
                type="date"
                className="h-8"
                value={t.dueDate ?? ''}
                disabled={!editable}
                onChange={(e) => {
                  save({ dueDate: e.target.value || null });
                }}
              />
            </Prop>
            <Prop label="Estimate (h)">
              <Input
                key={`est-${t.version}`}
                aria-label="Estimate in hours"
                type="number"
                min={0}
                step={0.25}
                className="h-8"
                defaultValue={t.estimateMinutes === null ? '' : t.estimateMinutes / 60}
                disabled={!editable}
                onBlur={(e) => {
                  const hours = e.target.value === '' ? null : Number(e.target.value);
                  const minutes =
                    hours === null || Number.isNaN(hours) ? null : Math.round(hours * 60);
                  if (minutes !== t.estimateMinutes) save({ estimateMinutes: minutes });
                }}
              />
            </Prop>
            <SprintField task={t} editable={editable} save={save} />
            <Prop label="Story points">
              <Input
                key={`sp-${t.version}`}
                aria-label="Story points"
                type="number"
                min={0}
                step={0.5}
                className="h-8"
                defaultValue={t.storyPoints ?? ''}
                disabled={!editable}
                onBlur={(e) => {
                  const value = e.target.value === '' ? null : Number(e.target.value);
                  if (value !== t.storyPoints && !Number.isNaN(value)) save({ storyPoints: value });
                }}
              />
            </Prop>
            <Prop label="Labels">
              <Input
                key={`labels-${t.version}`}
                aria-label="Labels, separated by commas"
                className="h-8"
                placeholder="Add labels, separated by commas"
                defaultValue={t.labels.join(', ')}
                disabled={!editable}
                onBlur={(e) => {
                  const labels = [
                    ...new Set(
                      e.target.value
                        .split(',')
                        .map((l) => l.trim())
                        .filter(Boolean),
                    ),
                  ].slice(0, 30);
                  if (labels.join(',') !== t.labels.join(',')) save({ labels });
                }}
              />
            </Prop>
            <Prop label="Created">
              <span className="text-fg-muted">{formatDate(t.createdAt)}</span>
            </Prop>
          </div>

          <Tabs
            value={tab}
            onValueChange={setTab}
            tabs={[
              {
                value: 'overview',
                label: 'Overview',
                content: (
                  <div className="space-y-8">
                    <DescriptionSection task={t} editable={editable} />
                    <ChecklistSection task={t} editable={editable} />
                  </div>
                ),
              },
              {
                value: 'files',
                label: 'Files',
                content: (
                  <AttachmentsSection
                    task={t}
                    canUpload={can('attachments.upload')}
                    canManageAll={can('tasks.update')}
                  />
                ),
              },
              {
                value: 'comments',
                label: `Comments${t.commentCount ? ` (${t.commentCount})` : ''}`,
                content: <CommentsSection task={t} canComment={can('comments.create')} />,
              },
              {
                value: 'resolution',
                label: 'Resolution',
                content: (
                  <ResolutionSection
                    task={t}
                    config={config}
                    members={memberList}
                    canResolve={can('tasks.resolve') && (assigned || can('tasks.update'))}
                    canReview={can('tasks.review') || can('tasks.approve')}
                  />
                ),
              },
              {
                value: 'activity',
                label: 'Activity',
                content: <ActivitySection taskId={t.id} config={config} members={memberList} />,
              },
            ]}
          />
        </div>
      </div>
      {aiOpen && can('ai.use') ? (
        <div className="fixed inset-0 z-30 lg:static lg:z-auto lg:w-[24rem] lg:shrink-0">
          <AiPanel
            task={t}
            config={config}
            onClose={() => {
              setAiOpen(false);
            }}
            onOpenResolution={() => {
              setTab('resolution');
            }}
          />
        </div>
      ) : null}
      <ReopenDialog task={t} config={config} open={reopenOpen} onOpenChange={setReopenOpen} />
    </div>
  );
}

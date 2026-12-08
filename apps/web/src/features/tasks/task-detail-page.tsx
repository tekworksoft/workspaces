import { hasPermission } from '@taskforge/shared';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import {
  Activity,
  Bot,
  CalendarClock,
  CalendarDays,
  Check,
  CheckCircle2,
  ChevronRight,
  Clock,
  FileText,
  Flag,
  Hash,
  Layers,
  MessageSquare,
  MoreHorizontal,
  Paperclip,
  RotateCcw,
  Tag,
  Timer,
  Trash2,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { DatePicker } from '@/components/ui/date-picker';
import { Menu, MenuItem } from '@/components/ui/menu';
import { Avatar, Badge, ErrorState } from '@/components/ui/misc';
import { Select } from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { Tabs } from '@/components/ui/tabs';
import { Tooltip } from '@/components/ui/tooltip';
import { confirmAction } from '@/lib/confirm';
import { api, errorMessage } from '@/lib/api';
import { qk } from '@/lib/query';
import { useUi } from '@/lib/theme';
import type { Member, TaskDetail, WorkflowConfig } from '@/lib/types';
import { formatDate, timeAgo } from '@/lib/utils';
import { useAuth } from '../auth/auth-context';
import { AiPanel } from '../ai/ai-panel';
import { useProject, useSprints } from '../projects/hooks';
import { ProjectIcon } from '../projects/project-icon';
import { useMembers, useWorkflow, useWorkspace } from '../workspaces/hooks';
import { ActivitySection } from './activity-section';
import { AttachmentsSection } from './attachments-section';
import { ChecklistSection } from './checklist-section';
import { CommentsSection } from './comments-section';
import { DescriptionSection } from './description-section';
import { useInvalidateTask, useTask, useUpdateTask, type TaskPatch } from './hooks';
import { ReopenDialog, ResolutionSection } from './resolution-section';
import { RESOLUTION_LABELS, TypeIcon } from './task-bits';

/** One labelled row in the properties sidebar. */
function Prop({ icon, label, children }: { icon: ReactNode; label: string; children: ReactNode }) {
  return (
    <div className="grid grid-cols-[6.5rem_1fr] items-center gap-2 py-1.5 text-sm">
      <span className="flex items-center gap-1.5 text-fg-muted [&_svg]:size-3.5">
        {icon}
        {label}
      </span>
      <div className="min-w-0">{children}</div>
    </div>
  );
}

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
    <Prop icon={<Timer />} label="Sprint">
      <Select
        label="Sprint"
        size="sm"
        value={task.sprintId ?? ''}
        disabled={!editable}
        emptyLabel="Backlog (no sprint)"
        options={open.map((s) => ({
          value: s.id,
          label: `${s.name}${s.status === 'active' ? ' · active' : ''}`,
          disabled: s.status === 'completed',
        }))}
        onChange={(v) => {
          save({ sprintId: v || null });
        }}
      />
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
  if (!editable)
    return <h1 className="text-3xl leading-tight font-semibold tracking-tight">{task.title}</h1>;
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
      <textarea
        id="task-title"
        rows={1}
        className="-mx-2 field-sizing-content w-[calc(100%+1rem)] resize-none rounded-xl px-2 py-1 text-3xl leading-tight font-semibold tracking-tight transition-colors hover:bg-surface-muted focus:bg-surface-raised focus:ring-4 focus:ring-brand-500/15 focus:outline-none"
        value={value ?? task.title}
        maxLength={500}
        onChange={(e) => {
          setValue(e.target.value.replace(/\n/g, ' '));
        }}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            e.preventDefault();
            e.currentTarget.blur();
          }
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
  const list =
    task.assignees.length === 0 ? (
      <span className="flex items-center gap-1.5 text-fg-muted">
        <UserPlus className="size-4" aria-hidden /> Assign
      </span>
    ) : (
      <span className="flex flex-wrap items-center gap-1.5">
        {task.assignees.map((a) => (
          <span
            key={a.userId}
            className="flex items-center gap-1.5 rounded-full bg-surface-muted py-0.5 pr-2.5 pl-0.5 text-xs"
          >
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
          className="-mx-1.5 w-full rounded-lg px-1.5 py-1 text-left transition-colors hover:bg-surface-muted"
          aria-label="Change assignees"
        >
          {list}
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
              <Avatar name={m.displayName} url={m.avatarUrl} size={20} />
              <span className="flex-1">{m.displayName}</span>
              {assigned ? <Check className="text-brand-600" aria-label="Assigned" /> : null}
            </MenuItem>
          );
        })}
    </Menu>
  );
}

/** Labels as removable chips with an inline "add" field. */
function LabelsEditor({
  task,
  editable,
  save,
}: {
  task: TaskDetail;
  editable: boolean;
  save: (p: TaskPatch) => void;
}) {
  const [draft, setDraft] = useState('');
  const add = () => {
    const parts = draft
      .split(',')
      .map((l) => l.trim())
      .filter(Boolean);
    if (parts.length === 0) return;
    save({ labels: [...new Set([...task.labels, ...parts])].slice(0, 30) });
    setDraft('');
  };
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {task.labels.map((l) => (
        <span
          key={l}
          className="inline-flex items-center gap-1 rounded-full bg-brand-50 px-2 py-0.5 text-xs font-medium text-brand-700 dark:bg-brand-500/15 dark:text-brand-100"
        >
          {l}
          {editable ? (
            <button
              type="button"
              aria-label={`Remove label ${l}`}
              className="rounded-full hover:text-danger"
              onClick={() => {
                save({ labels: task.labels.filter((x) => x !== l) });
              }}
            >
              <X className="size-3" aria-hidden />
            </button>
          ) : null}
        </span>
      ))}
      {editable ? (
        <input
          aria-label="Add a label"
          placeholder={task.labels.length ? '+ Add' : 'Add labels…'}
          value={draft}
          maxLength={40}
          onChange={(e) => {
            setDraft(e.target.value);
          }}
          onBlur={add}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ',') {
              e.preventDefault();
              add();
            }
          }}
          className="h-6 w-20 min-w-0 flex-1 rounded-md bg-transparent px-1 text-xs outline-none placeholder:text-fg-muted focus:bg-surface-muted"
        />
      ) : task.labels.length === 0 ? (
        <span className="text-fg-muted">None</span>
      ) : null}
    </div>
  );
}

function NumberField({
  label,
  value,
  step,
  disabled,
  suffix,
  onCommit,
}: {
  label: string;
  value: number | null;
  step: number;
  disabled: boolean;
  suffix: string;
  onCommit: (v: number | null) => void;
}) {
  return (
    <div className="relative">
      <input
        aria-label={label}
        type="number"
        min={0}
        step={step}
        defaultValue={value ?? ''}
        disabled={disabled}
        placeholder="—"
        onBlur={(e) => {
          const v = e.target.value === '' ? null : Number(e.target.value);
          if (v !== value && (v === null || !Number.isNaN(v))) onCommit(v);
        }}
        className="h-8 w-full rounded-lg border border-transparent bg-transparent px-2 pr-10 text-sm transition-colors hover:border-border focus:border-brand-500 focus:bg-surface-raised focus:ring-4 focus:ring-brand-500/15 focus:outline-none disabled:opacity-60"
      />
      <span className="pointer-events-none absolute top-1/2 right-2 -translate-y-1/2 text-xs text-fg-muted">
        {suffix}
      </span>
    </div>
  );
}

function PropertiesPanel({
  t,
  config,
  members,
  editable,
  canAssign,
  save,
}: {
  t: TaskDetail;
  config: WorkflowConfig | undefined;
  members: Member[];
  editable: boolean;
  canAssign: boolean;
  save: (p: TaskPatch) => void;
}) {
  const category = config?.statuses.find((s) => s.key === t.statusKey)?.category;
  return (
    <aside aria-label="Task properties" className="space-y-4">
      <section className="rounded-2xl border border-border bg-surface-raised p-4 shadow-[var(--shadow-soft)]">
        <h2 className="mb-2 text-xs font-semibold tracking-wide text-fg-muted uppercase">
          Properties
        </h2>
        <Prop icon={<CheckCircle2 />} label="Status">
          <Select
            label="Status"
            size="sm"
            value={t.statusKey}
            disabled={!editable}
            options={(config?.statuses ?? []).map((s) => ({
              value: s.key,
              label: s.name,
              color: s.color,
            }))}
            onChange={(v) => {
              save({ statusKey: v });
            }}
          />
        </Prop>
        <Prop icon={<Flag />} label="Priority">
          <Select
            label="Priority"
            size="sm"
            value={t.priorityKey}
            disabled={!editable}
            options={(config?.priorities ?? []).map((p) => ({
              value: p.key,
              label: p.name,
              color: p.color,
            }))}
            onChange={(v) => {
              save({ priorityKey: v });
            }}
          />
        </Prop>
        <Prop icon={<Layers />} label="Type">
          <Select
            label="Type"
            size="sm"
            value={t.typeKey}
            disabled={!editable}
            options={(config?.types ?? []).map((p) => ({
              value: p.key,
              label: p.name,
              color: p.color,
            }))}
            onChange={(v) => {
              save({ typeKey: v });
            }}
          />
        </Prop>
        <Prop icon={<Users />} label="Assignees">
          <AssigneePicker task={t} members={members} editable={canAssign} />
        </Prop>
        <SprintField task={t} editable={editable} save={save} />
      </section>

      <section className="rounded-2xl border border-border bg-surface-raised p-4 shadow-[var(--shadow-soft)]">
        <h2 className="mb-2 text-xs font-semibold tracking-wide text-fg-muted uppercase">
          Schedule & effort
        </h2>
        <Prop icon={<CalendarDays />} label="Start">
          <DatePicker
            label="Start date"
            value={t.startDate}
            disabled={!editable}
            onChange={(v) => {
              save({ startDate: v });
            }}
          />
        </Prop>
        <Prop icon={<CalendarClock />} label="Due">
          <DatePicker
            label="Due date"
            value={t.dueDate}
            min={t.startDate ?? undefined}
            disabled={!editable}
            highlightPast={category !== 'done' && category !== 'cancelled'}
            onChange={(v) => {
              save({ dueDate: v });
            }}
          />
        </Prop>
        <Prop icon={<Clock />} label="Estimate">
          <NumberField
            key={`est-${t.version}`}
            label="Estimate in hours"
            value={t.estimateMinutes === null ? null : t.estimateMinutes / 60}
            step={0.25}
            suffix="hours"
            disabled={!editable}
            onCommit={(hours) => {
              save({ estimateMinutes: hours === null ? null : Math.round(hours * 60) });
            }}
          />
        </Prop>
        <Prop icon={<Hash />} label="Points">
          <NumberField
            key={`sp-${t.version}`}
            label="Story points"
            value={t.storyPoints}
            step={0.5}
            suffix="pts"
            disabled={!editable}
            onCommit={(v) => {
              save({ storyPoints: v });
            }}
          />
        </Prop>
        <Prop icon={<Tag />} label="Labels">
          <LabelsEditor task={t} editable={editable} save={save} />
        </Prop>
      </section>

      <p className="px-1 text-xs text-fg-muted">
        Created {formatDate(t.createdAt)} · updated {timeAgo(t.updatedAt)}
      </p>
    </aside>
  );
}

function TaskSkeleton() {
  return (
    <div className="mx-auto grid max-w-7xl gap-8 p-6 lg:grid-cols-[1fr_20rem]">
      <div className="space-y-4">
        <Skeleton className="h-4 w-48" />
        <Skeleton className="h-10 w-3/4" />
        <Skeleton className="h-9 w-full" />
        <Skeleton className="h-48 w-full" />
      </div>
      <div className="space-y-3">
        <Skeleton className="h-64 w-full rounded-2xl" />
        <Skeleton className="h-48 w-full rounded-2xl" />
      </div>
    </div>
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
  const project = useProject(task.data?.projectId ?? '');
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

  if (task.isPending) return <TaskSkeleton />;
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
  const status = config?.statuses.find((s) => s.key === t.statusKey);
  const isDone = status?.category === 'done';
  const save = (patch: TaskPatch) => {
    update.mutate(patch);
  };
  const memberList = members.data ?? [];
  const checklist = t.checklist ?? [];
  const canAi = can('ai.use');

  const tabLabel = (icon: ReactNode, text: string, count?: number) => (
    <span className="flex items-center gap-1.5 [&_svg]:size-4">
      {icon}
      {text}
      {count ? (
        <span className="rounded-full bg-surface-muted px-1.5 text-[11px] font-medium text-fg-muted">
          {count}
        </span>
      ) : null}
    </span>
  );

  return (
    <div className="relative flex h-full min-h-0">
      <div className="min-w-0 flex-1 overflow-y-auto">
        {/* Layout follows the space left by the AI panel, not the window. */}
        <div className="@container mx-auto max-w-7xl p-4 sm:p-6">
          {/* Breadcrumb and actions */}
          <div className="mb-5 flex flex-wrap items-center gap-2 text-sm">
            <nav
              aria-label="Breadcrumb"
              className="flex min-w-0 items-center gap-1.5 text-fg-muted"
            >
              <Link
                to={`/w/${ws.slug}/projects/${t.projectId}`}
                className="flex min-w-0 items-center gap-1.5 rounded-lg px-1.5 py-1 hover:bg-surface-muted hover:text-fg"
              >
                <ProjectIcon
                  icon={project.data?.icon ?? null}
                  color={project.data?.color ?? null}
                  size="sm"
                />
                <span className="truncate">{project.data?.name ?? 'Project'}</span>
              </Link>
              <ChevronRight className="size-3.5 shrink-0" aria-hidden />
              <span className="flex items-center gap-1.5 font-mono text-xs">
                <TypeIcon typeKey={t.typeKey} config={config} />
                {t.displayId}
              </span>
            </nav>
            <div className="ml-auto flex items-center gap-1.5">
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
                      void confirmAction({
                        title: `Delete ${t.displayId}?`,
                        description: 'It is removed from views; its history is kept for auditing.',
                        confirmLabel: 'Delete task',
                      }).then((ok) => {
                        if (ok) remove.mutate();
                      });
                    }}
                  >
                    <Trash2 aria-hidden /> Delete task
                  </MenuItem>
                </Menu>
              ) : null}
            </div>
          </div>

          <div className="grid gap-8 @4xl:grid-cols-[minmax(0,1fr)_20rem]">
            <div className="min-w-0">
              <div className="mb-3 flex flex-wrap items-center gap-2">
                {status ? (
                  <Badge color={status.color}>
                    <span
                      className="size-1.5 rounded-full"
                      style={{ backgroundColor: status.color }}
                      aria-hidden
                    />
                    {status.name}
                  </Badge>
                ) : null}
                {t.resolutionState !== 'none' ? (
                  <Badge>{RESOLUTION_LABELS[t.resolutionState]}</Badge>
                ) : null}
                {checklist.length > 0 ? (
                  <span className="text-xs text-fg-muted">
                    {checklist.filter((c) => c.isDone).length}/{checklist.length} checklist
                  </span>
                ) : null}
              </div>
              <TitleEditor key={t.version} task={t} editable={editable} save={save} />

              <div className="mt-6">
                <Tabs
                  value={tab}
                  onValueChange={setTab}
                  tabs={[
                    {
                      value: 'overview',
                      label: tabLabel(<FileText aria-hidden />, 'Overview'),
                      content: (
                        <div className="space-y-8">
                          <DescriptionSection task={t} editable={editable} />
                          <ChecklistSection task={t} editable={editable} />
                        </div>
                      ),
                    },
                    {
                      value: 'files',
                      label: tabLabel(<Paperclip aria-hidden />, 'Files'),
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
                      label: tabLabel(<MessageSquare aria-hidden />, 'Comments', t.commentCount),
                      content: <CommentsSection task={t} canComment={can('comments.create')} />,
                    },
                    {
                      value: 'resolution',
                      label: tabLabel(<CheckCircle2 aria-hidden />, 'Resolution'),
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
                      label: tabLabel(<Activity aria-hidden />, 'Activity'),
                      content: (
                        <ActivitySection taskId={t.id} config={config} members={memberList} />
                      ),
                    },
                  ]}
                />
              </div>
            </div>

            <PropertiesPanel
              t={t}
              config={config}
              members={memberList}
              editable={editable}
              canAssign={editable && (can('tasks.assign') || can('tasks.update'))}
              save={save}
            />
          </div>
        </div>
      </div>

      {canAi && !aiOpen ? (
        <Tooltip content="Ask the AI assistant about this task" side="left">
          <button
            type="button"
            onClick={() => {
              setAiOpen(true);
            }}
            className="group fixed right-6 bottom-6 z-30 flex items-center gap-2 rounded-full bg-gradient-to-br from-brand-500 to-accent-500 py-3 pr-5 pl-4 font-medium text-white shadow-[var(--shadow-glow)] transition-transform hover:-translate-y-0.5"
          >
            <Bot className="size-5 transition-transform group-hover:rotate-12" aria-hidden />
            Ask AI
          </button>
        </Tooltip>
      ) : null}
      {canAi && aiOpen ? (
        <div className="fixed inset-0 z-30 animate-slide-in-right sm:inset-y-0 sm:right-0 sm:left-auto sm:w-[26rem] xl:static xl:z-auto xl:w-[26rem] xl:shrink-0">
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

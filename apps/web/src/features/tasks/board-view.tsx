import {
  closestCorners,
  DndContext,
  DragOverlay,
  KeyboardSensor,
  PointerSensor,
  pointerWithin,
  useDroppable,
  useSensor,
  useSensors,
  type CollisionDetection,
  type DragEndEvent,
  type DragStartEvent,
} from '@dnd-kit/core';
import {
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import type { ProjectSettings } from '@taskforge/shared';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { ChevronDown, ChevronRight, ListTree, MessageSquare } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Link } from 'react-router';
import { Avatar } from '@/components/ui/misc';
import { api } from '@/lib/api';
import type { Task, TaskDetail, WorkflowConfig } from '@/lib/types';
import { cn } from '@/lib/utils';
import { AssigneeStack, DueDate, PriorityLabel, RESOLUTION_LABELS, TypeIcon } from './task-bits';

/** Prefer whatever is under the pointer (a card or an empty column); fall back for keyboard drags. */
const collision: CollisionDetection = (args) => {
  const hits = pointerWithin(args);
  const card = hits.find((h) => !String(h.id).startsWith('column:'));
  if (card) return [card];
  return hits.length > 0 ? hits : closestCorners(args);
};

interface Move {
  task: Task;
  statusKey: string;
  position: number;
}

/** A position strictly between the neighbours, so only the moved card changes. */
export function positionBetween(before: number | undefined, after: number | undefined): number {
  if (before === undefined && after === undefined) return Date.now() / 1000;
  if (before === undefined) return (after ?? 0) - 1024;
  if (after === undefined) return before + 1024;
  return (before + after) / 2;
}

type Status = WorkflowConfig['statuses'][number];

interface Lane {
  key: string;
  label: string;
  avatar?: { name: string; url: string | null };
  color?: string;
  tasks: Task[];
}

/** Splits tasks into swimlanes according to the project's "group by" setting. */
export function buildLanes(
  tasks: Task[],
  groupBy: ProjectSettings['groupBy'],
  config: WorkflowConfig | undefined,
): Lane[] {
  if (groupBy === 'none') return [{ key: 'all', label: 'All tasks', tasks }];
  const lanes = new Map<string, Lane>();
  const add = (key: string, make: () => Omit<Lane, 'tasks'>, task: Task) => {
    const lane = lanes.get(key) ?? { ...make(), tasks: [] };
    lane.tasks.push(task);
    lanes.set(key, lane);
  };
  for (const t of tasks) {
    if (groupBy === 'assignee') {
      const first = t.assignees[0];
      if (first)
        add(
          first.userId,
          () => ({
            key: first.userId,
            label: first.displayName,
            avatar: { name: first.displayName, url: first.avatarUrl },
          }),
          t,
        );
      else add('none', () => ({ key: 'none', label: 'Unassigned' }), t);
    } else if (groupBy === 'priority') {
      const p = config?.priorities.find((x) => x.key === t.priorityKey);
      add(
        t.priorityKey,
        () => ({ key: t.priorityKey, label: p?.name ?? t.priorityKey, color: p?.color }),
        t,
      );
    } else {
      const ty = config?.types.find((x) => x.key === t.typeKey);
      add(t.typeKey, () => ({ key: t.typeKey, label: ty?.name ?? t.typeKey, color: ty?.color }), t);
    }
  }
  const list = [...lanes.values()];
  if (groupBy === 'priority') {
    const rank = (k: string) => config?.priorities.find((p) => p.key === k)?.rank ?? 99;
    list.sort((a, b) => rank(b.key) - rank(a.key));
  } else {
    list.sort((a, b) =>
      a.key === 'none' ? 1 : b.key === 'none' ? -1 : a.label.localeCompare(b.label),
    );
  }
  return list;
}

function TaskCard({
  task,
  config,
  href,
  settings,
  dragging,
}: {
  task: Task;
  config: WorkflowConfig | undefined;
  href: string;
  settings: ProjectSettings;
  dragging?: boolean;
}) {
  const show = (f: ProjectSettings['cardFields'][number]) => settings.cardFields.includes(f);
  const priorityColor = config?.priorities.find((p) => p.key === task.priorityKey)?.color;
  const compact = settings.compactCards;
  return (
    <div
      className={cn(
        'group relative overflow-hidden rounded-lg border border-border bg-surface-raised text-sm shadow-xs transition-shadow hover:shadow-md',
        compact ? 'px-3 py-2' : 'p-3',
        dragging && 'rotate-1 shadow-xl ring-2 ring-brand-500',
      )}
    >
      {show('priority') && task.priorityKey !== 'none' && priorityColor ? (
        <span
          className="absolute inset-y-0 left-0 w-1"
          style={{ backgroundColor: priorityColor }}
          aria-hidden
        />
      ) : null}
      {compact ? null : (
        <div className="flex items-center gap-1.5 text-xs text-fg-muted">
          {show('type') ? <TypeIcon typeKey={task.typeKey} config={config} /> : null}
          <span className="font-mono">{task.displayId}</span>
          {task.resolutionState !== 'none' ? (
            <span className="ml-auto truncate rounded bg-surface-muted px-1.5">
              {RESOLUTION_LABELS[task.resolutionState]}
            </span>
          ) : null}
        </div>
      )}
      <Link
        to={href}
        className={cn('line-clamp-3 block font-medium hover:underline', !compact && 'mt-1')}
        draggable={false}
      >
        {task.title}
      </Link>
      {!compact && show('labels') && task.labels.length > 0 ? (
        <div className="mt-2 flex flex-wrap gap-1">
          {task.labels.slice(0, 4).map((l) => (
            <span
              key={l}
              className="rounded-full bg-brand-50 px-2 text-[11px] text-brand-700 dark:bg-brand-500/15 dark:text-brand-100"
            >
              {l}
            </span>
          ))}
        </div>
      ) : null}
      <div className={cn('flex items-center gap-2', compact ? 'mt-1' : 'mt-3')}>
        {!compact && show('priority') ? (
          <PriorityLabel priorityKey={task.priorityKey} config={config} />
        ) : null}
        {show('dueDate') ? <DueDate dueDate={task.dueDate} completedAt={task.completedAt} /> : null}
        {show('storyPoints') && task.storyPoints !== null ? (
          <span
            className="rounded bg-surface-muted px-1.5 text-xs font-medium text-fg-muted"
            title="Story points"
          >
            {task.storyPoints} pt
          </span>
        ) : null}
        <span className="ml-auto flex items-center gap-2 text-xs text-fg-muted">
          {show('counts') && task.subtaskCount > 0 ? (
            <span className="flex items-center gap-0.5" title="Subtasks">
              <ListTree className="size-3" aria-hidden />
              {task.subtaskCount}
            </span>
          ) : null}
          {show('counts') && task.commentCount > 0 ? (
            <span className="flex items-center gap-0.5" title="Comments">
              <MessageSquare className="size-3" aria-hidden />
              {task.commentCount}
            </span>
          ) : null}
          {show('assignees') ? <AssigneeStack assignees={task.assignees} /> : null}
        </span>
      </div>
    </div>
  );
}

function SortableCard(props: {
  task: Task;
  config: WorkflowConfig | undefined;
  href: string;
  settings: ProjectSettings;
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: props.task.id,
    data: { statusKey: props.task.statusKey },
  });
  return (
    <li
      ref={setNodeRef}
      style={{
        transform: transform ? `translate3d(${transform.x}px, ${transform.y}px, 0)` : undefined,
        transition,
      }}
      className={cn('touch-none', isDragging && 'opacity-40')}
      {...attributes}
      {...listeners}
      aria-roledescription="Draggable task"
    >
      <TaskCard {...props} />
    </li>
  );
}

function Column({
  laneKey,
  status,
  tasks,
  config,
  settings,
  hrefFor,
  showHeader,
}: {
  laneKey: string;
  status: Status;
  tasks: Task[];
  config: WorkflowConfig | undefined;
  settings: ProjectSettings;
  hrefFor: (t: Task) => string;
  showHeader: boolean;
}) {
  const { setNodeRef, isOver } = useDroppable({
    id: `column:${laneKey}:${status.key}`,
    data: { statusKey: status.key },
  });
  const limit = settings.wipLimits[status.key];
  const over = limit !== undefined && tasks.length > limit;
  return (
    <section
      ref={setNodeRef}
      aria-label={`${status.name} column, ${tasks.length} tasks`}
      className={cn(
        'flex w-72 shrink-0 flex-col rounded-xl bg-surface-muted/70 transition-colors',
        isOver && 'bg-brand-50 ring-2 ring-brand-500/50 dark:bg-brand-500/10',
        over && 'ring-2 ring-danger/60',
      )}
    >
      {showHeader ? (
        <header className="px-3 pt-3 pb-2">
          <div
            className="mb-2 h-1 rounded-full"
            style={{ backgroundColor: status.color }}
            aria-hidden
          />
          <div className="flex items-center gap-2 text-sm font-semibold">
            {status.name}
            <span
              className={cn(
                'rounded-full bg-surface px-2 text-xs font-medium',
                over ? 'text-danger' : 'text-fg-muted',
              )}
            >
              {tasks.length}
              {limit !== undefined ? ` / ${limit}` : ''}
            </span>
            {over ? <span className="text-xs font-normal text-danger">over WIP limit</span> : null}
          </div>
        </header>
      ) : null}
      <SortableContext items={tasks.map((t) => t.id)} strategy={verticalListSortingStrategy}>
        <ul
          className={cn(
            'flex min-h-16 flex-1 flex-col gap-2 overflow-y-auto px-2 pb-3',
            !showHeader && 'pt-2',
          )}
        >
          {tasks.map((t) => (
            <SortableCard
              key={t.id}
              task={t}
              config={config}
              href={hrefFor(t)}
              settings={settings}
            />
          ))}
        </ul>
      </SortableContext>
    </section>
  );
}

export function BoardView({
  tasks,
  config,
  settings,
  queryKey,
  hrefFor,
}: {
  tasks: Task[];
  config: WorkflowConfig | undefined;
  settings: ProjectSettings;
  queryKey: readonly unknown[];
  hrefFor: (t: Task) => string;
}) {
  const qc = useQueryClient();
  const [activeId, setActiveId] = useState<string | null>(null);
  const [collapsed, setCollapsed] = useState<Set<string>>(new Set());
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  const statuses = useMemo(() => {
    const visible = (config?.statuses ?? []).filter(
      (s) => !settings.hiddenStatuses.includes(s.key),
    );
    if (!settings.hideEmptyColumns) return visible;
    return visible.filter((s) => tasks.some((t) => t.statusKey === s.key));
  }, [config, settings.hiddenStatuses, settings.hideEmptyColumns, tasks]);

  const lanes = useMemo(
    () => buildLanes(tasks, settings.groupBy, config),
    [tasks, settings.groupBy, config],
  );

  const columnsFor = (laneTasks: Task[]) => {
    const byStatus = new Map<string, Task[]>();
    for (const s of statuses) byStatus.set(s.key, []);
    for (const t of laneTasks) byStatus.get(t.statusKey)?.push(t);
    for (const list of byStatus.values()) list.sort((a, b) => a.position - b.position);
    return byStatus;
  };
  const allColumns = useMemo(() => {
    const byStatus = new Map<string, Task[]>();
    for (const t of tasks) {
      const list = byStatus.get(t.statusKey) ?? [];
      list.push(t);
      byStatus.set(t.statusKey, list);
    }
    for (const list of byStatus.values()) list.sort((a, b) => a.position - b.position);
    return byStatus;
  }, [tasks]);

  const hiddenCount = tasks.filter((t) => !statuses.some((s) => s.key === t.statusKey)).length;

  const move = useMutation({
    mutationFn: ({ task, statusKey, position }: Move) =>
      api<TaskDetail>(`/tasks/${task.id}`, {
        method: 'PATCH',
        body: {
          expectedVersion: task.version,
          position,
          ...(statusKey === task.statusKey ? {} : { statusKey }),
        },
      }),
    onMutate: async ({ task, statusKey, position }) => {
      await qc.cancelQueries({ queryKey });
      const previous = qc.getQueryData<Task[]>(queryKey);
      qc.setQueryData<Task[]>(queryKey, (old) =>
        old?.map((t) => (t.id === task.id ? { ...t, statusKey, position } : t)),
      );
      return { previous };
    },
    onError: (_err, _vars, ctx) => {
      if (ctx?.previous) qc.setQueryData(queryKey, ctx.previous);
    },
    onSettled: () => void qc.invalidateQueries({ queryKey }),
  });

  const onDragEnd = ({ active, over }: DragEndEvent) => {
    setActiveId(null);
    if (!over) return;
    const task = tasks.find((t) => t.id === active.id);
    if (!task) return;
    const overData = over.data.current as { statusKey?: string } | undefined;
    const statusKey = overData?.statusKey ?? task.statusKey;
    // Ordering is per status across the whole project, so lanes share one sequence.
    const column = allColumns.get(statusKey) ?? [];
    const list = column.filter((t) => t.id !== task.id);
    let index = list.findIndex((t) => t.id === over.id);
    if (index === -1) index = list.length;
    const original = (allColumns.get(task.statusKey) ?? []).findIndex((t) => t.id === task.id);
    if (statusKey === task.statusKey) {
      const overIndex = column.findIndex((t) => t.id === over.id);
      if (overIndex > original) index += 1;
      if (index === original) return;
    }
    const position = positionBetween(list[index - 1]?.position, list[index]?.position);
    move.mutate({ task, statusKey, position });
  };

  const active = activeId ? tasks.find((t) => t.id === activeId) : undefined;
  const grouped = settings.groupBy !== 'none';

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={collision}
      onDragStart={({ active: a }: DragStartEvent) => {
        setActiveId(String(a.id));
      }}
      onDragCancel={() => {
        setActiveId(null);
      }}
      onDragEnd={onDragEnd}
      accessibility={{
        screenReaderInstructions: {
          draggable:
            'Press space to pick up a task, use the arrow keys to move it, and space again to drop it.',
        },
      }}
    >
      <div className="flex h-full flex-col overflow-auto p-4">
        {hiddenCount > 0 ? (
          <p className="mb-3 text-xs text-fg-muted">
            {hiddenCount} {hiddenCount === 1 ? 'task is' : 'tasks are'} in hidden columns. Change
            visible columns in board settings.
          </p>
        ) : null}
        {grouped ? (
          <div className="flex gap-3 pl-6">
            {statuses.map((s) => (
              <div key={s.key} className="w-72 shrink-0 px-3">
                <div
                  className="mb-1.5 h-1 rounded-full"
                  style={{ backgroundColor: s.color }}
                  aria-hidden
                />
                <div className="text-sm font-semibold">
                  {s.name}{' '}
                  <span className="font-normal text-fg-muted">
                    {allColumns.get(s.key)?.length ?? 0}
                  </span>
                </div>
              </div>
            ))}
          </div>
        ) : null}
        <div className={cn('flex flex-col', grouped ? 'mt-3 gap-4' : 'h-full')}>
          {lanes.map((lane) => {
            const isCollapsed = collapsed.has(lane.key);
            const columns = columnsFor(lane.tasks);
            return (
              <div key={lane.key} className={cn(!grouped && 'h-full')}>
                {grouped ? (
                  <button
                    type="button"
                    aria-expanded={!isCollapsed}
                    onClick={() => {
                      setCollapsed((c) => {
                        const next = new Set(c);
                        if (next.has(lane.key)) next.delete(lane.key);
                        else next.add(lane.key);
                        return next;
                      });
                    }}
                    className="mb-2 flex items-center gap-2 text-sm font-semibold"
                  >
                    {isCollapsed ? (
                      <ChevronRight className="size-4" aria-hidden />
                    ) : (
                      <ChevronDown className="size-4" aria-hidden />
                    )}
                    {lane.avatar ? (
                      <Avatar name={lane.avatar.name} url={lane.avatar.url} size={20} />
                    ) : null}
                    {lane.color ? (
                      <span
                        className="size-2.5 rounded-full"
                        style={{ backgroundColor: lane.color }}
                        aria-hidden
                      />
                    ) : null}
                    {lane.label}
                    <span className="font-normal text-fg-muted">{lane.tasks.length}</span>
                  </button>
                ) : null}
                {isCollapsed ? null : (
                  <div className={cn('flex gap-3', grouped ? 'pl-6' : 'h-full')}>
                    {statuses.map((s) => (
                      <Column
                        key={s.key}
                        laneKey={lane.key}
                        status={s}
                        tasks={columns.get(s.key) ?? []}
                        config={config}
                        settings={settings}
                        hrefFor={hrefFor}
                        showHeader={!grouped}
                      />
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
      <DragOverlay>
        {active ? (
          <TaskCard
            task={active}
            config={config}
            href={hrefFor(active)}
            settings={settings}
            dragging
          />
        ) : null}
      </DragOverlay>
    </DndContext>
  );
}

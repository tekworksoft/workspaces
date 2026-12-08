import {
  closestCorners,
  DndContext,
  pointerWithin,
  type CollisionDetection,
  DragOverlay,
  KeyboardSensor,
  PointerSensor,
  useDroppable,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragStartEvent,
} from '@dnd-kit/core';
import {
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { MessageSquare, ListTree } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Link } from 'react-router';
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

function TaskCard({
  task,
  config,
  href,
  dragging,
}: {
  task: Task;
  config: WorkflowConfig | undefined;
  href: string;
  dragging?: boolean;
}) {
  return (
    <div
      className={cn(
        'rounded-lg border border-border bg-surface-raised p-3 text-sm shadow-xs',
        dragging && 'rotate-1 shadow-lg ring-2 ring-brand-500',
      )}
    >
      <div className="flex items-center gap-1.5 text-xs text-fg-muted">
        <TypeIcon typeKey={task.typeKey} config={config} />
        <span className="font-mono">{task.displayId}</span>
        {task.resolutionState !== 'none' ? (
          <span className="ml-auto truncate rounded bg-surface-muted px-1.5">
            {RESOLUTION_LABELS[task.resolutionState]}
          </span>
        ) : null}
      </div>
      <Link
        to={href}
        className="mt-1 line-clamp-3 block font-medium hover:underline"
        draggable={false}
      >
        {task.title}
      </Link>
      {task.labels.length > 0 ? (
        <div className="mt-2 flex flex-wrap gap-1">
          {task.labels.slice(0, 4).map((l) => (
            <span key={l} className="rounded bg-surface-muted px-1.5 text-[11px] text-fg-muted">
              {l}
            </span>
          ))}
        </div>
      ) : null}
      <div className="mt-3 flex items-center gap-2">
        <PriorityLabel priorityKey={task.priorityKey} config={config} />
        <DueDate dueDate={task.dueDate} completedAt={task.completedAt} />
        <span className="ml-auto flex items-center gap-2 text-xs text-fg-muted">
          {task.subtaskCount > 0 ? (
            <span className="flex items-center gap-0.5" title="Subtasks">
              <ListTree className="size-3" aria-hidden />
              {task.subtaskCount}
            </span>
          ) : null}
          {task.commentCount > 0 ? (
            <span className="flex items-center gap-0.5" title="Comments">
              <MessageSquare className="size-3" aria-hidden />
              {task.commentCount}
            </span>
          ) : null}
          <AssigneeStack assignees={task.assignees} />
        </span>
      </div>
    </div>
  );
}

function SortableCard({
  task,
  config,
  href,
}: {
  task: Task;
  config: WorkflowConfig | undefined;
  href: string;
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: task.id,
    data: { statusKey: task.statusKey },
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
      aria-roledescription="Draggable task"
      {...listeners}
    >
      <TaskCard task={task} config={config} href={href} />
    </li>
  );
}

function Column({
  status,
  tasks,
  config,
  hrefFor,
}: {
  status: WorkflowConfig['statuses'][number];
  tasks: Task[];
  config: WorkflowConfig | undefined;
  hrefFor: (t: Task) => string;
}) {
  const { setNodeRef, isOver } = useDroppable({
    id: `column:${status.key}`,
    data: { statusKey: status.key },
  });
  return (
    <section
      ref={setNodeRef}
      aria-label={`${status.name} column, ${tasks.length} tasks`}
      className={cn(
        'flex w-72 shrink-0 flex-col rounded-xl bg-surface-muted',
        isOver && 'ring-2 ring-brand-500/50',
      )}
    >
      <header className="flex items-center gap-2 px-3 pt-3 pb-2 text-sm font-medium">
        <span
          className="size-2.5 rounded-full"
          style={{ backgroundColor: status.color }}
          aria-hidden
        />
        {status.name}
        <span className="text-xs text-fg-muted">{tasks.length}</span>
      </header>
      <SortableContext items={tasks.map((t) => t.id)} strategy={verticalListSortingStrategy}>
        <ul className="flex min-h-24 flex-1 flex-col gap-2 overflow-y-auto px-2 pb-3">
          {tasks.map((t) => (
            <SortableCard key={t.id} task={t} config={config} href={hrefFor(t)} />
          ))}
        </ul>
      </SortableContext>
    </section>
  );
}

export function BoardView({
  tasks,
  config,
  queryKey,
  hrefFor,
}: {
  tasks: Task[];
  config: WorkflowConfig | undefined;
  queryKey: readonly unknown[];
  hrefFor: (t: Task) => string;
}) {
  const qc = useQueryClient();
  const [activeId, setActiveId] = useState<string | null>(null);
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );
  const columns = useMemo(() => {
    const byStatus = new Map<string, Task[]>();
    for (const s of config?.statuses ?? []) byStatus.set(s.key, []);
    for (const t of tasks) byStatus.get(t.statusKey)?.push(t);
    for (const list of byStatus.values()) list.sort((a, b) => a.position - b.position);
    return byStatus;
  }, [tasks, config]);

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
    const list = (columns.get(statusKey) ?? []).filter((t) => t.id !== task.id);
    let index = list.findIndex((t) => t.id === over.id);
    if (index === -1) index = list.length;
    const original = (columns.get(task.statusKey) ?? []).findIndex((t) => t.id === task.id);
    if (statusKey === task.statusKey) {
      // Moving down within a column drops the card after the one it is over.
      const overIndex = (columns.get(statusKey) ?? []).findIndex((t) => t.id === over.id);
      if (overIndex > original) index += 1;
      if (index === original) return;
    }
    const position = positionBetween(list[index - 1]?.position, list[index]?.position);
    move.mutate({ task, statusKey, position });
  };

  const active = activeId ? tasks.find((t) => t.id === activeId) : undefined;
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
      <div className="flex h-full gap-3 overflow-x-auto p-4">
        {(config?.statuses ?? []).map((s) => (
          <Column
            key={s.key}
            status={s}
            tasks={columns.get(s.key) ?? []}
            config={config}
            hrefFor={hrefFor}
          />
        ))}
      </div>
      <DragOverlay>
        {active ? <TaskCard task={active} config={config} href={hrefFor(active)} dragging /> : null}
      </DragOverlay>
    </DndContext>
  );
}

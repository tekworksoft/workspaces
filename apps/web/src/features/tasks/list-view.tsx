import { useRef } from 'react';
import { Link } from 'react-router';
import type { Task, WorkflowConfig } from '@/lib/types';
import { useFixedWindow } from '@/lib/windowing';
import { AssigneeStack, DueDate, PriorityLabel, StatusBadge, TypeIcon } from './task-bits';

const ROW_HEIGHT = 44;
const COLS = 'grid grid-cols-[7rem_minmax(12rem,1fr)_9rem_8rem_8rem_7rem] items-center gap-3';

/** Windowed (only visible rows are rendered) so large projects stay responsive. */
export function ListView({
  tasks,
  config,
  hrefFor,
}: {
  tasks: Task[];
  config: WorkflowConfig | undefined;
  hrefFor: (t: Task) => string;
}) {
  const parent = useRef<HTMLDivElement>(null);
  const range = useFixedWindow(parent, tasks.length, ROW_HEIGHT);
  return (
    <div className="flex h-full flex-col p-4">
      <div
        role="table"
        aria-label="Tasks"
        aria-rowcount={tasks.length + 1}
        className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-xl border border-border"
      >
        <div
          role="row"
          className={`${COLS} border-b border-border bg-surface-muted px-4 py-2 text-xs font-medium text-fg-muted`}
        >
          <span role="columnheader">ID</span>
          <span role="columnheader">Title</span>
          <span role="columnheader">Status</span>
          <span role="columnheader">Priority</span>
          <span role="columnheader">Assignees</span>
          <span role="columnheader">Due</span>
        </div>
        <div ref={parent} className="min-h-0 flex-1 overflow-auto">
          <div style={{ height: range.totalHeight, position: 'relative' }}>
            {tasks.slice(range.start, range.end).map((t, i) => {
              const index = range.start + i;
              return (
                <div
                  key={t.id}
                  role="row"
                  aria-rowindex={index + 2}
                  className={`${COLS} absolute inset-x-0 border-b border-border px-4 text-sm hover:bg-surface-muted`}
                  style={{ height: ROW_HEIGHT, transform: `translateY(${index * ROW_HEIGHT}px)` }}
                >
                  <span
                    role="cell"
                    className="flex items-center gap-1.5 font-mono text-xs text-fg-muted"
                  >
                    <TypeIcon typeKey={t.typeKey} config={config} />
                    {t.displayId}
                  </span>
                  <span role="cell" className="truncate">
                    <Link to={hrefFor(t)} className="hover:underline">
                      {t.title}
                    </Link>
                  </span>
                  <span role="cell">
                    <StatusBadge statusKey={t.statusKey} config={config} />
                  </span>
                  <span role="cell">
                    <PriorityLabel priorityKey={t.priorityKey} config={config} />
                  </span>
                  <span role="cell">
                    <AssigneeStack assignees={t.assignees} />
                  </span>
                  <span role="cell">
                    <DueDate dueDate={t.dueDate} completedAt={t.completedAt} />
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}

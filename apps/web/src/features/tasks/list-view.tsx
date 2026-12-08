import { Link } from 'react-router';
import { DataTable, type ColumnDef } from '@/components/data-table';
import type { Task, WorkflowConfig } from '@/lib/types';
import { timeAgo } from '@/lib/utils';
import { AssigneeStack, DueDate, PriorityLabel, StatusBadge, TypeIcon } from './task-bits';

function columnsFor(
  config: WorkflowConfig | undefined,
  hrefFor: (t: Task) => string,
): ColumnDef<Task>[] {
  const statusPos = (k: string) => config?.statuses.find((s) => s.key === k)?.position ?? 999;
  const priorityRank = (k: string) => config?.priorities.find((p) => p.key === k)?.rank ?? 0;
  return [
    {
      id: 'id',
      header: 'ID',
      accessorKey: 'number',
      enableHiding: false,
      meta: { label: 'ID' },
      cell: ({ row }) => (
        <span className="flex items-center gap-1.5 font-mono text-xs whitespace-nowrap text-fg-muted">
          <TypeIcon typeKey={row.original.typeKey} config={config} />
          {row.original.displayId}
        </span>
      ),
    },
    {
      id: 'title',
      header: 'Title',
      accessorKey: 'title',
      enableHiding: false,
      meta: { label: 'Title' },
      cell: ({ row }) => (
        <Link
          to={hrefFor(row.original)}
          className="line-clamp-2 min-w-48 font-medium hover:text-brand-700 hover:underline"
        >
          {row.original.title}
        </Link>
      ),
    },
    {
      id: 'status',
      header: 'Status',
      accessorFn: (t) => statusPos(t.statusKey),
      meta: { label: 'Status' },
      cell: ({ row }) => <StatusBadge statusKey={row.original.statusKey} config={config} />,
    },
    {
      id: 'priority',
      header: 'Priority',
      accessorFn: (t) => priorityRank(t.priorityKey),
      sortDescFirst: true,
      meta: { label: 'Priority' },
      cell: ({ row }) => <PriorityLabel priorityKey={row.original.priorityKey} config={config} />,
    },
    {
      id: 'assignees',
      header: 'Assignees',
      accessorFn: (t) => t.assignees.map((a) => a.displayName).join(', '),
      meta: { label: 'Assignees', className: 'hidden md:table-cell' },
      cell: ({ row }) => <AssigneeStack assignees={row.original.assignees} />,
    },
    {
      id: 'due',
      header: 'Due',
      accessorFn: (t) => t.dueDate ?? '9999-12-31',
      meta: { label: 'Due date' },
      cell: ({ row }) => (
        <DueDate dueDate={row.original.dueDate} completedAt={row.original.completedAt} />
      ),
    },
    {
      id: 'points',
      header: 'Points',
      accessorFn: (t) => t.storyPoints ?? -1,
      meta: { label: 'Story points', align: 'right' },
      cell: ({ row }) => (row.original.storyPoints === null ? '—' : row.original.storyPoints),
    },
    {
      id: 'labels',
      header: 'Labels',
      accessorFn: (t) => t.labels.join(', '),
      enableSorting: false,
      meta: { label: 'Labels' },
      cell: ({ row }) => (
        <span className="flex flex-wrap gap-1">
          {row.original.labels.slice(0, 3).map((l) => (
            <span
              key={l}
              className="rounded-full bg-brand-50 px-2 text-[11px] text-brand-700 dark:bg-brand-500/15 dark:text-brand-100"
            >
              {l}
            </span>
          ))}
        </span>
      ),
    },
    {
      id: 'updated',
      header: 'Updated',
      accessorKey: 'updatedAt',
      meta: { label: 'Last updated', className: 'whitespace-nowrap text-fg-muted' },
      cell: ({ row }) => timeAgo(row.original.updatedAt),
    },
  ];
}

/** Sortable, searchable, paginated task list (TanStack Table). */
export function ListView({
  tasks,
  config,
  hrefFor,
}: {
  tasks: Task[];
  config: WorkflowConfig | undefined;
  hrefFor: (t: Task) => string;
}) {
  return (
    <div className="h-full overflow-y-auto p-4">
      <DataTable
        caption="Tasks"
        data={tasks}
        columns={columnsFor(config, hrefFor)}
        getRowId={(t) => t.id}
        searchPlaceholder="Filter tasks in this list…"
        initialSorting={[{ id: 'status', desc: false }]}
        initialHidden={{ labels: false, points: false }}
        empty="No tasks yet. Add one with the box above."
      />
    </div>
  );
}

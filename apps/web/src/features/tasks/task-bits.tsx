import {
  AlertCircle,
  Bug,
  CheckSquare,
  Circle,
  Flag,
  GitBranch,
  Layers,
  Lightbulb,
  ListTree,
  Zap,
} from 'lucide-react';
import type { ReactNode } from 'react';
import { Avatar, Badge } from '@/components/ui/misc';
import type { Assignee, WorkflowConfig } from '@/lib/types';
import { cn } from '@/lib/utils';

const TYPE_ICONS: Record<string, ReactNode> = {
  task: <CheckSquare aria-hidden />,
  bug: <Bug aria-hidden />,
  feature: <Lightbulb aria-hidden />,
  story: <Layers aria-hidden />,
  epic: <Zap aria-hidden />,
  subtask: <ListTree aria-hidden />,
  improvement: <GitBranch aria-hidden />,
};

export function TypeIcon({
  typeKey,
  config,
}: {
  typeKey: string;
  config: WorkflowConfig | undefined;
}) {
  const type = config?.types.find((t) => t.key === typeKey);
  return (
    <span
      title={type?.name ?? typeKey}
      className="inline-flex [&_svg]:size-3.5"
      style={{ color: type?.color }}
    >
      {TYPE_ICONS[typeKey] ?? <Circle aria-hidden />}
      <span className="sr-only">{type?.name ?? typeKey}</span>
    </span>
  );
}

export function StatusBadge({
  statusKey,
  config,
}: {
  statusKey: string;
  config: WorkflowConfig | undefined;
}) {
  const status = config?.statuses.find((s) => s.key === statusKey);
  return <Badge color={status?.color}>{status?.name ?? statusKey}</Badge>;
}

export function PriorityLabel({
  priorityKey,
  config,
}: {
  priorityKey: string;
  config: WorkflowConfig | undefined;
}) {
  const p = config?.priorities.find((x) => x.key === priorityKey);
  if (!p || priorityKey === 'none')
    return <span className="text-xs text-fg-muted">No priority</span>;
  return (
    <span className="inline-flex items-center gap-1 text-xs" style={{ color: p.color }}>
      {priorityKey === 'urgent' ? (
        <AlertCircle className="size-3.5" aria-hidden />
      ) : (
        <Flag className="size-3.5" aria-hidden />
      )}
      {p.name}
    </span>
  );
}

export function AssigneeStack({ assignees, max = 3 }: { assignees: Assignee[]; max?: number }) {
  if (assignees.length === 0) return <span className="text-xs text-fg-muted">Unassigned</span>;
  const shown = assignees.slice(0, max);
  return (
    <span
      className="flex -space-x-1.5"
      aria-label={`Assigned to ${assignees.map((a) => a.displayName).join(', ')}`}
    >
      {shown.map((a) => (
        <span key={a.userId} className="rounded-full ring-2 ring-surface-raised">
          <Avatar name={a.displayName} url={a.avatarUrl} size={22} />
        </span>
      ))}
      {assignees.length > max ? (
        <span className="flex size-[22px] items-center justify-center rounded-full bg-surface-muted text-[10px] ring-2 ring-surface-raised">
          +{assignees.length - max}
        </span>
      ) : null}
    </span>
  );
}

export function isOverdue(dueDate: string | null, completedAt: string | null): boolean {
  if (!dueDate || completedAt) return false;
  return new Date(`${dueDate}T23:59:59`).getTime() < Date.now();
}

export function DueDate({
  dueDate,
  completedAt,
}: {
  dueDate: string | null;
  completedAt: string | null;
}) {
  if (!dueDate) return null;
  const overdue = isOverdue(dueDate, completedAt);
  return (
    <span className={cn('text-xs', overdue ? 'font-medium text-danger' : 'text-fg-muted')}>
      {overdue ? 'Overdue · ' : ''}
      {new Date(`${dueDate}T00:00:00`).toLocaleDateString(undefined, {
        month: 'short',
        day: 'numeric',
      })}
    </span>
  );
}

export const RESOLUTION_LABELS: Record<string, string> = {
  none: '',
  submitted: 'Resolution submitted',
  approved: 'Resolution approved',
  changes_requested: 'Changes requested',
};

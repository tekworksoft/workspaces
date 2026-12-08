import { describeActivity, type TaskActivityAction } from '@taskforge/shared';
import { Bot, Download, Upload, Workflow } from 'lucide-react';
import { useState } from 'react';
import { Avatar, Badge, ErrorState } from '@/components/ui/misc';
import { NativeSelect } from '@/components/ui/input';
import { PageLoader } from '@/components/ui/spinner';
import { errorMessage } from '@/lib/api';
import type { Activity, Member, WorkflowConfig } from '@/lib/types';
import { timeAgo } from '@/lib/utils';
import { useActivity } from './hooks';

const FILTERS: { value: string; label: string }[] = [
  { value: '', label: 'All activity' },
  { value: 'task.status_changed', label: 'Status changes' },
  { value: 'task.assignee_added', label: 'Assignments' },
  { value: 'task.description_changed', label: 'Description edits' },
  { value: 'task.comment_added', label: 'Comments' },
  { value: 'task.resolved', label: 'Resolutions' },
  { value: 'task.reopened', label: 'Reopened' },
  { value: 'task.ai_change_accepted', label: 'AI changes' },
];

const SOURCE_ICONS = { ai: Bot, automation: Workflow, import: Upload, system: Download } as const;

function fmt(value: unknown, field: string | null, config: WorkflowConfig | undefined): string {
  if (value === null || value === undefined || value === '') return 'none';
  if (typeof value === 'string') {
    if (field === 'status_key') return config?.statuses.find((s) => s.key === value)?.name ?? value;
    if (field === 'priority_key')
      return config?.priorities.find((s) => s.key === value)?.name ?? value;
    if (field === 'type_key') return config?.types.find((s) => s.key === value)?.name ?? value;
    return value.length > 80 ? `${value.slice(0, 80)}…` : value;
  }
  if (typeof value === 'number' || typeof value === 'boolean') return String(value);
  if (Array.isArray(value))
    return value.map((v) => (typeof v === 'string' ? v : JSON.stringify(v))).join(', ') || 'none';
  return '';
}

function ActivityLine({ entry, config }: { entry: Activity; config: WorkflowConfig | undefined }) {
  const label = describeActivity(entry.action as TaskActivityAction);
  const showDiff =
    entry.field &&
    entry.action !== 'task.description_changed' &&
    (entry.oldValue !== null || entry.newValue !== null);
  const SourceIcon = entry.source === 'user' ? null : SOURCE_ICONS[entry.source];
  const reason = typeof entry.metadata?.reason === 'string' ? entry.metadata.reason : null;
  return (
    <li className="flex gap-3 text-sm">
      <Avatar name={entry.actorName ?? 'System'} url={entry.actorAvatarUrl} size={24} />
      <div className="min-w-0 flex-1">
        <p>
          <span className="font-medium">{entry.actorName ?? 'System'}</span> {label}
          {showDiff ? (
            <>
              {' '}
              <span className="text-fg-muted line-through">
                {fmt(entry.oldValue, entry.field, config)}
              </span>{' '}
              → <span className="font-medium">{fmt(entry.newValue, entry.field, config)}</span>
            </>
          ) : null}
          {SourceIcon ? (
            <Badge className="ml-2 align-middle">
              <SourceIcon className="size-3" aria-hidden /> via{' '}
              {entry.source === 'ai' ? 'AI (confirmed by user)' : entry.source}
            </Badge>
          ) : null}
        </p>
        {reason ? <p className="mt-0.5 text-xs text-fg-muted">Reason: {reason}</p> : null}
        <time
          className="text-xs text-fg-muted"
          dateTime={entry.createdAt}
          title={new Date(entry.createdAt).toLocaleString()}
        >
          {timeAgo(entry.createdAt)}
        </time>
      </div>
    </li>
  );
}

export function ActivitySection({
  taskId,
  config,
  members,
}: {
  taskId: string;
  config: WorkflowConfig | undefined;
  members: Member[];
}) {
  const [action, setAction] = useState('');
  const [actorId, setActorId] = useState('');
  const activity = useActivity(taskId, {
    action: action || undefined,
    actorId: actorId || undefined,
  });
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2">
        <label htmlFor="activity-action" className="sr-only">
          Activity type
        </label>
        <NativeSelect
          id="activity-action"
          className="w-48"
          value={action}
          onChange={(e) => {
            setAction(e.target.value);
          }}
        >
          {FILTERS.map((f) => (
            <option key={f.value} value={f.value}>
              {f.label}
            </option>
          ))}
        </NativeSelect>
        <label htmlFor="activity-actor" className="sr-only">
          Person
        </label>
        <NativeSelect
          id="activity-actor"
          className="w-48"
          value={actorId}
          onChange={(e) => {
            setActorId(e.target.value);
          }}
        >
          <option value="">Everyone</option>
          {members.map((m) => (
            <option key={m.userId} value={m.userId}>
              {m.displayName}
            </option>
          ))}
        </NativeSelect>
      </div>
      {activity.isPending ? (
        <PageLoader />
      ) : activity.error ? (
        <ErrorState error={errorMessage(activity.error)} retry={() => void activity.refetch()} />
      ) : activity.data.length === 0 ? (
        <p className="text-sm text-fg-muted">No activity matches these filters.</p>
      ) : (
        <ol className="space-y-4" aria-label="Activity timeline">
          {activity.data.map((a) => (
            <ActivityLine key={a.id} entry={a} config={config} />
          ))}
        </ol>
      )}
      <p className="text-xs text-fg-muted">
        Activity history is permanent and cannot be edited. Your plan sets how far back it is shown.
      </p>
    </div>
  );
}

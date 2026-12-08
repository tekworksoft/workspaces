import {
  Bot,
  Building2,
  CreditCard,
  KeyRound,
  Mail,
  ShieldAlert,
  SlidersHorizontal,
  Trash2,
  UserMinus,
  UserPlus,
  UserCog,
  type LucideIcon,
} from 'lucide-react';
import type { ReactNode } from 'react';
import { formatBytes, planName } from '@/lib/plans';
import { cn } from '@/lib/utils';

/** Title row for every admin page: gradient icon, title, subtitle and actions. */
export function AdminHeader({
  icon: Icon,
  title,
  subtitle,
  actions,
}: {
  icon: LucideIcon;
  title: string;
  subtitle?: string;
  actions?: ReactNode;
}) {
  return (
    <div className="mb-6 flex animate-fade-up flex-wrap items-center gap-4">
      <span className="flex size-12 items-center justify-center rounded-2xl bg-gradient-to-br from-brand-500 to-accent-500 text-white shadow-[var(--shadow-glow)]">
        <Icon className="size-6" aria-hidden />
      </span>
      <div className="min-w-0 flex-1">
        <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">{title}</h1>
        {subtitle ? <p className="mt-0.5 text-sm text-fg-muted">{subtitle}</p> : null}
      </div>
      {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
    </div>
  );
}

const PLAN_STYLES: Record<string, string> = {
  free: 'bg-slate-100 text-slate-700 ring-slate-200 dark:bg-white/5 dark:text-slate-300 dark:ring-white/10',
  starter:
    'bg-sky-50 text-sky-700 ring-sky-200 dark:bg-sky-500/10 dark:text-sky-300 dark:ring-sky-500/30',
  professional:
    'bg-brand-50 text-brand-700 ring-brand-200 dark:bg-brand-500/15 dark:text-brand-100 dark:ring-brand-500/30',
  enterprise:
    'bg-amber-50 text-amber-700 ring-amber-200 dark:bg-amber-500/10 dark:text-amber-300 dark:ring-amber-500/30',
};

export function PlanBadge({ code }: { code: string }) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold ring-1 ring-inset',
        PLAN_STYLES[code] ?? PLAN_STYLES.free,
      )}
    >
      {planName(code)}
    </span>
  );
}

export function StatusDot({ status }: { status: 'active' | 'suspended' }) {
  return status === 'suspended' ? (
    <span className="inline-flex items-center gap-1.5 rounded-full bg-danger/10 px-2 py-0.5 text-xs font-medium text-danger">
      <span className="size-1.5 rounded-full bg-danger" aria-hidden /> Suspended
    </span>
  ) : (
    <span className="inline-flex items-center gap-1.5 text-xs font-medium text-success">
      <span className="relative flex size-2" aria-hidden>
        <span className="absolute inline-flex size-full animate-ping rounded-full bg-success opacity-40" />
        <span className="relative inline-flex size-2 rounded-full bg-success" />
      </span>
      Active
    </span>
  );
}

interface EventKind {
  label: string;
  icon: LucideIcon;
  tone: string;
}

const EVENTS: Record<string, EventKind> = {
  'workspace.created': {
    label: 'Workspace created',
    icon: Building2,
    tone: 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300',
  },
  'project.deleted': {
    label: 'Project deleted',
    icon: Trash2,
    tone: 'bg-rose-500/10 text-rose-700 dark:text-rose-300',
  },
  'member.invited': {
    label: 'Member invited',
    icon: Mail,
    tone: 'bg-sky-500/10 text-sky-700 dark:text-sky-300',
  },
  'member.invitation_revoked': {
    label: 'Invitation revoked',
    icon: Mail,
    tone: 'bg-slate-500/10 text-slate-600 dark:text-slate-300',
  },
  'member.joined': {
    label: 'Member joined',
    icon: UserPlus,
    tone: 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300',
  },
  'member.removed': {
    label: 'Member removed',
    icon: UserMinus,
    tone: 'bg-rose-500/10 text-rose-700 dark:text-rose-300',
  },
  'member.role_changed': {
    label: 'Role changed',
    icon: UserCog,
    tone: 'bg-violet-500/10 text-violet-700 dark:text-violet-300',
  },
  'admin.ai_provider_saved': {
    label: 'AI provider saved',
    icon: Bot,
    tone: 'bg-brand-500/10 text-brand-700 dark:text-brand-100',
  },
  'admin.ai_provider_deleted': {
    label: 'AI provider deleted',
    icon: Bot,
    tone: 'bg-rose-500/10 text-rose-700 dark:text-rose-300',
  },
  'admin.plan_updated': {
    label: 'Plan limits edited',
    icon: SlidersHorizontal,
    tone: 'bg-amber-500/10 text-amber-700 dark:text-amber-300',
  },
  'admin.plan_changed': {
    label: 'Workspace plan changed',
    icon: CreditCard,
    tone: 'bg-amber-500/10 text-amber-700 dark:text-amber-300',
  },
  'admin.overrides_changed': {
    label: 'Custom limits changed',
    icon: SlidersHorizontal,
    tone: 'bg-amber-500/10 text-amber-700 dark:text-amber-300',
  },
  'admin.workspace_suspended': {
    label: 'Workspace suspended',
    icon: ShieldAlert,
    tone: 'bg-rose-500/10 text-rose-700 dark:text-rose-300',
  },
  'admin.workspace_active': {
    label: 'Workspace reactivated',
    icon: ShieldAlert,
    tone: 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300',
  },
};

function humanize(key: string): string {
  const words = key
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .replace(/[_.]+/g, ' ')
    .trim()
    .toLowerCase();
  return words.charAt(0).toUpperCase() + words.slice(1);
}

/** "admin.ai_provider_saved" → a label, icon and colour for the event. */
export function eventKind(action: string): EventKind {
  return (
    EVENTS[action] ?? {
      label: humanize(action.split('.').slice(1).join(' ') || action),
      icon: KeyRound,
      tone: 'bg-slate-500/10 text-slate-600 dark:text-slate-300',
    }
  );
}

export function EventPill({ action }: { action: string }) {
  const kind = eventKind(action);
  const Icon = kind.icon;
  return (
    <span
      title={action}
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold whitespace-nowrap',
        kind.tone,
      )}
    >
      <Icon className="size-3.5" aria-hidden />
      {kind.label}
    </span>
  );
}

function show(value: unknown): string {
  if (value === null || value === undefined) return '—';
  if (typeof value === 'string') return value.length > 40 ? `${value.slice(0, 37)}…` : value;
  if (typeof value === 'number' || typeof value === 'boolean') return String(value);
  return JSON.stringify(value).slice(0, 40);
}

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

interface Change {
  key: string;
  from: unknown;
  to: unknown;
}

/** Field-level differences between two snapshots, one level into nested objects. */
export function diffSnapshots(before: Record<string, unknown>, after: Record<string, unknown>) {
  const changes: Change[] = [];
  const keys = new Set([...Object.keys(before), ...Object.keys(after)]);
  for (const key of keys) {
    const a = before[key];
    const b = after[key];
    if (JSON.stringify(a) === JSON.stringify(b)) continue;
    if (isRecord(a) && isRecord(b)) {
      for (const inner of new Set([...Object.keys(a), ...Object.keys(b)])) {
        if (JSON.stringify(a[inner]) !== JSON.stringify(b[inner]))
          changes.push({ key: inner, from: a[inner], to: b[inner] });
      }
    } else changes.push({ key, from: a, to: b });
  }
  return changes;
}

const HIDDEN_KEYS = new Set(['before', 'after', 'id']);

function snake(key: string): string {
  return key.replace(/[A-Z]/g, (c) => `_${c.toLowerCase()}`);
}

/**
 * Builds the "after" snapshot. Some events store it under `after`; others store
 * `before` plus the new values at the top level (camelCase or snake_case).
 */
export function afterSnapshot(metadata: Record<string, unknown>, before: Record<string, unknown>) {
  if (isRecord(metadata.after)) return { after: metadata.after, used: new Set<string>() };
  const after: Record<string, unknown> = { ...before };
  const used = new Set<string>();
  for (const [k, v] of Object.entries(metadata)) {
    if (HIDDEN_KEYS.has(k)) continue;
    const target = k in before ? k : snake(k) in before ? snake(k) : null;
    if (target) {
      after[target] = v;
      used.add(k);
    }
  }
  return { after, used };
}

/** Event details as readable chips, with the raw record one click away. */
export function AuditDetails({ metadata }: { metadata: Record<string, unknown> }) {
  const before = metadata.before;
  let changes: Change[] = [];
  let used = new Set<string>();
  if (isRecord(before)) {
    const snap = afterSnapshot(metadata, before);
    used = snap.used;
    changes = diffSnapshots(before, snap.after).slice(0, 5);
  }
  const fields = Object.entries(metadata)
    .filter(
      ([k, v]) =>
        !HIDDEN_KEYS.has(k) && !used.has(k) && v !== null && v !== '' && typeof v !== 'object',
    )
    .slice(0, 5);
  const empty = changes.length === 0 && fields.length === 0;
  return (
    <div className="flex max-w-md flex-col gap-1.5">
      {changes.length > 0 ? (
        <ul className="space-y-1">
          {changes.map((c) => (
            <li key={c.key} className="flex flex-wrap items-center gap-1.5 text-xs">
              <span className="font-medium text-fg">{humanize(c.key)}</span>
              <span className="rounded bg-danger/10 px-1.5 text-danger line-through decoration-danger/50">
                {show(c.from)}
              </span>
              <span aria-label="changed to">→</span>
              <span className="rounded bg-success/10 px-1.5 text-success">{show(c.to)}</span>
            </li>
          ))}
        </ul>
      ) : null}
      {fields.length > 0 ? (
        <div className="flex flex-wrap gap-1">
          {fields.map(([k, v]) => (
            <span
              key={k}
              className="inline-flex max-w-full items-center gap-1 rounded-md bg-surface-muted px-1.5 py-0.5 text-xs"
            >
              <span className="text-fg-muted">{humanize(k)}:</span>
              <span className="truncate font-medium">{show(v)}</span>
            </span>
          ))}
        </div>
      ) : null}
      {empty ? <span className="text-xs text-fg-muted">No extra details</span> : null}
      {!empty ? (
        <details className="text-xs text-fg-muted">
          <summary className="cursor-pointer select-none hover:text-fg">Raw record</summary>
          <pre className="mt-1 max-h-48 overflow-auto rounded-lg bg-surface-muted p-2 text-[11px] break-all whitespace-pre-wrap">
            {JSON.stringify(metadata, null, 2)}
          </pre>
        </details>
      ) : null}
    </div>
  );
}

export function CountChip({ icon: Icon, value }: { icon: LucideIcon; value: number }) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-xs font-semibold tabular-nums',
        value > 0
          ? 'bg-brand-50 text-brand-700 dark:bg-brand-500/15 dark:text-brand-100'
          : 'text-fg-muted',
      )}
    >
      <Icon className="size-3.5 opacity-70" aria-hidden />
      {value.toLocaleString()}
    </span>
  );
}

/** Storage used against a limit (null = unlimited, undefined = not set by the plan). */
export function StorageMeter({
  used,
  limit,
  compact,
}: {
  used: number;
  limit: number | null | undefined;
  compact?: boolean;
}) {
  const max = typeof limit === 'number' ? limit : null;
  const pct = max && max > 0 ? Math.min(100, Math.round((used / max) * 100)) : 0;
  const tone =
    pct >= 100
      ? 'bg-danger'
      : pct >= 80
        ? 'bg-warning'
        : 'bg-gradient-to-r from-brand-500 to-accent-500';
  return (
    <div className={cn('w-full', compact && 'max-w-44')}>
      <div className="flex items-baseline justify-between gap-2 text-xs">
        <span className="font-semibold text-fg tabular-nums">{formatBytes(used)}</span>
        <span className="text-fg-muted">
          {max === null
            ? limit === null
              ? 'Unlimited'
              : 'No limit set'
            : `of ${formatBytes(max)}`}
        </span>
      </div>
      {max !== null ? (
        <div
          className="mt-1 h-1.5 overflow-hidden rounded-full bg-surface-muted"
          role="progressbar"
          aria-label="Storage used"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={pct}
        >
          <div
            className={cn('h-full rounded-full transition-all', tone)}
            style={{ width: `${String(Math.max(pct, used > 0 ? 2 : 0))}%` }}
          />
        </div>
      ) : null}
    </div>
  );
}

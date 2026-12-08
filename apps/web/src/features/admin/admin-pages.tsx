import { PLAN_CODES } from '@taskforge/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowLeft,
  Bot,
  Building2,
  CheckSquare,
  CreditCard,
  FolderKanban,
  HardDrive,
  LayoutDashboard,
  ScrollText,
  ShieldAlert,
  SlidersHorizontal,
  Sparkles,
  Users,
  type LucideIcon,
} from 'lucide-react';
import { useState } from 'react';
import { Link, useParams } from 'react-router';
import { toast } from 'sonner';
import { WorkspaceBadge } from '@/components/brand';
import { BarList, ChartCard, StatTile, TrendChart } from '@/components/charts';
import { Button } from '@/components/ui/button';
import { DatePicker } from '@/components/ui/date-picker';
import { Dialog } from '@/components/ui/dialog';
import { Field, Input, NativeSelect, Textarea } from '@/components/ui/input';
import { Avatar, Badge, Card, ErrorState } from '@/components/ui/misc';
import { Select } from '@/components/ui/select';
import { PageLoader } from '@/components/ui/spinner';
import { api, errorMessage } from '@/lib/api';
import { todayIso } from '@/lib/dates';
import { roleLabel } from '@/lib/labels';
import { formatBytes, planName } from '@/lib/plans';
import { cn, formatDate, timeAgo } from '@/lib/utils';
import { AdminHeader, AuditDetails, EventPill, PlanBadge, StorageMeter } from './admin-ui';
import {
  adminKeys,
  type AdminOverview,
  type AdminStorageSummary,
  type AdminWorkspaceDetail,
} from './hooks';

function shortDay(iso: string): string {
  return new Date(`${iso}T00:00:00`).toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
  });
}

export function AdminOverviewPage() {
  const q = useQuery({
    queryKey: adminKeys.overview,
    queryFn: () => api<AdminOverview>('/admin/overview'),
  });
  const storage = useQuery({
    queryKey: adminKeys.storage,
    queryFn: () => api<AdminStorageSummary>('/admin/storage'),
  });
  if (q.isPending) return <PageLoader />;
  if (q.error)
    return (
      <div className="p-6">
        <ErrorState error={errorMessage(q.error)} retry={() => void q.refetch()} />
      </div>
    );
  const o = q.data;
  const trend = o.signupsByDay.map((d) => ({
    day: shortDay(d.day),
    users: d.users,
    workspaces: d.workspaces,
  }));
  const plans = PLAN_CODES.map((code) => ({
    key: code,
    label: planName(code),
    value: o.plans[code] ?? 0,
  }));
  return (
    <div className="mx-auto max-w-6xl space-y-5 p-6">
      <AdminHeader
        icon={LayoutDashboard}
        title="Platform overview"
        subtitle="Everything across all workspaces on this installation."
        actions={
          <Button asChild variant="secondary">
            <Link to="/admin/workspaces">
              <Building2 aria-hidden /> All workspaces
            </Link>
          </Button>
        }
      />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatTile
          icon={<Building2 />}
          label="Workspaces"
          value={o.workspaces}
          hint={`${o.newWorkspaces30d} new in 30 days · ${o.suspendedWorkspaces} suspended`}
        />
        <StatTile
          icon={<Users />}
          accent="sky"
          label="Users"
          value={o.users}
          hint={`${o.newUsers30d} new in 30 days`}
        />
        <StatTile
          icon={<CheckSquare />}
          accent="emerald"
          label="Tasks"
          value={o.tasks}
          hint={`${o.projects.toLocaleString()} projects`}
        />
        <StatTile
          icon={<Bot />}
          accent="violet"
          label="AI requests (30 days)"
          value={o.aiRequests30d}
          hint={`Provider cost $${(o.aiCostMicros30d / 1_000_000).toFixed(2)}`}
        />
      </div>
      <Link
        to="/admin/storage"
        className="group flex flex-wrap items-center gap-4 rounded-2xl border border-border bg-surface-raised p-5 shadow-[var(--shadow-soft)] transition hover:-translate-y-0.5 hover:shadow-[var(--shadow-lift)]"
      >
        <span className="flex size-10 items-center justify-center rounded-xl bg-gradient-to-br from-amber-400 to-orange-500 text-white shadow-sm">
          <HardDrive className="size-5" aria-hidden />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-medium text-fg-muted">File storage</span>
          <span className="block text-2xl font-bold tracking-tight">
            {storage.data ? formatBytes(storage.data.totalBytes) : '—'}
            <span className="ml-2 text-sm font-normal text-fg-muted">
              {storage.data
                ? `${storage.data.files.toLocaleString()} files · ${String(storage.data.nearLimit)} near their limit`
                : ''}
            </span>
          </span>
        </span>
        <span className="text-sm font-medium text-brand-600 group-hover:underline">
          Manage storage →
        </span>
      </Link>
      <div className="grid gap-4 lg:grid-cols-3">
        <ChartCard
          className="lg:col-span-2"
          title="Sign-ups per day"
          subtitle="Last 30 days"
          table={{
            columns: ['Day', 'Users', 'Workspaces'],
            rows: o.signupsByDay.map((d) => [d.day, d.users, d.workspaces]),
          }}
        >
          <TrendChart
            data={trend}
            xKey="day"
            series={[
              { key: 'users', label: 'New users', slot: 1 },
              { key: 'workspaces', label: 'New workspaces', slot: 2 },
            ]}
          />
        </ChartCard>
        <ChartCard
          title="Workspaces by plan"
          table={{ columns: ['Plan', 'Workspaces'], rows: plans.map((p) => [p.label, p.value]) }}
        >
          <BarList items={plans} valueLabel="workspaces" />
        </ChartCard>
      </div>
    </div>
  );
}

function ChangePlanDialog({
  ws,
  open,
  onOpenChange,
}: {
  ws: AdminWorkspaceDetail;
  open: boolean;
  onOpenChange: (o: boolean) => void;
}) {
  const qc = useQueryClient();
  const [planCode, setPlanCode] = useState(ws.subscription.planCode);
  const [periodEnd, setPeriodEnd] = useState('');
  const [reason, setReason] = useState('');
  const save = useMutation({
    mutationFn: () =>
      api<AdminWorkspaceDetail>(`/admin/workspaces/${ws.id}/plan`, {
        method: 'POST',
        body: {
          planCode,
          reason,
          ...(periodEnd ? { periodEnd: new Date(`${periodEnd}T23:59:59`).toISOString() } : {}),
        },
      }),
    onSuccess: (updated) => {
      qc.setQueryData(adminKeys.workspace(ws.id), updated);
      void qc.invalidateQueries({ queryKey: ['admin'] });
      toast.success(`${ws.name} is now on ${planName(planCode)}`);
      onOpenChange(false);
    },
  });
  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title={`Change plan for ${ws.name}`}
      description="Use after verifying payment (for example a bank transfer). Downgrades never delete data; only new items above the lower limits are blocked."
      footer={
        <>
          <Button
            variant="secondary"
            onClick={() => {
              onOpenChange(false);
            }}
          >
            Cancel
          </Button>
          <Button
            loading={save.isPending}
            disabled={reason.trim().length < 3}
            onClick={() => {
              save.mutate();
            }}
          >
            Change plan
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <Field label="Plan">
          {(p) => (
            <NativeSelect
              {...p}
              value={planCode}
              onChange={(e) => {
                setPlanCode(e.target.value);
              }}
            >
              {PLAN_CODES.map((c) => (
                <option key={c} value={c}>
                  {planName(c)}
                </option>
              ))}
            </NativeSelect>
          )}
        </Field>
        <Field label="Paid until" hint="Leave empty for one month from today.">
          {(p) => (
            <DatePicker
              id={p.id}
              label="Paid until"
              value={periodEnd || null}
              min={todayIso()}
              onChange={(v) => {
                setPeriodEnd(v ?? '');
              }}
            />
          )}
        </Field>
        <Field label="Reason" hint="Required. Stored in the tamper-evident audit log.">
          {(p) => (
            <Textarea
              {...p}
              value={reason}
              maxLength={500}
              placeholder="e.g. Invoice #1042 paid by bank transfer"
              onChange={(e) => {
                setReason(e.target.value);
              }}
            />
          )}
        </Field>
      </div>
    </Dialog>
  );
}

function StatusDialog({
  ws,
  open,
  onOpenChange,
}: {
  ws: AdminWorkspaceDetail;
  open: boolean;
  onOpenChange: (o: boolean) => void;
}) {
  const qc = useQueryClient();
  const next = ws.status === 'active' ? 'suspended' : 'active';
  const [reason, setReason] = useState('');
  const save = useMutation({
    mutationFn: () =>
      api<AdminWorkspaceDetail>(`/admin/workspaces/${ws.id}/status`, {
        method: 'POST',
        body: { status: next, reason },
      }),
    onSuccess: (updated) => {
      qc.setQueryData(adminKeys.workspace(ws.id), updated);
      void qc.invalidateQueries({ queryKey: ['admin'] });
      toast.success(next === 'suspended' ? 'Workspace suspended' : 'Workspace reactivated');
      onOpenChange(false);
    },
  });
  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title={next === 'suspended' ? `Suspend ${ws.name}?` : `Reactivate ${ws.name}?`}
      description={
        next === 'suspended'
          ? 'Members lose access immediately. Nothing is deleted, and you can reactivate it at any time.'
          : 'Members regain access immediately.'
      }
      footer={
        <>
          <Button
            variant="secondary"
            onClick={() => {
              onOpenChange(false);
            }}
          >
            Cancel
          </Button>
          <Button
            variant={next === 'suspended' ? 'danger' : 'primary'}
            loading={save.isPending}
            disabled={reason.trim().length < 3}
            onClick={() => {
              save.mutate();
            }}
          >
            {next === 'suspended' ? 'Suspend workspace' : 'Reactivate'}
          </Button>
        </>
      }
    >
      <Field label="Reason" hint="Required. Stored in the audit log.">
        {(p) => (
          <Textarea
            {...p}
            value={reason}
            maxLength={500}
            onChange={(e) => {
              setReason(e.target.value);
            }}
          />
        )}
      </Field>
    </Dialog>
  );
}

export function AdminWorkspacePage() {
  const { workspaceId = '' } = useParams();
  const [planOpen, setPlanOpen] = useState(false);
  const [statusOpen, setStatusOpen] = useState(false);
  const [limitsOpen, setLimitsOpen] = useState(false);
  const q = useQuery({
    queryKey: adminKeys.workspace(workspaceId),
    queryFn: () => api<AdminWorkspaceDetail>(`/admin/workspaces/${workspaceId}`),
  });
  if (q.isPending) return <PageLoader />;
  if (q.error)
    return (
      <div className="p-6">
        <ErrorState error={errorMessage(q.error)} />
      </div>
    );
  const ws = q.data;
  return (
    <div className="mx-auto max-w-6xl space-y-6 p-6 lg:p-8">
      <Link
        to="/admin/workspaces"
        className="inline-flex items-center gap-1 text-sm text-fg-muted transition hover:text-fg"
      >
        <ArrowLeft className="size-4" aria-hidden /> All workspaces
      </Link>
      <div className="relative animate-fade-up overflow-hidden rounded-3xl bg-gradient-to-br from-brand-700 via-brand-600 to-accent-600 p-6 text-white shadow-[var(--shadow-lift)] sm:p-8">
        <div aria-hidden className="bg-grid absolute inset-0 opacity-20" />
        <div
          aria-hidden
          className="absolute -top-20 -right-20 size-64 rounded-full bg-white/10 blur-3xl"
        />
        <div className="relative flex flex-wrap items-center gap-5">
          <WorkspaceBadge name={ws.name} size="lg" className="ring-4 ring-white/25" />
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">{ws.name}</h1>
              <PlanBadge code={ws.subscription.planCode} />
              {ws.status === 'suspended' ? (
                <span className="rounded-full bg-danger px-2.5 py-0.5 text-xs font-semibold">
                  Suspended
                </span>
              ) : null}
            </div>
            <p className="mt-1 text-sm text-white/75">
              /{ws.slug} · created {formatDate(ws.createdAt)}
            </p>
            <p className="mt-3 flex items-center gap-2 text-sm">
              <Avatar name={ws.owner.name} size={24} />
              <span>
                Owned by <span className="font-semibold">{ws.owner.name}</span>{' '}
                <span className="text-white/70">({ws.owner.email})</span>
              </span>
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button
              className="bg-white text-brand-700 shadow-sm hover:bg-white/90"
              onClick={() => {
                setPlanOpen(true);
              }}
            >
              <CreditCard aria-hidden /> Change plan
            </Button>
            <Button
              variant="secondary"
              className="border-white/30 bg-white/10 text-white hover:bg-white/20"
              onClick={() => {
                setLimitsOpen(true);
              }}
            >
              <SlidersHorizontal aria-hidden /> Custom limits
            </Button>
            <Button
              variant={ws.status === 'active' ? 'danger' : 'secondary'}
              onClick={() => {
                setStatusOpen(true);
              }}
            >
              <ShieldAlert aria-hidden /> {ws.status === 'active' ? 'Suspend' : 'Reactivate'}
            </Button>
          </div>
        </div>
      </div>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <UsageTile
          icon={Users}
          label="Seats used"
          used={ws.seats}
          limit={ws.entitlements.maxMembers}
        />
        <UsageTile
          icon={FolderKanban}
          label="Projects"
          used={ws.usage.projects}
          limit={ws.entitlements.maxProjects}
        />
        <UsageTile
          icon={CheckSquare}
          label="Tasks"
          used={ws.usage.tasks}
          limit={ws.entitlements.maxActiveTasks}
          note="Limit counts active tasks"
        />
        <UsageTile
          icon={Sparkles}
          label="AI requests this month"
          used={ws.usage.aiRequests}
          limit={ws.entitlements.aiRequestsPerMonth}
        />
      </div>
      <Card className="flex flex-wrap items-center gap-5">
        <span className="flex size-11 items-center justify-center rounded-xl bg-gradient-to-br from-amber-400 to-orange-500 text-white shadow-sm">
          <HardDrive className="size-5" aria-hidden />
        </span>
        <div className="min-w-48 flex-1">
          <p className="text-sm font-semibold">File storage</p>
          <p className="text-xs text-fg-muted">
            {Object.hasOwn(ws.subscription.overrides, 'storageBytes')
              ? 'Custom limit for this workspace'
              : `From the ${planName(ws.subscription.planCode)} plan`}
          </p>
        </div>
        <div className="w-full sm:w-80">
          <StorageMeter
            used={ws.usage.attachmentsBytes}
            limit={limitOf(ws.entitlements.storageBytes)}
          />
        </div>
        <Button
          variant="secondary"
          size="sm"
          onClick={() => {
            setLimitsOpen(true);
          }}
        >
          Change limit
        </Button>
      </Card>
      <div className="grid gap-4 lg:grid-cols-2">
        <Card className="overflow-hidden p-0">
          <h2 className="flex items-center gap-2 border-b border-border px-5 py-3.5 text-sm font-semibold">
            <Users className="size-4 text-brand-600" aria-hidden /> Members
            <span className="rounded-full bg-surface-muted px-2 text-xs">{ws.members.length}</span>
          </h2>
          <ul className="max-h-80 overflow-y-auto">
            {ws.members.map((m) => (
              <li
                key={m.userId}
                className="flex items-center gap-3 border-b border-border px-5 py-2.5 text-sm transition-colors last:border-0 hover:bg-surface-muted/60"
              >
                <Avatar name={m.name} size={30} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate">{m.name}</span>
                  <span className="block truncate text-xs text-fg-muted">{m.email}</span>
                </span>
                <Badge>{roleLabel(m.role)}</Badge>
              </li>
            ))}
          </ul>
        </Card>
        <Card className="overflow-hidden p-0">
          <h2 className="flex items-center gap-2 border-b border-border px-5 py-3.5 text-sm font-semibold">
            <FolderKanban className="size-4 text-brand-600" aria-hidden /> Projects
            <span className="rounded-full bg-surface-muted px-2 text-xs">{ws.projects.length}</span>
          </h2>
          <ul className="max-h-80 overflow-y-auto">
            {ws.projects.map((p) => (
              <li
                key={p.id}
                className="flex items-center gap-3 border-b border-border px-5 py-2.5 text-sm transition-colors last:border-0 hover:bg-surface-muted/60"
              >
                <span className="flex size-7 items-center justify-center rounded-lg bg-brand-50 text-brand-600 dark:bg-brand-500/15">
                  <FolderKanban className="size-4" aria-hidden />
                </span>
                <span className="flex-1">{p.name}</span>
                <span className="font-mono text-xs text-fg-muted">{p.key}</span>
                <span className="w-20 text-right text-xs text-fg-muted">{p.tasks} tasks</span>
              </li>
            ))}
            {ws.projects.length === 0 ? (
              <li className="px-4 py-6 text-center text-sm text-fg-muted">No projects</li>
            ) : null}
          </ul>
        </Card>
      </div>
      <Card>
        <h2 className="mb-4 flex items-center gap-2 text-sm font-semibold">
          <CreditCard className="size-4 text-brand-600" aria-hidden /> Subscription
        </h2>
        <dl className="grid gap-4 text-sm sm:grid-cols-4 [&_dd]:mt-0.5 [&_dd]:font-medium">
          <div>
            <dt className="text-xs text-fg-muted">Status</dt>
            <dd className="capitalize">{ws.subscription.status.replace('_', ' ')}</dd>
          </div>
          <div>
            <dt className="text-xs text-fg-muted">Period</dt>
            <dd>
              {formatDate(ws.subscription.currentPeriodStart)} –{' '}
              {formatDate(ws.subscription.currentPeriodEnd)}
            </dd>
          </div>
          <div>
            <dt className="text-xs text-fg-muted">Storage used</dt>
            <dd>{formatBytes(ws.usage.attachmentsBytes)}</dd>
          </div>
          <div>
            <dt className="text-xs text-fg-muted">Custom overrides</dt>
            <dd>{Object.keys(ws.subscription.overrides).length || 'None'}</dd>
          </div>
        </dl>
      </Card>
      <Card className="overflow-hidden p-0">
        <h2 className="flex items-center gap-2 border-b border-border px-5 py-3.5 text-sm font-semibold">
          <ScrollText className="size-4 text-brand-600" aria-hidden /> Recent security events
        </h2>
        <ul>
          {ws.audit.map((a, i) => (
            <li
              key={i}
              className="flex flex-wrap items-start gap-3 border-b border-border px-5 py-3 text-sm last:border-0"
            >
              <EventPill action={a.action} />
              <span className="min-w-0 flex-1">
                <AuditDetails metadata={a.metadata} />
              </span>
              <span className="text-xs text-fg-muted">
                {a.actor ?? 'system'} · {timeAgo(a.created_at)}
              </span>
            </li>
          ))}
          {ws.audit.length === 0 ? (
            <li className="px-4 py-6 text-center text-sm text-fg-muted">No events</li>
          ) : null}
        </ul>
      </Card>
      {planOpen ? <ChangePlanDialog ws={ws} open onOpenChange={setPlanOpen} /> : null}
      {limitsOpen ? (
        <LimitsDialog
          ws={ws}
          onClose={() => {
            setLimitsOpen(false);
          }}
        />
      ) : null}
      {statusOpen ? <StatusDialog ws={ws} open onOpenChange={setStatusOpen} /> : null}
    </div>
  );
}

function UsageTile({
  icon: Icon,
  label,
  used,
  limit,
  note,
}: {
  icon: LucideIcon;
  label: string;
  used: number;
  limit: unknown;
  note?: string;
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
    <div className="rounded-2xl border border-border bg-surface-raised p-5 shadow-[var(--shadow-soft)]">
      <div className="flex items-center gap-2 text-sm font-medium text-fg-muted">
        <Icon className="size-4 text-brand-600" aria-hidden /> {label}
      </div>
      <div className="mt-2 flex items-baseline gap-1">
        <span className="text-3xl font-bold tracking-tight tabular-nums">
          {used.toLocaleString()}
        </span>
        <span className="text-sm text-fg-muted">
          / {limit === null ? 'Unlimited' : max === null ? '—' : max.toLocaleString()}
        </span>
      </div>
      {max !== null ? (
        <div
          className="mt-3 h-2 overflow-hidden rounded-full bg-surface-muted"
          role="progressbar"
          aria-label={`${label} used`}
          aria-valuemin={0}
          aria-valuemax={max}
          aria-valuenow={used}
        >
          <div
            className={cn('h-full rounded-full transition-all', tone)}
            style={{ width: `${String(pct)}%` }}
          />
        </div>
      ) : null}
      {note ? <p className="mt-2 text-xs text-fg-muted">{note}</p> : null}
    </div>
  );
}

/** An entitlement value as a limit: a number, null for unlimited, undefined if not set. */
function limitOf(v: unknown): number | null | undefined {
  if (typeof v === 'number') return v;
  return v === null ? null : undefined;
}

const GB = 1024 ** 3;

const LIMIT_FIELDS: {
  key: string;
  label: string;
  unit?: string;
  toInput: (v: number) => string;
  fromInput: (v: number) => number;
  format: (v: number) => string;
}[] = [
  {
    key: 'storageBytes',
    label: 'File storage',
    unit: 'GB',
    toInput: (v) => String(Math.round((v / GB) * 100) / 100),
    fromInput: (v) => Math.round(v * GB),
    format: (v) => formatBytes(v),
  },
  ...[
    ['maxMembers', 'Seats (members + pending invites)'],
    ['maxProjects', 'Projects'],
    ['maxActiveTasks', 'Active tasks'],
    ['aiRequestsPerMonth', 'AI requests / month'],
  ].map(([key = '', label = '']) => ({
    key,
    label,
    toInput: (v: number) => String(v),
    fromInput: (v: number) => Math.round(v),
    format: (v: number) => v.toLocaleString(),
  })),
];

type LimitMode = 'plan' | 'custom' | 'unlimited';

/**
 * Per-workspace limits that replace the plan's. "Plan default" removes the
 * override. Lowering a limit never deletes data; it only blocks new items.
 */
function LimitsDialog({ ws, onClose }: { ws: AdminWorkspaceDetail; onClose: () => void }) {
  const qc = useQueryClient();
  const plans = useQuery({
    queryKey: adminKeys.plans,
    queryFn: () => api<{ code: string; entitlements: Record<string, unknown> }[]>('/admin/plans'),
  });
  const planEnt = plans.data?.find((p) => p.code === ws.subscription.planCode)?.entitlements ?? {};
  const overrides = ws.subscription.overrides;
  const [rows, setRows] = useState(() =>
    Object.fromEntries(
      LIMIT_FIELDS.map((f) => {
        const has = Object.hasOwn(overrides, f.key);
        const v = overrides[f.key];
        const mode: LimitMode = !has ? 'plan' : v === null ? 'unlimited' : 'custom';
        return [f.key, { mode, value: typeof v === 'number' ? f.toInput(v) : '' }];
      }),
    ),
  );
  const [reason, setReason] = useState('');
  const [error, setError] = useState<string | null>(null);

  const save = useMutation({
    mutationFn: (body: { overrides: Record<string, unknown>; reason: string }) =>
      api<AdminWorkspaceDetail>(`/admin/workspaces/${ws.id}/overrides`, {
        method: 'POST',
        body,
      }),
    meta: { silentError: true },
    onSuccess: (data) => {
      qc.setQueryData(adminKeys.workspace(ws.id), data);
      void qc.invalidateQueries({ queryKey: ['admin'] });
      toast.success(`Limits updated for ${ws.name}`);
      onClose();
    },
    onError: (err) => {
      setError(errorMessage(err));
    },
  });

  const submit = () => {
    const next: Record<string, unknown> = Object.fromEntries(
      Object.entries(overrides).filter(([k]) => !LIMIT_FIELDS.some((f) => f.key === k)),
    );
    for (const f of LIMIT_FIELDS) {
      const row = rows[f.key];
      if (!row || row.mode === 'plan') continue;
      if (row.mode === 'unlimited') {
        next[f.key] = null;
        continue;
      }
      const n = Number(row.value);
      if (row.value.trim() === '' || !Number.isFinite(n) || n < 0) {
        setError(`Enter a number of 0 or more for ${f.label}.`);
        return;
      }
      next[f.key] = f.fromInput(n);
    }
    if (reason.trim().length < 3) {
      setError('Give a reason (it is kept in the audit log).');
      return;
    }
    setError(null);
    save.mutate({ overrides: next, reason: reason.trim() });
  };

  return (
    <Dialog
      open
      onOpenChange={(o) => {
        if (!o) onClose();
      }}
      title={`Custom limits for ${ws.name}`}
      description="Override the plan for this workspace only. Lowering a limit never deletes anything; it only blocks new items above it."
      className="max-w-2xl"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button loading={save.isPending} onClick={submit}>
            Save limits
          </Button>
        </>
      }
    >
      <div className="space-y-3">
        {LIMIT_FIELDS.map((f) => {
          const row = rows[f.key] ?? { mode: 'plan' as LimitMode, value: '' };
          const planValue = planEnt[f.key];
          const planText =
            planValue === null
              ? 'Unlimited'
              : typeof planValue === 'number'
                ? f.format(planValue)
                : '—';
          const set = (patch: Partial<typeof row>) => {
            setRows((r) => ({ ...r, [f.key]: { ...row, ...patch } }));
          };
          return (
            <div
              key={f.key}
              className="grid items-center gap-2 rounded-xl border border-border p-3 sm:grid-cols-[1fr_11rem_9rem]"
            >
              <div>
                <p className="text-sm font-medium">{f.label}</p>
                <p className="text-xs text-fg-muted">Plan default: {planText}</p>
              </div>
              <Select
                label={`${f.label} limit`}
                size="sm"
                value={row.mode}
                onChange={(v) => {
                  set({ mode: v as LimitMode });
                }}
                options={[
                  { value: 'plan', label: 'Plan default' },
                  { value: 'custom', label: 'Custom' },
                  { value: 'unlimited', label: 'Unlimited' },
                ]}
              />
              {row.mode === 'custom' ? (
                <div className="relative">
                  <Input
                    aria-label={`${f.label} custom limit`}
                    type="number"
                    min={0}
                    step={f.unit ? 0.5 : 1}
                    className="h-8 pr-10"
                    value={row.value}
                    onChange={(e) => {
                      set({ value: e.target.value });
                    }}
                  />
                  {f.unit ? (
                    <span className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-xs text-fg-muted">
                      {f.unit}
                    </span>
                  ) : null}
                </div>
              ) : (
                <span className="text-sm text-fg-muted">
                  {row.mode === 'unlimited' ? 'No limit' : planText}
                </span>
              )}
            </div>
          );
        })}
        <Field label="Reason" hint="Kept in the audit log.">
          {(p) => (
            <Textarea
              {...p}
              rows={2}
              placeholder="e.g. Agreed 50 GB for the annual contract"
              value={reason}
              onChange={(e) => {
                setReason(e.target.value);
              }}
            />
          )}
        </Field>
        {error ? (
          <p role="alert" className="rounded-lg bg-danger/10 p-2.5 text-sm text-danger">
            {error}
          </p>
        ) : null}
      </div>
    </Dialog>
  );
}

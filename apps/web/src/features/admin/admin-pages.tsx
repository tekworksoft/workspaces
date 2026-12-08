import { PLAN_CODES } from '@taskforge/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowLeft,
  Bot,
  Building2,
  CalendarDays,
  CheckSquare,
  Clock,
  CreditCard,
  FolderKanban,
  LayoutDashboard,
  ScrollText,
  Search,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Users,
  type LucideIcon,
} from 'lucide-react';
import { useState } from 'react';
import { Link, useParams } from 'react-router';
import { toast } from 'sonner';
import { BarList, ChartCard, StatTile, TrendChart } from '@/components/charts';
import { WorkspaceBadge } from '@/components/brand';
import { DataTable } from '@/components/data-table';
import { Button } from '@/components/ui/button';
import { DatePicker } from '@/components/ui/date-picker';
import { todayIso } from '@/lib/dates';
import { Dialog } from '@/components/ui/dialog';
import { Field, Input, NativeSelect, Textarea } from '@/components/ui/input';
import { Avatar, Badge, Card, ErrorState } from '@/components/ui/misc';
import { PageLoader } from '@/components/ui/spinner';
import { api, errorMessage } from '@/lib/api';
import { useDebounced } from '@/lib/hooks';
import { roleLabel } from '@/lib/labels';
import { formatBytes, planName } from '@/lib/plans';
import { cn, formatDate, timeAgo } from '@/lib/utils';
import { useAuth } from '../auth/auth-context';
import {
  adminKeys,
  type AdminAuditEntry,
  type AdminOverview,
  type AdminUserRow,
  type AdminWorkspaceDetail,
  type AdminWorkspaceRow,
} from './hooks';
import { AdminHeader, AuditDetails, eventKind, EventPill, PlanBadge, StatusDot } from './admin-ui';

/** Admin lists load this many matching rows; the table sorts and pages them. */
const PAGE = 200;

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

/** Server-side search box used by the admin lists (they span every workspace). */
function ServerSearch({
  value,
  onChange,
  placeholder,
}: {
  value: string;
  onChange: (v: string) => void;
  placeholder: string;
}) {
  return (
    <div className="relative w-full max-w-sm">
      <Search
        className="pointer-events-none absolute top-2.5 left-2.5 size-4 text-fg-muted"
        aria-hidden
      />
      <Input
        aria-label={placeholder}
        className="pl-8"
        placeholder={placeholder}
        value={value}
        onChange={(e) => {
          onChange(e.target.value);
        }}
      />
    </div>
  );
}

function TotalNote({ shown, total }: { shown: number; total: number }) {
  if (total <= shown) return null;
  return (
    <span className="text-xs text-fg-muted">
      Showing the newest {shown} of {total.toLocaleString()}. Search to narrow down.
    </span>
  );
}

export function AdminWorkspacesPage() {
  const [search, setSearch] = useState('');
  const term = useDebounced(search.trim(), 300);
  const q = useQuery({
    queryKey: adminKeys.workspaces(term, 0),
    placeholderData: (prev) => prev,
    queryFn: () =>
      api<{ total: number; items: AdminWorkspaceRow[] }>(
        `/admin/workspaces?${new URLSearchParams({ search: term, limit: String(PAGE), offset: '0' }).toString()}`,
      ),
  });
  return (
    <div className="mx-auto max-w-7xl p-6 lg:p-8">
      <AdminHeader
        icon={Building2}
        title="Workspaces"
        subtitle="Every workspace on the platform. Open one to change its plan or suspend it."
      />
      {q.data ? <PlanSummary items={q.data.items} total={q.data.total} /> : null}
      {q.error ? <ErrorState error={errorMessage(q.error)} /> : null}
      {q.data ? (
        <DataTable
          caption="Workspaces"
          data={q.data.items}
          getRowId={(w) => w.id}
          searchable={false}
          toolbar={
            <>
              <ServerSearch
                value={search}
                onChange={setSearch}
                placeholder="Search by name, URL or owner email"
              />
              <TotalNote shown={q.data.items.length} total={q.data.total} />
            </>
          }
          initialSorting={[{ id: 'created', desc: true }]}
          initialHidden={{ pending: false }}
          empty="No workspaces match."
          columns={[
            {
              id: 'name',
              header: 'Workspace',
              accessorKey: 'name',
              enableHiding: false,
              meta: { label: 'Workspace' },
              cell: ({ row }) => (
                <Link
                  to={`/admin/workspaces/${row.original.id}`}
                  className="group flex items-center gap-3"
                >
                  <WorkspaceBadge name={row.original.name} size="sm" />
                  <span className="min-w-0">
                    <span className="block truncate font-semibold group-hover:text-brand-700 dark:group-hover:text-brand-100">
                      {row.original.name}
                    </span>
                    <span className="block truncate text-xs text-fg-muted">
                      /{row.original.slug}
                    </span>
                  </span>
                </Link>
              ),
            },
            {
              id: 'owner',
              header: 'Owner',
              accessorFn: (w) => `${w.ownerName} ${w.ownerEmail}`,
              meta: { label: 'Owner' },
              cell: ({ row }) => (
                <span className="flex items-center gap-2.5">
                  <Avatar name={row.original.ownerName} size={28} />
                  <span className="min-w-0">
                    <span className="block truncate font-medium">{row.original.ownerName}</span>
                    <span className="block truncate text-xs text-fg-muted">
                      {row.original.ownerEmail}
                    </span>
                  </span>
                </span>
              ),
            },
            {
              id: 'plan',
              header: 'Plan',
              accessorKey: 'planCode',
              meta: { label: 'Plan' },
              cell: ({ row }) => <PlanBadge code={row.original.planCode} />,
            },
            {
              id: 'status',
              header: 'Status',
              accessorKey: 'status',
              meta: { label: 'Status' },
              cell: ({ row }) => <StatusDot status={row.original.status} />,
            },
            {
              id: 'members',
              header: 'Members',
              accessorKey: 'members',
              meta: { label: 'Members', align: 'right' },
              cell: ({ row }) => <CountChip icon={Users} value={row.original.members} />,
            },
            {
              id: 'pending',
              header: 'Pending invites',
              accessorKey: 'pendingInvitations',
              meta: { label: 'Pending invitations', align: 'right' },
            },
            {
              id: 'projects',
              header: 'Projects',
              accessorKey: 'projects',
              meta: { label: 'Projects', align: 'right' },
              cell: ({ row }) => <CountChip icon={FolderKanban} value={row.original.projects} />,
            },
            {
              id: 'tasks',
              header: 'Tasks',
              accessorKey: 'tasks',
              meta: { label: 'Tasks', align: 'right' },
              cell: ({ row }) => <CountChip icon={CheckSquare} value={row.original.tasks} />,
            },
            {
              id: 'ai',
              header: 'AI this month',
              accessorKey: 'aiUsed',
              meta: { label: 'AI requests this month', align: 'right' },
              cell: ({ row }) => <CountChip icon={Sparkles} value={row.original.aiUsed} />,
            },
            {
              id: 'created',
              header: 'Created',
              accessorKey: 'createdAt',
              meta: { label: 'Created', className: 'whitespace-nowrap text-fg-muted' },
              cell: ({ row }) => formatDate(row.original.createdAt),
            },
          ]}
        />
      ) : (
        <PageLoader />
      )}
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
      {statusOpen ? <StatusDialog ws={ws} open onOpenChange={setStatusOpen} /> : null}
    </div>
  );
}

export function AdminUsersPage() {
  const { user } = useAuth();
  const qc = useQueryClient();
  const [search, setSearch] = useState('');
  const term = useDebounced(search.trim(), 300);
  const q = useQuery({
    queryKey: adminKeys.users(term, 0),
    placeholderData: (prev) => prev,
    queryFn: () =>
      api<{ total: number; items: AdminUserRow[] }>(
        `/admin/users?${new URLSearchParams({ search: term, limit: String(PAGE), offset: '0' }).toString()}`,
      ),
  });
  const toggle = useMutation({
    mutationFn: (v: { id: string; admin: boolean }) =>
      api<unknown>(`/admin/users/${v.id}/platform-admin`, {
        method: 'POST',
        body: { admin: v.admin },
      }),
    onSuccess: (_r, v) => {
      void qc.invalidateQueries({ queryKey: ['admin', 'users'] });
      toast.success(v.admin ? 'Granted Super Admin access' : 'Removed Super Admin access');
    },
  });
  return (
    <div className="mx-auto max-w-6xl p-6 lg:p-8">
      <AdminHeader
        icon={Users}
        title="Users"
        subtitle="Everyone with an account. Super Admins can see and manage every workspace."
      />
      {q.error ? <ErrorState error={errorMessage(q.error)} /> : null}
      {q.data ? (
        <DataTable
          caption="Users"
          data={q.data.items}
          getRowId={(u) => u.id}
          searchable={false}
          toolbar={
            <>
              <ServerSearch
                value={search}
                onChange={setSearch}
                placeholder="Search by name or email"
              />
              <TotalNote shown={q.data.items.length} total={q.data.total} />
            </>
          }
          initialSorting={[{ id: 'joined', desc: true }]}
          columns={[
            {
              id: 'user',
              header: 'User',
              accessorFn: (u) => `${u.displayName} ${u.email}`,
              enableHiding: false,
              meta: { label: 'User' },
              cell: ({ row }) => (
                <span className="flex items-center gap-3">
                  <Avatar name={row.original.displayName} size={36} />
                  <span className="min-w-0">
                    <span className="block truncate font-medium">{row.original.displayName}</span>
                    <span className="block truncate text-xs text-fg-muted">
                      {row.original.email}
                    </span>
                  </span>
                </span>
              ),
            },
            {
              id: 'workspaces',
              header: 'Workspaces',
              accessorKey: 'workspaces',
              meta: { label: 'Workspaces', align: 'right' },
              cell: ({ row }) => <CountChip icon={Building2} value={row.original.workspaces} />,
            },
            {
              id: 'owns',
              header: 'Owns',
              accessorKey: 'ownedWorkspaces',
              meta: { label: 'Owned workspaces', align: 'right' },
            },
            {
              id: 'joined',
              header: 'Joined',
              accessorKey: 'createdAt',
              meta: { label: 'Joined', className: 'whitespace-nowrap text-fg-muted' },
              cell: ({ row }) => formatDate(row.original.createdAt),
            },
            {
              id: 'admin',
              header: 'Super Admin',
              accessorFn: (u) => (u.isPlatformAdmin ? 1 : 0),
              sortDescFirst: true,
              meta: { label: 'Super Admin' },
              cell: ({ row }) => {
                const u = row.original;
                return u.isPlatformAdmin ? (
                  <span className="inline-flex items-center gap-2">
                    <span className="inline-flex items-center gap-1 rounded-full bg-gradient-to-r from-brand-600 to-accent-600 px-2.5 py-0.5 text-xs font-semibold text-white shadow-sm">
                      <ShieldCheck className="size-3" aria-hidden /> Super Admin
                    </span>
                    {u.id !== user?.id ? (
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => {
                          if (window.confirm(`Remove Super Admin access from ${u.email}?`))
                            toggle.mutate({ id: u.id, admin: false });
                        }}
                      >
                        Remove
                      </Button>
                    ) : (
                      <span className="text-xs text-fg-muted">(you)</span>
                    )}
                  </span>
                ) : (
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => {
                      if (
                        window.confirm(
                          `Give ${u.email} full Super Admin access to every workspace?`,
                        )
                      )
                        toggle.mutate({ id: u.id, admin: true });
                    }}
                  >
                    Make admin
                  </Button>
                );
              },
            },
          ]}
        />
      ) : (
        <PageLoader />
      )}
    </div>
  );
}

export function AdminAuditPage() {
  const q = useQuery({
    queryKey: adminKeys.audit,
    queryFn: () => api<AdminAuditEntry[]>('/admin/audit?limit=500'),
  });
  if (q.isPending) return <PageLoader />;
  if (q.error)
    return (
      <div className="p-6">
        <ErrorState error={errorMessage(q.error)} />
      </div>
    );
  return (
    <div className="mx-auto max-w-7xl p-6 lg:p-8">
      <AdminHeader
        icon={ScrollText}
        title="Audit log"
        subtitle="Security-relevant events, newest first. Entries are hash-chained and cannot be edited."
      />
      <AuditSummary entries={q.data} />
      <DataTable
        caption="Audit log"
        data={q.data}
        getRowId={(a) => String(a.id)}
        searchPlaceholder="Filter events, people or workspaces…"
        initialSorting={[{ id: 'when', desc: true }]}
        pageSize={50}
        empty="No events yet."
        columns={[
          {
            id: 'when',
            header: 'When',
            accessorKey: 'createdAt',
            meta: { label: 'When', className: 'whitespace-nowrap text-fg-muted' },
            cell: ({ row }) => (
              <span title={new Date(row.original.createdAt).toLocaleString()}>
                <span className="block font-medium text-fg">{timeAgo(row.original.createdAt)}</span>
                <span className="block text-xs">
                  {new Date(row.original.createdAt).toLocaleTimeString(undefined, {
                    hour: '2-digit',
                    minute: '2-digit',
                  })}
                </span>
              </span>
            ),
          },
          {
            id: 'action',
            header: 'Action',
            accessorFn: (a) => eventKind(a.action).label,
            meta: { label: 'Action' },
            cell: ({ row }) => <EventPill action={row.original.action} />,
          },
          {
            id: 'actor',
            header: 'Who',
            accessorFn: (a) => a.actor ?? 'system',
            meta: { label: 'Who' },
            cell: ({ row }) => (
              <span className="flex items-center gap-2">
                <Avatar name={row.original.actor ?? 'System'} size={26} />
                <span className="max-w-48 truncate">{row.original.actor ?? 'System'}</span>
              </span>
            ),
          },
          {
            id: 'workspace',
            header: 'Workspace',
            accessorFn: (a) => a.workspace ?? '—',
            meta: { label: 'Workspace' },
            cell: ({ row }) =>
              row.original.workspace ? (
                <span className="flex items-center gap-2">
                  <WorkspaceBadge
                    name={row.original.workspace}
                    size="sm"
                    className="size-6 rounded-md text-[11px]"
                  />
                  <span className="max-w-40 truncate">{row.original.workspace}</span>
                </span>
              ) : (
                <span className="text-xs text-fg-muted">Platform</span>
              ),
          },
          {
            id: 'details',
            header: 'Details',
            enableSorting: false,
            accessorFn: (a) => JSON.stringify(a.metadata),
            meta: { label: 'Details' },
            cell: ({ row }) => <AuditDetails metadata={row.original.metadata} />,
          },
        ]}
      />
    </div>
  );
}

function CountChip({ icon: Icon, value }: { icon: LucideIcon; value: number }) {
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

/** Small summary row above the workspaces table: how many on each plan. */
function PlanSummary({ items, total }: { items: AdminWorkspaceRow[]; total: number }) {
  const suspended = items.filter((w) => w.status === 'suspended').length;
  return (
    <div className="mb-4 flex flex-wrap items-center gap-2 text-sm">
      <span className="rounded-full bg-surface-raised px-3 py-1 font-semibold shadow-[var(--shadow-soft)] ring-1 ring-border">
        {total.toLocaleString()} {total === 1 ? 'workspace' : 'workspaces'}
      </span>
      {PLAN_CODES.map((code) => {
        const n = items.filter((w) => w.planCode === code).length;
        return n > 0 ? (
          <span key={code} className="inline-flex items-center gap-1.5">
            <PlanBadge code={code} />
            <span className="text-xs text-fg-muted tabular-nums">{n}</span>
          </span>
        ) : null;
      })}
      {suspended > 0 ? (
        <span className="rounded-full bg-danger/10 px-2.5 py-0.5 text-xs font-medium text-danger">
          {suspended} suspended
        </span>
      ) : null}
    </div>
  );
}

/** Counts of the loaded events: today, this week, and changes made by Super Admins. */
function AuditSummary({ entries }: { entries: AdminAuditEntry[] }) {
  const [now] = useState(() => Date.now());
  const day = 86_400_000;
  const today = entries.filter((e) => now - new Date(e.createdAt).getTime() < day).length;
  const week = entries.filter((e) => now - new Date(e.createdAt).getTime() < 7 * day).length;
  const admin = entries.filter((e) => e.action.startsWith('admin.')).length;
  const members = entries.filter((e) => e.action.startsWith('member.')).length;
  return (
    <div className="mb-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
      <StatTile icon={<Clock />} label="Last 24 hours" value={today} />
      <StatTile icon={<CalendarDays />} accent="sky" label="Last 7 days" value={week} />
      <StatTile
        icon={<ShieldCheck />}
        accent="amber"
        label="Super Admin changes"
        value={admin}
        hint="Plans, limits and AI providers"
      />
      <StatTile
        icon={<Users />}
        accent="emerald"
        label="Membership events"
        value={members}
        hint="Invites, joins, role changes"
      />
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

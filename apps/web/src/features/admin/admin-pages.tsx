import { PLAN_CODES } from '@taskforge/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowLeft,
  Bot,
  Building2,
  CheckSquare,
  FolderKanban,
  Search,
  ShieldCheck,
  Users,
} from 'lucide-react';
import { useState } from 'react';
import { Link, useParams } from 'react-router';
import { toast } from 'sonner';
import { BarList, ChartCard, StatTile, TrendChart } from '@/components/charts';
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
import { formatDate, timeAgo } from '@/lib/utils';
import { useAuth } from '../auth/auth-context';
import {
  adminKeys,
  type AdminAuditEntry,
  type AdminOverview,
  type AdminUserRow,
  type AdminWorkspaceDetail,
  type AdminWorkspaceRow,
} from './hooks';

/** Admin lists load this many matching rows; the table sorts and pages them. */
const PAGE = 200;

function PageHeader({ title, subtitle }: { title: string; subtitle?: string }) {
  return (
    <div className="mb-5">
      <h1 className="text-2xl font-semibold">{title}</h1>
      {subtitle ? <p className="text-sm text-fg-muted">{subtitle}</p> : null}
    </div>
  );
}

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
      <PageHeader
        title="Platform overview"
        subtitle="Everything across all workspaces on this installation."
      />
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <StatTile
          icon={<Building2 />}
          label="Workspaces"
          value={o.workspaces}
          hint={`${o.newWorkspaces30d} new in 30 days · ${o.suspendedWorkspaces} suspended`}
        />
        <StatTile
          icon={<Users />}
          label="Users"
          value={o.users}
          hint={`${o.newUsers30d} new in 30 days`}
        />
        <StatTile
          icon={<CheckSquare />}
          label="Tasks"
          value={o.tasks}
          hint={`${o.projects.toLocaleString()} projects`}
        />
        <StatTile
          icon={<Bot />}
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
    <div className="mx-auto max-w-7xl p-6">
      <PageHeader
        title="Workspaces"
        subtitle="Every workspace on the platform. Open one to change its plan or suspend it."
      />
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
                <Link to={`/admin/workspaces/${row.original.id}`} className="group block">
                  <span className="font-medium group-hover:text-brand-700 group-hover:underline">
                    {row.original.name}
                  </span>
                  <span className="block text-xs text-fg-muted">/{row.original.slug}</span>
                </Link>
              ),
            },
            {
              id: 'owner',
              header: 'Owner',
              accessorFn: (w) => `${w.ownerName} ${w.ownerEmail}`,
              meta: { label: 'Owner' },
              cell: ({ row }) => (
                <span>
                  <span className="block">{row.original.ownerName}</span>
                  <span className="block text-xs text-fg-muted">{row.original.ownerEmail}</span>
                </span>
              ),
            },
            {
              id: 'plan',
              header: 'Plan',
              accessorKey: 'planCode',
              meta: { label: 'Plan' },
              cell: ({ row }) => (
                <span className="flex flex-wrap gap-1">
                  <Badge>{planName(row.original.planCode)}</Badge>
                  {row.original.status === 'suspended' ? (
                    <Badge className="border-danger/40 text-danger">Suspended</Badge>
                  ) : null}
                </span>
              ),
            },
            {
              id: 'members',
              header: 'Members',
              accessorKey: 'members',
              meta: { label: 'Members', align: 'right' },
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
            },
            {
              id: 'tasks',
              header: 'Tasks',
              accessorKey: 'tasks',
              meta: { label: 'Tasks', align: 'right' },
            },
            {
              id: 'ai',
              header: 'AI this month',
              accessorKey: 'aiUsed',
              meta: { label: 'AI requests this month', align: 'right' },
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
  const limit = (k: string) => {
    const v = ws.entitlements[k];
    return v === null ? '∞' : typeof v === 'number' ? v.toLocaleString() : '—';
  };
  return (
    <div className="mx-auto max-w-6xl space-y-5 p-6">
      <Link
        to="/admin/workspaces"
        className="flex items-center gap-1 text-sm text-fg-muted hover:text-fg"
      >
        <ArrowLeft className="size-4" aria-hidden /> All workspaces
      </Link>
      <div className="flex flex-wrap items-start gap-3">
        <div className="flex-1">
          <h1 className="flex items-center gap-2 text-2xl font-semibold">
            {ws.name}
            <Badge>{planName(ws.subscription.planCode)}</Badge>
            {ws.status === 'suspended' ? (
              <Badge className="border-danger/40 text-danger">Suspended</Badge>
            ) : null}
          </h1>
          <p className="text-sm text-fg-muted">
            /{ws.slug} · owner {ws.owner.name} ({ws.owner.email}) · created{' '}
            {formatDate(ws.createdAt)}
          </p>
        </div>
        <Button
          onClick={() => {
            setPlanOpen(true);
          }}
        >
          Change plan
        </Button>
        <Button
          variant={ws.status === 'active' ? 'danger' : 'secondary'}
          onClick={() => {
            setStatusOpen(true);
          }}
        >
          {ws.status === 'active' ? 'Suspend' : 'Reactivate'}
        </Button>
      </div>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <StatTile label="Seats used" value={`${ws.seats} / ${limit('maxMembers')}`} />
        <StatTile label="Projects" value={`${ws.usage.projects} / ${limit('maxProjects')}`} />
        <StatTile
          label="Tasks"
          value={ws.usage.tasks}
          hint={`Active-task limit ${limit('maxActiveTasks')}`}
        />
        <StatTile
          label="AI requests this month"
          value={`${ws.usage.aiRequests} / ${limit('aiRequestsPerMonth')}`}
        />
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <Card className="p-0">
          <h2 className="border-b border-border px-4 py-3 text-sm font-semibold">
            Members ({ws.members.length})
          </h2>
          <ul className="max-h-80 overflow-y-auto">
            {ws.members.map((m) => (
              <li
                key={m.userId}
                className="flex items-center gap-2 border-b border-border px-4 py-2 text-sm last:border-0"
              >
                <span className="min-w-0 flex-1">
                  <span className="block truncate">{m.name}</span>
                  <span className="block truncate text-xs text-fg-muted">{m.email}</span>
                </span>
                <Badge>{roleLabel(m.role)}</Badge>
              </li>
            ))}
          </ul>
        </Card>
        <Card className="p-0">
          <h2 className="border-b border-border px-4 py-3 text-sm font-semibold">
            Projects ({ws.projects.length})
          </h2>
          <ul className="max-h-80 overflow-y-auto">
            {ws.projects.map((p) => (
              <li
                key={p.id}
                className="flex items-center gap-2 border-b border-border px-4 py-2 text-sm last:border-0"
              >
                <FolderKanban className="size-4 text-fg-muted" aria-hidden />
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
        <h2 className="mb-2 text-sm font-semibold">Subscription</h2>
        <dl className="grid gap-2 text-sm sm:grid-cols-4">
          <div>
            <dt className="text-xs text-fg-muted">Status</dt>
            <dd>{ws.subscription.status}</dd>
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
      <Card className="p-0">
        <h2 className="border-b border-border px-4 py-3 text-sm font-semibold">
          Recent security events
        </h2>
        <ul>
          {ws.audit.map((a, i) => (
            <li
              key={i}
              className="flex gap-3 border-b border-border px-4 py-2 text-sm last:border-0"
            >
              <span className="w-40 shrink-0 font-mono text-xs">{a.action}</span>
              <span className="min-w-0 flex-1 truncate text-xs text-fg-muted">
                {typeof a.metadata.reason === 'string' ? a.metadata.reason : ''}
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
    <div className="mx-auto max-w-6xl p-6">
      <PageHeader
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
                  <Avatar name={row.original.displayName} size={32} />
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
                    <Badge className="border-brand-300 text-brand-700 dark:text-brand-100">
                      <ShieldCheck className="size-3" aria-hidden /> Admin
                    </Badge>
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
    <div className="mx-auto max-w-6xl p-6">
      <PageHeader
        title="Audit log"
        subtitle="Security-relevant events, newest first. Entries are hash-chained and cannot be edited."
      />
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
                {timeAgo(row.original.createdAt)}
              </span>
            ),
          },
          {
            id: 'action',
            header: 'Action',
            accessorKey: 'action',
            meta: { label: 'Action' },
            cell: ({ row }) => (
              <code className="rounded bg-surface-muted px-1.5 py-0.5 text-xs">
                {row.original.action}
              </code>
            ),
          },
          {
            id: 'actor',
            header: 'Who',
            accessorFn: (a) => a.actor ?? 'system',
            meta: { label: 'Who' },
          },
          {
            id: 'workspace',
            header: 'Workspace',
            accessorFn: (a) => a.workspace ?? '—',
            meta: { label: 'Workspace' },
          },
          {
            id: 'details',
            header: 'Details',
            enableSorting: false,
            accessorFn: (a) =>
              typeof a.metadata.reason === 'string'
                ? a.metadata.reason
                : JSON.stringify(a.metadata),
            meta: { label: 'Details', className: 'max-w-xs text-xs break-words text-fg-muted' },
            cell: ({ getValue }) => String(getValue()).slice(0, 160),
          },
        ]}
      />
    </div>
  );
}

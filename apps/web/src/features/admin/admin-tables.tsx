import {
  ADMIN_AUDIT_SORTS,
  ADMIN_USER_SORTS,
  ADMIN_WORKSPACE_SORTS,
  PLAN_CODES,
} from '@taskforge/shared';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { ColumnDef } from '@tanstack/react-table';
import {
  Building2,
  CalendarDays,
  CheckSquare,
  Clock,
  FileStack,
  FolderKanban,
  HardDrive,
  ScrollText,
  ShieldCheck,
  Sparkles,
  TriangleAlert,
  Users,
} from 'lucide-react';
import { Link } from 'react-router';
import { toast } from 'sonner';
import { WorkspaceBadge } from '@/components/brand';
import { StatTile } from '@/components/charts';
import { ServerDataTable } from '@/components/server-data-table';
import { Button } from '@/components/ui/button';
import { Avatar, Card, ErrorState } from '@/components/ui/misc';
import { confirmAction } from '@/lib/confirm';
import { api, errorMessage } from '@/lib/api';
import { formatBytes, planName } from '@/lib/plans';
import { tableQueryString, useTableParams } from '@/lib/table-params';
import { formatDate, timeAgo } from '@/lib/utils';
import { useAuth } from '../auth/auth-context';
import {
  AdminHeader,
  AuditDetails,
  CountChip,
  EventPill,
  PlanBadge,
  StatusDot,
  StorageMeter,
} from './admin-ui';
import {
  adminKeys,
  type AdminAuditEntry,
  type AdminStorageSummary,
  type AdminUserRow,
  type AdminWorkspaceRow,
  type Paged,
} from './hooks';

const PLAN_FACET = {
  key: 'plan',
  label: 'Plan',
  options: PLAN_CODES.map((code) => ({ value: code, label: planName(code) })),
};

export function AdminWorkspacesPage() {
  const [params, update] = useTableParams({
    sorts: ADMIN_WORKSPACE_SORTS,
    defaultSort: 'created',
    filterKeys: ['plan', 'status'],
  });
  const qs = tableQueryString(params);
  const q = useQuery({
    queryKey: adminKeys.workspaces(qs),
    placeholderData: keepPreviousData,
    queryFn: () => api<Paged<AdminWorkspaceRow>>(`/admin/workspaces?${qs}`),
  });
  const columns: ColumnDef<AdminWorkspaceRow>[] = [
    {
      id: 'name',
      header: 'Workspace',
      enableHiding: false,
      meta: { label: 'Workspace' },
      cell: ({ row }) => (
        <Link to={`/admin/workspaces/${row.original.id}`} className="group flex items-center gap-3">
          <WorkspaceBadge name={row.original.name} size="sm" />
          <span className="min-w-0">
            <span className="block truncate font-semibold group-hover:text-brand-700 dark:group-hover:text-brand-100">
              {row.original.name}
            </span>
            <span className="block truncate text-xs text-fg-muted">/{row.original.slug}</span>
          </span>
        </Link>
      ),
    },
    {
      id: 'owner',
      header: 'Owner',
      meta: { label: 'Owner' },
      cell: ({ row }) => (
        <span className="flex items-center gap-2.5">
          <Avatar name={row.original.ownerName} size={28} />
          <span className="min-w-0">
            <span className="block max-w-44 truncate font-medium">{row.original.ownerName}</span>
            <span className="block max-w-44 truncate text-xs text-fg-muted">
              {row.original.ownerEmail}
            </span>
          </span>
        </span>
      ),
    },
    {
      id: 'plan',
      header: 'Plan',
      meta: { label: 'Plan' },
      cell: ({ row }) => (
        <span className="flex items-center gap-1.5">
          <PlanBadge code={row.original.planCode} />
          {row.original.hasOverrides ? (
            <span
              title="Has custom limits"
              className="rounded-md bg-amber-500/10 px-1.5 text-[11px] font-semibold text-amber-700 dark:text-amber-300"
            >
              Custom
            </span>
          ) : null}
        </span>
      ),
    },
    {
      id: 'status',
      header: 'Status',
      meta: { label: 'Status' },
      cell: ({ row }) => <StatusDot status={row.original.status} />,
    },
    {
      id: 'members',
      header: 'Members',
      sortDescFirst: true,
      meta: { label: 'Members', align: 'right' },
      cell: ({ row }) => <CountChip icon={Users} value={row.original.members} />,
    },
    {
      id: 'projects',
      header: 'Projects',
      sortDescFirst: true,
      meta: { label: 'Projects', align: 'right' },
      cell: ({ row }) => <CountChip icon={FolderKanban} value={row.original.projects} />,
    },
    {
      id: 'tasks',
      header: 'Tasks',
      sortDescFirst: true,
      meta: { label: 'Tasks', align: 'right' },
      cell: ({ row }) => <CountChip icon={CheckSquare} value={row.original.tasks} />,
    },
    {
      id: 'ai',
      header: 'AI',
      sortDescFirst: true,
      meta: { label: 'AI requests this month', align: 'right' },
      cell: ({ row }) => <CountChip icon={Sparkles} value={row.original.aiUsed} />,
    },
    {
      id: 'storage',
      header: 'Storage',
      sortDescFirst: true,
      meta: { label: 'Storage', className: 'min-w-40' },
      cell: ({ row }) => (
        <StorageMeter used={row.original.storageBytes} limit={row.original.storageLimit} compact />
      ),
    },
    {
      id: 'created',
      header: 'Created',
      sortDescFirst: true,
      meta: { label: 'Created', className: 'whitespace-nowrap text-fg-muted' },
      cell: ({ row }) => formatDate(row.original.createdAt),
    },
  ];
  return (
    <div className="mx-auto max-w-7xl p-6 lg:p-8">
      <AdminHeader
        icon={Building2}
        title="Workspaces"
        subtitle="Every workspace on the platform. Open one to change its plan, limits or status."
      />
      {q.error ? <ErrorState error={errorMessage(q.error)} retry={() => void q.refetch()} /> : null}
      <ServerDataTable
        caption="Workspaces"
        columns={columns}
        data={q.data?.items ?? []}
        total={q.data?.total ?? 0}
        params={params}
        onChange={update}
        loading={q.isPending}
        fetching={q.isFetching && !q.isPending}
        getRowId={(w) => w.id}
        searchPlaceholder="Search name, URL or owner…"
        facets={[
          PLAN_FACET,
          {
            key: 'status',
            label: 'Status',
            options: [
              { value: 'active', label: 'Active' },
              { value: 'suspended', label: 'Suspended' },
            ],
          },
        ]}
        initialHidden={{ ai: false }}
        empty="No workspaces match these filters."
      />
    </div>
  );
}

export function AdminUsersPage() {
  const { user } = useAuth();
  const qc = useQueryClient();
  const [params, update] = useTableParams({
    sorts: ADMIN_USER_SORTS,
    defaultSort: 'joined',
    filterKeys: ['admin'],
  });
  const qs = tableQueryString(params);
  const q = useQuery({
    queryKey: adminKeys.users(qs),
    placeholderData: keepPreviousData,
    queryFn: () => api<Paged<AdminUserRow>>(`/admin/users?${qs}`),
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
  const columns: ColumnDef<AdminUserRow>[] = [
    {
      id: 'name',
      header: 'User',
      enableHiding: false,
      meta: { label: 'User' },
      cell: ({ row }) => (
        <span className="flex items-center gap-3">
          <Avatar name={row.original.displayName} size={36} />
          <span className="min-w-0">
            <span className="block truncate font-semibold">{row.original.displayName}</span>
            <span className="block truncate text-xs text-fg-muted">{row.original.email}</span>
          </span>
        </span>
      ),
    },
    {
      id: 'workspaces',
      header: 'Member of',
      sortDescFirst: true,
      meta: { label: 'Workspaces', align: 'right' },
      cell: ({ row }) => <CountChip icon={Building2} value={row.original.workspaces} />,
    },
    {
      id: 'owns',
      header: 'Owns',
      sortDescFirst: true,
      meta: { label: 'Owned workspaces', align: 'right' },
      cell: ({ row }) => <CountChip icon={ShieldCheck} value={row.original.ownedWorkspaces} />,
    },
    {
      id: 'joined',
      header: 'Joined',
      sortDescFirst: true,
      meta: { label: 'Joined', className: 'whitespace-nowrap text-fg-muted' },
      cell: ({ row }) => formatDate(row.original.createdAt),
    },
    {
      id: 'admin',
      header: 'Access',
      sortDescFirst: true,
      meta: { label: 'Super Admin access' },
      cell: ({ row }) => {
        const u = row.original;
        if (u.isPlatformAdmin)
          return (
            <span className="inline-flex items-center gap-2">
              <span className="inline-flex items-center gap-1 rounded-full bg-gradient-to-r from-brand-600 to-accent-600 px-2.5 py-0.5 text-xs font-semibold text-white shadow-sm">
                <ShieldCheck className="size-3" aria-hidden /> Super Admin
              </span>
              {u.id !== user?.id ? (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    void confirmAction({
                      title: 'Remove Super Admin access?',
                      description: `${u.email} will no longer see or manage other workspaces.`,
                      confirmLabel: 'Remove access',
                    }).then((ok) => {
                      if (ok) toggle.mutate({ id: u.id, admin: false });
                    });
                  }}
                >
                  Remove
                </Button>
              ) : (
                <span className="text-xs text-fg-muted">(you)</span>
              )}
            </span>
          );
        return (
          <span className="inline-flex items-center gap-2">
            <span className="text-xs text-fg-muted">User</span>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => {
                void confirmAction({
                  title: 'Give full Super Admin access?',
                  description: `${u.email} will be able to see and manage every workspace, plan and AI setting.`,
                  confirmLabel: 'Make Super Admin',
                  tone: 'warning',
                  requireText: 'ADMIN',
                }).then((ok) => {
                  if (ok) toggle.mutate({ id: u.id, admin: true });
                });
              }}
            >
              Make admin
            </Button>
          </span>
        );
      },
    },
  ];
  return (
    <div className="mx-auto max-w-6xl p-6 lg:p-8">
      <AdminHeader
        icon={Users}
        title="Users"
        subtitle="Everyone with an account. Super Admins can see and manage every workspace."
      />
      {q.error ? <ErrorState error={errorMessage(q.error)} retry={() => void q.refetch()} /> : null}
      <ServerDataTable
        caption="Users"
        columns={columns}
        data={q.data?.items ?? []}
        total={q.data?.total ?? 0}
        params={params}
        onChange={update}
        loading={q.isPending}
        fetching={q.isFetching && !q.isPending}
        getRowId={(u) => u.id}
        searchPlaceholder="Search name or email…"
        facets={[
          {
            key: 'admin',
            label: 'Access',
            options: [
              { value: 'admin', label: 'Super Admins' },
              { value: 'regular', label: 'Regular users' },
            ],
          },
        ]}
        empty="No users match these filters."
      />
    </div>
  );
}

/** Totals from the server for the audit summary tiles (one tiny request each). */
function useAuditCount(query: string) {
  return useQuery({
    queryKey: adminKeys.audit(`count:${query}`),
    queryFn: async () =>
      (await api<Paged<AdminAuditEntry>>(`/admin/audit?pageSize=10&${query}`)).total,
  });
}

export function AdminAuditPage() {
  const [params, update] = useTableParams({
    sorts: ADMIN_AUDIT_SORTS,
    defaultSort: 'when',
    filterKeys: ['category', 'days'],
  });
  const qs = tableQueryString(params);
  const q = useQuery({
    queryKey: adminKeys.audit(qs),
    placeholderData: keepPreviousData,
    queryFn: () => api<Paged<AdminAuditEntry>>(`/admin/audit?${qs}`),
  });
  const day = useAuditCount('days=1');
  const week = useAuditCount('days=7');
  const admin = useAuditCount('category=admin');
  const members = useAuditCount('category=member');
  const columns: ColumnDef<AdminAuditEntry>[] = [
    {
      id: 'when',
      header: 'When',
      sortDescFirst: true,
      meta: { label: 'When', className: 'whitespace-nowrap text-fg-muted' },
      cell: ({ row }) => (
        <span title={new Date(row.original.createdAt).toLocaleString()}>
          <span className="block font-medium text-fg">{timeAgo(row.original.createdAt)}</span>
          <span className="block text-xs">
            {new Date(row.original.createdAt).toLocaleString(undefined, {
              month: 'short',
              day: 'numeric',
              hour: '2-digit',
              minute: '2-digit',
            })}
          </span>
        </span>
      ),
    },
    {
      id: 'action',
      header: 'Event',
      enableHiding: false,
      meta: { label: 'Event' },
      cell: ({ row }) => <EventPill action={row.original.action} />,
    },
    {
      id: 'actor',
      header: 'Who',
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
      meta: { label: 'Details' },
      cell: ({ row }) => <AuditDetails metadata={row.original.metadata} />,
    },
  ];
  return (
    <div className="mx-auto max-w-7xl p-6 lg:p-8">
      <AdminHeader
        icon={ScrollText}
        title="Audit log"
        subtitle="Security-relevant events. Entries are hash-chained and cannot be edited."
      />
      <div className="mb-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatTile icon={<Clock />} label="Last 24 hours" value={day.data ?? '—'} />
        <StatTile
          icon={<CalendarDays />}
          accent="sky"
          label="Last 7 days"
          value={week.data ?? '—'}
        />
        <StatTile
          icon={<ShieldCheck />}
          accent="amber"
          label="Super Admin changes"
          value={admin.data ?? '—'}
          hint="Plans, limits and AI providers"
        />
        <StatTile
          icon={<Users />}
          accent="emerald"
          label="Membership events"
          value={members.data ?? '—'}
          hint="Invites, joins, role changes"
        />
      </div>
      {q.error ? <ErrorState error={errorMessage(q.error)} retry={() => void q.refetch()} /> : null}
      <ServerDataTable
        caption="Audit log"
        columns={columns}
        data={q.data?.items ?? []}
        total={q.data?.total ?? 0}
        params={params}
        onChange={update}
        loading={q.isPending}
        fetching={q.isFetching && !q.isPending}
        getRowId={(a) => String(a.id)}
        searchPlaceholder="Search events, people or workspaces…"
        facets={[
          {
            key: 'category',
            label: 'Type',
            options: [
              { value: 'workspace', label: 'Workspace events' },
              { value: 'member', label: 'Membership' },
              { value: 'admin', label: 'Super Admin changes' },
            ],
          },
          {
            key: 'days',
            label: 'Period',
            options: [
              { value: '1', label: 'Last 24 hours' },
              { value: '7', label: 'Last 7 days' },
              { value: '30', label: 'Last 30 days' },
              { value: '90', label: 'Last 90 days' },
            ],
          },
        ]}
        empty="No events match these filters."
      />
    </div>
  );
}

export function AdminStoragePage() {
  const summary = useQuery({
    queryKey: adminKeys.storage,
    queryFn: () => api<AdminStorageSummary>('/admin/storage'),
  });
  const s = summary.data;
  return (
    <div className="mx-auto max-w-6xl space-y-6 p-6 lg:p-8">
      <AdminHeader
        icon={HardDrive}
        title="Storage"
        subtitle="Files uploaded to tasks, across every workspace. Each workspace's limit comes from its plan, or from custom limits you set on the workspace."
        actions={
          <Button asChild variant="secondary">
            <Link to="/admin/workspaces?sort=storage">
              <Building2 aria-hidden /> All workspaces by storage
            </Link>
          </Button>
        }
      />
      {summary.error ? (
        <ErrorState error={errorMessage(summary.error)} retry={() => void summary.refetch()} />
      ) : null}
      <div className="grid gap-4 sm:grid-cols-3">
        <StatTile
          icon={<HardDrive />}
          label="Total stored"
          value={s ? formatBytes(s.totalBytes) : '—'}
        />
        <StatTile
          icon={<FileStack />}
          accent="sky"
          label="Files"
          value={s ? s.files : '—'}
          hint="Not counting removed files"
        />
        <StatTile
          icon={<TriangleAlert />}
          accent="amber"
          label="Workspaces near their limit"
          value={s ? s.nearLimit : '—'}
          hint="Using 80% or more of their storage"
        />
      </div>
      <Card className="overflow-hidden p-0">
        <h2 className="flex items-center gap-2 border-b border-border px-5 py-3.5 text-sm font-semibold">
          <HardDrive className="size-4 text-brand-600" aria-hidden /> Largest workspaces
        </h2>
        <ul>
          {(s?.top ?? []).map((w) => (
            <li
              key={w.id}
              className="flex flex-wrap items-center gap-4 border-b border-border px-5 py-3 last:border-0"
            >
              <Link
                to={`/admin/workspaces/${w.id}`}
                className="flex min-w-48 flex-1 items-center gap-3 hover:text-brand-700"
              >
                <WorkspaceBadge name={w.name} size="sm" />
                <span className="min-w-0">
                  <span className="block truncate font-semibold">{w.name}</span>
                  <span className="block text-xs text-fg-muted">/{w.slug}</span>
                </span>
              </Link>
              <PlanBadge code={w.planCode} />
              <div className="w-full sm:w-72">
                <StorageMeter used={w.usedBytes} limit={w.limitBytes} />
              </div>
            </li>
          ))}
          {s && s.top.length === 0 ? (
            <li className="px-5 py-10 text-center text-sm text-fg-muted">No workspaces yet.</li>
          ) : null}
        </ul>
      </Card>
      <Card className="text-sm text-fg-muted">
        <p className="font-medium text-fg">How storage limits work</p>
        <ul className="mt-2 list-disc space-y-1 pl-5">
          <li>
            Each plan sets a storage limit. Change it for everyone on a plan in{' '}
            <Link to="/admin/plans" className="text-brand-600 hover:underline">
              Plans &amp; limits
            </Link>
            .
          </li>
          <li>
            Give one workspace more (or less) with <strong>Custom limits</strong> on its page.
          </li>
          <li>
            At the limit, new uploads are refused. Existing files are never deleted, even after a
            downgrade.
          </li>
        </ul>
      </Card>
    </div>
  );
}

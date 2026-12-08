import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { MoreHorizontal, UserPlus, Users } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';
import { DataTable } from '@/components/data-table';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { Menu, MenuItem, MenuLabel, MenuSeparator } from '@/components/ui/menu';
import { Avatar, Badge, Card, ErrorState, ProgressBar } from '@/components/ui/misc';
import { PageLoader } from '@/components/ui/spinner';
import { confirmAction } from '@/lib/confirm';
import { api, errorMessage } from '@/lib/api';
import { INVITE_ROLE_OPTIONS, roleLabel } from '@/lib/labels';
import { qk } from '@/lib/query';
import type { Invitation } from '@/lib/types';
import { formatDate } from '@/lib/utils';
import { useAuth } from '../auth/auth-context';
import { useCan, useMembers, useSeats, useWorkspace } from '../workspaces/hooks';
import { InviteForm } from './invite-form';

export function SeatMeter({ workspaceId }: { workspaceId: string }) {
  const { data } = useSeats(workspaceId);
  if (!data) return null;
  return (
    <div className="space-y-1.5">
      <div className="flex justify-between text-sm">
        <span className="font-medium">Seats</span>
        <span className="text-fg-muted">
          {data.limit === null
            ? `${data.used} used · unlimited`
            : `${data.used} of ${data.limit} used`}
        </span>
      </div>
      {data.limit === null ? null : (
        <ProgressBar value={data.used} max={data.limit} label="Seats used" />
      )}
      <p className="text-xs text-fg-muted">
        {data.activeMembers} active {data.activeMembers === 1 ? 'member' : 'members'} ·{' '}
        {data.pendingInvitations} pending{' '}
        {data.pendingInvitations === 1 ? 'invitation' : 'invitations'} (pending invitations reserve
        a seat)
      </p>
    </div>
  );
}

export function MembersPage() {
  const ws = useWorkspace();
  const { user } = useAuth();
  const qc = useQueryClient();
  const canInvite = useCan('members.invite');
  const canAssign = useCan('members.role.assign');
  const canRemove = useCan('members.remove');
  const [inviteOpen, setInviteOpen] = useState(false);
  const members = useMembers(ws.id);
  const invitations = useQuery({
    queryKey: qk.invitations(ws.id),
    enabled: canInvite,
    queryFn: () => api<Invitation[]>(`/workspaces/${ws.id}/invitations`),
  });
  const refresh = () => {
    void qc.invalidateQueries({ queryKey: qk.members(ws.id) });
    void qc.invalidateQueries({ queryKey: qk.invitations(ws.id) });
    void qc.invalidateQueries({ queryKey: qk.seats(ws.id) });
  };
  const revoke = useMutation({
    mutationFn: (id: string) => api<undefined>(`/invitations/${id}`, { method: 'DELETE' }),
    onSuccess: () => {
      toast.success('Invitation revoked; the seat is free again');
      refresh();
    },
  });
  const changeRole = useMutation({
    mutationFn: (v: { userId: string; role: string }) =>
      api<undefined>(`/workspaces/${ws.id}/members/${v.userId}`, {
        method: 'PATCH',
        body: { role: v.role },
      }),
    onSuccess: () => {
      toast.success('Role updated');
      refresh();
    },
  });
  const remove = useMutation({
    mutationFn: (userId: string) =>
      api<undefined>(`/workspaces/${ws.id}/members/${userId}`, { method: 'DELETE' }),
    onSuccess: () => {
      toast.success('Member removed');
      refresh();
    },
  });

  if (members.isPending) return <PageLoader />;
  if (members.error)
    return <ErrorState error={errorMessage(members.error)} retry={() => void members.refetch()} />;

  return (
    <div className="mx-auto max-w-4xl space-y-6 p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="flex items-center gap-2 text-2xl font-semibold">
          <Users className="size-6" aria-hidden /> Members
        </h1>
        {canInvite ? (
          <Button
            onClick={() => {
              setInviteOpen(true);
            }}
          >
            <UserPlus aria-hidden /> Invite people
          </Button>
        ) : null}
      </div>
      <Card>
        <SeatMeter workspaceId={ws.id} />
      </Card>
      <DataTable
        caption="Workspace members"
        data={members.data}
        getRowId={(m) => m.userId}
        searchPlaceholder="Search members…"
        initialSorting={[{ id: 'name', desc: false }]}
        columns={[
          {
            id: 'name',
            header: 'Member',
            accessorFn: (m) => `${m.displayName} ${m.email}`,
            enableHiding: false,
            meta: { label: 'Member' },
            cell: ({ row }) => {
              const m = row.original;
              return (
                <div className="flex items-center gap-3">
                  <Avatar name={m.displayName} url={m.avatarUrl} size={34} />
                  <div className="min-w-0">
                    <div className="truncate font-medium">
                      {m.displayName}{' '}
                      {m.userId === user?.id ? <span className="text-fg-muted">(you)</span> : null}
                    </div>
                    <div className="truncate text-xs text-fg-muted">{m.email}</div>
                  </div>
                </div>
              );
            },
          },
          {
            id: 'role',
            header: 'Role',
            accessorFn: (m) => m.roleName || roleLabel(m.role),
            meta: { label: 'Role' },
            cell: ({ row }) => (
              <span className="flex flex-wrap gap-1">
                <Badge
                  className={
                    row.original.role === 'owner'
                      ? 'border-brand-300 text-brand-700 dark:text-brand-100'
                      : undefined
                  }
                >
                  {row.original.roleName || roleLabel(row.original.role)}
                </Badge>
                {row.original.status !== 'active' ? <Badge>{row.original.status}</Badge> : null}
              </span>
            ),
          },
          {
            id: 'joined',
            header: 'Joined',
            accessorKey: 'joinedAt',
            meta: {
              label: 'Joined',
              className: 'hidden whitespace-nowrap text-fg-muted sm:table-cell',
            },
            cell: ({ row }) => formatDate(row.original.joinedAt),
          },
          {
            id: 'actions',
            header: () => <span className="sr-only">Actions</span>,
            enableSorting: false,
            enableHiding: false,
            meta: { align: 'right' },
            cell: ({ row }) => {
              const m = row.original;
              const editable =
                (canAssign || canRemove) && m.role !== 'owner' && m.userId !== user?.id;
              if (!editable) return null;
              return (
                <Menu
                  trigger={
                    <Button variant="ghost" size="icon" aria-label={`Manage ${m.displayName}`}>
                      <MoreHorizontal aria-hidden />
                    </Button>
                  }
                >
                  {canAssign ? <MenuLabel>Change role</MenuLabel> : null}
                  {(canAssign ? INVITE_ROLE_OPTIONS : []).map((o) => (
                    <MenuItem
                      key={o.value}
                      disabled={o.value === m.role}
                      onSelect={() => {
                        changeRole.mutate({ userId: m.userId, role: o.value });
                      }}
                    >
                      {o.label}
                    </MenuItem>
                  ))}
                  {canAssign && canRemove ? <MenuSeparator /> : null}
                  {canRemove ? (
                    <MenuItem
                      danger
                      onSelect={() => {
                        void confirmAction({
                          title: `Remove ${m.displayName}?`,
                          description: `They lose access to ${ws.name}. Their work stays in the workspace.`,
                          confirmLabel: 'Remove member',
                        }).then((ok) => {
                          if (ok) remove.mutate(m.userId);
                        });
                      }}
                    >
                      Remove from workspace
                    </MenuItem>
                  ) : null}
                </Menu>
              );
            },
          },
        ]}
      />
      {canInvite && invitations.data && invitations.data.length > 0 ? (
        <section>
          <h2 className="mb-3 font-semibold">Pending invitations</h2>
          <Card className="p-0">
            <ul>
              {invitations.data.map((inv) => (
                <li
                  key={inv.id}
                  className="flex items-center gap-3 border-b border-border px-4 py-3 text-sm last:border-0"
                >
                  <span className="min-w-0 flex-1 truncate">{inv.email}</span>
                  <Badge>{roleLabel(inv.role)}</Badge>
                  <span className="hidden text-xs text-fg-muted sm:inline">
                    Expires {formatDate(inv.expiresAt)}
                  </span>
                  <Button
                    variant="ghost"
                    size="sm"
                    loading={revoke.isPending && revoke.variables === inv.id}
                    onClick={() => {
                      revoke.mutate(inv.id);
                    }}
                  >
                    Revoke
                  </Button>
                </li>
              ))}
            </ul>
          </Card>
        </section>
      ) : null}
      <Dialog
        open={inviteOpen}
        onOpenChange={setInviteOpen}
        title="Invite people"
        description="Each invitation reserves a seat until it is accepted, revoked or expires."
      >
        <div className="mb-4">
          <SeatMeter workspaceId={ws.id} />
        </div>
        <InviteForm
          workspaceId={ws.id}
          onDone={() => {
            setInviteOpen(false);
          }}
        />
      </Dialog>
    </div>
  );
}

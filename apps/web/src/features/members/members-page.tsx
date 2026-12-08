import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { MoreHorizontal, UserPlus, Users } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { Menu, MenuItem, MenuLabel, MenuSeparator } from '@/components/ui/menu';
import { Avatar, Badge, Card, ErrorState, ProgressBar } from '@/components/ui/misc';
import { PageLoader } from '@/components/ui/spinner';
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
      <Card className="p-0">
        <table className="w-full text-sm">
          <caption className="sr-only">Workspace members</caption>
          <thead className="border-b border-border text-left text-xs text-fg-muted">
            <tr>
              <th className="px-4 py-2 font-medium">Name</th>
              <th className="px-4 py-2 font-medium">Role</th>
              <th className="hidden px-4 py-2 font-medium sm:table-cell">Joined</th>
              <th className="w-12 px-4 py-2">
                <span className="sr-only">Actions</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {members.data.map((m) => {
              const isSelf = m.userId === user?.id;
              const editable = (canAssign || canRemove) && m.role !== 'owner' && !isSelf;
              return (
                <tr key={m.userId} className="border-b border-border last:border-0">
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-3">
                      <Avatar name={m.displayName} url={m.avatarUrl} size={32} />
                      <div className="min-w-0">
                        <div className="truncate font-medium">
                          {m.displayName}{' '}
                          {isSelf ? <span className="text-fg-muted">(you)</span> : null}
                        </div>
                        <div className="truncate text-xs text-fg-muted">{m.email}</div>
                      </div>
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    <Badge>{m.roleName || roleLabel(m.role)}</Badge>
                    {m.status !== 'active' ? <Badge className="ml-1">{m.status}</Badge> : null}
                  </td>
                  <td className="hidden px-4 py-3 text-fg-muted sm:table-cell">
                    {formatDate(m.joinedAt)}
                  </td>
                  <td className="px-4 py-3 text-right">
                    {editable ? (
                      <Menu
                        trigger={
                          <Button
                            variant="ghost"
                            size="icon"
                            aria-label={`Manage ${m.displayName}`}
                          >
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
                        <MenuItem
                          danger
                          disabled={!canRemove}
                          onSelect={() => {
                            if (
                              window.confirm(
                                `Remove ${m.displayName} from ${ws.name}? Their work stays in the workspace.`,
                              )
                            )
                              remove.mutate(m.userId);
                          }}
                        >
                          Remove from workspace
                        </MenuItem>
                      </Menu>
                    ) : null}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </Card>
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

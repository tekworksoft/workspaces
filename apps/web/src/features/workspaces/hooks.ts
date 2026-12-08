import { hasPermission, type Permission } from '@taskforge/shared';
import { useQuery } from '@tanstack/react-query';
import { createContext, useContext } from 'react';
import { api } from '@/lib/api';
import { qk } from '@/lib/query';
import type {
  EntitlementsResponse,
  Member,
  SeatUsage,
  Workspace,
  WorkflowConfig,
} from '@/lib/types';

export function useWorkspaces() {
  return useQuery({ queryKey: qk.workspaces, queryFn: () => api<Workspace[]>('/workspaces') });
}

export function useWorkspaceBySlug(slug: string) {
  return useQuery({
    queryKey: qk.workspace(slug),
    queryFn: () => api<Workspace>(`/workspaces/by-slug/${encodeURIComponent(slug)}`),
  });
}

export const WorkspaceContext = createContext<Workspace | null>(null);

/** The current workspace; only usable below the workspace layout. */
export function useWorkspace(): Workspace {
  const ws = useContext(WorkspaceContext);
  if (!ws) throw new Error('useWorkspace must be used inside a workspace route');
  return ws;
}

/** UI hint only: the API and database enforce every permission independently. */
export function useCan(permission: Permission): boolean {
  const ws = useWorkspace();
  return hasPermission(ws.permissions, permission);
}

export function useSeats(workspaceId: string) {
  return useQuery({
    queryKey: qk.seats(workspaceId),
    queryFn: () => api<SeatUsage>(`/workspaces/${workspaceId}/seats`),
  });
}

export function useEntitlements(workspaceId: string) {
  return useQuery({
    queryKey: qk.entitlements(workspaceId),
    queryFn: () => api<EntitlementsResponse>(`/workspaces/${workspaceId}/entitlements`),
  });
}

export function useMembers(workspaceId: string) {
  return useQuery({
    queryKey: qk.members(workspaceId),
    queryFn: () => api<Member[]>(`/workspaces/${workspaceId}/members`),
  });
}

export function useWorkflow(workspaceId: string) {
  return useQuery({
    queryKey: qk.workflow(workspaceId),
    staleTime: 5 * 60_000,
    queryFn: () => api<WorkflowConfig>(`/workspaces/${workspaceId}/workflow`),
  });
}

export type WorkspaceArea = 'members' | 'billing' | 'dashboard';

/** Which workspace pages a set of permissions opens. Members still read the member list for pickers. */
export function areaAllowed(permissions: Iterable<Permission>, area: WorkspaceArea): boolean {
  const list = [...permissions];
  const has = (p: Permission) => hasPermission(list, p);
  if (area === 'members')
    return has('members.invite') || has('members.role.assign') || has('members.remove');
  if (area === 'billing')
    return has('workspace.billing.manage') || has('workspace.settings.manage');
  return has('reports.view');
}

/** UI hint only, like useCan. */
export function useArea(area: WorkspaceArea): boolean {
  return areaAllowed(useWorkspace().permissions, area);
}

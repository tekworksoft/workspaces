import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';

export interface AdminOverview {
  workspaces: number;
  activeWorkspaces: number;
  suspendedWorkspaces: number;
  users: number;
  newUsers30d: number;
  newWorkspaces30d: number;
  projects: number;
  tasks: number;
  aiRequests30d: number;
  aiCostMicros30d: number;
  plans: Record<string, number>;
  signupsByDay: { day: string; users: number; workspaces: number }[];
}

export interface AdminWorkspaceRow {
  id: string;
  name: string;
  slug: string;
  status: 'active' | 'suspended';
  planCode: string;
  subscriptionStatus: string;
  ownerEmail: string;
  ownerName: string;
  members: number;
  pendingInvitations: number;
  projects: number;
  tasks: number;
  aiUsed: number;
  storageBytes: number;
  /** null = unlimited; undefined when the plan sets no storage limit. */
  storageLimit?: number | null;
  hasOverrides: boolean;
  createdAt: string;
}

export interface Paged<T> {
  total: number;
  items: T[];
  page: number;
  pageSize: number;
}

export interface AdminStorageSummary {
  totalBytes: number;
  files: number;
  nearLimit: number;
  top: {
    id: string;
    name: string;
    slug: string;
    planCode: string;
    usedBytes: number;
    limitBytes?: number | null;
  }[];
}

export interface AdminWorkspaceDetail {
  id: string;
  name: string;
  slug: string;
  status: 'active' | 'suspended';
  createdAt: string;
  organizationType: string;
  teamSize: string;
  methodology: string;
  owner: { id: string; email: string; name: string };
  subscription: {
    planCode: string;
    status: string;
    billingInterval: string;
    currentPeriodStart: string;
    currentPeriodEnd: string;
    overrides: Record<string, unknown>;
  };
  entitlements: Record<string, unknown>;
  seats: number;
  usage: { aiRequests: number; projects: number; tasks: number; attachmentsBytes: number };
  members: {
    userId: string;
    email: string;
    name: string;
    role: string;
    status: string;
    joinedAt: string;
  }[];
  projects: { id: string; name: string; key: string; status: string; tasks: number }[];
  audit: {
    action: string;
    created_at: string;
    metadata: Record<string, unknown>;
    actor: string | null;
  }[];
}

export interface AdminUserRow {
  id: string;
  email: string;
  displayName: string;
  createdAt: string;
  workspaces: number;
  ownedWorkspaces: number;
  isPlatformAdmin: boolean;
}

export interface AdminPlan {
  code: string;
  name: string;
  monthlyPriceUsdCents: number | null;
  entitlements: Record<string, unknown>;
  isPublic: boolean;
  isActive: boolean;
  workspaces: number;
}

export interface AdminAiProvider {
  id: string;
  provider: string;
  model: string;
  label: string;
  isEnabled: boolean;
  priority: number;
  baseUrl: string | null;
  apiKeyRef: string | null;
  maxInputTokens: number;
  maxOutputTokens: number;
  timeoutMs: number;
  inputCostMicrosPerMtok: number;
  outputCostMicrosPerMtok: number;
  requests30d: number;
  failures30d: number;
  keyPresent: boolean;
  lastError: string | null;
  lastErrorAt: string | null;
  lastSuccessAt: string | null;
}

export interface AdminAuditEntry {
  id: number;
  action: string;
  targetType: string | null;
  targetId: string | null;
  metadata: Record<string, unknown>;
  createdAt: string;
  actor: string | null;
  workspace: string | null;
}

/** Whether the signed-in user is a platform admin (the API enforces it on every call). */
export function useAdminMe(enabled = true) {
  return useQuery({
    queryKey: ['admin', 'me'],
    enabled,
    staleTime: 5 * 60_000,
    queryFn: () => api<{ role: 'admin' | null }>('/admin/me'),
  });
}

export const adminKeys = {
  overview: ['admin', 'overview'] as const,
  workspaces: (query: string) => ['admin', 'workspaces', query] as const,
  workspace: (id: string) => ['admin', 'workspace', id] as const,
  users: (query: string) => ['admin', 'users', query] as const,
  storage: ['admin', 'storage'] as const,
  plans: ['admin', 'plans'] as const,
  ai: ['admin', 'ai'] as const,
  payments: (query: string) => ['admin', 'payments', query] as const,
  billingSettings: ['admin', 'billing-settings'] as const,
  audit: (query: string) => ['admin', 'audit', query] as const,
};

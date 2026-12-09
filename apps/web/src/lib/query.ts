import { MutationCache, QueryCache, QueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { ApiError, errorMessage } from './api';
import { useUpgrade } from './upgrade';

function handleGlobalError(err: unknown, silent: boolean): void {
  if (err instanceof ApiError && err.isPlanLimit) {
    useUpgrade.getState().show(err);
    return;
  }
  if (!silent) toast.error(errorMessage(err));
}

export const queryClient = new QueryClient({
  queryCache: new QueryCache({
    onError: (err, query) => {
      // Background refetch failures surface as a toast; first-load failures render inline.
      if (query.state.data !== undefined) handleGlobalError(err, false);
    },
  }),
  mutationCache: new MutationCache({
    onError: (err, _vars, _ctx, mutation) => {
      handleGlobalError(err, mutation.meta?.silentError === true);
    },
  }),
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      retry: (count, err) => !(err instanceof ApiError && err.status < 500) && count < 2,
      refetchOnWindowFocus: true,
    },
  },
});

declare module '@tanstack/react-query' {
  interface Register {
    mutationMeta: { silentError?: boolean };
  }
}

export const qk = {
  workspaces: ['workspaces'] as const,
  workspace: (slug: string) => ['workspace', slug] as const,
  seats: (id: string) => ['seats', id] as const,
  entitlements: (id: string) => ['entitlements', id] as const,
  members: (id: string) => ['members', id] as const,
  invitations: (id: string) => ['invitations', id] as const,
  projects: (id: string) => ['projects', id] as const,
  project: (id: string) => ['project', id] as const,
  sprints: (projectId: string) => ['sprints', projectId] as const,
  workflow: (id: string) => ['workflow', id] as const,
  tasks: (workspaceId: string, filters: Record<string, string | undefined>) =>
    ['tasks', workspaceId, filters] as const,
  task: (id: string) => ['task', id] as const,
  activity: (id: string) => ['activity', id] as const,
  versions: (id: string) => ['versions', id] as const,
  comments: (id: string) => ['comments', id] as const,
  conversations: (taskId: string) => ['ai-conversations', taskId] as const,
  messages: (conversationId: string) => ['ai-messages', conversationId] as const,
  plans: ['plans'] as const,
  pricing: ['pricing'] as const,
  billing: (workspaceId: string) => ['billing', workspaceId] as const,
};

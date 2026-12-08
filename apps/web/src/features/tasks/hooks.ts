import type { CreateTaskInput, RichTextNode, UpdateTaskInput } from '@taskforge/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ApiError, api } from '@/lib/api';
import { qk } from '@/lib/query';
import type { Activity, Comment, DescriptionVersion, Task, TaskDetail } from '@/lib/types';

export interface TaskFilters {
  projectId?: string | undefined;
  statusKey?: string | undefined;
  assigneeId?: string | undefined;
  sprintId?: string | undefined;
  search?: string | undefined;
}

export function useTasks(workspaceId: string, filters: TaskFilters, enabled = true) {
  const params = new URLSearchParams({ limit: '200' });
  for (const [k, v] of Object.entries(filters)) if (typeof v === 'string' && v) params.set(k, v);
  return useQuery({
    queryKey: qk.tasks(workspaceId, { ...filters }),
    enabled,
    queryFn: ({ signal }) =>
      api<Task[]>(`/workspaces/${workspaceId}/tasks?${params.toString()}`, { signal }),
    placeholderData: (prev) => prev,
  });
}

export function useTask(taskId: string) {
  return useQuery({
    queryKey: qk.task(taskId),
    queryFn: () => api<TaskDetail>(`/tasks/${taskId}`),
  });
}

export function useActivity(
  taskId: string,
  filters: { action?: string | undefined; actorId?: string | undefined },
) {
  const params = new URLSearchParams({ limit: '100' });
  if (filters.action) params.set('action', filters.action);
  if (filters.actorId) params.set('actorId', filters.actorId);
  return useQuery({
    queryKey: [...qk.activity(taskId), filters],
    queryFn: () => api<Activity[]>(`/tasks/${taskId}/activity?${params.toString()}`),
  });
}

export function useComments(taskId: string) {
  return useQuery({
    queryKey: qk.comments(taskId),
    queryFn: () => api<Comment[]>(`/tasks/${taskId}/comments`),
  });
}

export function useDescriptionVersions(taskId: string, enabled: boolean) {
  return useQuery({
    queryKey: qk.versions(taskId),
    enabled,
    queryFn: () => api<DescriptionVersion[]>(`/tasks/${taskId}/description-versions`),
  });
}

/** Refreshes everything derived from a task after a change. */
export function useInvalidateTask() {
  const qc = useQueryClient();
  return (task: { id: string; workspaceId: string }) => {
    void qc.invalidateQueries({ queryKey: qk.task(task.id) });
    void qc.invalidateQueries({ queryKey: qk.activity(task.id) });
    void qc.invalidateQueries({ queryKey: ['tasks', task.workspaceId] });
    // Project headers and sprint panels show task counts.
    void qc.invalidateQueries({ queryKey: ['project'] });
    void qc.invalidateQueries({ queryKey: ['projects', task.workspaceId] });
    void qc.invalidateQueries({ queryKey: ['sprints'] });
  };
}

export function useCreateTask(workspaceId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: CreateTaskInput) =>
      api<TaskDetail>(`/workspaces/${workspaceId}/tasks`, { method: 'POST', body: input }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['tasks', workspaceId] });
      void qc.invalidateQueries({ queryKey: ['project'] });
      void qc.invalidateQueries({ queryKey: ['projects', workspaceId] });
      void qc.invalidateQueries({ queryKey: ['sprints'] });
    },
  });
}

export type TaskPatch = Omit<UpdateTaskInput, 'expectedVersion' | 'description'> & {
  description?: RichTextNode;
};

/**
 * Optimistic update with version-based conflict detection. On a 409 the
 * latest task is reloaded so the user sees what changed.
 */
export function useUpdateTask(
  task: Pick<TaskDetail, 'id' | 'workspaceId' | 'version'> | undefined,
) {
  const qc = useQueryClient();
  const invalidate = useInvalidateTask();
  return useMutation({
    mutationFn: (patch: TaskPatch) => {
      if (!task) throw new Error('Task not loaded');
      const current = qc.getQueryData<TaskDetail>(qk.task(task.id));
      return api<TaskDetail>(`/tasks/${task.id}`, {
        method: 'PATCH',
        body: { ...patch, expectedVersion: current?.version ?? task.version },
      });
    },
    onSuccess: (updated) => {
      qc.setQueryData(qk.task(updated.id), updated);
      invalidate(updated);
    },
    onError: (err) => {
      if (task && err instanceof ApiError && err.status === 409) invalidate(task);
    },
  });
}

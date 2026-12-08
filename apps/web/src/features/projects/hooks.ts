import type { UpdateProjectInput } from '@taskforge/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { qk } from '@/lib/query';
import type { Project, Sprint } from '@/lib/types';

export function useProjects(workspaceId: string, includeArchived = false) {
  return useQuery({
    queryKey: [...qk.projects(workspaceId), includeArchived ? 'all' : 'active'],
    queryFn: () =>
      api<Project[]>(
        `/workspaces/${workspaceId}/projects${includeArchived ? '?archived=true' : ''}`,
      ),
  });
}

export function useProject(projectId: string) {
  return useQuery({
    queryKey: qk.project(projectId),
    enabled: projectId !== '',
    queryFn: () => api<Project>(`/projects/${projectId}`),
  });
}

export function useUpdateProject(project: Pick<Project, 'id' | 'workspaceId'>) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (patch: UpdateProjectInput) =>
      api<Project>(`/projects/${project.id}`, { method: 'PATCH', body: patch }),
    onSuccess: (updated) => {
      qc.setQueryData(qk.project(updated.id), updated);
      void qc.invalidateQueries({ queryKey: qk.projects(project.workspaceId) });
    },
  });
}

export function useSprints(projectId: string, enabled = true) {
  return useQuery({
    queryKey: qk.sprints(projectId),
    enabled,
    queryFn: () => api<Sprint[]>(`/projects/${projectId}/sprints`),
  });
}

/** Refreshes sprints, the project (active sprint) and its tasks after a sprint change. */
export function useInvalidateSprints(project: Pick<Project, 'id' | 'workspaceId'>) {
  const qc = useQueryClient();
  return () => {
    void qc.invalidateQueries({ queryKey: qk.sprints(project.id) });
    void qc.invalidateQueries({ queryKey: qk.project(project.id) });
    void qc.invalidateQueries({ queryKey: qk.projects(project.workspaceId) });
    void qc.invalidateQueries({ queryKey: ['tasks', project.workspaceId] });
  };
}

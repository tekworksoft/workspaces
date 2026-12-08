import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { qk } from '@/lib/query';
import type { Project } from '@/lib/types';

export function useProjects(workspaceId: string) {
  return useQuery({
    queryKey: qk.projects(workspaceId),
    queryFn: () => api<Project[]>(`/workspaces/${workspaceId}/projects`),
  });
}

export function useProject(projectId: string) {
  return useQuery({
    queryKey: qk.project(projectId),
    queryFn: () => api<Project>(`/projects/${projectId}`),
  });
}

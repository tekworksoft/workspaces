import { useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { apiDownload } from '@/lib/api';
import { qk } from '@/lib/query';

/** Downloads tasks as CSV (counts toward the plan's monthly export allowance). */
export function useExportTasks(workspaceId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (projectId: string | undefined) =>
      apiDownload(
        `/workspaces/${workspaceId}/export/tasks${projectId ? `?projectId=${projectId}` : ''}`,
        'tasks.csv',
      ),
    onSuccess: () => {
      toast.success('Export downloaded');
      void qc.invalidateQueries({ queryKey: qk.entitlements(workspaceId) });
    },
  });
}

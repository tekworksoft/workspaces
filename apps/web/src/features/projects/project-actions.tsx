import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Archive, ArchiveRestore, MoreHorizontal, Trash2 } from 'lucide-react';
import { useNavigate } from 'react-router';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { api, errorMessage } from '@/lib/api';
import { confirmAction } from '@/lib/confirm';
import { supabase } from '@/lib/supabase';
import type { Project } from '@/lib/types';
import { useCan, useWorkspace } from '../workspaces/hooks';

const BATCH = 100;

/** Archive, restore and delete for one project, shared by the menu and the archived banner. */
export function useProjectLifecycle(project: Project) {
  const qc = useQueryClient();
  const navigate = useNavigate();
  const ws = useWorkspace();
  const refresh = () => {
    void qc.invalidateQueries({ queryKey: ['projects'] });
    void qc.invalidateQueries({ queryKey: ['project', project.id] });
  };

  const setArchived = useMutation({
    mutationFn: (archived: boolean) =>
      api<Project>(`/projects/${project.id}/${archived ? 'archive' : 'restore'}`, {
        method: 'POST',
      }),
    onSuccess: (_p, archived) => {
      refresh();
      toast.success(archived ? `${project.name} archived` : `${project.name} restored`);
    },
  });

  const remove = useMutation({
    mutationFn: async (confirm: string) => {
      // Files first, while the tasks still exist and storage can check access.
      const { paths } = await api<{ paths: string[] }>(`/projects/${project.id}/file-paths`);
      for (let i = 0; i < paths.length; i += BATCH) {
        const { error } = await supabase.storage
          .from('attachments')
          .remove(paths.slice(i, i + BATCH));
        if (error) throw new Error(`Could not remove the project's files: ${error.message}`);
      }
      await api(`/projects/${project.id}`, { method: 'DELETE', body: { confirm } });
    },
    meta: { silentError: true },
    onSuccess: () => {
      void navigate(`/w/${ws.slug}/projects`, { replace: true });
      // The project is gone: drop its cached data instead of refetching it.
      qc.removeQueries({ queryKey: ['project', project.id] });
      void qc.invalidateQueries({ queryKey: ['projects'] });
      toast.success(`${project.name} deleted`);
    },
    onError: (err) => {
      toast.error(errorMessage(err));
    },
  });

  const archive = async () => {
    const ok = await confirmAction({
      title: `Archive ${project.name}?`,
      description:
        'It disappears from the project list and sidebar. Nothing is deleted, and you can restore it at any time.',
      confirmLabel: 'Archive project',
      tone: 'warning',
    });
    if (ok) setArchived.mutate(true);
  };

  const destroy = async () => {
    const ok = await confirmAction({
      title: `Delete ${project.name} permanently?`,
      description: `This deletes its ${String(project.taskCount)} tasks with their comments, checklists, files and history. It cannot be undone. The deletion is recorded in the audit log.`,
      confirmLabel: 'Delete project',
      requireText: project.key,
    });
    if (ok) remove.mutate(project.key);
  };

  return {
    archive,
    restore: () => {
      setArchived.mutate(false);
    },
    destroy,
    busy: setArchived.isPending || remove.isPending,
  };
}

export function ProjectActionsMenu({ project }: { project: Project }) {
  const canArchive = useCan('projects.archive');
  const canDelete = useCan('projects.delete');
  const life = useProjectLifecycle(project);
  if (!canArchive && !canDelete) return null;
  const archived = project.status === 'archived';
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="secondary" size="sm" aria-label="Project actions" loading={life.busy}>
          <MoreHorizontal aria-hidden />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuLabel>Project</DropdownMenuLabel>
        {canArchive ? (
          archived ? (
            <DropdownMenuItem onSelect={life.restore}>
              <ArchiveRestore /> Restore project
            </DropdownMenuItem>
          ) : (
            <DropdownMenuItem onSelect={() => void life.archive()}>
              <Archive /> Archive project
            </DropdownMenuItem>
          )
        ) : null}
        {canDelete ? (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuItem
              disabled={!archived}
              className="text-danger data-[highlighted]:bg-danger/10"
              onSelect={() => void life.destroy()}
            >
              <Trash2 /> Delete project…
            </DropdownMenuItem>
            {!archived ? (
              <p className="max-w-56 px-2 pb-1.5 text-xs text-fg-muted">
                Archive the project first; then it can be deleted.
              </p>
            ) : null}
          </>
        ) : null}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/** Shown at the top of an archived project. */
export function ArchivedBanner({ project }: { project: Project }) {
  const canArchive = useCan('projects.archive');
  const canDelete = useCan('projects.delete');
  const life = useProjectLifecycle(project);
  if (project.status !== 'archived') return null;
  return (
    <div className="flex animate-fade-in flex-wrap items-center gap-3 border-b border-warning/30 bg-warning/10 px-4 py-2.5 text-sm">
      <Archive className="size-4 text-warning" aria-hidden />
      <span className="flex-1">
        This project is archived. It is hidden from the project list; its tasks are kept.
      </span>
      {canArchive ? (
        <Button size="sm" variant="secondary" onClick={life.restore} loading={life.busy}>
          <ArchiveRestore aria-hidden /> Restore
        </Button>
      ) : null}
      {canDelete ? (
        <Button size="sm" variant="danger" onClick={() => void life.destroy()}>
          <Trash2 aria-hidden /> Delete permanently
        </Button>
      ) : null}
    </div>
  );
}

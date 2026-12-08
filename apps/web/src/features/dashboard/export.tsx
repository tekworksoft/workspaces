import type { ExportFormat } from '@taskforge/shared';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import {
  ChevronDown,
  Download,
  FileSpreadsheet,
  FileText,
  FileType2,
  Presentation,
  Sheet,
} from 'lucide-react';
import type { ReactNode } from 'react';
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
import { apiDownload } from '@/lib/api';
import { qk } from '@/lib/query';

export const EXPORT_OPTIONS: {
  format: ExportFormat;
  label: string;
  description: string;
  icon: ReactNode;
}[] = [
  {
    format: 'xlsx',
    label: 'Excel',
    description: 'Every column, with filters',
    icon: <FileSpreadsheet className="text-emerald-600" />,
  },
  {
    format: 'csv',
    label: 'CSV',
    description: 'Plain table for any tool',
    icon: <Sheet className="text-sky-600" />,
  },
  {
    format: 'pdf',
    label: 'PDF',
    description: 'Printable report',
    icon: <FileText className="text-rose-600" />,
  },
  {
    format: 'docx',
    label: 'Word',
    description: 'Editable report',
    icon: <FileType2 className="text-blue-600" />,
  },
  {
    format: 'pptx',
    label: 'PowerPoint',
    description: 'Summary slide and task slides',
    icon: <Presentation className="text-orange-600" />,
  },
];

/** Downloads tasks in the chosen format (one export toward the plan's monthly allowance). */
export function useExportTasks(workspaceId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({
      projectId,
      format,
    }: {
      projectId?: string | undefined;
      format: ExportFormat;
    }) => {
      const q = new URLSearchParams({ format });
      if (projectId) q.set('projectId', projectId);
      return apiDownload(
        `/workspaces/${workspaceId}/export/tasks?${q.toString()}`,
        `tasks.${format}`,
      );
    },
    onSuccess: (_r, { format }) => {
      const label = EXPORT_OPTIONS.find((o) => o.format === format)?.label ?? format;
      toast.success(`${label} export downloaded`);
      void qc.invalidateQueries({ queryKey: qk.entitlements(workspaceId) });
    },
  });
}

/** Export button with a menu of file types. */
export function ExportMenu({
  workspaceId,
  projectId,
  size = 'sm',
}: {
  workspaceId: string;
  projectId?: string | undefined;
  size?: 'sm' | 'md';
}) {
  const exportTasks = useExportTasks(workspaceId);
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="secondary" size={size} loading={exportTasks.isPending}>
          <Download aria-hidden /> Export <ChevronDown className="opacity-60" aria-hidden />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-64">
        <DropdownMenuLabel>Download tasks as</DropdownMenuLabel>
        <DropdownMenuSeparator />
        {EXPORT_OPTIONS.map((o) => (
          <DropdownMenuItem
            key={o.format}
            onSelect={() => {
              exportTasks.mutate({ projectId, format: o.format });
            }}
            className="py-2"
          >
            <span className="flex size-8 items-center justify-center rounded-lg bg-surface-muted">
              {o.icon}
            </span>
            <span>
              <span className="block font-medium">{o.label}</span>
              <span className="block text-xs text-fg-muted">{o.description}</span>
            </span>
          </DropdownMenuItem>
        ))}
        <DropdownMenuSeparator />
        <p className="px-2 py-1.5 text-xs text-fg-muted">
          Each download counts as one export on your plan.
        </p>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

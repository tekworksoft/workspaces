import { isAllowedAttachmentType, MAX_ATTACHMENT_BYTES, safeStorageName } from '@taskforge/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Download,
  File,
  FileImage,
  FileSpreadsheet,
  FileText,
  Paperclip,
  Trash2,
  Upload,
} from 'lucide-react';
import { useRef, useState, type DragEvent } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { ErrorState } from '@/components/ui/misc';
import { PageLoader, Spinner } from '@/components/ui/spinner';
import { confirmAction } from '@/lib/confirm';
import { ApiError, api, errorMessage } from '@/lib/api';
import { formatBytes } from '@/lib/plans';
import { supabase } from '@/lib/supabase';
import type { TaskDetail } from '@/lib/types';
import { useUpgrade } from '@/lib/upgrade';
import { cn, timeAgo } from '@/lib/utils';
import { useAuth } from '../auth/auth-context';
import { useInvalidateTask } from './hooks';

export interface Attachment {
  id: string;
  taskId: string;
  storagePath: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  uploadedBy: string;
  uploaderName: string | null;
  createdAt: string;
}

const BUCKET = 'attachments';

function iconFor(mime: string) {
  if (mime.startsWith('image/')) return FileImage;
  if (mime.includes('spreadsheet') || mime.includes('csv') || mime.includes('excel'))
    return FileSpreadsheet;
  if (
    mime.startsWith('text/') ||
    mime.includes('pdf') ||
    mime.includes('word') ||
    mime.includes('document')
  )
    return FileText;
  return File;
}

async function openFile(a: Attachment, download: boolean) {
  const { data, error } = await supabase.storage
    .from(BUCKET)
    .createSignedUrl(a.storagePath, 60, download ? { download: a.fileName } : undefined);
  if (error) {
    toast.error(`Could not open the file: ${error.message}`);
    return;
  }
  window.open(data.signedUrl, '_blank', 'noopener,noreferrer');
}

/**
 * Upload flow: the browser sends the file to private storage under the user's
 * session (storage policies check access), then the API registers it, which
 * checks the real size against the plan. If registration is refused, the
 * uploaded object is removed again.
 */
export function AttachmentsSection({
  task,
  canUpload,
  canManageAll,
}: {
  task: TaskDetail;
  canUpload: boolean;
  /** May remove files uploaded by others (tasks.update). */
  canManageAll: boolean;
}) {
  const { user } = useAuth();
  const qc = useQueryClient();
  const invalidate = useInvalidateTask();
  const showUpgrade = useUpgrade((s) => s.show);
  const inputRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState<string[]>([]);
  const [dragOver, setDragOver] = useState(false);
  const key = ['attachments', task.id];
  const list = useQuery({
    queryKey: key,
    queryFn: () => api<Attachment[]>(`/tasks/${task.id}/attachments`),
  });

  const remove = useMutation({
    mutationFn: async (a: Attachment) => {
      const res = await api<{ storagePath: string }>(`/attachments/${a.id}`, { method: 'DELETE' });
      await supabase.storage.from(BUCKET).remove([res.storagePath]);
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: key });
      invalidate(task);
      toast.success('Attachment removed');
    },
  });

  const uploadOne = async (file: globalThis.File) => {
    if (file.size > MAX_ATTACHMENT_BYTES) {
      toast.error(`${file.name} is larger than ${formatBytes(MAX_ATTACHMENT_BYTES)}.`);
      return;
    }
    const type = file.type || 'application/octet-stream';
    if (!isAllowedAttachmentType(type)) {
      toast.error(`${file.name}: this file type is not allowed for security reasons.`);
      return;
    }
    const path = `${task.workspaceId}/${task.id}/${crypto.randomUUID()}/${safeStorageName(file.name)}`;
    setUploading((u) => [...u, file.name]);
    try {
      const { error } = await supabase.storage
        .from(BUCKET)
        .upload(path, file, { contentType: type, upsert: false });
      if (error) throw new Error(error.message);
      try {
        await api<Attachment>(`/tasks/${task.id}/attachments`, {
          method: 'POST',
          body: { path, fileName: file.name, mimeType: type, sizeBytes: file.size },
        });
      } catch (err) {
        await supabase.storage.from(BUCKET).remove([path]);
        throw err;
      }
      toast.success(`${file.name} uploaded`);
    } catch (err) {
      if (err instanceof ApiError && err.isPlanLimit) showUpgrade(err);
      else toast.error(`${file.name}: ${errorMessage(err)}`);
    } finally {
      setUploading((u) => u.filter((n) => n !== file.name));
      void qc.invalidateQueries({ queryKey: key });
      invalidate(task);
    }
  };

  const uploadFiles = (files: FileList | null) => {
    if (!files) return;
    for (const f of Array.from(files)) void uploadOne(f);
  };

  const onDrop = (e: DragEvent) => {
    e.preventDefault();
    setDragOver(false);
    if (canUpload) uploadFiles(e.dataTransfer.files);
  };

  return (
    <div className="space-y-4">
      {canUpload ? (
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setDragOver(true);
          }}
          onDragLeave={() => {
            setDragOver(false);
          }}
          onDrop={onDrop}
          className={cn(
            'flex flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed p-6 text-center text-sm transition-colors',
            dragOver ? 'border-brand-500 bg-brand-50 dark:bg-brand-500/10' : 'border-border',
          )}
        >
          <Upload className="size-6 text-fg-muted" aria-hidden />
          <p>
            Drag files here, or{' '}
            <button
              type="button"
              className="font-medium text-brand-600 hover:underline"
              onClick={() => inputRef.current?.click()}
            >
              choose files
            </button>
          </p>
          <p className="text-xs text-fg-muted">
            Documents, images, spreadsheets, archives — up to {formatBytes(MAX_ATTACHMENT_BYTES)}{' '}
            each. Files are private to people who can see this task.
          </p>
          <input
            ref={inputRef}
            type="file"
            multiple
            className="sr-only"
            aria-label="Upload files"
            onChange={(e) => {
              uploadFiles(e.target.files);
              e.target.value = '';
            }}
          />
        </div>
      ) : null}
      {uploading.length > 0 ? (
        <ul className="space-y-1 text-sm">
          {uploading.map((n) => (
            <li key={n} className="flex items-center gap-2 text-fg-muted">
              <Spinner /> Uploading {n}…
            </li>
          ))}
        </ul>
      ) : null}
      {list.isPending ? (
        <PageLoader />
      ) : list.error ? (
        <ErrorState error={errorMessage(list.error)} retry={() => void list.refetch()} />
      ) : list.data.length === 0 ? (
        <p className="flex items-center gap-2 text-sm text-fg-muted">
          <Paperclip className="size-4" aria-hidden /> No files attached yet.
        </p>
      ) : (
        <ul className="divide-y divide-border rounded-xl border border-border">
          {list.data.map((a) => {
            const Icon = iconFor(a.mimeType);
            const mine = a.uploadedBy === user?.id;
            return (
              <li key={a.id} className="flex items-center gap-3 px-3 py-2.5 text-sm">
                <Icon className="size-5 shrink-0 text-brand-600" aria-hidden />
                <div className="min-w-0 flex-1">
                  <button
                    type="button"
                    className="block max-w-full truncate text-left font-medium hover:underline"
                    onClick={() => void openFile(a, false)}
                  >
                    {a.fileName}
                  </button>
                  <span className="text-xs text-fg-muted">
                    {formatBytes(a.sizeBytes)} · {a.uploaderName ?? 'Someone'} ·{' '}
                    {timeAgo(a.createdAt)}
                  </span>
                </div>
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label={`Download ${a.fileName}`}
                  onClick={() => void openFile(a, true)}
                >
                  <Download aria-hidden />
                </Button>
                {mine || canManageAll ? (
                  <Button
                    variant="ghost"
                    size="icon"
                    aria-label={`Remove ${a.fileName}`}
                    onClick={() => {
                      void confirmAction({
                        title: `Remove ${a.fileName}?`,
                        description: 'The file is removed from this task.',
                        confirmLabel: 'Remove file',
                      }).then((ok) => {
                        if (ok) remove.mutate(a);
                      });
                    }}
                  >
                    <Trash2 aria-hidden />
                  </Button>
                ) : null}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

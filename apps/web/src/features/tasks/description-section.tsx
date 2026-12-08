import { emptyDoc, type RichTextNode } from '@taskforge/shared';
import { useMutation } from '@tanstack/react-query';
import { History, RotateCcw } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { ErrorState } from '@/components/ui/misc';
import { PageLoader } from '@/components/ui/spinner';
import { ApiError, api, errorMessage } from '@/lib/api';
import type { TaskDetail } from '@/lib/types';
import { timeAgo } from '@/lib/utils';
import { RichTextEditor, RichTextView } from '../editor/rich-text-editor';
import { useDescriptionVersions, useInvalidateTask, useUpdateTask } from './hooks';

type SaveState = 'idle' | 'dirty' | 'saving' | 'saved' | 'conflict' | 'error';

const SAVE_LABELS: Record<SaveState, string> = {
  idle: '',
  dirty: 'Unsaved changes',
  saving: 'Saving…',
  saved: 'All changes saved',
  conflict: 'Someone else edited this description',
  error: 'Could not save',
};

/** Autosaves after a pause in typing; every save becomes a restorable version. */
export function DescriptionSection({ task, editable }: { task: TaskDetail; editable: boolean }) {
  const [draft, setDraft] = useState<RichTextNode | null>(null);
  const [state, setState] = useState<SaveState>('idle');
  const [resetKey, setResetKey] = useState(0);
  const [historyOpen, setHistoryOpen] = useState(false);
  const update = useUpdateTask(task);
  const saveRef = useRef(update.mutate);
  useEffect(() => {
    saveRef.current = update.mutate;
  }, [update.mutate]);

  useEffect(() => {
    if (!draft) return;
    const timer = setTimeout(() => {
      setState('saving');
      saveRef.current(
        { description: draft },
        {
          onSuccess: () => {
            setDraft(null);
            setState('saved');
          },
          onError: (err) => {
            setState(err instanceof ApiError && err.status === 409 ? 'conflict' : 'error');
          },
        },
      );
    }, 1200);
    return () => {
      clearTimeout(timer);
    };
  }, [draft]);

  useEffect(() => {
    if (!draft) return;
    const warn = (e: BeforeUnloadEvent) => {
      e.preventDefault();
    };
    window.addEventListener('beforeunload', warn);
    return () => {
      window.removeEventListener('beforeunload', warn);
    };
  }, [draft]);

  return (
    <section aria-labelledby="desc-heading" className="space-y-2">
      <div className="flex items-center gap-2">
        <h2 id="desc-heading" className="font-semibold">
          Description
        </h2>
        <span
          role="status"
          className={
            state === 'conflict' || state === 'error'
              ? 'text-xs text-danger'
              : 'text-xs text-fg-muted'
          }
        >
          {SAVE_LABELS[state]}
        </span>
        {state === 'conflict' ? (
          <Button
            size="sm"
            variant="secondary"
            onClick={() => {
              setDraft(null);
              setState('idle');
              setResetKey((k) => k + 1);
            }}
          >
            Load latest
          </Button>
        ) : null}
        <Button
          size="sm"
          variant="ghost"
          className="ml-auto"
          onClick={() => {
            setHistoryOpen(true);
          }}
        >
          <History aria-hidden /> History
        </Button>
      </div>
      {editable ? (
        <RichTextEditor
          label="Task description"
          placeholder="Describe the goal, context and acceptance criteria…"
          value={task.description ?? emptyDoc()}
          resetKey={resetKey}
          onChange={(doc) => {
            setDraft(doc);
            setState('dirty');
          }}
        />
      ) : task.description ? (
        <div className="rounded-lg border border-border p-3">
          <RichTextView value={task.description} />
        </div>
      ) : (
        <p className="text-sm text-fg-muted">No description.</p>
      )}
      <VersionHistoryDialog
        task={task}
        open={historyOpen}
        onOpenChange={setHistoryOpen}
        canRestore={editable}
        onRestored={() => {
          setDraft(null);
          setState('idle');
          setResetKey((k) => k + 1);
        }}
      />
    </section>
  );
}

function VersionHistoryDialog({
  task,
  open,
  onOpenChange,
  canRestore,
  onRestored,
}: {
  task: TaskDetail;
  open: boolean;
  onOpenChange: (o: boolean) => void;
  canRestore: boolean;
  onRestored: () => void;
}) {
  const versions = useDescriptionVersions(task.id, open);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const invalidate = useInvalidateTask();
  const restore = useMutation({
    mutationFn: (versionId: string) =>
      api<TaskDetail>(`/tasks/${task.id}/description-versions/${versionId}/restore`, {
        method: 'POST',
      }),
    onSuccess: (updated) => {
      invalidate(updated);
      toast.success('Description restored. The previous text is kept in history.');
      onOpenChange(false);
      onRestored();
    },
  });
  const list = versions.data ?? [];
  const selected = list.find((v) => v.id === selectedId) ?? list[0];

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title="Description history"
      className="max-w-4xl"
    >
      {versions.isPending ? (
        <PageLoader />
      ) : versions.error ? (
        <ErrorState error={errorMessage(versions.error)} />
      ) : list.length === 0 ? (
        <p className="text-sm text-fg-muted">No saved versions yet.</p>
      ) : (
        <div className="grid gap-4 md:grid-cols-[14rem_1fr]">
          <ul className="max-h-[60vh] space-y-1 overflow-y-auto" aria-label="Versions">
            {list.map((v, i) => (
              <li key={v.id}>
                <button
                  type="button"
                  aria-current={selected?.id === v.id}
                  onClick={() => {
                    setSelectedId(v.id);
                  }}
                  className="w-full rounded-md px-2 py-1.5 text-left text-sm hover:bg-surface-muted aria-[current=true]:bg-surface-muted"
                >
                  <span className="block font-medium">
                    {i === 0 ? 'Current version' : timeAgo(v.updatedAt)}
                  </span>
                  <span className="block text-xs text-fg-muted">
                    {v.authorName ?? 'Unknown'} · {new Date(v.updatedAt).toLocaleString()}
                  </span>
                </button>
              </li>
            ))}
          </ul>
          <div className="min-w-0 space-y-3">
            <div className="max-h-[52vh] overflow-y-auto rounded-lg border border-border p-3">
              {selected ? <RichTextView value={selected.content} /> : null}
            </div>
            {canRestore && selected && selected.id !== list[0]?.id ? (
              <Button
                loading={restore.isPending}
                onClick={() => {
                  restore.mutate(selected.id);
                }}
              >
                <RotateCcw aria-hidden /> Restore this version
              </Button>
            ) : null}
          </div>
        </div>
      )}
    </Dialog>
  );
}

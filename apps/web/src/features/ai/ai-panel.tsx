import {
  AI_QUICK_ACTION_LABELS,
  AI_QUICK_ACTIONS,
  formatRemaining,
  markdownToDoc,
  type AiQuickAction,
  type AiSuggestion,
  type UsageSummary,
} from '@taskforge/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Bot,
  CircleAlert,
  Globe,
  Lock,
  Plus,
  Send,
  Sparkles,
  Square,
  Trash2,
  X,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { NativeSelect, Textarea } from '@/components/ui/input';
import { Badge, ErrorState } from '@/components/ui/misc';
import { Spinner } from '@/components/ui/spinner';
import { ApiError, api, apiStream, errorMessage } from '@/lib/api';
import { qk } from '@/lib/query';
import type { AiConversation, AiMessage, TaskDetail, WorkflowConfig } from '@/lib/types';
import { useUpgrade } from '@/lib/upgrade';
import { cn } from '@/lib/utils';
import { useAuth } from '../auth/auth-context';
import { RichTextView } from '../editor/rich-text-editor';
import { useInvalidateTask } from '../tasks/hooks';
import { useResolutionDraft } from '../tasks/resolution-draft';
import { useEntitlements } from '../workspaces/hooks';

const PRIMARY_ACTIONS: AiQuickAction[] = [
  'explain',
  'implementation_steps',
  'generate_subtasks',
  'generate_checklist',
  'next_step',
];

function Markdown({ text }: { text: string }) {
  return <RichTextView value={markdownToDoc(text)} className="text-sm" />;
}

function suggestionTitle(s: AiSuggestion): string {
  switch (s.kind) {
    case 'subtasks':
      return `Create ${s.items.length} subtask${s.items.length === 1 ? '' : 's'}`;
    case 'checklist':
      return `Add ${s.items.length} checklist item${s.items.length === 1 ? '' : 's'}`;
    case 'comment':
      return 'Post a comment';
    case 'description':
      return 'Replace the description';
    case 'resolution':
      return 'Use as resolution draft';
    case 'priority':
      return 'Change priority';
  }
}

function SuggestionPreview({ s, config }: { s: AiSuggestion; config: WorkflowConfig | undefined }) {
  switch (s.kind) {
    case 'subtasks':
      return (
        <ul className="list-disc space-y-0.5 pl-5 text-sm">
          {s.items.map((i, n) => (
            <li key={n}>{i.title}</li>
          ))}
        </ul>
      );
    case 'checklist':
      return (
        <ul className="space-y-0.5 text-sm">
          {s.items.map((i, n) => (
            <li key={n}>☐ {i.text}</li>
          ))}
        </ul>
      );
    case 'priority':
      return (
        <p className="text-sm">
          New priority:{' '}
          <strong>
            {config?.priorities.find((p) => p.key === s.priorityKey)?.name ?? s.priorityKey}
          </strong>
        </p>
      );
    default:
      return (
        <div className="max-h-80 overflow-y-auto rounded-md border border-border p-2">
          <Markdown text={s.markdown} />
        </div>
      );
  }
}

/**
 * Nothing the AI proposes changes the task until the user opens the preview and
 * confirms. The server re-checks that the suggestion is exactly one it produced.
 */
function SuggestionCard({
  s,
  messageId,
  task,
  config,
  onOpenResolution,
}: {
  s: AiSuggestion;
  messageId: string;
  task: TaskDetail;
  config: WorkflowConfig | undefined;
  onOpenResolution: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [applied, setApplied] = useState(false);
  const invalidate = useInvalidateTask();
  const qc = useQueryClient();
  const setDraft = useResolutionDraft((st) => st.setDraft);
  const apply = useMutation({
    mutationFn: () =>
      api<unknown>(`/tasks/${task.id}/ai/apply`, {
        method: 'POST',
        body: { messageId, suggestion: s },
      }),
    onSuccess: () => {
      invalidate(task);
      void qc.invalidateQueries({ queryKey: qk.comments(task.id) });
      setApplied(true);
      setOpen(false);
      if (s.kind === 'resolution') {
        setDraft(task.id, markdownToDoc(s.markdown));
        onOpenResolution();
        toast.success('Draft added to the resolution form. Review it before submitting.');
      } else {
        toast.success('Applied');
      }
    },
  });
  return (
    <div className="rounded-lg border border-brand-500/30 bg-brand-50/40 p-2 dark:bg-brand-500/10">
      <div className="flex items-center gap-2 text-sm">
        <Sparkles className="size-4 text-brand-600" aria-hidden />
        <span className="flex-1 font-medium">{suggestionTitle(s)}</span>
        {applied ? (
          <Badge>Applied</Badge>
        ) : (
          <Button
            size="sm"
            variant="secondary"
            onClick={() => {
              setOpen(true);
            }}
          >
            Review
          </Button>
        )}
      </div>
      <Dialog
        open={open}
        onOpenChange={setOpen}
        title={suggestionTitle(s)}
        description={
          s.kind === 'description'
            ? 'This replaces the current description. The current text stays in the description history and can be restored.'
            : s.kind === 'resolution'
              ? 'The text is placed in the resolution form; nothing is submitted until you submit it.'
              : 'Review the AI suggestion. It is applied only when you confirm, and the activity log records it as an AI-assisted change.'
        }
        footer={
          <>
            <Button
              variant="secondary"
              onClick={() => {
                setOpen(false);
              }}
            >
              Cancel
            </Button>
            <Button
              loading={apply.isPending}
              onClick={() => {
                apply.mutate();
              }}
            >
              Confirm and apply
            </Button>
          </>
        }
      >
        <SuggestionPreview s={s} config={config} />
      </Dialog>
    </div>
  );
}

interface AiStatus {
  available: boolean;
  reasons: { code: string; message: string }[];
  usage: UsageSummary | null;
}

interface LiveReply {
  text: string;
  pendingUser: string;
}

export function AiPanel({
  task,
  config,
  onClose,
  onOpenResolution,
}: {
  task: TaskDetail;
  config: WorkflowConfig | undefined;
  onClose: () => void;
  onOpenResolution: () => void;
}) {
  const { user } = useAuth();
  const qc = useQueryClient();
  const showUpgrade = useUpgrade((s) => s.show);
  const entitlements = useEntitlements(task.workspaceId);
  const status = useQuery({
    queryKey: ['ai-status', task.workspaceId],
    staleTime: 30_000,
    queryFn: () => api<AiStatus>(`/workspaces/${task.workspaceId}/ai/status`),
  });
  const [usage, setUsage] = useState<UsageSummary | null>(null);
  const [conversationId, setConversationId] = useState<string | null>(null);
  const [input, setInput] = useState('');
  const [live, setLive] = useState<LiveReply | null>(null);
  const [newShared, setNewShared] = useState(false);
  const abortRef = useRef<AbortController | null>(null);
  const bottomRef = useRef<HTMLDivElement>(null);

  const conversations = useQuery({
    queryKey: qk.conversations(task.id),
    queryFn: () => api<AiConversation[]>(`/tasks/${task.id}/ai/conversations`),
  });
  const activeId = conversationId ?? conversations.data?.[0]?.id ?? null;
  const active = conversations.data?.find((c) => c.id === activeId);
  const messages = useQuery({
    queryKey: qk.messages(activeId ?? 'none'),
    enabled: activeId !== null,
    queryFn: () => api<AiMessage[]>(`/ai/conversations/${activeId ?? ''}/messages`),
  });

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ block: 'end' });
  }, [messages.data, live?.text]);

  useEffect(
    () => () => {
      abortRef.current?.abort();
    },
    [],
  );

  const createConversation = async (): Promise<string> => {
    const conv = await api<AiConversation>(`/tasks/${task.id}/ai/conversations`, {
      method: 'POST',
      body: { visibility: newShared ? 'shared' : 'private' },
    });
    await qc.invalidateQueries({ queryKey: qk.conversations(task.id) });
    setConversationId(conv.id);
    return conv.id;
  };

  const updateConversation = useMutation({
    mutationFn: (v: { id: string; body: { visibility?: 'private' | 'shared'; deleted?: true } }) =>
      api<undefined>(`/ai/conversations/${v.id}`, { method: 'PATCH', body: v.body }),
    onSuccess: (_r, v) => {
      if (v.body.deleted) setConversationId(null);
      void qc.invalidateQueries({ queryKey: qk.conversations(task.id) });
    },
  });

  const send = async (body: { content?: string; quickAction?: AiQuickAction }) => {
    if (live) return;
    const label = body.quickAction
      ? AI_QUICK_ACTION_LABELS[body.quickAction]
      : (body.content ?? '');
    setLive({ text: '', pendingUser: label });
    setInput('');
    const controller = new AbortController();
    abortRef.current = controller;
    let convId = activeId;
    try {
      convId ??= await createConversation();
      for await (const event of apiStream(
        `/ai/conversations/${convId}/messages`,
        body,
        controller.signal,
      )) {
        if (event.type === 'delta' && typeof event.text === 'string') {
          const delta = event.text;
          setLive((l) => (l ? { ...l, text: l.text + delta } : l));
        } else if (event.type === 'done') {
          setUsage((event.usage as UsageSummary | undefined) ?? null);
        } else if (event.type === 'error') {
          toast.error(typeof event.message === 'string' ? event.message : 'The AI request failed.');
        }
      }
    } catch (err) {
      if (controller.signal.aborted) {
        toast.message('Stopped');
      } else if (err instanceof ApiError && err.isPlanLimit) {
        showUpgrade(err);
      } else {
        toast.error(errorMessage(err));
      }
    } finally {
      abortRef.current = null;
      setLive(null);
      if (convId) await qc.invalidateQueries({ queryKey: qk.messages(convId) });
      void qc.invalidateQueries({ queryKey: qk.entitlements(task.workspaceId) });
      void qc.invalidateQueries({ queryKey: qk.conversations(task.id) });
    }
  };

  const summary = usage ?? entitlements.data?.usage.aiRequests ?? null;
  const own = active?.ownerId === user?.id;
  const unavailable = status.data && !status.data.available ? status.data.reasons : null;
  const blocked = live !== null || Boolean(unavailable);

  return (
    <aside
      aria-label="AI assistant"
      className="flex h-full flex-col border-l border-border bg-surface"
    >
      <header className="flex items-center gap-2 border-b border-border px-3 py-2">
        <Bot className="size-5 text-brand-600" aria-hidden />
        <h2 className="font-semibold">AI assistant</h2>
        <Button
          variant="ghost"
          size="icon"
          className="ml-auto"
          aria-label="Close AI assistant"
          onClick={onClose}
        >
          <X aria-hidden />
        </Button>
      </header>

      <div className="flex items-center gap-2 border-b border-border px-3 py-2">
        <label htmlFor="ai-conversation" className="sr-only">
          Conversation
        </label>
        <NativeSelect
          id="ai-conversation"
          className="h-8 flex-1 text-xs"
          value={activeId ?? ''}
          disabled={live !== null}
          onChange={(e) => {
            setConversationId(e.target.value || null);
          }}
        >
          {(conversations.data ?? []).length === 0 ? (
            <option value="">New conversation</option>
          ) : null}
          {(conversations.data ?? []).map((c) => (
            <option key={c.id} value={c.id}>
              {c.visibility === 'shared' ? '🌐 ' : '🔒 '}
              {c.title ?? new Date(c.createdAt).toLocaleString()}{' '}
              {c.ownerId === user?.id ? '' : `· ${c.ownerName ?? ''}`}
            </option>
          ))}
        </NativeSelect>
        <Button
          variant="ghost"
          size="icon"
          aria-label="Start a new conversation"
          disabled={live !== null}
          onClick={() => {
            void createConversation().catch((err: unknown) => toast.error(errorMessage(err)));
          }}
        >
          <Plus aria-hidden />
        </Button>
        {active && own ? (
          <>
            <Button
              variant="ghost"
              size="icon"
              aria-label={
                active.visibility === 'shared'
                  ? 'Make private'
                  : 'Share with people who can see this task'
              }
              title={
                active.visibility === 'shared'
                  ? 'Shared with the team — click to make private'
                  : 'Private — click to share'
              }
              onClick={() => {
                updateConversation.mutate({
                  id: active.id,
                  body: { visibility: active.visibility === 'shared' ? 'private' : 'shared' },
                });
              }}
            >
              {active.visibility === 'shared' ? <Globe aria-hidden /> : <Lock aria-hidden />}
            </Button>
            <Button
              variant="ghost"
              size="icon"
              aria-label="Delete conversation"
              onClick={() => {
                if (window.confirm('Delete this conversation?'))
                  updateConversation.mutate({ id: active.id, body: { deleted: true } });
              }}
            >
              <Trash2 aria-hidden />
            </Button>
          </>
        ) : null}
      </div>
      {!activeId ? (
        <label className="flex items-center gap-2 border-b border-border px-3 py-1.5 text-xs text-fg-muted">
          <input
            type="checkbox"
            checked={newShared}
            onChange={(e) => {
              setNewShared(e.target.checked);
            }}
          />
          Share the new conversation with people who can see this task
        </label>
      ) : null}

      <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-3" aria-live="polite">
        {unavailable ? (
          <div
            role="alert"
            className="rounded-lg border border-warning/60 bg-warning/10 p-3 text-sm"
          >
            <p className="mb-1 flex items-center gap-1.5 font-medium">
              <CircleAlert className="size-4 text-warning" aria-hidden /> AI isn’t available right
              now
            </p>
            <ul className="list-disc space-y-1 pl-5 text-fg-muted">
              {unavailable.map((r) => (
                <li key={r.code}>{r.message}</li>
              ))}
            </ul>
          </div>
        ) : null}
        {messages.error ? <ErrorState error={errorMessage(messages.error)} /> : null}
        {(messages.data ?? []).length === 0 && !live ? (
          <div className="space-y-2 text-sm text-fg-muted">
            <p>
              Ask about this task. The assistant sees only what you can see, and it never changes
              anything without your confirmation.
            </p>
          </div>
        ) : null}
        {(messages.data ?? []).map((m) =>
          m.role === 'user' ? (
            <div
              key={m.id}
              className="ml-6 rounded-lg bg-brand-600 px-3 py-2 text-sm whitespace-pre-wrap text-white"
            >
              {m.quickAction ? AI_QUICK_ACTION_LABELS[m.quickAction as AiQuickAction] : m.content}
            </div>
          ) : (
            <div key={m.id} className="space-y-2">
              {m.content ? <Markdown text={m.content} /> : null}
              {m.status === 'failed' ? (
                <p className="text-sm text-danger">
                  This reply failed. You were not charged for it.
                </p>
              ) : null}
              {m.status === 'cancelled' ? <p className="text-xs text-fg-muted">Stopped.</p> : null}
              {m.suggestions.map((s, i) => (
                <SuggestionCard
                  key={i}
                  s={s}
                  messageId={m.id}
                  task={task}
                  config={config}
                  onOpenResolution={onOpenResolution}
                />
              ))}
            </div>
          ),
        )}
        {live ? (
          <>
            <div className="ml-6 rounded-lg bg-brand-600 px-3 py-2 text-sm whitespace-pre-wrap text-white">
              {live.pendingUser}
            </div>
            <div>
              {live.text ? (
                <Markdown text={live.text.replace(/```taskforge-suggestion[\s\S]*$/, '')} />
              ) : (
                <Spinner label="Thinking…" />
              )}
            </div>
          </>
        ) : null}
        <div ref={bottomRef} />
      </div>

      <div className="space-y-2 border-t border-border p-3">
        <div className="flex flex-wrap gap-1">
          {PRIMARY_ACTIONS.map((a) => (
            <button
              key={a}
              type="button"
              disabled={blocked}
              onClick={() => void send({ quickAction: a })}
              className="rounded-full border border-border px-2 py-0.5 text-xs hover:bg-surface-muted disabled:opacity-50"
            >
              {AI_QUICK_ACTION_LABELS[a]}
            </button>
          ))}
          <label htmlFor="ai-more" className="sr-only">
            More quick actions
          </label>
          <select
            id="ai-more"
            className="rounded-full border border-border bg-surface px-2 py-0.5 text-xs"
            value=""
            disabled={blocked}
            onChange={(e) => {
              const value = e.target.value as AiQuickAction;
              if (AI_QUICK_ACTIONS.includes(value)) void send({ quickAction: value });
            }}
          >
            <option value="">More…</option>
            {AI_QUICK_ACTIONS.filter(
              (a) => !PRIMARY_ACTIONS.includes(a) && a !== 'analyze_attachments',
            ).map((a) => (
              <option key={a} value={a}>
                {AI_QUICK_ACTION_LABELS[a]}
              </option>
            ))}
          </select>
        </div>
        <form
          className="flex items-end gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            if (input.trim()) void send({ content: input.trim() });
          }}
        >
          <label htmlFor="ai-input" className="sr-only">
            Message the AI assistant
          </label>
          <Textarea
            id="ai-input"
            disabled={Boolean(unavailable)}
            className="max-h-40 min-h-10 flex-1 resize-none"
            rows={2}
            placeholder="Ask anything about this task…"
            value={input}
            maxLength={8000}
            onChange={(e) => {
              setInput(e.target.value);
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                if (input.trim()) void send({ content: input.trim() });
              }
            }}
          />
          {live ? (
            <Button
              variant="secondary"
              size="icon"
              aria-label="Stop generating"
              onClick={() => {
                abortRef.current?.abort();
              }}
            >
              <Square aria-hidden />
            </Button>
          ) : (
            <Button type="submit" size="icon" aria-label="Send" disabled={!input.trim() || blocked}>
              <Send aria-hidden />
            </Button>
          )}
        </form>
        {summary ? (
          <p className={cn('text-xs', summary.remaining === 0 ? 'text-danger' : 'text-fg-muted')}>
            {formatRemaining(summary, 'AI requests')} this month
          </p>
        ) : null}
      </div>
    </aside>
  );
}

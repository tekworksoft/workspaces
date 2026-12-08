import {
  AI_QUICK_ACTION_LABELS,
  AI_QUICK_ACTIONS,
  formatRemaining,
  markdownToDoc,
  type AiDocument,
  type AiQuickAction,
  type AiSuggestion,
  type UsageSummary,
} from '@taskforge/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  BookOpen,
  Bot,
  Bug,
  CircleAlert,
  FlaskConical,
  Globe,
  Lightbulb,
  ListChecks,
  ListTree,
  Lock,
  NotebookPen,
  Paperclip,
  Plus,
  Route,
  ScanSearch,
  Send,
  Sparkles,
  Square,
  Trash2,
  TrendingUp,
  Wand2,
  X,
} from 'lucide-react';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { Badge, ErrorState } from '@/components/ui/misc';
import { Select } from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { Tooltip } from '@/components/ui/tooltip';
import { confirmAction } from '@/lib/confirm';
import { ApiError, api, apiStream, errorMessage } from '@/lib/api';
import { qk } from '@/lib/query';
import type { AiConversation, AiMessage, Member, TaskDetail, WorkflowConfig } from '@/lib/types';
import { cn } from '@/lib/utils';
import { useUpgrade } from '@/lib/upgrade';
import { useAuth } from '../auth/auth-context';
import { RichTextView } from '../editor/rich-text-editor';
import { useInvalidateTask } from '../tasks/hooks';
import { useResolutionDraft } from '../tasks/resolution-draft';
import { useEntitlements, useMembers } from '../workspaces/hooks';
import { collectDocuments, useReadableAttachments } from './attachment-documents';

const ACTION_ICONS: Record<AiQuickAction, ReactNode> = {
  explain: <BookOpen />,
  how_to_complete: <Route />,
  implementation_steps: <ListTree />,
  analyze_attachments: <Paperclip />,
  generate_subtasks: <ListTree />,
  generate_checklist: <ListChecks />,
  find_issues: <Bug />,
  suggest_solution: <Lightbulb />,
  generate_test_cases: <FlaskConical />,
  review_work: <ScanSearch />,
  write_resolution: <NotebookPen />,
  summarize_progress: <TrendingUp />,
  next_step: <Wand2 />,
};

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
    case 'update': {
      const n = Object.keys(s.changes).length;
      return `Update ${String(n)} field${n === 1 ? '' : 's'}`;
    }
    case 'checklist_done':
      return `Update ${String(s.items.length)} checklist item${s.items.length === 1 ? '' : 's'}`;
  }
}

const FIELD_LABELS: Record<string, string> = {
  title: 'Title',
  statusKey: 'Status',
  priorityKey: 'Priority',
  typeKey: 'Type',
  startDate: 'Start date',
  dueDate: 'Due date',
  storyPoints: 'Story points',
  estimateHours: 'Estimate (hours)',
  labels: 'Labels',
  assigneeEmails: 'Assignees',
};

/** Current and proposed values of every field an "update" proposal touches. */
function UpdateDiff({
  changes,
  task,
  config,
  members,
}: {
  changes: Extract<AiSuggestion, { kind: 'update' }>['changes'];
  task: TaskDetail;
  config: WorkflowConfig | undefined;
  members: Member[];
}) {
  const nameOf = (list: { key: string; name: string }[] | undefined, key: string) =>
    list?.find((x) => x.key === key)?.name ?? key;
  const show = (v: unknown): string => {
    if (v === null || v === undefined) return '—';
    if (Array.isArray(v)) return v.length === 0 ? '—' : v.map((x) => show(x)).join(', ');
    if (typeof v === 'string') return v;
    if (typeof v === 'number' || typeof v === 'boolean') return String(v);
    return JSON.stringify(v);
  };
  const rows = Object.entries(changes).map(([field, next]) => {
    let before: string;
    let after: string;
    switch (field) {
      case 'statusKey':
        before = nameOf(config?.statuses, task.statusKey);
        after = nameOf(config?.statuses, String(next));
        break;
      case 'priorityKey':
        before = nameOf(config?.priorities, task.priorityKey);
        after = nameOf(config?.priorities, String(next));
        break;
      case 'typeKey':
        before = nameOf(config?.types, task.typeKey);
        after = nameOf(config?.types, String(next));
        break;
      case 'estimateHours':
        before = show(task.estimateMinutes === null ? null : task.estimateMinutes / 60);
        after = show(next);
        break;
      case 'assigneeEmails':
        before = show(task.assignees.map((a) => a.displayName));
        after = show(
          (next as string[]).map(
            (e) => members.find((m) => m.email.toLowerCase() === e.toLowerCase())?.displayName ?? e,
          ),
        );
        break;
      default:
        before = show((task as unknown as Record<string, unknown>)[field]);
        after = show(next);
    }
    return { field, before, after };
  });
  return (
    <div className="overflow-hidden rounded-xl border border-border">
      <table className="w-full text-sm">
        <thead className="bg-surface-muted/70 text-left text-xs text-fg-muted">
          <tr>
            <th className="px-3 py-2 font-medium">Field</th>
            <th className="px-3 py-2 font-medium">Now</th>
            <th className="px-3 py-2 font-medium">After</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.field} className="border-t border-border">
              <td className="px-3 py-2 font-medium">{FIELD_LABELS[r.field] ?? r.field}</td>
              <td className="px-3 py-2 text-fg-muted line-through decoration-fg-muted/40">
                {r.before}
              </td>
              <td className="px-3 py-2 font-medium text-success">{r.after}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function SuggestionPreview({
  s,
  config,
  task,
  members,
}: {
  s: AiSuggestion;
  config: WorkflowConfig | undefined;
  task: TaskDetail;
  members: Member[];
}) {
  switch (s.kind) {
    case 'update':
      return <UpdateDiff changes={s.changes} task={task} config={config} members={members} />;
    case 'checklist_done':
      return (
        <ul className="space-y-1 text-sm">
          {s.items.map((i, n) => (
            <li key={n} className="flex items-center gap-2">
              <span
                className={cn(
                  'flex size-4 items-center justify-center rounded border text-[10px]',
                  i.done ? 'border-success bg-success text-white' : 'border-border',
                )}
              >
                {i.done ? '✓' : ''}
              </span>
              <span className={cn(i.done && 'text-fg-muted line-through')}>{i.text}</span>
            </li>
          ))}
        </ul>
      );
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
  const members = useMembers(task.workspaceId);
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
              : s.kind === 'update'
                ? 'Check each change. They are applied together with your permissions and the workflow rules, and the activity log records them as AI-assisted.'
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
        <SuggestionPreview s={s} config={config} task={task} members={members.data ?? []} />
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
  /** Shown before the first words arrive, e.g. while reading attachments. */
  phase?: string;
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
  const [readFiles, setReadFiles] = useState(true);
  const { readable } = useReadableAttachments(task.id);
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
    const withFiles =
      readable.length > 0 && (readFiles || body.quickAction === 'analyze_attachments');
    setLive({
      text: '',
      pendingUser: label,
      ...(withFiles
        ? {
            phase: `Reading ${String(readable.length)} file${readable.length === 1 ? '' : 's'}…`,
          }
        : {}),
    });
    setInput('');
    const controller = new AbortController();
    abortRef.current = controller;
    let convId = activeId;
    try {
      let documents: AiDocument[] = [];
      if (withFiles) {
        const collected = await collectDocuments(readable);
        documents = collected.documents;
        if (collected.failed.length > 0)
          toast.message(`Could not read: ${collected.failed.join(', ')}`);
        setLive((l) => (l ? { ...l, phase: 'Thinking…' } : l));
      }
      convId ??= await createConversation();
      for await (const event of apiStream(
        `/ai/conversations/${convId}/messages`,
        documents.length > 0 ? { ...body, documents } : body,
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
  const docUsage = entitlements.data?.usage.aiDocumentAnalyses ?? null;
  const own = active?.ownerId === user?.id;
  const unavailable = status.data && !status.data.available ? status.data.reasons : null;
  const blocked = live !== null || Boolean(unavailable);

  const convOptions = (conversations.data ?? []).map((c) => ({
    value: c.id,
    label: `${c.title ?? new Date(c.createdAt).toLocaleString()}${c.ownerId === user?.id ? '' : ` · ${c.ownerName ?? ''}`}`,
    icon: c.visibility === 'shared' ? <Globe /> : <Lock />,
  }));
  const hasMessages = (messages.data ?? []).length > 0 || live !== null;

  return (
    <aside
      aria-label="AI assistant"
      className="flex h-full flex-col border-l border-border bg-surface-raised shadow-[var(--shadow-lift)] xl:shadow-none"
    >
      <header className="relative overflow-hidden bg-gradient-to-br from-brand-600 via-brand-500 to-accent-500 px-4 pt-4 pb-3 text-white">
        <div
          className="pointer-events-none absolute -top-10 -right-10 size-32 rounded-full bg-white/15 blur-xl"
          aria-hidden
        />
        <div className="relative flex items-center gap-3">
          <span className="flex size-9 items-center justify-center rounded-xl bg-white/20 backdrop-blur">
            <Bot className="size-5" aria-hidden />
          </span>
          <div className="min-w-0 flex-1">
            <h2 className="leading-tight font-semibold">AI assistant</h2>
            <p className="truncate text-xs text-white/80">
              Knows this task · asks before it changes anything
            </p>
          </div>
          <button
            type="button"
            aria-label="Close AI assistant"
            onClick={onClose}
            className="rounded-lg p-1.5 text-white/80 hover:bg-white/15 hover:text-white"
          >
            <X className="size-5" aria-hidden />
          </button>
        </div>
        {summary && summary.limit !== null ? (
          <div className="relative mt-3">
            <div className="mb-1 flex justify-between text-[11px] text-white/85">
              <span>{formatRemaining(summary, 'AI requests')} this month</span>
            </div>
            <div
              className="h-1 overflow-hidden rounded-full bg-white/20"
              role="progressbar"
              aria-label="AI requests used"
              aria-valuenow={summary.used}
              aria-valuemin={0}
              aria-valuemax={summary.limit}
            >
              <div
                className="h-full rounded-full bg-white transition-[width]"
                style={{
                  width: `${Math.min(100, (summary.used / Math.max(summary.limit, 1)) * 100)}%`,
                }}
              />
            </div>
          </div>
        ) : null}
      </header>

      <div className="flex items-center gap-1.5 border-b border-border px-3 py-2">
        <div className="min-w-0 flex-1">
          {convOptions.length > 0 ? (
            <Select
              label="Conversation"
              size="sm"
              value={activeId ?? ''}
              disabled={live !== null}
              options={convOptions}
              onChange={(v) => {
                setConversationId(v || null);
              }}
            />
          ) : (
            <span className="px-1 text-sm text-fg-muted">New conversation</span>
          )}
        </div>
        <Tooltip content="New conversation">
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
        </Tooltip>
        {active && own ? (
          <>
            <Tooltip
              content={
                active.visibility === 'shared'
                  ? 'Shared with the team · click to make private'
                  : 'Private · click to share with the team'
              }
            >
              <Button
                variant="ghost"
                size="icon"
                aria-label={
                  active.visibility === 'shared'
                    ? 'Make private'
                    : 'Share with people who can see this task'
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
            </Tooltip>
            <Tooltip content="Delete conversation">
              <Button
                variant="ghost"
                size="icon"
                aria-label="Delete conversation"
                onClick={() => {
                  void confirmAction({
                    title: 'Delete this conversation?',
                    description: 'Its messages are removed from the list for everyone.',
                    confirmLabel: 'Delete',
                  }).then((ok) => {
                    if (ok) updateConversation.mutate({ id: active.id, body: { deleted: true } });
                  });
                }}
              >
                <Trash2 aria-hidden />
              </Button>
            </Tooltip>
          </>
        ) : null}
      </div>

      <div
        className="min-h-0 flex-1 space-y-4 overflow-y-auto bg-surface px-4 py-4"
        aria-live="polite"
      >
        {unavailable ? (
          <div
            role="alert"
            className="animate-fade-in rounded-2xl border border-warning/50 bg-warning/10 p-4 text-sm"
          >
            <p className="mb-1.5 flex items-center gap-1.5 font-semibold">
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

        {!hasMessages ? (
          <div className="animate-fade-up space-y-4 pt-2">
            <div className="text-center">
              <span className="mx-auto flex size-12 items-center justify-center rounded-2xl bg-gradient-to-br from-brand-500 to-accent-500 text-white shadow-[var(--shadow-glow)]">
                <Sparkles className="size-6" aria-hidden />
              </span>
              <p className="mt-3 font-semibold">How can I help with this task?</p>
              <p className="mt-1 text-sm text-fg-muted">
                I can see only what you can see, and I never change anything without your
                confirmation.
              </p>
            </div>
            <div className="grid grid-cols-2 gap-2">
              {PRIMARY_ACTIONS.map((a) => (
                <button
                  key={a}
                  type="button"
                  disabled={blocked}
                  onClick={() => void send({ quickAction: a })}
                  className="group flex flex-col items-start gap-1.5 rounded-xl border border-border bg-surface-raised p-3 text-left text-xs font-medium shadow-xs transition-all hover:-translate-y-0.5 hover:border-brand-300 hover:shadow-[var(--shadow-soft)] disabled:pointer-events-none disabled:opacity-50"
                >
                  <span className="text-brand-600 transition-transform group-hover:scale-110 [&_svg]:size-4">
                    {ACTION_ICONS[a]}
                  </span>
                  {AI_QUICK_ACTION_LABELS[a]}
                </button>
              ))}
            </div>
            {!activeId ? (
              <label className="flex items-center gap-2 text-xs text-fg-muted">
                <input
                  type="checkbox"
                  checked={newShared}
                  onChange={(e) => {
                    setNewShared(e.target.checked);
                  }}
                />
                Share this conversation with people who can see the task
              </label>
            ) : null}
          </div>
        ) : null}

        {(messages.data ?? []).map((m) =>
          m.role === 'user' ? (
            <div key={m.id} className="flex animate-fade-in justify-end">
              <div className="max-w-[85%] rounded-2xl rounded-br-md bg-gradient-to-br from-brand-500 to-brand-600 px-3.5 py-2 text-sm whitespace-pre-wrap text-white shadow-sm">
                {m.quickAction ? (
                  <span className="flex items-center gap-1.5 [&_svg]:size-3.5">
                    {ACTION_ICONS[m.quickAction as AiQuickAction]}
                    {AI_QUICK_ACTION_LABELS[m.quickAction as AiQuickAction]}
                  </span>
                ) : (
                  m.content
                )}
              </div>
            </div>
          ) : (
            <div key={m.id} className="flex animate-fade-in gap-2.5">
              <span className="mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-brand-500 to-accent-500 text-white">
                <Bot className="size-4" aria-hidden />
              </span>
              <div className="min-w-0 flex-1 space-y-2">
                {m.content ? (
                  <div className="rounded-2xl rounded-tl-md border border-border bg-surface-raised px-3.5 py-2.5 shadow-xs">
                    <Markdown text={m.content} />
                  </div>
                ) : null}
                {m.status === 'failed' ? (
                  <p className="flex items-center gap-1.5 rounded-xl bg-danger/10 px-3 py-2 text-sm text-danger">
                    <CircleAlert className="size-4 shrink-0" aria-hidden /> This reply failed. You
                    were not charged for it.
                  </p>
                ) : null}
                {m.status === 'cancelled' ? (
                  <p className="text-xs text-fg-muted">Stopped.</p>
                ) : null}
                {m.suggestions.map((sg, i) => (
                  <SuggestionCard
                    key={i}
                    s={sg}
                    messageId={m.id}
                    task={task}
                    config={config}
                    onOpenResolution={onOpenResolution}
                  />
                ))}
              </div>
            </div>
          ),
        )}
        {live ? (
          <>
            <div className="flex animate-fade-in justify-end">
              <div className="max-w-[85%] rounded-2xl rounded-br-md bg-gradient-to-br from-brand-500 to-brand-600 px-3.5 py-2 text-sm whitespace-pre-wrap text-white">
                {live.pendingUser}
              </div>
            </div>
            <div className="flex gap-2.5">
              <span className="mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-brand-500 to-accent-500 text-white">
                <Bot className="size-4" aria-hidden />
              </span>
              <div className="min-w-0 flex-1 rounded-2xl rounded-tl-md border border-border bg-surface-raised px-3.5 py-2.5 shadow-xs">
                {live.text ? (
                  <Markdown text={live.text.replace(/```taskforge-suggestion[\s\S]*$/, '')} />
                ) : (
                  <span
                    className="flex items-center gap-2 py-1"
                    aria-label={live.phase ?? 'Thinking'}
                  >
                    {live.phase ? (
                      <span className="text-xs text-fg-muted">{live.phase}</span>
                    ) : null}
                    {[0, 150, 300].map((d) => (
                      <span
                        key={d}
                        className="size-2 animate-bounce rounded-full bg-brand-400"
                        style={{ animationDelay: `${d}ms` }}
                      />
                    ))}
                  </span>
                )}
              </div>
            </div>
          </>
        ) : null}
        <div ref={bottomRef} />
      </div>

      <div className="space-y-2 border-t border-border bg-surface-raised p-3">
        {hasMessages ? (
          <div className="-mx-1 flex gap-1.5 overflow-x-auto px-1 pb-1">
            {PRIMARY_ACTIONS.map((a) => (
              <button
                key={a}
                type="button"
                disabled={blocked}
                onClick={() => void send({ quickAction: a })}
                className="flex shrink-0 items-center gap-1 rounded-full border border-border bg-surface px-2.5 py-1 text-xs whitespace-nowrap transition-colors hover:border-brand-300 hover:bg-brand-50 hover:text-brand-700 disabled:opacity-50 dark:hover:bg-brand-500/15 dark:hover:text-brand-100 [&_svg]:size-3.5"
              >
                {ACTION_ICONS[a]}
                {AI_QUICK_ACTION_LABELS[a]}
              </button>
            ))}
          </div>
        ) : null}
        <div className="flex items-center gap-2">
          <div className="min-w-0 flex-1">
            <Select
              label="More quick actions"
              size="sm"
              value=""
              placeholder="More actions…"
              disabled={blocked}
              options={AI_QUICK_ACTIONS.filter(
                (a) => !PRIMARY_ACTIONS.includes(a) && a !== 'analyze_attachments',
              ).map((a) => ({
                value: a,
                label: AI_QUICK_ACTION_LABELS[a],
                icon: ACTION_ICONS[a],
              }))}
              onChange={(v) => {
                const value = v as AiQuickAction;
                if (AI_QUICK_ACTIONS.includes(value)) void send({ quickAction: value });
              }}
            />
          </div>
        </div>
        {readable.length > 0 ? (
          <label className="flex items-center gap-2 rounded-xl bg-surface-muted/70 px-2.5 py-1.5 text-xs">
            <Switch
              label="Read attachments with each message"
              checked={readFiles}
              onChange={setReadFiles}
            />
            <Paperclip className="size-3.5 text-fg-muted" aria-hidden />
            <span className="flex-1">
              Read {readable.length} attachment{readable.length === 1 ? '' : 's'}
              {docUsage
                ? ` · ${docUsage.limit === null ? 'unlimited' : `${String(Math.max(docUsage.limit - docUsage.used, 0))} document analyses left`}`
                : ''}
            </span>
          </label>
        ) : null}
        <form
          className="flex items-end gap-2 rounded-2xl border border-border bg-surface p-1.5 shadow-xs transition-[border-color,box-shadow] focus-within:border-brand-500 focus-within:ring-4 focus-within:ring-brand-500/15"
          onSubmit={(e) => {
            e.preventDefault();
            if (input.trim()) void send({ content: input.trim() });
          }}
        >
          <label htmlFor="ai-input" className="sr-only">
            Message the AI assistant
          </label>
          <textarea
            id="ai-input"
            disabled={Boolean(unavailable)}
            className="field-sizing-content max-h-40 min-h-9 flex-1 resize-none bg-transparent px-2 py-1.5 text-sm outline-none placeholder:text-fg-muted disabled:opacity-60"
            rows={1}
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
              className="rounded-xl"
              aria-label="Stop generating"
              onClick={() => {
                abortRef.current?.abort();
              }}
            >
              <Square aria-hidden />
            </Button>
          ) : (
            <Button
              type="submit"
              size="icon"
              className="rounded-xl"
              aria-label="Send"
              disabled={!input.trim() || blocked}
            >
              <Send aria-hidden />
            </Button>
          )}
        </form>
        <p className="text-center text-[11px] text-fg-muted">
          Enter to send · Shift+Enter for a new line
        </p>
      </div>
    </aside>
  );
}

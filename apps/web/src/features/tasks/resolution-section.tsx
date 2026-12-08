import {
  DEFAULT_WORKFLOW_SETTINGS,
  emptyDoc,
  richTextToPlainText,
  type RichTextNode,
} from '@taskforge/shared';
import { useMutation } from '@tanstack/react-query';
import { CheckCircle2, CircleAlert, Plus, RotateCcw, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { Input, NativeSelect, Textarea } from '@/components/ui/input';
import { Badge, Card } from '@/components/ui/misc';
import { api } from '@/lib/api';
import type { Member, TaskDetail, WorkflowConfig } from '@/lib/types';
import { timeAgo } from '@/lib/utils';
import { useAuth } from '../auth/auth-context';
import { RichTextEditor, RichTextView } from '../editor/rich-text-editor';
import { useInvalidateTask } from './hooks';
import { useResolutionDraft } from './resolution-draft';

const STATE_LABEL = {
  submitted: 'Awaiting review',
  approved: 'Approved',
  changes_requested: 'Changes requested',
  superseded: 'Superseded',
} as const;

type LinkKind = 'pull_request' | 'commit' | 'document' | 'other';
interface LinkRow {
  kind: LinkKind;
  url: string;
}

const hasText = (doc: RichTextNode | null) => Boolean(doc && richTextToPlainText(doc).trim());

function ResolutionForm({
  task,
  onDone,
  settings,
}: {
  task: TaskDetail;
  onDone: () => void;
  settings: typeof DEFAULT_WORKFLOW_SETTINGS;
}) {
  const invalidate = useInvalidateTask();
  const take = useResolutionDraft((s) => s.take);
  const [summary, setSummary] = useState<RichTextNode>(
    () => useResolutionDraft.getState().drafts[task.id] ?? emptyDoc(),
  );
  const finish = () => {
    take(task.id);
    onDone();
  };
  const [rootCause, setRootCause] = useState<RichTextNode | null>(null);
  const [changes, setChanges] = useState<RichTextNode | null>(null);
  const [testing, setTesting] = useState<RichTextNode | null>(null);
  const [concerns, setConcerns] = useState<RichTextNode | null>(null);
  const [links, setLinks] = useState<LinkRow[]>([]);
  const [error, setError] = useState<string | null>(null);

  const submit = useMutation({
    mutationFn: () =>
      api<TaskDetail>(`/tasks/${task.id}/resolve`, {
        method: 'POST',
        body: {
          summary,
          ...(hasText(rootCause) && rootCause ? { rootCause } : {}),
          ...(hasText(changes) && changes ? { changes } : {}),
          ...(hasText(testing) && testing ? { testing } : {}),
          ...(hasText(concerns) && concerns ? { remainingConcerns: concerns } : {}),
          links: links
            .filter((l) => l.url.trim())
            .map((l) => ({ kind: l.kind, url: l.url.trim() })),
        },
      }),
    onSuccess: (updated) => {
      invalidate(updated);
      toast.success(
        settings.requireReviewerApproval
          ? 'Resolution submitted for review'
          : 'Resolution submitted',
      );
      finish();
    },
  });

  const onSubmit = () => {
    if (!hasText(summary)) {
      setError('Describe what was done.');
      return;
    }
    if (settings.requireTestingEvidence && !hasText(testing)) {
      setError('This workspace requires testing evidence. Describe how the work was verified.');
      return;
    }
    setError(null);
    submit.mutate();
  };

  return (
    <div className="space-y-4">
      <div className="space-y-1.5">
        <h3 className="text-sm font-medium">Summary of what was done *</h3>
        <RichTextEditor
          label="Resolution summary"
          compact
          value={summary}
          onChange={setSummary}
          placeholder="What changed and why…"
        />
      </div>
      <div className="space-y-1.5">
        <h3 className="text-sm font-medium">Root cause</h3>
        <RichTextEditor
          label="Root cause"
          compact
          value={rootCause}
          onChange={setRootCause}
          placeholder="Optional"
        />
      </div>
      <div className="space-y-1.5">
        <h3 className="text-sm font-medium">Changes made</h3>
        <RichTextEditor
          label="Changes made"
          compact
          value={changes}
          onChange={setChanges}
          placeholder="Optional"
        />
      </div>
      <div className="space-y-1.5">
        <h3 className="text-sm font-medium">
          Testing performed {settings.requireTestingEvidence ? '*' : ''}
        </h3>
        <RichTextEditor
          label="Testing performed"
          compact
          value={testing}
          onChange={setTesting}
          placeholder="How was this verified?"
        />
      </div>
      <div className="space-y-1.5">
        <h3 className="text-sm font-medium">Remaining concerns</h3>
        <RichTextEditor
          label="Remaining concerns"
          compact
          value={concerns}
          onChange={setConcerns}
          placeholder="Optional"
        />
      </div>
      <fieldset className="space-y-2">
        <legend className="text-sm font-medium">Links (pull requests, commits, documents)</legend>
        {links.map((link, i) => (
          <div key={i} className="flex gap-2">
            <label className="sr-only" htmlFor={`link-kind-${i}`}>
              Link type
            </label>
            <NativeSelect
              id={`link-kind-${i}`}
              className="w-36"
              value={link.kind}
              onChange={(e) => {
                const kind = e.target.value as LinkKind;
                setLinks((ls) => ls.map((l, j) => (j === i ? { ...l, kind } : l)));
              }}
            >
              <option value="pull_request">Pull request</option>
              <option value="commit">Commit</option>
              <option value="document">Document</option>
              <option value="other">Other</option>
            </NativeSelect>
            <label className="sr-only" htmlFor={`link-url-${i}`}>
              URL
            </label>
            <Input
              id={`link-url-${i}`}
              type="url"
              placeholder="https://"
              value={link.url}
              onChange={(e) => {
                const url = e.target.value;
                setLinks((ls) => ls.map((l, j) => (j === i ? { ...l, url } : l)));
              }}
            />
            <Button
              variant="ghost"
              size="icon"
              aria-label="Remove link"
              onClick={() => {
                setLinks((ls) => ls.filter((_, j) => j !== i));
              }}
            >
              <Trash2 aria-hidden />
            </Button>
          </div>
        ))}
        <Button
          variant="ghost"
          size="sm"
          onClick={() => {
            setLinks((ls) => [...ls, { kind: 'pull_request', url: '' }]);
          }}
        >
          <Plus aria-hidden /> Add link
        </Button>
      </fieldset>
      {error ? (
        <p role="alert" className="text-sm text-danger">
          {error}
        </p>
      ) : null}
      <div className="flex justify-end gap-2">
        <Button variant="secondary" onClick={finish}>
          Cancel
        </Button>
        <Button loading={submit.isPending} onClick={onSubmit}>
          Submit resolution
        </Button>
      </div>
    </div>
  );
}

function ReviewControls({ task }: { task: TaskDetail }) {
  const invalidate = useInvalidateTask();
  const [comment, setComment] = useState('');
  const review = useMutation({
    mutationFn: (decision: 'approve' | 'request_changes') =>
      api<TaskDetail>(`/tasks/${task.id}/review`, {
        method: 'POST',
        body: {
          decision,
          ...(comment.trim()
            ? {
                comment: {
                  type: 'doc',
                  content: [
                    { type: 'paragraph', content: [{ type: 'text', text: comment.trim() }] },
                  ],
                },
              }
            : {}),
        },
      }),
    onSuccess: (updated, decision) => {
      invalidate(updated);
      toast.success(decision === 'approve' ? 'Resolution approved' : 'Changes requested');
    },
  });
  return (
    <div className="space-y-2 rounded-lg border border-border p-3">
      <label htmlFor="review-comment" className="text-sm font-medium">
        Review comment
      </label>
      <Textarea
        id="review-comment"
        placeholder="Optional for approval; explain what needs to change otherwise."
        value={comment}
        maxLength={5000}
        onChange={(e) => {
          setComment(e.target.value);
        }}
      />
      <div className="flex justify-end gap-2">
        <Button
          variant="secondary"
          loading={review.isPending && review.variables === 'request_changes'}
          disabled={!comment.trim()}
          onClick={() => {
            review.mutate('request_changes');
          }}
        >
          Request changes
        </Button>
        <Button
          loading={review.isPending && review.variables === 'approve'}
          onClick={() => {
            review.mutate('approve');
          }}
        >
          <CheckCircle2 aria-hidden /> Approve
        </Button>
      </div>
    </div>
  );
}

export function ReopenDialog({
  task,
  config,
  open,
  onOpenChange,
}: {
  task: TaskDetail;
  config: WorkflowConfig | undefined;
  open: boolean;
  onOpenChange: (o: boolean) => void;
}) {
  const invalidate = useInvalidateTask();
  const [reason, setReason] = useState('');
  const requireReason =
    config?.workflow?.requireReopenReason ?? DEFAULT_WORKFLOW_SETTINGS.requireReopenReason;
  const reopen = useMutation({
    mutationFn: () =>
      api<TaskDetail>(`/tasks/${task.id}/reopen`, {
        method: 'POST',
        body: reason.trim() ? { reason: reason.trim() } : {},
      }),
    onSuccess: (updated) => {
      invalidate(updated);
      toast.success('Task reopened');
      setReason('');
      onOpenChange(false);
    },
  });
  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title={`Reopen ${task.displayId}`}
      description="The previous resolution is kept in the history."
      footer={
        <>
          <Button
            variant="secondary"
            onClick={() => {
              onOpenChange(false);
            }}
          >
            Cancel
          </Button>
          <Button
            loading={reopen.isPending}
            disabled={requireReason && !reason.trim()}
            onClick={() => {
              reopen.mutate();
            }}
          >
            <RotateCcw aria-hidden /> Reopen
          </Button>
        </>
      }
    >
      <label htmlFor="reopen-reason" className="text-sm font-medium">
        Reason {requireReason ? '(required)' : '(optional)'}
      </label>
      <Textarea
        id="reopen-reason"
        className="mt-1.5"
        value={reason}
        maxLength={2000}
        onChange={(e) => {
          setReason(e.target.value);
        }}
      />
    </Dialog>
  );
}

export function ResolutionSection({
  task,
  config,
  members,
  canResolve,
  canReview,
}: {
  task: TaskDetail;
  config: WorkflowConfig | undefined;
  members: Member[];
  canResolve: boolean;
  canReview: boolean;
}) {
  const { user } = useAuth();
  const hasDraft = useResolutionDraft((s) => Boolean(s.drafts[task.id]));
  const [formOpen, setFormOpen] = useState(false);
  const settings = { ...DEFAULT_WORKFLOW_SETTINGS, ...(config?.workflow ?? {}) };
  const r = task.resolution;
  const nameOf = (id: string | null) =>
    members.find((m) => m.userId === id)?.displayName ?? 'Someone';
  const isDone = config?.statuses.find((s) => s.key === task.statusKey)?.category === 'done';
  const showForm = formOpen || hasDraft;

  return (
    <div className="space-y-4">
      <Card className="space-y-1 p-4 text-sm">
        <p className="font-medium">Completion requirements in this workspace</p>
        <ul className="space-y-0.5 text-fg-muted">
          <li>Resolution notes: {settings.requireResolutionNotes ? 'required' : 'optional'}</li>
          <li>Testing evidence: {settings.requireTestingEvidence ? 'required' : 'optional'}</li>
          <li>
            Reviewer approval:{' '}
            {settings.requireReviewerApproval ? 'required before completion' : 'not required'}
          </li>
        </ul>
        <p className="pt-1 text-xs text-fg-muted">
          Resolving records what was done; completing moves the task to a done status.
        </p>
      </Card>

      {r && !showForm ? (
        <Card className="space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            <Badge>{STATE_LABEL[r.state]}</Badge>
            <span className="text-sm text-fg-muted">
              Submitted by {nameOf(r.submittedBy)} {timeAgo(r.createdAt)}
            </span>
            {r.hasTestingEvidence ? (
              <Badge>
                <CheckCircle2 className="size-3" aria-hidden /> Testing evidence
              </Badge>
            ) : null}
          </div>
          {(
            [
              ['Summary', r.summary],
              ['Root cause', r.rootCause],
              ['Changes made', r.changes],
              ['Testing performed', r.testing],
              ['Remaining concerns', r.remainingConcerns],
            ] as const
          ).map(([label, doc]) =>
            doc ? (
              <div key={label}>
                <h3 className="mb-1 text-sm font-medium">{label}</h3>
                <RichTextView value={doc} />
              </div>
            ) : null,
          )}
          {r.links.length > 0 ? (
            <div>
              <h3 className="mb-1 text-sm font-medium">Links</h3>
              <ul className="space-y-1 text-sm">
                {r.links.map((l) => (
                  <li key={l.url}>
                    <a
                      className="text-brand-600 hover:underline"
                      href={l.url}
                      target="_blank"
                      rel="noopener noreferrer nofollow"
                    >
                      {l.label ?? l.url}
                    </a>{' '}
                    <span className="text-xs text-fg-muted">({l.kind.replace('_', ' ')})</span>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
          {r.reviewedBy ? (
            <div className="rounded-lg bg-surface-muted p-3 text-sm">
              <p className="font-medium">
                Reviewed by {nameOf(r.reviewedBy)} {r.reviewedAt ? timeAgo(r.reviewedAt) : ''}
              </p>
              {r.reviewComment ? <RichTextView value={r.reviewComment} /> : null}
            </div>
          ) : null}
          {r.state === 'submitted' && canReview && r.submittedBy !== user?.id ? (
            <ReviewControls task={task} />
          ) : null}
          {r.state === 'submitted' &&
          r.submittedBy === user?.id &&
          settings.requireReviewerApproval ? (
            <p className="flex items-center gap-1.5 text-sm text-fg-muted">
              <CircleAlert className="size-4" aria-hidden /> Someone else needs to review this
              resolution.
            </p>
          ) : null}
          {canResolve && !isDone && r.state !== 'approved' ? (
            <Button
              variant="secondary"
              onClick={() => {
                setFormOpen(true);
              }}
            >
              Submit a new resolution
            </Button>
          ) : null}
        </Card>
      ) : null}

      {!r && !showForm ? (
        canResolve && !isDone ? (
          <Button
            onClick={() => {
              setFormOpen(true);
            }}
          >
            <CheckCircle2 aria-hidden /> Resolve task
          </Button>
        ) : (
          <p className="text-sm text-fg-muted">No resolution has been submitted.</p>
        )
      ) : null}

      {showForm && canResolve ? (
        <Card>
          {hasDraft ? (
            <p className="mb-3 rounded-md bg-brand-50 p-2 text-sm text-brand-700">
              The summary was drafted by AI. Review and edit it before submitting.
            </p>
          ) : null}
          <ResolutionForm
            task={task}
            settings={settings}
            onDone={() => {
              setFormOpen(false);
            }}
          />
        </Card>
      ) : null}
    </div>
  );
}

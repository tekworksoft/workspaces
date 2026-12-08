import { emptyDoc, richTextToPlainText, type RichTextNode } from '@taskforge/shared';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Reply } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Avatar, ErrorState } from '@/components/ui/misc';
import { PageLoader } from '@/components/ui/spinner';
import { api, errorMessage } from '@/lib/api';
import { qk } from '@/lib/query';
import type { Comment, TaskDetail } from '@/lib/types';
import { timeAgo } from '@/lib/utils';
import { RichTextEditor, RichTextView } from '../editor/rich-text-editor';
import { useComments, useInvalidateTask } from './hooks';

function Composer({
  task,
  parentCommentId,
  onDone,
  autoFocus,
}: {
  task: TaskDetail;
  parentCommentId?: string;
  onDone?: () => void;
  autoFocus?: boolean;
}) {
  const qc = useQueryClient();
  const invalidate = useInvalidateTask();
  const [doc, setDoc] = useState<RichTextNode>(emptyDoc());
  const [resetKey, setResetKey] = useState(0);
  const empty = richTextToPlainText(doc).trim() === '';
  const add = useMutation({
    mutationFn: () =>
      api<{ id: string }>(`/tasks/${task.id}/comments`, {
        method: 'POST',
        body: parentCommentId ? { body: doc, parentCommentId } : { body: doc },
      }),
    onSuccess: () => {
      setDoc(emptyDoc());
      setResetKey((k) => k + 1);
      void qc.invalidateQueries({ queryKey: qk.comments(task.id) });
      invalidate(task);
      onDone?.();
    },
  });
  return (
    <div className="space-y-2">
      <RichTextEditor
        compact
        autoFocus={autoFocus}
        label={parentCommentId ? 'Reply' : 'New comment'}
        placeholder={parentCommentId ? 'Write a reply…' : 'Add a comment…'}
        value={doc}
        resetKey={resetKey}
        onChange={setDoc}
      />
      <div className="flex justify-end gap-2">
        {onDone ? (
          <Button variant="ghost" size="sm" onClick={onDone}>
            Cancel
          </Button>
        ) : null}
        <Button
          size="sm"
          disabled={empty}
          loading={add.isPending}
          onClick={() => {
            add.mutate();
          }}
        >
          {parentCommentId ? 'Reply' : 'Comment'}
        </Button>
      </div>
    </div>
  );
}

function CommentItem({
  comment,
  replies,
  task,
  canReply,
}: {
  comment: Comment;
  replies: Comment[];
  task: TaskDetail;
  canReply: boolean;
}) {
  const [replying, setReplying] = useState(false);
  return (
    <li className="flex gap-3">
      <Avatar name={comment.authorName} url={comment.authorAvatarUrl} size={28} />
      <div className="min-w-0 flex-1">
        <div className="flex items-baseline gap-2 text-sm">
          <span className="font-medium">{comment.authorName}</span>
          <time
            className="text-xs text-fg-muted"
            dateTime={comment.createdAt}
            title={new Date(comment.createdAt).toLocaleString()}
          >
            {timeAgo(comment.createdAt)}
          </time>
          {comment.editedAt ? <span className="text-xs text-fg-muted">(edited)</span> : null}
        </div>
        <div className="mt-1 rounded-lg bg-surface-muted px-3 py-2">
          <RichTextView value={comment.body} />
        </div>
        {canReply && !comment.parentCommentId ? (
          replying ? (
            <div className="mt-2">
              <Composer
                task={task}
                parentCommentId={comment.id}
                autoFocus
                onDone={() => {
                  setReplying(false);
                }}
              />
            </div>
          ) : (
            <button
              type="button"
              className="mt-1 flex items-center gap-1 text-xs text-fg-muted hover:text-fg"
              onClick={() => {
                setReplying(true);
              }}
            >
              <Reply className="size-3" aria-hidden /> Reply
            </button>
          )
        ) : null}
        {replies.length > 0 ? (
          <ul className="mt-3 space-y-3 border-l-2 border-border pl-3">
            {replies.map((r) => (
              <CommentItem key={r.id} comment={r} replies={[]} task={task} canReply={false} />
            ))}
          </ul>
        ) : null}
      </div>
    </li>
  );
}

export function CommentsSection({ task, canComment }: { task: TaskDetail; canComment: boolean }) {
  const comments = useComments(task.id);
  if (comments.isPending) return <PageLoader />;
  if (comments.error)
    return (
      <ErrorState error={errorMessage(comments.error)} retry={() => void comments.refetch()} />
    );
  const roots = comments.data.filter((c) => !c.parentCommentId);
  const repliesOf = (id: string) => comments.data.filter((c) => c.parentCommentId === id);
  return (
    <div className="space-y-6">
      {roots.length === 0 ? <p className="text-sm text-fg-muted">No comments yet.</p> : null}
      <ul className="space-y-5">
        {roots.map((c) => (
          <CommentItem
            key={c.id}
            comment={c}
            replies={repliesOf(c.id)}
            task={task}
            canReply={canComment}
          />
        ))}
      </ul>
      {canComment ? <Composer task={task} /> : null}
    </div>
  );
}

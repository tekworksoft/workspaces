import { zodResolver } from '@hookform/resolvers/zod';
import { inviteMembersSchema, type InviteMembersInput } from '@taskforge/shared';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Check, Copy, Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { useFieldArray, useForm } from 'react-hook-form';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input, NativeSelect } from '@/components/ui/input';
import { api } from '@/lib/api';
import { INVITE_ROLE_OPTIONS } from '@/lib/labels';
import { qk } from '@/lib/query';

/**
 * Invitations are all-or-nothing on the server: if the batch exceeds the seat
 * limit nothing is sent and the upgrade dialog opens (handled globally).
 */
interface SentInvitation {
  id: string;
  email: string;
  role: string;
  /** Missing only if the API is older than the web app. */
  url?: string;
}

function CopyLink({ url, email }: { url: string; email: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <Button
      variant="secondary"
      size="sm"
      aria-label={`Copy invitation link for ${email}`}
      onClick={() => {
        void navigator.clipboard.writeText(url).then(() => {
          setCopied(true);
          toast.success('Invitation link copied');
        });
      }}
    >
      {copied ? <Check aria-hidden /> : <Copy aria-hidden />} {copied ? 'Copied' : 'Copy link'}
    </Button>
  );
}

/** Shown after sending: email may be delayed, so the links can also be shared directly. */
function SentList({
  sent,
  onDone,
  onMore,
}: {
  sent: SentInvitation[];
  onDone?: () => void;
  onMore: () => void;
}) {
  return (
    <div className="space-y-4">
      <p className="text-sm">
        {sent.length === 1 ? 'Invitation sent' : `${sent.length} invitations sent`} by email. You
        can also share each link directly — it only works for the invited email address.
      </p>
      <ul className="space-y-2">
        {sent.map((inv) => (
          <li
            key={inv.id}
            className="flex items-center gap-2 rounded-lg border border-border p-2 text-sm"
          >
            <span className="min-w-0 flex-1 truncate">{inv.email}</span>
            {inv.url ? (
              <CopyLink url={inv.url} email={inv.email} />
            ) : (
              <span className="text-xs text-fg-muted">Link not available</span>
            )}
          </li>
        ))}
      </ul>
      <div className="flex justify-end gap-2">
        <Button variant="ghost" onClick={onMore}>
          Invite more
        </Button>
        {onDone ? <Button onClick={onDone}>Done</Button> : null}
      </div>
    </div>
  );
}

export function InviteForm({ workspaceId, onDone }: { workspaceId: string; onDone?: () => void }) {
  const qc = useQueryClient();
  const [sent, setSent] = useState<SentInvitation[] | null>(null);
  const form = useForm<InviteMembersInput>({
    resolver: zodResolver(inviteMembersSchema),
    defaultValues: { invitations: [{ email: '', role: 'member' }] },
  });
  const rows = useFieldArray({ control: form.control, name: 'invitations' });
  const invite = useMutation({
    mutationFn: (input: InviteMembersInput) =>
      api<SentInvitation[]>(`/workspaces/${workspaceId}/invitations`, {
        method: 'POST',
        body: input,
      }),
    onSuccess: (result) => {
      form.reset({ invitations: [{ email: '', role: 'member' }] });
      void qc.invalidateQueries({ queryKey: qk.invitations(workspaceId) });
      void qc.invalidateQueries({ queryKey: qk.seats(workspaceId) });
      setSent(result);
    },
    onSettled: () => void qc.invalidateQueries({ queryKey: qk.seats(workspaceId) }),
  });
  const errors = form.formState.errors.invitations;

  if (sent) {
    return (
      <SentList
        sent={sent}
        {...(onDone ? { onDone } : {})}
        onMore={() => {
          setSent(null);
        }}
      />
    );
  }

  return (
    <form
      className="space-y-3"
      noValidate
      onSubmit={(e) =>
        void form.handleSubmit((v) => {
          invite.mutate(v);
        })(e)
      }
    >
      {rows.fields.map((row, i) => (
        <div key={row.id} className="flex items-start gap-2">
          <div className="flex-1">
            <label className="sr-only" htmlFor={`invite-email-${i}`}>
              Email address {i + 1}
            </label>
            <Input
              id={`invite-email-${i}`}
              type="email"
              placeholder="name@company.com"
              aria-invalid={errors?.[i]?.email ? true : undefined}
              {...form.register(`invitations.${i}.email`)}
            />
            {errors?.[i]?.email ? (
              <p className="mt-1 text-xs text-danger">{errors[i].email.message}</p>
            ) : null}
          </div>
          <label className="sr-only" htmlFor={`invite-role-${i}`}>
            Role {i + 1}
          </label>
          <NativeSelect
            id={`invite-role-${i}`}
            className="w-40"
            {...form.register(`invitations.${i}.role`)}
          >
            {INVITE_ROLE_OPTIONS.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </NativeSelect>
          <Button
            variant="ghost"
            size="icon"
            aria-label={`Remove row ${i + 1}`}
            disabled={rows.fields.length === 1}
            onClick={() => {
              rows.remove(i);
            }}
          >
            <Trash2 aria-hidden />
          </Button>
        </div>
      ))}
      <div className="flex items-center justify-between">
        <Button
          variant="ghost"
          size="sm"
          disabled={rows.fields.length >= 50}
          onClick={() => {
            rows.append({ email: '', role: 'member' });
          }}
        >
          <Plus aria-hidden /> Add another
        </Button>
        <Button type="submit" loading={invite.isPending}>
          Send invitations
        </Button>
      </div>
    </form>
  );
}

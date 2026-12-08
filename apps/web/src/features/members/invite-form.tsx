import { zodResolver } from '@hookform/resolvers/zod';
import { inviteMembersSchema, type InviteMembersInput } from '@taskforge/shared';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Plus, Trash2 } from 'lucide-react';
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
export function InviteForm({ workspaceId, onDone }: { workspaceId: string; onDone?: () => void }) {
  const qc = useQueryClient();
  const form = useForm<InviteMembersInput>({
    resolver: zodResolver(inviteMembersSchema),
    defaultValues: { invitations: [{ email: '', role: 'member' }] },
  });
  const rows = useFieldArray({ control: form.control, name: 'invitations' });
  const invite = useMutation({
    mutationFn: (input: InviteMembersInput) =>
      api<{ id: string; email: string }[]>(`/workspaces/${workspaceId}/invitations`, {
        method: 'POST',
        body: input,
      }),
    onSuccess: (sent) => {
      toast.success(sent.length === 1 ? 'Invitation sent' : `${sent.length} invitations sent`);
      form.reset({ invitations: [{ email: '', role: 'member' }] });
      void qc.invalidateQueries({ queryKey: qk.invitations(workspaceId) });
      void qc.invalidateQueries({ queryKey: qk.seats(workspaceId) });
      onDone?.();
    },
    onSettled: () => void qc.invalidateQueries({ queryKey: qk.seats(workspaceId) }),
  });
  const errors = form.formState.errors.invitations;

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

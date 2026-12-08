import { zodResolver } from '@hookform/resolvers/zod';
import { createProjectSchema, type CreateProjectInput } from '@taskforge/shared';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useForm, useWatch } from 'react-hook-form';
import { useNavigate } from 'react-router';
import { toast } from 'sonner';
import type { z } from 'zod';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { Field, Input } from '@/components/ui/input';
import { api } from '@/lib/api';
import { qk } from '@/lib/query';
import type { Project } from '@/lib/types';
import { useWorkspace } from '../workspaces/hooks';

const COLORS = [
  '#6366f1',
  '#0ea5e9',
  '#10b981',
  '#f59e0b',
  '#ef4444',
  '#ec4899',
  '#8b5cf6',
  '#64748b',
];

function suggestKey(name: string): string {
  const words = name
    .toUpperCase()
    .replace(/[^A-Z0-9 ]/g, '')
    .split(/\s+/)
    .filter(Boolean);
  const key = words.length > 1 ? words.map((w) => w[0]).join('') : (words[0] ?? '');
  const clean = key.replace(/^[0-9]+/, '').slice(0, 6);
  return clean.length >= 2 ? clean : `${clean}PR`.slice(0, 4);
}

export function CreateProjectDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
}) {
  const ws = useWorkspace();
  const qc = useQueryClient();
  const navigate = useNavigate();
  const form = useForm<z.input<typeof createProjectSchema>, unknown, CreateProjectInput>({
    resolver: zodResolver(createProjectSchema),
    defaultValues: { name: '', key: '', color: COLORS[0], isPrivate: false },
  });
  const create = useMutation({
    mutationFn: (input: CreateProjectInput) =>
      api<Project>(`/workspaces/${ws.id}/projects`, { method: 'POST', body: input }),
    onSuccess: (project) => {
      void qc.invalidateQueries({ queryKey: qk.projects(ws.id) });
      toast.success(`${project.name} created`);
      onOpenChange(false);
      form.reset();
      void navigate(`/w/${ws.slug}/projects/${project.id}`);
    },
  });
  const errors = form.formState.errors;
  const color = useWatch({ control: form.control, name: 'color' });
  return (
    <Dialog open={open} onOpenChange={onOpenChange} title="New project">
      <form
        className="space-y-4"
        noValidate
        onSubmit={(e) =>
          void form.handleSubmit((v) => {
            create.mutate(v);
          })(e)
        }
      >
        <Field label="Project name" error={errors.name?.message}>
          {(p) => (
            <Input
              autoFocus
              {...p}
              {...form.register('name', {
                onChange: (e: { target: { value: string } }) => {
                  if (!form.getFieldState('key').isDirty)
                    form.setValue('key', suggestKey(e.target.value));
                },
              })}
            />
          )}
        </Field>
        <Field label="Key" error={errors.key?.message} hint="Prefix for task IDs, e.g. WEB-42.">
          {(p) => <Input className="uppercase" maxLength={10} {...p} {...form.register('key')} />}
        </Field>
        <fieldset>
          <legend className="mb-1.5 text-sm font-medium">Color</legend>
          <div className="flex gap-2">
            {COLORS.map((c) => (
              <button
                key={c}
                type="button"
                aria-label={`Color ${c}`}
                aria-pressed={color === c}
                onClick={() => {
                  form.setValue('color', c);
                }}
                className="size-7 rounded-full ring-offset-2 aria-pressed:ring-2 aria-pressed:ring-fg"
                style={{ backgroundColor: c }}
              />
            ))}
          </div>
        </fieldset>
        <label className="flex items-start gap-2 text-sm">
          <input type="checkbox" className="mt-0.5" {...form.register('isPrivate')} />
          <span>
            <span className="font-medium">Private project</span>
            <span className="block text-fg-muted">Only people you add can see it.</span>
          </span>
        </label>
        <div className="flex justify-end gap-2">
          <Button
            variant="secondary"
            onClick={() => {
              onOpenChange(false);
            }}
          >
            Cancel
          </Button>
          <Button type="submit" loading={create.isPending}>
            Create project
          </Button>
        </div>
      </form>
    </Dialog>
  );
}

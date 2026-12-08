import { zodResolver } from '@hookform/resolvers/zod';
import {
  createProjectSchema,
  PROJECT_TEMPLATES,
  type CreateProjectInput,
  type ProjectIcon as ProjectIconName,
  type ProjectTemplate,
} from '@taskforge/shared';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Bug, CalendarRange, Columns3, ListChecks } from 'lucide-react';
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
import { cn } from '@/lib/utils';
import { useWorkspace } from '../workspaces/hooks';
import { ColorPicker, IconPicker, PROJECT_COLORS } from './board-settings-dialog';

const TEMPLATE_ICONS: Record<ProjectTemplate, typeof Columns3> = {
  kanban: Columns3,
  scrum: CalendarRange,
  bugs: Bug,
  simple: ListChecks,
};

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
    defaultValues: {
      name: '',
      key: '',
      color: PROJECT_COLORS[0],
      isPrivate: false,
      icon: 'folder',
      template: ws.methodology === 'scrum' ? 'scrum' : 'kanban',
    },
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
  const color =
    useWatch({ control: form.control, name: 'color' }) ?? PROJECT_COLORS[0] ?? '#6366f1';
  const icon = useWatch({ control: form.control, name: 'icon' }) ?? 'folder';
  const template = useWatch({ control: form.control, name: 'template' }) ?? 'kanban';

  return (
    <Dialog open={open} onOpenChange={onOpenChange} title="New project" className="max-w-xl">
      <form
        className="space-y-5"
        noValidate
        onSubmit={(e) =>
          void form.handleSubmit((v) => {
            create.mutate(v);
          })(e)
        }
      >
        <fieldset>
          <legend className="mb-2 text-sm font-medium">Start from a template</legend>
          <div className="grid gap-2 sm:grid-cols-2">
            {(Object.keys(PROJECT_TEMPLATES) as ProjectTemplate[]).map((key) => {
              const t = PROJECT_TEMPLATES[key];
              const Icon = TEMPLATE_ICONS[key];
              const selected = template === key;
              return (
                <button
                  key={key}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => {
                    form.setValue('template', key);
                  }}
                  className={cn(
                    'flex items-start gap-3 rounded-lg border p-3 text-left text-sm transition-colors',
                    selected
                      ? 'border-brand-500 bg-brand-50 dark:bg-brand-500/10'
                      : 'border-border hover:bg-surface-muted',
                  )}
                >
                  <Icon className="mt-0.5 size-5 shrink-0 text-brand-600" aria-hidden />
                  <span>
                    <span className="font-medium">{t.label}</span>
                    <span className="block text-xs text-fg-muted">{t.description}</span>
                  </span>
                </button>
              );
            })}
          </div>
        </fieldset>
        <div className="grid gap-4 sm:grid-cols-[1fr_8rem]">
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
          <Field label="Key" error={errors.key?.message} hint="e.g. WEB-42">
            {(p) => <Input className="uppercase" maxLength={10} {...p} {...form.register('key')} />}
          </Field>
        </div>
        <div>
          <p className="mb-1.5 text-sm font-medium">Color</p>
          <ColorPicker
            value={color}
            onChange={(c) => {
              form.setValue('color', c);
            }}
          />
        </div>
        <div>
          <p className="mb-1.5 text-sm font-medium">Icon</p>
          <IconPicker
            value={icon}
            color={color}
            onChange={(i: ProjectIconName) => {
              form.setValue('icon', i);
            }}
          />
        </div>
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

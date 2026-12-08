import {
  CARD_FIELDS,
  PROJECT_ICONS,
  type ProjectIcon as ProjectIconName,
  type ProjectSettings,
} from '@taskforge/shared';
import { useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { Field, Input, NativeSelect } from '@/components/ui/input';
import type { Project, WorkflowConfig } from '@/lib/types';
import { cn } from '@/lib/utils';
import { useUpdateProject } from './hooks';
import { PROJECT_ICON_COMPONENTS } from './project-icon';

export const PROJECT_COLORS = [
  '#6366f1',
  '#0ea5e9',
  '#10b981',
  '#f59e0b',
  '#ef4444',
  '#ec4899',
  '#8b5cf6',
  '#14b8a6',
  '#f97316',
  '#64748b',
];

const CARD_FIELD_LABELS: Record<(typeof CARD_FIELDS)[number], string> = {
  priority: 'Priority',
  assignees: 'Assignees',
  dueDate: 'Due date',
  labels: 'Labels',
  type: 'Task type',
  storyPoints: 'Story points',
  counts: 'Subtask & comment counts',
};

export function IconPicker({
  value,
  color,
  onChange,
}: {
  value: string;
  color: string;
  onChange: (icon: ProjectIconName) => void;
}) {
  return (
    <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label="Icon">
      {PROJECT_ICONS.map((name) => {
        const Icon = PROJECT_ICON_COMPONENTS[name];
        const selected = value === name;
        return (
          <button
            key={name}
            type="button"
            role="radio"
            aria-checked={selected}
            aria-label={name.replace('-', ' ')}
            onClick={() => {
              onChange(name);
            }}
            className={cn(
              'flex size-9 items-center justify-center rounded-lg border border-border [&_svg]:size-4',
              selected && 'ring-2 ring-offset-2',
            )}
            style={
              selected ? { backgroundColor: `${color}22`, color, borderColor: color } : undefined
            }
          >
            <Icon aria-hidden />
          </button>
        );
      })}
    </div>
  );
}

export function ColorPicker({ value, onChange }: { value: string; onChange: (c: string) => void }) {
  return (
    <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Color">
      {PROJECT_COLORS.map((c) => (
        <button
          key={c}
          type="button"
          role="radio"
          aria-checked={value === c}
          aria-label={`Color ${c}`}
          onClick={() => {
            onChange(c);
          }}
          className="size-7 rounded-full ring-offset-2 aria-checked:ring-2 aria-checked:ring-fg"
          style={{ backgroundColor: c }}
        />
      ))}
    </div>
  );
}

function Toggle({
  checked,
  onChange,
  label,
  hint,
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
  label: string;
  hint?: string;
}) {
  return (
    <label className="flex items-start gap-2 text-sm">
      <input
        type="checkbox"
        className="mt-0.5"
        checked={checked}
        onChange={(e) => {
          onChange(e.target.checked);
        }}
      />
      <span>
        <span className="font-medium">{label}</span>
        {hint ? <span className="block text-xs text-fg-muted">{hint}</span> : null}
      </span>
    </label>
  );
}

/** Everything that makes one project's board look and behave differently from another's. */
export function BoardSettingsDialog({
  project,
  config,
  open,
  onOpenChange,
}: {
  project: Project;
  config: WorkflowConfig | undefined;
  open: boolean;
  onOpenChange: (o: boolean) => void;
}) {
  const update = useUpdateProject(project);
  const [name, setName] = useState(project.name);
  const [color, setColor] = useState(project.color ?? PROJECT_COLORS[0] ?? '#6366f1');
  const [icon, setIcon] = useState<ProjectIconName>((project.icon ?? 'folder') as ProjectIconName);
  const [s, setS] = useState<ProjectSettings>(project.settings);
  const patch = (p: Partial<ProjectSettings>) => {
    setS((prev) => ({ ...prev, ...p }));
  };
  const statuses = config?.statuses ?? [];

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title="Project & board settings"
      description="These settings apply to this project only, for everyone who works in it."
      className="max-w-2xl"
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
            loading={update.isPending}
            disabled={!name.trim()}
            onClick={() => {
              update.mutate(
                { name: name.trim(), color, icon, settings: s },
                {
                  onSuccess: () => {
                    toast.success('Board settings saved');
                    onOpenChange(false);
                  },
                },
              );
            }}
          >
            Save settings
          </Button>
        </>
      }
    >
      <div className="space-y-6">
        <section className="space-y-3">
          <h3 className="text-sm font-semibold">Appearance</h3>
          <Field label="Project name">
            {(p) => (
              <Input
                {...p}
                value={name}
                maxLength={120}
                onChange={(e) => {
                  setName(e.target.value);
                }}
              />
            )}
          </Field>
          <div>
            <p className="mb-1.5 text-sm font-medium">Color</p>
            <ColorPicker value={color} onChange={setColor} />
          </div>
          <div>
            <p className="mb-1.5 text-sm font-medium">Icon</p>
            <IconPicker value={icon} color={color} onChange={setIcon} />
          </div>
        </section>

        <section className="space-y-3">
          <h3 className="text-sm font-semibold">How this team works</h3>
          <div className="grid gap-2 sm:grid-cols-2">
            {(
              [
                ['kanban', 'Kanban', 'Continuous flow. The board shows every task.'],
                ['scrum', 'Scrum', 'Sprints and a backlog. The board shows the active sprint.'],
              ] as const
            ).map(([value, label, hint]) => (
              <button
                key={value}
                type="button"
                aria-pressed={s.methodology === value}
                onClick={() => {
                  patch({ methodology: value });
                }}
                className={cn(
                  'rounded-lg border p-3 text-left text-sm',
                  s.methodology === value
                    ? 'border-brand-500 bg-brand-50 dark:bg-brand-500/10'
                    : 'border-border',
                )}
              >
                <span className="font-medium">{label}</span>
                <span className="block text-xs text-fg-muted">{hint}</span>
              </button>
            ))}
          </div>
          <Field label="Group the board into swimlanes by">
            {(p) => (
              <NativeSelect
                {...p}
                value={s.groupBy}
                onChange={(e) => {
                  patch({ groupBy: e.target.value as ProjectSettings['groupBy'] });
                }}
              >
                <option value="none">Nothing (one row)</option>
                <option value="assignee">Assignee</option>
                <option value="priority">Priority</option>
                <option value="type">Task type</option>
              </NativeSelect>
            )}
          </Field>
        </section>

        <section className="space-y-2">
          <h3 className="text-sm font-semibold">Columns</h3>
          <p className="text-xs text-fg-muted">
            Choose which statuses appear as columns and set optional work-in-progress limits.
          </p>
          <ul className="divide-y divide-border rounded-lg border border-border">
            {statuses.map((st) => {
              const visible = !s.hiddenStatuses.includes(st.key);
              const limit = s.wipLimits[st.key];
              return (
                <li key={st.key} className="flex items-center gap-3 px-3 py-2 text-sm">
                  <input
                    id={`col-${st.key}`}
                    type="checkbox"
                    checked={visible}
                    onChange={(e) => {
                      patch({
                        hiddenStatuses: e.target.checked
                          ? s.hiddenStatuses.filter((k) => k !== st.key)
                          : [...s.hiddenStatuses, st.key],
                      });
                    }}
                  />
                  <span
                    className="size-2.5 rounded-full"
                    style={{ backgroundColor: st.color }}
                    aria-hidden
                  />
                  <label htmlFor={`col-${st.key}`} className="flex-1">
                    {st.name}
                  </label>
                  <label htmlFor={`wip-${st.key}`} className="text-xs text-fg-muted">
                    WIP limit
                  </label>
                  <Input
                    id={`wip-${st.key}`}
                    type="number"
                    min={1}
                    max={999}
                    className="h-7 w-20"
                    disabled={!visible}
                    value={limit ?? ''}
                    placeholder="—"
                    onChange={(e) => {
                      const next = { ...s.wipLimits };
                      const n = Number(e.target.value);
                      if (!e.target.value || !Number.isInteger(n) || n < 1)
                        Reflect.deleteProperty(next, st.key);
                      else next[st.key] = Math.min(n, 999);
                      patch({ wipLimits: next });
                    }}
                  />
                </li>
              );
            })}
          </ul>
          <Toggle
            checked={s.hideEmptyColumns}
            onChange={(v) => {
              patch({ hideEmptyColumns: v });
            }}
            label="Hide empty columns"
          />
        </section>

        <section className="space-y-2">
          <h3 className="text-sm font-semibold">Cards</h3>
          <div className="grid gap-2 sm:grid-cols-2">
            {CARD_FIELDS.map((f) => (
              <Toggle
                key={f}
                checked={s.cardFields.includes(f)}
                onChange={(v) => {
                  patch({
                    cardFields: v ? [...s.cardFields, f] : s.cardFields.filter((x) => x !== f),
                  });
                }}
                label={CARD_FIELD_LABELS[f]}
              />
            ))}
          </div>
          <Toggle
            checked={s.compactCards}
            onChange={(v) => {
              patch({ compactCards: v });
            }}
            label="Compact cards"
            hint="Show more tasks on screen with smaller cards."
          />
        </section>
      </div>
    </Dialog>
  );
}

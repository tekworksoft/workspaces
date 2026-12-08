import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Plus } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { ProgressBar } from '@/components/ui/misc';
import { api } from '@/lib/api';
import { qk } from '@/lib/query';
import type { TaskDetail } from '@/lib/types';
import { cn } from '@/lib/utils';
import { useInvalidateTask } from './hooks';

export function ChecklistSection({ task, editable }: { task: TaskDetail; editable: boolean }) {
  const qc = useQueryClient();
  const invalidate = useInvalidateTask();
  const [text, setText] = useState('');
  const items = task.checklist ?? [];
  const done = items.filter((i) => i.isDone).length;
  const onSuccess = (updated: TaskDetail) => {
    qc.setQueryData(qk.task(updated.id), updated);
    invalidate(updated);
  };
  const add = useMutation({
    mutationFn: (value: string) =>
      api<TaskDetail>(`/tasks/${task.id}/checklist`, { method: 'POST', body: { items: [value] } }),
    onSuccess: (updated) => {
      setText('');
      onSuccess(updated);
    },
  });
  const toggle = useMutation({
    mutationFn: (v: { id: string; isDone: boolean }) =>
      api<TaskDetail>(`/tasks/${task.id}/checklist/${v.id}`, {
        method: 'PATCH',
        body: { isDone: v.isDone },
      }),
    onSuccess,
  });

  if (items.length === 0 && !editable) return null;
  return (
    <section aria-labelledby="checklist-heading" className="space-y-2">
      <div className="flex items-center gap-2">
        <h2 id="checklist-heading" className="font-semibold">
          Checklist
        </h2>
        {items.length > 0 ? (
          <span className="text-xs text-fg-muted">
            {done}/{items.length}
          </span>
        ) : null}
      </div>
      {items.length > 0 ? (
        <ProgressBar value={done} max={items.length} label="Checklist progress" />
      ) : null}
      <ul className="space-y-1">
        {items.map((item) => (
          <li key={item.id}>
            <label className="flex items-start gap-2 rounded-md px-1 py-1 text-sm hover:bg-surface-muted">
              <input
                type="checkbox"
                className="mt-0.5"
                checked={item.isDone}
                disabled={!editable || toggle.isPending}
                onChange={(e) => {
                  toggle.mutate({ id: item.id, isDone: e.target.checked });
                }}
              />
              <span className={cn(item.isDone && 'text-fg-muted line-through')}>{item.text}</span>
            </label>
          </li>
        ))}
      </ul>
      {editable ? (
        <form
          className="flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            if (text.trim()) add.mutate(text.trim());
          }}
        >
          <label htmlFor="checklist-add" className="sr-only">
            New checklist item
          </label>
          <Input
            id="checklist-add"
            placeholder="Add an item"
            value={text}
            maxLength={500}
            onChange={(e) => {
              setText(e.target.value);
            }}
          />
          <Button type="submit" variant="secondary" loading={add.isPending} disabled={!text.trim()}>
            <Plus aria-hidden /> Add
          </Button>
        </form>
      ) : null}
    </section>
  );
}

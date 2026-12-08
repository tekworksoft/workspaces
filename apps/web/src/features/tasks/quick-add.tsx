import { Plus } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useCreateTask } from './hooks';

export function QuickAddTask({
  workspaceId,
  projectId,
}: {
  workspaceId: string;
  projectId: string;
}) {
  const [title, setTitle] = useState('');
  const create = useCreateTask(workspaceId);
  return (
    <form
      className="flex gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        const value = title.trim();
        if (!value) return;
        create.mutate(
          { projectId, title: value, assigneeIds: [] },
          {
            onSuccess: (task) => {
              setTitle('');
              toast.success(`${task.displayId} created`);
            },
          },
        );
      }}
    >
      <label htmlFor="quick-add" className="sr-only">
        New task title
      </label>
      <Input
        id="quick-add"
        className="w-64"
        placeholder="Add a task and press Enter"
        value={title}
        maxLength={500}
        onChange={(e) => {
          setTitle(e.target.value);
        }}
      />
      <Button type="submit" size="md" loading={create.isPending} disabled={!title.trim()}>
        <Plus aria-hidden /> Add
      </Button>
    </form>
  );
}

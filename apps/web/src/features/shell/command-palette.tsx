import { Dialog as D } from 'radix-ui';
import { CreditCard, FolderKanban, Home, LayoutDashboard, Search, Users } from 'lucide-react';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router';
import { useDebounced } from '@/lib/hooks';
import { cn } from '@/lib/utils';
import { useProjects } from '../projects/hooks';
import { useTasks } from '../tasks/hooks';
import { areaAllowed, useWorkspace } from '../workspaces/hooks';

interface Item {
  id: string;
  label: string;
  hint?: string;
  icon: ReactNode;
  to: string;
}

/** Cmd/Ctrl+K: jump to pages, projects and tasks (full-text task search). */
export function CommandPalette() {
  const ws = useWorkspace();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [index, setIndex] = useState(0);
  const debounced = useDebounced(query.trim(), 200);
  const projects = useProjects(ws.id);
  const tasks = useTasks(ws.id, { search: debounced }, open && debounced.length >= 2);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setOpen((o) => !o);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
    };
  }, []);

  const items = useMemo<Item[]>(() => {
    const q = query.trim().toLowerCase();
    const base = `/w/${ws.slug}`;
    const pages: Item[] = [
      { id: 'home', label: 'Home', icon: <Home />, to: base },
      { id: 'projects', label: 'Projects', icon: <FolderKanban />, to: `${base}/projects` },
      ...(areaAllowed(ws.permissions, 'dashboard')
        ? [
            {
              id: 'dashboard',
              label: 'Dashboard',
              icon: <LayoutDashboard />,
              to: `${base}/dashboard`,
            },
          ]
        : []),
      ...(areaAllowed(ws.permissions, 'members')
        ? [{ id: 'members', label: 'Members', icon: <Users />, to: `${base}/members` }]
        : []),
      ...(areaAllowed(ws.permissions, 'billing')
        ? [{ id: 'billing', label: 'Plan & usage', icon: <CreditCard />, to: `${base}/billing` }]
        : []),
    ];
    const projectItems: Item[] = (projects.data ?? []).map((p) => ({
      id: `p-${p.id}`,
      label: p.name,
      hint: p.key,
      icon: <FolderKanban />,
      to: `${base}/projects/${p.id}`,
    }));
    const taskItems: Item[] =
      debounced.length >= 2
        ? (tasks.data ?? []).slice(0, 20).map((t) => ({
            id: `t-${t.id}`,
            label: t.title,
            hint: t.displayId,
            icon: <Search />,
            to: `${base}/tasks/${t.id}`,
          }))
        : [];
    const match = (i: Item) =>
      !q || i.label.toLowerCase().includes(q) || i.hint?.toLowerCase().includes(q);
    return [...pages.filter(match), ...projectItems.filter(match), ...taskItems];
  }, [query, debounced, ws.slug, ws.permissions, projects.data, tasks.data]);

  const go = (item: Item | undefined) => {
    if (!item) return;
    setOpen(false);
    setQuery('');
    void navigate(item.to);
  };

  return (
    <D.Root
      open={open}
      onOpenChange={(o) => {
        setOpen(o);
        if (!o) setQuery('');
      }}
    >
      <D.Trigger asChild>
        <button
          type="button"
          className="flex w-full items-center gap-2 rounded-md border border-border px-2 py-1.5 text-sm text-fg-muted hover:bg-surface-muted"
        >
          <Search className="size-4" aria-hidden />
          <span className="flex-1 text-left">Search…</span>
          <kbd className="rounded border border-border px-1 text-[10px]">⌘K</kbd>
        </button>
      </D.Trigger>
      <D.Portal>
        <D.Overlay className="fixed inset-0 z-40 bg-black/40" />
        <D.Content className="fixed top-[15vh] left-1/2 z-50 w-[calc(100vw-2rem)] max-w-xl -translate-x-1/2 overflow-hidden rounded-xl border border-border bg-surface-raised shadow-2xl">
          <D.Title className="sr-only">Search</D.Title>
          <D.Description className="sr-only">Search pages, projects and tasks</D.Description>
          <div className="flex items-center gap-2 border-b border-border px-3">
            <Search className="size-4 text-fg-muted" aria-hidden />
            <input
              autoFocus
              role="combobox"
              aria-expanded
              aria-controls="palette-results"
              aria-activedescendant={items[index] ? `palette-${items[index].id}` : undefined}
              aria-label="Search"
              className="h-12 flex-1 bg-transparent text-sm outline-none"
              placeholder="Search tasks, projects and pages…"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setIndex(0);
              }}
              onKeyDown={(e) => {
                if (e.key === 'ArrowDown') {
                  e.preventDefault();
                  setIndex((i) => Math.min(i + 1, items.length - 1));
                } else if (e.key === 'ArrowUp') {
                  e.preventDefault();
                  setIndex((i) => Math.max(i - 1, 0));
                } else if (e.key === 'Enter') {
                  e.preventDefault();
                  go(items[index]);
                }
              }}
            />
          </div>
          <ul id="palette-results" role="listbox" className="max-h-80 overflow-y-auto p-1">
            {items.length === 0 ? <li className="p-3 text-sm text-fg-muted">No results</li> : null}
            {items.map((item, i) => (
              <li
                key={item.id}
                id={`palette-${item.id}`}
                role="option"
                aria-selected={i === index}
                onMouseEnter={() => {
                  setIndex(i);
                }}
                onClick={() => {
                  go(item);
                }}
                className={cn(
                  'flex cursor-pointer items-center gap-2 rounded-md px-2 py-2 text-sm [&_svg]:size-4 [&_svg]:text-fg-muted',
                  i === index && 'bg-surface-muted',
                )}
              >
                {item.icon}
                <span className="flex-1 truncate">{item.label}</span>
                {item.hint ? (
                  <span className="font-mono text-xs text-fg-muted">{item.hint}</span>
                ) : null}
              </li>
            ))}
          </ul>
        </D.Content>
      </D.Portal>
    </D.Root>
  );
}

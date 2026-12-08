import { Tabs as T } from 'radix-ui';
import type { ReactNode } from 'react';

export function Tabs({
  value,
  onValueChange,
  tabs,
}: {
  value: string;
  onValueChange: (value: string) => void;
  tabs: { value: string; label: ReactNode; content: ReactNode }[];
}) {
  return (
    <T.Root value={value} onValueChange={onValueChange}>
      <T.List className="flex gap-1 overflow-x-auto border-b border-border" aria-label="Sections">
        {tabs.map((t) => (
          <T.Trigger
            key={t.value}
            value={t.value}
            className="relative -mb-px shrink-0 rounded-t-lg border-b-2 border-transparent px-3 py-2.5 text-sm whitespace-nowrap text-fg-muted transition-colors hover:bg-surface-muted/60 hover:text-fg data-[state=active]:border-brand-600 data-[state=active]:font-medium data-[state=active]:text-fg"
          >
            {t.label}
          </T.Trigger>
        ))}
      </T.List>
      {tabs.map((t) => (
        <T.Content
          key={t.value}
          value={t.value}
          className="animate-fade-in pt-5 focus-visible:outline-none"
        >
          {t.content}
        </T.Content>
      ))}
    </T.Root>
  );
}

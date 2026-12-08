import { Check, ChevronDown } from 'lucide-react';
import { Select as S } from 'radix-ui';
import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';

export interface SelectOption {
  value: string;
  label: string;
  /** Coloured dot shown before the label (statuses, priorities, types). */
  color?: string | undefined;
  icon?: ReactNode;
  description?: string;
  disabled?: boolean;
}

/**
 * Styled, accessible select (Radix) with optional colour dots and icons.
 * Radix forbids empty-string values, so "none" is represented by `emptyLabel`.
 */
export function Select({
  value,
  onChange,
  options,
  label,
  placeholder = 'Select…',
  disabled,
  className,
  size = 'md',
  id,
  emptyLabel,
}: {
  value: string;
  onChange: (value: string) => void;
  options: SelectOption[];
  /** Accessible name. */
  label: string;
  placeholder?: string;
  disabled?: boolean;
  className?: string;
  size?: 'sm' | 'md';
  id?: string;
  /** When set, offers a "none" choice that maps to the empty string. */
  emptyLabel?: string;
}) {
  const NONE = '__none__';
  const all: SelectOption[] = emptyLabel
    ? [{ value: NONE, label: emptyLabel }, ...options]
    : options;
  const current = all.find((o) => o.value === (value === '' && emptyLabel ? NONE : value));
  return (
    <S.Root
      value={value === '' && emptyLabel ? NONE : value}
      onValueChange={(v) => {
        onChange(v === NONE ? '' : v);
      }}
      disabled={disabled}
    >
      <S.Trigger
        id={id}
        aria-label={label}
        className={cn(
          'flex w-full items-center gap-2 rounded-lg border border-border bg-surface-raised px-3 text-left text-sm shadow-xs transition-[border-color,box-shadow] outline-none hover:border-brand-300 focus-visible:border-brand-500 focus-visible:ring-4 focus-visible:ring-brand-500/15 disabled:cursor-not-allowed disabled:opacity-60 data-[state=open]:border-brand-500 data-[state=open]:ring-4 data-[state=open]:ring-brand-500/15',
          size === 'sm' ? 'h-8' : 'h-9',
          className,
        )}
      >
        {current?.color ? (
          <span
            className="size-2.5 shrink-0 rounded-full"
            style={{ backgroundColor: current.color }}
            aria-hidden
          />
        ) : null}
        {current?.icon ? <span className="shrink-0 [&_svg]:size-4">{current.icon}</span> : null}
        <span className={cn('min-w-0 flex-1 truncate', !current && 'text-fg-muted')}>
          <S.Value placeholder={placeholder}>{current?.label}</S.Value>
        </span>
        <S.Icon>
          <ChevronDown className="size-4 text-fg-muted" aria-hidden />
        </S.Icon>
      </S.Trigger>
      <S.Portal>
        <S.Content
          position="popper"
          sideOffset={6}
          className="z-50 max-h-80 min-w-[var(--radix-select-trigger-width)] animate-scale-in overflow-hidden rounded-xl border border-border bg-surface-raised p-1 shadow-[var(--shadow-lift)]"
        >
          <S.Viewport>
            {all.map((o) => (
              <S.Item
                key={o.value}
                value={o.value}
                disabled={o.disabled}
                className="relative flex cursor-default items-center gap-2 rounded-lg py-1.5 pr-8 pl-2 text-sm outline-none select-none data-[disabled]:opacity-40 data-[highlighted]:bg-brand-50 data-[highlighted]:text-brand-800 dark:data-[highlighted]:bg-brand-500/15 dark:data-[highlighted]:text-brand-100"
              >
                {o.color ? (
                  <span
                    className="size-2.5 shrink-0 rounded-full"
                    style={{ backgroundColor: o.color }}
                    aria-hidden
                  />
                ) : null}
                {o.icon ? <span className="shrink-0 [&_svg]:size-4">{o.icon}</span> : null}
                <span className="min-w-0">
                  <S.ItemText>{o.label}</S.ItemText>
                  {o.description ? (
                    <span className="block text-xs text-fg-muted">{o.description}</span>
                  ) : null}
                </span>
                <S.ItemIndicator className="absolute right-2">
                  <Check className="size-4 text-brand-600" aria-hidden />
                </S.ItemIndicator>
              </S.Item>
            ))}
          </S.Viewport>
        </S.Content>
      </S.Portal>
    </S.Root>
  );
}

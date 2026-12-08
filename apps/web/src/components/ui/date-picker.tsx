import { CalendarDays, ChevronLeft, ChevronRight, X } from 'lucide-react';
import { Popover } from 'radix-ui';
import { useMemo, useRef, useState, type KeyboardEvent } from 'react';
import {
  addDaysIso,
  addMonthsIso,
  formatIso,
  fromIso,
  monthGrid,
  relativeDay,
  sameMonth,
  todayIso,
  weekStart,
  type IsoDate,
} from '@/lib/dates';
import { cn } from '@/lib/utils';

export interface DatePickerProps {
  value: IsoDate | null;
  onChange: (value: IsoDate | null) => void;
  /** Accessible name of the field, e.g. "Due date". */
  label: string;
  placeholder?: string;
  disabled?: boolean;
  /** Dates before this are not selectable. */
  min?: IsoDate | undefined;
  /** Colour the trigger red when the date has passed (for due dates). */
  highlightPast?: boolean;
  className?: string;
  id?: string;
}

const SHORTCUTS: { label: string; days: number }[] = [
  { label: 'Today', days: 0 },
  { label: 'Tomorrow', days: 1 },
  { label: 'Next week', days: 7 },
  { label: 'In 2 weeks', days: 14 },
];

/**
 * A calendar popover replacing the browser's native date input: keyboard
 * navigable (arrows, PageUp/PageDown, Home/End, Enter), with quick shortcuts
 * and a clear button. Values are local calendar dates ('YYYY-MM-DD').
 */
export function DatePicker({
  value,
  onChange,
  label,
  placeholder = 'Pick a date',
  disabled,
  min,
  highlightPast,
  className,
  id,
}: DatePickerProps) {
  const [open, setOpen] = useState(false);
  const [focus, setFocus] = useState<IsoDate>(() => value ?? todayIso());
  const gridRef = useRef<HTMLDivElement>(null);
  const firstDay = useMemo(() => weekStart(), []);
  const today = todayIso();
  const days = monthGrid(focus, firstDay);
  const weekdays = days
    .slice(0, 7)
    .map((d) => fromIso(d).toLocaleDateString(undefined, { weekday: 'narrow' }));
  const monthTitle = fromIso(focus).toLocaleDateString(undefined, {
    month: 'long',
    year: 'numeric',
  });
  const past = Boolean(highlightPast && value && value < today);
  const rel = value ? relativeDay(value, today) : null;

  const pick = (iso: IsoDate | null) => {
    if (iso && min && iso < min) return;
    onChange(iso);
    setOpen(false);
  };

  const moveFocus = (iso: IsoDate) => {
    setFocus(iso);
    requestAnimationFrame(() => {
      gridRef.current?.querySelector<HTMLButtonElement>(`[data-day="${iso}"]`)?.focus();
    });
  };

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const keys: Record<string, () => IsoDate> = {
      ArrowLeft: () => addDaysIso(focus, -1),
      ArrowRight: () => addDaysIso(focus, 1),
      ArrowUp: () => addDaysIso(focus, -7),
      ArrowDown: () => addDaysIso(focus, 7),
      PageUp: () => addMonthsIso(focus, -1),
      PageDown: () => addMonthsIso(focus, 1),
      Home: () => addDaysIso(focus, -((fromIso(focus).getDay() - firstDay + 7) % 7)),
      End: () => addDaysIso(focus, 6 - ((fromIso(focus).getDay() - firstDay + 7) % 7)),
    };
    const next = keys[e.key];
    if (next) {
      e.preventDefault();
      moveFocus(next());
    }
  };

  return (
    <Popover.Root
      open={open}
      onOpenChange={(o) => {
        setOpen(o);
        if (o) setFocus(value ?? todayIso());
      }}
    >
      <div className={cn('group relative', className)}>
        <Popover.Trigger asChild disabled={disabled}>
          <button
            id={id}
            type="button"
            aria-label={value ? `${label}: ${formatIso(value)}` : `${label}: not set`}
            className={cn(
              'flex h-9 w-full items-center gap-2 rounded-lg border border-border bg-surface-raised px-3 text-left text-sm shadow-xs transition-[border-color,box-shadow] hover:border-brand-300 focus-visible:border-brand-500 focus-visible:ring-4 focus-visible:ring-brand-500/15 focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-60',
              open && 'border-brand-500 ring-4 ring-brand-500/15',
            )}
          >
            <CalendarDays
              className={cn('size-4 shrink-0', past ? 'text-danger' : 'text-fg-muted')}
              aria-hidden
            />
            {value ? (
              <span className={cn('min-w-0 flex-1 truncate', past && 'font-medium text-danger')}>
                {formatIso(value, { month: 'short', day: 'numeric', year: 'numeric' })}
                {rel ? (
                  <span className={cn('ml-1.5 text-xs', past ? 'text-danger/80' : 'text-fg-muted')}>
                    · {rel}
                  </span>
                ) : null}
              </span>
            ) : (
              <span className="flex-1 text-fg-muted/80">{placeholder}</span>
            )}
          </button>
        </Popover.Trigger>
        {value && !disabled ? (
          <button
            type="button"
            aria-label={`Clear ${label}`}
            onClick={() => {
              onChange(null);
            }}
            className="absolute top-1/2 right-2 hidden -translate-y-1/2 rounded p-0.5 text-fg-muted group-hover:block hover:bg-surface-muted hover:text-fg focus-visible:block"
          >
            <X className="size-3.5" aria-hidden />
          </button>
        ) : null}
      </div>
      <Popover.Portal>
        <Popover.Content
          align="start"
          sideOffset={6}
          className="z-50 w-72 animate-scale-in rounded-2xl border border-border bg-surface-raised p-3 shadow-[var(--shadow-lift)]"
          onOpenAutoFocus={(e) => {
            e.preventDefault();
            moveFocus(value ?? todayIso());
          }}
        >
          <div className="mb-2 flex items-center justify-between">
            <button
              type="button"
              aria-label="Previous month"
              onClick={() => {
                setFocus(addMonthsIso(focus, -1));
              }}
              className="rounded-lg p-1.5 text-fg-muted hover:bg-surface-muted hover:text-fg"
            >
              <ChevronLeft className="size-4" aria-hidden />
            </button>
            <span className="text-sm font-semibold" aria-live="polite">
              {monthTitle}
            </span>
            <button
              type="button"
              aria-label="Next month"
              onClick={() => {
                setFocus(addMonthsIso(focus, 1));
              }}
              className="rounded-lg p-1.5 text-fg-muted hover:bg-surface-muted hover:text-fg"
            >
              <ChevronRight className="size-4" aria-hidden />
            </button>
          </div>
          <div role="grid" aria-label={monthTitle} ref={gridRef} onKeyDown={onKeyDown}>
            <div
              role="row"
              className="mb-1 grid grid-cols-7 text-center text-[11px] font-medium text-fg-muted"
            >
              {weekdays.map((w, i) => (
                <span role="columnheader" key={i}>
                  {w}
                </span>
              ))}
            </div>
            {[0, 1, 2, 3, 4, 5].map((week) => (
              <div role="row" key={week} className="grid grid-cols-7">
                {days.slice(week * 7, week * 7 + 7).map((d) => {
                  const selected = d === value;
                  const isToday = d === today;
                  const outside = !sameMonth(d, focus);
                  const blocked = Boolean(min && d < min);
                  return (
                    <span role="gridcell" key={d} aria-selected={selected}>
                      <button
                        type="button"
                        data-day={d}
                        tabIndex={d === focus ? 0 : -1}
                        disabled={blocked}
                        aria-label={formatIso(d, {
                          weekday: 'long',
                          month: 'long',
                          day: 'numeric',
                          year: 'numeric',
                        })}
                        onClick={() => {
                          pick(d);
                        }}
                        className={cn(
                          'relative m-0.5 flex size-8 items-center justify-center rounded-lg text-sm transition-colors focus-visible:ring-2 focus-visible:ring-brand-500 focus-visible:outline-none disabled:opacity-30',
                          outside ? 'text-fg-muted/50' : 'text-fg',
                          !selected &&
                            'hover:bg-brand-50 hover:text-brand-700 dark:hover:bg-brand-500/15 dark:hover:text-brand-100',
                          selected &&
                            'bg-gradient-to-b from-brand-500 to-brand-600 font-semibold text-white shadow-sm',
                          isToday && !selected && 'font-semibold text-brand-600',
                        )}
                      >
                        {fromIso(d).getDate()}
                        {isToday ? (
                          <span
                            aria-hidden
                            className={cn(
                              'absolute bottom-1 size-1 rounded-full',
                              selected ? 'bg-white' : 'bg-brand-500',
                            )}
                          />
                        ) : null}
                      </button>
                    </span>
                  );
                })}
              </div>
            ))}
          </div>
          <div className="mt-3 flex flex-wrap gap-1.5 border-t border-border pt-3">
            {SHORTCUTS.map((s) => (
              <button
                key={s.label}
                type="button"
                onClick={() => {
                  pick(addDaysIso(today, s.days));
                }}
                className="rounded-full border border-border px-2.5 py-1 text-xs hover:border-brand-300 hover:bg-brand-50 hover:text-brand-700 dark:hover:bg-brand-500/15 dark:hover:text-brand-100"
              >
                {s.label}
              </button>
            ))}
            {value ? (
              <button
                type="button"
                onClick={() => {
                  pick(null);
                }}
                className="ml-auto rounded-full px-2.5 py-1 text-xs text-fg-muted hover:bg-surface-muted hover:text-danger"
              >
                Clear
              </button>
            ) : null}
          </div>
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}

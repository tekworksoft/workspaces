import { useId, useState, type ReactNode } from 'react';
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { cn } from '@/lib/utils';

/** A titled card holding one chart, with a toggle to the same data as a table. */
export function ChartCard({
  title,
  subtitle,
  children,
  table,
  className,
}: {
  title: string;
  subtitle?: string;
  children: ReactNode;
  table: { columns: string[]; rows: (string | number)[][] };
  className?: string;
}) {
  const [showTable, setShowTable] = useState(false);
  const id = useId();
  return (
    <section
      aria-labelledby={id}
      className={cn('rounded-xl border border-border bg-surface-raised p-4', className)}
    >
      <header className="mb-3 flex items-start gap-2">
        <div className="min-w-0 flex-1">
          <h2 id={id} className="text-sm font-semibold">
            {title}
          </h2>
          {subtitle ? <p className="text-xs text-fg-muted">{subtitle}</p> : null}
        </div>
        <button
          type="button"
          className="text-xs text-fg-muted hover:text-fg hover:underline"
          aria-pressed={showTable}
          onClick={() => {
            setShowTable((v) => !v);
          }}
        >
          {showTable ? 'Show chart' : 'Show table'}
        </button>
      </header>
      {showTable ? (
        <div className="max-h-72 overflow-auto">
          <table className="w-full text-sm">
            <thead className="text-left text-xs text-fg-muted">
              <tr>
                {table.columns.map((c) => (
                  <th key={c} className="py-1 pr-3 font-medium">
                    {c}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {table.rows.map((r, i) => (
                <tr key={i} className="border-t border-border">
                  {r.map((v, j) => (
                    <td key={j} className="py-1 pr-3 tabular-nums">
                      {v}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        children
      )}
    </section>
  );
}

export interface LineSeries {
  key: string;
  label: string;
  /** Categorical slot (1-3) from the validated palette, assigned in fixed order. */
  slot: 1 | 2 | 3;
}

function TrendTooltip({
  active,
  label,
  payload,
  series,
}: {
  active?: boolean;
  label?: string | number;
  payload?: readonly { dataKey?: unknown; value?: unknown }[];
  series: LineSeries[];
}) {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-lg border border-border bg-surface-raised px-3 py-2 text-xs shadow-lg">
      <p className="mb-1 font-medium">{label}</p>
      {series.map((s) => {
        const value = payload.find((p) => p.dataKey === s.key)?.value;
        return (
          <p key={s.key} className="flex items-center gap-2">
            <span
              className="inline-block h-0.5 w-3 rounded"
              style={{ backgroundColor: `var(--series-${s.slot})` }}
              aria-hidden
            />
            <span className="text-fg-muted">{s.label}</span>
            <span className="ml-auto font-medium tabular-nums">
              {typeof value === 'number' ? value.toLocaleString() : '—'}
            </span>
          </p>
        );
      })}
    </div>
  );
}

/** Change over time for 1–3 series, one shared axis, crosshair tooltip and legend. */
export function TrendChart({
  data,
  xKey,
  series,
  height = 220,
}: {
  data: Record<string, string | number>[];
  xKey: string;
  series: LineSeries[];
  height?: number;
}) {
  return (
    <div>
      {series.length > 1 ? (
        <ul className="mb-2 flex flex-wrap gap-4 text-xs text-fg-muted" aria-label="Legend">
          {series.map((s) => (
            <li key={s.key} className="flex items-center gap-1.5">
              <span
                className="inline-block h-0.5 w-4 rounded"
                style={{ backgroundColor: `var(--series-${s.slot})` }}
                aria-hidden
              />
              {s.label}
            </li>
          ))}
        </ul>
      ) : null}
      <div style={{ height }}>
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={data} margin={{ top: 4, right: 8, bottom: 0, left: -16 }}>
            <CartesianGrid stroke="var(--chart-grid)" vertical={false} />
            <XAxis
              dataKey={xKey}
              tick={{ fill: 'var(--chart-text)', fontSize: 11 }}
              tickLine={false}
              axisLine={{ stroke: 'var(--chart-grid)' }}
              minTickGap={24}
            />
            <YAxis
              allowDecimals={false}
              tick={{ fill: 'var(--chart-text)', fontSize: 11 }}
              tickLine={false}
              axisLine={false}
              width={44}
            />
            <Tooltip
              cursor={{ stroke: 'var(--chart-text)', strokeDasharray: '3 3' }}
              content={(props) => (
                <TrendTooltip
                  active={props.active}
                  label={
                    typeof props.label === 'number' || typeof props.label === 'string'
                      ? props.label
                      : undefined
                  }
                  payload={props.payload}
                  series={series}
                />
              )}
            />
            {series.map((s) => (
              <Line
                key={s.key}
                type="linear"
                dataKey={s.key}
                name={s.label}
                stroke={`var(--series-${s.slot})`}
                strokeWidth={2}
                dot={false}
                activeDot={{ r: 4, strokeWidth: 2, stroke: 'var(--surface-raised)' }}
                isAnimationActive={false}
              />
            ))}
          </LineChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}

/**
 * Magnitude by category as horizontal bars in one hue, sorted, with the value
 * printed at each bar end (so no legend or axis is needed). Each category may
 * carry its own swatch (e.g. a status colour) beside its name for identity.
 */
export function BarList({
  items,
  valueLabel,
  max,
}: {
  items: { key: string; label: string; value: number; swatch?: string; hint?: string }[];
  valueLabel: string;
  max?: number;
}) {
  const top = max ?? Math.max(1, ...items.map((i) => i.value));
  if (items.length === 0)
    return <p className="py-6 text-center text-sm text-fg-muted">No data yet.</p>;
  return (
    <ul className="space-y-2" aria-label={valueLabel}>
      {items.map((i) => (
        <li
          key={i.key}
          className="group"
          title={`${i.label}: ${i.value.toLocaleString()} ${valueLabel}`}
        >
          <div className="mb-1 flex items-center gap-2 text-xs">
            {i.swatch ? (
              <span
                className="size-2 rounded-full"
                style={{ backgroundColor: i.swatch }}
                aria-hidden
              />
            ) : null}
            <span className="min-w-0 flex-1 truncate">{i.label}</span>
            {i.hint ? <span className="text-fg-muted">{i.hint}</span> : null}
            <span className="font-medium tabular-nums">{i.value.toLocaleString()}</span>
          </div>
          <div className="h-2 rounded-sm bg-surface-muted">
            <div
              className="h-full rounded-sm transition-[width] group-hover:opacity-80"
              style={{
                width: `${Math.max(i.value > 0 ? 2 : 0, (i.value / top) * 100)}%`,
                backgroundColor: 'var(--series-1)',
              }}
            />
          </div>
        </li>
      ))}
    </ul>
  );
}

/** A headline number with a short label; used where a chart would add nothing. */
const ACCENTS = {
  brand: 'from-brand-500 to-brand-700',
  sky: 'from-sky-400 to-blue-600',
  emerald: 'from-emerald-400 to-teal-600',
  amber: 'from-amber-400 to-orange-500',
  rose: 'from-rose-400 to-pink-600',
  violet: 'from-violet-400 to-fuchsia-600',
} as const;

export type Accent = keyof typeof ACCENTS;

export function StatTile({
  label,
  value,
  hint,
  icon,
  tone = 'default',
  accent = 'brand',
}: {
  label: string;
  value: string | number;
  hint?: string;
  icon?: ReactNode;
  tone?: 'default' | 'warning' | 'danger';
  accent?: Accent;
}) {
  return (
    <div className="group relative overflow-hidden rounded-2xl border border-border bg-surface-raised p-5 shadow-[var(--shadow-soft)] transition duration-200 hover:-translate-y-0.5 hover:shadow-[var(--shadow-lift)]">
      <div
        aria-hidden
        className={cn(
          'pointer-events-none absolute -top-10 -right-10 size-32 rounded-full bg-gradient-to-br opacity-10 blur-2xl transition-opacity group-hover:opacity-20',
          ACCENTS[accent],
        )}
      />
      <div className="relative flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="text-sm font-medium text-fg-muted">{label}</div>
          <div
            className={cn(
              'mt-2 text-3xl font-bold tracking-tight tabular-nums',
              tone === 'warning' && 'text-warning',
              tone === 'danger' && 'text-danger',
            )}
          >
            {typeof value === 'number' ? value.toLocaleString() : value}
          </div>
        </div>
        {icon ? (
          <span
            className={cn(
              'flex size-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br text-white shadow-sm [&_svg]:size-5',
              ACCENTS[accent],
            )}
          >
            {icon}
          </span>
        ) : null}
      </div>
      {hint ? <p className="relative mt-2 text-xs text-fg-muted">{hint}</p> : null}
    </div>
  );
}

import {
  flexRender,
  getCoreRowModel,
  getFilteredRowModel,
  getPaginationRowModel,
  getSortedRowModel,
  useReactTable,
  type ColumnDef,
  type SortingState,
  type VisibilityState,
} from '@tanstack/react-table';
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  ChevronLeft,
  ChevronRight,
  Columns3,
  Search,
} from 'lucide-react';
import { DropdownMenu as M } from 'radix-ui';
import { useState, type ReactNode } from 'react';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { cn } from '@/lib/utils';

export type { ColumnDef } from '@tanstack/react-table';

/** Extra settings a column may carry in `meta`. */
export interface ColumnSettings {
  /** Name shown in the column picker (defaults to the column id). */
  label?: string;
  align?: 'left' | 'right';
  className?: string;
}

/** Column `meta` is untyped in TanStack Table; ours always has this shape. */
function settingsOf(meta: ColumnSettings | undefined): ColumnSettings {
  return meta ?? {};
}

export interface DataTableProps<T> {
  data: T[];
  columns: ColumnDef<T>[];
  /** Accessible caption. */
  caption: string;
  searchPlaceholder?: string;
  initialSorting?: SortingState;
  initialHidden?: VisibilityState;
  pageSize?: number;
  /** Extra controls placed in the toolbar, after the search box. */
  toolbar?: ReactNode;
  empty?: ReactNode;
  getRowId?: (row: T) => string;
  className?: string;
  /** Set false when searching happens elsewhere (e.g. on the server). */
  searchable?: boolean;
}

const PAGE_SIZES = ['10', '25', '50', '100'];

/**
 * Reusable data table on TanStack Table: global search, sortable columns,
 * column visibility and pagination. Rows render as a real <table> for
 * screen readers.
 */
export function DataTable<T>({
  data,
  columns,
  caption,
  searchPlaceholder = 'Search…',
  initialSorting = [],
  initialHidden = {},
  pageSize = 25,
  toolbar,
  empty,
  getRowId,
  className,
  searchable = true,
}: DataTableProps<T>) {
  const [sorting, setSorting] = useState<SortingState>(initialSorting);
  const [globalFilter, setGlobalFilter] = useState('');
  const [visibility, setVisibility] = useState<VisibilityState>(initialHidden);
  const [pagination, setPagination] = useState({ pageIndex: 0, pageSize });

  const table = useReactTable({
    data,
    columns,
    state: { sorting, globalFilter, columnVisibility: visibility, pagination },
    onSortingChange: setSorting,
    onGlobalFilterChange: setGlobalFilter,
    onColumnVisibilityChange: setVisibility,
    onPaginationChange: setPagination,
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getFilteredRowModel: getFilteredRowModel(),
    getPaginationRowModel: getPaginationRowModel(),
    autoResetPageIndex: true,
    ...(getRowId ? { getRowId } : {}),
  });

  const rows = table.getRowModel().rows;
  const filteredCount = table.getFilteredRowModel().rows.length;
  const { pageIndex } = table.getState().pagination;
  const pageCount = Math.max(1, table.getPageCount());
  const first = filteredCount === 0 ? 0 : pageIndex * pagination.pageSize + 1;
  const last = Math.min(filteredCount, (pageIndex + 1) * pagination.pageSize);
  const hideable = table.getAllLeafColumns().filter((c) => c.getCanHide());

  return (
    <div
      className={cn(
        'overflow-hidden rounded-2xl border border-border bg-surface-raised shadow-[var(--shadow-soft)]',
        className,
      )}
    >
      <div className="flex flex-wrap items-center gap-2 border-b border-border p-3">
        {searchable ? (
          <div className="relative w-full max-w-xs">
            <Search
              className="pointer-events-none absolute top-2.5 left-2.5 size-4 text-fg-muted"
              aria-hidden
            />
            <Input
              aria-label={searchPlaceholder}
              className="pl-8"
              placeholder={searchPlaceholder}
              value={globalFilter}
              onChange={(e) => {
                setGlobalFilter(e.target.value);
              }}
            />
          </div>
        ) : null}
        {toolbar}
        {hideable.length > 0 ? (
          <M.Root>
            <M.Trigger asChild>
              <button
                type="button"
                className="ml-auto flex h-9 items-center gap-1.5 rounded-lg border border-border px-3 text-sm text-fg-muted shadow-xs hover:border-brand-300 hover:text-fg"
              >
                <Columns3 className="size-4" aria-hidden /> Columns
              </button>
            </M.Trigger>
            <M.Portal>
              <M.Content
                align="end"
                sideOffset={6}
                className="z-50 min-w-48 animate-scale-in rounded-xl border border-border bg-surface-raised p-1 shadow-[var(--shadow-lift)]"
              >
                <M.Label className="px-2 py-1 text-xs text-fg-muted">Show columns</M.Label>
                {hideable.map((c) => (
                  <M.CheckboxItem
                    key={c.id}
                    checked={c.getIsVisible()}
                    onCheckedChange={(v) => {
                      c.toggleVisibility(v);
                    }}
                    onSelect={(e) => {
                      e.preventDefault();
                    }}
                    className="flex cursor-default items-center gap-2 rounded-lg px-2 py-1.5 text-sm outline-none data-[highlighted]:bg-surface-muted"
                  >
                    <span
                      className="flex size-4 items-center justify-center rounded border border-border data-[state=checked]:border-brand-600 data-[state=checked]:bg-brand-600"
                      data-state={c.getIsVisible() ? 'checked' : 'unchecked'}
                    >
                      <M.ItemIndicator>
                        <span className="block size-2 rounded-sm bg-white" />
                      </M.ItemIndicator>
                    </span>
                    {settingsOf(c.columnDef.meta).label ?? c.id}
                  </M.CheckboxItem>
                ))}
              </M.Content>
            </M.Portal>
          </M.Root>
        ) : null}
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <caption className="sr-only">{caption}</caption>
          <thead className="bg-surface-muted/70 text-left text-xs text-fg-muted">
            {table.getHeaderGroups().map((hg) => (
              <tr key={hg.id}>
                {hg.headers.map((h) => {
                  const sorted = h.column.getIsSorted();
                  const meta = settingsOf(h.column.columnDef.meta);
                  return (
                    <th
                      key={h.id}
                      scope="col"
                      aria-sort={
                        sorted === 'asc'
                          ? 'ascending'
                          : sorted === 'desc'
                            ? 'descending'
                            : undefined
                      }
                      className={cn(
                        'px-4 py-2.5 font-medium whitespace-nowrap',
                        meta.align === 'right' && 'text-right',
                        meta.className,
                      )}
                    >
                      {h.isPlaceholder ? null : h.column.getCanSort() ? (
                        <button
                          type="button"
                          onClick={h.column.getToggleSortingHandler()}
                          className={cn(
                            '-mx-1 inline-flex items-center gap-1 rounded px-1 hover:text-fg',
                            sorted && 'text-fg',
                          )}
                        >
                          {flexRender(h.column.columnDef.header, h.getContext())}
                          {sorted === 'asc' ? (
                            <ArrowUp className="size-3.5" aria-hidden />
                          ) : sorted === 'desc' ? (
                            <ArrowDown className="size-3.5" aria-hidden />
                          ) : (
                            <ArrowUpDown className="size-3.5 opacity-40" aria-hidden />
                          )}
                        </button>
                      ) : (
                        flexRender(h.column.columnDef.header, h.getContext())
                      )}
                    </th>
                  );
                })}
              </tr>
            ))}
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr
                key={row.id}
                className="border-t border-border transition-colors hover:bg-brand-50/40 dark:hover:bg-brand-500/5"
              >
                {row.getVisibleCells().map((cell) => {
                  const meta = settingsOf(cell.column.columnDef.meta);
                  return (
                    <td
                      key={cell.id}
                      className={cn(
                        'px-4 py-2.5 align-middle',
                        meta.align === 'right' && 'text-right tabular-nums',
                        meta.className,
                      )}
                    >
                      {flexRender(cell.column.columnDef.cell, cell.getContext())}
                    </td>
                  );
                })}
              </tr>
            ))}
            {rows.length === 0 ? (
              <tr>
                <td
                  colSpan={table.getVisibleLeafColumns().length}
                  className="px-4 py-12 text-center text-fg-muted"
                >
                  {globalFilter
                    ? `Nothing matches “${globalFilter}”.`
                    : (empty ?? 'Nothing here yet.')}
                </td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </div>

      <div className="flex flex-wrap items-center gap-3 border-t border-border px-4 py-2.5 text-sm text-fg-muted">
        <span>
          {first}–{last} of {filteredCount}
        </span>
        <span className="ml-auto flex items-center gap-2">
          <span className="hidden sm:inline">Rows per page</span>
          <div className="w-20">
            <Select
              label="Rows per page"
              size="sm"
              value={String(pagination.pageSize)}
              options={PAGE_SIZES.map((p) => ({ value: p, label: p }))}
              onChange={(v) => {
                table.setPageSize(Number(v));
              }}
            />
          </div>
          <button
            type="button"
            aria-label="Previous page"
            disabled={!table.getCanPreviousPage()}
            onClick={() => {
              table.previousPage();
            }}
            className="rounded-lg border border-border p-1.5 hover:bg-surface-muted disabled:opacity-40"
          >
            <ChevronLeft className="size-4" aria-hidden />
          </button>
          <span className="tabular-nums">
            {pageIndex + 1} / {pageCount}
          </span>
          <button
            type="button"
            aria-label="Next page"
            disabled={!table.getCanNextPage()}
            onClick={() => {
              table.nextPage();
            }}
            className="rounded-lg border border-border p-1.5 hover:bg-surface-muted disabled:opacity-40"
          >
            <ChevronRight className="size-4" aria-hidden />
          </button>
        </span>
      </div>
    </div>
  );
}

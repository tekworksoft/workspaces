import {
  flexRender,
  getCoreRowModel,
  useReactTable,
  type ColumnDef,
  type VisibilityState,
} from '@tanstack/react-table';
import { ArrowDown, ArrowUp, ArrowUpDown, Columns3, ListFilter, Search, X } from 'lucide-react';
import { useEffect, useState, type ReactNode } from 'react';
import { useDebounced } from '@/lib/hooks';
import type { TableParams } from '@/lib/table-params';
import { cn } from '@/lib/utils';
import { Button } from './ui/button';
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from './ui/dropdown-menu';
import { Input } from './ui/input';
import {
  Pagination,
  PaginationContent,
  PaginationEllipsis,
  PaginationItem,
  PaginationLink,
  PaginationNext,
  PaginationPrevious,
  pageWindow,
} from './ui/pagination';
import { Select } from './ui/select';
import { Skeleton } from './ui/skeleton';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from './ui/table';

/** Per-column display settings (column ids double as the server's sort keys). */
export interface ServerColumnMeta {
  label?: string;
  align?: 'left' | 'right';
  className?: string;
}

function metaOf(meta: ServerColumnMeta | undefined): ServerColumnMeta {
  return meta ?? {};
}

export interface FacetOption {
  value: string;
  label: string;
  icon?: ReactNode;
}

export interface Facet {
  key: string;
  label: string;
  options: FacetOption[];
}

type Update<S extends string> = (
  patch: Partial<Omit<TableParams<S>, 'filters'>> & { filters?: Record<string, string> },
) => void;

/** One-value filter in shadcn's "faceted filter" style: a dashed button that opens a menu. */
function FacetFilter({
  facet,
  value,
  onChange,
}: {
  facet: Facet;
  value: string;
  onChange: (value: string) => void;
}) {
  const current = facet.options.find((o) => o.value === value);
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          aria-label={
            current ? `Filter by ${facet.label}: ${current.label}` : `Filter by ${facet.label}`
          }
          className={cn(
            'inline-flex h-9 items-center gap-1.5 rounded-lg border border-dashed px-3 text-sm transition hover:bg-surface-muted focus-visible:ring-2 focus-visible:ring-brand-500 focus-visible:outline-none',
            current
              ? 'border-brand-400 bg-brand-50/60 text-brand-700 dark:bg-brand-500/10 dark:text-brand-100'
              : 'border-border text-fg-muted',
          )}
        >
          <ListFilter className="size-4" aria-hidden />
          {facet.label}
          {current ? (
            <>
              <span className="mx-0.5 h-4 w-px bg-current opacity-30" aria-hidden />
              <span className="rounded-md bg-brand-600 px-1.5 text-xs font-semibold text-white">
                {current.label}
              </span>
            </>
          ) : null}
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start">
        <DropdownMenuLabel>{facet.label}</DropdownMenuLabel>
        <DropdownMenuRadioGroup value={value} onValueChange={onChange}>
          <DropdownMenuRadioItem value="">Any</DropdownMenuRadioItem>
          {facet.options.map((o) => (
            <DropdownMenuRadioItem key={o.value} value={o.value}>
              {o.icon}
              {o.label}
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/**
 * A table whose paging, sorting, search and filters all run on the server.
 * It renders one page of rows and reports every change through `onChange`;
 * the caller keeps that state in the URL and refetches.
 */
export function ServerDataTable<T, S extends string>({
  caption,
  columns,
  data,
  total,
  params,
  onChange,
  loading,
  fetching,
  facets = [],
  searchPlaceholder = 'Search…',
  empty = 'Nothing matches these filters.',
  getRowId,
  initialHidden,
  actions,
}: {
  caption: string;
  columns: ColumnDef<T>[];
  data: T[];
  total: number;
  params: TableParams<S>;
  onChange: Update<S>;
  /** First load: show skeleton rows. */
  loading?: boolean;
  /** Refetching a new page: keep rows, show progress. */
  fetching?: boolean;
  facets?: Facet[];
  searchPlaceholder?: string;
  empty?: ReactNode;
  getRowId: (row: T) => string;
  initialHidden?: VisibilityState;
  actions?: ReactNode;
}) {
  const [visibility, setVisibility] = useState<VisibilityState>(initialHidden ?? {});
  const [search, setSearch] = useState(params.search);
  const debounced = useDebounced(search, 300);
  useEffect(() => {
    if (debounced.trim() !== params.search) onChange({ search: debounced });
  }, [debounced, params.search, onChange]);

  const pageCount = Math.max(1, Math.ceil(total / params.pageSize));
  const table = useReactTable({
    data,
    columns,
    getRowId,
    getCoreRowModel: getCoreRowModel(),
    manualPagination: true,
    manualSorting: true,
    manualFiltering: true,
    pageCount,
    state: {
      sorting: [{ id: params.sort, desc: params.dir === 'desc' }],
      pagination: { pageIndex: params.page - 1, pageSize: params.pageSize },
      columnVisibility: visibility,
    },
    onColumnVisibilityChange: setVisibility,
  });

  const activeFilters = facets.filter((f) => params.filters[f.key]);
  const from = total === 0 ? 0 : (params.page - 1) * params.pageSize + 1;
  const to = Math.min(total, params.page * params.pageSize);
  const visibleCount = table.getVisibleLeafColumns().length;

  const sortBy = (id: string, descFirst: boolean) => {
    if (params.sort === id) onChange({ dir: params.dir === 'asc' ? 'desc' : 'asc' });
    else onChange({ sort: id as S, dir: descFirst ? 'desc' : 'asc' });
  };

  return (
    <div className="overflow-hidden rounded-2xl border border-border bg-surface-raised shadow-[var(--shadow-soft)]">
      <div className="flex flex-wrap items-center gap-2 border-b border-border p-3">
        <div className="relative w-full sm:w-72">
          <Search
            className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-fg-muted"
            aria-hidden
          />
          <Input
            aria-label={searchPlaceholder}
            placeholder={searchPlaceholder}
            className="pl-9"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
            }}
          />
        </div>
        {facets.map((f) => (
          <FacetFilter
            key={f.key}
            facet={f}
            value={params.filters[f.key] ?? ''}
            onChange={(v) => {
              onChange({ filters: { [f.key]: v } });
            }}
          />
        ))}
        {activeFilters.length > 0 || params.search ? (
          <Button
            variant="ghost"
            size="sm"
            onClick={() => {
              setSearch('');
              onChange({
                search: '',
                filters: Object.fromEntries(facets.map((f) => [f.key, ''])),
              });
            }}
          >
            Reset <X aria-hidden />
          </Button>
        ) : null}
        <div className="ml-auto flex items-center gap-2">
          {actions}
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="secondary" size="sm">
                <Columns3 aria-hidden /> Columns
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuLabel>Show columns</DropdownMenuLabel>
              <DropdownMenuSeparator />
              {table
                .getAllLeafColumns()
                .filter((c) => c.getCanHide())
                .map((c) => (
                  <DropdownMenuCheckboxItem
                    key={c.id}
                    checked={c.getIsVisible()}
                    onCheckedChange={(v) => {
                      c.toggleVisibility(v);
                    }}
                    onSelect={(e) => {
                      e.preventDefault();
                    }}
                  >
                    {metaOf(c.columnDef.meta).label ?? c.id}
                  </DropdownMenuCheckboxItem>
                ))}
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>

      <div className="relative">
        {fetching ? (
          <div
            aria-hidden
            className="absolute inset-x-0 top-0 z-10 h-0.5 animate-pulse bg-gradient-to-r from-brand-500 via-accent-500 to-brand-500"
          />
        ) : null}
        <Table aria-busy={fetching || loading}>
          <caption className="sr-only">
            {caption}. Showing {from} to {to} of {total}.
          </caption>
          <TableHeader>
            {table.getHeaderGroups().map((group) => (
              <TableRow key={group.id} className="hover:bg-transparent">
                {group.headers.map((header) => {
                  const meta = metaOf(header.column.columnDef.meta);
                  // Sorting runs on the server, so a column is sortable unless it opts out.
                  const sortable = header.column.columnDef.enableSorting !== false;
                  const sorted = params.sort === header.column.id ? params.dir : false;
                  return (
                    <TableHead
                      key={header.id}
                      aria-sort={
                        sorted === 'asc'
                          ? 'ascending'
                          : sorted === 'desc'
                            ? 'descending'
                            : undefined
                      }
                      className={cn(meta.align === 'right' && 'text-right', meta.className)}
                    >
                      {sortable ? (
                        <button
                          type="button"
                          aria-label={`Sort by ${meta.label ?? header.column.id}`}
                          onClick={() => {
                            sortBy(
                              header.column.id,
                              header.column.columnDef.sortDescFirst ?? false,
                            );
                          }}
                          className={cn(
                            '-mx-2 inline-flex items-center gap-1 rounded-md px-2 py-1 uppercase transition hover:bg-surface-muted hover:text-fg',
                            sorted && 'text-fg',
                            meta.align === 'right' && 'flex-row-reverse',
                          )}
                        >
                          {flexRender(header.column.columnDef.header, header.getContext())}
                          {sorted === 'asc' ? (
                            <ArrowUp className="size-3.5" aria-hidden />
                          ) : sorted === 'desc' ? (
                            <ArrowDown className="size-3.5" aria-hidden />
                          ) : (
                            <ArrowUpDown className="size-3.5 opacity-40" aria-hidden />
                          )}
                        </button>
                      ) : (
                        flexRender(header.column.columnDef.header, header.getContext())
                      )}
                    </TableHead>
                  );
                })}
              </TableRow>
            ))}
          </TableHeader>
          <TableBody className={cn('transition-opacity', fetching && 'opacity-60')}>
            {loading ? (
              Array.from({ length: Math.min(params.pageSize, 8) }, (_, i) => (
                <TableRow key={i} className="hover:bg-transparent">
                  {Array.from({ length: visibleCount }, (__, j) => (
                    <TableCell key={j}>
                      <Skeleton className="h-5 w-full max-w-40" />
                    </TableCell>
                  ))}
                </TableRow>
              ))
            ) : table.getRowModel().rows.length === 0 ? (
              <TableRow className="hover:bg-transparent">
                <TableCell colSpan={visibleCount} className="py-16 text-center text-fg-muted">
                  {empty}
                </TableCell>
              </TableRow>
            ) : (
              table.getRowModel().rows.map((row) => (
                <TableRow key={row.id}>
                  {row.getVisibleCells().map((cell) => {
                    const meta = metaOf(cell.column.columnDef.meta);
                    return (
                      <TableCell
                        key={cell.id}
                        className={cn(meta.align === 'right' && 'text-right', meta.className)}
                      >
                        {flexRender(cell.column.columnDef.cell, cell.getContext())}
                      </TableCell>
                    );
                  })}
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </div>

      <div className="flex flex-wrap items-center gap-3 border-t border-border px-4 py-3 text-sm text-fg-muted">
        <span aria-live="polite">
          {total === 0 ? (
            'No results'
          ) : (
            <>
              Showing <span className="font-medium text-fg">{from.toLocaleString()}</span>–
              <span className="font-medium text-fg">{to.toLocaleString()}</span> of{' '}
              <span className="font-medium text-fg">{total.toLocaleString()}</span>
            </>
          )}
        </span>
        <span className="flex items-center gap-2">
          <span className="hidden sm:inline">Rows</span>
          <Select
            label="Rows per page"
            size="sm"
            className="w-20"
            value={String(params.pageSize)}
            onChange={(v) => {
              onChange({ pageSize: Number(v) });
            }}
            options={['10', '25', '50', '100'].map((v) => ({ value: v, label: v }))}
          />
        </span>
        <Pagination className="ml-auto justify-end">
          <PaginationContent>
            <PaginationItem>
              <PaginationPrevious
                disabled={params.page <= 1}
                onClick={() => {
                  onChange({ page: params.page - 1 });
                }}
              />
            </PaginationItem>
            {pageWindow(params.page, pageCount).map((p, i) =>
              p === null ? (
                <PaginationItem key={`gap-${String(i)}`}>
                  <PaginationEllipsis />
                </PaginationItem>
              ) : (
                <PaginationItem key={p}>
                  <PaginationLink
                    isActive={p === params.page}
                    aria-label={`Page ${String(p)}`}
                    onClick={() => {
                      onChange({ page: p });
                    }}
                  >
                    {p}
                  </PaginationLink>
                </PaginationItem>
              ),
            )}
            <PaginationItem>
              <PaginationNext
                disabled={params.page >= pageCount}
                onClick={() => {
                  onChange({ page: params.page + 1 });
                }}
              />
            </PaginationItem>
          </PaginationContent>
        </Pagination>
      </div>
    </div>
  );
}

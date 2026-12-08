import { useCallback, useMemo } from 'react';
import { useSearchParams } from 'react-router';

export interface TableParams<S extends string> {
  page: number;
  pageSize: number;
  sort: S;
  dir: 'asc' | 'desc';
  search: string;
  /** Filter values by key; empty string means "any". */
  filters: Record<string, string>;
}

/**
 * Table state (page, sort, search, filters) kept in the URL query, so it
 * survives reloads and can be shared. Changing anything but the page goes back
 * to page 1. Values are validated again by the API.
 */
export function useTableParams<S extends string>(options: {
  sorts: readonly S[];
  defaultSort: S;
  defaultDir?: 'asc' | 'desc';
  defaultPageSize?: number;
  filterKeys?: readonly string[];
}) {
  const [params, setParams] = useSearchParams();
  const {
    sorts,
    defaultSort,
    defaultDir = 'desc',
    defaultPageSize = 25,
    filterKeys = [],
  } = options;

  const state = useMemo<TableParams<S>>(() => {
    const sortRaw = params.get('sort');
    const sort = sorts.find((s) => s === sortRaw) ?? defaultSort;
    const dirRaw = params.get('dir');
    const dir = dirRaw === 'asc' || dirRaw === 'desc' ? dirRaw : defaultDir;
    const page = Math.max(1, Number.parseInt(params.get('page') ?? '1', 10) || 1);
    const sizeRaw = Number.parseInt(params.get('size') ?? '', 10);
    const pageSize = [10, 25, 50, 100].includes(sizeRaw) ? sizeRaw : defaultPageSize;
    const filters: Record<string, string> = {};
    for (const key of filterKeys) filters[key] = params.get(key) ?? '';
    return { page, pageSize, sort, dir, search: params.get('q') ?? '', filters };
  }, [params, sorts, defaultSort, defaultDir, defaultPageSize, filterKeys]);

  const update = useCallback(
    (patch: Partial<Omit<TableParams<S>, 'filters'>> & { filters?: Record<string, string> }) => {
      setParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          const put = (key: string, value: string, fallback: string) => {
            if (value === fallback || value === '') next.delete(key);
            else next.set(key, value);
          };
          if (patch.sort !== undefined) put('sort', patch.sort, defaultSort);
          if (patch.dir !== undefined) put('dir', patch.dir, defaultDir);
          if (patch.pageSize !== undefined)
            put('size', String(patch.pageSize), String(defaultPageSize));
          if (patch.search !== undefined) put('q', patch.search.trim(), '');
          for (const [key, value] of Object.entries(patch.filters ?? {})) put(key, value, '');
          const onlyPage = Object.keys(patch).every((k) => k === 'page');
          put('page', String(onlyPage ? (patch.page ?? 1) : 1), '1');
          return next;
        },
        { replace: true },
      );
    },
    [setParams, defaultSort, defaultDir, defaultPageSize],
  );

  return [state, update] as const;
}

/** The query string the API expects for these parameters. */
export function tableQueryString(state: TableParams<string>): string {
  const q = new URLSearchParams({
    page: String(state.page),
    pageSize: String(state.pageSize),
    sort: state.sort,
    dir: state.dir,
  });
  if (state.search.trim()) q.set('search', state.search.trim());
  for (const [key, value] of Object.entries(state.filters)) if (value) q.set(key, value);
  return q.toString();
}

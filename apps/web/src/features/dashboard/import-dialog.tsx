import { IMPORT_FIELDS, parseCsv, type ImportField } from '@taskforge/shared';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, CircleAlert, FileUp } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { NativeSelect } from '@/components/ui/input';
import { api } from '@/lib/api';
import { qk } from '@/lib/query';

const FIELD_LABELS: Record<ImportField, string> = {
  title: 'Title (required)',
  description: 'Description',
  status: 'Status',
  priority: 'Priority',
  type: 'Type',
  assigneeEmail: 'Assignee email',
  dueDate: 'Due date',
  startDate: 'Start date',
  storyPoints: 'Story points',
  estimateHours: 'Estimate (hours)',
  labels: 'Labels',
};

/** Header names we recognise automatically, including our own export's headers. */
const ALIASES: Record<ImportField, string[]> = {
  title: ['title', 'name', 'task', 'task name', 'task title', 'summary', 'subject'],
  description: ['description', 'details', 'notes', 'body'],
  status: ['status', 'state', 'column'],
  priority: ['priority'],
  type: ['type', 'issue type', 'task type'],
  assigneeEmail: ['assignee', 'assignees', 'assignee email', 'owner', 'email'],
  dueDate: ['due date', 'due', 'deadline'],
  startDate: ['start date', 'start'],
  storyPoints: ['story points', 'points', 'sp'],
  estimateHours: ['estimate (hours)', 'estimate', 'hours'],
  labels: ['labels', 'tags'],
};

type Mapping = Partial<Record<ImportField, number>>;

/** Exact header names first, then headers containing a known word ("Task Name" → title). */
function cellText(value: unknown): string {
  if (value === null || value === undefined) return '';
  if (value instanceof Date) return value.toISOString().slice(0, 10);
  if (typeof value === 'number' || typeof value === 'boolean') return String(value);
  return typeof value === 'string' ? value.trim() : '';
}

/** Reads the first sheet of an .xlsx file, or a CSV file, as rows of text. */
async function readTable(file: File): Promise<string[][]> {
  const name = file.name.toLowerCase();
  if (name.endsWith('.xlsx')) {
    const { readSheet } = await import('read-excel-file/browser');
    const sheet = await readSheet(file);
    return sheet.map((row) => row.map(cellText)).filter((row) => row.some((c) => c !== ''));
  }
  if (name.endsWith('.xls')) {
    throw new Error('Old .xls files are not supported. Save the sheet as .xlsx or CSV first.');
  }
  return parseCsv(await file.text());
}

export function autoMap(headers: string[]): Mapping {
  const map: Mapping = {};
  const normalized = headers.map((h) => h.trim().toLowerCase());
  const used = new Set<number>();
  for (const field of IMPORT_FIELDS) {
    const index = normalized.findIndex((h, i) => !used.has(i) && ALIASES[field].includes(h));
    if (index !== -1) {
      map[field] = index;
      used.add(index);
    }
  }
  for (const field of IMPORT_FIELDS) {
    if (map[field] !== undefined) continue;
    const index = normalized.findIndex(
      (h, i) =>
        !used.has(i) && ALIASES[field].some((a) => a.length > 2 && h.split(/[^a-z]+/).includes(a)),
    );
    if (index !== -1) {
      map[field] = index;
      used.add(index);
    }
  }
  return map;
}

/** Accepts YYYY-MM-DD, or anything the browser can parse as a date. */
function toIsoDate(value: string): string | undefined {
  const v = value.trim();
  if (!v) return undefined;
  if (/^\d{4}-\d{2}-\d{2}$/.test(v)) return v;
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? v : d.toISOString().slice(0, 10);
}

function toNumber(value: string): number | undefined {
  const v = value.trim();
  if (!v) return undefined;
  const n = Number(v);
  return Number.isFinite(n) ? n : undefined;
}

export function buildRows(rows: string[][], mapping: Mapping): Record<string, unknown>[] {
  return rows.map((cells) => {
    const get = (f: ImportField) => {
      const i = mapping[f];
      return i === undefined ? '' : (cells[i] ?? '').trim();
    };
    const out: Record<string, unknown> = { title: get('title') };
    const text = (f: ImportField) => {
      const v = get(f);
      if (v) out[f] = v;
    };
    text('description');
    text('status');
    text('priority');
    text('type');
    // Our own export lists several assignees separated by ";" — the first one is used.
    const assignee = get('assigneeEmail').split(';')[0]?.trim();
    if (assignee) out.assigneeEmail = assignee;
    const due = toIsoDate(get('dueDate'));
    if (due) out.dueDate = due;
    const start = toIsoDate(get('startDate'));
    if (start) out.startDate = start;
    const sp = toNumber(get('storyPoints'));
    if (sp !== undefined) out.storyPoints = sp;
    const est = toNumber(get('estimateHours'));
    if (est !== undefined) out.estimateHours = est;
    const labels = get('labels')
      .split(/[;,]/)
      .map((l) => l.trim())
      .filter(Boolean);
    if (labels.length) out.labels = labels.slice(0, 30);
    return out;
  });
}

function cell(value: unknown): string {
  return typeof value === 'string' || typeof value === 'number' ? String(value) : '—';
}

interface ImportResult {
  valid: number;
  created: number;
  dryRun: boolean;
  errors: { row: number; message: string }[];
}

export function ImportDialog({
  workspaceId,
  projectId,
  projectName,
  open,
  onOpenChange,
}: {
  workspaceId: string;
  projectId: string;
  projectName: string;
  open: boolean;
  onOpenChange: (o: boolean) => void;
}) {
  const qc = useQueryClient();
  const [fileName, setFileName] = useState<string | null>(null);
  const [headers, setHeaders] = useState<string[]>([]);
  const [body, setBody] = useState<string[][]>([]);
  const [mapping, setMapping] = useState<Mapping>({});
  const [check, setCheck] = useState<ImportResult | null>(null);

  const run = useMutation({
    mutationFn: (dryRun: boolean) =>
      api<ImportResult>(`/workspaces/${workspaceId}/import/tasks`, {
        method: 'POST',
        body: { projectId, dryRun, rows: buildRows(body, mapping) },
      }),
    onSuccess: (res, dryRun) => {
      setCheck(res);
      if (!dryRun && res.created > 0) {
        toast.success(`${res.created} tasks imported into ${projectName}`);
        void qc.invalidateQueries({ queryKey: ['tasks', workspaceId] });
        void qc.invalidateQueries({ queryKey: ['project'] });
        void qc.invalidateQueries({ queryKey: qk.projects(workspaceId) });
        onOpenChange(false);
      }
    },
  });

  const onFile = async (file: File | undefined) => {
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) {
      toast.error('Please use a file under 5 MB.');
      return;
    }
    let rows: string[][];
    try {
      rows = await readTable(file);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'That file could not be read.');
      return;
    }
    if (rows.length < 2) {
      toast.error('The file needs a header row and at least one task.');
      return;
    }
    const [head = [], ...rest] = rows;
    setFileName(file.name);
    setHeaders(head);
    setBody(rest);
    setMapping(autoMap(head));
    setCheck(null);
  };

  const preview = buildRows(body.slice(0, 5), mapping);

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title={`Import tasks into ${projectName}`}
      description="Upload an Excel or CSV file (for example from Excel, Google Sheets, Jira or Trello), match its columns, check it, then import. Nothing is created until every row is valid."
      className="max-w-3xl"
      footer={
        fileName ? (
          <>
            <Button
              variant="secondary"
              onClick={() => {
                onOpenChange(false);
              }}
            >
              Cancel
            </Button>
            <Button
              variant="secondary"
              disabled={mapping.title === undefined}
              loading={run.isPending && run.variables}
              onClick={() => {
                run.mutate(true);
              }}
            >
              Check file
            </Button>
            <Button
              disabled={!check || check.errors.length > 0 || mapping.title === undefined}
              loading={run.isPending && !run.variables}
              onClick={() => {
                run.mutate(false);
              }}
            >
              Import {body.length} tasks
            </Button>
          </>
        ) : undefined
      }
    >
      {!fileName ? (
        <label className="flex cursor-pointer flex-col items-center gap-2 rounded-xl border-2 border-dashed border-border p-8 text-center text-sm hover:bg-surface-muted">
          <FileUp className="size-7 text-fg-muted" aria-hidden />
          <span className="font-medium text-brand-600">Choose an Excel or CSV file</span>
          <span className="text-xs text-fg-muted">
            .xlsx or .csv. The first row must contain column names; for Excel, the first sheet is
            used. Counts as one import on your plan.
          </span>
          <input
            type="file"
            accept=".csv,text/csv,.xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
            className="sr-only"
            onChange={(e) => void onFile(e.target.files?.[0])}
          />
        </label>
      ) : (
        <div className="space-y-4">
          <p className="text-sm">
            <span className="font-medium">{fileName}</span> · {body.length} rows
          </p>
          {mapping.title === undefined ? (
            <p role="alert" className="text-sm text-danger">
              Choose which column holds the task title to continue.
            </p>
          ) : null}
          <div className="grid gap-2 sm:grid-cols-2">
            {IMPORT_FIELDS.map((f) => (
              <div key={f} className="flex items-center gap-2 text-sm">
                <label htmlFor={`map-${f}`} className="w-36 shrink-0">
                  {FIELD_LABELS[f]}
                </label>
                <NativeSelect
                  id={`map-${f}`}
                  className="h-8"
                  value={mapping[f] ?? ''}
                  onChange={(e) => {
                    const v = e.target.value;
                    setMapping((m) => {
                      const next = { ...m };
                      if (v === '') Reflect.deleteProperty(next, f);
                      else next[f] = Number(v);
                      return next;
                    });
                    setCheck(null);
                  }}
                >
                  <option value="">— not imported —</option>
                  {headers.map((h, i) => (
                    <option key={i} value={i}>
                      {h || `Column ${i + 1}`}
                    </option>
                  ))}
                </NativeSelect>
              </div>
            ))}
          </div>
          <div className="overflow-x-auto rounded-lg border border-border">
            <table className="w-full text-xs">
              <caption className="sr-only">Preview of the first rows</caption>
              <thead className="bg-surface-muted text-left">
                <tr>
                  <th className="px-2 py-1 font-medium">#</th>
                  <th className="px-2 py-1 font-medium">Title</th>
                  <th className="px-2 py-1 font-medium">Status</th>
                  <th className="px-2 py-1 font-medium">Priority</th>
                  <th className="px-2 py-1 font-medium">Assignee</th>
                  <th className="px-2 py-1 font-medium">Due</th>
                </tr>
              </thead>
              <tbody>
                {preview.map((r, i) => (
                  <tr key={i} className="border-t border-border">
                    <td className="px-2 py-1 text-fg-muted">{i + 1}</td>
                    <td className="max-w-56 truncate px-2 py-1">{cell(r.title)}</td>
                    <td className="px-2 py-1">{cell(r.status)}</td>
                    <td className="px-2 py-1">{cell(r.priority)}</td>
                    <td className="px-2 py-1">{cell(r.assigneeEmail)}</td>
                    <td className="px-2 py-1">{cell(r.dueDate)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {check ? (
            check.errors.length === 0 ? (
              <p className="flex items-center gap-2 text-sm text-success">
                <CheckCircle2 className="size-4" aria-hidden /> All {check.valid} rows are valid.
                Ready to import.
              </p>
            ) : (
              <div
                role="alert"
                className="rounded-lg border border-danger/40 bg-danger/5 p-3 text-sm"
              >
                <p className="mb-1 flex items-center gap-2 font-medium text-danger">
                  <CircleAlert className="size-4" aria-hidden /> {check.errors.length} row
                  {check.errors.length === 1 ? '' : 's'} need fixing
                </p>
                <ul className="max-h-40 space-y-0.5 overflow-y-auto text-xs">
                  {check.errors.slice(0, 50).map((e) => (
                    <li key={e.row}>
                      Row {e.row}: {e.message}
                    </li>
                  ))}
                </ul>
                <p className="mt-1 text-xs text-fg-muted">
                  Statuses, priorities and types must match names used in this workspace.
                </p>
              </div>
            )
          ) : null}
        </div>
      )}
    </Dialog>
  );
}

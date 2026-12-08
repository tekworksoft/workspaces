import { env } from './env';
import { supabase } from './supabase';

export interface ApiErrorBody {
  statusCode?: number;
  code?: string;
  error?: string;
  message?: string;
  limit?: number | null;
  used?: number | null;
  currentVersion?: number;
  detail?: unknown;
  issues?: { path: string; message: string }[];
}

export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly body: ApiErrorBody,
  ) {
    super(body.message ?? body.code ?? `Request failed (${status})`);
    this.name = 'ApiError';
  }

  get code(): string | undefined {
    return this.body.code;
  }

  /** Plan limits (seats, projects, tasks, AI quota) open the upgrade dialog. */
  get isPlanLimit(): boolean {
    return this.status === 403 && this.body.error === 'PlanLimit';
  }
}

function parseJson(text: string): unknown {
  try {
    return text ? (JSON.parse(text) as unknown) : undefined;
  } catch {
    return undefined;
  }
}

function toErrorBody(data: unknown): ApiErrorBody {
  return typeof data === 'object' && data !== null ? data : {};
}

async function authHeader(): Promise<Record<string, string>> {
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  return token ? { authorization: `Bearer ${token}` } : {};
}

export async function api<T>(
  path: string,
  init: { method?: string; body?: unknown; signal?: AbortSignal } = {},
): Promise<T> {
  const res = await fetch(`${env.VITE_API_URL}/v1${path}`, {
    method: init.method ?? 'GET',
    headers: {
      ...(await authHeader()),
      ...(init.body === undefined ? {} : { 'content-type': 'application/json' }),
    },
    body: init.body === undefined ? undefined : JSON.stringify(init.body),
    signal: init.signal,
  });
  if (res.status === 204) return undefined as T;
  const data = parseJson(await res.text());
  if (!res.ok) throw new ApiError(res.status, toErrorBody(data));
  return data as T;
}

export interface SseMessage {
  type: string;
  [key: string]: unknown;
}

/** POSTs and yields Server-Sent Events. Errors before the stream starts throw ApiError. */
export async function* apiStream(
  path: string,
  body: unknown,
  signal: AbortSignal,
): AsyncGenerator<SseMessage> {
  const res = await fetch(`${env.VITE_API_URL}/v1${path}`, {
    method: 'POST',
    headers: { ...(await authHeader()), 'content-type': 'application/json' },
    body: JSON.stringify(body),
    signal,
  });
  if (!res.ok || !res.body) {
    const text = await res.text();
    throw new ApiError(res.status, toErrorBody(parseJson(text)));
  }
  const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
  let buffer = '';
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += value;
    let index: number;
    while ((index = buffer.indexOf('\n\n')) !== -1) {
      const raw = buffer.slice(0, index);
      buffer = buffer.slice(index + 2);
      const data = raw
        .split('\n')
        .filter((l) => l.startsWith('data: '))
        .map((l) => l.slice(6))
        .join('\n');
      if (data) yield JSON.parse(data) as SseMessage;
    }
  }
}

export function errorMessage(err: unknown): string {
  if (err instanceof ApiError) {
    const messages: Record<string, string> = {
      FORBIDDEN: 'You do not have permission to do that.',
      NOT_FOUND: 'That item no longer exists or you cannot access it.',
      VERSION_CONFLICT: 'Someone else changed this just now. The latest version has been loaded.',
      VALIDATION_FAILED:
        err.body.issues?.map((i) => `${i.path}: ${i.message}`).join('; ') ??
        'Please check the form.',
      SLUG_TAKEN: 'That workspace URL is already taken.',
      ALREADY_INVITED: 'That person already has a pending invitation.',
      ALREADY_MEMBER: 'That person is already a member.',
      COMPLETION_BLOCKED: 'This task cannot be completed yet.',
      REOPEN_REASON_REQUIRED: 'Please give a reason for reopening.',
      TRANSITION_NOT_ALLOWED: 'Your workflow does not allow that status change.',
      SELF_REVIEW_NOT_ALLOWED: 'Someone else needs to review your resolution.',
      AI_NOT_CONFIGURED: 'AI is not configured for this platform yet.',
      INVITATION_EMAIL_MISMATCH: 'This invitation was sent to a different email address.',
      INVITATION_INVALID: 'This invitation has expired or was revoked.',
      PROJECT_NOT_ARCHIVED: 'Archive the project before deleting it.',
      CONFIRMATION_MISMATCH: 'The project key you typed does not match.',
    };
    return (err.code && messages[err.code]) ?? err.message;
  }
  return err instanceof Error ? err.message : 'Something went wrong.';
}

/** Authenticated GET of a file; triggers a browser download with the server's file name. */
export async function apiDownload(path: string, fallbackName: string): Promise<void> {
  const res = await fetch(`${env.VITE_API_URL}/v1${path}`, { headers: await authHeader() });
  if (!res.ok) throw new ApiError(res.status, toErrorBody(parseJson(await res.text())));
  const disposition = res.headers.get('content-disposition') ?? '';
  const name = /filename="([^"]+)"/.exec(disposition)?.[1] ?? fallbackName;
  const url = URL.createObjectURL(await res.blob());
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => {
    URL.revokeObjectURL(url);
  }, 1000);
}

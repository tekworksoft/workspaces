import {
  Inject,
  Injectable,
  Logger,
  type OnModuleDestroy,
  type OnModuleInit,
} from '@nestjs/common';
import { ENV, type Env } from '../config/env.js';
import { DatabaseService } from '../db/database.service.js';

export interface EmailJob {
  template: string;
  to: string;
  params: Record<string, string | number | null>;
  workspaceId?: string;
  /** Same key = same email; prevents duplicate sends on retries. */
  dedupeKey?: string;
}

interface OutboxRow {
  id: string;
  template_key: string;
  to_email: string;
  params: Record<string, string>;
  attempts: number;
  subject: string | null;
}

const MAX_ATTEMPTS = 6;

/**
 * Transactional email through a database outbox: callers enqueue inside their
 * business transaction, and a worker delivers through Brevo with retries and
 * exponential backoff. Templates live in `email_templates` and are editable by
 * the Super Admin; built-in fallbacks keep core flows working before that.
 */
@Injectable()
export class EmailService implements OnModuleInit, OnModuleDestroy {
  private readonly log = new Logger(EmailService.name);
  private timer: NodeJS.Timeout | undefined;
  private running = false;

  constructor(
    @Inject(ENV) private readonly env: Env,
    @Inject(DatabaseService) private readonly db: DatabaseService,
  ) {}

  onModuleInit(): void {
    if (this.env.EMAIL_WORKER_ENABLED) {
      if (!this.env.BREVO_API_KEY) {
        // Without a provider nothing can be delivered; leave emails queued
        // rather than marking them as sent.
        this.log.warn(
          'EMAIL_WORKER_ENABLED is true but BREVO_API_KEY is empty: emails stay queued.',
        );
        return;
      }
      this.log.log(`Email worker started; sending as ${this.env.EMAIL_FROM_ADDRESS}`);
      this.timer = setInterval(() => void this.drain(), 5_000);
      this.timer.unref();
    }
  }

  onModuleDestroy(): void {
    if (this.timer) clearInterval(this.timer);
  }

  async enqueue(jobs: EmailJob[]): Promise<void> {
    if (jobs.length === 0) return;
    await this.db.asService(async (db) => {
      for (const job of jobs) {
        await db.query(
          `insert into public.email_outbox (workspace_id, template_key, to_email, params, dedupe_key)
           values ($1, $2, $3, $4, $5) on conflict (dedupe_key) do nothing`,
          [job.workspaceId ?? null, job.template, job.to, job.params, job.dedupeKey ?? null],
        );
      }
    });
  }

  /** Sends due emails. Safe to run on several instances (SKIP LOCKED). */
  async drain(batchSize = 20): Promise<number> {
    if (this.running) return 0;
    this.running = true;
    try {
      return await this.db.asService(async (db) => {
        const { rows } = await db.query<OutboxRow>(
          `select o.id, o.template_key, o.to_email, o.params, o.attempts, t.subject
             from public.email_outbox o
             left join public.email_templates t on t.key = o.template_key
            where o.status in ('queued', 'failed') and o.next_attempt_at <= now() and o.attempts < $1
            order by o.next_attempt_at
            limit $2
            for update of o skip locked`,
          [MAX_ATTEMPTS, batchSize],
        );
        for (const row of rows) {
          try {
            const messageId = await this.send(row);
            await db.query(
              `update public.email_outbox set status = 'sent', sent_at = now(), attempts = attempts + 1,
                      provider_message_id = $2, last_error = null where id = $1`,
              [row.id, messageId],
            );
          } catch (err) {
            const message = err instanceof Error ? err.message.slice(0, 500) : 'unknown error';
            this.log.warn(`Email ${row.id} (${row.template_key}) failed: ${message}`);
            await db.query(
              `update public.email_outbox set status = 'failed', attempts = attempts + 1, last_error = $2,
                      next_attempt_at = now() + make_interval(secs => power(2, attempts + 1)::int * 30)
                where id = $1`,
              [row.id, message],
            );
          }
        }
        return rows.length;
      });
    } finally {
      this.running = false;
    }
  }

  private async send(row: OutboxRow): Promise<string> {
    const rendered = renderEmail(row.template_key, row.params, row.subject);
    if (!this.env.BREVO_API_KEY) throw new Error('BREVO_API_KEY is not configured');
    const res = await fetch('https://api.brevo.com/v3/smtp/email', {
      method: 'POST',
      headers: {
        'api-key': this.env.BREVO_API_KEY,
        'content-type': 'application/json',
        accept: 'application/json',
      },
      body: JSON.stringify({
        sender: { email: this.env.EMAIL_FROM_ADDRESS, name: this.env.EMAIL_FROM_NAME },
        to: [{ email: row.to_email }],
        subject: rendered.subject,
        htmlContent: rendered.html,
        textContent: rendered.text,
      }),
      signal: AbortSignal.timeout(15_000),
    });
    if (!res.ok) {
      // Brevo explains rejections (e.g. unverified sender) in the body.
      const detail = (await res.text().catch(() => '')).slice(0, 300);
      throw new Error(`Brevo responded ${res.status}: ${detail}`);
    }
    const body = (await res.json()) as { messageId?: string };
    return body.messageId ?? 'unknown';
  }
}

const escapeHtml = (s: string) =>
  s.replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] ?? c,
  );

interface Rendered {
  subject: string;
  text: string;
  html: string;
}

const BUILT_IN: Record<
  string,
  (p: Record<string, string>) => { subject: string; lines: string[]; cta?: [string, string] }
> = {
  workspace_created: (p) => ({
    subject: `Your workspace "${p.workspaceName}" is ready`,
    lines: [
      `Hi ${p.name},`,
      `Your workspace ${p.workspaceName} has been created on the Free plan.`,
    ],
    cta: ['Open workspace', p.url ?? ''],
  }),
  workspace_invitation: (p) => ({
    subject: `${p.inviterName} invited you to ${p.workspaceName}`,
    lines: [
      `${p.inviterName} invited you to join the workspace ${p.workspaceName} as ${p.roleName}.`,
      'This invitation expires in 7 days.',
    ],
    cta: ['Accept invitation', p.url ?? ''],
  }),
  payment_approved: (p) => ({
    subject: `Payment confirmed: ${p.workspaceName} is on ${p.planName}`,
    lines: [
      `Hi ${p.name},`,
      `We confirmed your payment of ${p.amount} for ${p.workspaceName}. The ${p.planName} plan is active until ${p.periodEnd}.`,
      p.invoiceNumber ? `Invoice ${p.invoiceNumber} is available on the Plan & usage page.` : '',
    ].filter(Boolean),
    cta: ['Open Plan & usage', p.url ?? ''],
  }),
  payment_rejected: (p) => ({
    subject: `We could not confirm your payment for ${p.workspaceName}`,
    lines: [
      `Hi ${p.name},`,
      `We could not confirm the payment of ${p.amount} for ${p.workspaceName}.`,
      `Reason: ${p.reason}`,
      'You can submit the payment details again from the Plan & usage page.',
    ],
    cta: ['Open Plan & usage', p.url ?? ''],
  }),
};

/** Renders with escaped parameters; template text never interpolates raw HTML. */
export function renderEmail(
  template: string,
  params: Record<string, string>,
  subjectOverride: string | null,
): Rendered {
  const build = BUILT_IN[template];
  if (!build) throw new Error(`Unknown email template ${template}`);
  const { subject, lines, cta } = build(params);
  const safeUrl = cta && /^https?:\/\//.test(cta[1]) ? cta[1] : null;
  const html = [
    ...lines.map((l) => `<p>${escapeHtml(l)}</p>`),
    safeUrl && cta ? `<p><a href="${escapeHtml(safeUrl)}">${escapeHtml(cta[0])}</a></p>` : '',
  ].join('');
  const text = [...lines, safeUrl && cta ? `${cta[0]}: ${safeUrl}` : '']
    .filter(Boolean)
    .join('\n\n');
  return { subject: subjectOverride ?? subject, html, text };
}

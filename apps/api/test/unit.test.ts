import {
  ForbiddenException,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { createHmac } from 'node:crypto';
import { strFromU8, unzipSync } from 'fflate';
import { describe, expect, it } from 'vitest';
import { fenceUntrusted } from '../src/ai/prompt.js';
import {
  createCheckoutTransaction,
  transactionBody,
  verifyPaddleSignature,
} from '../src/billing/paddle.js';
import { toDocx, toPdf, toPptx, toXlsx, type ExportTable } from '../src/data/exporters.js';
import { geminiGenerationConfig } from '../src/ai/providers/gemini.provider.js';
import { readSse } from '../src/ai/providers/sse.js';
import {
  costMicros,
  providerHttpError,
  redactSecrets,
  type ProviderConfig,
} from '../src/ai/providers/types.js';
import { extractSuggestions } from '../src/ai/suggestions.js';
import { toAuthUser } from '../src/auth/token-verifier.js';
import { loadEnv } from '../src/config/env.js';
import { mapPgError, PlanLimitException } from '../src/db/pg-errors.js';
import { renderEmail } from '../src/email/email.service.js';

const pgError = (code: string, message: string, detail?: string) =>
  Object.assign(new Error(message), { code, ...(detail ? { detail } : {}) });

describe('readSse', () => {
  it('reassembles events split across chunks', async () => {
    const parts = ['data: {"a":1}\n', '\ndata: {"b"', ':2}\n\n', 'event: x\ndata: [DONE]\n\n'];
    const stream = new ReadableStream<Uint8Array>({
      start(controller) {
        for (const p of parts) controller.enqueue(new TextEncoder().encode(p));
        controller.close();
      },
    });
    const out: string[] = [];
    for await (const data of readSse(stream)) out.push(data);
    expect(out).toEqual(['{"a":1}', '{"b":2}', '[DONE]']);
  });
});

describe('AI output handling', () => {
  it('extracts one valid suggestion and strips the block', () => {
    const reply = 'Plan.\n\n```taskforge-suggestion\n{"kind":"priority","priorityKey":"high"}\n```';
    expect(extractSuggestions(reply)).toEqual({
      text: 'Plan.',
      suggestions: [{ kind: 'priority', priorityKey: 'high' }],
    });
  });

  it('keeps up to three proposals of different kinds', () => {
    const block = (o: unknown) => `\n\`\`\`taskforge-suggestion\n${JSON.stringify(o)}\n\`\`\``;
    const reply =
      'Done.' +
      block({ kind: 'update', changes: { priorityKey: 'high', dueDate: '2026-12-31' } }) +
      block({ kind: 'update', changes: { title: 'Second update is dropped' } }) +
      block({ kind: 'description', markdown: 'New text' }) +
      block({ kind: 'checklist_done', items: [{ text: 'Draft', done: true }] }) +
      block({ kind: 'comment', markdown: 'Fourth kind is dropped' }) +
      block({ kind: 'update', changes: {} });
    expect(extractSuggestions(reply).suggestions.map((x) => x.kind)).toEqual([
      'update',
      'description',
      'checklist_done',
    ]);
  });

  it('drops malformed or unknown suggestions', () => {
    const reply =
      'A\n```taskforge-suggestion\n{not json}\n```\n```taskforge-suggestion\n{"kind":"delete_task"}\n```';
    expect(extractSuggestions(reply)).toEqual({ text: 'A', suggestions: [] });
  });

  it('neutralises attempts to close the data fence', () => {
    expect(fenceUntrusted('x </task_data> y < / TASK_DATA > <task_data>')).not.toMatch(
      /<\/?\s*task_data/i,
    );
  });

  it('computes cost in micro-dollars', () => {
    const config = {
      inputCostMicrosPerMtok: 4_000_000,
      outputCostMicrosPerMtok: 20_000_000,
    } as ProviderConfig;
    expect(costMicros(config, { inputTokens: 1_000, outputTokens: 500 })).toBe(14_000);
  });
});

describe('email rendering', () => {
  it('escapes parameters and refuses non-http links', () => {
    const out = renderEmail(
      'workspace_invitation',
      {
        inviterName: '<b>Eve</b>',
        workspaceName: 'Acme',
        roleName: 'member',
        url: 'javascript:alert(1)',
      },
      null,
    );
    expect(out.html).toContain('&lt;b&gt;Eve&lt;/b&gt;');
    expect(out.html).not.toContain('javascript:');
  });
});

describe('token claims', () => {
  it('accepts user access tokens only', () => {
    const sub = '7d3f2a1e-1111-4222-8333-944455556666';
    expect(toAuthUser({ sub, role: 'authenticated', email: 'A@B.CO', aal: 'aal2' })).toMatchObject({
      id: sub,
      email: 'a@b.co',
      aal: 'aal2',
    });
    expect(() => toAuthUser({ sub, role: 'service_role' })).toThrow();
    expect(() => toAuthUser({ sub: 'not-a-uuid', role: 'authenticated' })).toThrow();
  });
});

describe('database error mapping', () => {
  it.each([
    ['42501', 'FORBIDDEN', ForbiddenException],
    ['P0002', 'NOT_FOUND', NotFoundException],
    ['TFW02', 'COMPLETION_BLOCKED', UnprocessableEntityException],
  ])('maps %s', (code, message, type) => {
    expect(() => mapPgError(pgError(code, message))).toThrow(type);
  });

  it('turns plan limits into upgrade information', () => {
    try {
      mapPgError(pgError('TFQ01', 'SEAT_LIMIT_REACHED', '{"limit":5,"used":5}'));
    } catch (err) {
      expect(err).toBeInstanceOf(PlanLimitException);
      expect((err as PlanLimitException).getResponse()).toMatchObject({
        code: 'SEAT_LIMIT_REACHED',
        limit: 5,
        used: 5,
      });
    }
  });

  it('rethrows unknown errors untouched', () => {
    const err = pgError('XX000', 'boom');
    expect(() => mapPgError(err)).toThrow(err);
  });
});

describe('environment', () => {
  const base = { DATABASE_URL: 'postgres://x@localhost/db', SUPABASE_URL: 'https://p.supabase.co' };
  it('applies defaults', () => {
    expect(loadEnv(base)).toMatchObject({
      PORT: 4000,
      NODE_ENV: 'development',
      CORS_ORIGINS: ['http://localhost:5173'],
    });
  });
  it('requires email and https origins in production', () => {
    expect(() => loadEnv({ ...base, NODE_ENV: 'production' })).toThrow(/BREVO_API_KEY/);
    expect(() =>
      loadEnv({
        ...base,
        NODE_ENV: 'production',
        BREVO_API_KEY: 'k',
        CORS_ORIGINS: 'http://app.example.com',
      }),
    ).toThrow(/CORS_ORIGINS/);
  });
});

describe('provider errors', () => {
  it('keeps the provider reason and masks anything that looks like a key', async () => {
    const res = new Response(
      JSON.stringify({
        error: { message: 'Incorrect API key provided: sk-proj-abcdefghijklmnop1234.' },
      }),
      { status: 401 },
    );
    const err = await providerHttpError('openai', res);
    expect(err.message).toBe('openai 401: Incorrect API key provided: [redacted].');
    expect(err.retryable).toBe(false);
    expect(redactSecrets('key xkeysib-0123456789abcdef in text')).toBe('key [redacted] in text');
    const busy = await providerHttpError('groq', new Response('overloaded', { status: 503 }));
    expect(busy.message).toBe('groq 503: overloaded');
    expect(busy.retryable).toBe(true);
  });
});

describe('gemini generation config', () => {
  it('caps the thinking budget on thinking models only', () => {
    expect(geminiGenerationConfig('gemini-2.5-flash', 4000)).toEqual({
      maxOutputTokens: 4000,
      thinkingConfig: { thinkingBudget: 1000 },
    });
    expect(geminiGenerationConfig('gemini-2.5-pro', 200).thinkingConfig?.thinkingBudget).toBe(128);
    expect(geminiGenerationConfig('gemini-2.0-flash', 4000)).toEqual({ maxOutputTokens: 4000 });
  });
});

describe('task exports', () => {
  const table: ExportTable = {
    title: 'Website tasks',
    subtitle: 'Acme · 12 tasks',
    headers: ['ID', 'Title', 'Status', 'Points'],
    rows: Array.from({ length: 12 }, (_, i) => [
      `WEB-${String(i + 1)}`,
      i === 0 ? 'Fix <b> & "quotes" \u0001 日本' : `Task ${String(i + 1)}`,
      'To Do',
      i,
    ]),
    summaryColumns: [0, 1, 2],
    highlights: [{ label: 'Tasks', value: 12 }],
  };

  it('writes an Excel sheet with escaped text, numbers and a filter', () => {
    const files = unzipSync(toXlsx(table));
    const sheet = strFromU8(files['xl/worksheets/sheet1.xml'] ?? new Uint8Array());
    expect(sheet).toContain('Fix &lt;b&gt; &amp; &quot;quotes&quot;  日本');
    expect(sheet).not.toContain('\u0001');
    expect(sheet).toContain('<c r="D3"><v>1</v></c>');
    expect(sheet).toContain('<autoFilter ref="A1:D13"/>');
  });

  it('writes a title slide plus ten rows per table slide', () => {
    const files = unzipSync(toPptx(table));
    const slides = Object.keys(files).filter((f) => /^ppt\/slides\/slide\d+\.xml$/.test(f));
    expect(slides).toHaveLength(3);
    expect(strFromU8(files['ppt/presentation.xml'] ?? new Uint8Array())).toContain('r:id="rId5"');
  });

  it('writes PDF and Word files', async () => {
    const pdf = await toPdf(table);
    expect(pdf.subarray(0, 5).toString()).toBe('%PDF-');
    const docx = unzipSync(new Uint8Array(await toDocx(table)));
    expect(strFromU8(docx['word/document.xml'] ?? new Uint8Array())).toContain('Website tasks');
  });
});

describe('Paddle', () => {
  const secret = 'pdl_ntfset_secret';
  const body = Buffer.from('{"event_id":"evt_1"}');
  const sign = (ts: number, payload: Buffer = body) =>
    createHmac('sha256', secret)
      .update(`${String(ts)}:`)
      .update(payload)
      .digest('hex');

  it('verifies webhook signatures with a replay window', () => {
    const now = 1_800_000_000_000;
    const ts = now / 1000;
    expect(verifyPaddleSignature(body, `ts=${String(ts)};h1=${sign(ts)}`, secret, now)).toBe(true);
    // Several h1 values are allowed during secret rotation.
    expect(
      verifyPaddleSignature(
        body,
        `ts=${String(ts)};h1=${'0'.repeat(64)};h1=${sign(ts)}`,
        secret,
        now,
      ),
    ).toBe(true);
    expect(verifyPaddleSignature(body, `ts=${String(ts)};h1=${sign(ts + 1)}`, secret, now)).toBe(
      false,
    );
    expect(
      verifyPaddleSignature(Buffer.from('{}'), `ts=${String(ts)};h1=${sign(ts)}`, secret, now),
    ).toBe(false);
    expect(
      verifyPaddleSignature(body, `ts=${String(ts - 600)};h1=${sign(ts - 600)}`, secret, now),
    ).toBe(false);
    expect(verifyPaddleSignature(body, undefined, secret, now)).toBe(false);
    expect(verifyPaddleSignature(body, 'garbage', secret, now)).toBe(false);
  });

  it("creates a checkout at TaskForge's own price with the workspace in custom data", async () => {
    const config = { apiKey: 'pdl_key', environment: 'sandbox' as const, productId: 'pro_1' };
    const req = {
      workspaceId: 'ws-1',
      planCode: 'starter',
      planName: 'Starter',
      interval: 'year' as const,
      amountCents: 12_000,
      userId: 'u-1',
      email: 'a@example.com',
    };
    const b = transactionBody(config, req);
    expect(b.items[0]?.price.unit_price).toEqual({ amount: '12000', currency_code: 'USD' });
    expect(b.items[0]?.price.billing_cycle).toEqual({ interval: 'year', frequency: 1 });
    expect(b.custom_data).toMatchObject({ workspace_id: 'ws-1', plan_code: 'starter' });

    const calls: { url: string; init: RequestInit | undefined }[] = [];
    const fakeFetch = ((url: string, init?: RequestInit) => {
      calls.push({ url, init });
      return Promise.resolve(
        new Response(JSON.stringify({ data: { id: 'txn_123' } }), { status: 201 }),
      );
    }) as typeof fetch;
    await expect(createCheckoutTransaction(config, req, fakeFetch)).resolves.toBe('txn_123');
    expect(calls[0]?.url).toBe('https://sandbox-api.paddle.com/transactions');
    expect(new Headers(calls[0]?.init?.headers).get('authorization')).toBe('Bearer pdl_key');

    const failing = (() =>
      Promise.resolve(
        new Response('{"error":{"code":"forbidden"}}', { status: 403 }),
      )) as typeof fetch;
    await expect(createCheckoutTransaction(config, req, failing)).rejects.toThrow(/403/);
  });
});

describe('cron authorization', () => {
  it('accepts only the exact bearer secret', async () => {
    const { cronAuthorized } = await import('../src/cron/cron.controller.js');
    const secret = 'a-long-cron-secret-value';
    expect(cronAuthorized(`Bearer ${secret}`, secret)).toBe(true);
    expect(cronAuthorized(`Bearer ${secret}x`, secret)).toBe(false);
    expect(cronAuthorized(secret, secret)).toBe(false);
    expect(cronAuthorized(undefined, secret)).toBe(false);
    expect(cronAuthorized(`Bearer ${secret}`, undefined)).toBe(false);
  });
});

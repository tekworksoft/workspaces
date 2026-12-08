import { AI_PROVIDERS, DEFAULT_PLANS, type AdminAiProviderInput } from '@taskforge/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Bot, CheckCircle2, CircleAlert, CreditCard, Pencil, Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { Field, Input, NativeSelect } from '@/components/ui/input';
import { Badge, Card, ErrorState } from '@/components/ui/misc';
import { PageLoader } from '@/components/ui/spinner';
import { Switch } from '@/components/ui/switch';
import { confirmAction } from '@/lib/confirm';
import { api, errorMessage } from '@/lib/api';
import { cn, timeAgo } from '@/lib/utils';
import { AdminHeader } from './admin-ui';
import { adminKeys, type AdminAiProvider, type AdminPlan } from './hooks';

const ENTITLEMENT_LABELS: Record<string, string> = {
  maxMembers: 'Seats (members + pending invitations)',
  maxProjects: 'Projects',
  maxActiveTasks: 'Active tasks',
  storageBytes: 'Storage (bytes)',
  activityRetentionDays: 'Activity history (days)',
  aiRequestsPerMonth: 'AI requests / month',
  aiDocumentAnalysesPerMonth: 'AI document analyses / month',
  importsPerMonth: 'Imports / month',
  recordsPerImport: 'Records per import',
  exportsPerMonth: 'Exports / month',
  taskViews: 'Task views',
  sprintManagement: 'Sprint management',
  customBranding: 'Custom branding',
  customRoles: 'Custom roles',
  automation: 'Automation',
  reporting: 'Reporting',
  apiAccess: 'API access',
  sso: 'Single sign-on',
  prioritySupport: 'Priority support',
};
const LEVELS = ['none', 'limited', 'basic', 'standard', 'advanced', 'full', 'custom'];
const KEYS = Object.keys(DEFAULT_PLANS.free.entitlements);

function PlanEditor({ plan }: { plan: AdminPlan }) {
  const qc = useQueryClient();
  const [name, setName] = useState(plan.name);
  const [price, setPrice] = useState(
    plan.monthlyPriceUsdCents === null ? '' : String(plan.monthlyPriceUsdCents / 100),
  );
  const [isPublic, setIsPublic] = useState(plan.isPublic);
  const [isActive, setIsActive] = useState(plan.isActive);
  const [ent, setEnt] = useState<Record<string, unknown>>({ ...plan.entitlements });
  const save = useMutation({
    mutationFn: () =>
      api<AdminPlan[]>(`/admin/plans/${plan.code}`, {
        method: 'PATCH',
        body: {
          name,
          monthlyPriceUsdCents: price.trim() === '' ? null : Math.round(Number(price) * 100),
          entitlements: ent,
          isPublic,
          isActive,
        },
      }),
    onSuccess: (plans) => {
      qc.setQueryData(adminKeys.plans, plans);
      void qc.invalidateQueries({ queryKey: ['plans'] });
      toast.success(`${name} saved. Changes apply to every workspace on this plan immediately.`);
    },
  });
  const set = (k: string, v: unknown) => {
    setEnt((e) => ({ ...e, [k]: v }));
  };
  return (
    <Card className="relative space-y-4 overflow-hidden">
      <span
        aria-hidden
        className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-brand-500 to-accent-500"
      />
      <div className="flex flex-wrap items-center gap-3">
        <h2 className="text-lg font-semibold">{plan.name}</h2>
        <span className="font-mono text-xs text-fg-muted">{plan.code}</span>
        <Badge>{plan.workspaces} workspaces</Badge>
        <Button
          className="ml-auto"
          size="sm"
          loading={save.isPending}
          onClick={() => {
            save.mutate();
          }}
        >
          Save {plan.name}
        </Button>
      </div>
      <div className="grid gap-3 sm:grid-cols-4">
        <Field label="Display name">
          {(p) => (
            <Input
              {...p}
              value={name}
              maxLength={60}
              onChange={(e) => {
                setName(e.target.value);
              }}
            />
          )}
        </Field>
        <Field label="Price (USD / month)" hint="Empty = custom pricing">
          {(p) => (
            <Input
              {...p}
              type="number"
              min={0}
              step={0.01}
              value={price}
              onChange={(e) => {
                setPrice(e.target.value);
              }}
            />
          )}
        </Field>
        <label className="flex items-center gap-2 self-end pb-2 text-sm">
          <input
            type="checkbox"
            checked={isPublic}
            onChange={(e) => {
              setIsPublic(e.target.checked);
            }}
          />{' '}
          Shown on pricing
        </label>
        <label className="flex items-center gap-2 self-end pb-2 text-sm">
          <input
            type="checkbox"
            checked={isActive}
            disabled={plan.code === 'free'}
            onChange={(e) => {
              setIsActive(e.target.checked);
            }}
          />{' '}
          Available
        </label>
      </div>
      <div className="grid gap-x-6 gap-y-2 sm:grid-cols-2">
        {KEYS.map((k) => {
          const v = ent[k];
          const id = `${plan.code}-${k}`;
          if (typeof v === 'boolean') {
            return (
              <label key={k} className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={v}
                  onChange={(e) => {
                    set(k, e.target.checked);
                  }}
                />
                {ENTITLEMENT_LABELS[k] ?? k}
              </label>
            );
          }
          if (typeof v === 'string') {
            return (
              <div key={k} className="flex items-center gap-2 text-sm">
                <label htmlFor={id} className="flex-1">
                  {ENTITLEMENT_LABELS[k] ?? k}
                </label>
                <NativeSelect
                  id={id}
                  className="h-8 w-36"
                  value={v}
                  onChange={(e) => {
                    set(k, e.target.value);
                  }}
                >
                  {LEVELS.map((l) => (
                    <option key={l} value={l}>
                      {l}
                    </option>
                  ))}
                </NativeSelect>
              </div>
            );
          }
          const unlimited = v === null;
          return (
            <div key={k} className="flex items-center gap-2 text-sm">
              <label htmlFor={id} className="flex-1">
                {ENTITLEMENT_LABELS[k] ?? k}
              </label>
              <Input
                id={id}
                type="number"
                min={0}
                className="h-8 w-32"
                disabled={unlimited}
                value={unlimited || typeof v !== 'number' ? '' : String(v)}
                onChange={(e) => {
                  set(k, Math.max(0, Math.floor(Number(e.target.value) || 0)));
                }}
              />
              <label className="flex items-center gap-1 text-xs text-fg-muted">
                <input
                  type="checkbox"
                  checked={unlimited}
                  onChange={(e) => {
                    set(k, e.target.checked ? null : 0);
                  }}
                />{' '}
                ∞
              </label>
            </div>
          );
        })}
      </div>
    </Card>
  );
}

export function AdminPlansPage() {
  const q = useQuery({
    queryKey: adminKeys.plans,
    queryFn: () => api<AdminPlan[]>('/admin/plans'),
  });
  if (q.isPending) return <PageLoader />;
  if (q.error)
    return (
      <div className="p-6">
        <ErrorState error={errorMessage(q.error)} />
      </div>
    );
  return (
    <div className="mx-auto max-w-5xl space-y-4 p-6 lg:p-8">
      <AdminHeader
        icon={CreditCard}
        title="Plans & limits"
        subtitle="Prices and limits for every plan. Lowering a limit never deletes data; it only blocks new items above it. Each change is audited."
      />
      {q.data.map((p) => (
        <PlanEditor key={p.code} plan={p} />
      ))}
    </div>
  );
}

const PROVIDER_PRESETS: Record<
  (typeof AI_PROVIDERS)[number],
  { label: string; model: string; keyRef: string | null; baseUrl?: string }
> = {
  anthropic: { label: 'Claude', model: 'claude-opus-5-5', keyRef: 'ANTHROPIC_API_KEY' },
  openai: { label: 'ChatGPT', model: 'gpt-4.1-mini', keyRef: 'OPENAI_API_KEY' },
  gemini: { label: 'Gemini', model: 'gemini-2.5-flash', keyRef: 'GEMINI_API_KEY' },
  groq: { label: 'Groq', model: 'llama-3.3-70b-versatile', keyRef: 'GROQ_API_KEY' },
  openrouter: { label: 'OpenRouter', model: 'openrouter/auto', keyRef: 'OPENROUTER_API_KEY' },
  ollama: {
    label: 'Ollama (self-hosted)',
    model: 'llama3.2',
    keyRef: null,
    baseUrl: 'http://127.0.0.1:11434/v1',
  },
};

function ProviderDialog({
  provider,
  onClose,
}: {
  provider: AdminAiProvider | null;
  onClose: () => void;
}) {
  const qc = useQueryClient();
  const [form, setForm] = useState<AdminAiProviderInput>(
    provider
      ? {
          provider: provider.provider as AdminAiProviderInput['provider'],
          model: provider.model,
          label: provider.label,
          isEnabled: provider.isEnabled,
          priority: provider.priority,
          baseUrl: provider.baseUrl,
          apiKeyRef: provider.apiKeyRef,
          maxInputTokens: provider.maxInputTokens,
          maxOutputTokens: provider.maxOutputTokens,
          timeoutMs: provider.timeoutMs,
          inputCostMicrosPerMtok: provider.inputCostMicrosPerMtok,
          outputCostMicrosPerMtok: provider.outputCostMicrosPerMtok,
        }
      : {
          provider: 'openai',
          model: PROVIDER_PRESETS.openai.model,
          label: PROVIDER_PRESETS.openai.label,
          isEnabled: true,
          priority: 20,
          baseUrl: null,
          apiKeyRef: PROVIDER_PRESETS.openai.keyRef,
          maxInputTokens: 16_000,
          maxOutputTokens: 2_000,
          timeoutMs: 60_000,
          inputCostMicrosPerMtok: 0,
          outputCostMicrosPerMtok: 0,
        },
  );
  const patch = (p: Partial<AdminAiProviderInput>) => {
    setForm((f) => ({ ...f, ...p }));
  };
  const save = useMutation({
    mutationFn: () =>
      provider
        ? api<AdminAiProvider[]>(`/admin/ai-providers/${provider.id}`, {
            method: 'PUT',
            body: form,
          })
        : api<AdminAiProvider[]>('/admin/ai-providers', { method: 'POST', body: form }),
    onSuccess: (list) => {
      qc.setQueryData(adminKeys.ai, list);
      toast.success('AI provider saved');
      onClose();
    },
  });
  return (
    <Dialog
      open
      onOpenChange={(o) => {
        if (!o) onClose();
      }}
      title={provider ? `Edit ${provider.label}` : 'Add AI provider'}
      description="The API key itself stays on the server. Enter the name of the environment variable that holds it."
      className="max-w-xl"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button
            loading={save.isPending}
            onClick={() => {
              save.mutate();
            }}
          >
            Save provider
          </Button>
        </>
      }
    >
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Provider">
          {(p) => (
            <NativeSelect
              {...p}
              value={form.provider}
              onChange={(e) => {
                const key = e.target.value as AdminAiProviderInput['provider'];
                const preset = PROVIDER_PRESETS[key];
                patch({
                  provider: key,
                  label: preset.label,
                  model: preset.model,
                  apiKeyRef: preset.keyRef,
                  baseUrl: preset.baseUrl ?? null,
                });
              }}
            >
              {AI_PROVIDERS.map((p2) => (
                <option key={p2} value={p2}>
                  {PROVIDER_PRESETS[p2].label}
                </option>
              ))}
            </NativeSelect>
          )}
        </Field>
        <Field label="Display name">
          {(p) => (
            <Input
              {...p}
              value={form.label}
              onChange={(e) => {
                patch({ label: e.target.value });
              }}
            />
          )}
        </Field>
        <Field label="Model ID" hint="Exactly as the provider names it.">
          {(p) => (
            <Input
              {...p}
              value={form.model}
              onChange={(e) => {
                patch({ model: e.target.value });
              }}
            />
          )}
        </Field>
        <Field label="Priority" hint="Lower runs first; later ones are fallbacks.">
          {(p) => (
            <Input
              {...p}
              type="number"
              min={0}
              value={form.priority}
              onChange={(e) => {
                patch({ priority: Number(e.target.value) || 0 });
              }}
            />
          )}
        </Field>
        <Field label="Key environment variable" hint="e.g. OPENAI_API_KEY in apps/api/.env">
          {(p) => (
            <Input
              {...p}
              value={form.apiKeyRef ?? ''}
              placeholder="OPENAI_API_KEY"
              onChange={(e) => {
                patch({ apiKeyRef: e.target.value.trim().toUpperCase() || null });
              }}
            />
          )}
        </Field>
        <Field label="Base URL (optional)" hint="For self-hosted or proxy endpoints.">
          {(p) => (
            <Input
              {...p}
              value={form.baseUrl ?? ''}
              onChange={(e) => {
                patch({ baseUrl: e.target.value.trim() || null });
              }}
            />
          )}
        </Field>
        <Field label="Max output tokens">
          {(p) => (
            <Input
              {...p}
              type="number"
              min={100}
              value={form.maxOutputTokens}
              onChange={(e) => {
                patch({ maxOutputTokens: Number(e.target.value) || 2000 });
              }}
            />
          )}
        </Field>
        <Field label="Max input tokens">
          {(p) => (
            <Input
              {...p}
              type="number"
              min={1000}
              value={form.maxInputTokens}
              onChange={(e) => {
                patch({ maxInputTokens: Number(e.target.value) || 16000 });
              }}
            />
          )}
        </Field>
        <Field label="Input cost (USD per 1M tokens)">
          {(p) => (
            <Input
              {...p}
              type="number"
              min={0}
              step={0.01}
              value={form.inputCostMicrosPerMtok / 1_000_000}
              onChange={(e) => {
                patch({
                  inputCostMicrosPerMtok: Math.round((Number(e.target.value) || 0) * 1_000_000),
                });
              }}
            />
          )}
        </Field>
        <Field label="Output cost (USD per 1M tokens)">
          {(p) => (
            <Input
              {...p}
              type="number"
              min={0}
              step={0.01}
              value={form.outputCostMicrosPerMtok / 1_000_000}
              onChange={(e) => {
                patch({
                  outputCostMicrosPerMtok: Math.round((Number(e.target.value) || 0) * 1_000_000),
                });
              }}
            />
          )}
        </Field>
        <label className="flex items-center gap-2 text-sm sm:col-span-2">
          <input
            type="checkbox"
            checked={form.isEnabled}
            onChange={(e) => {
              patch({ isEnabled: e.target.checked });
            }}
          />{' '}
          Enabled
        </label>
      </div>
    </Dialog>
  );
}

export function AdminAiPage() {
  const qc = useQueryClient();
  const [editing, setEditing] = useState<AdminAiProvider | 'new' | null>(null);
  const q = useQuery({
    queryKey: adminKeys.ai,
    queryFn: () => api<AdminAiProvider[]>('/admin/ai-providers'),
  });
  const remove = useMutation({
    mutationFn: (id: string) =>
      api<AdminAiProvider[]>(`/admin/ai-providers/${id}`, { method: 'DELETE' }),
    onSuccess: (list) => {
      qc.setQueryData(adminKeys.ai, list);
      toast.success('Provider removed');
    },
  });
  const toggle = useMutation({
    mutationFn: (p: AdminAiProvider) =>
      api<AdminAiProvider[]>(`/admin/ai-providers/${p.id}`, {
        method: 'PUT',
        body: {
          provider: p.provider,
          model: p.model,
          label: p.label,
          isEnabled: !p.isEnabled,
          priority: p.priority,
          baseUrl: p.baseUrl,
          apiKeyRef: p.apiKeyRef,
          maxInputTokens: p.maxInputTokens,
          maxOutputTokens: p.maxOutputTokens,
          timeoutMs: p.timeoutMs,
          inputCostMicrosPerMtok: p.inputCostMicrosPerMtok,
          outputCostMicrosPerMtok: p.outputCostMicrosPerMtok,
        },
      }),
    onSuccess: (list) => {
      qc.setQueryData(adminKeys.ai, list);
    },
  });
  if (q.isPending) return <PageLoader />;
  if (q.error)
    return (
      <div className="p-6">
        <ErrorState error={errorMessage(q.error)} />
      </div>
    );
  const working = q.data.filter((p) => p.isEnabled && p.keyPresent);
  // Failing = every usable provider's most recent outcome was an error.
  const failing =
    working.length > 0 &&
    working.every(
      (p) => p.lastError && (!p.lastSuccessAt || (p.lastErrorAt ?? '') > p.lastSuccessAt),
    );
  return (
    <div className="mx-auto max-w-5xl space-y-4 p-6 lg:p-8">
      <AdminHeader
        icon={Bot}
        title="AI providers"
        subtitle="Every workspace uses these providers within its plan’s monthly allowance. The first working provider answers; the rest are fallbacks."
        actions={
          <Button
            onClick={() => {
              setEditing('new');
            }}
          >
            <Plus aria-hidden /> Add provider
          </Button>
        }
      />
      <Card className={working.length && !failing ? 'border-success/40' : 'border-warning/60'}>
        {working.length && failing ? (
          <p className="flex items-center gap-2 text-sm">
            <CircleAlert className="size-5 shrink-0 text-warning" aria-hidden />
            <span>
              AI is configured, but the last request to <strong>{working[0]?.label}</strong> failed,
              so users see errors. The reason is shown below.
            </span>
          </p>
        ) : working.length ? (
          <p className="flex items-center gap-2 text-sm">
            <CheckCircle2 className="size-5 text-success" aria-hidden />
            AI is <strong>on</strong> for all workspaces, answered by {working[0]?.label} (
            {working[0]?.model}).
          </p>
        ) : (
          <div className="space-y-2 text-sm">
            <p className="flex items-center gap-2 font-medium">
              <CircleAlert className="size-5 text-warning" aria-hidden /> AI is off: no enabled
              provider has its key on the server.
            </p>
            <ol className="list-decimal space-y-1 pl-6 text-fg-muted">
              <li>
                Get an API key from the provider (for example console.anthropic.com for Claude, or
                platform.openai.com for ChatGPT).
              </li>
              <li>
                Add it to <code>apps/api/.env</code>, e.g. <code>ANTHROPIC_API_KEY=…</code>, and
                restart the API.
              </li>
              <li>
                Make sure that provider is enabled below and its “Key” column shows <em>Found</em>.
              </li>
            </ol>
            <p className="text-xs text-fg-muted">
              Keys are never stored in the database or sent to browsers. Provider usage is billed to
              your provider account.
            </p>
          </div>
        )}
      </Card>
      <Card className="overflow-x-auto p-0">
        <table className="w-full min-w-[760px] text-sm">
          <caption className="sr-only">AI providers</caption>
          <thead className="border-b border-border text-left text-xs text-fg-muted">
            <tr>
              <th className="px-4 py-2 font-medium">Order</th>
              <th className="px-4 py-2 font-medium">Provider</th>
              <th className="px-4 py-2 font-medium">Key</th>
              <th className="px-4 py-2 text-right font-medium">Requests (30d)</th>
              <th className="px-4 py-2 font-medium">Enabled</th>
              <th className="px-4 py-2">
                <span className="sr-only">Actions</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {q.data.map((p) => (
              <tr
                key={p.id}
                className="border-b border-border transition-colors last:border-0 hover:bg-brand-50/40 dark:hover:bg-brand-500/5"
              >
                <td className="px-4 py-3">
                  <span className="inline-flex size-7 items-center justify-center rounded-full bg-surface-muted text-xs font-semibold tabular-nums">
                    {p.priority}
                  </span>
                </td>
                <td className="px-4 py-3">
                  <div className="flex items-center gap-3">
                    <span
                      className={cn(
                        'flex size-9 shrink-0 items-center justify-center rounded-xl text-white shadow-sm',
                        p.isEnabled
                          ? 'bg-gradient-to-br from-brand-500 to-accent-500'
                          : 'bg-fg-muted/40',
                      )}
                    >
                      <Bot className="size-4" aria-hidden />
                    </span>
                    <span>
                      <span className="block font-semibold">{p.label}</span>
                      <span className="block font-mono text-xs text-fg-muted">
                        {p.provider} · {p.model}
                      </span>
                    </span>
                  </div>
                  {p.lastError && (!p.lastSuccessAt || (p.lastErrorAt ?? '') > p.lastSuccessAt) ? (
                    <div
                      role="alert"
                      className="mt-1 max-w-md rounded bg-danger/10 px-2 py-1 text-xs break-words text-danger"
                    >
                      Last error {p.lastErrorAt ? timeAgo(p.lastErrorAt) : ''}: {p.lastError}
                    </div>
                  ) : p.lastSuccessAt ? (
                    <div className="mt-1 text-xs text-success">
                      Last answered {timeAgo(p.lastSuccessAt)}
                    </div>
                  ) : null}
                </td>
                <td className="px-4 py-2.5">
                  {p.keyPresent ? (
                    <Badge className="border-success/40 text-success">
                      <CheckCircle2 className="size-3" aria-hidden /> Found
                    </Badge>
                  ) : (
                    <Badge className="border-warning/60 text-warning">
                      <CircleAlert className="size-3" aria-hidden /> Missing
                    </Badge>
                  )}
                  {p.apiKeyRef ? (
                    <div className="mt-0.5 font-mono text-xs text-fg-muted">{p.apiKeyRef}</div>
                  ) : null}
                </td>
                <td className="px-4 py-2.5 text-right tabular-nums">
                  {p.requests30d}
                  {p.failures30d ? (
                    <span className="text-xs text-danger"> ({p.failures30d} failed)</span>
                  ) : null}
                </td>
                <td className="px-4 py-2.5">
                  <Switch
                    label={`Enable ${p.label}`}
                    checked={p.isEnabled}
                    onChange={() => {
                      toggle.mutate(p);
                    }}
                  />
                </td>
                <td className="px-4 py-2.5 text-right">
                  <Button
                    variant="ghost"
                    size="icon"
                    aria-label={`Edit ${p.label}`}
                    onClick={() => {
                      setEditing(p);
                    }}
                  >
                    <Pencil aria-hidden />
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon"
                    aria-label={`Delete ${p.label}`}
                    onClick={() => {
                      void confirmAction({
                        title: `Remove ${p.label}?`,
                        description: 'Workspaces will use the remaining providers.',
                        confirmLabel: 'Remove',
                      }).then((ok) => {
                        if (ok) remove.mutate(p.id);
                      });
                    }}
                  >
                    <Trash2 aria-hidden />
                  </Button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
      {editing ? (
        <ProviderDialog
          provider={editing === 'new' ? null : editing}
          onClose={() => {
            setEditing(null);
          }}
        />
      ) : null}
    </div>
  );
}

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Bot,
  Check,
  ChevronLeft,
  ChevronRight,
  CreditCard,
  Database,
  Eye,
  FolderKanban,
  HardDrive,
  Layers,
  RotateCcw,
  Sparkles,
  Users,
  type LucideIcon,
} from 'lucide-react';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { ErrorState } from '@/components/ui/misc';
import { Select } from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { Switch } from '@/components/ui/switch';
import { api, errorMessage } from '@/lib/api';
import { confirmAction } from '@/lib/confirm';
import { Link } from 'react-router';
import { formatBytes, formatLimit, formatPrice } from '@/lib/plans';
import { cn } from '@/lib/utils';
import { AdminHeader } from './admin-ui';
import { adminKeys, type AdminPlan } from './hooks';

const GB = 1024 ** 3;

interface LimitDef {
  key: string;
  label: string;
  hint?: string;
  unit?: string;
  /** Converts between the stored value and what the admin types. */
  toInput?: (v: number) => string;
  fromInput?: (v: number) => number;
}

const SECTIONS: { title: string; icon: LucideIcon; description: string; limits: LimitDef[] }[] = [
  {
    title: 'Workspace size',
    icon: Database,
    description: 'How big a workspace on this plan can grow.',
    limits: [
      { key: 'maxMembers', label: 'Seats', hint: 'Members plus pending invitations' },
      { key: 'maxProjects', label: 'Projects' },
      { key: 'maxActiveTasks', label: 'Active tasks', hint: 'Completed tasks do not count' },
      {
        key: 'storageBytes',
        label: 'File storage',
        unit: 'GB',
        toInput: (v) => String(Math.round((v / GB) * 100) / 100),
        fromInput: (v) => Math.round(v * GB),
      },
      { key: 'activityRetentionDays', label: 'Activity history', unit: 'days' },
    ],
  },
  {
    title: 'AI and data',
    icon: Bot,
    description: 'Monthly allowances. They reset at the start of each billing period.',
    limits: [
      { key: 'aiRequestsPerMonth', label: 'AI requests', unit: '/ month' },
      { key: 'aiDocumentAnalysesPerMonth', label: 'AI document analyses', unit: '/ month' },
      { key: 'importsPerMonth', label: 'Imports', unit: '/ month' },
      { key: 'recordsPerImport', label: 'Rows per import' },
      { key: 'exportsPerMonth', label: 'Exports', unit: '/ month' },
    ],
  },
];

const FEATURE_LABELS: Record<string, string> = {
  taskViews: 'Task views',
  sprintManagement: 'Sprint management',
  customBranding: 'Custom branding',
  automation: 'Automation',
  reporting: 'Reporting',
  apiAccess: 'API access',
  customRoles: 'Custom roles',
  sso: 'Single sign-on',
  prioritySupport: 'Priority support',
};
const LEVELS = ['none', 'limited', 'basic', 'standard', 'advanced', 'full', 'custom'];

const PLAN_ACCENTS: Record<string, string> = {
  free: 'from-slate-400 to-slate-600',
  starter: 'from-sky-400 to-blue-600',
  professional: 'from-brand-500 to-accent-500',
  enterprise: 'from-amber-400 to-orange-600',
};

interface Draft {
  name: string;
  price: string;
  isPublic: boolean;
  isActive: boolean;
  ent: Record<string, unknown>;
}

function without<T>(record: Record<string, T>, key: string): Record<string, T> {
  return Object.fromEntries(Object.entries(record).filter(([k]) => k !== key));
}

function draftOf(plan: AdminPlan): Draft {
  return {
    name: plan.name,
    price: plan.monthlyPriceUsdCents === null ? '' : String(plan.monthlyPriceUsdCents / 100),
    isPublic: plan.isPublic,
    isActive: plan.isActive,
    ent: { ...plan.entitlements },
  };
}

function limitText(key: string, v: unknown): string {
  if (v === null) return 'Unlimited';
  if (typeof v !== 'number') return '—';
  return key === 'storageBytes' ? formatBytes(v) : formatLimit(v);
}

/** One plan as a selectable card in the overview row. */
function PlanCard({
  plan,
  selected,
  dirty,
  onSelect,
}: {
  plan: AdminPlan;
  selected: boolean;
  dirty: boolean;
  onSelect: () => void;
}) {
  const e = plan.entitlements;
  const stats: [LucideIcon, string][] = [
    [Users, `${limitText('maxMembers', e.maxMembers)} seats`],
    [FolderKanban, `${limitText('maxProjects', e.maxProjects)} projects`],
    [HardDrive, limitText('storageBytes', e.storageBytes)],
    [Sparkles, `${limitText('aiRequestsPerMonth', e.aiRequestsPerMonth)} AI / mo`],
  ];
  return (
    <button
      type="button"
      role="tab"
      aria-selected={selected}
      onClick={onSelect}
      className={cn(
        'group relative flex min-w-0 flex-col overflow-hidden rounded-2xl border bg-surface-raised p-4 text-left transition duration-200 focus-visible:ring-2 focus-visible:ring-brand-500 focus-visible:outline-none',
        selected
          ? 'border-transparent shadow-[var(--shadow-lift)] ring-2 ring-brand-500'
          : 'border-border shadow-[var(--shadow-soft)] hover:-translate-y-0.5 hover:border-brand-300',
      )}
    >
      <span
        aria-hidden
        className={cn(
          'absolute inset-x-0 top-0 h-1 bg-gradient-to-r transition-all',
          PLAN_ACCENTS[plan.code] ?? PLAN_ACCENTS.professional,
          selected ? 'h-1.5' : 'opacity-60',
        )}
      />
      <span className="flex items-center gap-2">
        <span className="truncate text-base font-bold">{plan.name}</span>
        {!plan.isActive ? (
          <span className="rounded-md bg-surface-muted px-1.5 text-[11px] text-fg-muted">
            Unavailable
          </span>
        ) : null}
        {dirty ? (
          <span
            className="ml-auto size-2 shrink-0 rounded-full bg-warning"
            title="Unsaved changes"
          />
        ) : null}
      </span>
      <span className="mt-1 text-2xl font-bold tracking-tight">
        {formatPrice(plan.monthlyPriceUsdCents)}
        {plan.monthlyPriceUsdCents ? (
          <span className="text-xs font-normal text-fg-muted"> base / month</span>
        ) : null}
      </span>
      <span className="text-xs text-fg-muted">
        {plan.workspaces} {plan.workspaces === 1 ? 'workspace' : 'workspaces'}
      </span>
      <ul className="mt-3 space-y-1 text-xs text-fg-muted">
        {stats.map(([Icon, text]) => (
          <li key={text} className="flex items-center gap-1.5 truncate">
            <Icon className="size-3.5 shrink-0" aria-hidden /> {text}
          </li>
        ))}
      </ul>
    </button>
  );
}

function SectionCard({
  icon: Icon,
  title,
  description,
  children,
}: {
  icon: LucideIcon;
  title: string;
  description: string;
  children: ReactNode;
}) {
  return (
    <section className="rounded-2xl border border-border bg-surface-raised p-5 shadow-[var(--shadow-soft)]">
      <header className="mb-4 flex items-start gap-3">
        <span className="flex size-9 items-center justify-center rounded-xl bg-brand-50 text-brand-600 dark:bg-brand-500/15">
          <Icon className="size-4" aria-hidden />
        </span>
        <div>
          <h3 className="font-semibold">{title}</h3>
          <p className="text-xs text-fg-muted">{description}</p>
        </div>
      </header>
      {children}
    </section>
  );
}

function LimitRow({
  def,
  value,
  saved,
  onChange,
}: {
  def: LimitDef;
  value: unknown;
  saved: unknown;
  onChange: (v: number | null) => void;
}) {
  const unlimited = value === null;
  const toInput = def.toInput ?? String;
  const fromInput = def.fromInput ?? ((v: number) => Math.floor(v));
  // What the admin is typing. It is shown while it still means the current value
  // (so "2." or an emptied field stay as typed); otherwise the stored value shows.
  const [text, setText] = useState<string | null>(null);
  const typedMatches =
    text !== null &&
    (text.trim() === '' || (Number.isFinite(Number(text)) && fromInput(Number(text)) === value));
  const shown = typedMatches ? text : typeof value === 'number' ? toInput(value) : '';
  const changed = JSON.stringify(value) !== JSON.stringify(saved);
  return (
    <div
      className={cn(
        'grid items-center gap-3 rounded-xl px-3 py-2.5 transition-colors sm:grid-cols-[1fr_11rem_auto]',
        changed ? 'bg-warning/10' : 'hover:bg-surface-muted/60',
      )}
    >
      <div className="min-w-0">
        <p className="flex items-center gap-1.5 text-sm font-medium">
          {def.label}
          {changed ? (
            <span className="text-[11px] font-normal text-warning">
              was {limitText(def.key, saved)}
            </span>
          ) : null}
        </p>
        {def.hint ? <p className="text-xs text-fg-muted">{def.hint}</p> : null}
      </div>
      <div className="relative">
        <Input
          aria-label={def.label}
          type="number"
          min={0}
          step={def.unit === 'GB' ? 0.5 : 1}
          disabled={unlimited}
          className={cn('h-9 tabular-nums', def.unit && 'pr-16')}
          value={unlimited ? '' : shown}
          placeholder={unlimited ? 'Unlimited' : '0'}
          onChange={(e) => {
            setText(e.target.value);
            const n = Number(e.target.value);
            if (e.target.value.trim() !== '' && Number.isFinite(n) && n >= 0)
              onChange(fromInput(n));
          }}
        />
        {def.unit ? (
          <span className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-xs text-fg-muted">
            {def.unit}
          </span>
        ) : null}
      </div>
      <label className="flex items-center gap-2 text-xs text-fg-muted">
        <Switch
          label={`${def.label}: unlimited`}
          checked={unlimited}
          onChange={(on) => {
            onChange(on ? null : 0);
          }}
        />
        Unlimited
      </label>
    </div>
  );
}

function PlanEditor({
  plan,
  draft,
  setDraft,
}: {
  plan: AdminPlan;
  draft: Draft;
  setDraft: (d: Draft) => void;
}) {
  const setEnt = (key: string, v: unknown) => {
    setDraft({ ...draft, ent: { ...draft.ent, [key]: v } });
  };
  const features = Object.keys(FEATURE_LABELS).filter((k) => k in draft.ent);
  return (
    <div key={plan.code} className="grid animate-fade-up gap-5 lg:grid-cols-2">
      <SectionCard
        icon={CreditCard}
        title="Pricing and visibility"
        description="What customers see and pay."
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="space-y-1.5 text-sm">
            <span className="font-medium">Display name</span>
            <Input
              value={draft.name}
              maxLength={60}
              onChange={(e) => {
                setDraft({ ...draft, name: e.target.value });
              }}
            />
          </label>
          <label className="space-y-1.5 text-sm">
            <span className="font-medium">Base price per month (before markup)</span>
            <span className="relative block">
              <span className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-fg-muted">
                $
              </span>
              <Input
                type="number"
                min={0}
                step={0.01}
                className="pl-7"
                placeholder="Custom pricing"
                value={draft.price}
                onChange={(e) => {
                  setDraft({ ...draft, price: e.target.value });
                }}
              />
            </span>
            <span className="block text-xs text-fg-muted">
              Leave empty for “Contact sales”. Customers pay this plus the markup set in{' '}
              <Link to="/admin/billing" className="text-brand-600 hover:underline">
                Billing &amp; pricing
              </Link>
              .
            </span>
          </label>
        </div>
        <div className="mt-4 space-y-2">
          <label className="flex items-center justify-between gap-3 rounded-xl bg-surface-muted/60 px-3 py-2.5 text-sm">
            <span>
              <span className="flex items-center gap-1.5 font-medium">
                <Eye className="size-4 text-fg-muted" aria-hidden /> Shown on the pricing page
              </span>
              <span className="text-xs text-fg-muted">Hidden plans can still be assigned.</span>
            </span>
            <Switch
              label="Shown on the pricing page"
              checked={draft.isPublic}
              onChange={(v) => {
                setDraft({ ...draft, isPublic: v });
              }}
            />
          </label>
          <label className="flex items-center justify-between gap-3 rounded-xl bg-surface-muted/60 px-3 py-2.5 text-sm">
            <span>
              <span className="flex items-center gap-1.5 font-medium">
                <Check className="size-4 text-fg-muted" aria-hidden /> Available for new workspaces
              </span>
              <span className="text-xs text-fg-muted">
                {plan.code === 'free'
                  ? 'The Free plan is always available.'
                  : 'Existing workspaces keep this plan either way.'}
              </span>
            </span>
            <Switch
              label="Available for new workspaces"
              checked={draft.isActive}
              disabled={plan.code === 'free'}
              onChange={(v) => {
                setDraft({ ...draft, isActive: v });
              }}
            />
          </label>
        </div>
      </SectionCard>

      <SectionCard
        icon={Layers}
        title="Features"
        description="Which capabilities the plan includes."
      >
        <div className="space-y-1">
          {features.map((k) => {
            const v = draft.ent[k];
            const changed = JSON.stringify(v) !== JSON.stringify(plan.entitlements[k]);
            return (
              <div
                key={k}
                className={cn(
                  'flex items-center justify-between gap-3 rounded-xl px-3 py-2',
                  changed ? 'bg-warning/10' : 'hover:bg-surface-muted/60',
                )}
              >
                <span className="text-sm font-medium">{FEATURE_LABELS[k]}</span>
                {typeof v === 'boolean' ? (
                  <Switch
                    label={FEATURE_LABELS[k] ?? k}
                    checked={v}
                    onChange={(on) => {
                      setEnt(k, on);
                    }}
                  />
                ) : (
                  <Select
                    label={FEATURE_LABELS[k] ?? k}
                    size="sm"
                    className="w-36"
                    value={typeof v === 'string' ? v : 'none'}
                    onChange={(val) => {
                      setEnt(k, val);
                    }}
                    options={LEVELS.map((l) => ({
                      value: l,
                      label: l.charAt(0).toUpperCase() + l.slice(1),
                    }))}
                  />
                )}
              </div>
            );
          })}
        </div>
      </SectionCard>

      {SECTIONS.map((section) => (
        <SectionCard
          key={section.title}
          icon={section.icon}
          title={section.title}
          description={section.description}
        >
          <div className="space-y-1">
            {section.limits.map((def) => (
              <LimitRow
                key={def.key}
                def={def}
                value={draft.ent[def.key]}
                saved={plan.entitlements[def.key]}
                onChange={(v) => {
                  setEnt(def.key, v);
                }}
              />
            ))}
          </div>
        </SectionCard>
      ))}
    </div>
  );
}

export function AdminPlansPage() {
  const qc = useQueryClient();
  const q = useQuery({
    queryKey: adminKeys.plans,
    queryFn: () => api<AdminPlan[]>('/admin/plans'),
  });
  const [selected, setSelected] = useState(0);
  const [drafts, setDrafts] = useState<Record<string, Draft>>({});
  const plans = useMemo(() => q.data ?? [], [q.data]);
  const plan = plans[Math.min(selected, plans.length - 1)];
  const draft = plan ? (drafts[plan.code] ?? draftOf(plan)) : undefined;
  const isDirty = (p: AdminPlan) =>
    drafts[p.code] !== undefined && JSON.stringify(drafts[p.code]) !== JSON.stringify(draftOf(p));

  const save = useMutation({
    mutationFn: ({ code, d }: { code: string; d: Draft }) =>
      api<AdminPlan[]>(`/admin/plans/${code}`, {
        method: 'PATCH',
        body: {
          name: d.name,
          monthlyPriceUsdCents: d.price.trim() === '' ? null : Math.round(Number(d.price) * 100),
          entitlements: d.ent,
          isPublic: d.isPublic,
          isActive: d.isActive,
        },
      }),
    onSuccess: (data, { code, d }) => {
      qc.setQueryData(adminKeys.plans, data);
      void qc.invalidateQueries({ queryKey: ['plans'] });
      setDrafts((all) => without(all, code));
      toast.success(`${d.name} saved. It applies to every workspace on the plan right away.`);
    },
    onError: (err) => {
      toast.error(errorMessage(err));
    },
  });

  // Left and right arrows move between plans, like a carousel.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)) return;
      if (e.key === 'ArrowRight') setSelected((i) => Math.min(i + 1, plans.length - 1));
      if (e.key === 'ArrowLeft') setSelected((i) => Math.max(i - 1, 0));
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
    };
  }, [plans.length]);

  const submit = async () => {
    if (!plan || !draft) return;
    const lowered = SECTIONS.flatMap((s) => s.limits).filter((def) => {
      const before = plan.entitlements[def.key];
      const after = draft.ent[def.key];
      return (
        (before === null && typeof after === 'number') ||
        (typeof before === 'number' && typeof after === 'number' && after < before)
      );
    });
    if (lowered.length > 0 && plan.workspaces > 0) {
      const ok = await confirmAction({
        title: `Lower limits for ${String(plan.workspaces)} workspaces?`,
        description: `${lowered.map((d) => d.label).join(', ')} will be lower. Nothing is deleted: workspaces above a new limit keep their data but cannot add more.`,
        confirmLabel: 'Save lower limits',
        tone: 'warning',
      });
      if (!ok) return;
    }
    save.mutate({ code: plan.code, d: draft });
  };

  return (
    <div className="mx-auto max-w-6xl p-6 pb-28 lg:p-8 lg:pb-28">
      <AdminHeader
        icon={CreditCard}
        title="Plans & limits"
        subtitle="Choose a plan to edit. Lowering a limit never deletes data; it only blocks new items above it. Every change is audited."
      />
      {q.error ? <ErrorState error={errorMessage(q.error)} retry={() => void q.refetch()} /> : null}

      <div className="mb-6 flex items-center gap-2">
        <Button
          variant="secondary"
          size="icon"
          aria-label="Previous plan"
          disabled={selected === 0}
          onClick={() => {
            setSelected((i) => Math.max(i - 1, 0));
          }}
        >
          <ChevronLeft aria-hidden />
        </Button>
        <div
          role="tablist"
          aria-label="Plans"
          className="grid flex-1 gap-3 sm:grid-cols-2 lg:grid-cols-4"
        >
          {q.isPending
            ? [0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-44 rounded-2xl" />)
            : plans.map((p, i) => (
                <PlanCard
                  key={p.code}
                  plan={p}
                  selected={i === selected}
                  dirty={isDirty(p)}
                  onSelect={() => {
                    setSelected(i);
                  }}
                />
              ))}
        </div>
        <Button
          variant="secondary"
          size="icon"
          aria-label="Next plan"
          disabled={selected >= plans.length - 1}
          onClick={() => {
            setSelected((i) => Math.min(i + 1, plans.length - 1));
          }}
        >
          <ChevronRight aria-hidden />
        </Button>
      </div>

      {plan && draft ? (
        <PlanEditor
          plan={plan}
          draft={draft}
          setDraft={(d) => {
            setDrafts((all) => ({ ...all, [plan.code]: d }));
          }}
        />
      ) : null}

      {plan && isDirty(plan) ? (
        <div className="fixed inset-x-0 bottom-6 z-30 flex justify-center px-4">
          <div className="flex animate-fade-up items-center gap-3 rounded-2xl border border-border bg-surface-raised/95 py-2.5 pr-2.5 pl-5 shadow-[var(--shadow-lift)] backdrop-blur">
            <span className="size-2 rounded-full bg-warning" aria-hidden />
            <span className="text-sm">
              Unsaved changes to <strong>{plan.name}</strong>
            </span>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                setDrafts((all) => without(all, plan.code));
              }}
            >
              <RotateCcw aria-hidden /> Discard
            </Button>
            <Button size="sm" loading={save.isPending} onClick={() => void submit()}>
              Save {draft?.name || plan.name}
            </Button>
          </div>
        </div>
      ) : null}
    </div>
  );
}

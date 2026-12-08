import { zodResolver } from '@hookform/resolvers/zod';
import {
  createWorkspaceSchema,
  METHODOLOGIES,
  ORGANIZATION_TYPES,
  slugify,
  TEAM_SIZES,
  type CreateWorkspaceInput,
} from '@taskforge/shared';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import {
  ArrowRight,
  Check,
  Columns3,
  ListOrdered,
  LogOut,
  PartyPopper,
  Plus,
  Repeat,
  Shield,
  Sparkles,
  Users,
  Zap,
} from 'lucide-react';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Controller, useForm, useWatch } from 'react-hook-form';
import { Link, Navigate, useNavigate, useParams } from 'react-router';
import { toast } from 'sonner';
import { gradientFor, Logo, WorkspaceBadge } from '@/components/brand';
import { Button } from '@/components/ui/button';
import { Avatar, Badge, Card, EmptyState, ErrorState } from '@/components/ui/misc';
import { Field, Input } from '@/components/ui/input';
import { Select, type SelectOption } from '@/components/ui/select';
import { PageLoader } from '@/components/ui/spinner';
import { api, errorMessage } from '@/lib/api';
import { planName } from '@/lib/plans';
import { qk } from '@/lib/query';
import { supabase } from '@/lib/supabase';
import type { Workspace } from '@/lib/types';
import { cn } from '@/lib/utils';
import { useAdminMe } from '../admin/hooks';
import { useAuth, displayNameOf } from '../auth/auth-context';
import { InviteForm } from '../members/invite-form';
import { useWorkspaces } from './hooks';

const ORG_LABELS: Record<(typeof ORGANIZATION_TYPES)[number], string> = {
  software: 'Software & IT',
  marketing: 'Marketing',
  agency: 'Agency / Services',
  education: 'Education',
  finance: 'Finance',
  hr: 'HR & People',
  operations: 'Operations',
  nonprofit: 'Non-profit',
  personal: 'Personal',
  other: 'Other',
};

const METHOD_INFO: Record<
  (typeof METHODOLOGIES)[number],
  { label: string; text: string; icon: ReactNode }
> = {
  kanban: {
    label: 'Kanban',
    text: 'New projects start as a board with columns. No sprints.',
    icon: <Columns3 aria-hidden />,
  },
  scrum: {
    label: 'Scrum',
    text: 'New projects start with a backlog, sprints and story points.',
    icon: <Repeat aria-hidden />,
  },
  agile: {
    label: 'Agile',
    text: 'A flexible board. Turn on sprints per project when you need them.',
    icon: <Zap aria-hidden />,
  },
  waterfall: {
    label: 'Waterfall',
    text: 'A board you work through in order, phase by phase.',
    icon: <ListOrdered aria-hidden />,
  },
  custom: {
    label: 'Custom',
    text: 'Start with a plain board and shape each project yourself.',
    icon: <Sparkles aria-hidden />,
  },
};

function TopBar() {
  const { user } = useAuth();
  const isAdmin = useAdminMe().data?.role === 'admin';
  const name = displayNameOf(user);
  return (
    <header className="sticky top-0 z-30 border-b border-border/60 bg-surface/70 backdrop-blur-xl">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-6">
        <Link to="/" aria-label="TaskForge home">
          <Logo />
        </Link>
        <div className="flex items-center gap-2 text-sm">
          {isAdmin ? (
            <Button asChild variant="secondary" size="sm">
              <Link to="/admin">
                <Shield aria-hidden /> Super Admin
              </Link>
            </Button>
          ) : null}
          <span className="hidden items-center gap-2 rounded-full border border-border bg-surface-raised py-1 pr-3 pl-1 sm:flex">
            <Avatar name={name} size={26} />
            <span className="font-medium">{name}</span>
          </span>
          <Button variant="ghost" size="sm" onClick={() => void supabase.auth.signOut()}>
            <LogOut aria-hidden /> Sign out
          </Button>
        </div>
      </div>
    </header>
  );
}

function greeting(): string {
  const hour = new Date().getHours();
  if (hour < 5) return 'Working late';
  if (hour < 12) return 'Good morning';
  if (hour < 18) return 'Good afternoon';
  return 'Good evening';
}

export function WorkspaceListPage() {
  const { user } = useAuth();
  const { data, isPending, error, refetch } = useWorkspaces();
  const [hello] = useState(greeting);
  if (isPending) return <PageLoader />;
  const firstName = displayNameOf(user).split(' ')[0] ?? '';
  return (
    <div className="relative min-h-full overflow-hidden bg-surface-muted">
      <div
        aria-hidden
        className="pointer-events-none absolute inset-x-0 top-0 h-80 bg-gradient-to-b from-brand-100/70 via-accent-500/5 to-transparent"
      />
      <div
        aria-hidden
        className="bg-grid pointer-events-none absolute inset-x-0 top-0 h-80 opacity-40"
      />
      <TopBar />
      <main className="relative mx-auto max-w-6xl px-6 py-10">
        <div className="mb-10 flex flex-wrap items-end justify-between gap-4 animate-fade-up">
          <div>
            <p className="text-sm font-medium text-brand-600">
              {hello}
              {firstName ? `, ${firstName}` : ''}
            </p>
            <h1 className="mt-1 text-3xl font-bold tracking-tight sm:text-4xl">
              Your <span className="text-gradient">workspaces</span>
            </h1>
            <p className="mt-2 max-w-xl text-fg-muted">
              Pick up where you left off, or start a fresh workspace for another team.
            </p>
          </div>
          <Button asChild size="lg">
            <Link to="/new">
              <Plus aria-hidden /> New workspace
            </Link>
          </Button>
        </div>
        {error ? (
          <ErrorState error={errorMessage(error)} retry={() => void refetch()} />
        ) : data.length === 0 ? (
          <Navigate to="/new" replace />
        ) : (
          <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {data.map((ws, i) => (
              <li
                key={ws.id}
                className="animate-fade-up"
                style={{ animationDelay: `${String(i * 60)}ms`, animationFillMode: 'both' }}
              >
                <Link
                  to={`/w/${ws.slug}`}
                  className="group relative flex h-full flex-col overflow-hidden rounded-2xl border border-border bg-surface-raised p-5 shadow-[var(--shadow-soft)] transition duration-200 hover:-translate-y-1 hover:border-brand-300 hover:shadow-[var(--shadow-lift)] focus-visible:ring-2 focus-visible:ring-brand-500 focus-visible:outline-none"
                >
                  <span
                    aria-hidden
                    className={cn(
                      'absolute inset-x-0 top-0 h-1 bg-gradient-to-r opacity-80',
                      gradientFor(ws.name),
                    )}
                  />
                  <span className="flex items-start gap-3">
                    <WorkspaceBadge name={ws.name} />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-base font-semibold">{ws.name}</span>
                      <span className="block truncate text-xs text-fg-muted">/w/{ws.slug}</span>
                    </span>
                  </span>
                  <span className="mt-5 flex items-center gap-2 text-xs">
                    <Badge>{planName(ws.planCode)} plan</Badge>
                    <span className="text-fg-muted capitalize">{ws.role.replace('_', ' ')}</span>
                    <span className="ml-auto flex items-center gap-1 font-medium text-brand-600 opacity-0 transition group-hover:opacity-100 group-focus-visible:opacity-100">
                      Open{' '}
                      <ArrowRight
                        className="size-3.5 transition group-hover:translate-x-0.5"
                        aria-hidden
                      />
                    </span>
                  </span>
                </Link>
              </li>
            ))}
            <li
              className="animate-fade-up"
              style={{ animationDelay: `${String(data.length * 60)}ms`, animationFillMode: 'both' }}
            >
              <Link
                to="/new"
                className="flex h-full min-h-32 flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-border p-5 text-sm font-medium text-fg-muted transition hover:border-brand-400 hover:bg-brand-50/60 hover:text-brand-700 focus-visible:ring-2 focus-visible:ring-brand-500 focus-visible:outline-none"
              >
                <span className="flex size-10 items-center justify-center rounded-full bg-surface-raised shadow-[var(--shadow-soft)]">
                  <Plus className="size-5" aria-hidden />
                </span>
                Create a workspace
              </Link>
            </li>
          </ul>
        )}
      </main>
    </div>
  );
}

function guessTimezone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone;
  } catch {
    return 'UTC';
  }
}

function timezoneOptions(current: string): SelectOption[] {
  let zones: string[];
  try {
    zones = Intl.supportedValuesOf('timeZone');
  } catch {
    zones = [];
  }
  const all = new Set(['UTC', current, ...zones]);
  return [...all].map((z) => ({ value: z, label: z.replace(/_/g, ' ') }));
}

function guessLanguage(): string {
  const lang = navigator.language;
  return /^[a-z]{2}(-[A-Z]{2})?$/.test(lang) ? lang : 'en';
}

function StepIndicator({ step }: { step: 0 | 1 }) {
  return (
    <ol className="mb-8 flex items-center gap-3 text-sm" aria-label="Steps">
      {['Workspace details', 'Invite your team'].map((label, i) => {
        const done = i < step;
        const current = i === step;
        return (
          <li
            key={label}
            aria-current={current ? 'step' : undefined}
            className="flex items-center gap-3"
          >
            {i > 0 ? (
              <span
                aria-hidden
                className={cn(
                  'h-px w-10 transition-colors',
                  done || current ? 'bg-brand-500' : 'bg-border',
                )}
              />
            ) : null}
            <span
              className={cn(
                'flex size-7 items-center justify-center rounded-full text-xs font-semibold transition',
                current && 'bg-brand-600 text-white shadow-[var(--shadow-glow)]',
                done && 'bg-success text-white',
                !current && !done && 'bg-surface-raised text-fg-muted ring-1 ring-border',
              )}
            >
              {done ? <Check className="size-3.5" aria-hidden /> : i + 1}
            </span>
            <span className={cn('font-medium', current ? 'text-fg' : 'text-fg-muted')}>
              {label}
            </span>
          </li>
        );
      })}
    </ol>
  );
}

const PERKS: { text: string; icon: ReactNode }[] = [
  { text: 'Projects with boards, lists and sprints', icon: <Columns3 aria-hidden /> },
  { text: 'An AI assistant on every task', icon: <Sparkles aria-hidden /> },
  { text: 'Invite your team and set roles', icon: <Users aria-hidden /> },
];

function WorkspacePreview({
  name,
  slug,
  method,
}: {
  name: string;
  slug: string;
  method: (typeof METHODOLOGIES)[number];
}) {
  const shown = name.trim() || 'Your workspace';
  const info = METHOD_INFO[method];
  return (
    <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-brand-600 via-brand-700 to-accent-600 p-8 text-white shadow-[var(--shadow-lift)]">
      <div aria-hidden className="bg-grid absolute inset-0 opacity-20" />
      <div
        aria-hidden
        className="absolute -top-16 -right-16 size-56 rounded-full bg-white/10 blur-2xl"
      />
      <div className="relative">
        <p className="text-sm font-medium text-white/70">Live preview</p>
        <div className="mt-4 flex items-center gap-3 rounded-2xl bg-white/10 p-4 ring-1 ring-white/20 backdrop-blur">
          <WorkspaceBadge name={shown} size="lg" className="ring-2 ring-white/40" />
          <div className="min-w-0">
            <p className="truncate text-lg font-semibold">{shown}</p>
            <p className="truncate text-sm text-white/70">/w/{slug || 'your-team'}</p>
          </div>
        </div>
        <ul className="mt-8 space-y-4 text-sm">
          {PERKS.map(({ text, icon }) => (
            <li key={text} className="flex items-center gap-3">
              <span className="flex size-8 items-center justify-center rounded-lg bg-white/15 [&>svg]:size-4">
                {icon}
              </span>
              {text}
            </li>
          ))}
        </ul>
        <p className="mt-8 rounded-xl bg-black/15 p-4 text-sm text-white/85">
          <span className="font-semibold text-white">{info.label}: </span>
          {info.text}
        </p>
      </div>
    </div>
  );
}

export function CreateWorkspacePage() {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const [created, setCreated] = useState<Workspace | null>(null);
  const slugEdited = useRef(false);
  const [zones] = useState(() => timezoneOptions(guessTimezone()));
  const form = useForm<CreateWorkspaceInput>({
    resolver: zodResolver(createWorkspaceSchema),
    defaultValues: {
      name: '',
      slug: '',
      organizationType: 'software',
      teamSize: '2-5',
      timezone: guessTimezone(),
      language: guessLanguage(),
      methodology: 'kanban',
    },
  });
  const name = useWatch({ control: form.control, name: 'name' });
  const slug = useWatch({ control: form.control, name: 'slug' });
  const method = useWatch({ control: form.control, name: 'methodology' });
  useEffect(() => {
    if (!slugEdited.current) form.setValue('slug', slugify(name));
  }, [name, form]);

  const create = useMutation({
    mutationFn: (input: CreateWorkspaceInput) =>
      api<Workspace>('/workspaces', { method: 'POST', body: input }),
    meta: { silentError: true },
    onSuccess: (ws) => {
      void qc.invalidateQueries({ queryKey: qk.workspaces });
      setCreated(ws);
    },
    onError: (err) => {
      const message = errorMessage(err);
      if (message.includes('URL')) form.setError('slug', { message });
      else form.setError('root', { message });
    },
  });

  const errors = form.formState.errors;
  return (
    <div className="relative min-h-full overflow-hidden bg-surface-muted">
      <div
        aria-hidden
        className="pointer-events-none absolute inset-x-0 top-0 h-72 bg-gradient-to-b from-brand-100/70 to-transparent"
      />
      <TopBar />
      <main className="relative mx-auto max-w-6xl px-6 py-10">
        <StepIndicator step={created ? 1 : 0} />
        {created ? (
          <Card className="mx-auto max-w-xl animate-scale-in p-8">
            <span className="mb-4 flex size-12 items-center justify-center rounded-2xl bg-success/10 text-success">
              <PartyPopper className="size-6" aria-hidden />
            </span>
            <h1 className="text-2xl font-bold tracking-tight">{created.name} is ready</h1>
            <p className="mt-1 mb-6 text-fg-muted">
              Invite teammates now, or later from the Members page.
            </p>
            <InviteForm
              workspaceId={created.id}
              onDone={() => void navigate(`/w/${created.slug}`)}
            />
            <div className="mt-4 text-right">
              <Button variant="ghost" onClick={() => void navigate(`/w/${created.slug}`)}>
                Skip for now <ArrowRight aria-hidden />
              </Button>
            </div>
          </Card>
        ) : (
          <div className="grid items-start gap-8 lg:grid-cols-[minmax(0,1fr)_24rem]">
            <Card className="animate-fade-up p-8">
              <div className="mb-6">
                <h1 className="text-2xl font-bold tracking-tight">Create a workspace</h1>
                <p className="mt-1 text-fg-muted">
                  A home for your team&apos;s projects. Starts on the Free plan; upgrade any time.
                </p>
              </div>
              <form
                className="space-y-5"
                noValidate
                onSubmit={(e) =>
                  void form.handleSubmit((v) => {
                    create.mutate(v);
                  })(e)
                }
              >
                <div className="grid gap-4 sm:grid-cols-2">
                  <Field label="Workspace name" error={errors.name?.message}>
                    {(p) => (
                      <Input autoFocus placeholder="Acme Inc." {...p} {...form.register('name')} />
                    )}
                  </Field>
                  <Field
                    label="Workspace URL"
                    error={errors.slug?.message}
                    hint={`Your address: /w/${slug || 'your-team'}`}
                  >
                    {(p) => (
                      <Input
                        {...p}
                        {...form.register('slug', {
                          onChange: () => {
                            slugEdited.current = true;
                          },
                        })}
                      />
                    )}
                  </Field>
                  <Field label="Organization type" error={errors.organizationType?.message}>
                    {(p) => (
                      <Controller
                        control={form.control}
                        name="organizationType"
                        render={({ field }) => (
                          <Select
                            id={p.id}
                            label="Organization type"
                            value={field.value}
                            onChange={field.onChange}
                            options={ORGANIZATION_TYPES.map((t) => ({
                              value: t,
                              label: ORG_LABELS[t],
                            }))}
                          />
                        )}
                      />
                    )}
                  </Field>
                  <Field label="Team size" error={errors.teamSize?.message}>
                    {(p) => (
                      <Controller
                        control={form.control}
                        name="teamSize"
                        render={({ field }) => (
                          <Select
                            id={p.id}
                            label="Team size"
                            value={field.value}
                            onChange={field.onChange}
                            options={TEAM_SIZES.map((t) => ({
                              value: t,
                              label: `${t} ${t === '1' ? 'person' : 'people'}`,
                            }))}
                          />
                        )}
                      />
                    )}
                  </Field>
                </div>
                <fieldset>
                  <legend className="mb-1 text-sm font-medium">How does your team work?</legend>
                  <p className="mb-3 text-xs text-fg-muted">
                    Sets the starting board for new projects. Each project can change it later in
                    Board settings.
                  </p>
                  <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3" role="radiogroup">
                    {METHODOLOGIES.map((m) => {
                      const info = METHOD_INFO[m];
                      const active = method === m;
                      return (
                        <button
                          key={m}
                          type="button"
                          role="radio"
                          aria-checked={active}
                          onClick={() => {
                            form.setValue('methodology', m, { shouldDirty: true });
                          }}
                          className={cn(
                            'flex items-start gap-3 rounded-xl border p-3 text-left transition focus-visible:ring-2 focus-visible:ring-brand-500 focus-visible:outline-none',
                            active
                              ? 'border-brand-500 bg-brand-50 shadow-[var(--shadow-glow)]'
                              : 'border-border bg-surface-raised hover:border-brand-300 hover:bg-brand-50/40',
                          )}
                        >
                          <span
                            className={cn(
                              'flex size-8 shrink-0 items-center justify-center rounded-lg [&>svg]:size-4',
                              active ? 'bg-brand-600 text-white' : 'bg-surface-muted text-fg-muted',
                            )}
                          >
                            {info.icon}
                          </span>
                          <span>
                            <span className="block text-sm font-semibold">{info.label}</span>
                            <span className="block text-xs text-fg-muted">{info.text}</span>
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </fieldset>
                <Field
                  label="Timezone"
                  error={errors.timezone?.message}
                  hint="Used for due dates and reports."
                >
                  {(p) => (
                    <Controller
                      control={form.control}
                      name="timezone"
                      render={({ field }) => (
                        <Select
                          id={p.id}
                          label="Timezone"
                          value={field.value}
                          onChange={field.onChange}
                          options={zones}
                        />
                      )}
                    />
                  )}
                </Field>
                {errors.root ? (
                  <p role="alert" className="rounded-lg bg-danger/10 p-3 text-sm text-danger">
                    {errors.root.message}
                  </p>
                ) : null}
                <Button type="submit" size="lg" className="w-full" loading={create.isPending}>
                  Create workspace <ArrowRight aria-hidden />
                </Button>
              </form>
            </Card>
            <div className="hidden animate-fade-up lg:sticky lg:top-24 lg:block [animation-delay:120ms] [animation-fill-mode:both]">
              <WorkspacePreview name={name} slug={slug} method={method} />
            </div>
          </div>
        )}
      </main>
    </div>
  );
}

export function AcceptInvitationPage() {
  const { token = '' } = useParams();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const accept = useMutation({
    mutationFn: () => api<Workspace>('/invitations/accept', { method: 'POST', body: { token } }),
    meta: { silentError: true },
    onSuccess: (ws) => {
      void qc.invalidateQueries({ queryKey: qk.workspaces });
      toast.success(`You joined ${ws.name}`);
      void navigate(`/w/${ws.slug}`, { replace: true });
    },
  });
  return (
    <div className="min-h-full bg-surface-muted">
      <TopBar />
      <main className="mx-auto max-w-md p-6">
        <Card className="text-center">
          <h1 className="text-xl font-semibold">You have been invited</h1>
          <p className="mt-2 mb-5 text-sm text-fg-muted">
            Accept the invitation to join the workspace.
          </p>
          {accept.error ? <ErrorState error={errorMessage(accept.error)} /> : null}
          <Button
            className="mt-4 w-full"
            loading={accept.isPending}
            onClick={() => {
              accept.mutate();
            }}
          >
            Accept invitation
          </Button>
        </Card>
      </main>
    </div>
  );
}

export function NotFoundPage() {
  return (
    <div className="flex min-h-full items-center justify-center p-6">
      <EmptyState
        title="Page not found"
        action={
          <Link className="text-brand-600 hover:underline" to="/">
            Go home
          </Link>
        }
      >
        The page you were looking for does not exist or you no longer have access.
      </EmptyState>
    </div>
  );
}

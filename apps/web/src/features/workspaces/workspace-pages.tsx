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
import { ArrowRight, Building2, CheckSquare, LogOut, Plus, Shield } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { Link, Navigate, useNavigate, useParams } from 'react-router';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Card, EmptyState, ErrorState } from '@/components/ui/misc';
import { Field, Input, NativeSelect } from '@/components/ui/input';
import { PageLoader } from '@/components/ui/spinner';
import { api, errorMessage } from '@/lib/api';
import { planName } from '@/lib/plans';
import { qk } from '@/lib/query';
import { supabase } from '@/lib/supabase';
import type { Workspace } from '@/lib/types';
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

const METHOD_LABELS: Record<(typeof METHODOLOGIES)[number], string> = {
  kanban: 'Kanban',
  scrum: 'Scrum',
  agile: 'Agile (flexible)',
  waterfall: 'Waterfall',
  custom: 'Custom',
};

function TopBar() {
  const { user } = useAuth();
  const isAdmin = useAdminMe().data?.role === 'admin';
  return (
    <header className="flex h-14 items-center justify-between border-b border-border px-6">
      <Link to="/" className="flex items-center gap-2 font-semibold">
        <CheckSquare className="size-5 text-brand-600" aria-hidden />
        TaskForge
      </Link>
      <div className="flex items-center gap-3 text-sm">
        {isAdmin ? (
          <Button asChild variant="secondary" size="sm">
            <Link to="/admin">
              <Shield aria-hidden /> Super Admin
            </Link>
          </Button>
        ) : null}
        <span className="text-fg-muted">{displayNameOf(user)}</span>
        <Button variant="ghost" size="sm" onClick={() => void supabase.auth.signOut()}>
          <LogOut aria-hidden /> Sign out
        </Button>
      </div>
    </header>
  );
}

export function WorkspaceListPage() {
  const { data, isPending, error, refetch } = useWorkspaces();
  if (isPending) return <PageLoader />;
  return (
    <div className="min-h-full bg-surface-muted">
      <TopBar />
      <main className="mx-auto max-w-3xl p-6">
        <div className="mb-6 flex items-center justify-between">
          <h1 className="text-2xl font-semibold">Your workspaces</h1>
          <Button asChild>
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
          <ul className="grid gap-3 sm:grid-cols-2">
            {data.map((ws) => (
              <li key={ws.id}>
                <Link
                  to={`/w/${ws.slug}`}
                  className="flex items-center gap-3 rounded-xl border border-border bg-surface-raised p-4 hover:border-brand-500"
                >
                  <span className="flex size-10 items-center justify-center rounded-lg bg-brand-100 font-semibold text-brand-700">
                    {ws.name.slice(0, 1).toUpperCase()}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-medium">{ws.name}</span>
                    <span className="text-xs text-fg-muted">
                      {planName(ws.planCode)} plan · {ws.role.replace('_', ' ')}
                    </span>
                  </span>
                  <ArrowRight className="size-4 text-fg-muted" aria-hidden />
                </Link>
              </li>
            ))}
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

function guessLanguage(): string {
  const lang = navigator.language;
  return /^[a-z]{2}(-[A-Z]{2})?$/.test(lang) ? lang : 'en';
}

export function CreateWorkspacePage() {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const [created, setCreated] = useState<Workspace | null>(null);
  const slugEdited = useRef(false);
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
    <div className="min-h-full bg-surface-muted">
      <TopBar />
      <main className="mx-auto max-w-xl p-6">
        <ol className="mb-6 flex gap-2 text-xs font-medium" aria-label="Steps">
          {['Workspace details', 'Invite your team'].map((label, i) => {
            const current = (created ? 1 : 0) === i;
            return (
              <li
                key={label}
                aria-current={current ? 'step' : undefined}
                className={
                  current
                    ? 'rounded-full bg-brand-600 px-3 py-1 text-white'
                    : 'rounded-full bg-surface px-3 py-1 text-fg-muted'
                }
              >
                {i + 1}. {label}
              </li>
            );
          })}
        </ol>
        {created ? (
          <Card>
            <h1 className="text-xl font-semibold">Invite your team</h1>
            <p className="mt-1 mb-5 text-sm text-fg-muted">
              {created.name} is ready. Invite teammates now or later from the Members page.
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
          <Card>
            <div className="mb-5 flex items-center gap-3">
              <Building2 className="size-6 text-brand-600" aria-hidden />
              <div>
                <h1 className="text-xl font-semibold">Create a workspace</h1>
                <p className="text-sm text-fg-muted">
                  Starts on the Free plan. You can upgrade any time.
                </p>
              </div>
            </div>
            <form
              className="space-y-4"
              noValidate
              onSubmit={(e) =>
                void form.handleSubmit((v) => {
                  create.mutate(v);
                })(e)
              }
            >
              <Field label="Workspace name" error={errors.name?.message}>
                {(p) => (
                  <Input autoFocus placeholder="Acme Inc." {...p} {...form.register('name')} />
                )}
              </Field>
              <Field
                label="Workspace URL"
                error={errors.slug?.message}
                hint={`/w/${slug || 'your-team'}`}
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
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Organization type" error={errors.organizationType?.message}>
                  {(p) => (
                    <NativeSelect {...p} {...form.register('organizationType')}>
                      {ORGANIZATION_TYPES.map((t) => (
                        <option key={t} value={t}>
                          {ORG_LABELS[t]}
                        </option>
                      ))}
                    </NativeSelect>
                  )}
                </Field>
                <Field label="Team size" error={errors.teamSize?.message}>
                  {(p) => (
                    <NativeSelect {...p} {...form.register('teamSize')}>
                      {TEAM_SIZES.map((t) => (
                        <option key={t} value={t}>
                          {t} {t === '1' ? 'person' : 'people'}
                        </option>
                      ))}
                    </NativeSelect>
                  )}
                </Field>
                <Field
                  label="How do you work?"
                  error={errors.methodology?.message}
                  hint="Sets up statuses and views."
                >
                  {(p) => (
                    <NativeSelect {...p} {...form.register('methodology')}>
                      {METHODOLOGIES.map((m) => (
                        <option key={m} value={m}>
                          {METHOD_LABELS[m]}
                        </option>
                      ))}
                    </NativeSelect>
                  )}
                </Field>
                <Field label="Timezone" error={errors.timezone?.message}>
                  {(p) => <Input {...p} {...form.register('timezone')} />}
                </Field>
              </div>
              {errors.root ? (
                <p role="alert" className="text-sm text-danger">
                  {errors.root.message}
                </p>
              ) : null}
              <Button type="submit" className="w-full" loading={create.isPending}>
                Create workspace
              </Button>
            </form>
          </Card>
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

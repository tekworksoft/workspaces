import { zodResolver } from '@hookform/resolvers/zod';
import { Check, CheckSquare } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { useForm } from 'react-hook-form';
import { Link, Navigate, useLocation, useNavigate, useSearchParams } from 'react-router';
import { toast } from 'sonner';
import { z } from 'zod';
import { Button } from '@/components/ui/button';
import { Field, Input } from '@/components/ui/input';
import { PageLoader } from '@/components/ui/spinner';
import { supabase } from '@/lib/supabase';
import { useAuth } from './auth-context';

/** Only same-origin, path-only redirects are honoured after sign-in. */
export function safeNext(value: string | null): string {
  return value && value.startsWith('/') && !value.startsWith('//') && !value.startsWith('/\\')
    ? value
    : '/';
}

const OAUTH_PROVIDERS = (import.meta.env.VITE_OAUTH_PROVIDERS ?? '')
  .split(',')
  .map((p) => p.trim())
  .filter(
    (p): p is 'google' | 'github' | 'azure' => p === 'google' || p === 'github' || p === 'azure',
  );

const OAUTH_LABELS = { google: 'Google', github: 'GitHub', azure: 'Microsoft' } as const;

const HIGHLIGHTS = [
  'Boards, lists, sprints and backlogs that each team can shape its own way',
  'An AI assistant on every task that only changes things after you confirm',
  'Resolution notes, reviews and a complete history of every change',
  'Files, comments, dashboards and CSV import/export in one place',
];

function AuthShell({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle: ReactNode;
  children: ReactNode;
}) {
  return (
    <main className="grid min-h-full lg:grid-cols-2">
      <section className="relative hidden overflow-hidden bg-gradient-to-br from-brand-700 via-brand-600 to-[oklch(0.55_0.18_300)] p-12 text-white lg:flex lg:flex-col">
        <Link to="/" className="flex items-center gap-2 text-lg font-semibold">
          <CheckSquare className="size-6" aria-hidden />
          TaskForge
        </Link>
        <div className="my-auto max-w-md">
          <h2 className="text-3xl leading-tight font-semibold">
            Plan, track and finish work together.
          </h2>
          <ul className="mt-8 space-y-4 text-white/90">
            {HIGHLIGHTS.map((h) => (
              <li key={h} className="flex gap-3">
                <span className="mt-1 flex size-5 shrink-0 items-center justify-center rounded-full bg-white/20">
                  <Check className="size-3" aria-hidden />
                </span>
                {h}
              </li>
            ))}
          </ul>
        </div>
        <p className="text-sm text-white/70">
          Start on the Free plan and upgrade when your team grows.
        </p>
        <div
          className="pointer-events-none absolute -right-24 -bottom-24 size-96 rounded-full bg-white/10"
          aria-hidden
        />
      </section>
      <section className="flex items-center justify-center bg-surface-muted p-4">
        <div className="w-full max-w-sm">
          <div className="mb-6 flex items-center justify-center gap-2 text-lg font-semibold lg:hidden">
            <CheckSquare className="size-6 text-brand-600" aria-hidden />
            TaskForge
          </div>
          <div className="rounded-2xl border border-border bg-surface-raised p-6 shadow-sm">
            <h1 className="text-xl font-semibold">{title}</h1>
            <p className="mt-1 mb-5 text-sm text-fg-muted">{subtitle}</p>
            {children}
          </div>
        </div>
      </section>
    </main>
  );
}

function OAuthButtons({ next }: { next: string }) {
  const [pending, setPending] = useState<string | null>(null);
  if (OAUTH_PROVIDERS.length === 0) return null;
  return (
    <>
      <div className="space-y-2">
        {OAUTH_PROVIDERS.map((provider) => (
          <Button
            key={provider}
            variant="secondary"
            className="w-full"
            loading={pending === provider}
            onClick={() => {
              setPending(provider);
              void supabase.auth
                .signInWithOAuth({
                  provider,
                  options: {
                    redirectTo: `${window.location.origin}/auth/callback?next=${encodeURIComponent(next)}`,
                  },
                })
                .then(({ error }) => {
                  if (error) {
                    toast.error(error.message);
                    setPending(null);
                  }
                });
            }}
          >
            Continue with {OAUTH_LABELS[provider]}
          </Button>
        ))}
      </div>
      <div className="my-4 flex items-center gap-3 text-xs text-fg-muted">
        <span className="h-px flex-1 bg-border" />
        or
        <span className="h-px flex-1 bg-border" />
      </div>
    </>
  );
}

const signInSchema = z.object({
  email: z.email('Enter a valid email'),
  password: z.string().min(1, 'Enter your password'),
});

export function SignInPage() {
  const { session, loading } = useAuth();
  const [params] = useSearchParams();
  const next = safeNext(params.get('next'));
  const navigate = useNavigate();
  const form = useForm({
    resolver: zodResolver(signInSchema),
    defaultValues: { email: '', password: '' },
  });

  if (loading) return <PageLoader />;
  if (session) return <Navigate to={next} replace />;

  const onSubmit = form.handleSubmit(async (values) => {
    const { error } = await supabase.auth.signInWithPassword(values);
    if (error) {
      form.setError('root', { message: error.message });
      return;
    }
    void navigate(next, { replace: true });
  });

  return (
    <AuthShell
      title="Sign in"
      subtitle={
        <>
          New here?{' '}
          <Link
            className="text-brand-600 hover:underline"
            to={`/sign-up?next=${encodeURIComponent(next)}`}
          >
            Create an account
          </Link>
        </>
      }
    >
      <OAuthButtons next={next} />
      <form onSubmit={(e) => void onSubmit(e)} className="space-y-4" noValidate>
        <Field label="Email" error={form.formState.errors.email?.message}>
          {(p) => <Input type="email" autoComplete="email" {...p} {...form.register('email')} />}
        </Field>
        <Field label="Password" error={form.formState.errors.password?.message}>
          {(p) => (
            <Input
              type="password"
              autoComplete="current-password"
              {...p}
              {...form.register('password')}
            />
          )}
        </Field>
        {form.formState.errors.root ? (
          <p role="alert" className="text-sm text-danger">
            {form.formState.errors.root.message}
          </p>
        ) : null}
        <Button type="submit" className="w-full" loading={form.formState.isSubmitting}>
          Sign in
        </Button>
        <p className="text-center text-sm">
          <Link className="text-fg-muted hover:underline" to="/forgot-password">
            Forgot your password?
          </Link>
        </p>
      </form>
    </AuthShell>
  );
}

const signUpSchema = z.object({
  displayName: z.string().trim().min(1, 'Enter your name').max(80),
  email: z.email('Enter a valid email'),
  password: z.string().min(10, 'Use at least 10 characters').max(72),
});

export function SignUpPage() {
  const { session, loading } = useAuth();
  const [params] = useSearchParams();
  const next = safeNext(params.get('next'));
  const [sentTo, setSentTo] = useState<string | null>(null);
  const form = useForm({
    resolver: zodResolver(signUpSchema),
    defaultValues: { displayName: '', email: '', password: '' },
  });

  if (loading) return <PageLoader />;
  if (session) return <Navigate to={next} replace />;

  if (sentTo) {
    return (
      <AuthShell title="Check your email" subtitle={`We sent a confirmation link to ${sentTo}.`}>
        <p className="text-sm text-fg-muted">
          Open the link to finish creating your account, then come back here.
        </p>
      </AuthShell>
    );
  }

  const onSubmit = form.handleSubmit(async ({ displayName, email, password }) => {
    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: {
        data: { display_name: displayName },
        emailRedirectTo: `${window.location.origin}/auth/callback?next=${encodeURIComponent(next)}`,
      },
    });
    if (error) {
      form.setError('root', { message: error.message });
      return;
    }
    // With email confirmation enabled Supabase returns no session until the link is opened.
    if (!data.session) setSentTo(email);
  });

  return (
    <AuthShell
      title="Create your account"
      subtitle={
        <>
          Already have one?{' '}
          <Link
            className="text-brand-600 hover:underline"
            to={`/sign-in?next=${encodeURIComponent(next)}`}
          >
            Sign in
          </Link>
        </>
      }
    >
      <OAuthButtons next={next} />
      <form onSubmit={(e) => void onSubmit(e)} className="space-y-4" noValidate>
        <Field label="Your name" error={form.formState.errors.displayName?.message}>
          {(p) => <Input autoComplete="name" {...p} {...form.register('displayName')} />}
        </Field>
        <Field label="Work email" error={form.formState.errors.email?.message}>
          {(p) => <Input type="email" autoComplete="email" {...p} {...form.register('email')} />}
        </Field>
        <Field
          label="Password"
          error={form.formState.errors.password?.message}
          hint="At least 10 characters."
        >
          {(p) => (
            <Input
              type="password"
              autoComplete="new-password"
              {...p}
              {...form.register('password')}
            />
          )}
        </Field>
        {form.formState.errors.root ? (
          <p role="alert" className="text-sm text-danger">
            {form.formState.errors.root.message}
          </p>
        ) : null}
        <Button type="submit" className="w-full" loading={form.formState.isSubmitting}>
          Create account
        </Button>
      </form>
    </AuthShell>
  );
}

export function ForgotPasswordPage() {
  const [sent, setSent] = useState(false);
  const form = useForm({
    resolver: zodResolver(z.object({ email: z.email('Enter a valid email') })),
    defaultValues: { email: '' },
  });
  const onSubmit = form.handleSubmit(async ({ email }) => {
    const { error } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: `${window.location.origin}/reset-password`,
    });
    if (error) form.setError('root', { message: error.message });
    else setSent(true);
  });
  return (
    <AuthShell
      title="Reset your password"
      subtitle="We will email you a link to choose a new password."
    >
      {sent ? (
        <p className="text-sm">
          If an account exists for that address, a reset link is on its way.
        </p>
      ) : (
        <form onSubmit={(e) => void onSubmit(e)} className="space-y-4" noValidate>
          <Field
            label="Email"
            error={form.formState.errors.email?.message ?? form.formState.errors.root?.message}
          >
            {(p) => <Input type="email" autoComplete="email" {...p} {...form.register('email')} />}
          </Field>
          <Button type="submit" className="w-full" loading={form.formState.isSubmitting}>
            Send reset link
          </Button>
        </form>
      )}
    </AuthShell>
  );
}

export function ResetPasswordPage() {
  const navigate = useNavigate();
  const form = useForm({
    resolver: zodResolver(
      z.object({ password: z.string().min(10, 'Use at least 10 characters').max(72) }),
    ),
    defaultValues: { password: '' },
  });
  const onSubmit = form.handleSubmit(async ({ password }) => {
    const { error } = await supabase.auth.updateUser({ password });
    if (error) {
      form.setError('root', { message: error.message });
      return;
    }
    toast.success('Password updated');
    void navigate('/', { replace: true });
  });
  return (
    <AuthShell title="Choose a new password" subtitle="You opened a password reset link.">
      <form onSubmit={(e) => void onSubmit(e)} className="space-y-4" noValidate>
        <Field
          label="New password"
          error={form.formState.errors.password?.message ?? form.formState.errors.root?.message}
        >
          {(p) => (
            <Input
              type="password"
              autoComplete="new-password"
              {...p}
              {...form.register('password')}
            />
          )}
        </Field>
        <Button type="submit" className="w-full" loading={form.formState.isSubmitting}>
          Update password
        </Button>
      </form>
    </AuthShell>
  );
}

/** Supabase finishes the PKCE exchange from the URL (detectSessionInUrl); we then continue. */
export function AuthCallbackPage() {
  const { session, loading } = useAuth();
  const [params] = useSearchParams();
  const error = params.get('error_description');
  if (error) {
    return (
      <AuthShell title="Sign-in failed" subtitle={error}>
        <Link className="text-brand-600 hover:underline" to="/sign-in">
          Back to sign in
        </Link>
      </AuthShell>
    );
  }
  if (loading || !session) return <PageLoader />;
  return <Navigate to={safeNext(params.get('next'))} replace />;
}

export function RequireAuth({ children }: { children: ReactNode }) {
  const { session, loading } = useAuth();
  const location = useLocation();
  if (loading) return <PageLoader />;
  if (!session) {
    return (
      <Navigate
        to={`/sign-in?next=${encodeURIComponent(location.pathname + location.search)}`}
        replace
      />
    );
  }
  return children;
}

import {
  ArrowLeft,
  Bot,
  CreditCard,
  LayoutDashboard,
  ScrollText,
  Shield,
  Users,
  Building2,
} from 'lucide-react';
import { Link, NavLink, Navigate, Outlet } from 'react-router';
import { Avatar } from '@/components/ui/misc';
import { PageLoader } from '@/components/ui/spinner';
import { cn } from '@/lib/utils';
import { displayNameOf, useAuth } from '../auth/auth-context';
import { useAdminMe } from './hooks';

const nav = [
  { to: '/admin', label: 'Overview', icon: LayoutDashboard, end: true },
  { to: '/admin/workspaces', label: 'Workspaces', icon: Building2 },
  { to: '/admin/users', label: 'Users', icon: Users },
  { to: '/admin/plans', label: 'Plans & limits', icon: CreditCard },
  { to: '/admin/ai', label: 'AI providers', icon: Bot },
  { to: '/admin/audit', label: 'Audit log', icon: ScrollText },
];

/** Super Admin portal shell. Non-admins are sent back to their workspaces. */
export function AdminLayout() {
  const me = useAdminMe();
  const { user } = useAuth();
  if (me.isPending) return <PageLoader />;
  if (me.data?.role !== 'admin') return <Navigate to="/" replace />;
  const name = displayNameOf(user);
  return (
    <div className="flex h-full">
      <aside className="relative hidden w-64 shrink-0 flex-col overflow-hidden bg-[oklch(0.17_0.03_275)] p-4 text-[oklch(0.92_0.01_270)] md:flex">
        <div
          aria-hidden
          className="pointer-events-none absolute -top-24 -left-24 size-72 rounded-full bg-brand-600/30 blur-3xl"
        />
        <div
          aria-hidden
          className="pointer-events-none absolute -right-24 bottom-10 size-64 rounded-full bg-accent-600/20 blur-3xl"
        />
        <div className="relative mb-8 flex items-center gap-3 px-1 pt-1">
          <span className="flex size-10 items-center justify-center rounded-xl bg-gradient-to-br from-brand-500 to-accent-500 shadow-[var(--shadow-glow)]">
            <Shield className="size-5 text-white" aria-hidden />
          </span>
          <span>
            <span className="block font-semibold text-white">Super Admin</span>
            <span className="block text-xs text-white/50">TaskForge platform</span>
          </span>
        </div>
        <p className="relative mb-2 px-3 text-[11px] font-semibold tracking-wider text-white/40 uppercase">
          Manage
        </p>
        <nav aria-label="Admin" className="relative space-y-1">
          {nav.map(({ to, label, icon: Icon, end }) => (
            <NavLink
              key={to}
              to={to}
              end={end}
              className={({ isActive }) =>
                cn(
                  'group flex items-center gap-3 rounded-xl px-3 py-2 text-sm transition',
                  isActive
                    ? 'bg-gradient-to-r from-brand-600 to-brand-500/70 font-medium text-white shadow-[var(--shadow-glow)]'
                    : 'text-white/65 hover:bg-white/5 hover:text-white',
                )
              }
            >
              <Icon className="size-4 transition group-hover:scale-110" aria-hidden /> {label}
            </NavLink>
          ))}
        </nav>
        <div className="relative mt-auto space-y-3">
          <Link
            to="/"
            className="flex items-center gap-2 rounded-xl px-3 py-2 text-sm text-white/65 transition hover:bg-white/5 hover:text-white"
          >
            <ArrowLeft className="size-4" aria-hidden /> Back to workspaces
          </Link>
          <div className="flex items-center gap-3 rounded-xl bg-white/5 p-3 ring-1 ring-white/10">
            <Avatar name={name} size={32} />
            <span className="min-w-0">
              <span className="block truncate text-sm font-medium text-white">{name}</span>
              <span className="block truncate text-xs text-white/50">{user?.email}</span>
            </span>
          </div>
        </div>
      </aside>
      <div className="flex min-w-0 flex-1 flex-col">
        <nav
          aria-label="Admin"
          className="flex gap-1 overflow-x-auto border-b border-border bg-surface p-2 md:hidden"
        >
          {nav.map(({ to, label, end }) => (
            <NavLink
              key={to}
              to={to}
              end={end}
              className={({ isActive }) =>
                cn(
                  'rounded-lg px-3 py-1.5 text-sm whitespace-nowrap',
                  isActive ? 'bg-brand-600 font-medium text-white' : 'text-fg-muted',
                )
              }
            >
              {label}
            </NavLink>
          ))}
        </nav>
        <main id="main" className="relative min-h-0 flex-1 overflow-y-auto bg-surface-muted">
          <div
            aria-hidden
            className="pointer-events-none absolute inset-x-0 top-0 h-64 bg-gradient-to-b from-brand-100/60 to-transparent dark:from-brand-500/10"
          />
          <div className="relative">
            <Outlet />
          </div>
        </main>
      </div>
    </div>
  );
}

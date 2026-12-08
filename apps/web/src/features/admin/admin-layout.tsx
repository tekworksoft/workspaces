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
import { PageLoader } from '@/components/ui/spinner';
import { cn } from '@/lib/utils';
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
  if (me.isPending) return <PageLoader />;
  if (me.data?.role !== 'admin') return <Navigate to="/" replace />;
  return (
    <div className="flex h-full">
      <aside className="hidden w-60 shrink-0 flex-col border-r border-border bg-[oklch(0.2_0.03_275)] p-3 text-[oklch(0.92_0.01_270)] md:flex">
        <div className="mb-6 flex items-center gap-2 px-2 pt-1 font-semibold">
          <Shield className="size-5 text-brand-500" aria-hidden />
          Super Admin
        </div>
        <nav aria-label="Admin" className="space-y-0.5">
          {nav.map(({ to, label, icon: Icon, end }) => (
            <NavLink
              key={to}
              to={to}
              end={end}
              className={({ isActive }) =>
                cn(
                  'flex items-center gap-2 rounded-md px-2 py-1.5 text-sm [&_svg]:size-4',
                  isActive
                    ? 'bg-white/10 font-medium text-white'
                    : 'text-white/70 hover:bg-white/5 hover:text-white',
                )
              }
            >
              <Icon aria-hidden /> {label}
            </NavLink>
          ))}
        </nav>
        <Link
          to="/"
          className="mt-auto flex items-center gap-2 rounded-md px-2 py-1.5 text-sm text-white/70 hover:text-white"
        >
          <ArrowLeft className="size-4" aria-hidden /> Back to workspaces
        </Link>
      </aside>
      <div className="flex min-w-0 flex-1 flex-col">
        <nav
          aria-label="Admin"
          className="flex gap-1 overflow-x-auto border-b border-border p-2 md:hidden"
        >
          {nav.map(({ to, label, end }) => (
            <NavLink
              key={to}
              to={to}
              end={end}
              className={({ isActive }) =>
                cn(
                  'rounded-md px-2 py-1 text-sm whitespace-nowrap',
                  isActive ? 'bg-surface-muted font-medium' : 'text-fg-muted',
                )
              }
            >
              {label}
            </NavLink>
          ))}
        </nav>
        <main id="main" className="min-h-0 flex-1 overflow-y-auto bg-surface-muted/40">
          <Outlet />
        </main>
      </div>
    </div>
  );
}

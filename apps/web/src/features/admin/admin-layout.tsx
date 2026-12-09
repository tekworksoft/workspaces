import {
  ArrowLeft,
  BadgePercent,
  Bot,
  Building2,
  ChevronRight,
  CreditCard,
  HardDrive,
  LayoutDashboard,
  Receipt,
  ScrollText,
  Shield,
  Users,
} from 'lucide-react';
import { Link, Navigate, Outlet, useLocation } from 'react-router';
import { Avatar } from '@/components/ui/misc';
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarInset,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarProvider,
  SidebarTrigger,
  useSidebar,
} from '@/components/ui/sidebar';
import { PageLoader } from '@/components/ui/spinner';
import { displayNameOf, useAuth } from '../auth/auth-context';
import { useAdminMe } from './hooks';

const GROUPS = [
  {
    label: 'Platform',
    items: [
      { to: '/admin', label: 'Overview', icon: LayoutDashboard, end: true },
      { to: '/admin/workspaces', label: 'Workspaces', icon: Building2, end: false },
      { to: '/admin/users', label: 'Users', icon: Users, end: false },
      { to: '/admin/storage', label: 'Storage', icon: HardDrive, end: false },
    ],
  },
  {
    label: 'Billing',
    items: [
      { to: '/admin/payments', label: 'Payments', icon: Receipt, end: false },
      { to: '/admin/billing', label: 'Billing & pricing', icon: BadgePercent, end: false },
    ],
  },
  {
    label: 'Configuration',
    items: [
      { to: '/admin/plans', label: 'Plans & limits', icon: CreditCard, end: false },
      { to: '/admin/ai', label: 'AI providers', icon: Bot, end: false },
    ],
  },
  {
    label: 'Security',
    items: [{ to: '/admin/audit', label: 'Audit log', icon: ScrollText, end: false }],
  },
];

/** Super Admin portal shell. Non-admins are sent back to their workspaces. */
export function AdminLayout() {
  const me = useAdminMe();
  if (me.isPending) return <PageLoader />;
  if (me.data?.role !== 'admin') return <Navigate to="/" replace />;
  return (
    <SidebarProvider>
      <AdminSidebar />
      <SidebarInset className="bg-surface-muted">
        <AdminTopBar />
        <div id="main" className="relative min-h-0 flex-1 overflow-y-auto">
          <div
            aria-hidden
            className="pointer-events-none absolute inset-x-0 top-0 h-64 bg-gradient-to-b from-brand-100/60 to-transparent dark:from-brand-500/10"
          />
          <div className="relative">
            <Outlet />
          </div>
        </div>
      </SidebarInset>
    </SidebarProvider>
  );
}

function AdminSidebar() {
  const { pathname } = useLocation();
  const { user } = useAuth();
  const { setOpenMobile } = useSidebar();
  const name = displayNameOf(user);
  const close = () => {
    setOpenMobile(false);
  };
  return (
    <Sidebar tone="dark">
      <div
        aria-hidden
        className="pointer-events-none absolute -top-24 -left-24 size-72 rounded-full bg-brand-600/30 blur-3xl"
      />
      <div
        aria-hidden
        className="pointer-events-none absolute -right-24 bottom-10 size-64 rounded-full bg-accent-600/20 blur-3xl"
      />
      <SidebarHeader className="pt-4">
        <div className="flex items-center gap-3 overflow-hidden px-1">
          <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-brand-500 to-accent-500 shadow-[var(--shadow-glow)]">
            <Shield className="size-5 text-white" aria-hidden />
          </span>
          <span className="whitespace-nowrap group-data-[state=collapsed]/sidebar:hidden">
            <span className="block font-semibold text-white">Super Admin</span>
            <span className="block text-xs text-white/50">TaskForge platform</span>
          </span>
        </div>
      </SidebarHeader>
      <SidebarContent>
        {GROUPS.map((group) => (
          <SidebarGroup key={group.label}>
            <SidebarGroupLabel>{group.label}</SidebarGroupLabel>
            <SidebarMenu>
              {group.items.map(({ to, label, icon: Icon, end }) => {
                const active = end ? pathname === to : pathname.startsWith(to);
                return (
                  <SidebarMenuItem key={to}>
                    <SidebarMenuButton asChild isActive={active} tooltip={label}>
                      <Link to={to} onClick={close} aria-current={active ? 'page' : undefined}>
                        <Icon aria-hidden />
                        <span>{label}</span>
                      </Link>
                    </SidebarMenuButton>
                  </SidebarMenuItem>
                );
              })}
            </SidebarMenu>
          </SidebarGroup>
        ))}
      </SidebarContent>
      <SidebarFooter>
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton asChild tooltip="Back to workspaces">
              <Link to="/" onClick={close}>
                <ArrowLeft aria-hidden />
                <span>Back to workspaces</span>
              </Link>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
        <div className="flex items-center gap-3 overflow-hidden rounded-xl bg-white/5 p-2.5 ring-1 ring-white/10 group-data-[state=collapsed]/sidebar:justify-center group-data-[state=collapsed]/sidebar:bg-transparent group-data-[state=collapsed]/sidebar:p-0 group-data-[state=collapsed]/sidebar:ring-0">
          <Avatar name={name} size={32} />
          <span className="min-w-0 group-data-[state=collapsed]/sidebar:hidden">
            <span className="block truncate text-sm font-medium text-white">{name}</span>
            <span className="block truncate text-xs text-white/50">{user?.email}</span>
          </span>
        </div>
      </SidebarFooter>
    </Sidebar>
  );
}

function AdminTopBar() {
  const { pathname } = useLocation();
  const current = GROUPS.flatMap((g) => g.items).find((i) =>
    i.end ? pathname === i.to : pathname.startsWith(i.to),
  );
  return (
    <header className="sticky top-0 z-20 flex h-14 shrink-0 items-center gap-2 border-b border-border/70 bg-surface/80 px-4 backdrop-blur-xl">
      <SidebarTrigger />
      <span className="h-5 w-px bg-border" aria-hidden />
      <nav aria-label="Breadcrumb">
        <ol className="flex items-center gap-1.5 text-sm">
          <li>
            <Link to="/admin" className="text-fg-muted transition hover:text-fg">
              Super Admin
            </Link>
          </li>
          {current && current.to !== '/admin' ? (
            <>
              <li aria-hidden>
                <ChevronRight className="size-3.5 text-fg-muted" />
              </li>
              <li className="font-medium" aria-current="page">
                {current.label}
              </li>
            </>
          ) : null}
        </ol>
      </nav>
    </header>
  );
}

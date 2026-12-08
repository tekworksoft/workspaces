import {
  ChevronsUpDown,
  CreditCard,
  FolderKanban,
  Home,
  LayoutDashboard,
  LogOut,
  Menu as MenuIcon,
  Monitor,
  Moon,
  Plus,
  Shield,
  Sparkles,
  Sun,
  Users,
} from 'lucide-react';
import { useState } from 'react';
import { Link, NavLink, Outlet, useNavigate, useParams } from 'react-router';
import { WorkspaceBadge } from '@/components/brand';
import { Menu, MenuItem, MenuLabel, MenuSeparator } from '@/components/ui/menu';
import { Avatar, ErrorState } from '@/components/ui/misc';
import { PageLoader } from '@/components/ui/spinner';
import { errorMessage } from '@/lib/api';
import { planName } from '@/lib/plans';
import { supabase } from '@/lib/supabase';
import { useUi, type ThemePreference } from '@/lib/theme';
import { cn } from '@/lib/utils';
import { useAdminMe } from '../admin/hooks';
import { displayNameOf, useAuth } from '../auth/auth-context';
import { useProjects } from '../projects/hooks';
import { ProjectIcon } from '../projects/project-icon';
import {
  areaAllowed,
  WorkspaceContext,
  useWorkspace,
  useWorkspaceBySlug,
  useWorkspaces,
} from '../workspaces/hooks';
import { CommandPalette } from './command-palette';

const navClass = ({ isActive }: { isActive: boolean }) =>
  cn(
    'relative flex items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-sm transition-colors [&_svg]:size-4',
    isActive
      ? 'bg-brand-50 font-medium text-brand-700 before:absolute before:inset-y-1.5 before:-left-3 before:w-1 before:rounded-r-full before:bg-brand-600 dark:bg-brand-500/15 dark:text-brand-100'
      : 'text-fg-muted hover:bg-surface-muted hover:text-fg',
  );

const THEMES: { value: ThemePreference; label: string; icon: typeof Sun }[] = [
  { value: 'light', label: 'Light', icon: Sun },
  { value: 'dark', label: 'Dark', icon: Moon },
  { value: 'system', label: 'System', icon: Monitor },
];

function Sidebar({ onNavigate }: { onNavigate: () => void }) {
  const navigate = useNavigate();
  const { user } = useAuth();
  const workspaces = useWorkspaces();
  const ws = useWorkspace();
  const projects = useProjects(ws.id);
  const theme = useUi((s) => s.theme);
  const setTheme = useUi((s) => s.setTheme);
  const isAdmin = useAdminMe().data?.role === 'admin';
  const base = `/w/${ws.slug}`;
  const canDashboard = areaAllowed(ws.permissions, 'dashboard');
  const canMembers = areaAllowed(ws.permissions, 'members');
  const canBilling = areaAllowed(ws.permissions, 'billing');
  return (
    <nav aria-label="Workspace" className="flex h-full flex-col gap-4 p-3">
      <Menu
        align="start"
        trigger={
          <button
            type="button"
            className="flex items-center gap-2.5 rounded-xl border border-border/70 bg-surface-raised p-2 text-left shadow-xs transition hover:border-brand-300 hover:shadow-[var(--shadow-soft)]"
          >
            <WorkspaceBadge name={ws.name} size="sm" />
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm font-semibold">{ws.name}</span>
              <span className="block text-xs text-fg-muted">{planName(ws.planCode)} plan</span>
            </span>
            <ChevronsUpDown className="size-4 text-fg-muted" aria-hidden />
          </button>
        }
      >
        <MenuLabel>Switch workspace</MenuLabel>
        {(workspaces.data ?? []).map((w) => (
          <MenuItem
            key={w.id}
            disabled={w.id === ws.id}
            onSelect={() => {
              void navigate(`/w/${w.slug}`);
            }}
          >
            <WorkspaceBadge name={w.name} size="sm" className="size-5 rounded-md text-[10px]" />
            {w.name}
          </MenuItem>
        ))}
        <MenuSeparator />
        <MenuItem
          onSelect={() => {
            void navigate('/new');
          }}
        >
          <Plus aria-hidden /> Create workspace
        </MenuItem>
      </Menu>
      <CommandPalette />
      <div className="space-y-0.5" onClick={onNavigate}>
        <NavLink to={base} end className={navClass}>
          <Home aria-hidden /> Home
        </NavLink>
        {canDashboard ? (
          <NavLink to={`${base}/dashboard`} className={navClass}>
            <LayoutDashboard aria-hidden /> Dashboard
          </NavLink>
        ) : null}
        <NavLink to={`${base}/projects`} end className={navClass}>
          <FolderKanban aria-hidden /> Projects
        </NavLink>
        {canMembers ? (
          <NavLink to={`${base}/members`} className={navClass}>
            <Users aria-hidden /> Members
          </NavLink>
        ) : null}
        {canBilling ? (
          <NavLink to={`${base}/billing`} className={navClass}>
            <CreditCard aria-hidden /> Plan & usage
          </NavLink>
        ) : null}
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto" onClick={onNavigate}>
        <p className="px-2.5 pb-1.5 text-[11px] font-semibold tracking-wider text-fg-muted uppercase">
          Projects
        </p>
        <div className="space-y-0.5">
          {(projects.data ?? []).map((p) => (
            <NavLink key={p.id} to={`${base}/projects/${p.id}`} className={navClass}>
              <ProjectIcon icon={p.icon} color={p.color} size="sm" />
              <span className="truncate">{p.name}</span>
            </NavLink>
          ))}
          {projects.data?.length === 0 ? (
            <NavLink to={`${base}/projects`} end className={navClass}>
              <Plus aria-hidden /> Create a project
            </NavLink>
          ) : null}
        </div>
      </div>
      {ws.planCode === 'free' && canBilling ? (
        <Link
          to={`${base}/billing`}
          onClick={onNavigate}
          className="group relative overflow-hidden rounded-xl bg-gradient-to-br from-brand-600 to-accent-600 p-3 text-white shadow-[var(--shadow-glow)]"
        >
          <span aria-hidden className="bg-grid absolute inset-0 opacity-20" />
          <span className="relative flex items-center gap-1.5 text-sm font-semibold">
            <Sparkles className="size-4" aria-hidden /> Free plan
          </span>
          <span className="relative mt-0.5 block text-xs text-white/80">
            See usage and what more seats, storage and AI requests cost.
          </span>
        </Link>
      ) : null}
      <Menu
        align="start"
        trigger={
          <button
            type="button"
            className="flex items-center gap-2.5 rounded-xl p-1.5 text-left text-sm transition hover:bg-surface-muted"
          >
            <Avatar name={displayNameOf(user)} size={30} />
            <span className="min-w-0 flex-1">
              <span className="block truncate font-medium">{displayNameOf(user)}</span>
              <span className="block truncate text-xs text-fg-muted">{user?.email}</span>
            </span>
            <ChevronsUpDown className="size-4 text-fg-muted" aria-hidden />
          </button>
        }
      >
        <MenuLabel>{user?.email}</MenuLabel>
        <MenuSeparator />
        <MenuLabel>Theme</MenuLabel>
        {THEMES.map(({ value, label, icon: Icon }) => (
          <MenuItem
            key={value}
            disabled={theme === value}
            onSelect={() => {
              setTheme(value);
            }}
          >
            <Icon aria-hidden /> {label}
          </MenuItem>
        ))}
        {isAdmin ? (
          <>
            <MenuSeparator />
            <MenuItem
              onSelect={() => {
                void navigate('/admin');
              }}
            >
              <Shield aria-hidden /> Super Admin
            </MenuItem>
          </>
        ) : null}
        <MenuSeparator />
        <MenuItem onSelect={() => void supabase.auth.signOut()}>
          <LogOut aria-hidden /> Sign out
        </MenuItem>
      </Menu>
    </nav>
  );
}

export function WorkspaceLayout() {
  const { slug = '' } = useParams();
  const ws = useWorkspaceBySlug(slug);
  const [mobileNav, setMobileNav] = useState(false);
  if (ws.isPending) return <PageLoader />;
  if (ws.error) {
    return (
      <div className="mx-auto max-w-md p-6">
        <ErrorState error={errorMessage(ws.error)} />
        <Link to="/" className="mt-4 inline-block text-sm text-brand-600 hover:underline">
          Back to your workspaces
        </Link>
      </div>
    );
  }
  return (
    <WorkspaceContext value={ws.data}>
      <div className="flex h-full">
        <a
          href="#main"
          className="sr-only focus:not-sr-only focus:absolute focus:z-50 focus:bg-surface focus:p-2"
        >
          Skip to content
        </a>
        <aside className="hidden w-64 shrink-0 border-r border-border/70 bg-surface/80 backdrop-blur md:block">
          <Sidebar onNavigate={() => undefined} />
        </aside>
        {mobileNav ? (
          <div className="fixed inset-0 z-40 md:hidden">
            <button
              type="button"
              aria-label="Close navigation"
              className="absolute inset-0 animate-fade-in bg-black/40 backdrop-blur-sm"
              onClick={() => {
                setMobileNav(false);
              }}
            />
            <aside className="absolute inset-y-0 left-0 w-64 animate-slide-in-left bg-surface shadow-xl">
              <Sidebar
                onNavigate={() => {
                  setMobileNav(false);
                }}
              />
            </aside>
          </div>
        ) : null}
        <div className="flex min-w-0 flex-1 flex-col">
          <header className="flex h-12 items-center gap-2 border-b border-border px-3 md:hidden">
            <button
              type="button"
              aria-label="Open navigation"
              className="rounded-md p-1.5 hover:bg-surface-muted"
              onClick={() => {
                setMobileNav(true);
              }}
            >
              <MenuIcon className="size-5" aria-hidden />
            </button>
            <WorkspaceBadge name={ws.data.name} size="sm" className="size-6 rounded-md text-xs" />
            <span className="truncate font-semibold">{ws.data.name}</span>
          </header>
          <main id="main" className="min-h-0 flex-1 overflow-y-auto">
            <Outlet />
          </main>
        </div>
      </div>
    </WorkspaceContext>
  );
}

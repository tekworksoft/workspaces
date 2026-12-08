import {
  CheckSquare,
  ChevronsUpDown,
  CreditCard,
  FolderKanban,
  Home,
  LayoutDashboard,
  LogOut,
  Menu as MenuIcon,
  Monitor,
  Moon,
  Shield,
  Sun,
  Users,
} from 'lucide-react';
import { useState } from 'react';
import { Link, NavLink, Outlet, useNavigate, useParams } from 'react-router';
import { Menu, MenuItem, MenuLabel, MenuSeparator } from '@/components/ui/menu';
import { ErrorState } from '@/components/ui/misc';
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
  WorkspaceContext,
  useWorkspace,
  useWorkspaceBySlug,
  useWorkspaces,
} from '../workspaces/hooks';
import { CommandPalette } from './command-palette';

const navClass = ({ isActive }: { isActive: boolean }) =>
  cn(
    'flex items-center gap-2 rounded-md px-2 py-1.5 text-sm [&_svg]:size-4',
    isActive
      ? 'bg-surface-muted font-medium text-fg'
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
  return (
    <nav aria-label="Workspace" className="flex h-full flex-col gap-4 p-3">
      <Menu
        align="start"
        trigger={
          <button
            type="button"
            className="flex items-center gap-2 rounded-md p-1.5 text-left hover:bg-surface-muted"
          >
            <span className="flex size-8 items-center justify-center rounded-md bg-brand-600 text-sm font-semibold text-white">
              {ws.name.slice(0, 1).toUpperCase()}
            </span>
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
            {w.name}
          </MenuItem>
        ))}
        <MenuSeparator />
        <MenuItem
          onSelect={() => {
            void navigate('/new');
          }}
        >
          Create workspace
        </MenuItem>
      </Menu>
      <CommandPalette />
      <div className="space-y-0.5" onClick={onNavigate}>
        <NavLink to={base} end className={navClass}>
          <Home aria-hidden /> Home
        </NavLink>
        <NavLink to={`${base}/dashboard`} className={navClass}>
          <LayoutDashboard aria-hidden /> Dashboard
        </NavLink>
        <NavLink to={`${base}/projects`} end className={navClass}>
          <FolderKanban aria-hidden /> Projects
        </NavLink>
        <NavLink to={`${base}/members`} className={navClass}>
          <Users aria-hidden /> Members
        </NavLink>
        <NavLink to={`${base}/billing`} className={navClass}>
          <CreditCard aria-hidden /> Plan & usage
        </NavLink>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto" onClick={onNavigate}>
        <p className="px-2 pb-1 text-xs font-medium text-fg-muted uppercase">Projects</p>
        <div className="space-y-0.5">
          {(projects.data ?? []).map((p) => (
            <NavLink key={p.id} to={`${base}/projects/${p.id}`} className={navClass}>
              <ProjectIcon icon={p.icon} color={p.color} size="sm" />
              <span className="truncate">{p.name}</span>
            </NavLink>
          ))}
        </div>
      </div>
      <Menu
        align="start"
        trigger={
          <button
            type="button"
            className="flex items-center gap-2 rounded-md p-1.5 text-left text-sm hover:bg-surface-muted"
          >
            <span className="min-w-0 flex-1 truncate">{displayNameOf(user)}</span>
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
        <aside className="hidden w-60 shrink-0 border-r border-border bg-surface md:block">
          <Sidebar onNavigate={() => undefined} />
        </aside>
        {mobileNav ? (
          <div className="fixed inset-0 z-40 md:hidden">
            <button
              type="button"
              aria-label="Close navigation"
              className="absolute inset-0 bg-black/40"
              onClick={() => {
                setMobileNav(false);
              }}
            />
            <aside className="absolute inset-y-0 left-0 w-64 bg-surface shadow-xl">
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
            <CheckSquare className="size-5 text-brand-600" aria-hidden />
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

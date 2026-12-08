import { PanelLeft } from 'lucide-react';
import { Slot } from 'radix-ui';
import {
  createContext,
  use,
  useCallback,
  useEffect,
  useMemo,
  useState,
  type ComponentProps,
  type ReactNode,
} from 'react';
import { cn } from '@/lib/utils';
import { Tooltip } from './tooltip';

/*
 * Sidebar with shadcn/ui's parts (Provider, Sidebar, Header, Content, Group,
 * Menu, MenuItem, MenuButton, Footer, Trigger, Inset). Collapses to icons on
 * desktop (Ctrl/Cmd+B) and becomes a drawer on small screens.
 */

const STORAGE_KEY = 'sidebar:state';
const MOBILE_QUERY = '(max-width: 767px)';

interface SidebarState {
  collapsed: boolean;
  isMobile: boolean;
  openMobile: boolean;
  setOpenMobile: (open: boolean) => void;
  toggle: () => void;
}

const SidebarContext = createContext<SidebarState | null>(null);

export function useSidebar(): SidebarState {
  const ctx = use(SidebarContext);
  if (!ctx) throw new Error('useSidebar must be used inside SidebarProvider');
  return ctx;
}

function useIsMobile(): boolean {
  const [mobile, setMobile] = useState(() => window.matchMedia(MOBILE_QUERY).matches);
  useEffect(() => {
    const mq = window.matchMedia(MOBILE_QUERY);
    const onChange = () => {
      setMobile(mq.matches);
    };
    mq.addEventListener('change', onChange);
    return () => {
      mq.removeEventListener('change', onChange);
    };
  }, []);
  return mobile;
}

export function SidebarProvider({ children }: { children: ReactNode }) {
  const isMobile = useIsMobile();
  const [collapsed, setCollapsed] = useState(
    () => localStorage.getItem(STORAGE_KEY) === 'collapsed',
  );
  const [openMobile, setOpenMobile] = useState(false);

  const toggle = useCallback(() => {
    if (isMobile) {
      setOpenMobile((o) => !o);
      return;
    }
    setCollapsed((c) => {
      localStorage.setItem(STORAGE_KEY, c ? 'expanded' : 'collapsed');
      return !c;
    });
  }, [isMobile]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'b') {
        e.preventDefault();
        toggle();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
    };
  }, [toggle]);

  const value = useMemo(
    () => ({ collapsed: collapsed && !isMobile, isMobile, openMobile, setOpenMobile, toggle }),
    [collapsed, isMobile, openMobile, toggle],
  );
  return (
    <SidebarContext value={value}>
      <div data-slot="sidebar-wrapper" className="flex h-full w-full">
        {children}
      </div>
    </SidebarContext>
  );
}

const TONES = {
  dark: 'bg-[oklch(0.17_0.03_275)] text-[oklch(0.92_0.01_270)] [--sb-muted:oklch(1_0_0/0.6)] [--sb-hover:oklch(1_0_0/0.06)] [--sb-border:oklch(1_0_0/0.08)]',
  light:
    'border-r border-border/70 bg-surface/80 text-fg backdrop-blur [--sb-muted:var(--color-fg-muted)] [--sb-hover:var(--color-surface-muted)] [--sb-border:var(--color-border)]',
} as const;

export function Sidebar({
  tone = 'light',
  className,
  children,
}: {
  tone?: keyof typeof TONES;
  className?: string;
  children: ReactNode;
}) {
  const { collapsed, isMobile, openMobile, setOpenMobile } = useSidebar();
  if (isMobile) {
    if (!openMobile) return null;
    return (
      <div className="fixed inset-0 z-50">
        <button
          type="button"
          aria-label="Close navigation"
          className="absolute inset-0 animate-fade-in bg-black/50 backdrop-blur-sm"
          onClick={() => {
            setOpenMobile(false);
          }}
        />
        <aside
          data-slot="sidebar"
          data-state="expanded"
          className={cn(
            'group/sidebar absolute inset-y-0 left-0 flex w-72 animate-slide-in-left flex-col shadow-2xl',
            TONES[tone],
            className,
          )}
        >
          {children}
        </aside>
      </div>
    );
  }
  return (
    <aside
      data-slot="sidebar"
      data-state={collapsed ? 'collapsed' : 'expanded'}
      className={cn(
        'group/sidebar relative hidden shrink-0 flex-col overflow-hidden transition-[width] duration-200 ease-out md:flex',
        collapsed ? 'w-[4.5rem]' : 'w-64',
        TONES[tone],
        className,
      )}
    >
      {children}
    </aside>
  );
}

export function SidebarHeader({ className, ...props }: ComponentProps<'div'>) {
  return (
    <div
      data-slot="sidebar-header"
      className={cn('relative flex flex-col gap-2 p-3', className)}
      {...props}
    />
  );
}

export function SidebarContent({ className, ...props }: ComponentProps<'div'>) {
  return (
    <div
      data-slot="sidebar-content"
      className={cn('relative flex min-h-0 flex-1 flex-col gap-1 overflow-y-auto px-3', className)}
      {...props}
    />
  );
}

export function SidebarFooter({ className, ...props }: ComponentProps<'div'>) {
  return (
    <div
      data-slot="sidebar-footer"
      className={cn('relative flex flex-col gap-2 p-3', className)}
      {...props}
    />
  );
}

export function SidebarSeparator({ className, ...props }: ComponentProps<'hr'>) {
  return (
    <hr
      data-slot="sidebar-separator"
      className={cn('mx-3 my-1 border-[var(--sb-border)]', className)}
      {...props}
    />
  );
}

export function SidebarGroup({ className, ...props }: ComponentProps<'div'>) {
  return (
    <div data-slot="sidebar-group" className={cn('flex flex-col py-2', className)} {...props} />
  );
}

export function SidebarGroupLabel({ className, ...props }: ComponentProps<'div'>) {
  return (
    <div
      data-slot="sidebar-group-label"
      className={cn(
        'flex h-7 items-center px-3 text-[11px] font-semibold tracking-wider whitespace-nowrap text-[var(--sb-muted)] uppercase transition-opacity group-data-[state=collapsed]/sidebar:opacity-0',
        className,
      )}
      {...props}
    />
  );
}

export function SidebarMenu({ className, ...props }: ComponentProps<'ul'>) {
  return (
    <ul data-slot="sidebar-menu" className={cn('flex flex-col gap-1', className)} {...props} />
  );
}

export function SidebarMenuItem({ className, ...props }: ComponentProps<'li'>) {
  return <li data-slot="sidebar-menu-item" className={cn('relative', className)} {...props} />;
}

export function SidebarMenuButton({
  asChild,
  isActive,
  tooltip,
  className,
  ...props
}: ComponentProps<'button'> & { asChild?: boolean; isActive?: boolean; tooltip?: string }) {
  const { collapsed } = useSidebar();
  const Comp = asChild ? Slot.Root : 'button';
  const button = (
    <Comp
      data-slot="sidebar-menu-button"
      data-active={isActive}
      className={cn(
        'flex h-10 w-full items-center gap-3 overflow-hidden rounded-xl px-3 text-sm whitespace-nowrap text-[var(--sb-muted)] transition-all outline-none hover:bg-[var(--sb-hover)] hover:text-current focus-visible:ring-2 focus-visible:ring-brand-500 [&>svg]:size-[18px] [&>svg]:shrink-0',
        'data-[active=true]:bg-gradient-to-r data-[active=true]:from-brand-600 data-[active=true]:to-brand-500/80 data-[active=true]:font-medium data-[active=true]:text-white data-[active=true]:shadow-[var(--shadow-glow)]',
        'group-data-[state=collapsed]/sidebar:justify-center group-data-[state=collapsed]/sidebar:px-0 group-data-[state=collapsed]/sidebar:[&>span]:hidden',
        className,
      )}
      {...props}
    />
  );
  if (!collapsed || !tooltip) return button;
  return (
    <Tooltip content={tooltip} side="right">
      {button}
    </Tooltip>
  );
}

export function SidebarTrigger({ className, ...props }: ComponentProps<'button'>) {
  const { toggle, collapsed, isMobile } = useSidebar();
  return (
    <button
      type="button"
      data-slot="sidebar-trigger"
      aria-label={isMobile ? 'Open navigation' : collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
      title="Toggle sidebar (Ctrl+B)"
      onClick={toggle}
      className={cn(
        'inline-flex size-9 items-center justify-center rounded-lg text-fg-muted transition hover:bg-surface-muted hover:text-fg focus-visible:ring-2 focus-visible:ring-brand-500 focus-visible:outline-none',
        className,
      )}
      {...props}
    >
      <PanelLeft className="size-[18px]" aria-hidden />
    </button>
  );
}

export function SidebarInset({ className, ...props }: ComponentProps<'main'>) {
  return (
    <main
      data-slot="sidebar-inset"
      className={cn('relative flex min-h-0 min-w-0 flex-1 flex-col', className)}
      {...props}
    />
  );
}

import { QueryClientProvider } from '@tanstack/react-query';
import { StrictMode, useEffect } from 'react';
import { createRoot } from 'react-dom/client';
import { RouterProvider } from 'react-router';
import { Toaster } from 'sonner';
import { TooltipProvider } from '@/components/ui/tooltip';
import { AuthProvider } from '@/features/auth/auth-context';
import { envError } from '@/lib/env';
import { queryClient } from '@/lib/query';
import { applyTheme, useUi } from '@/lib/theme';
import { router } from '@/routes/router';
import './index.css';

function ThemeSync() {
  const theme = useUi((s) => s.theme);
  useEffect(() => {
    applyTheme(theme);
    if (theme !== 'system') return;
    const media = window.matchMedia('(prefers-color-scheme: dark)');
    const onChange = () => {
      applyTheme('system');
    };
    media.addEventListener('change', onChange);
    return () => {
      media.removeEventListener('change', onChange);
    };
  }, [theme]);
  return null;
}

function SetupRequired({ missing }: { missing: string }) {
  return (
    <main className="mx-auto max-w-lg p-8">
      <h1 className="text-xl font-semibold">Configuration required</h1>
      <p className="mt-2 text-sm text-fg-muted">
        The app is missing or has invalid settings: <code>{missing}</code>. Copy{' '}
        <code>apps/web/.env.example</code> to <code>apps/web/.env</code>, fill in the values and
        restart the dev server.
      </p>
    </main>
  );
}

const root = document.getElementById('root');
if (!root) throw new Error('Root element missing');

createRoot(root).render(
  <StrictMode>
    <ThemeSync />
    {envError ? (
      <SetupRequired missing={envError} />
    ) : (
      <QueryClientProvider client={queryClient}>
        <TooltipProvider>
          <AuthProvider>
            <RouterProvider router={router} />
          </AuthProvider>
        </TooltipProvider>
        <Toaster richColors closeButton position="top-center" />
      </QueryClientProvider>
    )}
  </StrictMode>,
);

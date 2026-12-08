import { Lock } from 'lucide-react';
import { Link, Outlet } from 'react-router';
import { EmptyState } from '@/components/ui/misc';
import { useArea, useWorkspace, type WorkspaceArea } from './hooks';

/**
 * Route guard for workspace pages that only some roles may open. This hides the
 * page; the API and database still enforce every permission on their own.
 */
export function AreaGuard({ area }: { area: WorkspaceArea }) {
  const ws = useWorkspace();
  const allowed = useArea(area);
  if (allowed) return <Outlet />;
  return (
    <div className="flex min-h-full items-center justify-center p-6">
      <EmptyState
        icon={<Lock />}
        title="You don't have access to this page"
        action={
          <Link className="text-brand-600 hover:underline" to={`/w/${ws.slug}`}>
            Back to home
          </Link>
        }
      >
        Ask the workspace owner or an admin if you need it.
      </EmptyState>
    </div>
  );
}

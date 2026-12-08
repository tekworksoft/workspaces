import { DEFAULT_PLANS, type Entitlements } from '@taskforge/shared';
import { Sparkles } from 'lucide-react';
import { useMatch, useNavigate } from 'react-router';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { LIMIT_MESSAGES } from '@/lib/labels';
import { formatBytes, formatLimit, formatPrice, usePlans } from '@/lib/plans';
import { useUpgrade } from '@/lib/upgrade';
import { areaAllowed, useWorkspaces } from '../workspaces/hooks';

const LIMIT_KEYS: Readonly<Record<string, keyof Entitlements>> = {
  SEAT_LIMIT_REACHED: 'maxMembers',
  PROJECT_LIMIT_REACHED: 'maxProjects',
  ACTIVE_TASK_LIMIT_REACHED: 'maxActiveTasks',
  'QUOTA_EXCEEDED:ai_request': 'aiRequestsPerMonth',
  'QUOTA_EXCEEDED:ai_document_analysis': 'aiDocumentAnalysesPerMonth',
  'QUOTA_EXCEEDED:import': 'importsPerMonth',
  'QUOTA_EXCEEDED:export': 'exportsPerMonth',
  STORAGE_LIMIT_REACHED: 'storageBytes',
  IMPORT_TOO_LARGE: 'recordsPerImport',
};

/**
 * Opens in place whenever the API reports a plan limit, so the user keeps
 * their context (no redirect). Nothing is lost: the action simply did not run.
 */
export function UpgradeDialog() {
  const reason = useUpgrade((s) => s.reason);
  const close = useUpgrade((s) => s.close);
  // Mounted at the root, so read the workspace from the URL rather than route params.
  const slug = useMatch('/w/:slug/*')?.params.slug;
  const navigate = useNavigate();
  const plans = usePlans();
  const workspaces = useWorkspaces();
  if (!reason) return null;
  const ws = workspaces.data?.find((w) => w.slug === slug);
  const canManage = ws ? areaAllowed(ws.permissions, 'billing') : false;
  const message = LIMIT_MESSAGES[reason.code] ?? {
    title: 'Plan limit reached',
    noun: 'of this resource',
  };
  const key = LIMIT_KEYS[reason.code];
  const bytes = key === 'storageBytes';
  const fmt = (v: number | null) => (bytes ? formatBytes(v) : formatLimit(v));
  const options = (plans.data ?? Object.values(DEFAULT_PLANS)).filter(
    (p) => p.monthlyPriceUsdCents !== 0,
  );

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) close();
      }}
      title={message.title}
      description={
        reason.limit === null
          ? `Your current plan does not include more ${message.noun}.`
          : bytes
            ? `Your plan includes ${formatBytes(reason.limit)} of file storage${
                reason.used === null ? '' : ` and ${formatBytes(reason.used)} is in use`
              }. Remove files or upgrade to continue.`
            : `Your plan includes ${reason.limit.toLocaleString()} ${message.noun}${
                reason.used === null ? '' : ` and ${reason.used.toLocaleString()} are in use`
              }. Upgrade to continue — nothing you entered has been lost.`
      }
      footer={
        <>
          <Button variant="secondary" onClick={close}>
            Not now
          </Button>
          {slug && canManage ? (
            <Button
              onClick={() => {
                close();
                void navigate(`/w/${slug}/billing`);
              }}
            >
              <Sparkles aria-hidden /> Compare plans
            </Button>
          ) : null}
        </>
      }
    >
      {slug && !canManage ? (
        <p className="mb-3 rounded-lg bg-surface-muted p-3 text-sm">
          Only the workspace owner or an admin can change the plan. Ask them to upgrade, or to free
          up space.
        </p>
      ) : null}
      {key ? (
        <ul className="grid gap-2 sm:grid-cols-3">
          {options.map((p) => (
            <li key={p.code} className="rounded-lg border border-border p-3 text-sm">
              <div className="font-semibold">{p.name}</div>
              <div className="text-xs text-fg-muted">
                {formatPrice(p.monthlyPriceUsdCents)}
                {p.monthlyPriceUsdCents === null ? '' : ' / workspace / month'}
              </div>
              <div className="mt-2 font-medium">{fmt(p.entitlements[key] as number | null)}</div>
              <div className="text-xs text-fg-muted">{message.noun}</div>
            </li>
          ))}
        </ul>
      ) : null}
    </Dialog>
  );
}

import { createBrowserRouter, Outlet } from 'react-router';
import { PageLoader } from '@/components/ui/spinner';
import { useAuth } from '@/features/auth/auth-context';
import { ConfirmHost } from '@/components/confirm-dialog';
import { UpgradeDialog } from '@/features/billing/upgrade-dialog';
import { AreaGuard } from '@/features/workspaces/area-guard';
import { LandingPage } from '@/features/landing/landing-page';
import {
  AuthCallbackPage,
  ForgotPasswordPage,
  RequireAuth,
  ResetPasswordPage,
  SignInPage,
  SignUpPage,
} from '@/features/auth/auth-pages';
import { ProjectsPage } from '@/features/projects/projects-page';
import { HomePage } from '@/features/shell/home-page';
import { WorkspaceLayout } from '@/features/shell/workspace-layout';
import {
  AcceptInvitationPage,
  CreateWorkspacePage,
  NotFoundPage,
  WorkspaceListPage,
} from '@/features/workspaces/workspace-pages';

/** Visitors see the landing page; signed-in users go straight to their workspaces. */
function HomeGate() {
  const { session, loading } = useAuth();
  if (loading) return <PageLoader />;
  return session ? <WorkspaceListPage /> : <LandingPage />;
}

function RootLayout() {
  return (
    <>
      <Outlet />
      <UpgradeDialog />
      <ConfirmHost />
    </>
  );
}

export const router = createBrowserRouter([
  {
    element: <RootLayout />,
    children: [
      { path: '/', element: <HomeGate /> },
      { path: '/sign-in', element: <SignInPage /> },
      { path: '/sign-up', element: <SignUpPage /> },
      { path: '/forgot-password', element: <ForgotPasswordPage /> },
      {
        path: '/reset-password',
        element: (
          <RequireAuth>
            <ResetPasswordPage />
          </RequireAuth>
        ),
      },
      { path: '/auth/callback', element: <AuthCallbackPage /> },
      {
        path: '/pricing',
        lazy: () =>
          import('@/features/billing/pricing-page').then((m) => ({ Component: m.PricingPage })),
      },
      {
        element: (
          <RequireAuth>
            <Outlet />
          </RequireAuth>
        ),
        children: [
          { path: '/new', element: <CreateWorkspacePage /> },
          { path: '/invite/:token', element: <AcceptInvitationPage /> },
          {
            path: '/admin',
            lazy: () =>
              import('@/features/admin/admin-layout').then((m) => ({ Component: m.AdminLayout })),
            children: [
              {
                index: true,
                lazy: () =>
                  import('@/features/admin/admin-pages').then((m) => ({
                    Component: m.AdminOverviewPage,
                  })),
              },
              {
                path: 'workspaces',
                lazy: () =>
                  import('@/features/admin/admin-tables').then((m) => ({
                    Component: m.AdminWorkspacesPage,
                  })),
              },
              {
                path: 'workspaces/:workspaceId',
                lazy: () =>
                  import('@/features/admin/admin-pages').then((m) => ({
                    Component: m.AdminWorkspacePage,
                  })),
              },
              {
                path: 'users',
                lazy: () =>
                  import('@/features/admin/admin-tables').then((m) => ({
                    Component: m.AdminUsersPage,
                  })),
              },
              {
                path: 'storage',
                lazy: () =>
                  import('@/features/admin/admin-tables').then((m) => ({
                    Component: m.AdminStoragePage,
                  })),
              },
              {
                path: 'audit',
                lazy: () =>
                  import('@/features/admin/admin-tables').then((m) => ({
                    Component: m.AdminAuditPage,
                  })),
              },
              {
                path: 'plans',
                lazy: () =>
                  import('@/features/admin/admin-plans').then((m) => ({
                    Component: m.AdminPlansPage,
                  })),
              },
              {
                path: 'payments',
                lazy: () =>
                  import('@/features/admin/admin-billing').then((m) => ({
                    Component: m.AdminPaymentsPage,
                  })),
              },
              {
                path: 'billing',
                lazy: () =>
                  import('@/features/admin/admin-billing').then((m) => ({
                    Component: m.AdminBillingSettingsPage,
                  })),
              },
              {
                path: 'ai',
                lazy: () =>
                  import('@/features/admin/admin-config-pages').then((m) => ({
                    Component: m.AdminAiPage,
                  })),
              },
            ],
          },
          {
            path: '/w/:slug',
            element: <WorkspaceLayout />,
            children: [
              { index: true, element: <HomePage /> },
              { path: 'projects', element: <ProjectsPage /> },
              {
                element: <AreaGuard area="dashboard" />,
                children: [
                  {
                    path: 'dashboard',
                    lazy: () =>
                      import('@/features/dashboard/dashboard-page').then((m) => ({
                        Component: m.DashboardPage,
                      })),
                  },
                ],
              },
              {
                path: 'projects/:projectId',
                lazy: () =>
                  import('@/features/projects/project-page').then((m) => ({
                    Component: m.ProjectPage,
                  })),
              },
              {
                path: 'tasks/:taskId',
                lazy: () =>
                  import('@/features/tasks/task-detail-page').then((m) => ({
                    Component: m.TaskDetailPage,
                  })),
              },
              {
                element: <AreaGuard area="members" />,
                children: [
                  {
                    path: 'members',
                    lazy: () =>
                      import('@/features/members/members-page').then((m) => ({
                        Component: m.MembersPage,
                      })),
                  },
                ],
              },
              {
                element: <AreaGuard area="billing" />,
                children: [
                  {
                    path: 'billing',
                    lazy: () =>
                      import('@/features/billing/billing-page').then((m) => ({
                        Component: m.BillingPage,
                      })),
                  },
                ],
              },
              { path: '*', element: <NotFoundPage /> },
            ],
          },
        ],
      },
      { path: '*', element: <NotFoundPage /> },
    ],
  },
]);

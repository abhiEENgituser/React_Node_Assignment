import React, { Suspense, lazy, useEffect } from 'react';
import { Route, Routes, useNavigate } from 'react-router-dom';
import { useAppDispatch } from './app/hooks';
import { useAuth } from './hooks/useAuth';
import { getToken } from './utils/tokenHelper';
import {
  clearCredentials,
  setCredentials,
  setRestoring,
} from './features/auth/authSlice';
import { useLazyGetMeQuery, useLogoutMutation } from './features/auth/authApi';
import { baseApi } from './services/baseApi';
import { AppShell } from './components/organisms/AppShell';
import { ProtectedRoute } from './components/organisms/ProtectedRoute';
import { RoleRoute } from './components/organisms/RoleRoute';
import { Spinner } from './components/atoms/Spinner';

const HealthPage = lazy(() =>
  import('./pages/HealthPage').then((m) => ({ default: m.HealthPage }))
);
const LoginPage = lazy(() =>
  import('./pages/LoginPage').then((m) => ({ default: m.LoginPage }))
);
const RegisterPage = lazy(() =>
  import('./pages/RegisterPage').then((m) => ({ default: m.RegisterPage }))
);
const DashboardPage = lazy(() =>
  import('./pages/DashboardPage').then((m) => ({ default: m.DashboardPage }))
);
const RoleWorkspacePage = lazy(() =>
  import('./pages/RoleWorkspacePage').then((m) => ({ default: m.RoleWorkspacePage }))
);
const UnauthorizedPage = lazy(() =>
  import('./pages/UnauthorizedPage').then((m) => ({ default: m.UnauthorizedPage }))
);
const WorkflowsPage = lazy(() =>
  import('./pages/WorkflowsPage').then((m) => ({ default: m.WorkflowsPage }))
);
const UsersPage = lazy(() =>
  import('./pages/UsersPage').then((m) => ({ default: m.UsersPage }))
);
const RequestsPage = lazy(() =>
  import('./pages/RequestsPage').then((m) => ({ default: m.RequestsPage }))
);
const InboxPage = lazy(() =>
  import('./pages/InboxPage').then((m) => ({ default: m.InboxPage }))
);
const RequestDetailPage = lazy(() =>
  import('./pages/RequestDetailPage').then((m) => ({ default: m.RequestDetailPage }))
);
const DelegationsPage = lazy(() =>
  import('./pages/DelegationsPage').then((m) => ({ default: m.DelegationsPage }))
);
const AuditExplorerPage = lazy(() =>
  import('./pages/AuditExplorerPage').then((m) => ({ default: m.AuditExplorerPage }))
);
const NotFoundPage = lazy(() =>
  import('./pages/NotFoundPage').then((m) => ({ default: m.NotFoundPage }))
);

export const App: React.FC = () => {
  const { user } = useAuth();
  const dispatch = useAppDispatch();
  const navigate = useNavigate();

  const [triggerGetMe] = useLazyGetMeQuery();
  const [logoutMutation] = useLogoutMutation();

  useEffect(() => {
    const token = getToken();
    if (!token) {
      dispatch(setRestoring(false));
      return;
    }

    let cancelled = false;
    dispatch(setRestoring(true));
    const req = triggerGetMe();
    req
      .unwrap()
      .then((me) => {
        if (!cancelled) {
          dispatch(setCredentials({ user: me }));
        }
      })
      .catch(() => {
        if (!cancelled) {
          dispatch(clearCredentials());
        }
      });

    return () => {
      cancelled = true;
      req.abort();
    };
  }, [dispatch, triggerGetMe]);

  async function handleLogout() {
    try {
      await logoutMutation().unwrap();
    } catch {
      // Clear local session regardless
    }
    dispatch(clearCredentials());
    dispatch(baseApi.util.resetApiState());
    navigate('/login');
  }

  return (
    <AppShell user={user} onLogout={handleLogout}>
      <Suspense fallback={<Spinner />}>
        <Routes>
          <Route
            path="/"
            element={
              <ProtectedRoute>
                <DashboardPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/manager"
            element={
              <ProtectedRoute>
                <RoleRoute allowedRoles={['Manager']}>
                  <RoleWorkspacePage
                    title="Manager Workspace"
                    description="Review team requests and approvals."
                  />
                </RoleRoute>
              </ProtectedRoute>
            }
          />
          <Route
            path="/hr"
            element={
              <ProtectedRoute>
                <RoleRoute allowedRoles={['HR']}>
                  <RoleWorkspacePage
                    title="HR Workspace"
                    description="Oversee employee requests, leave balances, and audit logs."
                  />
                </RoleRoute>
              </ProtectedRoute>
            }
          />
          <Route
            path="/admin"
            element={
              <ProtectedRoute>
                <RoleRoute allowedRoles={['Admin']}>
                  <RoleWorkspacePage
                    title="Admin Workspace"
                    description="Configure approval workflows, roles, and system settings."
                  />
                </RoleRoute>
              </ProtectedRoute>
            }
          />
          <Route
            path="/requests"
            element={
              <ProtectedRoute>
                <RoleRoute allowedRoles={['Employee', 'Manager', 'HR']}>
                  <RequestsPage />
                </RoleRoute>
              </ProtectedRoute>
            }
          />
          <Route
            path="/requests/:id"
            element={
              <ProtectedRoute>
                <RequestDetailPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/inbox"
            element={
              <ProtectedRoute>
                <RoleRoute allowedRoles={['Manager', 'HR']}>
                  <InboxPage />
                </RoleRoute>
              </ProtectedRoute>
            }
          />
          <Route
            path="/delegations"
            element={
              <ProtectedRoute>
                <RoleRoute allowedRoles={['Manager', 'HR']}>
                  <DelegationsPage />
                </RoleRoute>
              </ProtectedRoute>
            }
          />
          <Route
            path="/audit"
            element={
              <ProtectedRoute>
                <RoleRoute allowedRoles={['HR', 'Admin']}>
                  <AuditExplorerPage />
                </RoleRoute>
              </ProtectedRoute>
            }
          />
          <Route
            path="/workflows"
            element={
              <ProtectedRoute>
                <RoleRoute allowedRoles={['Admin']}>
                  <WorkflowsPage />
                </RoleRoute>
              </ProtectedRoute>
            }
          />
          <Route
            path="/users"
            element={
              <ProtectedRoute>
                <RoleRoute allowedRoles={['Admin']}>
                  <UsersPage />
                </RoleRoute>
              </ProtectedRoute>
            }
          />
          <Route path="/health" element={<HealthPage />} />
          <Route path="/login" element={<LoginPage />} />
          <Route path="/register" element={<RegisterPage />} />
          <Route path="/unauthorized" element={<UnauthorizedPage />} />
          <Route path="*" element={<NotFoundPage />} />
        </Routes>
      </Suspense>
    </AppShell>
  );
};

export default App;

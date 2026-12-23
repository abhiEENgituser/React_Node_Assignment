import { render, screen, fireEvent, act } from '@testing-library/react';
import { Provider } from 'react-redux';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { configureStore } from '@reduxjs/toolkit';
import { baseApi } from '../services/baseApi';
import authReducer, { setCredentials } from '../features/auth/authSlice';
import uiReducer, { showToast } from '../features/ui/uiSlice';
import { AppShell } from '../components/organisms/AppShell';
import { ProtectedRoute } from '../components/organisms/ProtectedRoute';
import { RoleRoute } from '../components/organisms/RoleRoute';
import { DashboardPage } from '../pages/DashboardPage';
import { UnauthorizedPage } from '../pages/UnauthorizedPage';
import { RoleWorkspacePage } from '../pages/RoleWorkspacePage';

jest.mock('../features/dashboard/dashboardApi', () => ({
  useGetDashboardQuery: () => ({
    isLoading: false,
    data: { role: 'Employee', leaveBalance: { total: 20, pending: 0, available: 20 }, countsByStatus: {}, recentRequests: [] },
  }),
}));

describe('AppShell, Toast, ProtectedRoute & RoleRoute', () => {
  beforeEach(() => {
    sessionStorage.clear();
  });

  it('renders role-based NavBar links and auto-dismisses toast messages', () => {
    jest.useFakeTimers();
    const store = configureStore({
      reducer: { [baseApi.reducerPath]: baseApi.reducer, auth: authReducer, ui: uiReducer },
      middleware: (gdm) => gdm().concat(baseApi.middleware),
    });
    store.dispatch(showToast({ type: 'error', message: 'Unauthorized (401)' }));

    const adminUser = {
      id: '1',
      name: 'Ada',
      email: 'ada@example.com',
      role: 'Admin' as const,
      managerId: null,
      isActive: true,
      createdAt: '',
    };

    render(
      <Provider store={store}>
        <MemoryRouter>
          <AppShell user={adminUser} onLogout={jest.fn()}>
            <div>Content</div>
          </AppShell>
        </MemoryRouter>
      </Provider>
    );

    expect(screen.getByText('ApproveIt')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Admin' })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Manager' })).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'My Requests' })).not.toBeInTheDocument();
    expect(screen.getByText('Unauthorized (401)')).toBeInTheDocument();

    const themeBtn = screen.getByRole('button', { name: 'Switch to dark mode' });
    fireEvent.click(themeBtn);
    expect(document.documentElement.getAttribute('data-theme')).toBe('dark');
    expect(localStorage.getItem('approveit_theme')).toBe('dark');
    fireEvent.click(screen.getByRole('button', { name: 'Switch to light mode' }));
    expect(document.documentElement.getAttribute('data-theme')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Toggle navigation' }));
    expect(screen.getByRole('button', { name: 'Toggle navigation' })).toHaveAttribute(
      'aria-expanded',
      'true'
    );

    act(() => {
      jest.advanceTimersByTime(5000);
    });
    expect(screen.queryByText('Unauthorized (401)')).not.toBeInTheDocument();
    jest.useRealTimers();
  });

  it('redirects unauthenticated user to /login', () => {
    const store = configureStore({
      reducer: { auth: authReducer, ui: uiReducer },
    });

    render(
      <Provider store={store}>
        <MemoryRouter initialEntries={['/']}>
          <Routes>
            <Route path="/login" element={<div>Login Screen</div>} />
            <Route
              path="/"
              element={
                <ProtectedRoute>
                  <DashboardPage />
                </ProtectedRoute>
              }
            />
          </Routes>
        </MemoryRouter>
      </Provider>
    );

    expect(screen.getByText('Login Screen')).toBeInTheDocument();
  });

  it('redirects Employee opening Admin page to /unauthorized', () => {
    const store = configureStore({
      reducer: { auth: authReducer, ui: uiReducer },
    });

    store.dispatch(
      setCredentials({
        token: 'tok',
        user: {
          id: '1',
          name: 'Alice',
          email: 'alice@example.com',
          role: 'Employee',
          managerId: null,
          isActive: true,
          createdAt: '',
        },
      })
    );

    render(
      <Provider store={store}>
        <MemoryRouter initialEntries={['/admin']}>
          <Routes>
            <Route path="/unauthorized" element={<UnauthorizedPage />} />
            <Route
              path="/admin"
              element={
                <ProtectedRoute>
                  <RoleRoute allowedRoles={['Admin']}>
                    <RoleWorkspacePage title="Admin Workspace" description="Admin only" />
                  </RoleRoute>
                </ProtectedRoute>
              }
            />
          </Routes>
        </MemoryRouter>
      </Provider>
    );

    expect(screen.getByText('403 — Unauthorized')).toBeInTheDocument();
  });

  it('renders RoleWorkspacePage when user role is permitted', () => {
    const store = configureStore({
      reducer: { auth: authReducer, ui: uiReducer },
    });

    store.dispatch(
      setCredentials({
        token: 'tok',
        user: {
          id: '1',
          name: 'Ada',
          email: 'ada@example.com',
          role: 'Admin',
          managerId: null,
          isActive: true,
          createdAt: '',
        },
      })
    );

    render(
      <Provider store={store}>
        <MemoryRouter initialEntries={['/admin']}>
          <Routes>
            <Route
              path="/admin"
              element={
                <ProtectedRoute>
                  <RoleRoute allowedRoles={['Admin']}>
                    <RoleWorkspacePage title="Admin Workspace" description="Admin only" />
                  </RoleRoute>
                </ProtectedRoute>
              }
            />
          </Routes>
        </MemoryRouter>
      </Provider>
    );

    expect(screen.getByText('Admin Workspace')).toBeInTheDocument();
  });
});

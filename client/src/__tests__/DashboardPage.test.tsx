import { render, screen } from '@testing-library/react';
import { Provider } from 'react-redux';
import { MemoryRouter } from 'react-router-dom';
import { configureStore } from '@reduxjs/toolkit';
import authReducer, { setCredentials } from '../features/auth/authSlice';
import { DashboardPage } from '../pages/DashboardPage';
import { useGetDashboardQuery } from '../features/dashboard/dashboardApi';

jest.mock('../features/dashboard/dashboardApi', () => ({
  useGetDashboardQuery: jest.fn(),
}));

describe('DashboardPage', () => {
  it('renders Employee dashboard with live counts and leave balance', () => {
    (useGetDashboardQuery as jest.Mock).mockReturnValue({
      isLoading: false,
      data: {
        role: 'Employee',
        leaveBalance: { total: 20, pending: 4, available: 16 },
        countsByStatus: { Pending: 2, Approved: 5 },
        recentRequests: [
          {
            id: 'r1',
            requestNumber: 2041,
            ownerName: 'Alex Smith',
            type: 'Leave',
            status: 'Pending',
            days: 4,
            reason: 'Family trip',
          },
        ],
      },
    });

    const store = configureStore({ reducer: { auth: authReducer } });
    store.dispatch(
      setCredentials({
        user: {
          id: 'u1',
          name: 'Alex Smith',
          email: 'alex@example.com',
          role: 'Employee',
          managerId: 'm1',
          leaveBalance: 20,
          isActive: true,
          createdAt: '',
        },
      })
    );

    render(
      <Provider store={store}>
        <MemoryRouter>
          <DashboardPage />
        </MemoryRouter>
      </Provider>
    );

    expect(screen.getByText('Pending Requests')).toBeInTheDocument();
    expect(screen.getByText('16 days')).toBeInTheDocument();
    expect(screen.getByText('#2041')).toBeInTheDocument();
  });

  it('renders Manager dashboard with pending approvals', () => {
    (useGetDashboardQuery as jest.Mock).mockReturnValue({
      isLoading: false,
      data: {
        role: 'Manager',
        leaveBalance: { total: 20, pending: 0, available: 20 },
        pendingApprovalsCount: 4,
        teamSize: 6,
        recentRequests: [],
      },
    });

    const store = configureStore({ reducer: { auth: authReducer } });
    store.dispatch(
      setCredentials({
        user: {
          id: 'm1',
          name: 'Priya Nair',
          email: 'priya@example.com',
          role: 'Manager',
          managerId: null,
          leaveBalance: 20,
          isActive: true,
          createdAt: '',
        },
      })
    );

    render(
      <Provider store={store}>
        <MemoryRouter>
          <DashboardPage />
        </MemoryRouter>
      </Provider>
    );

    expect(screen.getByText('Pending Approvals')).toBeInTheDocument();
    expect(screen.getByText('4')).toBeInTheDocument();
    expect(screen.getByText('Recent Team Requests')).toBeInTheDocument();
  });

  it('renders Admin/HR dashboard with org-wide totals', () => {
    (useGetDashboardQuery as jest.Mock).mockReturnValue({
      isLoading: false,
      data: {
        role: 'Admin',
        leaveBalance: { total: 20, pending: 0, available: 20 },
        totalRequests: 48,
        activeUsersCount: 25,
        countsByStatus: { Pending: 5 },
        recentRequests: [],
      },
    });

    const store = configureStore({ reducer: { auth: authReducer } });
    store.dispatch(
      setCredentials({
        user: {
          id: 'a1',
          name: 'Ada Admin',
          email: 'ada@example.com',
          role: 'Admin',
          managerId: null,
          leaveBalance: 20,
          isActive: true,
          createdAt: '',
        },
      })
    );

    render(
      <Provider store={store}>
        <MemoryRouter>
          <DashboardPage />
        </MemoryRouter>
      </Provider>
    );

    expect(screen.getByText('Total Requests')).toBeInTheDocument();
    expect(screen.getByText('48')).toBeInTheDocument();
    expect(screen.getByText('25')).toBeInTheDocument();
    expect(screen.queryByText('+ New request')).not.toBeInTheDocument();
    expect(screen.queryByText('My Requests')).not.toBeInTheDocument();
  });
});

import React from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth';
import { useGetDashboardQuery } from '../features/dashboard/dashboardApi';
import { StatCard } from '../components/molecules/StatCard';
import { QuickActionCard } from '../components/molecules/QuickActionCard';
import { LeaveBalanceCard } from '../components/molecules/LeaveBalanceCard';
import { RecentRequestsList } from '../components/organisms/RecentRequestsList';
import { Button } from '../components/atoms/Button';
import { SkeletonLoader } from '../components/atoms/SkeletonLoader';
import { ErrorState } from '../components/molecules/ErrorState';

export const DashboardPage: React.FC = () => {
  const { user } = useAuth();
  const { data, isLoading, isError, refetch } = useGetDashboardQuery();

  if (!user) return null;
  if (isLoading) return <SkeletonLoader rows={4} />;
  if (isError) return <ErrorState message="Failed to load dashboard." onRetry={refetch} />;

  const firstName = user.name.split(' ')[0];
  const counts = data?.countsByStatus || {};

  return (
    <section className="stack">
      <div className="page-header">
        <div>
          <div className="breadcrumb">ApproveIt / Dashboard</div>
          <h1 className="page-title">Welcome, {user.name}</h1>
          <p className="page-meta">
            Good day, {firstName} • Role: {user.role} • Leave Balance:{' '}
            {data?.leaveBalance.available ?? 0} days available
          </p>
        </div>
        {user.role !== 'Admin' && (
          <Link to="/requests">
            <Button type="button">+ New request</Button>
          </Link>
        )}
      </div>

      {user.role === 'Employee' && (
        <div className="grid-3">
          <StatCard
            label="Pending Requests"
            value={counts.Pending || 0}
            subtitle="Active requests in progress"
          />
          {data?.leaveBalance && <LeaveBalanceCard balance={data.leaveBalance} />}
          <StatCard
            label="Approved Requests"
            value={counts.Approved || 0}
            subtitle="Completed approvals"
          />
        </div>
      )}

      {user.role === 'Manager' && (
        <div className="grid-3">
          <StatCard
            label="Pending Approvals"
            value={data?.pendingApprovalsCount ?? 0}
            subtitle="Waiting in your inbox"
          />
          <StatCard
            label="Direct Reports"
            value={data?.teamSize ?? 0}
            subtitle="Team members"
          />
          {data?.leaveBalance && <LeaveBalanceCard balance={data.leaveBalance} />}
        </div>
      )}

      {(user.role === 'HR' || user.role === 'Admin') && (
        <div className="grid-3">
          <StatCard
            label="Total Requests"
            value={data?.totalRequests ?? 0}
            subtitle="Across the organisation"
          />
          <StatCard
            label="Pending Requests"
            value={counts.Pending || 0}
            subtitle="Currently in progress"
          />
          <StatCard
            label="Active Users"
            value={data?.activeUsersCount ?? 0}
            subtitle="Registered accounts"
          />
        </div>
      )}

      <div className="grid-3">
        {user.role !== 'Admin' && (
          <QuickActionCard
            title="My Requests"
            description="Raise a Leave, WFH, or Expense request."
            to="/requests"
            ctaLabel="Open Requests"
          />
        )}
        {['Manager', 'HR', 'Admin'].includes(user.role) && (
          <QuickActionCard
            title="Approval Inbox"
            description="Review pending requests waiting for your action."
            to="/inbox"
            ctaLabel="Open Inbox"
          />
        )}
        {['HR', 'Admin'].includes(user.role) && (
          <QuickActionCard
            title="Audit Explorer"
            description="Inspect all organisation requests and audit logs."
            to="/audit"
            ctaLabel="Open Audit"
          />
        )}
        {user.role === 'Admin' && (
          <QuickActionCard
            title="Workflows & Users"
            description="Configure approval chains and manage roles."
            to="/workflows"
            ctaLabel="Manage Workflows"
          />
        )}
      </div>

      <RecentRequestsList
        title={user.role === 'Manager' ? 'Recent Team Requests' : 'Recent Requests'}
        requests={data?.recentRequests || []}
      />
    </section>
  );
};

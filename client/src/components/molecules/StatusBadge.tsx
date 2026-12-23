import React from 'react';
import { RequestStatus } from '../../types/request.types';

const STATUS_CLASS: Record<RequestStatus, string> = {
  Pending: 'pending',
  Approved: 'approved',
  Rejected: 'rejected',
  'Sent Back': 'sent-back',
  Withdrawn: 'withdrawn',
  Cancelled: 'cancelled',
};

export const StatusBadge: React.FC<{ status: RequestStatus }> = ({ status }) => {
  const key = STATUS_CLASS[status] || 'withdrawn';
  return (
    <span className={`badge status-badge status-${key}`}>
      <span className="status-dot" aria-hidden="true" />
      {status}
    </span>
  );
};

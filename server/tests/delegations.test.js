const request = require('supertest');
const jwt = require('jsonwebtoken');
const app = require('../src/app');
const { Delegation } = require('../src/models/delegation.model');
const { User } = require('../src/models/user.model');
const { Request } = require('../src/models/request.model');
const { AuditEntry } = require('../src/models/auditEntry.model');
const { Notification } = require('../src/models/notification.model');
const { processEscalations } = require('../src/services/escalation.service');
const env = require('../src/config/env');

jest.mock('../src/models/delegation.model', () => ({
  Delegation: {
    find: jest.fn(),
    findOne: jest.fn(),
    findById: jest.fn(),
    create: jest.fn(),
    countDocuments: jest.fn(),
  },
}));

jest.mock('../src/models/user.model', () => ({
  ROLES: ['Employee', 'Manager', 'HR', 'Admin'],
  User: {
    findById: jest.fn(),
    findOne: jest.fn(),
    find: jest.fn(),
  },
}));

jest.mock('../src/models/request.model', () => ({
  REQUEST_STATUSES: ['Pending', 'Sent Back', 'Approved', 'Rejected', 'Withdrawn', 'Cancelled'],
  LEAVE_TYPES: ['Casual', 'Annual', 'Sick'],
  Request: {
    find: jest.fn(),
    findOneAndUpdate: jest.fn(),
  },
}));

jest.mock('../src/models/auditEntry.model', () => ({
  AuditEntry: { create: jest.fn() },
}));

jest.mock('../src/models/notification.model', () => ({
  Notification: { create: jest.fn() },
}));

describe('Delegations & Auto-Escalation', () => {
  const mgrId = '507f1f77bcf86cd799439099';
  const delId = '507f1f77bcf86cd799439088';
  const mgrToken = jwt.sign({ sub: mgrId, role: 'Manager' }, env.jwtSecret);

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('rejects self-delegation and circular delegation', async () => {
    const selfRes = await request(app)
      .post('/api/v1/delegations')
      .set('Authorization', `Bearer ${mgrToken}`)
      .send({ delegateId: mgrId, startDate: '2026-12-20', endDate: '2026-12-25' });
    expect(selfRes.status).toBe(400);
    expect(selfRes.body.error.code).toBe('SELF_DELEGATION');

    User.findById
      .mockResolvedValueOnce({ _id: mgrId, role: 'Manager', isActive: true })
      .mockResolvedValueOnce({ _id: delId, role: 'Manager', isActive: true });
    Delegation.find.mockReturnValueOnce({
      select: jest.fn().mockResolvedValue([{ delegateId: mgrId }]),
    });

    const circRes = await request(app)
      .post('/api/v1/delegations')
      .set('Authorization', `Bearer ${mgrToken}`)
      .send({ delegateId: delId, startDate: '2026-12-20', endDate: '2026-12-25' });
    expect(circRes.status).toBe(400);
    expect(circRes.body.error.code).toBe('CIRCULAR_DELEGATION');

    User.findById
      .mockResolvedValueOnce({ _id: mgrId, role: 'Manager', isActive: true })
      .mockResolvedValueOnce({ _id: delId, role: 'Employee', isActive: true });
    const diffRoleRes = await request(app)
      .post('/api/v1/delegations')
      .set('Authorization', `Bearer ${mgrToken}`)
      .send({ delegateId: delId, startDate: '2026-12-20', endDate: '2026-12-25' });
    expect(diffRoleRes.status).toBe(400);
    expect(diffRoleRes.body.error.code).toBe('INVALID_DELEGATE_ROLE');
  });

  it('creates and revokes a delegation', async () => {
    User.findById
      .mockResolvedValueOnce({ _id: mgrId, role: 'Manager', isActive: true })
      .mockResolvedValueOnce({ _id: delId, role: 'Manager', isActive: true });
    Delegation.find.mockReturnValueOnce({ select: jest.fn().mockResolvedValue([]) });
    Delegation.create.mockResolvedValueOnce({ _id: 'd1' });
    Delegation.findById.mockReturnValueOnce({
      populate: jest.fn().mockReturnValue({
        populate: jest.fn().mockResolvedValue({
          _id: 'd1',
          delegatorId: { _id: mgrId, name: 'Priya' },
          delegateId: { _id: delId, name: 'Rohan', email: 'rohan@example.com' },
          startDate: new Date('2026-12-20'),
          endDate: new Date('2026-12-25'),
          isActive: true,
        }),
      }),
    });

    const createRes = await request(app)
      .post('/api/v1/delegations')
      .set('Authorization', `Bearer ${mgrToken}`)
      .send({ delegateId: delId, startDate: '2026-12-20', endDate: '2026-12-25' });
    expect(createRes.status).toBe(201);
    expect(createRes.body.data.delegateName).toBe('Rohan');

    const saveMock = jest.fn().mockResolvedValue({});
    Delegation.findById
      .mockResolvedValueOnce({ _id: 'd1', delegatorId: mgrId, isActive: true, save: saveMock })
      .mockReturnValueOnce({
        populate: jest.fn().mockReturnValue({
          populate: jest.fn().mockResolvedValue({
            _id: 'd1',
            delegatorId: { _id: mgrId, name: 'Priya' },
            delegateId: { _id: delId, name: 'Rohan', email: 'rohan@example.com' },
            isActive: false,
          }),
        }),
      });

    const revRes = await request(app)
      .delete('/api/v1/delegations/d1')
      .set('Authorization', `Bearer ${mgrToken}`);
    expect(revRes.status).toBe(204);
  });

  it('escalates overdue step once to approver manager or HR', async () => {
    const pastTime = new Date(Date.now() - 120 * 60000);
    Request.find.mockResolvedValueOnce([
      {
        _id: 'r5',
        requestNumber: 2045,
        type: 'Leave',
        status: 'Pending',
        currentStepIndex: 0,
        stepStartedAt: pastTime,
        steps: [
          {
            order: 1,
            approverId: mgrId,
            escalationTimeoutMinutes: 60,
            escalated: false,
          },
        ],
      },
    ]);
    User.findById.mockReturnValueOnce({
      select: jest.fn().mockResolvedValue({ _id: mgrId, managerId: 'dir1' }),
    });
    Request.findOneAndUpdate.mockResolvedValueOnce({ _id: 'r5' });
    AuditEntry.create.mockResolvedValueOnce({});
    Notification.create.mockResolvedValueOnce({});

    const count = await processEscalations(new Date());
    expect(count).toBe(1);
    expect(AuditEntry.create).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'Escalated', actorId: 'dir1' })
    );
  });

  it('lists delegations, delegate candidates, and checks active delegation helpers', async () => {
    const chain = {
      populate: jest.fn().mockReturnValue({
        populate: jest.fn().mockReturnValue({
          sort: jest.fn().mockReturnValue({
            skip: jest.fn().mockReturnValue({
              limit: jest.fn().mockResolvedValue([]),
            }),
          }),
        }),
      }),
    };
    Delegation.find.mockReturnValueOnce(chain);
    Delegation.countDocuments.mockResolvedValueOnce(0);

    const listRes = await request(app)
      .get('/api/v1/delegations')
      .set('Authorization', `Bearer ${mgrToken}`);
    expect(listRes.status).toBe(200);

    User.find.mockReturnValueOnce({
      sort: jest.fn().mockResolvedValue([{ _id: delId, name: 'Rohan', email: 'rohan@example.com', role: 'Manager' }]),
    });
    const candRes = await request(app)
      .get('/api/v1/users/delegates')
      .set('Authorization', `Bearer ${mgrToken}`);
    expect(candRes.status).toBe(200);
    expect(candRes.body.data).toHaveLength(1);

    const { getActiveDelegatorIds, isActiveDelegateFor } = require('../src/services/delegation.service');
    Delegation.find.mockReturnValueOnce({ select: jest.fn().mockResolvedValue([{ delegatorId: mgrId }]) });
    expect(await getActiveDelegatorIds(delId)).toEqual([mgrId]);

    Delegation.findOne.mockResolvedValueOnce({ _id: 'd1' });
    expect(await isActiveDelegateFor(delId, mgrId)).toBe(true);
    expect(await isActiveDelegateFor(delId, null)).toBe(false);

    const { findEscalationTarget, startEscalationScheduler } = require('../src/services/escalation.service');
    User.findById.mockReturnValueOnce({ select: jest.fn().mockResolvedValue({ managerId: null }) });
    User.findOne.mockReturnValueOnce({ select: jest.fn().mockResolvedValue({ _id: 'hr1' }) });
    expect(await findEscalationTarget(mgrId)).toBe('hr1');

    Request.find.mockResolvedValueOnce([]);
    const timer = startEscalationScheduler(100000);
    clearInterval(timer);

    Delegation.findById.mockResolvedValueOnce({ _id: 'd2', delegatorId: 'other' });
    const forbRev = await request(app)
      .delete('/api/v1/delegations/d2')
      .set('Authorization', `Bearer ${mgrToken}`);
    expect(forbRev.status).toBe(403);
  });
});

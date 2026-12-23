const { Delegation } = require('../models/delegation.model');
const { User } = require('../models/user.model');
const ApiError = require('../utils/ApiError');

function mapDelegation(doc) {
  return {
    id: String(doc._id),
    delegatorId: doc.delegatorId?._id ? String(doc.delegatorId._id) : String(doc.delegatorId),
    delegatorName: doc.delegatorId?.name || null,
    delegateId: doc.delegateId?._id ? String(doc.delegateId._id) : String(doc.delegateId),
    delegateName: doc.delegateId?.name || null,
    delegateEmail: doc.delegateId?.email || null,
    startDate: doc.startDate,
    endDate: doc.endDate,
    isActive: doc.isActive,
    createdAt: doc.createdAt,
  };
}

async function getActiveDelegatorIds(delegateId, atDate = new Date()) {
  const active = await Delegation.find({
    delegateId,
    isActive: true,
    startDate: { $lte: atDate },
    endDate: { $gte: atDate },
  }).select('delegatorId');

  return active.map((d) => String(d.delegatorId));
}

async function isActiveDelegateFor(delegateId, delegatorId, atDate = new Date()) {
  if (!delegatorId) return false;
  const match = await Delegation.findOne({
    delegatorId,
    delegateId,
    isActive: true,
    startDate: { $lte: atDate },
    endDate: { $gte: atDate },
  });
  return Boolean(match);
}

async function hasCircularDelegation(delegatorId, proposedDelegateId) {
  const visited = new Set([String(delegatorId)]);
  const queue = [String(proposedDelegateId)];

  while (queue.length > 0) {
    const current = queue.shift();
    if (visited.has(current)) return true;
    visited.add(current);

    const nextList = await Delegation.find({
      delegatorId: current,
      isActive: true,
    }).select('delegateId');

    for (const item of nextList) {
      queue.push(String(item.delegateId));
    }
  }
  return false;
}

async function createDelegation(delegatorId, { delegateId, startDate, endDate }) {
  if (String(delegatorId) === String(delegateId)) {
    throw new ApiError(400, 'SELF_DELEGATION', 'You cannot delegate authority to yourself');
  }

  const [delegator, target] = await Promise.all([
    User.findById(delegatorId),
    User.findById(delegateId),
  ]);
  if (!target || !target.isActive) {
    throw new ApiError(404, 'USER_NOT_FOUND', 'Delegate user not found or inactive');
  }
  if (delegator && target.role !== delegator.role) {
    throw new ApiError(
      400,
      'INVALID_DELEGATE_ROLE',
      'You can only delegate authority to a user with the same role'
    );
  }

  const circular = await hasCircularDelegation(delegatorId, delegateId);
  if (circular) {
    throw new ApiError(400, 'CIRCULAR_DELEGATION', 'Circular delegation is not allowed');
  }

  const start = new Date(startDate);
  start.setUTCHours(0, 0, 0, 0);
  const end = new Date(endDate);
  end.setUTCHours(23, 59, 59, 999);

  const created = await Delegation.create({
    delegatorId,
    delegateId,
    startDate: start,
    endDate: end,
    isActive: true,
  });

  const populated = await Delegation.findById(created._id)
    .populate('delegatorId', 'name')
    .populate('delegateId', 'name email');

  return mapDelegation(populated);
}

async function listMyDelegations(userId, { page = 1, limit = 10 }) {
  const filter = { $or: [{ delegatorId: userId }, { delegateId: userId }] };
  const skip = (page - 1) * limit;

  const [items, total] = await Promise.all([
    Delegation.find(filter)
      .populate('delegatorId', 'name')
      .populate('delegateId', 'name email')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit),
    Delegation.countDocuments(filter),
  ]);

  return {
    items: items.map(mapDelegation),
    pagination: { page, limit, total },
  };
}

async function revokeDelegation(id, userId) {
  const doc = await Delegation.findById(id);
  if (!doc) {
    throw new ApiError(404, 'DELEGATION_NOT_FOUND', 'Delegation not found');
  }
  if (String(doc.delegatorId) !== String(userId)) {
    throw new ApiError(403, 'FORBIDDEN', 'Only the delegator can revoke this delegation');
  }

  doc.isActive = false;
  await doc.save();

  const populated = await Delegation.findById(id)
    .populate('delegatorId', 'name')
    .populate('delegateId', 'name email');

  return mapDelegation(populated);
}

module.exports = {
  createDelegation,
  listMyDelegations,
  revokeDelegation,
  getActiveDelegatorIds,
  isActiveDelegateFor,
};

const { User } = require('../models/user.model');
const ApiError = require('../utils/ApiError');

function mapAdminUser(user) {
  return {
    id: String(user._id),
    name: user.name,
    email: user.email,
    role: user.role,
    managerId: user.managerId?._id
      ? String(user.managerId._id)
      : user.managerId
        ? String(user.managerId)
        : null,
    managerName: user.managerId?.name || null,
    leaveBalance: user.leaveBalance ?? 0,
    isActive: user.isActive,
    createdAt: user.createdAt,
  };
}

async function listUsers({
  page = 1,
  limit = 10,
  search,
  sortBy = 'createdAt',
  sortOrder = 'desc',
}) {
  const filter = {};
  if (search) {
    filter.$or = [
      { name: { $regex: search, $options: 'i' } },
      { email: { $regex: search, $options: 'i' } },
    ];
  }

  const allowedSort = ['name', 'email', 'role', 'leaveBalance', 'createdAt'];
  const sortField = allowedSort.includes(sortBy) ? sortBy : 'createdAt';
  const sortDir = sortOrder === 'asc' ? 1 : -1;
  const skip = (page - 1) * limit;

  const [items, total] = await Promise.all([
    User.find(filter)
      .populate('managerId', 'name email')
      .sort({ [sortField]: sortDir })
      .skip(skip)
      .limit(limit),
    User.countDocuments(filter),
  ]);

  return {
    items: items.map(mapAdminUser),
    pagination: { page, limit, total },
  };
}

async function listManagers() {
  const managers = await User.find({ role: 'Manager', isActive: true }).sort({ name: 1 });
  return managers.map((m) => ({
    id: String(m._id),
    name: m.name,
    email: m.email,
  }));
}

async function listDelegateCandidates(excludeUserId, userRole) {
  const filter = { _id: { $ne: excludeUserId }, isActive: true };
  if (userRole) {
    filter.role = userRole;
  }
  const users = await User.find(filter).sort({ name: 1 });
  return users.map((u) => ({
    id: String(u._id),
    name: u.name,
    email: u.email,
    role: u.role,
  }));
}

async function validateReportingLine(userId, proposedManagerId) {
  if (!proposedManagerId) return;

  if (String(userId) === String(proposedManagerId)) {
    throw new ApiError(400, 'INVALID_REPORTING_LINE', 'A user cannot report to themselves');
  }

  let currentId = String(proposedManagerId);
  const visited = new Set([String(userId)]);

  while (currentId) {
    if (visited.has(currentId)) {
      throw new ApiError(
        400,
        'INVALID_REPORTING_LINE',
        'Reporting line cannot form a circular loop'
      );
    }
    visited.add(currentId);
    const manager = await User.findById(currentId).select('managerId');
    if (!manager) {
      throw new ApiError(404, 'MANAGER_NOT_FOUND', 'Reporting manager not found');
    }
    currentId = manager.managerId ? String(manager.managerId) : null;
  }
}

async function updateUser(targetId, { role, managerId, leaveBalance }) {
  const user = await User.findById(targetId);
  if (!user) {
    throw new ApiError(404, 'USER_NOT_FOUND', 'User not found');
  }

  if (managerId !== undefined) {
    await validateReportingLine(targetId, managerId);
    user.managerId = managerId;
  }

  if (role !== undefined) {
    user.role = role;
  }

  if (leaveBalance !== undefined) {
    user.leaveBalance = leaveBalance;
  }

  await user.save();
  const populated = await User.findById(targetId).populate('managerId', 'name email');
  return mapAdminUser(populated);
}

module.exports = {
  listUsers,
  listManagers,
  listDelegateCandidates,
  updateUser,
  validateReportingLine,
  mapAdminUser,
};

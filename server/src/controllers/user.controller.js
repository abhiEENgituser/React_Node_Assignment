const userService = require('../services/user.service');
const { sendSuccess, sendPaginated, parsePagination } = require('../utils/response');

async function listUsers(req, res, next) {
  try {
    const { page, limit, sortBy, sortOrder } = parsePagination(req.query);
    const { items, pagination } = await userService.listUsers({
      page,
      limit,
      search: req.query.search,
      sortBy,
      sortOrder,
    });
    return sendPaginated(res, items, pagination);
  } catch (err) {
    return next(err);
  }
}

async function listManagers(_req, res, next) {
  try {
    const managers = await userService.listManagers();
    return sendSuccess(res, managers);
  } catch (err) {
    return next(err);
  }
}

async function listDelegates(req, res, next) {
  try {
    const users = await userService.listDelegateCandidates(req.user.id, req.user.role);
    return sendSuccess(res, users);
  } catch (err) {
    return next(err);
  }
}

async function updateUser(req, res, next) {
  try {
    const user = await userService.updateUser(req.params.id, req.body);
    return sendSuccess(res, user);
  } catch (err) {
    return next(err);
  }
}

module.exports = { listUsers, listManagers, listDelegates, updateUser };

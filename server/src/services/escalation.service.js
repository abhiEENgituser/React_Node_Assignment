const { Request } = require('../models/request.model');
const { User } = require('../models/user.model');
const { AuditEntry } = require('../models/auditEntry.model');
const { Notification } = require('../models/notification.model');

async function findEscalationTarget(currentApproverId) {
  if (currentApproverId) {
    const approver = await User.findById(currentApproverId).select('managerId');
    if (approver?.managerId) {
      return approver.managerId;
    }
  }
  const hrUser = await User.findOne({ role: 'HR', isActive: true }).select('_id');
  return hrUser ? hrUser._id : null;
}

async function processEscalations(now = new Date()) {
  const pendingRequests = await Request.find({ status: 'Pending' });
  let escalatedCount = 0;

  for (const reqDoc of pendingRequests) {
    const idx = reqDoc.currentStepIndex;
    const step = reqDoc.steps[idx];
    if (!step || step.escalated) continue;

    const elapsedMs = now.getTime() - new Date(reqDoc.stepStartedAt).getTime();
    if (elapsedMs < step.escalationTimeoutMinutes * 60000) continue;

    const targetId = await findEscalationTarget(step.approverId);
    if (!targetId) continue;

    const updated = await Request.findOneAndUpdate(
      {
        _id: reqDoc._id,
        status: 'Pending',
        currentStepIndex: idx,
        [`steps.${idx}.escalated`]: false,
      },
      {
        $set: {
          [`steps.${idx}.escalated`]: true,
          [`steps.${idx}.approverId`]: targetId,
          stepStartedAt: now,
        },
        $inc: { version: 1 },
      },
      { new: true }
    );

    if (!updated) continue;

    escalatedCount += 1;

    await AuditEntry.create({
      entityType: 'Request',
      entityId: reqDoc._id,
      action: 'Escalated',
      actorId: targetId,
      comment: `Step ${idx + 1} timed out after ${step.escalationTimeoutMinutes} minutes`,
    });

    await Notification.create({
      userId: targetId,
      title: `Escalated: Request #${reqDoc.requestNumber}`,
      message: `${reqDoc.type} request #${reqDoc.requestNumber} escalated to you due to step timeout.`,
      entityType: 'Request',
      entityId: reqDoc._id,
    });
  }

  return escalatedCount;
}

function startEscalationScheduler(intervalMs = 30000) {
  processEscalations().catch((err) => {
    console.error('Initial escalation check failed:', err.message);
  });
  const timer = setInterval(() => {
    processEscalations().catch((err) => {
      console.error('Escalation check failed:', err.message);
    });
  }, intervalMs);
  if (timer.unref) timer.unref();
  return timer;
}

module.exports = { processEscalations, startEscalationScheduler, findEscalationTarget };

import type { ApprovalDecisionRequest } from '@onboarding/shared';
import type { Repo } from '../repo/types';

export class ActionError extends Error {
  constructor(message: string, public status: number) { super(message); }
}

/**
 * Executes an authorised action. In this prototype execution is simulated (state change +
 * audit record); in production this is the single seam that calls the core-banking system.
 */
export async function executeAction(repo: Repo, args: { caseId: string; runId: string; actionId: string; actor: string }) {
  const action = await repo.getAction(args.actionId);
  if (!action) throw new ActionError('action not found', 404);
  try {
    await repo.setActionStatus(args.actionId, 'executed');
    await repo.audit({ caseId: args.caseId, runId: args.runId, actor: args.actor, eventType: 'action_executed', detail: { actionId: args.actionId, type: action.type } });
  } catch (e) {
    await repo.setActionStatus(args.actionId, 'failed');
    await repo.audit({ caseId: args.caseId, runId: args.runId, actor: args.actor, eventType: 'action_failed', detail: { actionId: args.actionId, error: String(e) } });
    throw e;
  }
}

/** Human decision on a proposed action. Idempotent: a second decision is rejected with 409. */
export async function decideAction(repo: Repo, runId: string, actionId: string, decision: ApprovalDecisionRequest) {
  const action = await repo.getAction(actionId);
  if (!action || action.runId !== runId) throw new ActionError('action not found for this run', 404);
  const detail = await repo.getRunDetail(runId);
  if (!detail) throw new ActionError('run not found', 404);

  const actor = `user:${decision.reviewer}`;
  const claimed = await repo.claimProposedAction(actionId, decision.approve ? 'approved' : 'rejected', actor, decision.note);
  if (!claimed) throw new ActionError(`action already ${action.status}`, 409);

  await repo.audit({
    caseId: detail.run.caseId, runId, actor,
    eventType: decision.approve ? 'action_approved' : 'action_rejected',
    detail: { actionId, type: action.type, note: decision.note ?? null },
  });
  if (decision.approve) {
    await executeAction(repo, { caseId: detail.run.caseId, runId, actionId, actor });
  }
  await repo.updateRun(runId, { status: 'completed', completedAt: new Date() });
}

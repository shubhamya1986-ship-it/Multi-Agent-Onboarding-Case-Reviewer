import type { ActionType, AutonomyMode, Recommendation } from '@onboarding/shared';

export interface Routing {
  actionType: ActionType;
  autoExecute: boolean;
  reason: string;
}

const ACTION_FOR = {
  approve: 'approve_account',
  reject: 'reject_application',
  refer: 'escalate_to_manual_review',
} as const satisfies Record<Recommendation['decision'], ActionType>;

/**
 * Pure function: given a recommendation and the autonomy mode, decide whether the resulting
 * action may run without a human. This is the ONLY place autonomy is granted, which makes
 * widening autonomy a reviewable one-file change (see README: autonomy roadmap).
 */
export function routeRecommendation(rec: Recommendation, mode: AutonomyMode, autoApproveConfidence: number): Routing {
  const actionType = ACTION_FOR[rec.decision];

  if (mode === 'human_approval_required') {
    return { actionType, autoExecute: false, reason: 'Mode requires human approval for every action' };
  }
  // human_review_on_exception: humans only see exceptions.
  if (rec.decision === 'refer') return { actionType, autoExecute: false, reason: 'Exception: agents referred the case' };
  if (rec.degraded) return { actionType, autoExecute: false, reason: 'Exception: review was degraded (agent failure)' };
  if (rec.confidence < autoApproveConfidence) {
    return { actionType, autoExecute: false, reason: `Exception: confidence ${rec.confidence} below threshold ${autoApproveConfidence}` };
  }
  return { actionType, autoExecute: true, reason: `Within autonomy policy (confidence ${rec.confidence} >= ${autoApproveConfidence})` };
}

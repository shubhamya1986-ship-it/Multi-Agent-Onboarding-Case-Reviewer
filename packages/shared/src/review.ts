import { z } from 'zod';
import { SpecialistAgentNameSchema } from './agents';

export const AutonomyModeSchema = z.enum(['human_approval_required', 'human_review_on_exception']);
export const DecisionSchema = z.enum(['approve', 'reject', 'refer']);

/** Per-agent result as seen by the supervisor: success, or a *typed* failure. */
export const AgentOutcomeSchema = z.discriminatedUnion('status', [
  z.object({ status: z.literal('succeeded'), agent: SpecialistAgentNameSchema, attempts: z.number().int() }),
  z.object({ status: z.literal('failed'), agent: SpecialistAgentNameSchema, attempts: z.number().int(), error: z.string() }),
]);

export const RecommendationSchema = z.object({
  decision: DecisionSchema,
  confidence: z.number().min(0).max(1),
  rationale: z.string().min(1),
  keyFactors: z.array(z.object({
    factor: z.string(),
    impact: z.enum(['supports_approval', 'supports_rejection', 'requires_review']),
    sourceAgent: SpecialistAgentNameSchema,
  })),
  degraded: z.boolean(),   // true when produced from incomplete specialist output
});

export const ActionTypeSchema = z.enum(['approve_account', 'reject_application', 'escalate_to_manual_review']);
export const ActionStatusSchema = z.enum(['proposed', 'approved', 'rejected', 'executed', 'failed']);

export const ActionSchema = z.object({
  id: z.string().uuid(),
  type: ActionTypeSchema,
  status: ActionStatusSchema,
  decidedBy: z.string().nullable(),
  decisionNote: z.string().nullable(),
});

export const RunStatusSchema = z.enum(['running', 'awaiting_approval', 'completed', 'failed']);

export const StartReviewRequestSchema = z.object({
  caseId: z.string().uuid(),
  autonomyMode: AutonomyModeSchema,
  /** Demo/test hook: force one specialist to fail so graceful degradation can be shown. Ignored in production. */
  simulateFailure: SpecialistAgentNameSchema.optional(),
});

export const ApprovalDecisionRequestSchema = z.object({
  approve: z.boolean(),
  reviewer: z.string().min(1),
  note: z.string().optional(),
});

export type AutonomyMode = z.infer<typeof AutonomyModeSchema>;
export type Decision = z.infer<typeof DecisionSchema>;
export type Recommendation = z.infer<typeof RecommendationSchema>;
export type AgentOutcome = z.infer<typeof AgentOutcomeSchema>;
export type ActionType = z.infer<typeof ActionTypeSchema>;
export type RunStatus = z.infer<typeof RunStatusSchema>;
export type StartReviewRequest = z.infer<typeof StartReviewRequestSchema>;
export type ApprovalDecisionRequest = z.infer<typeof ApprovalDecisionRequestSchema>;

import { z } from 'zod';
import { ActionStatusSchema, ActionTypeSchema, AutonomyModeSchema, DecisionSchema, RecommendationSchema, RunStatusSchema } from './review';

/** Response shapes for the HTTP API, shared so the frontend parses what the backend sends. */

export const AgentStepDtoSchema = z.object({
  id: z.string(),
  agentName: z.string(),
  attempt: z.number().int(),
  status: z.enum(['running', 'succeeded', 'failed', 'incomplete']),
  input: z.unknown().nullable(),
  output: z.unknown().nullable(),
  error: z.string().nullable(),
  startedAt: z.string(),
  finishedAt: z.string().nullable(),
  durationMs: z.number().nullable(),
});

export const ActionDtoSchema = z.object({
  id: z.string(),
  type: ActionTypeSchema,
  status: ActionStatusSchema,
  payload: z.unknown(),
  decidedBy: z.string().nullable(),
  decisionNote: z.string().nullable(),
  createdAt: z.string(),
  decidedAt: z.string().nullable(),
  executedAt: z.string().nullable(),
});

export const AuditEntryDtoSchema = z.object({
  id: z.number(),
  actor: z.string(),
  eventType: z.string(),
  detail: z.unknown(),
  createdAt: z.string(),
});

export const RunDtoSchema = z.object({
  id: z.string(),
  caseId: z.string(),
  autonomyMode: AutonomyModeSchema,
  status: RunStatusSchema,
  recommendation: DecisionSchema.nullable(),
  confidence: z.number().nullable(),
  rationale: RecommendationSchema.nullable(),
  degraded: z.boolean(),
  startedAt: z.string(),
  completedAt: z.string().nullable(),
});

export const ReviewDetailDtoSchema = z.object({
  run: RunDtoSchema,
  steps: z.array(AgentStepDtoSchema),
  actions: z.array(ActionDtoSchema),
  audit: z.array(AuditEntryDtoSchema),
});

export type AgentStepDto = z.infer<typeof AgentStepDtoSchema>;
export type ActionDto = z.infer<typeof ActionDtoSchema>;
export type AuditEntryDto = z.infer<typeof AuditEntryDtoSchema>;
export type RunDto = z.infer<typeof RunDtoSchema>;
export type ReviewDetailDto = z.infer<typeof ReviewDetailDtoSchema>;

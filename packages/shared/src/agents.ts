import { z } from 'zod';

/**
 * Typed contracts between agents. Each specialist returns the shared envelope
 * (summary/issues/confidence) PLUS a strictly typed `data` payload. The
 * supervisor and recommendation agent consume ONLY these types, never raw LLM text.
 */

export const SeveritySchema = z.enum(['info', 'low', 'medium', 'high', 'critical']);

export const IssueSchema = z.object({
  code: z.string(),                       // stable machine-readable code, e.g. SANCTIONS_HIT
  severity: SeveritySchema,
  message: z.string(),
  evidence: z.string().optional(),        // which field(s) the agent based this on
});

const envelope = {
  summary: z.string().min(1),
  issues: z.array(IssueSchema),
  confidence: z.number().min(0).max(1),
};

export const DocumentCompletenessOutputSchema = z.object({
  agent: z.literal('document_completeness'),
  ...envelope,
  data: z.object({
    missingDocuments: z.array(z.string()),
    expiredDocuments: z.array(z.string()),
    completenessScore: z.number().min(0).max(1),
  }),
});

export const IdentityConsistencyOutputSchema = z.object({
  agent: z.literal('identity_consistency'),
  ...envelope,
  data: z.object({
    nameMatches: z.boolean().nullable(),     // null = cannot be determined (data missing)
    dobMatches: z.boolean().nullable(),
    missingIdentityFields: z.array(z.string()),
    identityExpired: z.boolean().nullable(),
  }),
});

export const RiskIndicatorOutputSchema = z.object({
  agent: z.literal('risk_indicator'),
  ...envelope,
  data: z.object({
    riskLevel: z.enum(['low', 'medium', 'high', 'critical']),
    flags: z.array(z.enum(['sanctions_hit', 'pep_match', 'adverse_media', 'high_risk_jurisdiction', 'income_anomaly'])),
  }),
});

export const SpecialistOutputSchema = z.discriminatedUnion('agent', [
  DocumentCompletenessOutputSchema,
  IdentityConsistencyOutputSchema,
  RiskIndicatorOutputSchema,
]);

export const SpecialistAgentNameSchema = z.enum(['document_completeness', 'identity_consistency', 'risk_indicator']);

export type DocumentCompletenessOutput = z.infer<typeof DocumentCompletenessOutputSchema>;
export type IdentityConsistencyOutput = z.infer<typeof IdentityConsistencyOutputSchema>;
export type RiskIndicatorOutput = z.infer<typeof RiskIndicatorOutputSchema>;
export type SpecialistOutput = z.infer<typeof SpecialistOutputSchema>;
export type SpecialistAgentName = z.infer<typeof SpecialistAgentNameSchema>;
export type Issue = z.infer<typeof IssueSchema>;

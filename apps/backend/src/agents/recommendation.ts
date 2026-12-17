import { RecommendationSchema, type Recommendation, type SpecialistAgentName, type SpecialistOutput } from '@onboarding/shared';
import type { RunContext } from '../orchestrator/context';
import { executeWithRetry, type ExecResult } from '../orchestrator/runner';
import { SYSTEM_PREAMBLE } from './types';

export type SpecialistResults = Partial<Record<SpecialistAgentName, { ok: true; value: SpecialistOutput } | { ok: false; error: string }>>;

export const RECOMMENDATION_GOAL =
  'Synthesise the specialist findings into one onboarding recommendation (approve | reject | refer) with an explanation.';

function succeeded(results: SpecialistResults): SpecialistOutput[] {
  return Object.values(results).flatMap((r) => (r && r.ok ? [r.value] : []));
}

function failedAgents(results: SpecialistResults): SpecialistAgentName[] {
  return (Object.entries(results) as [SpecialistAgentName, NonNullable<SpecialistResults[SpecialistAgentName]>][])
    .filter(([, r]) => !r.ok).map(([n]) => n);
}

/** Deterministic baseline (mock mode). Also the reference the LLM is expected to approximate. */
export function heuristicRecommendation(results: SpecialistResults): Recommendation {
  const outputs = succeeded(results);
  const failed = failedAgents(results);
  const factors: Recommendation['keyFactors'] = [];
  let decision: Recommendation['decision'] = 'approve';

  for (const o of outputs) {
    for (const i of o.issues) {
      // Only a sanctions hit is grounds for rejection; other problems (even critical) are fixable => human review.
      const blocking = i.code === 'SANCTIONS_HIT' ? 'supports_rejection' : 'requires_review';
      if (i.severity === 'info' || i.severity === 'low') continue;
      factors.push({ factor: `${i.code}: ${i.message}`, impact: blocking, sourceAgent: o.agent });
    }
  }
  if (factors.some((f) => f.impact === 'supports_rejection')) decision = 'reject';
  else if (factors.length) decision = 'refer';
  if (failed.length) decision = decision === 'reject' ? 'reject' : 'refer';
  if (decision === 'approve') {
    for (const o of outputs) factors.push({ factor: o.summary, impact: 'supports_approval', sourceAgent: o.agent });
  }

  const confs = outputs.map((o) => o.confidence);
  const minConf = confs.length ? Math.min(...confs) : 0;
  const confidence = decision === 'reject' ? Math.max(minConf, 0.95) : decision === 'refer' ? Math.min(minConf, 0.8) : minConf;
  const rationale =
    decision === 'approve' ? 'All specialist checks passed with no material issues.'
    : decision === 'reject' ? 'A critical compliance finding prevents onboarding.'
    : 'One or more findings require a human reviewer before a decision can be made.';
  return { decision, confidence: Number(confidence.toFixed(2)), rationale, keyFactors: factors, degraded: failed.length > 0 };
}

export async function runRecommendation(ctx: RunContext, results: SpecialistResults): Promise<ExecResult<Recommendation>> {
  const findings = {
    findings: succeeded(results),
    unavailableAgents: failedAgents(results),
  };
  const call = async (): Promise<unknown> => {
    if (!ctx.llm) return heuristicRecommendation(results);
    return ctx.llm.generateJson({
      system: SYSTEM_PREAMBLE,
      prompt: [
        'AGENT: recommendation',
        `GOAL: ${RECOMMENDATION_GOAL}`,
        'RULES: critical sanctions findings => reject. Any unresolved high/critical issue, missing data or unavailable agent => refer. Approve only when everything is clean. ' +
          'If any agent is unavailable set degraded=true and never approve. confidence is 0..1.',
        'OUTPUT JSON SHAPE: {"decision":"approve|reject|refer","confidence":0.9,"rationale":"...","keyFactors":[{"factor":"...","impact":"supports_approval|supports_rejection|requires_review","sourceAgent":"document_completeness|identity_consistency|risk_indicator"}],"degraded":false}',
        `SPECIALIST OUTPUTS (typed, validated):\n${JSON.stringify(findings)}`,
      ].join('\n\n'),
    });
  };
  return executeWithRetry(ctx, 'recommendation', findings, call, (raw) => RecommendationSchema.parse(raw));
}

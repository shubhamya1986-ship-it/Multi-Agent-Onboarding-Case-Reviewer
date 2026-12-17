import type { Recommendation } from '@onboarding/shared';
import { heuristicRecommendation, type SpecialistResults } from './recommendation';

/**
 * Deterministic policy applied AFTER the recommendation agent. The LLM proposes; these
 * rules have the final word on safety-critical outcomes, so a hallucination or prompt
 * injection can never turn a sanctions hit or a failed check into an approval.
 */
export function applyGuardrails(rec: Recommendation, results: SpecialistResults): { recommendation: Recommendation; overrides: string[] } {
  const out: Recommendation = { ...rec, keyFactors: [...rec.keyFactors] };
  const overrides: string[] = [];
  const all = Object.values(results);
  const failed = all.some((r) => r && !r.ok);
  const outputs = all.flatMap((r) => (r && r.ok ? [r.value] : []));
  const issues = outputs.flatMap((o) => o.issues);

  const sanctions = outputs.some((o) => o.agent === 'risk_indicator' && o.data.flags.includes('sanctions_hit'));
  if (sanctions && out.decision !== 'reject') {
    overrides.push(`sanctions_hit forces reject (agent proposed ${out.decision})`);
    out.decision = 'reject';
    out.rationale = `Sanctions hit: policy requires rejection. ${out.rationale}`;
    out.confidence = Math.max(out.confidence, 0.95);
  }

  if (failed) {
    out.degraded = true;
    if (out.decision === 'approve') {
      overrides.push('agent failure forces refer (never approve on incomplete evidence)');
      out.decision = 'refer';
      out.rationale = `Review is incomplete because a specialist agent failed. ${out.rationale}`;
    }
    out.confidence = Math.min(out.confidence, 0.5);
  }

  const blocking = issues.some((i) => i.severity === 'high' || i.severity === 'critical');
  if (out.decision === 'approve' && blocking) {
    overrides.push('unresolved high/critical issue forces refer');
    out.decision = 'refer';
    out.rationale = `Unresolved high-severity findings. ${out.rationale}`;
  }
  return { recommendation: out, overrides };
}

/**
 * Used when the recommendation agent itself is unavailable. The specialist findings are still
 * valid, so we summarise them with the deterministic rules instead of discarding them, but the
 * outcome can never be an approval and the run is always marked degraded.
 */
export function fallbackRecommendation(error: string, results: SpecialistResults): Recommendation {
  const base = heuristicRecommendation(results);
  return {
    ...base,
    decision: base.decision === 'approve' ? 'refer' : base.decision,
    confidence: Math.min(base.confidence, 0.5),
    rationale: `Recommendation agent unavailable (${error.slice(0, 120)}); rule-based summary of specialist findings, referred for human review. ${base.rationale}`,
    degraded: true,
  };
}

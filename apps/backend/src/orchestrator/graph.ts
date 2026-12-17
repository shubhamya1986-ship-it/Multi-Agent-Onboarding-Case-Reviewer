import { Annotation, END, START, StateGraph } from '@langchain/langgraph';
import type { Recommendation, SpecialistAgentName } from '@onboarding/shared';
import { applyGuardrails, fallbackRecommendation } from '../agents/guardrails';
import { runRecommendation, type SpecialistResults } from '../agents/recommendation';
import { runSpecialist } from '../agents/runSpecialist';
import { executeAction } from './actions';
import type { RunContext } from './context';
import { routeRecommendation } from './policy';

const SPECIALIST_NAMES: SpecialistAgentName[] = ['document_completeness', 'identity_consistency', 'risk_indicator'];

const ReviewState = Annotation.Root({
  // Parallel branches each write one key; the reducer merges them (no write conflicts).
  results: Annotation<SpecialistResults>({ reducer: (a, b) => ({ ...a, ...b }), default: () => ({}) }),
  degraded: Annotation<boolean>({ reducer: (_a, b) => b, default: () => false }),
  recommendation: Annotation<Recommendation | undefined>({ reducer: (_a, b) => b, default: () => undefined }),
});

/**
 * Workflow (a DAG, so termination is structural; per-agent timeouts/retries bound each node):
 *
 *   START -> supervisor_plan -> [document_completeness | identity_consistency | risk_indicator] (parallel)
 *         -> supervisor_join -> recommendation_agent -> policy_gate -> END
 */
export function buildReviewGraph(ctx: RunContext) {
  const audit = (actor: string, eventType: string, detail: Record<string, unknown> = {}) =>
    ctx.repo.audit({ caseId: ctx.caseId, runId: ctx.runId, actor, eventType, detail });

  const specialistNode = (name: SpecialistAgentName) => async () => {
    const r = await runSpecialist(ctx, name);
    return { results: { [name]: r.ok ? { ok: true as const, value: r.value } : { ok: false as const, error: r.error } } };
  };

  const supervisorPlan = async () => {
    await audit('supervisor', 'plan_created', { parallelAgents: SPECIALIST_NAMES, mode: ctx.mode, model: ctx.llm?.name ?? 'mock' });
    return {};
  };

  const supervisorJoin = async (state: typeof ReviewState.State) => {
    const failed = SPECIALIST_NAMES.filter((n) => {
      const r = state.results[n];
      return !r || !r.ok;
    });
    await audit('supervisor', 'join_complete', { succeeded: SPECIALIST_NAMES.length - failed.length, failed });
    return { degraded: failed.length > 0 };
  };

  const recommendationNode = async (state: typeof ReviewState.State) => {
    const res = await runRecommendation(ctx, state.results);
    const proposed = res.ok ? res.value : fallbackRecommendation(res.error, state.results);
    if (!res.ok) await audit('supervisor', 'recommendation_fallback', { error: res.error });
    const { recommendation, overrides } = applyGuardrails(proposed, state.results);
    if (overrides.length) await audit('guardrails', 'guardrail_override', { overrides, proposedDecision: proposed.decision });
    return { recommendation };
  };

  const policyGate = async (state: typeof ReviewState.State) => {
    const rec = state.recommendation!;
    const routing = routeRecommendation(rec, ctx.mode, ctx.config.AUTO_APPROVE_CONFIDENCE);

    await ctx.repo.updateRun(ctx.runId, {
      recommendation: rec.decision, confidence: rec.confidence, rationale: rec, degraded: rec.degraded,
    });
    const action = await ctx.repo.createAction(ctx.runId, routing.actionType, { decision: rec.decision, routingReason: routing.reason });
    await audit('policy', 'action_proposed', { actionId: action.id, type: routing.actionType, autoExecute: routing.autoExecute, reason: routing.reason });

    if (routing.autoExecute) {
      await ctx.repo.claimProposedAction(action.id, 'approved', 'system:policy', routing.reason);
      await executeAction(ctx.repo, { caseId: ctx.caseId, runId: ctx.runId, actionId: action.id, actor: 'system:policy' });
      await ctx.repo.updateRun(ctx.runId, { status: 'completed', completedAt: new Date() });
    } else {
      await ctx.repo.updateRun(ctx.runId, { status: 'awaiting_approval' });
    }
    return {};
  };

  const g = new StateGraph(ReviewState)
    .addNode('supervisor_plan', supervisorPlan)
    .addNode('document_completeness', specialistNode('document_completeness'))
    .addNode('identity_consistency', specialistNode('identity_consistency'))
    .addNode('risk_indicator', specialistNode('risk_indicator'))
    .addNode('supervisor_join', supervisorJoin)
    .addNode('recommendation_agent', recommendationNode)
    .addNode('policy_gate', policyGate)
    .addEdge(START, 'supervisor_plan');

  for (const n of SPECIALIST_NAMES) g.addEdge('supervisor_plan', n);
  g.addEdge(SPECIALIST_NAMES, 'supervisor_join')
    .addEdge('supervisor_join', 'recommendation_agent')
    .addEdge('recommendation_agent', 'policy_gate')
    .addEdge('policy_gate', END);

  return g.compile();
}

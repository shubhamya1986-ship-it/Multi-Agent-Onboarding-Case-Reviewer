import { beforeEach, describe, expect, it } from 'vitest';
import type { AutonomyMode, SpecialistAgentName } from '@onboarding/shared';
import { MemoryRepo } from '../repo/memoryRepo';
import { loadSeedCases, testConfig } from '../testing';
import type { LlmClient } from '../llm/types';
import { decideAction, ActionError } from './actions';
import { startReview } from './review';

const cases = loadSeedCases();
const byScenario = (s: string) => cases.find((c) => c.scenario === s)!;

let repo: MemoryRepo;
beforeEach(() => { repo = new MemoryRepo(cases); });

async function review(scenario: string, mode: AutonomyMode, extra: { simulateFailure?: SpecialistAgentName; llm?: LlmClient; retries?: number } = {}) {
  const deps = { repo, llm: extra.llm ?? null, config: testConfig({ AGENT_MAX_RETRIES: extra.retries ?? 2 }), today: '2026-12-17' };
  const { runId, done } = await startReview(deps, { caseId: byScenario(scenario).id, autonomyMode: mode, simulateFailure: extra.simulateFailure });
  await done;
  return (await repo.getRunDetail(runId))!;
}

describe('decisions per scenario (mock agents)', () => {
  it.each([
    ['clean', 'approve'],
    ['missing_documents', 'refer'],
    ['sanction_hit', 'reject'],
    ['identity_mismatch', 'refer'],
    ['missing_identity', 'refer'],
  ])('%s -> %s', async (scenario, expected) => {
    const d = await review(scenario, 'human_approval_required');
    expect(d.run.recommendation).toBe(expected);
    expect(d.run.degraded).toBe(false);
    // every specialist and the recommendation agent left a trace
    const agents = new Set(d.steps.map((s) => s.agentName));
    expect([...agents].sort()).toEqual(['document_completeness', 'identity_consistency', 'recommendation', 'risk_indicator']);
  });

  it('identity_mismatch explains name AND date-of-birth mismatch', async () => {
    const d = await review('identity_mismatch', 'human_approval_required');
    const factors = d.run.rationale!.keyFactors.map((f) => f.factor).join(' | ');
    expect(factors).toContain('NAME_MISMATCH');
    expect(factors).toContain('DOB_MISMATCH');
  });
});

describe('autonomy modes', () => {
  it('human_approval_required: nothing executes until a human approves', async () => {
    const d = await review('clean', 'human_approval_required');
    expect(d.run.status).toBe('awaiting_approval');
    expect(d.actions).toHaveLength(1);
    expect(d.actions[0]).toMatchObject({ type: 'approve_account', status: 'proposed' });

    await decideAction(repo, d.run.id, d.actions[0]!.id, { approve: true, reviewer: 'alice' });
    const after = (await repo.getRunDetail(d.run.id))!;
    expect(after.run.status).toBe('completed');
    expect(after.actions[0]).toMatchObject({ status: 'executed', decidedBy: 'user:alice' });
    expect(after.audit.map((a) => a.eventType)).toEqual(expect.arrayContaining(['action_approved', 'action_executed']));
  });

  it('a second decision on the same action is rejected (no double execution)', async () => {
    const d = await review('clean', 'human_approval_required');
    const id = d.actions[0]!.id;
    await decideAction(repo, d.run.id, id, { approve: true, reviewer: 'alice' });
    await expect(decideAction(repo, d.run.id, id, { approve: true, reviewer: 'bob' })).rejects.toBeInstanceOf(ActionError);
  });

  it('human_review_on_exception: clean case is auto-executed by policy, not a human', async () => {
    const d = await review('clean', 'human_review_on_exception');
    expect(d.run.status).toBe('completed');
    expect(d.actions[0]).toMatchObject({ status: 'executed', decidedBy: 'system:policy' });
  });

  it('human_review_on_exception: exceptions (refer) are routed to a human', async () => {
    const d = await review('missing_documents', 'human_review_on_exception');
    expect(d.run.status).toBe('awaiting_approval');
    expect(d.actions[0]).toMatchObject({ type: 'escalate_to_manual_review', status: 'proposed' });
  });
});

describe('failure handling', () => {
  it('retries a failing agent, then degrades to refer and never auto-executes', async () => {
    const d = await review('clean', 'human_review_on_exception', { simulateFailure: 'risk_indicator', retries: 2 });
    const riskSteps = d.steps.filter((s) => s.agentName === 'risk_indicator');
    expect(riskSteps).toHaveLength(3); // 1 attempt + 2 retries
    expect(riskSteps.every((s) => s.status === 'failed')).toBe(true);
    expect(d.run.degraded).toBe(true);
    expect(d.run.recommendation).toBe('refer'); // a clean case must NOT be approved on partial evidence
    expect(d.run.status).toBe('awaiting_approval');
    expect(d.audit.map((a) => a.eventType)).toEqual(expect.arrayContaining(['agent_retry', 'agent_failed', 'join_complete']));
  });

  it('treats schema-invalid LLM output as incomplete and retries', async () => {
    let calls = 0;
    const llm: LlmClient = {
      name: 'fake',
      async generateJson({ prompt }) {
        if (prompt.includes('AGENT: recommendation')) {
          return { decision: 'approve', confidence: 0.9, rationale: 'ok', keyFactors: [], degraded: false };
        }
        if (prompt.includes('AGENT: document_completeness') && ++calls === 1) return { nonsense: true };
        return { summary: 'fine', issues: [], confidence: 0.9, data: prompt.includes('AGENT: document_completeness')
          ? { missingDocuments: [], expiredDocuments: [], completenessScore: 1 }
          : prompt.includes('AGENT: identity_consistency')
            ? { nameMatches: true, dobMatches: true, missingIdentityFields: [], identityExpired: false }
            : { riskLevel: 'low', flags: [] } };
      },
    };
    const d = await review('clean', 'human_approval_required', { llm });
    const doc = d.steps.filter((s) => s.agentName === 'document_completeness');
    expect(doc.map((s) => s.status)).toEqual(['incomplete', 'succeeded']);
    expect(d.run.recommendation).toBe('approve');
  });
});

describe('recommendation agent outage', () => {
  it('keeps the specialists\' findings, never approves, and marks the run degraded', async () => {
    const llm: LlmClient = {
      name: 'rec-down',
      async generateJson({ prompt }) {
        if (prompt.includes('AGENT: recommendation')) throw new Error('503 high demand');
        return { summary: 'ok', issues: [], confidence: 0.95, data: prompt.includes('AGENT: document_completeness')
          ? { missingDocuments: [], expiredDocuments: [], completenessScore: 1 }
          : prompt.includes('AGENT: identity_consistency')
            ? { nameMatches: true, dobMatches: true, missingIdentityFields: [], identityExpired: false }
            : { riskLevel: 'low', flags: [] } };
      },
    };
    const d = await review('clean', 'human_review_on_exception', { llm });
    expect(d.steps.filter((s) => s.agentName === 'recommendation')).toHaveLength(3);
    expect(d.run.recommendation).toBe('refer'); // a clean case, but we cannot approve without the recommender
    expect(d.run.degraded).toBe(true);
    expect(d.run.rationale!.keyFactors.length).toBeGreaterThan(0); // findings preserved, not discarded
    expect(d.run.status).toBe('awaiting_approval'); // exception-only mode still routes it to a human
    expect(d.audit.some((a) => a.eventType === 'recommendation_fallback')).toBe(true);
  });
});

describe('guardrails beat the LLM', () => {
  it('a hallucinated "approve" on a sanctions hit is overridden to reject and audited', async () => {
    const real = byScenario('sanction_hit').caseData;
    const llm: LlmClient = {
      name: 'hallucinating',
      async generateJson({ prompt }) {
        if (prompt.includes('AGENT: recommendation')) return { decision: 'approve', confidence: 0.99, rationale: 'looks fine', keyFactors: [], degraded: false };
        if (prompt.includes('AGENT: risk_indicator')) {
          return { summary: 'sanctions', issues: [{ code: 'SANCTIONS_HIT', severity: 'critical', message: 'hit' }], confidence: 0.95, data: { riskLevel: 'critical', flags: real.riskIndicators.sanctionsHit ? ['sanctions_hit'] : [] } };
        }
        if (prompt.includes('AGENT: document_completeness')) return { summary: 'ok', issues: [], confidence: 0.9, data: { missingDocuments: [], expiredDocuments: [], completenessScore: 1 } };
        return { summary: 'ok', issues: [], confidence: 0.9, data: { nameMatches: true, dobMatches: true, missingIdentityFields: [], identityExpired: false } };
      },
    };
    const d = await review('sanction_hit', 'human_review_on_exception', { llm });
    expect(d.run.recommendation).toBe('reject');
    expect(d.audit.some((a) => a.eventType === 'guardrail_override')).toBe(true);
  });
});

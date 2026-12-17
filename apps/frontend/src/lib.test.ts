import { describe, expect, it } from 'vitest';
import type { AgentStepDto } from '@onboarding/shared';
import { viewAgent } from './lib';

const step = (o: Partial<AgentStepDto>): AgentStepDto => ({
  id: Math.random().toString(), agentName: 'risk_indicator', attempt: 1, status: 'failed', input: null, output: null,
  error: 'boom', startedAt: '', finishedAt: null, durationMs: null, ...o,
});
const goodOutput = { agent: 'risk_indicator', summary: 's', issues: [], confidence: 0.9, data: { riskLevel: 'low', flags: [] } };

describe('viewAgent', () => {
  it('is pending with no steps', () => expect(viewAgent([], 'risk_indicator').state).toBe('pending'));

  it('a later success wins over earlier failed attempts and counts attempts', () => {
    const v = viewAgent([step({ attempt: 1 }), step({ attempt: 2, status: 'succeeded', output: goodOutput })], 'risk_indicator');
    expect(v).toMatchObject({ state: 'succeeded', attempts: 2 });
  });

  it('reports the last error when every attempt failed', () => {
    const v = viewAgent([step({ attempt: 1, error: 'a' }), step({ attempt: 2, error: 'b' })], 'risk_indicator');
    expect(v).toMatchObject({ state: 'failed', attempts: 2, error: 'b' });
  });

  it('does not trust stored output that violates the contract', () => {
    const v = viewAgent([step({ status: 'succeeded', output: { nope: true } })], 'risk_indicator');
    expect(v.state).toBe('failed');
  });

  it('shows running while the latest attempt is in flight', () => {
    expect(viewAgent([step({ status: 'running' })], 'risk_indicator').state).toBe('running');
  });
});

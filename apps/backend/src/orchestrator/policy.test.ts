import { describe, expect, it } from 'vitest';
import type { Recommendation } from '@onboarding/shared';
import { routeRecommendation } from './policy';

const rec = (o: Partial<Recommendation>): Recommendation => ({ decision: 'approve', confidence: 0.95, rationale: 'x', keyFactors: [], degraded: false, ...o });

describe('routeRecommendation', () => {
  it('never auto-executes in human_approval_required', () => {
    for (const decision of ['approve', 'reject', 'refer'] as const) {
      expect(routeRecommendation(rec({ decision }), 'human_approval_required', 0.85).autoExecute).toBe(false);
    }
  });
  it('auto-executes confident, non-degraded approve/reject on exception-only', () => {
    expect(routeRecommendation(rec({}), 'human_review_on_exception', 0.85).autoExecute).toBe(true);
    expect(routeRecommendation(rec({ decision: 'reject' }), 'human_review_on_exception', 0.85).autoExecute).toBe(true);
  });
  it.each([
    ['refer', rec({ decision: 'refer' })],
    ['degraded', rec({ degraded: true })],
    ['low confidence', rec({ confidence: 0.7 })],
  ])('treats %s as an exception', (_n, r) => {
    expect(routeRecommendation(r, 'human_review_on_exception', 0.85).autoExecute).toBe(false);
  });
});

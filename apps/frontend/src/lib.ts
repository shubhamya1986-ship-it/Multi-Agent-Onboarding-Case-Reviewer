import { SpecialistOutputSchema, type AgentStepDto, type SpecialistAgentName, type SpecialistOutput } from '@onboarding/shared';

export const AGENT_ORDER: SpecialistAgentName[] = ['document_completeness', 'identity_consistency', 'risk_indicator'];

export const AGENT_LABEL: Record<string, string> = {
  document_completeness: 'Document Completeness',
  identity_consistency: 'Identity Consistency',
  risk_indicator: 'Risk Indicator',
  recommendation: 'Recommendation',
};

export type AgentView =
  | { state: 'pending'; attempts: 0 }
  | { state: 'running'; attempts: number }
  | { state: 'succeeded'; attempts: number; output: SpecialistOutput }
  | { state: 'failed'; attempts: number; error: string };

/**
 * Collapse the raw step log (one row per attempt) into one view per agent.
 * A later success wins over earlier failed attempts; otherwise the last error is shown.
 */
export function viewAgent(steps: AgentStepDto[], name: string): AgentView {
  const mine = steps.filter((s) => s.agentName === name).sort((a, b) => a.attempt - b.attempt);
  if (!mine.length) return { state: 'pending', attempts: 0 };
  const attempts = mine.length;
  const ok = mine.find((s) => s.status === 'succeeded');
  if (ok) {
    const parsed = SpecialistOutputSchema.safeParse(ok.output);
    if (parsed.success) return { state: 'succeeded', attempts, output: parsed.data };
    return { state: 'failed', attempts, error: 'Stored output did not match the contract' };
  }
  const last = mine[mine.length - 1]!;
  if (last.status === 'running') return { state: 'running', attempts };
  return { state: 'failed', attempts, error: last.error ?? 'unknown error' };
}

export const fmtLabel = (s: string) => s.replace(/_/g, ' ');

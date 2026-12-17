import type { AutonomyMode, SpecialistAgentName } from '@onboarding/shared';
import type { AppConfig } from '../config';
import type { LlmClient } from '../llm/types';
import type { Repo } from '../repo/types';
import type { RunContext } from './context';
import { buildReviewGraph } from './graph';

export interface StartReviewDeps {
  repo: Repo;
  llm: LlmClient | null;
  config: AppConfig;
  today?: string;
}

export class CaseNotFoundError extends Error {}

/**
 * Creates the run row synchronously (so the caller has a runId immediately) and executes the
 * workflow in the background. `done` always resolves: any unexpected error marks the run failed.
 */
export async function startReview(
  deps: StartReviewDeps,
  req: { caseId: string; autonomyMode: AutonomyMode; simulateFailure?: SpecialistAgentName },
): Promise<{ runId: string; done: Promise<void> }> {
  const c = await deps.repo.getCase(req.caseId);
  if (!c) throw new CaseNotFoundError(`case ${req.caseId} not found`);

  const runId = await deps.repo.createRun(c.id, req.autonomyMode);
  const ctx: RunContext = {
    repo: deps.repo, llm: deps.llm, config: deps.config, runId, caseId: c.id, caseData: c.caseData,
    mode: req.autonomyMode, simulateFailure: req.simulateFailure,
    today: deps.today ?? new Date().toISOString().slice(0, 10),
  };
  await deps.repo.audit({ caseId: c.id, runId, actor: 'system', eventType: 'run_started', detail: { mode: req.autonomyMode, reference: c.reference } });

  const done = (async () => {
    try {
      await buildReviewGraph(ctx).invoke({});
    } catch (e) {
      await deps.repo.updateRun(runId, { status: 'failed', completedAt: new Date() });
      await deps.repo.audit({ caseId: c.id, runId, actor: 'supervisor', eventType: 'run_failed', detail: { error: String(e) } });
    }
  })();
  return { runId, done };
}

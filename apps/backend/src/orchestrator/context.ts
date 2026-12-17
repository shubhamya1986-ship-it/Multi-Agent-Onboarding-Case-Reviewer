import type { AutonomyMode, CaseData, SpecialistAgentName } from '@onboarding/shared';
import type { AppConfig } from '../config';
import type { LlmClient } from '../llm/types';
import type { Repo } from '../repo/types';

/** Everything a single review run needs. Passed explicitly: no globals, easy to test. */
export interface RunContext {
  repo: Repo;
  llm: LlmClient | null;            // null => deterministic mock agents
  config: AppConfig;
  runId: string;
  caseId: string;
  caseData: CaseData;
  mode: AutonomyMode;
  simulateFailure?: SpecialistAgentName;
  today: string;                     // YYYY-MM-DD, injectable for tests
}

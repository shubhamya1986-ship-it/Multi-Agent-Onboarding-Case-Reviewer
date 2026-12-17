import type {
  ActionDto, ActionType, AgentStepDto, AutonomyMode, Case, Decision, Recommendation,
  ReviewDetailDto, RunStatus,
} from '@onboarding/shared';

export interface RunPatch {
  status?: RunStatus;
  recommendation?: Decision;
  confidence?: number;
  rationale?: Recommendation;
  degraded?: boolean;
  completedAt?: Date;
}

export interface AuditInput {
  caseId?: string | null;
  runId?: string | null;
  actor: string;
  eventType: string;
  detail?: Record<string, unknown>;
}

/**
 * Persistence port. The orchestrator depends on this interface only, so it can be
 * tested against an in-memory implementation and run against Postgres in prod.
 */
export interface Repo {
  listCases(): Promise<Case[]>;
  getCase(id: string): Promise<Case | null>;

  createRun(caseId: string, mode: AutonomyMode): Promise<string>;
  updateRun(runId: string, patch: RunPatch): Promise<void>;
  getRunDetail(runId: string): Promise<ReviewDetailDto | null>;
  listRuns(caseId?: string): Promise<ReviewDetailDto['run'][]>;

  startStep(runId: string, agentName: string, attempt: number, input: unknown): Promise<string>;
  finishStep(stepId: string, patch: { status: AgentStepDto['status']; output?: unknown; error?: string }): Promise<void>;

  createAction(runId: string, type: ActionType, payload: unknown): Promise<ActionDto>;
  getAction(actionId: string): Promise<(ActionDto & { runId: string }) | null>;
  /**
   * Atomically move an action out of 'proposed'. Returns false if it was already
   * decided (prevents double-approval races).
   */
  claimProposedAction(actionId: string, to: 'approved' | 'rejected', decidedBy: string, note?: string): Promise<boolean>;
  setActionStatus(actionId: string, status: 'executed' | 'failed'): Promise<void>;

  audit(entry: AuditInput): Promise<void>;
}

import { randomUUID } from 'node:crypto';
import type {
  ActionDto, ActionType, AgentStepDto, AutonomyMode, AuditEntryDto, Case, ReviewDetailDto,
} from '@onboarding/shared';
import type { AuditInput, Repo, RunPatch } from './types';

/** In-memory Repo for unit/integration tests of the orchestrator (no Docker needed). */
export class MemoryRepo implements Repo {
  runs = new Map<string, ReviewDetailDto['run']>();
  steps: (AgentStepDto & { runId: string })[] = [];
  actions: (ActionDto & { runId: string })[] = [];
  auditLog: (AuditEntryDto & { runId: string | null })[] = [];
  private nextAudit = 1;

  constructor(private cases: Case[] = []) {}

  async listCases() { return this.cases; }
  async getCase(id: string) { return this.cases.find((c) => c.id === id) ?? null; }

  async createRun(caseId: string, mode: AutonomyMode) {
    const id = randomUUID();
    this.runs.set(id, {
      id, caseId, autonomyMode: mode, status: 'running', recommendation: null, confidence: null,
      rationale: null, degraded: false, startedAt: new Date().toISOString(), completedAt: null,
    });
    return id;
  }

  async updateRun(runId: string, patch: RunPatch) {
    const run = this.runs.get(runId);
    if (!run) throw new Error('run not found');
    const { completedAt, ...rest } = patch;
    Object.assign(run, rest, completedAt ? { completedAt: completedAt.toISOString() } : {});
  }

  async getRunDetail(runId: string): Promise<ReviewDetailDto | null> {
    const run = this.runs.get(runId);
    if (!run) return null;
    return {
      run,
      steps: this.steps.filter((s) => s.runId === runId),
      actions: this.actions.filter((a) => a.runId === runId),
      audit: this.auditLog.filter((a) => a.runId === runId),
    };
  }

  async listRuns(caseId?: string) {
    return [...this.runs.values()].filter((r) => !caseId || r.caseId === caseId);
  }

  async startStep(runId: string, agentName: string, attempt: number, input: unknown) {
    const id = randomUUID();
    this.steps.push({
      id, runId, agentName, attempt, status: 'running', input, output: null, error: null,
      startedAt: new Date().toISOString(), finishedAt: null, durationMs: null,
    });
    return id;
  }

  async finishStep(stepId: string, patch: { status: AgentStepDto['status']; output?: unknown; error?: string }) {
    const s = this.steps.find((x) => x.id === stepId);
    if (!s) throw new Error('step not found');
    s.status = patch.status;
    s.output = patch.output ?? null;
    s.error = patch.error ?? null;
    s.finishedAt = new Date().toISOString();
    s.durationMs = Date.parse(s.finishedAt) - Date.parse(s.startedAt);
  }

  async createAction(runId: string, type: ActionType, payload: unknown) {
    const a = {
      id: randomUUID(), runId, type, status: 'proposed' as const, payload, decidedBy: null,
      decisionNote: null, createdAt: new Date().toISOString(), decidedAt: null, executedAt: null,
    };
    this.actions.push(a);
    return a;
  }

  async getAction(actionId: string) { return this.actions.find((a) => a.id === actionId) ?? null; }

  async claimProposedAction(actionId: string, to: 'approved' | 'rejected', decidedBy: string, note?: string) {
    const a = this.actions.find((x) => x.id === actionId);
    if (!a || a.status !== 'proposed') return false;
    a.status = to; a.decidedBy = decidedBy; a.decisionNote = note ?? null; a.decidedAt = new Date().toISOString();
    return true;
  }

  async setActionStatus(actionId: string, status: 'executed' | 'failed') {
    const a = this.actions.find((x) => x.id === actionId);
    if (!a) throw new Error('action not found');
    a.status = status;
    if (status === 'executed') a.executedAt = new Date().toISOString();
  }

  async audit(e: AuditInput) {
    this.auditLog.push({
      id: this.nextAudit++, runId: e.runId ?? null, actor: e.actor, eventType: e.eventType,
      detail: e.detail ?? {}, createdAt: new Date().toISOString(),
    });
  }
}

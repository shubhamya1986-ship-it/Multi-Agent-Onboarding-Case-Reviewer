import type { Pool } from 'pg';
import type { ActionDto, ActionType, AgentStepDto, AutonomyMode, Case, ReviewDetailDto } from '@onboarding/shared';
import type { AuditInput, Repo, RunPatch } from './types';

const iso = (d: Date | null) => (d ? d.toISOString() : null);
const json = (v: unknown) => JSON.stringify(v ?? null);

type Row = Record<string, any>;

const mapCase = (r: Row): Case => ({
  id: r.id, reference: r.reference, scenario: r.scenario, caseData: r.case_data, createdAt: iso(r.created_at)!,
});
const mapRun = (r: Row): ReviewDetailDto['run'] => ({
  id: r.id, caseId: r.case_id, autonomyMode: r.autonomy_mode, status: r.status,
  recommendation: r.recommendation, confidence: r.confidence === null ? null : Number(r.confidence),
  rationale: r.rationale, degraded: r.degraded, startedAt: iso(r.started_at)!, completedAt: iso(r.completed_at),
});
const mapStep = (r: Row): AgentStepDto => ({
  id: r.id, agentName: r.agent_name, attempt: r.attempt, status: r.status, input: r.input, output: r.output,
  error: r.error, startedAt: iso(r.started_at)!, finishedAt: iso(r.finished_at), durationMs: r.duration_ms,
});
const mapAction = (r: Row): ActionDto & { runId: string } => ({
  id: r.id, runId: r.run_id, type: r.type, status: r.status, payload: r.payload, decidedBy: r.decided_by,
  decisionNote: r.decision_note, createdAt: iso(r.created_at)!, decidedAt: iso(r.decided_at), executedAt: iso(r.executed_at),
});

export class PgRepo implements Repo {
  constructor(private pool: Pool) {}

  async listCases() {
    return (await this.pool.query('SELECT * FROM cases ORDER BY reference')).rows.map(mapCase);
  }
  async getCase(id: string) {
    const r = await this.pool.query('SELECT * FROM cases WHERE id = $1', [id]);
    return r.rows[0] ? mapCase(r.rows[0]) : null;
  }

  async createRun(caseId: string, mode: AutonomyMode) {
    const r = await this.pool.query(
      `INSERT INTO review_runs (case_id, autonomy_mode, status) VALUES ($1, $2, 'running') RETURNING id`, [caseId, mode]);
    return r.rows[0].id as string;
  }

  async updateRun(runId: string, p: RunPatch) {
    await this.pool.query(
      `UPDATE review_runs SET
         status = COALESCE($2, status), recommendation = COALESCE($3, recommendation),
         confidence = COALESCE($4, confidence), rationale = COALESCE($5::jsonb, rationale),
         degraded = COALESCE($6, degraded), completed_at = COALESCE($7, completed_at)
       WHERE id = $1`,
      [runId, p.status ?? null, p.recommendation ?? null, p.confidence ?? null,
        p.rationale ? json(p.rationale) : null, p.degraded ?? null, p.completedAt ?? null]);
  }

  async getRunDetail(runId: string): Promise<ReviewDetailDto | null> {
    const run = await this.pool.query('SELECT * FROM review_runs WHERE id = $1', [runId]);
    if (!run.rows[0]) return null;
    const [steps, actions, audit] = await Promise.all([
      this.pool.query('SELECT * FROM agent_steps WHERE run_id = $1 ORDER BY started_at, attempt', [runId]),
      this.pool.query('SELECT * FROM actions WHERE run_id = $1 ORDER BY created_at', [runId]),
      this.pool.query('SELECT * FROM audit_log WHERE run_id = $1 ORDER BY id', [runId]),
    ]);
    return {
      run: mapRun(run.rows[0]),
      steps: steps.rows.map(mapStep),
      actions: actions.rows.map(({ run_id: _r, ...rest }) => { const { runId: _x, ...a } = mapAction({ ...rest, run_id: _r }); return a; }),
      audit: audit.rows.map((r) => ({ id: Number(r.id), actor: r.actor, eventType: r.event_type, detail: r.detail, createdAt: iso(r.created_at)! })),
    };
  }

  async listRuns(caseId?: string) {
    const r = caseId
      ? await this.pool.query('SELECT * FROM review_runs WHERE case_id = $1 ORDER BY started_at DESC', [caseId])
      : await this.pool.query('SELECT * FROM review_runs ORDER BY started_at DESC LIMIT 50');
    return r.rows.map(mapRun);
  }

  async startStep(runId: string, agentName: string, attempt: number, input: unknown) {
    const r = await this.pool.query(
      `INSERT INTO agent_steps (run_id, agent_name, attempt, status, input) VALUES ($1,$2,$3,'running',$4::jsonb) RETURNING id`,
      [runId, agentName, attempt, json(input)]);
    return r.rows[0].id as string;
  }

  async finishStep(stepId: string, p: { status: AgentStepDto['status']; output?: unknown; error?: string }) {
    await this.pool.query(
      `UPDATE agent_steps SET status = $2, output = $3::jsonb, error = $4, finished_at = now(),
         duration_ms = (EXTRACT(EPOCH FROM (now() - started_at)) * 1000)::int WHERE id = $1`,
      [stepId, p.status, p.output === undefined ? null : json(p.output), p.error ?? null]);
  }

  async createAction(runId: string, type: ActionType, payload: unknown) {
    const r = await this.pool.query(
      `INSERT INTO actions (run_id, type, status, payload) VALUES ($1,$2,'proposed',$3::jsonb) RETURNING *`,
      [runId, type, json(payload)]);
    const { runId: _r, ...a } = mapAction(r.rows[0]);
    return a;
  }

  async getAction(actionId: string) {
    const r = await this.pool.query('SELECT * FROM actions WHERE id = $1', [actionId]);
    return r.rows[0] ? mapAction(r.rows[0]) : null;
  }

  async claimProposedAction(actionId: string, to: 'approved' | 'rejected', decidedBy: string, note?: string) {
    const r = await this.pool.query(
      `UPDATE actions SET status = $2, decided_by = $3, decision_note = $4, decided_at = now()
       WHERE id = $1 AND status = 'proposed'`, [actionId, to, decidedBy, note ?? null]);
    return (r.rowCount ?? 0) === 1;
  }

  async setActionStatus(actionId: string, status: 'executed' | 'failed') {
    await this.pool.query(
      `UPDATE actions SET status = $2, executed_at = CASE WHEN $2 = 'executed' THEN now() ELSE executed_at END WHERE id = $1`,
      [actionId, status]);
  }

  async audit(e: AuditInput) {
    await this.pool.query(
      `INSERT INTO audit_log (case_id, run_id, actor, event_type, detail) VALUES ($1,$2,$3,$4,$5::jsonb)`,
      [e.caseId ?? null, e.runId ?? null, e.actor, e.eventType, json(e.detail ?? {})]);
  }
}

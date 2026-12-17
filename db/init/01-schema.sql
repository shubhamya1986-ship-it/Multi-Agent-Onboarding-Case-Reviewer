-- Onboarding Case Reviewer schema.
-- Design rule: AI *recommends* (review_runs), humans/policy *authorise* (actions),
-- and everything is append-only traceable (agent_steps, audit_log).

CREATE TABLE cases (
    id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    reference   TEXT NOT NULL UNIQUE,              -- e.g. CASE-1001
    scenario    TEXT NOT NULL,                     -- clean | missing_documents | sanction_hit | identity_mismatch | missing_identity
    case_data   JSONB NOT NULL,                    -- validated by CaseDataSchema (packages/shared)
    created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE review_runs (
    id                    UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    case_id               UUID NOT NULL REFERENCES cases(id) ON DELETE CASCADE,
    autonomy_mode         TEXT NOT NULL CHECK (autonomy_mode IN ('human_approval_required', 'human_review_on_exception')),
    status                TEXT NOT NULL CHECK (status IN ('running', 'awaiting_approval', 'completed', 'failed')),
    recommendation        TEXT CHECK (recommendation IN ('approve', 'reject', 'refer')),
    confidence            NUMERIC(4,3) CHECK (confidence BETWEEN 0 AND 1),
    rationale             JSONB,                   -- RecommendationSchema output
    degraded              BOOLEAN NOT NULL DEFAULT FALSE,  -- true if any agent failed/incomplete
    started_at            TIMESTAMPTZ NOT NULL DEFAULT now(),
    completed_at          TIMESTAMPTZ
);
CREATE INDEX idx_review_runs_case ON review_runs(case_id);

CREATE TABLE agent_steps (
    id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    run_id       UUID NOT NULL REFERENCES review_runs(id) ON DELETE CASCADE,
    agent_name   TEXT NOT NULL,                    -- document_completeness | identity_consistency | risk_indicator | recommendation | supervisor
    attempt      INT  NOT NULL DEFAULT 1,
    status       TEXT NOT NULL CHECK (status IN ('running', 'succeeded', 'failed', 'incomplete')),
    input        JSONB,
    output       JSONB,                            -- typed AgentOutput when succeeded
    error        TEXT,
    started_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
    finished_at  TIMESTAMPTZ,
    duration_ms  INT
);
CREATE INDEX idx_agent_steps_run ON agent_steps(run_id, started_at);

-- Executable actions are separate from AI output: an action is only executed
-- after policy (auto, exception-only mode) or a human (approval mode) allows it.
CREATE TABLE actions (
    id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    run_id        UUID NOT NULL REFERENCES review_runs(id) ON DELETE CASCADE,
    type          TEXT NOT NULL CHECK (type IN ('approve_account', 'reject_application', 'escalate_to_manual_review')),
    status        TEXT NOT NULL CHECK (status IN ('proposed', 'approved', 'rejected', 'executed', 'failed')),
    payload       JSONB NOT NULL DEFAULT '{}',
    decided_by    TEXT,                            -- 'system:policy' or a human reviewer id
    decision_note TEXT,
    created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
    decided_at    TIMESTAMPTZ,
    executed_at   TIMESTAMPTZ
);
CREATE INDEX idx_actions_run ON actions(run_id);

CREATE TABLE audit_log (
    id          BIGSERIAL PRIMARY KEY,
    case_id     UUID REFERENCES cases(id) ON DELETE SET NULL,
    run_id      UUID REFERENCES review_runs(id) ON DELETE SET NULL,
    actor       TEXT NOT NULL,                     -- 'supervisor', agent name, 'system:policy', 'user:<id>'
    event_type  TEXT NOT NULL,                     -- run_started | agent_retry | agent_failed | action_proposed | action_approved ...
    detail      JSONB NOT NULL DEFAULT '{}',
    created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_audit_run ON audit_log(run_id, created_at);

-- Audit log is append-only: block UPDATE/DELETE.
CREATE FUNCTION audit_log_immutable() RETURNS trigger AS $$
BEGIN
    RAISE EXCEPTION 'audit_log is append-only';
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER audit_log_no_update_delete
    BEFORE UPDATE OR DELETE ON audit_log
    FOR EACH ROW EXECUTE FUNCTION audit_log_immutable();

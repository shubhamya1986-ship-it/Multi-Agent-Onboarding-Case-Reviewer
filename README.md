# Multi-Agent Onboarding Case Reviewer

A full-stack app where specialised AI agents review a **synthetic** banking onboarding case in parallel,
a recommendation agent consolidates their findings, and a policy layer decides whether a human must
approve the resulting action. Output: **Approve / Reject / Refer for manual review**, with the basis,
execution trace and audit log.

> All data is synthetic. Names, document numbers and addresses are fictional (country code `XX` is used
> for the sanctions case).

**Stack:** React + Vite + TypeScript · Node.js + Express + TypeScript · PostgreSQL (Docker) ·
LangGraph.js · Google Gemini (`gemini-2.5-flash`) · Zod (shared FE/BE) · Vitest

## About

Onboarding a bank customer means checking several independent things: are the documents complete, does the
ID match what the customer declared, and does screening show financial-crime risk? Doing this by hand is
slow, and handing it to a single LLM prompt is opaque and unsafe.

This project splits the review into **specialised agents** that each own one question, run **in parallel**,
and hand back **typed, validated findings**. A recommendation agent turns those findings into a decision,
deterministic **guardrails** make sure the model can never approve something it shouldn't, and a **policy
layer** decides whether a human must authorise the resulting action. Every step is persisted, so a reviewer
can see exactly why a decision was made.

**What you can do with it**

- Pick one of 5 synthetic onboarding cases and run a review.
- Watch the three specialist agents run, retry and finish; see their findings and confidence.
- Read the recommendation (approve / reject / refer) and the factors behind it.
- Switch between two autonomy modes and approve or decline the proposed action as a human reviewer.
- Force an agent to fail to see graceful degradation. A clean case gets referred instead of approved.
- Inspect the execution trace and the append-only audit log.

## Quick start

Prerequisites: Node 20+, Docker.

```bash
cp .env.example .env            # then set GEMINI_API_KEY (or leave empty for mock agents)
npm install
npm run db:up                   # Postgres in Docker; schema + 5 seed cases load automatically
npm run dev:backend             # http://localhost:4000
npm run dev:frontend            # http://localhost:5173  (proxies /api to the backend)
npm test                        # 30 tests, no Docker or API key needed
```

- **No API key?** Leave `GEMINI_API_KEY` empty (or set `USE_MOCK_LLM=true`). The same agents run on a
  deterministic rule-based implementation, so the whole app and test-suite work offline.
- **Reset the database:** `npm run db:reset`. Init scripts in `db/init/` only run on a *fresh* volume.
- Database schema: `db/init/01-schema.sql`. Seed data: `db/init/02-seed.sql`.

### Command reference

Run all commands from the repository root.

| Command | What it does |
|---|---|
| `cp .env.example .env` | Create your local config (first time only; Windows PowerShell: `Copy-Item .env.example .env`) |
| `npm install` | Install dependencies for all workspaces |
| `npm run db:up` | Start PostgreSQL in Docker (creates schema + seed on first run) |
| `npm run db:reset` | Destroy the DB volume and recreate it from `db/init` (wipes all runs) |
| `npm run dev:backend` | Start the API with auto-reload on http://localhost:4000 |
| `npm run dev:frontend` | Start the UI on http://localhost:5173 |
| `npm test` | Run all 30 Vitest tests (no Docker or API key required) |
| `npm run typecheck` | Type-check shared, backend and frontend |
| `npm run build -w apps/frontend` | Type-check and produce a production frontend build |
| `docker compose down` | Stop PostgreSQL (data is kept in the volume) |
| `docker compose exec postgres psql -U onboarding -d onboarding_reviewer` | Open a SQL shell |

**Typical first run** (three terminals after install):

```bash
npm run db:up          # terminal 1 (returns immediately)
npm run dev:backend    # terminal 1 or 2
npm run dev:frontend   # terminal 3, then open http://localhost:5173
```

Check the backend is healthy and which agents it uses: `curl http://localhost:4000/api/health`
(`{"ok":true,"agents":"mock"}` or `"gemini:gemini-2.5-flash"`).

### Configuration (`.env`)

| Variable | Default | Meaning |
|---|---|---|
| `POSTGRES_*`, `DATABASE_URL` | see `.env.example` | Database credentials and connection string |
| `BACKEND_PORT` / `FRONTEND_ORIGIN` | `4000` / `http://localhost:5173` | API port and the one allowed CORS origin |
| `GEMINI_API_KEY` | *(empty)* | Empty means mock agents are used |
| `GEMINI_MODEL` | `gemini-2.5-flash` | Model name |
| `USE_MOCK_LLM` | `false` | `true` forces deterministic mock agents even if a key is set |
| `AGENT_MAX_RETRIES` / `AGENT_TIMEOUT_MS` | `2` / `30000` | Retry count and per-attempt timeout |
| `AUTO_APPROVE_CONFIDENCE` | `0.85` | Threshold for auto-execution in exception-only mode |

### Sample cases (`db/init/02-seed.sql`)

| Ref | Scenario | Expected |
|---|---|---|
| CASE-1001 | Clean: everything present and consistent | Approve |
| CASE-1002 | Proof of address missing, proof of income expired | Refer |
| CASE-1003 | Sanctions + PEP hit (simulated screening) | Reject |
| CASE-1004 | Name **and** date of birth on ID differ from application | Refer |
| CASE-1005 | Identity details missing entirely | Refer |

## Architecture

```
React (Vite)  ──HTTP/JSON──▶  Express API  ──▶  Orchestrator (LangGraph)  ──▶  Gemini
     │   shared Zod contracts (packages/shared) used by both sides              │
     └──────────────────────────────  PostgreSQL  ◀───────────────────────────┘
                       cases · review_runs · agent_steps · actions · audit_log
```

### File structure

```
.
├── .env.example                 Template for all configuration (copy to .env)
├── docker-compose.yml           PostgreSQL 16 with healthcheck; runs db/init on first start
├── package.json                 npm workspaces + root scripts (db, dev, test, typecheck)
├── tsconfig.base.json           Shared strict TypeScript settings
├── vitest.config.ts             Test runner config (covers all workspaces)
│
├── db/init/
│   ├── 01-schema.sql            Tables: cases, review_runs, agent_steps, actions, audit_log (+ append-only trigger)
│   └── 02-seed.sql              The 5 synthetic sample cases
│
├── packages/shared/             Contracts shared by frontend and backend
│   └── src/
│       ├── case.ts              Case data schemas (customer, identity, address, employment, documents, screening)
│       ├── agents.ts            Typed agent outputs (discriminated union on `agent`)
│       ├── review.ts            Recommendation, autonomy modes, actions, request schemas
│       ├── api.ts               HTTP response DTOs
│       └── seed.test.ts         Test: seed SQL stays valid against the contracts
│
├── apps/backend/src/
│   ├── index.ts                 Server entry: config, DB pool, Gemini-or-mock selection
│   ├── app.ts                   Express routes, validation, error handling
│   ├── config.ts                Environment parsing with Zod
│   ├── agents/
│   │   ├── types.ts             Agent definition shape + system prompt preamble
│   │   ├── documentCompleteness.ts   Specialist: required documents present/valid
│   │   ├── identityConsistency.ts    Specialist: name/DOB match, ID validity
│   │   ├── riskIndicator.ts          Specialist: sanctions, PEP, adverse media, jurisdiction
│   │   ├── registry.ts          Name → agent lookup
│   │   ├── runSpecialist.ts     Runs one specialist (LLM or deterministic) through the retry runner
│   │   ├── recommendation.ts    Recommendation agent + rule-based baseline
│   │   └── guardrails.ts        Deterministic overrides applied after the LLM
│   ├── orchestrator/
│   │   ├── graph.ts             LangGraph workflow (parallel fan-out, join, policy gate)
│   │   ├── runner.ts            Timeout, retry, output validation, step persistence
│   │   ├── policy.ts            Autonomy modes: the only place autonomy is granted
│   │   ├── actions.ts           Action execution and human decisions (idempotent)
│   │   ├── review.ts            Starts a run and executes the graph in the background
│   │   ├── context.ts           Per-run context passed explicitly (no globals)
│   │   └── *.test.ts            Workflow, failure-handling and policy tests
│   ├── repo/
│   │   ├── types.ts             Repo interface (persistence port)
│   │   ├── pgRepo.ts            PostgreSQL implementation
│   │   └── memoryRepo.ts        In-memory implementation used by tests
│   ├── llm/
│   │   ├── types.ts             LlmClient interface
│   │   └── gemini.ts            Gemini adapter (JSON mode, temperature 0)
│   └── testing.ts               Test helpers (loads the real seed SQL)
│
└── apps/frontend/src/
    ├── main.tsx / App.tsx       App shell: case list, controls, polling
    ├── api.ts                   Fetch client; validates responses with shared Zod schemas
    ├── lib.ts (+ lib.test.ts)   Collapses step logs into one view per agent
    ├── styles.css
    └── components/
        ├── CaseDetails.tsx      Case data view
        ├── AgentCard.tsx        Per-agent status and findings
        ├── Outcome.tsx          Recommendation, basis and executable action
        ├── ApprovalPanel.tsx    Human approve/decline
        └── Timeline.tsx         Execution trace and audit log
```

**Frontend/backend separation:** the frontend only talks to `/api/*` and validates every response with
the shared Zod schemas. The orchestrator depends on the `Repo` and `LlmClient` interfaces, never on
Postgres or Gemini directly, which is why the full workflow is tested in memory.

## Agents

Each agent has a stated goal, a **least-privilege input slice** (it only sees the fields it is
responsible for), a typed output contract and a defined place in the workflow.

| Agent | Goal | Sees | Output (`data`) |
|---|---|---|---|
| Document Completeness | Are all required documents present and valid? | `documents`, applicant name | missing/expired docs, completeness score |
| Identity Consistency | Does the ID agree with the application (name, DOB) and is it valid? | declared name/DOB, `identity` | `nameMatches`, `dobMatches` (`null` = cannot determine), missing fields, expired |
| Risk Indicator | Sanctions, PEP, adverse media, jurisdiction, income anomalies | screening flags, countries, employment | risk level, flags |
| Recommendation | Synthesise findings into approve / reject / refer + explanation | the three **validated** outputs only, never raw case text | decision, confidence, rationale, key factors, `degraded` |
| Supervisor | Plan, join, handle failures, route to the policy gate | workflow state | audit events, `degraded` flag |

Every specialist returns the same envelope (`summary`, `issues[]` with stable codes and severities,
`confidence`) plus a typed `data` payload (discriminated union on `agent`, see
`packages/shared/src/agents.ts`).

## Workflow and orchestration

```
START → supervisor_plan → ┬ document_completeness ┐
                          ├ identity_consistency  ├→ supervisor_join → recommendation_agent
                          └ risk_indicator        ┘                         │
                                                         guardrails → policy_gate → END
                                                                          │
                              auto-execute  OR  action 'proposed' → awaiting_approval → human decides
```

- **Parallel fan-out/fan-in** in LangGraph; branches write to separate keys merged by a reducer.
- **Controlled hand-offs:** agents never call each other. Everything flows through typed state.
- **Termination:** the graph is a DAG (no loops); each node is bounded by a timeout and a max attempt count.
- **Failure handling** (`orchestrator/runner.ts`): every agent call gets a timeout, up to
  `AGENT_MAX_RETRIES` retries with exponential backoff, and Zod validation of the output (invalid output
  is recorded as `incomplete` and retried). If an agent still fails the run continues as **degraded**:
  it can never end in an approval, and confidence is capped. If only the recommendation agent fails, a
  rule-based summary of the specialist findings is used (never approve).
- **Guardrails** (`agents/guardrails.ts`) run after the LLM and have the last word: a sanctions hit
  forces `reject`; any failed agent or unresolved high/critical issue forces `refer`. Overrides are audited.
  A hallucinated "approve" cannot get through (covered by a test).
- **Prompt-injection posture:** case data is passed to the model as untrusted data with an explicit
  instruction to ignore embedded instructions, and the runner sets the `agent` discriminator itself.

### Autonomy modes (`orchestrator/policy.ts`, one pure function)

| Mode | Behaviour |
|---|---|
| **Human approval required** | Every action is `proposed` and waits for a human. |
| **Human review only on exception** | Confident (≥ `AUTO_APPROVE_CONFIDENCE`), non-degraded approve/reject executes automatically as `system:policy`. Refers, low confidence and degraded runs go to a human. |

### AI recommendations vs executable actions

The AI writes a **recommendation** (`review_runs`). Doing something is a separate **action** (`actions`)
with its own lifecycle (`proposed → approved → executed`), decided by `system:policy` or a named human.
Decisions are atomic and idempotent (a second decision returns 409). Execution is simulated here; it is
a single seam (`executeAction`) where a core-banking call would go.

### Auditability

`audit_log` is append-only (a DB trigger rejects UPDATE/DELETE). Every attempt of every agent is an
`agent_steps` row (input, output, error, duration). The UI shows the trace, findings and audit timeline.

## API

`GET /api/cases` · `GET /api/cases/:id` · `POST /api/reviews {caseId, autonomyMode, simulateFailure?}`
(returns `202 {runId}`; poll) · `GET /api/reviews/:id` · `POST /api/reviews/:runId/actions/:actionId/decision {approve, reviewer, note?}`

`simulateFailure` (a specialist name) forces that agent to fail, to demonstrate degradation. It is
ignored when `NODE_ENV=production`.

## Assumptions

- Screening results (sanctions/PEP/adverse media) arrive **pre-computed** with the case; agents interpret
  them, they do not call a screening provider.
- Documents are represented by status (`provided/missing/expired`), not file contents. No OCR.
- One review run at a time per click; re-running creates a new run (history kept).
- "Reviewer" is a free-text name; there is no authentication.

## Completed functionality

Select a synthetic case · 3 parallel specialist agents + supervisor + recommendation agent · typed Zod
contracts between all of them · final recommendation with explanation · execution trace, findings and
audit log in the UI · retry / timeout / invalid-output handling with graceful degradation · two autonomy
modes with human approval UI · PostgreSQL persistence with all five tables · mock and Gemini modes · tests.

**Not built:** creating or uploading new cases from the UI (cases are seeded; the API has no create
endpoint), authentication, pagination, a CI pipeline.

## Testing

`npm test` runs 30 Vitest tests (no external services): seed data validates against the contract; all five
scenarios produce the expected decision through the real LangGraph workflow; both autonomy modes;
approval and double-approval; retries then degradation; schema-invalid LLM output; a hallucinated approve
overridden by guardrails; recommendation-agent outage; policy matrix; frontend trace logic.

**Live Gemini check** (`gemini-2.5-flash`, free tier): all five scenarios produced the expected decision,
and retries recovered from real `503 high demand` errors. On a free key a full pass of five cases can hit
`429` quota limits; the failed runs degraded to `refer` exactly as designed. This was a manual check, not
an automated test.

## Known limitations

- Dependency audit: `npm audit` reports 13 issues. The 3 *critical* ones are in Vitest's `tinypool`
  (dev-only). The production-side ones come from transitive deps of LangGraph and `zod` 3.x; fixing needs
  major-version upgrades (`npm audit fix --force`), which I did not apply untested.
- Background runs execute in the API process. A restart mid-run leaves the run in `running`.
- LLM runs are not deterministic; confidence values are model-reported, not calibrated.
- The risk agent trusts supplied screening flags; there is no fuzzy name screening of its own.
- No rate limiting, no auth, CORS limited to a single configured origin.
- Only Postgres is containerised; backend and frontend run via npm.

## Security considerations

- Synthetic data only; `.env` is git-ignored (`.env.example` has no secrets).
- Case text is treated as untrusted model input (see prompt-injection posture); LLM output is only ever
  accepted through Zod validation; safety-critical outcomes are decided by deterministic guardrails.
- Parameterised SQL everywhere; request bodies validated with Zod; body size limited.
- Audit log is append-only at the database level.
- For real data: add authn/authz (reviewer identity from a token, not a text box), encrypt PII at rest,
  redact PII from prompts/logs, and use a model endpoint covered by the bank's data-processing terms.

## Productionisation

Run orchestration on a durable queue/worker (e.g. BullMQ or Temporal) with LangGraph checkpointing so runs
survive restarts and humans can resume paused runs · SSO + RBAC with four-eyes on rejections · migrations
(not init scripts) · structured logs, metrics and traces (agent latency, retry/failure rates, override
rate) · real document and screening integrations · idempotency keys on actions · containerise all services
with CI (typecheck, tests, audit) · secrets manager · rate limiting and per-tenant quotas.

## How autonomy could be increased safely

1. **Today:** recommend-only; humans authorise everything (mode A).
2. **Shadow mode:** run mode B in parallel with human decisions and record agreement, with no effect on customers.
3. **Narrow auto-approval:** enable auto-execute only for the cleanest segment (e.g. low-risk, all documents
   verified), with a high threshold, a daily volume cap and a kill switch. Rejections and refers stay human.
4. **Measure and sample:** track override and disagreement rates and calibrate confidence against outcomes; a
   random sample of auto-decisions goes to QA review. Any drift automatically drops the system back to mode A.
5. **Widen gradually** by changing only `policy.ts` thresholds/segments, which is reviewable and versioned.
   Guardrails for sanctions and degraded runs are never relaxed.

## AI tools used and decisions

- **Claude Code** (Claude Sonnet 5.5) was used for scaffolding, implementation and tests, and Claude helped
  read the brief and propose the design.

> **TODO (author to complete before submitting):** the brief asks you to state which architectural and
> implementation decisions *you* made personally. I can't know that, so I have left it for you to write.
> Examples of decisions to consider claiming or discussing: the stack choices, parallel specialists + supervisor,
> the recommendation/action separation, guardrails over the LLM, the two autonomy modes, and the
> degrade-to-refer failure policy.

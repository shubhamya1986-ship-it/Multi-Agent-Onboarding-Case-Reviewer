import cors from 'cors';
import express, { type ErrorRequestHandler, type RequestHandler } from 'express';
import { ApprovalDecisionRequestSchema, StartReviewRequestSchema } from '@onboarding/shared';
import { ZodError } from 'zod';
import { ActionError, decideAction } from './orchestrator/actions';
import { CaseNotFoundError, startReview, type StartReviewDeps } from './orchestrator/review';

/** Express 4 does not catch rejected promises from async handlers; forward them to the error middleware. */
const wrap = (fn: RequestHandler): RequestHandler => (req, res, next) => {
  Promise.resolve(fn(req, res, next)).catch(next);
};

const isUuid = (v: string) => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);

export function createApp(deps: StartReviewDeps, opts: { frontendOrigin: string }) {
  const app = express();
  app.use(cors({ origin: opts.frontendOrigin }));
  app.use(express.json({ limit: '100kb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, agents: deps.llm?.name ?? 'mock' });
  });

  app.get('/api/cases', wrap(async (_req, res) => {
    res.json(await deps.repo.listCases());
  }));

  app.get('/api/cases/:id', wrap(async (req, res) => {
    const id = String(req.params.id);
    const c = isUuid(id) ? await deps.repo.getCase(id) : null;
    if (!c) { res.status(404).json({ error: 'case not found' }); return; }
    res.json(c);
  }));

  // Starts a review and returns immediately; clients poll GET /api/reviews/:id for the trace.
  app.post('/api/reviews', wrap(async (req, res) => {
    const body = StartReviewRequestSchema.parse(req.body);
    const { runId, done } = await startReview(deps, body);
    void done; // never rejects: failures are recorded on the run
    res.status(202).json({ runId });
  }));

  app.get('/api/reviews', wrap(async (req, res) => {
    const caseId = typeof req.query.caseId === 'string' ? req.query.caseId : undefined;
    res.json(await deps.repo.listRuns(caseId));
  }));

  app.get('/api/reviews/:id', wrap(async (req, res) => {
    const id = String(req.params.id);
    const d = isUuid(id) ? await deps.repo.getRunDetail(id) : null;
    if (!d) { res.status(404).json({ error: 'review not found' }); return; }
    res.json(d);
  }));

  app.post('/api/reviews/:runId/actions/:actionId/decision', wrap(async (req, res) => {
    const body = ApprovalDecisionRequestSchema.parse(req.body);
    const runId = String(req.params.runId);
    const actionId = String(req.params.actionId);
    if (!isUuid(runId) || !isUuid(actionId)) throw new ActionError('action not found for this run', 404);
    await decideAction(deps.repo, runId, actionId, body);
    res.json(await deps.repo.getRunDetail(runId));
  }));

  const onError: ErrorRequestHandler = (err, _req, res, _next) => {
    // Duck-typed: zod can be loaded twice (shared pkg + backend), which breaks instanceof.
    if (err instanceof ZodError || err?.name === 'ZodError') { res.status(400).json({ error: 'invalid request', issues: err.issues }); return; }
    if (err instanceof ActionError) { res.status(err.status).json({ error: err.message }); return; }
    if (err instanceof CaseNotFoundError) { res.status(404).json({ error: err.message }); return; }
    console.error(err);
    res.status(500).json({ error: 'internal error' });
  };
  app.use(onError);
  return app;
}

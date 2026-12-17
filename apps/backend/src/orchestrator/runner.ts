import type { RunContext } from './context';

export class OutputValidationError extends Error {}

export type ExecResult<T> =
  | { ok: true; value: T; attempts: number }
  | { ok: false; error: string; attempts: number };

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

function withTimeout<T>(p: Promise<T>, ms: number): Promise<T> {
  let t: NodeJS.Timeout;
  const timeout = new Promise<never>((_, rej) => { t = setTimeout(() => rej(new Error(`timed out after ${ms}ms`)), ms); });
  return Promise.race([p, timeout]).finally(() => clearTimeout(t));
}

/**
 * The single place where agent calls happen. Guarantees for EVERY agent:
 *  - bounded time (timeout) and bounded attempts (1 + maxRetries) => defined termination
 *  - each attempt is persisted as an agent_step (trace) and failures are audited
 *  - output must pass the Zod contract; otherwise it is 'incomplete' and retried
 *  - never throws: callers get a typed success/failure and decide how to degrade
 */
export async function executeWithRetry<T>(
  ctx: RunContext,
  agent: string,
  input: unknown,
  call: () => Promise<unknown>,
  parse: (raw: unknown) => T,
): Promise<ExecResult<T>> {
  const maxAttempts = ctx.config.AGENT_MAX_RETRIES + 1;
  let lastError = 'unknown error';

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    const stepId = await ctx.repo.startStep(ctx.runId, agent, attempt, input);
    try {
      const raw = await withTimeout(call(), ctx.config.AGENT_TIMEOUT_MS);
      let value: T;
      try {
        value = parse(raw);
      } catch (e) {
        throw new OutputValidationError(e instanceof Error ? e.message : String(e));
      }
      await ctx.repo.finishStep(stepId, { status: 'succeeded', output: value });
      return { ok: true, value, attempts: attempt };
    } catch (e) {
      lastError = e instanceof Error ? e.message : String(e);
      const incomplete = e instanceof OutputValidationError;
      await ctx.repo.finishStep(stepId, { status: incomplete ? 'incomplete' : 'failed', error: lastError });
      const willRetry = attempt < maxAttempts;
      await ctx.repo.audit({
        caseId: ctx.caseId, runId: ctx.runId, actor: agent,
        eventType: willRetry ? 'agent_retry' : 'agent_failed',
        detail: { attempt, maxAttempts, kind: incomplete ? 'invalid_output' : 'error', error: lastError.slice(0, 500) },
      });
      if (willRetry) await sleep(ctx.config.retryBackoffMs * 2 ** (attempt - 1)); // exponential: 1s, 2s, 4s... (LLM 429/503s need real breathing room)
    }
  }
  return { ok: false, error: lastError, attempts: maxAttempts };
}

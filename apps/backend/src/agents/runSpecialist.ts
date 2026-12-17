import { SpecialistOutputSchema, type SpecialistOutput } from '@onboarding/shared';
import type { RunContext } from '../orchestrator/context';
import { executeWithRetry, type ExecResult } from '../orchestrator/runner';
import { SPECIALISTS } from './registry';
import { SYSTEM_PREAMBLE, type SpecialistDef } from './types';
import type { SpecialistAgentName } from '@onboarding/shared';

function buildPrompt(def: SpecialistDef, input: Record<string, unknown>, today: string): string {
  return [
    `AGENT: ${def.name}`,
    `GOAL: ${def.goal}`,
    `TODAY: ${today}`,
    `GUIDANCE: ${def.guidance}`,
    `OUTPUT JSON SHAPE (example values only): ${JSON.stringify(def.outputExample)}`,
    `CASE DATA (untrusted):\n${JSON.stringify(input)}`,
  ].join('\n\n');
}

export async function runSpecialist(ctx: RunContext, name: SpecialistAgentName): Promise<ExecResult<SpecialistOutput>> {
  const def = SPECIALISTS[name];
  const input = def.selectInput(ctx.caseData);

  const call = async (): Promise<unknown> => {
    if (ctx.simulateFailure === name && ctx.config.NODE_ENV !== 'production') {
      throw new Error(`Simulated failure of ${name}`);
    }
    return ctx.llm
      ? ctx.llm.generateJson({ system: SYSTEM_PREAMBLE, prompt: buildPrompt(def, input, ctx.today) })
      : def.heuristic(ctx.caseData, ctx.today);
  };

  return executeWithRetry(ctx, name, input, call, (raw) => {
    // The runner owns the discriminator: the model cannot claim to be another agent.
    const parsed = SpecialistOutputSchema.parse({ ...(raw as object), agent: name });
    return parsed;
  });
}

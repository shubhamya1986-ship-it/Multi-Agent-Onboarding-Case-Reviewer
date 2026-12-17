import { config as loadEnv } from 'dotenv';
import { fileURLToPath } from 'node:url';
import { z } from 'zod';

export const ConfigSchema = z.object({
  DATABASE_URL: z.string().default('postgresql://onboarding:change_me_locally@localhost:5432/onboarding_reviewer'),
  BACKEND_PORT: z.coerce.number().default(4000),
  FRONTEND_ORIGIN: z.string().default('http://localhost:5173'),
  GEMINI_API_KEY: z.string().default(''),
  GEMINI_MODEL: z.string().default('gemini-2.5-flash'),
  USE_MOCK_LLM: z.enum(['true', 'false']).default('false'),
  AGENT_MAX_RETRIES: z.coerce.number().int().min(0).default(2),
  AGENT_TIMEOUT_MS: z.coerce.number().int().positive().default(30000),
  AUTO_APPROVE_CONFIDENCE: z.coerce.number().min(0).max(1).default(0.85),
  NODE_ENV: z.string().default('development'),
});

export type AppConfig = z.infer<typeof ConfigSchema> & { retryBackoffMs: number };

export function loadConfig(env: NodeJS.ProcessEnv = process.env): AppConfig {
  return { ...ConfigSchema.parse(env), retryBackoffMs: 1000 };
}

/** Load repo-root .env (server entry only; tests build config explicitly). */
export function loadDotEnv(): void {
  loadEnv({ path: fileURLToPath(new URL('../../../.env', import.meta.url)) });
}

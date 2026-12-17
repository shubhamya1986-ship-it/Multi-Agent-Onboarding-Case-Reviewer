import { readFileSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { CaseDataSchema, type Case } from '@onboarding/shared';
import { loadConfig, type AppConfig } from './config';

/** Parses the real seed SQL so tests exercise exactly the data shipped to the database. */
export function loadSeedCases(): Case[] {
  const sql = readFileSync(new URL('../../../db/init/02-seed.sql', import.meta.url), 'utf8');
  return [...sql.matchAll(/VALUES \('(CASE-\d+)', '(\w+)', \$json\$([\s\S]*?)\$json\$\)/g)].map((m) => ({
    id: randomUUID(), reference: m[1]!, scenario: m[2]!,
    caseData: CaseDataSchema.parse(JSON.parse(m[3]!)), createdAt: new Date().toISOString(),
  }));
}

export const testConfig = (over: Partial<AppConfig> = {}): AppConfig => ({
  ...loadConfig({}), retryBackoffMs: 0, AGENT_TIMEOUT_MS: 2000, ...over,
});

import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { CaseDataSchema } from './case';

// Guards against drift between db/init/02-seed.sql and the shared Zod contract.
const sql = readFileSync(new URL('../../../db/init/02-seed.sql', import.meta.url), 'utf8');
const blocks = [...sql.matchAll(/VALUES \('(CASE-\d+)', '(\w+)', \$json\$([\s\S]*?)\$json\$\)/g)];

describe('seed cases', () => {
  it('contains the 5 expected scenarios', () => {
    expect(blocks.map((b) => b[2])).toEqual([
      'clean', 'missing_documents', 'sanction_hit', 'identity_mismatch', 'missing_identity',
    ]);
  });

  it.each(blocks.map((b) => [b[1], b[3]] as const))('%s validates against CaseDataSchema', (_ref, json) => {
    const result = CaseDataSchema.safeParse(JSON.parse(json!));
    expect(result.success, result.success ? '' : JSON.stringify(result.error.issues)).toBe(true);
  });
});

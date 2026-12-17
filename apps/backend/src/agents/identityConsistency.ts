import type { SpecialistDef } from './types';

const normalise = (s: string) =>
  s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9 ]/g, '').replace(/\s+/g, ' ').trim();

export const identityConsistencyAgent: SpecialistDef = {
  name: 'identity_consistency',
  goal: 'Check that the identity document agrees with the applicant details (name, date of birth) and is valid.',
  selectInput: (c) => ({
    declared: { fullName: c.customer.fullName, dateOfBirth: c.customer.dateOfBirth },
    identityDocument: c.identity,
  }),
  outputExample: {
    summary: 'one-sentence finding',
    issues: [{ code: 'NAME_MISMATCH', severity: 'high', message: '...', evidence: 'identity.nameOnDocument' }],
    confidence: 0.9,
    data: { nameMatches: true, dobMatches: true, missingIdentityFields: [], identityExpired: false },
  },
  guidance:
    'nameMatches/dobMatches compare declared vs document values; use null when the document value is absent (cannot be determined). ' +
    'List null identity fields in missingIdentityFields. Minor formatting differences (case, accents, punctuation) are not a mismatch; different spellings of a name ARE. ' +
    'Issue codes: IDENTITY_FIELDS_MISSING, NAME_MISMATCH, DOB_MISMATCH, ID_EXPIRED (all severity high).',
  heuristic: (c, today) => {
    const id = c.identity;
    const missingFields = Object.entries(id).filter(([, v]) => v === null).map(([k]) => k);
    const nameMatches = id.nameOnDocument === null ? null : normalise(id.nameOnDocument) === normalise(c.customer.fullName);
    const dobMatches = id.dateOfBirthOnDocument === null ? null : id.dateOfBirthOnDocument === c.customer.dateOfBirth;
    const identityExpired = id.expiryDate === null ? null : id.expiryDate < today;
    const issues: Record<string, unknown>[] = [];
    if (missingFields.length) issues.push({ code: 'IDENTITY_FIELDS_MISSING', severity: 'high', message: `Identity fields missing: ${missingFields.join(', ')}`, evidence: 'identity' });
    if (nameMatches === false) issues.push({ code: 'NAME_MISMATCH', severity: 'high', message: `Name on document "${id.nameOnDocument}" differs from declared "${c.customer.fullName}"`, evidence: 'identity.nameOnDocument' });
    if (dobMatches === false) issues.push({ code: 'DOB_MISMATCH', severity: 'high', message: `Date of birth on document ${id.dateOfBirthOnDocument} differs from declared ${c.customer.dateOfBirth}`, evidence: 'identity.dateOfBirthOnDocument' });
    if (identityExpired === true) issues.push({ code: 'ID_EXPIRED', severity: 'high', message: `Identity document expired on ${id.expiryDate}`, evidence: 'identity.expiryDate' });
    return {
      summary: issues.length ? `${issues.length} identity issue(s) found.` : 'Identity document is consistent with applicant details.',
      issues, confidence: missingFields.length ? 0.6 : 0.92,
      data: { nameMatches, dobMatches, missingIdentityFields: missingFields, identityExpired },
    };
  },
};

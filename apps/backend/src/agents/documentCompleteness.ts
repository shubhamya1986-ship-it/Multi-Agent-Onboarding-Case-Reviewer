import type { SpecialistDef } from './types';

export const documentCompletenessAgent: SpecialistDef = {
  name: 'document_completeness',
  goal: 'Determine whether every required supporting document is present and still valid.',
  selectInput: (c) => ({ requiredDocuments: c.documents, applicant: c.customer.fullName }),
  outputExample: {
    summary: 'one-sentence finding',
    issues: [{ code: 'DOC_MISSING', severity: 'high', message: '...', evidence: 'documents[1]' }],
    confidence: 0.95,
    data: { missingDocuments: ['proof_of_address'], expiredDocuments: [], completenessScore: 0.67 },
  },
  guidance:
    'List documents with status "missing" in missingDocuments and "expired" in expiredDocuments. ' +
    'completenessScore = provided documents / total documents. A missing identity_document is severity critical; others high (missing) or medium (expired). Use issue codes DOC_MISSING / DOC_EXPIRED.',
  heuristic: (c) => {
    const missing = c.documents.filter((d) => d.status === 'missing').map((d) => d.type);
    const expired = c.documents.filter((d) => d.status === 'expired').map((d) => d.type);
    const provided = c.documents.filter((d) => d.status === 'provided').length;
    const score = c.documents.length ? provided / c.documents.length : 0;
    const issues = [
      ...missing.map((t) => ({
        code: 'DOC_MISSING', severity: t === 'identity_document' ? 'critical' : 'high',
        message: `Required document missing: ${t}`, evidence: `documents.${t}`,
      })),
      ...expired.map((t) => ({
        code: 'DOC_EXPIRED', severity: 'medium', message: `Document expired: ${t}`, evidence: `documents.${t}`,
      })),
    ];
    return {
      summary: issues.length
        ? `${missing.length} missing and ${expired.length} expired document(s).`
        : 'All required documents are provided and valid.',
      issues, confidence: 0.95,
      data: { missingDocuments: missing, expiredDocuments: expired, completenessScore: Number(score.toFixed(2)) },
    };
  },
};

import type { SpecialistDef } from './types';

export const riskIndicatorAgent: SpecialistDef = {
  name: 'risk_indicator',
  goal: 'Identify financial-crime and compliance risk indicators (sanctions, PEP, adverse media, jurisdiction).',
  selectInput: (c) => ({
    screening: c.riskIndicators,
    nationality: c.customer.nationality,
    residenceCountry: c.address.country,
    employment: c.employment,
  }),
  outputExample: {
    summary: 'one-sentence finding',
    issues: [{ code: 'SANCTIONS_HIT', severity: 'critical', message: '...', evidence: 'screening.sanctionsHit' }],
    confidence: 0.95,
    data: { riskLevel: 'low', flags: [] },
  },
  guidance:
    'flags may contain: sanctions_hit, pep_match, adverse_media, high_risk_jurisdiction, income_anomaly. ' +
    'riskLevel: critical if sanctions_hit; high if two or more other flags or pep_match; medium for one flag; else low. ' +
    'Issue codes: SANCTIONS_HIT (critical), PEP_MATCH (high), ADVERSE_MEDIA (high), HIGH_RISK_JURISDICTION (medium), INCOME_ANOMALY (medium).',
  heuristic: (c) => {
    const r = c.riskIndicators;
    const flags: string[] = [];
    const issues: Record<string, unknown>[] = [];
    const add = (flag: string, code: string, severity: string, message: string, evidence: string) => {
      flags.push(flag); issues.push({ code, severity, message, evidence });
    };
    if (r.sanctionsHit) add('sanctions_hit', 'SANCTIONS_HIT', 'critical', 'Applicant matched a sanctions list during screening', 'screening.sanctionsHit');
    if (r.pepMatch) add('pep_match', 'PEP_MATCH', 'high', 'Applicant is or is linked to a politically exposed person', 'screening.pepMatch');
    if (r.adverseMedia) add('adverse_media', 'ADVERSE_MEDIA', 'high', 'Adverse media found', 'screening.adverseMedia');
    if (r.highRiskJurisdiction) add('high_risk_jurisdiction', 'HIGH_RISK_JURISDICTION', 'medium', 'Connected to a high-risk jurisdiction', 'screening.highRiskJurisdiction');
    if (c.employment.type === 'unemployed' && (c.employment.annualIncome ?? 0) > 0) add('income_anomaly', 'INCOME_ANOMALY', 'medium', 'Income declared while unemployed', 'employment');
    const others = flags.filter((f) => f !== 'sanctions_hit');
    const riskLevel = flags.includes('sanctions_hit') ? 'critical'
      : others.includes('pep_match') || others.length >= 2 ? 'high'
      : others.length === 1 ? 'medium' : 'low';
    return {
      summary: flags.length ? `Risk level ${riskLevel}: ${flags.join(', ')}.` : 'No risk indicators found.',
      issues, confidence: 0.95, data: { riskLevel, flags },
    };
  },
};

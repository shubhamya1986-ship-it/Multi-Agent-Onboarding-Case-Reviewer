import type { SpecialistAgentName } from '@onboarding/shared';
import { documentCompletenessAgent } from './documentCompleteness';
import { identityConsistencyAgent } from './identityConsistency';
import { riskIndicatorAgent } from './riskIndicator';
import type { SpecialistDef } from './types';

export const SPECIALISTS: Record<SpecialistAgentName, SpecialistDef> = {
  document_completeness: documentCompletenessAgent,
  identity_consistency: identityConsistencyAgent,
  risk_indicator: riskIndicatorAgent,
};

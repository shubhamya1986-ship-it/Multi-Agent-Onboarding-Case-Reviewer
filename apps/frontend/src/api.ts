import {
  CaseSchema, ReviewDetailDtoSchema,
  type ApprovalDecisionRequest, type Case, type ReviewDetailDto, type StartReviewRequest,
} from '@onboarding/shared';
import { z } from 'zod';

/** Every response is validated with the SAME Zod schemas the backend uses to shape it. */
async function request<T>(path: string, schema: z.ZodType<T>, init?: RequestInit): Promise<T> {
  const res = await fetch(path, { ...init, headers: { 'content-type': 'application/json', ...init?.headers } });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error((body as { error?: string }).error ?? `Request failed (${res.status})`);
  return schema.parse(body);
}

export const api = {
  listCases: (): Promise<Case[]> => request('/api/cases', z.array(CaseSchema)),
  startReview: (req: StartReviewRequest) =>
    request('/api/reviews', z.object({ runId: z.string() }), { method: 'POST', body: JSON.stringify(req) }),
  getReview: (id: string): Promise<ReviewDetailDto> => request(`/api/reviews/${id}`, ReviewDetailDtoSchema),
  decide: (runId: string, actionId: string, d: ApprovalDecisionRequest): Promise<ReviewDetailDto> =>
    request(`/api/reviews/${runId}/actions/${actionId}/decision`, ReviewDetailDtoSchema, { method: 'POST', body: JSON.stringify(d) }),
};

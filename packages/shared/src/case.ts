import { z } from 'zod';

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'expected YYYY-MM-DD');

export const CustomerSchema = z.object({
  fullName: z.string().min(1),
  dateOfBirth: isoDate,
  nationality: z.string().length(2),
  email: z.string().email(),
  phone: z.string(),
});

// Every field nullable: "missing identity details" is a valid *input*, not a parse error.
// Agents must reason about absence; the schema must not reject it.
export const IdentitySchema = z.object({
  documentType: z.enum(['passport', 'national_id', 'driving_licence']).nullable(),
  documentNumber: z.string().nullable(),
  nameOnDocument: z.string().nullable(),
  dateOfBirthOnDocument: isoDate.nullable(),
  issuingCountry: z.string().length(2).nullable(),
  expiryDate: isoDate.nullable(),
});

export const AddressSchema = z.object({
  line1: z.string(),
  city: z.string(),
  postcode: z.string(),
  country: z.string().length(2),
});

export const EmploymentSchema = z.object({
  type: z.enum(['employed', 'self_employed', 'company_director', 'unemployed', 'retired']),
  employerName: z.string().nullable(),
  occupation: z.string().nullable(),
  annualIncome: z.number().nonnegative().nullable(),
});

export const DocumentTypeSchema = z.enum(['identity_document', 'proof_of_address', 'proof_of_income']);
export const DocumentStatusSchema = z.enum(['provided', 'missing', 'expired']);

export const SupportingDocumentSchema = z.object({
  type: DocumentTypeSchema,
  status: DocumentStatusSchema,
});

export const RiskIndicatorsInputSchema = z.object({
  sanctionsHit: z.boolean(),
  pepMatch: z.boolean(),
  adverseMedia: z.boolean(),
  highRiskJurisdiction: z.boolean(),
  notes: z.array(z.string()),
});

export const CaseDataSchema = z.object({
  customer: CustomerSchema,
  identity: IdentitySchema,
  address: AddressSchema,
  employment: EmploymentSchema,
  documents: z.array(SupportingDocumentSchema),
  riskIndicators: RiskIndicatorsInputSchema,
});

export const CaseSchema = z.object({
  id: z.string().uuid(),
  reference: z.string(),
  scenario: z.string(),
  caseData: CaseDataSchema,
  createdAt: z.string(),
});

export type CaseData = z.infer<typeof CaseDataSchema>;
export type Case = z.infer<typeof CaseSchema>;

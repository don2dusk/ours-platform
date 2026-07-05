import type { APIGatewayProxyEventV2 } from "aws-lambda";

// ─── Enums ───────────────────────────────────────────────────────────────────

export type UserRole = "admin" | "facilitator" | "contributor" | "viewer";

export type UserStatus = "active" | "suspended" | "pending_verification";

export type StoryStatus =
  | "draft"
  | "submitted"
  | "in_extraction"
  | "pending_review"
  | "archive_ready"
  | "needs_development"
  | "rejected"
  | "archived";

export type GateVerdict = "pass" | "fail" | "partial";

export type AgentSessionStatus =
  | "pending"
  | "running"
  | "completed"
  | "failed"
  | "cancelled";

export type TagSource = "agent" | "manual" | "import";

export type UrbanRural = "urban" | "rural" | "peri-urban" | "mixed";

export type Sector =
  | "health"
  | "housing"
  | "infrastructure"
  | "culture"
  | "education"
  | "other";

// ─── HTTP ────────────────────────────────────────────────────────────────────

export interface LambdaResponse {
  statusCode: number;
  body: string;
  headers?: Record<string, string>;
}

export interface AuthenticatedEvent extends APIGatewayProxyEventV2 {
  user?: JwtPayload;
}

// ─── JWT ─────────────────────────────────────────────────────────────────────

export interface JwtPayload {
  sub: string;
  role: UserRole;
  email: string;
  iat: number;
  exp: number;
}

// ─── Auth DTOs ───────────────────────────────────────────────────────────────

export interface RegisterBody {
  email: string;
  password: string;
  fullName: string;
  discipline?: string;
  yearsOfPractice?: number;
  country?: string;
  community?: string;
  urbanRural?: UrbanRural;
}

export interface LoginBody {
  email: string;
  password: string;
}

export interface RefreshBody {
  refreshToken: string;
}

export interface VerifyEmailBody {
  token: string;
}

export interface ForgotPasswordBody {
  email: string;
}

export interface ResetPasswordBody {
  token: string;
  newPassword: string;
}

export interface AuthTokenResponse {
  accessToken: string;
  refreshToken: string;
  expiresIn: number;
}

// ─── Story DTOs ───────────────────────────────────────────────────────────────

export interface CreateStoryBody {
  title?: string;
  culturalPrinciple?: string;
  provenance?: string;
  sector?: Sector;
  country?: string;
  community?: string;
  urbanRural?: UrbanRural;
  consentGiven?: boolean;
}

export interface UpdateStoryBody {
  title?: string;
  culturalPrinciple?: string;
  provenance?: string;
  sector?: Sector;
  country?: string;
  community?: string;
  urbanRural?: UrbanRural;
  consentGiven?: boolean;
}

export interface StoryListFilters {
  status?: StoryStatus;
  sector?: Sector;
  country?: string;
  gatesAllPassed?: boolean;
  page?: number;
  limit?: number;
  mine?: boolean;
}

export interface StoryResponse {
  id: string;
  contributorId: string;
  createdBy: string;
  status: StoryStatus;
  title: string | null;
  culturalPrinciple: string | null;
  provenance: string | null;
  sector: string | null;
  country: string | null;
  community: string | null;
  urbanRural: string | null;
  consentGiven: boolean;
  consentAt: Date | null;
  submittedAt: Date | null;
  archivedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
  documentName: string | null;
  hasDocument: boolean;
}

export interface UploadDocumentBody {
  key: string;      // S3 object key returned by upload-url endpoint
  fileName: string; // original file name for display and MIME detection
}

// ─── Contributor DTOs ─────────────────────────────────────────────────────────

export interface UpdateContributorBody {
  discipline?: string;
  yearsOfPractice?: number;
  country?: string;
  community?: string;
  urbanRural?: UrbanRural;
}

// ─── Co-author DTOs ───────────────────────────────────────────────────────────

export interface AddCoAuthorBody {
  name: string;
  role?: string;
  contact?: string;
}

// ─── Extraction / Agent ───────────────────────────────────────────────────────

export interface GateResult {
  verdict: GateVerdict;
  reasoning: string;
  confidence: number;
}

export interface GateEvaluationResult {
  namedPrinciple: GateResult;
  replicableProblem: GateResult;
  demonstrableOutcome: GateResult;
  overallConfidence: number;
}

export interface ExtractionFields {
  m1Name?: string;
  m1Discipline?: string;
  m1Years?: number;
  m2Location?: string;
  m3Sector?: string;
  s1SpaceDescription?: string;
  s2ProblemStatement?: string;
  s2AcutelyFeltBy?: string;
  st1CulturalPrinciple?: string;
  st2Provenance?: string;
  sol1WhatWasBuilt?: string;
  sol2Outcome?: string;
  sy1Replicable?: boolean;
  sy1ReplicationConditions?: string;
  sy2TransferableKnowledge?: string;
  c1AdditionalCredits?: AddCoAuthorBody[];
  c2Consent?: boolean;
}

export interface ExtractionResult {
  extraction: ExtractionFields;
  gates: GateEvaluationResult;
  confidence: number;
}

// ─── Admin DTOs ───────────────────────────────────────────────────────────────

export interface UpdateUserRoleBody {
  role: UserRole;
}

export interface UpdateUserStatusBody {
  status: UserStatus;
}

export interface AuditLogFilters {
  userId?: string;
  entityType?: string;
  entityId?: string;
  action?: string;
  from?: string;
  to?: string;
  page?: number;
  limit?: number;
}

// ─── Audit ────────────────────────────────────────────────────────────────────

export interface AuditLogEntry {
  userId?: string | null;
  action: string;
  entityType: string;
  entityId?: string;
  oldValues?: object;
  newValues?: object;
  ipAddress?: string;
  userAgent?: string;
  requestId?: string;
}

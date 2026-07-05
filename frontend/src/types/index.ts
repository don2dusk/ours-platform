export type UserRole = 'admin' | 'facilitator' | 'contributor' | 'viewer'

export interface User {
  id: string
  email: string
  fullName: string
  role: UserRole
  status: string
  emailVerifiedAt: string | null
  lastLoginAt: string | null
  createdAt: string
}

export type Sector =
  | 'health' | 'housing' | 'infrastructure' | 'culture'
  | 'education' | 'nutrition' | 'history' | 'research'
  | 'architecture' | 'ecology' | 'other'

export type StoryStatus =
  | 'draft' | 'submitted' | 'in_extraction' | 'pending_review'
  | 'archive_ready' | 'needs_development' | 'rejected' | 'archived'

export interface Contributor {
  id: string
  userId: string
  discipline: string | null
  yearsOfPractice: number | null
  country: string | null
  community: string | null
  urbanRural: string | null
  user: User
}

export interface Story {
  id: string
  contributorId: string
  createdBy: string
  status: StoryStatus
  title: string | null
  culturalPrinciple: string | null
  provenance: string | null
  sector: Sector | null
  country: string | null
  community: string | null
  consentGiven: boolean
  submittedAt: string | null
  archivedAt: string | null
  createdAt: string
  updatedAt: string
  featuredImageUrl?: string | null
  contributor?: Contributor
  extraction?: StoryExtraction
  tags?: StoryTag[]
  coAuthors?: CoAuthor[]
  views?: number
  likes?: number
  commentsCount?: number
  likedByMe?: boolean
  bookmarkedByMe?: boolean
  documentName?: string | null
  hasDocument?: boolean
}

export type GateVerdict = 'pass' | 'fail' | 'partial'

export interface GateReasoning {
  verdict: string
  reasoning: string
  confidence: number
}

export interface ExtractionGateReasoning {
  namedPrinciple: GateReasoning
  replicableProblem: GateReasoning
  demonstrableOutcome: GateReasoning
  overallConfidence: number
}

export interface StoryExtraction {
  id: string
  storyId: string
  // Context (M1–M3)
  m1Name: string | null
  m1Discipline: string | null
  m1Years: number | null
  m2Location: string | null
  m3Sector: string | null
  // Spaces
  s1SpaceDescription: string | null
  s2ProblemStatement: string | null
  s2AcutelyFeltBy: string | null
  // Story
  st1CulturalPrinciple: string | null
  st2Provenance: string | null
  // Solution
  sol1WhatWasBuilt: string | null
  sol2Outcome: string | null
  // System
  sy1Replicable: boolean | null
  sy1ReplicationConditions: string | null
  sy2TransferableKnowledge: string | null
  // Closing
  c1AdditionalCredits: Array<{ name: string; role: string; contact?: string }>
  c2Consent: boolean | null
  // Gate verdicts
  gateNamedPrinciple: GateVerdict | null
  gateReplicableProblem: GateVerdict | null
  gateDemonstrableOutcome: GateVerdict | null
  gatesAllPassed: boolean | null
  // Enriched response fields
  storyStatus?: string
  gateReasoning?: ExtractionGateReasoning | null
  createdAt: string
  updatedAt: string
}

// Public-facing 4S analysis narrative (no gate verdicts / review reasoning).
export interface StoryAnalysis {
  m1Discipline: string | null
  m2Location: string | null
  m3Sector: string | null
  s1SpaceDescription: string | null
  s2ProblemStatement: string | null
  s2AcutelyFeltBy: string | null
  st1CulturalPrinciple: string | null
  st2Provenance: string | null
  sol1WhatWasBuilt: string | null
  sol2Outcome: string | null
  sy1Replicable: boolean | null
  sy1ReplicationConditions: string | null
  sy2TransferableKnowledge: string | null
}

export interface StoryTag {
  id: string
  tagKey: string
  tagValue: string
  tagSource: string
}

export interface CoAuthor {
  id: string
  name: string
  role: string | null
  credit_confirmed: boolean
}

export interface Comment {
  id: string
  storyId: string
  userId: string
  body: string
  createdAt: string
  user: { id: string; fullName: string; role: UserRole }
}

export interface AgentSession {
  id: string
  storyId: string
  status: 'pending' | 'running' | 'completed' | 'failed'
  modelId: string
  tokensUsed: number | null
  startedAt: string | null
  completedAt: string | null
  gateResults: ExtractionGateReasoning | null
  errorMessage: string | null
}

export interface PaginatedResponse<T> {
  data: T[]
  total: number
  page: number
  limit: number
  hasMore: boolean
}

export interface StoryCounts {
  all: number
  [sector: string]: number
}

export type SortMode = 'most_viral' | 'newest' | 'oldest'
export type ViewMode = 'masonry' | 'focused'

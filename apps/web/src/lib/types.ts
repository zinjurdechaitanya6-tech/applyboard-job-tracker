export type ApplicationStage =
  | 'SAVED'
  | 'APPLIED'
  | 'OA'
  | 'SCREEN'
  | 'TECH'
  | 'HM'
  | 'OFFER'
  | 'REJECT'
  | 'WITHDRAWN'
  | 'ACCEPTED';

export const ALL_STAGES: ApplicationStage[] = [
  'SAVED',
  'APPLIED',
  'OA',
  'SCREEN',
  'TECH',
  'HM',
  'OFFER',
  'REJECT',
  'WITHDRAWN',
  'ACCEPTED',
];

export const STAGE_LABELS: Record<ApplicationStage, string> = {
  SAVED: 'Saved',
  APPLIED: 'Applied',
  OA: 'OA',
  SCREEN: 'Screen',
  TECH: 'Tech',
  HM: 'HM',
  OFFER: 'Offer',
  REJECT: 'Rejected',
  WITHDRAWN: 'Withdrawn',
  ACCEPTED: 'Accepted',
};

export const STAGE_BADGE_CLASSES: Record<ApplicationStage, string> = {
  SAVED: 'bg-slate-100 text-slate-700',
  APPLIED: 'bg-violet-100 text-violet-700',
  OA: 'bg-amber-100 text-amber-800',
  SCREEN: 'bg-sky-100 text-sky-700',
  TECH: 'bg-blue-100 text-blue-700',
  HM: 'bg-indigo-100 text-indigo-700',
  OFFER: 'bg-emerald-100 text-emerald-700',
  REJECT: 'bg-rose-100 text-rose-700',
  WITHDRAWN: 'bg-zinc-100 text-zinc-600',
  ACCEPTED: 'bg-green-100 text-green-800',
};

export interface User {
  id: string;
  email: string;
  name: string;
  weeklyGoal: number;
}

export interface Company {
  id: string;
  name: string;
  normalizedName: string;
}

export interface Contact {
  id: string;
  name: string;
  email?: string | null;
  phone?: string | null;
  roleTitle?: string | null;
  linkedinUrl?: string | null;
  notes?: string | null;
  company?: Company | null;
}

export interface Note {
  id: string;
  content: string;
  createdAt: string;
}

export type DocumentKind = 'RESUME' | 'COVER_LETTER' | 'PORTFOLIO' | 'OTHER';

export const ALL_DOCUMENT_KINDS: DocumentKind[] = [
  'RESUME',
  'COVER_LETTER',
  'PORTFOLIO',
  'OTHER',
];

export const DOCUMENT_KIND_LABELS: Record<DocumentKind, string> = {
  RESUME: 'Resume',
  COVER_LETTER: 'Cover Letter',
  PORTFOLIO: 'Portfolio',
  OTHER: 'Other',
};

export interface DocumentRecord {
  id: string;
  kind: DocumentKind;
  originalName: string;
  mimeType: string;
  sizeBytes: number;
  createdAt: string;
}

export interface TaskRecord {
  id: string;
  applicationId?: string | null;
  title: string;
  description?: string | null;
  kind: string;
  dueAt?: string | null;
  completed: boolean;
  reminderSentAt?: string | null;
  application?: { id: string; role: string; company: Company } | null;
}

export interface ApplicationRecord {
  id: string;
  role: string;
  stage: ApplicationStage;
  statusNote?: string | null;
  location?: string | null;
  source?: string | null;
  url?: string | null;
  salaryNotes?: string | null;
  jobDescription?: string | null;
  extractedSkills: string[];
  tags: string[];
  appliedAt?: string | null;
  respondedAt?: string | null;
  followUpAt?: string | null;
  stageUpdatedAt: string;
  createdAt: string;
  company: Company;
  contact?: Contact | null;
  tasks?: TaskRecord[];
  notes?: Note[];
  documents?: DocumentRecord[];
  _count?: { tasks: number; notes: number; documents: number };
}

export interface ReportsSummary {
  total: number;
  funnel: Record<ApplicationStage, number>;
  responseRate: number;
  offerRate: number;
  avgTimeToResponseDays: number | null;
  perWeek: { week: string; count: number }[];
}

export interface KeywordResult {
  source: string;
  keywords: string[];
  matchScore: number | null;
  matchedKeywords: string[];
  missingKeywords: string[];
  disclaimer: string;
}

export interface TailorResult {
  source: string;
  tailoredResume: string;
  suggestions: string[];
  disclaimer: string;
}

export type JobSource =
  | "greenhouse"
  | "lever"
  | "ashby"
  | "remotive"
  | "arbeitnow"
  | "naukri"
  | "hirist"
  | "manual";

export type ApplyMode =
  | "dry_run"
  | "email_outreach"
  | "browser_assisted"
  | "both";

export type EmailTone = "polite" | "confident" | "spicy";

export type ApplicationStatus =
  | "matched"
  | "queued"
  | "applied"
  | "needs_review"
  | "failed"
  | "skipped";

export interface ExperienceEntry {
  title: string;
  company: string;
  duration?: string;
}

export interface CandidateProfile {
  id: string;
  fullName: string;
  email: string;
  phone: string;
  location: string;
  linkedinUrl: string;
  githubUrl: string;
  portfolioUrl: string;
  headline: string;
  yearsExperience: number | null;
  skills: string[];
  roles: string[];
  summary: string;
  experience: ExperienceEntry[];
  rawText: string;
  resumeFileName: string;
  resumeFilePath: string;
  updatedAt: string;
}

export interface BoardConfig {
  provider: "greenhouse" | "lever" | "ashby";
  slug: string;
  name: string;
}

export interface AppSettings {
  roleQuery: string;
  keywords: string[];
  where: string;
  minScore: number;
  autoApplyEnabled: boolean;
  maxAutoApplyPerRun: number;
  applyMode: ApplyMode;
  tone: EmailTone;
  customBoards: BoardConfig[];
  smtpHost: string;
  smtpPort: number;
  smtpUser: string;
  smtpPass: string;
  smtpFrom: string;
  geminiApiKey: string;
  openaiApiKey: string;
}

export interface JobPosting {
  id: string;
  externalId: string;
  source: JobSource;
  company: string;
  companySlug: string;
  title: string;
  location: string;
  remote: boolean;
  department: string | null;
  salary: string | null;
  postedAt: string | null;
  applyUrl: string;
  descriptionHtml: string;
  descriptionText: string;
  contactEmail: string | null;
  hiringRole: string;
}

export interface MatchBreakdown {
  skillsScore: number;
  roleScore: number;
  experienceScore: number;
  locationScore: number;
  semanticScore: number;
}

export interface MatchResult {
  jobId: string;
  score: number;
  eligible: boolean;
  breakdown: MatchBreakdown;
  matchedSkills: string[];
  missingSkills: string[];
  reasons: string[];
  method: "hybrid-local" | "gemini" | "openai";
}

export interface MatchedJob extends JobPosting {
  match: MatchResult;
  application?: ApplicationRecord | null;
}

export interface ApplicationRecord {
  id: string;
  jobId: string;
  company: string;
  title: string;
  source: JobSource;
  applyUrl: string;
  matchScore: number;
  status: ApplicationStatus;
  applyMethod: string;
  recipient: string | null;
  draftSubject: string;
  draftBody: string;
  notes: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface SourceStats {
  source: string;
  name: string;
  scannedBoards: number;
  fetchedJobs: number;
  error?: string;
}

export type FieldFillStatus =
  | "filled_from_profile"
  | "filled_from_resume"
  | "flagged_unknown"
  | "provided_by_human"
  | "skipped_optional";

export interface FieldFill {
  fieldKey: string;
  label: string;
  selector: string;
  inputType: string;
  required: boolean;
  status: FieldFillStatus;
  value: string | null;
  sourcePath: string | null;
  reason?: string;
}

export type BrowserChallengeType =
  | "none"
  | "captcha"
  | "otp"
  | "login_required";

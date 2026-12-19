import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import type {
  AppSettings,
  ApplicationRecord,
  BoardConfig,
  CandidateProfile,
  JobPosting,
  MatchResult,
} from "./types";

const DATA_DIR = path.join(process.cwd(), "data");
const RESUME_DIR = path.join(DATA_DIR, "resumes");
const DB_PATH = path.join(DATA_DIR, "antijob.db");

/**
 * Seed list of Greenhouse, Lever, and Ashby boards including companies hiring in
 * Bengaluru / India as well as global remote-friendly engineering teams.
 * You can add/remove slugs anytime in Settings if a company moves its ATS board.
 */
export const DEFAULT_BOARDS: BoardConfig[] = [
  // India / Bengaluru-hiring Greenhouse boards
  { provider: "greenhouse", slug: "ethoslife", name: "Ethos Life" },
  { provider: "greenhouse", slug: "6sense", name: "6sense" },
  { provider: "greenhouse", slug: "smartsheet", name: "Smartsheet" },
  { provider: "greenhouse", slug: "couchbase", name: "Couchbase" },
  { provider: "greenhouse", slug: "enterpret", name: "Enterpret" },
  { provider: "greenhouse", slug: "project44", name: "project44" },
  { provider: "greenhouse", slug: "miq", name: "MiQ" },
  { provider: "greenhouse", slug: "stripe", name: "Stripe" },
  { provider: "greenhouse", slug: "figma", name: "Figma" },
  { provider: "greenhouse", slug: "vercel", name: "Vercel" },
  // India / Bengaluru-hiring Ashby boards
  { provider: "ashby", slug: "aiprise", name: "AiPrise" },
  { provider: "ashby", slug: "avoca", name: "Avoca" },
  { provider: "ashby", slug: "smallest", name: "Smallest.ai" },
  { provider: "ashby", slug: "headout", name: "Headout" },
  { provider: "ashby", slug: "commure", name: "Commure" },
  { provider: "ashby", slug: "linear", name: "Linear" },
  { provider: "ashby", slug: "notion", name: "Notion" },
  // India / Bengaluru-hiring Lever boards
  { provider: "lever", slug: "kong", name: "Kong" },
  { provider: "lever", slug: "hevodata", name: "Hevo Data" },
  { provider: "lever", slug: "zscaler", name: "Zscaler" },
  { provider: "lever", slug: "plaid", name: "Plaid" },
];

export const DEFAULT_SETTINGS: AppSettings = {
  roleQuery: "Software Engineer",
  keywords: ["software engineer", "full stack", "backend", "frontend", "ai"],
  where: "remote",
  minScore: 80,
  autoApplyEnabled: false,
  maxAutoApplyPerRun: 5,
  applyMode: "dry_run",
  tone: "confident",
  customBoards: DEFAULT_BOARDS,
  smtpHost: process.env.SMTP_HOST || "smtp.gmail.com",
  smtpPort: Number(process.env.SMTP_PORT || 465),
  smtpUser: process.env.SMTP_USER || "",
  smtpPass: process.env.SMTP_PASS || "",
  smtpFrom: process.env.SMTP_FROM || "",
  geminiApiKey: process.env.GEMINI_API_KEY || "",
  openaiApiKey: process.env.OPENAI_API_KEY || "",
};

let dbInstance: DatabaseSync | null = null;

export function ensureDataDirs(): { dataDir: string; resumeDir: string } {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.mkdirSync(RESUME_DIR, { recursive: true });
  return { dataDir: DATA_DIR, resumeDir: RESUME_DIR };
}

export function getDb(): DatabaseSync {
  if (dbInstance) return dbInstance;
  ensureDataDirs();
  const db = new DatabaseSync(DB_PATH);
  db.exec(`
    CREATE TABLE IF NOT EXISTS profiles (
      id TEXT PRIMARY KEY,
      json TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS settings (
      key TEXT PRIMARY KEY,
      json TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS jobs (
      id TEXT PRIMARY KEY,
      source TEXT NOT NULL,
      company TEXT NOT NULL,
      title TEXT NOT NULL,
      job_json TEXT NOT NULL,
      match_json TEXT,
      score REAL DEFAULT 0,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS applications (
      id TEXT PRIMARY KEY,
      job_id TEXT NOT NULL UNIQUE,
      company TEXT NOT NULL,
      title TEXT NOT NULL,
      source TEXT NOT NULL,
      apply_url TEXT NOT NULL,
      match_score REAL NOT NULL,
      status TEXT NOT NULL,
      apply_method TEXT NOT NULL,
      recipient TEXT,
      draft_subject TEXT NOT NULL,
      draft_body TEXT NOT NULL,
      notes TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
  `);
  dbInstance = db;
  return db;
}

export function saveProfile(profile: CandidateProfile): void {
  const db = getDb();
  const stmt = db.prepare(`
    INSERT INTO profiles (id, json, updated_at)
    VALUES (?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET json = excluded.json, updated_at = excluded.updated_at
  `);
  stmt.run("active", JSON.stringify(profile), profile.updatedAt);
}

export function getActiveProfile(): CandidateProfile | null {
  const db = getDb();
  const row = db
    .prepare("SELECT json FROM profiles WHERE id = ?")
    .get("active") as { json: string } | undefined;
  if (!row) return null;
  try {
    return JSON.parse(row.json) as CandidateProfile;
  } catch {
    return null;
  }
}

export function getSettings(): AppSettings {
  const db = getDb();
  const row = db
    .prepare("SELECT json FROM settings WHERE key = ?")
    .get("default") as { json: string } | undefined;
  if (!row) return DEFAULT_SETTINGS;
  try {
    const parsed = JSON.parse(row.json) as Partial<AppSettings>;
    return {
      ...DEFAULT_SETTINGS,
      ...parsed,
      customBoards:
        parsed.customBoards && parsed.customBoards.length > 0
          ? parsed.customBoards
          : DEFAULT_BOARDS,
    };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export function saveSettings(partial: Partial<AppSettings>): AppSettings {
  const current = getSettings();
  const merged: AppSettings = {
    ...current,
    ...partial,
  };
  const db = getDb();
  db.prepare(
    `INSERT INTO settings (key, json, updated_at)
     VALUES (?, ?, ?)
     ON CONFLICT(key) DO UPDATE SET json = excluded.json, updated_at = excluded.updated_at`
  ).run("default", JSON.stringify(merged), new Date().toISOString());
  return merged;
}

export function upsertMatchedJobs(
  items: Array<{ job: JobPosting; match: MatchResult }>
): void {
  const db = getDb();
  const now = new Date().toISOString();
  const stmt = db.prepare(`
    INSERT INTO jobs (id, source, company, title, job_json, match_json, score, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET
      job_json = excluded.job_json,
      match_json = excluded.match_json,
      score = excluded.score,
      updated_at = excluded.updated_at
  `);
  for (const { job, match } of items) {
    stmt.run(
      job.id,
      job.source,
      job.company,
      job.title,
      JSON.stringify(job),
      JSON.stringify(match),
      match.score,
      now
    );
  }
}

export function getStoredJob(
  jobId: string
): { job: JobPosting; match: MatchResult | null } | null {
  const db = getDb();
  const row = db
    .prepare("SELECT job_json, match_json FROM jobs WHERE id = ?")
    .get(jobId) as { job_json: string; match_json: string | null } | undefined;
  if (!row) return null;
  return {
    job: JSON.parse(row.job_json) as JobPosting,
    match: row.match_json ? (JSON.parse(row.match_json) as MatchResult) : null,
  };
}

export function listStoredJobs(limit = 100): Array<{
  job: JobPosting;
  match: MatchResult | null;
}> {
  const db = getDb();
  const rows = db
    .prepare(
      "SELECT job_json, match_json FROM jobs ORDER BY score DESC, updated_at DESC LIMIT ?"
    )
    .all(limit) as Array<{ job_json: string; match_json: string | null }>;
  return rows.map((r) => ({
    job: JSON.parse(r.job_json) as JobPosting,
    match: r.match_json ? (JSON.parse(r.match_json) as MatchResult) : null,
  }));
}

export function getApplicationByJobId(jobId: string): ApplicationRecord | null {
  const db = getDb();
  const row = db
    .prepare("SELECT * FROM applications WHERE job_id = ?")
    .get(jobId) as Record<string, unknown> | undefined;
  return row ? mapAppRow(row) : null;
}

export function listApplications(): ApplicationRecord[] {
  const db = getDb();
  const rows = db
    .prepare("SELECT * FROM applications ORDER BY updated_at DESC")
    .all() as Array<Record<string, unknown>>;
  return rows.map(mapAppRow);
}

export function upsertApplication(app: ApplicationRecord): ApplicationRecord {
  const db = getDb();
  db.prepare(`
    INSERT INTO applications (
      id, job_id, company, title, source, apply_url, match_score,
      status, apply_method, recipient, draft_subject, draft_body, notes,
      created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(job_id) DO UPDATE SET
      status = excluded.status,
      apply_method = excluded.apply_method,
      recipient = excluded.recipient,
      draft_subject = excluded.draft_subject,
      draft_body = excluded.draft_body,
      notes = excluded.notes,
      updated_at = excluded.updated_at
  `).run(
    app.id,
    app.jobId,
    app.company,
    app.title,
    app.source,
    app.applyUrl,
    app.matchScore,
    app.status,
    app.applyMethod,
    app.recipient,
    app.draftSubject,
    app.draftBody,
    app.notes,
    app.createdAt,
    app.updatedAt
  );
  return app;
}

function mapAppRow(row: Record<string, unknown>): ApplicationRecord {
  return {
    id: String(row.id),
    jobId: String(row.job_id),
    company: String(row.company),
    title: String(row.title),
    source: String(row.source) as ApplicationRecord["source"],
    applyUrl: String(row.apply_url),
    matchScore: Number(row.match_score),
    status: String(row.status) as ApplicationRecord["status"],
    applyMethod: String(row.apply_method),
    recipient: row.recipient ? String(row.recipient) : null,
    draftSubject: String(row.draft_subject),
    draftBody: String(row.draft_body),
    notes: row.notes ? String(row.notes) : null,
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
  };
}

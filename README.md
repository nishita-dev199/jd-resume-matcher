# Personal Job-Application Assistant (India + Remote)

A personal, local-first job-search and application assistant built with **Next.js (React + TypeScript)**, **Node.js**, **Playwright**, and local **SQLite** (`data/antijob.db`).

Everything lives in one clean structure (`src/app`, `src/components`, `src/lib`) with no duplicate layers.

---

## Folder Structure

```text
src/
├── app/                     # Next.js App Router React UI & API routes
│   ├── page.tsx             # Dashboard & India/Remote location filter
│   └── api/                 # Backend route handlers (resume, hunt/scan, apply, state, settings, custom JD)
├── components/              # React review UI components (ProfilePanel, JobCard, DraftModal, SettingsModal)
└── lib/                     # Single source of truth for pipeline logic & safety rules
    ├── types.ts             # Shared types (CandidateProfile, AppSettings, JobPosting, ApplicationRecord, FieldFill, BrowserChallengeType)
    ├── config.ts            # Env-only config (DRY_RUN=true default)
    ├── logger.ts            # Structured JSONL logger (data/logs/) with automatic secret redaction
    ├── india.ts             # India city aliases (bengaluru/bangalore, gurugram/gurgaon, delhi/ncr/noida, etc.) + US/EU-only remote filter
    ├── db.ts                # Local SQLite database & default boards/settings
    ├── resume-parser.ts     # Stage 1: PDF/TXT/MD resume extraction -> CandidateProfile
    ├── job-fetcher.ts       # Stage 2: Public Greenhouse, Ashby, Lever, Remotive & Arbeitnow fetchers + India alias pre-filter
    ├── matcher.ts           # Stage 3: JD-to-resume match scorer (0-100%) with India-aware location scoring
    ├── skills-taxonomy.ts   # Skill extraction taxonomy & role templates
    └── apply-engine.ts      # Stages 4-7: Grounded draft email, DRY_RUN guard, Playwright draft pre-fill, FieldFill[] flagging, CAPTCHA/OTP/login pause, screenshots
```

---

## Built-in Safety Rules

1. **Default `DRY_RUN=true`** (`src/lib/config.ts` & `src/lib/apply-engine.ts`): No external email is sent while `DRY_RUN=true`, and browser mode never clicks Submit.
2. **No fabrication** (`src/lib/apply-engine.ts`): LLM prompts include a strict anti-fabrication rule forbidding invented skills, years of experience, CTC, notice period, or employers.
3. **Unknown/missing form fields flagged, never guessed** (`FieldFill` with `status: "flagged_unknown"`).
4. **Never bypass CAPTCHAs, OTPs, or logins**: Playwright detects all three, saves a screenshot to `data/screenshots/`, logs a warning, and pauses for human control.
5. **Secrets in `.env.local` only**: Credentials are read from environment variables and redacted automatically by `src/lib/logger.ts`.
6. **Full step logging & browser screenshots**: JSONL logs in `data/logs/pipeline-YYYY-MM-DD.jsonl` and PNG screenshots in `data/screenshots/`.

---

## Quick Start

```bash
npm install
cp .env.example .env.local
npm run dev
```

Open `http://localhost:3000`.

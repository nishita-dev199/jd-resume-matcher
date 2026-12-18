# AntiJob Personal — Resume Matcher & 80%+ Auto-Apply

A personal, local-first job search autopilot inspired by The Anti Job Board:

1. **Resume Parser**: Upload a PDF/TXT/MD resume or paste text. Extracts contact links, skills, experience, and inferred target roles into a local SQLite database (`data/antijob.db`).
2. **Live Job Board Aggregation**: Fetches live startup & remote postings with full JDs from public **Greenhouse**, **Ashby**, **Lever**, **Remotive**, and **Arbeitnow** APIs.
3. **JD-to-Resume Match Scorer (0–100%)**: Scores every job on skills overlap (`45%`), role alignment (`20%`), keyword/domain match (`20%`), experience fit (`10%`), and location (`5%`), with optional **Gemini** or **OpenAI** semantic blending.
4. **80%+ Auto-Apply Engine**: Any job scoring `>= 80%` (configurable) gets a tailored cold email / cover note and automatically executes according to your chosen mode:
   - **Dry Run**: Drafts and queues eligible applications for 1-click review.
   - **Email Outreach**: Sends the tailored email + attached PDF resume via SMTP / Gmail App Password when a hiring email is available.
   - **Chrome ATS Pre-fill**: Opens the ATS posting in Chrome via `playwright-core`, pre-fills standard fields and uploads your resume PDF, and pauses cleanly for human review/CAPTCHA.

## Quick Start

```bash
npm install
npm run dev
```

Open `http://localhost:3000`.

Optional configuration can be set in `.env.local` (see `.env.example`) or directly in the **Settings** modal inside the app.

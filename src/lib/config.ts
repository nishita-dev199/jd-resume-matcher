import path from "node:path";

function parseBool(raw: string | undefined, fallback: boolean): boolean {
  if (raw === undefined || raw.trim() === "") return fallback;
  return ["1", "true", "yes", "on"].includes(raw.trim().toLowerCase());
}

function parsePort(raw: string | undefined, fallback: number): number {
  const n = Number(raw);
  return Number.isInteger(n) && n > 0 && n <= 65535 ? n : fallback;
}

export interface AppConfig {
  /** Default is DRY_RUN = true so nothing is ever submitted without explicit opt-in. */
  dryRun: boolean;
  chromeExecutablePath: string;
  playwrightHeadless: boolean;
  logDir: string;
  screenshotDir: string;
  minMatchScore: number;
  secrets: {
    geminiApiKey: string;
    openaiApiKey: string;
    smtpHost: string;
    smtpPort: number;
    smtpUser: string;
    smtpPass: string;
    smtpFrom: string;
  };
}

let cachedConfig: AppConfig | null = null;

/**
 * Env-only config loader. Secrets stay in `.env.local` and are never hard-coded or logged.
 */
export function getConfig(forceReload = false): AppConfig {
  if (cachedConfig && !forceReload) return cachedConfig;

  const cwd = process.cwd();
  const minScoreRaw = Number(process.env.MIN_MATCH_SCORE ?? "80");

  cachedConfig = {
    dryRun: parseBool(process.env.DRY_RUN, true),
    chromeExecutablePath: process.env.CHROME_EXECUTABLE_PATH?.trim() || "",
    playwrightHeadless: parseBool(process.env.PLAYWRIGHT_HEADLESS, false),
    logDir: process.env.LOG_DIR?.trim() || path.join(cwd, "data", "logs"),
    screenshotDir:
      process.env.SCREENSHOT_DIR?.trim() || path.join(cwd, "data", "screenshots"),
    minMatchScore:
      Number.isFinite(minScoreRaw) && minScoreRaw >= 0 && minScoreRaw <= 100
        ? minScoreRaw
        : 80,
    secrets: {
      geminiApiKey: process.env.GEMINI_API_KEY?.trim() || "",
      openaiApiKey: process.env.OPENAI_API_KEY?.trim() || "",
      smtpHost: process.env.SMTP_HOST?.trim() || "",
      smtpPort: parsePort(process.env.SMTP_PORT, 587),
      smtpUser: process.env.SMTP_USER?.trim() || "",
      smtpPass: process.env.SMTP_PASS?.trim() || "",
      smtpFrom: process.env.SMTP_FROM?.trim() || "",
    },
  };

  return cachedConfig;
}

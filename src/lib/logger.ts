import fs from "node:fs";
import path from "node:path";
import { getConfig } from "./config";

const SENSITIVE_KEY_PATTERN =
  /(api[-_]?key|pass(word)?|secret|token|authorization|cookie|smtp[-_]?pass|mongo(db)?[-_]?uri)/i;

function getSecretValues(): string[] {
  const { secrets } = getConfig();
  return [secrets.geminiApiKey, secrets.openaiApiKey, secrets.smtpPass].filter(
    (v) => v && v.length >= 6
  );
}

/**
 * Recursively redacts secret keys and literal secret values from log metadata.
 */
export function redactSecrets(value: unknown): unknown {
  if (typeof value === "string") {
    let out = value;
    for (const secret of getSecretValues()) {
      out = out.split(secret).join("[REDACTED]");
    }
    return out;
  }
  if (Array.isArray(value)) {
    return value.map((item) => redactSecrets(item));
  }
  if (value && typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      out[k] = SENSITIVE_KEY_PATTERN.test(k) ? "[REDACTED]" : redactSecrets(v);
    }
    return out;
  }
  return value;
}

export interface LogEntry {
  timestamp: string;
  level: "debug" | "info" | "warn" | "error";
  stage: string;
  runId?: string;
  message: string;
  screenshotPath?: string;
  meta?: Record<string, unknown>;
}

function writeJsonl(entry: LogEntry): void {
  try {
    const { logDir } = getConfig();
    fs.mkdirSync(logDir, { recursive: true });
    const day = entry.timestamp.slice(0, 10);
    fs.appendFileSync(
      path.join(logDir, `pipeline-${day}.jsonl`),
      `${JSON.stringify(entry)}\n`,
      "utf8"
    );
  } catch {
    // Keep app running even if disk log write fails.
  }
}

export function createLogger(stage: string, runId?: string) {
  const emit = (
    level: LogEntry["level"],
    message: string,
    meta?: Record<string, unknown>,
    screenshotPath?: string
  ) => {
    const entry: LogEntry = {
      timestamp: new Date().toISOString(),
      level,
      stage,
      ...(runId ? { runId } : {}),
      message: String(redactSecrets(message)),
      ...(screenshotPath ? { screenshotPath } : {}),
      ...(meta ? { meta: redactSecrets(meta) as Record<string, unknown> } : {}),
    };
    writeJsonl(entry);

    const prefix = `[${entry.timestamp}] [${level.toUpperCase()}] [${stage}]${runId ? ` [${runId.slice(0, 8)}]` : ""}`;
    if (level === "error") console.error(prefix, entry.message, entry.meta ?? "");
    else if (level === "warn") console.warn(prefix, entry.message, entry.meta ?? "");
    else console.log(prefix, entry.message);
  };

  return {
    debug: (m: string, meta?: Record<string, unknown>, shot?: string) => emit("debug", m, meta, shot),
    info: (m: string, meta?: Record<string, unknown>, shot?: string) => emit("info", m, meta, shot),
    warn: (m: string, meta?: Record<string, unknown>, shot?: string) => emit("warn", m, meta, shot),
    error: (m: string, meta?: Record<string, unknown>, shot?: string) => emit("error", m, meta, shot),
  };
}

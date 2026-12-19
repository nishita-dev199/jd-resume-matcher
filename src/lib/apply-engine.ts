import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import nodemailer from "nodemailer";
import { chromium, type Page } from "playwright-core";
import { getConfig } from "./config";
import { createLogger } from "./logger";
import type {
  AppSettings,
  ApplicationRecord,
  BrowserChallengeType,
  CandidateProfile,
  EmailTone,
  FieldFill,
  JobPosting,
  MatchResult,
} from "./types";
import { getApplicationByJobId, upsertApplication } from "./db";

const ANTI_FABRICATION_GUARD =
  "STRICT RULE: NEVER fabricate skills, years of experience, CTC, notice period, employers, or any fact not explicitly present in the candidate background below.";

export async function draftApplicationMessage(params: {
  profile: CandidateProfile;
  job: JobPosting;
  match: MatchResult;
  tone: EmailTone;
  geminiApiKey?: string;
  openaiApiKey?: string;
}): Promise<{ subject: string; body: string }> {
  const { profile, job, match, tone, geminiApiKey, openaiApiKey } = params;

  const firstName = profile.fullName.split(/\s+/)[0] || "there";
  const matchedList =
    match.matchedSkills.length > 0
      ? match.matchedSkills.slice(0, 4).join(", ")
      : profile.skills.slice(0, 4).join(", ");
  const topExp = profile.experience[0]
    ? `${profile.experience[0].title} at ${profile.experience[0].company}`
    : profile.headline || "building production software";

  const fallbackSubject =
    tone === "spicy"
      ? `${job.title} @ ${job.company} — ${match.score}% match (${matchedList || "ready to ship"})`
      : tone === "polite"
        ? `Application for ${job.title} at ${job.company} — ${profile.fullName}`
        : `${job.title} at ${job.company} — ${profile.fullName}`;

  const introLine =
    tone === "spicy"
      ? `I saw the ${job.title} role at ${job.company} and didn't want to sit in an ATS queue—my background is a ${match.score}% match on ${matchedList || "your core stack"}.`
      : tone === "polite"
        ? `I hope you're having a great week. I'm writing to express my strong interest in the ${job.title} position at ${job.company}.`
        : `I'm reaching out about the ${job.title} role at ${job.company}.`;

  const links = [
    profile.linkedinUrl ? `LinkedIn: ${profile.linkedinUrl}` : null,
    profile.githubUrl ? `GitHub: ${profile.githubUrl}` : null,
    profile.portfolioUrl ? `Portfolio: ${profile.portfolioUrl}` : null,
  ]
    .filter(Boolean)
    .join("\n");

  const fallbackBody = [
    `Hi ${job.hiringRole} team,`,
    "",
    introLine,
    "",
    `Most recently, I've been working as ${topExp}. Across my experience${profile.yearsExperience ? ` (${profile.yearsExperience}+ years)` : ""}, I've shipped directly with ${matchedList || "modern web and backend stacks"}—which maps closely to what you're looking for in this role.`,
    "",
    `I'd love to share more or jump on a quick 15-minute chat if you're actively interviewing.`,
    "",
    `Best,`,
    profile.fullName || firstName,
    profile.email || "",
    links,
  ]
    .filter((line) => line !== undefined)
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();

  if (!geminiApiKey && !openaiApiKey) {
    return { subject: fallbackSubject, body: fallbackBody };
  }

  const prompt = `${ANTI_FABRICATION_GUARD}
Write a short, high-signal cold application email (under 140 words) in a "${tone}" tone from ${profile.fullName} to the ${job.hiringRole} at ${job.company} for the "${job.title}" role.
Matched skills: ${matchedList}
Candidate background: ${topExp}. ${profile.summary.slice(0, 400)}
Return strict JSON: {"subject": "...", "body": "..."}`;

  try {
    let raw = "";
    if (geminiApiKey) {
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(geminiApiKey)}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            contents: [{ parts: [{ text: prompt }] }],
            generationConfig: { responseMimeType: "application/json", temperature: 0.5 },
          }),
        }
      );
      if (res.ok) {
        const d = (await res.json()) as {
          candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
        };
        raw = d.candidates?.[0]?.content?.parts?.[0]?.text ?? "";
      }
    } else if (openaiApiKey) {
      const res = await fetch("https://api.openai.com/v1/chat/completions", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${openaiApiKey}`,
        },
        body: JSON.stringify({
          model: "gpt-4o-mini",
          response_format: { type: "json_object" },
          temperature: 0.5,
          messages: [{ role: "user", content: prompt }],
        }),
      });
      if (res.ok) {
        const d = (await res.json()) as {
          choices?: Array<{ message?: { content?: string } }>;
        };
        raw = d.choices?.[0]?.message?.content ?? "";
      }
    }
    if (raw) {
      const parsed = JSON.parse(raw) as { subject?: string; body?: string };
      if (parsed.subject && parsed.body) {
        return { subject: parsed.subject, body: parsed.body };
      }
    }
  } catch {
    // Fallback cleanly
  }
  return { subject: fallbackSubject, body: fallbackBody };
}

async function sendViaSmtp(params: {
  settings: AppSettings;
  profile: CandidateProfile;
  to: string;
  subject: string;
  body: string;
}): Promise<void> {
  const { settings, profile, to, subject, body } = params;
  const transporter = nodemailer.createTransport({
    host: settings.smtpHost,
    port: settings.smtpPort,
    secure: settings.smtpPort === 465,
    auth: {
      user: settings.smtpUser,
      pass: settings.smtpPass,
    },
  });

  const attachments =
    profile.resumeFilePath && fs.existsSync(profile.resumeFilePath)
      ? [{ filename: profile.resumeFileName || "resume.pdf", path: profile.resumeFilePath }]
      : [];

  await transporter.sendMail({
    from: settings.smtpFrom || settings.smtpUser,
    to,
    subject,
    text: body,
    attachments,
  });
}

async function captureBrowserScreenshot(page: Page, jobId: string, label: string): Promise<string | null> {
  try {
    const { screenshotDir } = getConfig();
    const safeJob = jobId.replace(/[^a-z0-9_-]/gi, "_").slice(0, 40);
    const dir = path.join(screenshotDir, safeJob);
    fs.mkdirSync(dir, { recursive: true });
    const filePath = path.join(dir, `${Date.now()}_${label}.png`);
    await page.screenshot({ path: filePath, fullPage: true });
    return filePath;
  } catch {
    return null;
  }
}

async function detectBrowserChallenge(page: Page): Promise<BrowserChallengeType> {
  const captchaCount = await page
    .locator('iframe[src*="recaptcha"], iframe[src*="hcaptcha"], iframe[src*="turnstile"], [class*="captcha" i]')
    .count();
  if (captchaCount > 0) return "captcha";

  const otpCount = await page
    .locator('input[autocomplete="one-time-code"], input[name*="otp" i], input[placeholder*="otp" i]')
    .count();
  if (otpCount > 0) return "otp";

  const pwCount = await page.locator('input[type="password"]').count();
  const bodyText = await page.locator("body").innerText().catch(() => "");
  if (pwCount > 0 && /\b(sign in|log in|login to apply|create an account)\b/i.test(bodyText)) {
    return "login_required";
  }

  return "none";
}

async function prefillAtsInBrowser(params: {
  profile: CandidateProfile;
  job: JobPosting;
  draftBody: string;
}): Promise<{ status: "needs_review" | "applied" | "failed"; note: string; fieldFills?: FieldFill[]; screenshots?: string[] }> {
  const { profile, job, draftBody } = params;
  const log = createLogger("apply-engine:browser");
  const cfg = getConfig();
  const chromePath =
    cfg.chromeExecutablePath ||
    "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";

  if (!fs.existsSync(chromePath)) {
    return {
      status: "needs_review",
      note: `Chrome binary not found at ${chromePath}. Open ${job.applyUrl} manually to finish applying.`,
    };
  }

  let browser;
  const screenshots: string[] = [];
  const fieldFills: FieldFill[] = [];
  try {
    browser = await chromium.launch({
      executablePath: chromePath,
      headless: cfg.playwrightHeadless,
    });
    const page = await browser.newPage();
    await page.goto(job.applyUrl, { waitUntil: "domcontentloaded", timeout: 25000 });
    await page.waitForTimeout(1500);

    const loadedShot = await captureBrowserScreenshot(page, job.id, "01_loaded");
    if (loadedShot) screenshots.push(loadedShot);
    log.info("Opened ATS application page", { url: job.applyUrl }, loadedShot ?? undefined);

    // Respect CAPTCHAs, OTPs, and login walls: never bypass them; pause for human completion.
    const challenge = await detectBrowserChallenge(page);
    if (challenge !== "none") {
      const challengeShot = await captureBrowserScreenshot(page, job.id, `02_paused_${challenge}`);
      if (challengeShot) screenshots.push(challengeShot);
      log.warn(`Paused for human: ${challenge} detected`, { url: job.applyUrl }, challengeShot ?? undefined);
      return {
        status: "needs_review",
        note: `Paused: ${challenge} detected — complete it manually in Chrome. Assistant never bypasses challenges.`,
        fieldFills,
        screenshots,
      };
    }

    const parts = profile.fullName.trim().split(/\s+/);
    const firstName = parts[0] || "";
    const lastName = parts.slice(1).join(" ") || "";

    const fillIfPresent = async (fieldKey: string, label: string, selectors: string[], value: string, sourcePath: string) => {
      for (const sel of selectors) {
        const loc = page.locator(sel).first();
        if ((await loc.count()) > 0 && (await loc.isVisible().catch(() => false))) {
          if (value) {
            await loc.fill(value).catch(() => {});
            fieldFills.push({
              fieldKey,
              label,
              selector: sel,
              inputType: "text",
              required: false,
              status: "filled_from_profile",
              value,
              sourcePath,
            });
          } else {
            fieldFills.push({
              fieldKey,
              label,
              selector: sel,
              inputType: "text",
              required: true,
              status: "flagged_unknown",
              value: null,
              sourcePath,
              reason: `Missing in profile (${sourcePath}) — never guessed`,
            });
          }
          return;
        }
      }
    };

    await fillIfPresent("first_name", "First Name", ['input[name*="first_name" i]', 'input[id*="first_name" i]', 'input[placeholder*="First name" i]'], firstName, "profile.fullName");
    await fillIfPresent("last_name", "Last Name", ['input[name*="last_name" i]', 'input[id*="last_name" i]', 'input[placeholder*="Last name" i]'], lastName, "profile.fullName");
    await fillIfPresent("full_name", "Full Name", ['input[name="name" i]', 'input[placeholder*="Full name" i]'], profile.fullName, "profile.fullName");
    await fillIfPresent("email", "Email", ['input[type="email"]', 'input[name*="email" i]'], profile.email, "profile.email");
    await fillIfPresent("phone", "Phone", ['input[type="tel"]', 'input[name*="phone" i]'], profile.phone, "profile.phone");
    await fillIfPresent("linkedin", "LinkedIn", ['input[name*="linkedin" i]', 'input[placeholder*="LinkedIn" i]'], profile.linkedinUrl, "profile.linkedinUrl");
    await fillIfPresent("github", "GitHub", ['input[name*="github" i]', 'input[placeholder*="GitHub" i]'], profile.githubUrl, "profile.githubUrl");
    await fillIfPresent("cover_note", "Cover Note", ['textarea[name*="cover" i]', 'textarea[name*="comments" i]'], draftBody, "draft.body");

    if (profile.resumeFilePath && fs.existsSync(profile.resumeFilePath)) {
      const fileInput = page.locator('input[type="file"]').first();
      if ((await fileInput.count()) > 0) {
        await fileInput.setInputFiles(profile.resumeFilePath).catch(() => {});
        fieldFills.push({
          fieldKey: "resume_file",
          label: "Resume Upload",
          selector: 'input[type="file"]',
          inputType: "file",
          required: true,
          status: "filled_from_resume",
          value: profile.resumeFileName,
          sourcePath: "profile.resumeFilePath",
        });
      }
    }

    const draftShot = await captureBrowserScreenshot(page, job.id, "03_draft_filled");
    if (draftShot) screenshots.push(draftShot);

    const flaggedCount = fieldFills.filter((f) => f.status === "flagged_unknown").length;
    log.info("ATS draft pre-fill finished (no submit)", { flaggedCount, fields: fieldFills.length }, draftShot ?? undefined);

    return {
      status: "needs_review",
      note:
        flaggedCount > 0
          ? `Pre-filled draft in Chrome; ${flaggedCount} missing/unknown field(s) flagged for review. Never auto-submitted.`
          : "Opened ATS page in Chrome and pre-filled your profile & resume (draft only). Review and click Submit manually.",
      fieldFills,
      screenshots,
    };
  } catch (err) {
    const message = err instanceof Error ? err.message : "Browser prefill failed";
    log.error("Browser prefill failed", { error: message });
    return {
      status: "failed",
      note: message,
      fieldFills,
      screenshots,
    };
  } finally {
    void browser;
  }
}

export async function executeAutoApply(params: {
  profile: CandidateProfile;
  job: JobPosting;
  match: MatchResult;
  settings: AppSettings;
  overrideRecipient?: string;
  forceMode?: AppSettings["applyMode"];
}): Promise<ApplicationRecord> {
  const { profile, job, match, settings, overrideRecipient, forceMode } = params;
  const now = new Date().toISOString();
  const existing = getApplicationByJobId(job.id);
  const cfg = getConfig();
  const mode = forceMode ?? settings.applyMode;

  const draft = await draftApplicationMessage({
    profile,
    job,
    match,
    tone: settings.tone,
    geminiApiKey: settings.geminiApiKey,
    openaiApiKey: settings.openaiApiKey,
  });

  const recipient = overrideRecipient?.trim() || job.contactEmail || null;
  let status: ApplicationRecord["status"] = "queued";
  let applyMethod: string = mode;
  let notes = `Match score ${match.score}% (>= ${settings.minScore}% threshold).`;

  if (mode === "dry_run" || (cfg.dryRun && (mode === "email_outreach" || mode === "both"))) {
    status = "queued";
    applyMethod = "dry_run";
    notes = `Dry-run (DRY_RUN=true): matched ${match.score}% (>= ${settings.minScore}%). Tailored application drafted and queued for human review — nothing sent.`;
  } else if (mode === "email_outreach" || (mode === "both" && recipient && settings.smtpUser && settings.smtpPass)) {
    applyMethod = "email";
    if (!recipient) {
      status = "needs_review";
      notes = "No direct hiring email found in JD. Enter recipient email or switch to Browser Assisted Apply.";
    } else if (!settings.smtpUser || !settings.smtpPass) {
      status = "needs_review";
      notes = `Recipient found (${recipient}), but SMTP credentials are not configured in Settings.`;
    } else {
      try {
        await sendViaSmtp({
          settings,
          profile,
          to: recipient,
          subject: draft.subject,
          body: draft.body,
        });
        status = "applied";
        notes = `Sent tailored email + resume PDF to ${recipient} via ${settings.smtpHost}.`;
      } catch (err) {
        status = "failed";
        notes = `SMTP send failed: ${err instanceof Error ? err.message : "Unknown error"}`;
      }
    }
  } else if (mode === "browser_assisted" || mode === "both") {
    applyMethod = "browser_assisted";
    const res = await prefillAtsInBrowser({
      profile,
      job,
      draftBody: draft.body,
    });
    status = res.status;
    notes = res.note;
  }

  const record: ApplicationRecord = {
    id: existing?.id ?? crypto.randomUUID(),
    jobId: job.id,
    company: job.company,
    title: job.title,
    source: job.source,
    applyUrl: job.applyUrl,
    matchScore: match.score,
    status,
    applyMethod,
    recipient,
    draftSubject: draft.subject,
    draftBody: draft.body,
    notes,
    createdAt: existing?.createdAt ?? now,
    updatedAt: now,
  };

  return upsertApplication(record);
}

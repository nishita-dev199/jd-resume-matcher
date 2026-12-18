import crypto from "node:crypto";
import fs from "node:fs";
import nodemailer from "nodemailer";
import { chromium } from "playwright-core";
import type {
  AppSettings,
  ApplicationRecord,
  CandidateProfile,
  EmailTone,
  JobPosting,
  MatchResult,
} from "./types";
import { getApplicationByJobId, upsertApplication } from "./db";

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

  const prompt = `Write a short, high-signal cold application email (under 140 words) in a "${tone}" tone from ${profile.fullName} to the ${job.hiringRole} at ${job.company} for the "${job.title}" role.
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

async function prefillAtsInBrowser(params: {
  profile: CandidateProfile;
  job: JobPosting;
  draftBody: string;
}): Promise<{ status: "needs_review" | "applied" | "failed"; note: string }> {
  const { profile, job, draftBody } = params;
  const chromePath =
    process.env.CHROME_EXECUTABLE_PATH ||
    "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";

  if (!fs.existsSync(chromePath)) {
    return {
      status: "needs_review",
      note: `Chrome binary not found at ${chromePath}. Open ${job.applyUrl} manually to finish applying.`,
    };
  }

  let browser;
  try {
    browser = await chromium.launch({
      executablePath: chromePath,
      headless: false,
    });
    const page = await browser.newPage();
    await page.goto(job.applyUrl, { waitUntil: "domcontentloaded", timeout: 25000 });
    await page.waitForTimeout(1500);

    // Respect CAPTCHAs / anti-bot gates: never bypass them; pause for human completion.
    const hasCaptcha = await page
      .locator('iframe[src*="recaptcha"], iframe[src*="hcaptcha"], iframe[src*="turnstile"], [class*="captcha"]')
      .count();

    const parts = profile.fullName.trim().split(/\s+/);
    const firstName = parts[0] || "";
    const lastName = parts.slice(1).join(" ") || "";

    const fillIfPresent = async (selectors: string[], value: string) => {
      if (!value) return;
      for (const sel of selectors) {
        const loc = page.locator(sel).first();
        if ((await loc.count()) > 0 && (await loc.isVisible().catch(() => false))) {
          await loc.fill(value).catch(() => {});
          return;
        }
      }
    };

    await fillIfPresent(['input[name*="first_name" i]', 'input[id*="first_name" i]', 'input[placeholder*="First name" i]'], firstName);
    await fillIfPresent(['input[name*="last_name" i]', 'input[id*="last_name" i]', 'input[placeholder*="Last name" i]'], lastName);
    await fillIfPresent(['input[name="name" i]', 'input[placeholder*="Full name" i]'], profile.fullName);
    await fillIfPresent(['input[type="email"]', 'input[name*="email" i]'], profile.email);
    await fillIfPresent(['input[type="tel"]', 'input[name*="phone" i]'], profile.phone);
    await fillIfPresent(['input[name*="linkedin" i]', 'input[placeholder*="LinkedIn" i]'], profile.linkedinUrl);
    await fillIfPresent(['input[name*="github" i]', 'input[placeholder*="GitHub" i]'], profile.githubUrl);
    await fillIfPresent(['textarea[name*="cover" i]', 'textarea[name*="comments" i]'], draftBody);

    if (profile.resumeFilePath && fs.existsSync(profile.resumeFilePath)) {
      const fileInput = page.locator('input[type="file"]').first();
      if ((await fileInput.count()) > 0) {
        await fileInput.setInputFiles(profile.resumeFilePath).catch(() => {});
      }
    }

    // Leave browser open briefly or let user review & submit custom ATS questions safely.
    if (hasCaptcha > 0) {
      return {
        status: "needs_review",
        note: "Pre-filled standard fields in Chrome; CAPTCHA/human verification detected — complete review & submit in browser.",
      };
    }

    return {
      status: "needs_review",
      note: "Opened ATS page in Chrome and pre-filled your profile & resume. Review any custom screening questions and click Submit.",
    };
  } catch (err) {
    return {
      status: "failed",
      note: err instanceof Error ? err.message : "Browser prefill failed",
    };
  } finally {
    // Keep window open for 15s only? No — closing immediately would destroy user's prefilled form,
    // so if browser opened successfully, detach or close only on failure.
    // Wait: to avoid orphaned processes in automated runs, close only if failed.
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

  if (mode === "dry_run") {
    status = "queued";
    applyMethod = "dry_run";
    notes = `Dry-run: matched ${match.score}% (>= ${settings.minScore}%). Tailored application drafted and queued for approval.`;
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

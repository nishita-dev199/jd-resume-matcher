import crypto from "node:crypto";
import { NextResponse } from "next/server";
import {
  getActiveProfile,
  getApplicationByJobId,
  getSettings,
  upsertMatchedJobs,
} from "@/lib/db";
import { scoreJobWithOptionalLLM } from "@/lib/matcher";
import { executeAutoApply } from "@/lib/apply-engine";
import type { JobPosting } from "@/lib/types";

export async function POST(req: Request) {
  try {
    const profile = getActiveProfile();
    if (!profile) {
      return NextResponse.json(
        { error: "Upload or paste your resume first." },
        { status: 400 }
      );
    }

    const body = (await req.json()) as {
      company?: string;
      title?: string;
      location?: string;
      applyUrl?: string;
      contactEmail?: string;
      descriptionText?: string;
      autoApplyIfEligible?: boolean;
    };

    const descriptionText = (body.descriptionText || "").trim();
    if (descriptionText.length < 30) {
      return NextResponse.json(
        { error: "Paste a job description (at least 30 characters)." },
        { status: 400 }
      );
    }

    const settings = getSettings();
    const company = (body.company || "Custom Company").trim();
    const title = (body.title || "Software Engineer").trim();
    const location = (body.location || "Remote").trim();
    const id = crypto
      .createHash("sha256")
      .update(`manual:${company}:${title}:${descriptionText.slice(0, 120)}`)
      .digest("hex")
      .slice(0, 24);

    const job: JobPosting = {
      id,
      externalId: id,
      source: "manual",
      company,
      companySlug: company.toLowerCase().replace(/[^a-z0-9]+/g, "-"),
      title,
      location,
      remote: /\bremote\b|\banywhere\b/i.test(`${location} ${descriptionText}`),
      department: null,
      salary: null,
      postedAt: new Date().toISOString(),
      applyUrl: (body.applyUrl || "https://example.com").trim(),
      descriptionHtml: "",
      descriptionText,
      contactEmail: body.contactEmail?.trim() || null,
      hiringRole: "Hiring Manager",
    };

    const match = await scoreJobWithOptionalLLM({
      profile,
      job,
      roleQuery: settings.roleQuery || title,
      where: settings.where,
      threshold: settings.minScore,
      geminiApiKey: settings.geminiApiKey,
      openaiApiKey: settings.openaiApiKey,
    });

    upsertMatchedJobs([{ job, match }]);

    let application = getApplicationByJobId(job.id);
    if (
      match.eligible &&
      (body.autoApplyIfEligible ?? settings.autoApplyEnabled)
    ) {
      application = await executeAutoApply({
        profile,
        job,
        match,
        settings,
      });
    }

    return NextResponse.json({
      job: { ...job, match, application },
      match,
      application,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to score custom JD." },
      { status: 500 }
    );
  }
}

import { NextResponse } from "next/server";
import {
  getActiveProfile,
  getApplicationByJobId,
  getSettings,
  getStoredJob,
  upsertApplication,
} from "@/lib/db";
import { executeAutoApply } from "@/lib/apply-engine";
import type { AppSettings, ApplicationRecord, ApplicationStatus } from "@/lib/types";

/**
 * POST /api/apply — runs apply ONLY on an explicit non-empty list of jobIds.
 */
export async function POST(req: Request) {
  try {
    const body = (await req.json()) as {
      jobIds?: string[];
      overrideRecipient?: string;
      forceMode?: AppSettings["applyMode"];
    };

    if (!Array.isArray(body.jobIds) || body.jobIds.length === 0) {
      return NextResponse.json(
        { error: "jobIds must be a non-empty array of job IDs." },
        { status: 400 }
      );
    }

    const uniqueJobIds = Array.from(
      new Set(body.jobIds.map((id) => String(id).trim()).filter(Boolean))
    );
    if (uniqueJobIds.length === 0) {
      return NextResponse.json(
        { error: "jobIds must contain at least one valid job ID." },
        { status: 400 }
      );
    }

    const profile = getActiveProfile();
    if (!profile) {
      return NextResponse.json({ error: "No active resume profile found." }, { status: 400 });
    }

    const settings = getSettings();
    const applications: ApplicationRecord[] = [];
    const errors: Array<{ jobId: string; error: string }> = [];

    for (const id of uniqueJobIds) {
      const stored = getStoredJob(id);
      if (!stored) {
        errors.push({ jobId: id, error: "Job not found." });
        continue;
      }

      const existing = getApplicationByJobId(id);
      if (existing && existing.status === "applied") {
        applications.push(existing);
        continue;
      }

      const match = stored.match ?? {
        jobId: stored.job.id,
        score: 80,
        eligible: true,
        breakdown: {
          skillsScore: 35,
          roleScore: 15,
          experienceScore: 8,
          locationScore: 5,
          semanticScore: 17,
        },
        matchedSkills: [],
        missingSkills: [],
        reasons: [],
        method: "hybrid-local" as const,
      };

      const application = await executeAutoApply({
        profile,
        job: stored.job,
        match,
        settings,
        overrideRecipient: uniqueJobIds.length === 1 ? body.overrideRecipient : undefined,
        forceMode: body.forceMode,
      });
      applications.push(application);
    }

    if (applications.length === 0 && errors.length > 0) {
      return NextResponse.json(
        { error: errors[0].error, errors },
        { status: 404 }
      );
    }

    return NextResponse.json({
      application: applications.length === 1 ? applications[0] : undefined,
      applications,
      errors,
      summary: {
        requested: uniqueJobIds.length,
        processed: applications.length,
        failed: errors.length,
      },
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Apply action failed." },
      { status: 500 }
    );
  }
}

/**
 * PATCH /api/apply — updates a single saved application's status or draft text.
 */
export async function PATCH(req: Request) {
  try {
    const body = (await req.json()) as {
      jobId?: string;
      markStatus?: ApplicationStatus;
      draftSubject?: string;
      draftBody?: string;
    };

    if (!body.jobId) {
      return NextResponse.json({ error: "jobId is required." }, { status: 400 });
    }
    if (!body.markStatus) {
      return NextResponse.json({ error: "markStatus is required." }, { status: 400 });
    }

    const existing = getApplicationByJobId(body.jobId);
    if (!existing) {
      return NextResponse.json(
        { error: "Application not found for that jobId." },
        { status: 404 }
      );
    }

    const updated = upsertApplication({
      ...existing,
      status: body.markStatus,
      ...(body.draftSubject ? { draftSubject: body.draftSubject } : {}),
      ...(body.draftBody ? { draftBody: body.draftBody } : {}),
      updatedAt: new Date().toISOString(),
    });

    return NextResponse.json({ application: updated });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Update failed." },
      { status: 500 }
    );
  }
}

import { NextResponse } from "next/server";
import {
  getActiveProfile,
  getApplicationByJobId,
  getSettings,
  getStoredJob,
  upsertApplication,
} from "@/lib/db";
import { executeAutoApply } from "@/lib/apply-engine";
import type { AppSettings, ApplicationStatus } from "@/lib/types";

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as {
      jobId?: string;
      overrideRecipient?: string;
      forceMode?: AppSettings["applyMode"];
      markStatus?: ApplicationStatus;
      draftSubject?: string;
      draftBody?: string;
    };

    if (!body.jobId) {
      return NextResponse.json({ error: "jobId is required." }, { status: 400 });
    }

    const stored = getStoredJob(body.jobId);
    if (!stored) {
      return NextResponse.json({ error: "Job not found." }, { status: 404 });
    }

    const existing = getApplicationByJobId(body.jobId);
    if (body.markStatus && existing) {
      const updated = upsertApplication({
        ...existing,
        status: body.markStatus,
        ...(body.draftSubject ? { draftSubject: body.draftSubject } : {}),
        ...(body.draftBody ? { draftBody: body.draftBody } : {}),
        updatedAt: new Date().toISOString(),
      });
      return NextResponse.json({ application: updated });
    }

    const profile = getActiveProfile();
    if (!profile) {
      return NextResponse.json({ error: "No active resume profile found." }, { status: 400 });
    }

    const settings = getSettings();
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
      overrideRecipient: body.overrideRecipient,
      forceMode: body.forceMode,
    });

    return NextResponse.json({ application });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Apply action failed." },
      { status: 500 }
    );
  }
}

import { NextResponse } from "next/server";
import {
  getActiveProfile,
  getApplicationByJobId,
  getSettings,
  saveSettings,
  upsertMatchedJobs,
} from "@/lib/db";
import { fetchLiveJobs } from "@/lib/job-fetcher";
import { scoreJobWithOptionalLLM } from "@/lib/matcher";
import type { AppSettings, MatchedJob } from "@/lib/types";

/**
 * Scan ONLY discovers, scores, and saves jobs.
 * Applying never runs here — it requires an explicit POST /api/apply with { jobIds: string[] }.
 */
export async function POST(req: Request) {
  try {
    const profile = getActiveProfile();
    if (!profile) {
      return NextResponse.json(
        { error: "Upload or paste your resume first so we can score job matches." },
        { status: 400 }
      );
    }

    const body = (await req.json().catch(() => ({}))) as Partial<AppSettings>;
    const settings = saveSettings({
      ...(body.roleQuery !== undefined ? { roleQuery: body.roleQuery } : {}),
      ...(body.keywords !== undefined ? { keywords: body.keywords } : {}),
      ...(body.where !== undefined ? { where: body.where } : {}),
      ...(body.minScore !== undefined ? { minScore: Number(body.minScore) } : {}),
      ...(body.applyMode !== undefined ? { applyMode: body.applyMode } : {}),
      ...(body.tone !== undefined ? { tone: body.tone } : {}),
    });

    const { jobs, stats } = await fetchLiveJobs({
      boards: settings.customBoards,
      roleQuery: settings.roleQuery || profile.roles[0] || "Software Engineer",
      keywords:
        settings.keywords.length > 0
          ? settings.keywords
          : profile.skills.slice(0, 6),
      where: settings.where,
    });

    const scoredPairs = await Promise.all(
      jobs.map(async (job) => {
        const match = await scoreJobWithOptionalLLM({
          profile,
          job,
          roleQuery: settings.roleQuery || profile.roles[0] || "Software Engineer",
          where: settings.where,
          threshold: settings.minScore,
          geminiApiKey: settings.geminiApiKey,
          openaiApiKey: settings.openaiApiKey,
        });
        return { job, match };
      })
    );

    scoredPairs.sort((a, b) => b.match.score - a.match.score);
    upsertMatchedJobs(scoredPairs);

    const eligiblePairs = scoredPairs.filter((p) => p.match.eligible);

    const enriched: MatchedJob[] = scoredPairs.map(({ job, match }) => ({
      ...job,
      match,
      application: getApplicationByJobId(job.id),
    }));

    return NextResponse.json({
      stats,
      jobs: enriched,
      summary: {
        scanned: jobs.length,
        eligibleCount: eligiblePairs.length,
        threshold: settings.minScore,
      },
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Scan failed." },
      { status: 500 }
    );
  }
}

import { NextResponse } from "next/server";
import {
  getActiveProfile,
  getSettings,
  listApplications,
  listStoredJobs,
} from "@/lib/db";

export async function GET() {
  const profile = getActiveProfile();
  const settings = getSettings();
  const applications = listApplications();
  const appByJobId = new Map(applications.map((a) => [a.jobId, a]));

  const stored = listStoredJobs(120).map(({ job, match }) => ({
    ...job,
    match,
    application: appByJobId.get(job.id) ?? null,
  }));

  return NextResponse.json({
    profile,
    settings: {
      ...settings,
      smtpPass: settings.smtpPass ? "••••••••" : "",
      geminiApiKey: settings.geminiApiKey ? "••••••••" : "",
      openaiApiKey: settings.openaiApiKey ? "••••••••" : "",
      hasSmtp: Boolean(settings.smtpUser && settings.smtpPass),
      hasGemini: Boolean(settings.geminiApiKey),
      hasOpenai: Boolean(settings.openaiApiKey),
    },
    jobs: stored,
    applications,
  });
}

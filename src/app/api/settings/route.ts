import { NextResponse } from "next/server";
import { getSettings, saveSettings } from "@/lib/db";
import type { AppSettings } from "@/lib/types";

export async function GET() {
  const settings = getSettings();
  return NextResponse.json({
    settings: {
      ...settings,
      smtpPass: settings.smtpPass ? "••••••••" : "",
      geminiApiKey: settings.geminiApiKey ? "••••••••" : "",
      openaiApiKey: settings.openaiApiKey ? "••••••••" : "",
    },
  });
}

export async function POST(req: Request) {
  const body = (await req.json()) as Partial<AppSettings>;
  const current = getSettings();

  // Preserve masked secrets if the UI sent the placeholder bullets back
  const clean: Partial<AppSettings> = {
    ...body,
    smtpPass:
      body.smtpPass && !body.smtpPass.includes("••••")
        ? body.smtpPass
        : current.smtpPass,
    geminiApiKey:
      body.geminiApiKey && !body.geminiApiKey.includes("••••")
        ? body.geminiApiKey
        : current.geminiApiKey,
    openaiApiKey:
      body.openaiApiKey && !body.openaiApiKey.includes("••••")
        ? body.openaiApiKey
        : current.openaiApiKey,
  };

  const saved = saveSettings(clean);
  return NextResponse.json({
    settings: {
      ...saved,
      smtpPass: saved.smtpPass ? "••••••••" : "",
      geminiApiKey: saved.geminiApiKey ? "••••••••" : "",
      openaiApiKey: saved.openaiApiKey ? "••••••••" : "",
    },
  });
}

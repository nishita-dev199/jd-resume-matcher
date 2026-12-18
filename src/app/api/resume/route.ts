import fs from "node:fs";
import path from "node:path";
import { NextResponse } from "next/server";
import {
  ensureDataDirs,
  getActiveProfile,
  getSettings,
  saveProfile,
} from "@/lib/db";
import { extractResumeText, parseResumeToProfile } from "@/lib/resume-parser";

export async function POST(req: Request) {
  try {
    const contentType = req.headers.get("content-type") || "";
    const { resumeDir } = ensureDataDirs();
    const settings = getSettings();

    let rawText = "";
    let fileName = "resume.txt";
    let savedPath = "";

    if (contentType.includes("multipart/form-data")) {
      const form = await req.formData();
      const file = form.get("file");
      if (!(file instanceof File)) {
        return NextResponse.json({ error: "No resume file uploaded." }, { status: 400 });
      }
      if (file.size > 8 * 1024 * 1024) {
        return NextResponse.json({ error: "Resume file must be under 8 MB." }, { status: 400 });
      }
      const bytes = Buffer.from(await file.arrayBuffer());
      const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, "_") || "resume.pdf";
      fileName = safeName;
      savedPath = path.join(resumeDir, `${Date.now()}_${safeName}`);
      fs.writeFileSync(savedPath, bytes);
      rawText = await extractResumeText(bytes, safeName);
    } else {
      const body = (await req.json()) as { text?: string; fileName?: string };
      rawText = (body.text || "").trim();
      fileName = body.fileName || "pasted-resume.txt";
      if (rawText) {
        savedPath = path.join(resumeDir, `${Date.now()}_pasted-resume.txt`);
        fs.writeFileSync(savedPath, rawText, "utf8");
      }
    }

    if (!rawText || rawText.length < 40) {
      return NextResponse.json(
        { error: "Could not extract readable text from that resume. Try a text-based PDF or paste your resume text." },
        { status: 400 }
      );
    }

    const profile = await parseResumeToProfile({
      rawText,
      fileName,
      filePath: savedPath,
      geminiApiKey: settings.geminiApiKey,
      openaiApiKey: settings.openaiApiKey,
    });

    saveProfile(profile);
    return NextResponse.json({ profile });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to parse resume." },
      { status: 500 }
    );
  }
}

export async function PATCH(req: Request) {
  const existing = getActiveProfile();
  if (!existing) {
    return NextResponse.json({ error: "No active profile yet. Upload a resume first." }, { status: 404 });
  }
  const updates = (await req.json()) as Partial<typeof existing>;
  const updated = {
    ...existing,
    ...updates,
    id: "active",
    updatedAt: new Date().toISOString(),
  };
  saveProfile(updated);
  return NextResponse.json({ profile: updated });
}

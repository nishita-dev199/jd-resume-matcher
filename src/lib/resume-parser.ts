import { extractText } from "unpdf";
import type { CandidateProfile, ExperienceEntry } from "./types";
import { extractSkillsFromText, ROLE_TEMPLATES } from "./skills-taxonomy";

export async function extractResumeText(
  buffer: Buffer,
  fileName: string
): Promise<string> {
  const lower = fileName.toLowerCase();
  if (lower.endsWith(".pdf")) {
    const uint8 = new Uint8Array(buffer);
    const { text } = await extractText(uint8, { mergePages: true });
    return (Array.isArray(text) ? text.join("\n") : text || "").trim();
  }
  return buffer.toString("utf8").trim();
}

export function parseYearsOfExperience(text: string): number | null {
  const explicit = text.match(/(\d{1,2})\s*\+?\s*(?:years?|yrs?)\s+(?:of\s+)?(?:experience|exp|software|engineering)/i);
  if (explicit) {
    const n = Number(explicit[1]);
    if (n >= 0 && n <= 45) return n;
  }

  // Fallback: estimate span from 4-digit years mentioned in resume (e.g. 2019 - 2026)
  const years = Array.from(text.matchAll(/\b(199\d|20[0-2]\d)\b/g))
    .map((m) => Number(m[1]))
    .filter((y) => y <= new Date().getFullYear() + 1);
  if (years.length >= 2) {
    const minY = Math.min(...years);
    const maxY = Math.max(...years);
    const span = maxY - minY;
    if (span > 0 && span <= 35) return span;
  }
  return null;
}

function inferFullName(lines: string[]): string {
  for (const line of lines.slice(0, 8)) {
    const cleaned = line.replace(/[|•·]/g, " ").trim();
    if (!cleaned || cleaned.length < 3 || cleaned.length > 48) continue;
    if (/@|http|www\.|linkedin|github|\d{4}/i.test(cleaned)) continue;
    const words = cleaned.split(/\s+/);
    if (words.length >= 2 && words.length <= 4 && words.every((w) => /^[A-Za-z.'-]+$/.test(w))) {
      return cleaned;
    }
  }
  return "Candidate";
}

function inferTargetRoles(text: string, skills: string[]): string[] {
  const lower = text.toLowerCase();
  const scored = ROLE_TEMPLATES.map((tpl) => {
    let hits = 0;
    for (const kw of tpl.keywords) {
      if (lower.includes(kw)) hits += 2;
      if (skills.some((s) => s.toLowerCase() === kw)) hits += 1;
    }
    return { label: tpl.label, hits };
  })
    .filter((r) => r.hits > 0)
    .sort((a, b) => b.hits - a.hits);

  if (scored.length === 0) return ["Software Engineer"];
  return scored.slice(0, 4).map((r) => r.label);
}

function extractExperienceEntries(lines: string[]): ExperienceEntry[] {
  const entries: ExperienceEntry[] = [];
  const roleWord = /\b(engineer|developer|manager|designer|architect|scientist|analyst|lead|intern|director|founder)\b/i;

  for (const line of lines) {
    if (entries.length >= 5) break;
    if (line.length > 100 || line.length < 6) continue;
    if (!roleWord.test(line)) continue;
    const atMatch = line.match(/^([^|,@–-]{3,50})\s+(?:at|@|\||-|–)\s+([^|,@–-]{2,45})/i);
    if (atMatch) {
      entries.push({
        title: atMatch[1].trim(),
        company: atMatch[2].trim(),
      });
    }
  }
  return entries;
}

export async function parseResumeToProfile(params: {
  rawText: string;
  fileName: string;
  filePath: string;
  geminiApiKey?: string;
  openaiApiKey?: string;
}): Promise<CandidateProfile> {
  const { rawText, fileName, filePath } = params;
  const lines = rawText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  const email = rawText.match(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/)?.[0] ?? "";
  const phone = rawText.match(/(?:\+?\d{1,3}[\s.-]?)?(?:\(?\d{3}\)?[\s.-]?)?\d{3}[\s.-]?\d{4}/)?.[0] ?? "";
  const linkedinMatch = rawText.match(/(?:https?:\/\/)?(?:www\.)?linkedin\.com\/in\/[a-zA-Z0-9_.-]+/i)?.[0];
  const githubMatch = rawText.match(/(?:https?:\/\/)?(?:www\.)?github\.com\/[a-zA-Z0-9_.-]+/i)?.[0];

  const fullName = inferFullName(lines);
  const skills = extractSkillsFromText(rawText);
  const yearsExperience = parseYearsOfExperience(rawText);
  const roles = inferTargetRoles(rawText, skills);
  const experience = extractExperienceEntries(lines);

  const headline =
    experience[0]?.title
      ? `${experience[0].title}${yearsExperience ? ` · ${yearsExperience}+ yrs exp` : ""}`
      : `${roles[0]}${yearsExperience ? ` · ${yearsExperience}+ yrs exp` : ""}`;

  const summary = lines.slice(0, 10).join(" ").slice(0, 320);

  return {
    id: "active",
    fullName,
    email,
    phone,
    location: "",
    linkedinUrl: linkedinMatch
      ? linkedinMatch.startsWith("http")
        ? linkedinMatch
        : `https://${linkedinMatch}`
      : "",
    githubUrl: githubMatch
      ? githubMatch.startsWith("http")
        ? githubMatch
        : `https://${githubMatch}`
      : "",
    portfolioUrl: "",
    headline,
    yearsExperience,
    skills,
    roles,
    summary,
    experience,
    rawText,
    resumeFileName: fileName,
    resumeFilePath: filePath,
    updatedAt: new Date().toISOString(),
  };
}

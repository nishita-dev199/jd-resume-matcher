import { isUsOrEuRestrictedRemote, matchesIndiaLocation } from "./india";
import type { CandidateProfile, JobPosting, MatchResult } from "./types";
import { extractSkillsFromText } from "./skills-taxonomy";

const STOPWORDS = new Set([
  "the", "and", "for", "with", "that", "this", "you", "your", "are", "our", "will",
  "have", "has", "from", "into", "about", "who", "what", "when", "where", "how",
  "all", "any", "can", "not", "but", "they", "their", "them", "been", "were",
  "was", "more", "than", "also", "such", "other", "well", "work", "working",
  "team", "teams", "role", "position", "company", "experience", "ability",
  "skills", "strong", "using", "used", "build", "building", "help", "join",
  "including", "across", "within", "years", "year", "plus", "must", "should",
  "would", "could", "may", "new", "make", "high", "best", "good", "great",
]);

function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .split(/[^a-z0-9+#.]+/)
    .map((t) => t.replace(/^\.+|\.+$/g, ""))
    .filter((t) => t.length >= 2 && !STOPWORDS.has(t));
}

function parseRequiredYears(text: string): number | null {
  const matches = Array.from(
    text.matchAll(/(\d{1,2})\s*\+?\s*(?:-\s*\d{1,2}\s*)?(?:years?|yrs?)(?:\s+of)?\s+(?:experience|relevant|professional|software|engineering)/gi)
  );
  if (matches.length === 0) return null;
  const nums = matches.map((m) => Number(m[1])).filter((n) => n >= 0 && n <= 20);
  return nums.length > 0 ? Math.min(...nums) : null;
}

export function scoreJobDeterministically(params: {
  profile: CandidateProfile;
  job: JobPosting;
  roleQuery: string;
  where: string;
  threshold: number;
}): MatchResult {
  const { profile, job, roleQuery, where, threshold } = params;
  const jdFull = `${job.title}\n${job.department ?? ""}\n${job.descriptionText}`;
  const jdSkills = extractSkillsFromText(jdFull);

  const resumeSkillSet = new Set(profile.skills.map((s) => s.toLowerCase()));
  const resumeRawLower = profile.rawText.toLowerCase();

  const matchedSkills: string[] = [];
  const missingSkills: string[] = [];

  for (const s of jdSkills) {
    if (resumeSkillSet.has(s.toLowerCase()) || resumeRawLower.includes(s.toLowerCase())) {
      matchedSkills.push(s);
    } else {
      missingSkills.push(s);
    }
  }

  // 1. Skills match (0..45)
  let skillsScore = 0;
  if (jdSkills.length > 0) {
    const ratio = matchedSkills.length / jdSkills.length;
    // Give slight boost when candidate matches >= 5 concrete skills even on kitchen-sink JDs
    const bonus = Math.min(0.15, matchedSkills.length * 0.02);
    skillsScore = Math.min(45, Math.round(Math.min(1, ratio + bonus) * 45));
  } else {
    skillsScore = 28; // neutral baseline when JD lists no canonical skills
  }

  // 2. Role / title alignment (0..20)
  const titleTokens = new Set(tokenize(job.title));
  const candidateRoleTokens = new Set(
    tokenize([roleQuery, ...profile.roles, profile.headline, ...profile.experience.map((e) => e.title)].join(" "))
  );
  let titleOverlap = 0;
  for (const t of titleTokens) {
    if (candidateRoleTokens.has(t)) titleOverlap += 1;
  }
  const roleRatio = titleTokens.size > 0 ? titleOverlap / Math.min(titleTokens.size, 3) : 0;
  const roleScore = Math.min(20, Math.round(Math.min(1, roleRatio) * 20));

  // 3. Semantic / domain keyword overlap (0..20)
  const jdTokens = tokenize(jdFull);
  const resumeTokenSet = new Set(tokenize(profile.rawText));
  const uniqueJdTokens = [...new Set(jdTokens)];
  let semanticHits = 0;
  for (const tok of uniqueJdTokens) {
    if (resumeTokenSet.has(tok)) semanticHits += 1;
  }
  // Typical strong resume overlaps ~18-35% of unique JD non-stopword tokens
  const semanticRatio = uniqueJdTokens.length > 0 ? semanticHits / uniqueJdTokens.length : 0;
  const semanticScore = Math.min(20, Math.round(Math.min(1, semanticRatio / 0.3) * 20));

  // 4. Experience / seniority alignment (0..10)
  const reqYears = parseRequiredYears(job.descriptionText);
  let experienceScore = 8;
  if (reqYears !== null && profile.yearsExperience !== null) {
    if (profile.yearsExperience >= reqYears) experienceScore = 10;
    else if (profile.yearsExperience >= reqYears - 1) experienceScore = 8;
    else if (profile.yearsExperience >= reqYears - 2) experienceScore = 5;
    else experienceScore = 2;
  } else if (/\b(staff|principal|director|vp)\b/i.test(job.title) && (profile.yearsExperience ?? 0) < 6) {
    experienceScore = 4;
  }

  // 5. Location / remote fit (0..5) — India alias-aware
  const whereLower = where.trim().toLowerCase();
  let locationScore = 3;
  if (whereLower === "anywhere") {
    locationScore = 5;
  } else if (whereLower === "remote") {
    locationScore = job.remote ? 5 : 1;
  } else if (matchesIndiaLocation(job.location, job.remote, whereLower)) {
    locationScore = 5;
  } else if (job.remote && !isUsOrEuRestrictedRemote(job.location, job.descriptionText)) {
    locationScore = 4;
  } else if (isUsOrEuRestrictedRemote(job.location, job.descriptionText)) {
    locationScore = 0;
  }

  const totalScore = Math.max(
    0,
    Math.min(100, skillsScore + roleScore + semanticScore + experienceScore + locationScore)
  );

  const reasons: string[] = [];
  if (matchedSkills.length > 0) {
    reasons.push(`Matched ${matchedSkills.length}/${Math.max(jdSkills.length, matchedSkills.length)} JD skills (${matchedSkills.slice(0, 5).join(", ")})`);
  }
  if (roleScore >= 14) {
    reasons.push(`Strong title alignment with ${roleQuery}`);
  }
  if (missingSkills.length > 0) {
    reasons.push(`Missing in resume: ${missingSkills.slice(0, 4).join(", ")}`);
  }
  if (reqYears !== null && profile.yearsExperience !== null) {
    reasons.push(`Experience: ~${profile.yearsExperience} yrs vs ${reqYears}+ yrs requested`);
  }

  return {
    jobId: job.id,
    score: totalScore,
    eligible: totalScore >= threshold,
    breakdown: {
      skillsScore,
      roleScore,
      experienceScore,
      locationScore,
      semanticScore,
    },
    matchedSkills,
    missingSkills,
    reasons,
    method: "hybrid-local",
  };
}

export async function scoreJobWithOptionalLLM(params: {
  profile: CandidateProfile;
  job: JobPosting;
  roleQuery: string;
  where: string;
  threshold: number;
  geminiApiKey?: string;
  openaiApiKey?: string;
}): Promise<MatchResult> {
  const base = scoreJobDeterministically(params);
  const { profile, job, geminiApiKey, openaiApiKey, threshold } = params;

  // Only invoke external LLM for promising candidates (>= 60%) when an API key is configured
  if (base.score < 60 || (!geminiApiKey && !openaiApiKey)) {
    return base;
  }

  const prompt = `Compare this candidate resume to the job description and return strict JSON:
{"score": <integer 0-100>, "matchedSkills": ["..."], "missingSkills": ["..."], "reasons": ["short bullet 1", "short bullet 2"]}

Candidate Headline: ${profile.headline}
Candidate Skills: ${profile.skills.join(", ")}
Candidate Resume Excerpt:
${profile.rawText.slice(0, 2800)}

Job Title: ${job.title} at ${job.company} (${job.location})
Job Description Excerpt:
${job.descriptionText.slice(0, 2800)}`;

  try {
    let rawJson = "";
    let method: MatchResult["method"] = "hybrid-local";

    if (geminiApiKey) {
      method = "gemini";
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(geminiApiKey)}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            contents: [{ parts: [{ text: prompt }] }],
            generationConfig: { responseMimeType: "application/json", temperature: 0.2 },
          }),
        }
      );
      if (res.ok) {
        const data = (await res.json()) as {
          candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
        };
        rawJson = data.candidates?.[0]?.content?.parts?.[0]?.text ?? "";
      }
    } else if (openaiApiKey) {
      method = "openai";
      const res = await fetch("https://api.openai.com/v1/chat/completions", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${openaiApiKey}`,
        },
        body: JSON.stringify({
          model: "gpt-4o-mini",
          response_format: { type: "json_object" },
          temperature: 0.2,
          messages: [{ role: "user", content: prompt }],
        }),
      });
      if (res.ok) {
        const data = (await res.json()) as {
          choices?: Array<{ message?: { content?: string } }>;
        };
        rawJson = data.choices?.[0]?.message?.content ?? "";
      }
    }

    if (!rawJson) return base;
    const parsed = JSON.parse(rawJson) as {
      score?: number;
      matchedSkills?: string[];
      missingSkills?: string[];
      reasons?: string[];
    };
    if (typeof parsed.score !== "number") return base;

    const blended = Math.round(base.score * 0.35 + parsed.score * 0.65);
    return {
      ...base,
      score: Math.max(0, Math.min(100, blended)),
      eligible: blended >= threshold,
      matchedSkills: parsed.matchedSkills?.length ? parsed.matchedSkills : base.matchedSkills,
      missingSkills: parsed.missingSkills?.length ? parsed.missingSkills : base.missingSkills,
      reasons: parsed.reasons?.length ? parsed.reasons : base.reasons,
      method,
    };
  } catch {
    return base;
  }
}

import crypto from "node:crypto";
import { fetchHiristJobs } from "./hirist-adapter";
import { isUsOrEuRestrictedRemote, matchesIndiaLocation } from "./india";
import { fetchNaukriAlertJobs } from "./naukri-adapter";
import type { BoardConfig, JobPosting, SourceStats } from "./types";

function stripHtml(html: string): string {
  return html
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<\/(p|div|li|h[1-6]|br|tr)>/gi, "\n")
    .replace(/<li[^>]*>/gi, "• ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/[ \t]+/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function makeJobId(source: string, companySlug: string, externalId: string): string {
  return crypto
    .createHash("sha256")
    .update(`${source}:${companySlug}:${externalId}`)
    .digest("hex")
    .slice(0, 24);
}

function extractContactEmail(text: string): string | null {
  const matches = text.match(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g);
  if (!matches) return null;
  const filtered = matches.find(
    (e) => !/(noreply|no-reply|donotreply|privacy|legal|support@greenhouse|@sentry|example\.com)/i.test(e)
  );
  return filtered ?? null;
}

function inferHiringRole(title: string, department: string | null): string {
  const hay = `${title} ${department ?? ""}`.toLowerCase();
  if (/(design|ux|ui|figma)/i.test(hay)) return "Head of Design";
  if (/(product|pm)\b/i.test(hay)) return "VP of Product";
  if (/(data|ml|ai|machine learning|research)/i.test(hay)) return "Head of AI / Data";
  if (/(sales|gtm|account|revenue|growth|marketing)/i.test(hay)) return "Head of Growth / GTM";
  if (/(security|infra|devops|platform|sre|engineer|developer|software)/i.test(hay)) {
    return "Head of Engineering";
  }
  return "Hiring Manager";
}

function isRemoteText(location: string, title: string, description: string): boolean {
  const hay = `${location} ${title}`.toLowerCase();
  if (/\bremote\b|\banywhere\b|\bwork from home\b|\bwfh\b|\bdistributed\b/.test(hay)) {
    return true;
  }
  return /\b100%\s*remote\b|\bfully\s*remote\b/i.test(description);
}

async function fetchJsonWithTimeout<T>(url: string, timeoutMs = 8000): Promise<T> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      signal: ctrl.signal,
      headers: {
        Accept: "application/json",
        "User-Agent": "AntiJobPersonal/1.0",
      },
    });
    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }
    return (await res.json()) as T;
  } finally {
    clearTimeout(timer);
  }
}

async function fetchGreenhouseBoard(board: BoardConfig): Promise<JobPosting[]> {
  interface GhJob {
    id: number;
    title: string;
    absolute_url: string;
    updated_at?: string;
    location?: { name?: string };
    departments?: Array<{ name?: string }>;
    content?: string;
  }
  const data = await fetchJsonWithTimeout<{ jobs?: GhJob[] }>(
    `https://boards-api.greenhouse.io/v1/boards/${encodeURIComponent(board.slug)}/jobs?content=true`
  );
  const jobs = data.jobs ?? [];
  return jobs.map((j) => {
    const html = j.content ?? "";
    const text = stripHtml(html);
    const loc = j.location?.name ?? "Unspecified";
    const dept = j.departments?.[0]?.name ?? null;
    return {
      id: makeJobId("greenhouse", board.slug, String(j.id)),
      externalId: String(j.id),
      source: "greenhouse",
      company: board.name,
      companySlug: board.slug,
      title: j.title,
      location: loc,
      remote: isRemoteText(loc, j.title, text),
      department: dept,
      salary: extractSalarySnippet(text),
      postedAt: j.updated_at ?? null,
      applyUrl: j.absolute_url,
      descriptionHtml: html,
      descriptionText: text,
      contactEmail: extractContactEmail(text),
      hiringRole: inferHiringRole(j.title, dept),
    };
  });
}

async function fetchLeverBoard(board: BoardConfig): Promise<JobPosting[]> {
  interface LeverJob {
    id: string;
    text: string;
    hostedUrl: string;
    createdAt?: number;
    categories?: { location?: string; team?: string; department?: string };
    descriptionPlain?: string;
    description?: string;
    lists?: Array<{ text?: string; content?: string }>;
    additionalPlain?: string;
  }
  const jobs = await fetchJsonWithTimeout<LeverJob[]>(
    `https://api.lever.co/v0/postings/${encodeURIComponent(board.slug)}?mode=json`
  );
  return (jobs ?? []).map((j) => {
    const extraLists = (j.lists ?? [])
      .map((l) => `${l.text ?? ""}\n${stripHtml(l.content ?? "")}`)
      .join("\n\n");
    const html = j.description ?? "";
    const text = [
      j.descriptionPlain ?? stripHtml(html),
      extraLists,
      j.additionalPlain ?? "",
    ]
      .filter(Boolean)
      .join("\n\n")
      .trim();
    const loc = j.categories?.location ?? "Unspecified";
    const dept = j.categories?.department ?? j.categories?.team ?? null;
    return {
      id: makeJobId("lever", board.slug, j.id),
      externalId: j.id,
      source: "lever",
      company: board.name,
      companySlug: board.slug,
      title: j.text,
      location: loc,
      remote: isRemoteText(loc, j.text, text),
      department: dept,
      salary: extractSalarySnippet(text),
      postedAt: j.createdAt ? new Date(j.createdAt).toISOString() : null,
      applyUrl: j.hostedUrl,
      descriptionHtml: html,
      descriptionText: text,
      contactEmail: extractContactEmail(text),
      hiringRole: inferHiringRole(j.text, dept),
    };
  });
}

async function fetchAshbyBoard(board: BoardConfig): Promise<JobPosting[]> {
  interface AshbyJob {
    id: string;
    title: string;
    location?: string;
    department?: string;
    team?: string;
    isRemote?: boolean;
    publishedAt?: string;
    jobUrl?: string;
    applyUrl?: string;
    descriptionHtml?: string;
    descriptionPlain?: string;
    compensationTierSummary?: string;
  }
  const data = await fetchJsonWithTimeout<{ jobs?: AshbyJob[] }>(
    `https://api.ashbyhq.com/posting-api/job-board/${encodeURIComponent(board.slug)}`
  );
  return (data.jobs ?? []).map((j) => {
    const html = j.descriptionHtml ?? "";
    const text = (j.descriptionPlain ?? stripHtml(html)).trim();
    const loc = j.location ?? (j.isRemote ? "Remote" : "Unspecified");
    const dept = j.department ?? j.team ?? null;
    return {
      id: makeJobId("ashby", board.slug, j.id),
      externalId: j.id,
      source: "ashby",
      company: board.name,
      companySlug: board.slug,
      title: j.title,
      location: loc,
      remote: Boolean(j.isRemote) || isRemoteText(loc, j.title, text),
      department: dept,
      salary: j.compensationTierSummary || extractSalarySnippet(text),
      postedAt: j.publishedAt ?? null,
      applyUrl: j.applyUrl ?? j.jobUrl ?? `https://jobs.ashbyhq.com/${board.slug}/${j.id}`,
      descriptionHtml: html,
      descriptionText: text,
      contactEmail: extractContactEmail(text),
      hiringRole: inferHiringRole(j.title, dept),
    };
  });
}

async function fetchRemotiveJobs(roleQuery: string): Promise<JobPosting[]> {
  interface RemotiveJob {
    id: number;
    url: string;
    title: string;
    company_name: string;
    category: string;
    publication_date: string;
    candidate_required_location: string;
    salary: string;
    description: string;
  }
  const q = encodeURIComponent(roleQuery.split(/\s+/)[0] || "software");
  const data = await fetchJsonWithTimeout<{ jobs?: RemotiveJob[] }>(
    `https://remotive.com/api/remote-jobs?search=${q}&limit=25`
  );
  return (data.jobs ?? []).slice(0, 25).map((j) => {
    const text = stripHtml(j.description ?? "");
    return {
      id: makeJobId("remotive", j.company_name.toLowerCase(), String(j.id)),
      externalId: String(j.id),
      source: "remotive",
      company: j.company_name,
      companySlug: j.company_name.toLowerCase().replace(/[^a-z0-9]+/g, "-"),
      title: j.title,
      location: j.candidate_required_location || "Remote",
      remote: true,
      department: j.category || null,
      salary: j.salary || extractSalarySnippet(text),
      postedAt: j.publication_date ?? null,
      applyUrl: j.url,
      descriptionHtml: j.description ?? "",
      descriptionText: text,
      contactEmail: extractContactEmail(text),
      hiringRole: inferHiringRole(j.title, j.category || null),
    };
  });
}

async function fetchArbeitnowJobs(): Promise<JobPosting[]> {
  interface ArbeitJob {
    slug: string;
    company_name: string;
    title: string;
    description: string;
    remote: boolean;
    url: string;
    tags: string[];
    location: string;
    created_at: number;
  }
  const data = await fetchJsonWithTimeout<{ data?: ArbeitJob[] }>(
    `https://www.arbeitnow.com/api/job-board-api`
  );
  return (data.data ?? []).slice(0, 25).map((j) => {
    const text = stripHtml(j.description ?? "");
    return {
      id: makeJobId("arbeitnow", j.company_name.toLowerCase(), j.slug),
      externalId: j.slug,
      source: "arbeitnow",
      company: j.company_name,
      companySlug: j.company_name.toLowerCase().replace(/[^a-z0-9]+/g, "-"),
      title: j.title,
      location: j.location || (j.remote ? "Remote" : "Europe"),
      remote: Boolean(j.remote),
      department: j.tags?.[0] ?? null,
      salary: extractSalarySnippet(text),
      postedAt: j.created_at ? new Date(j.created_at * 1000).toISOString() : null,
      applyUrl: j.url,
      descriptionHtml: j.description ?? "",
      descriptionText: text,
      contactEmail: extractContactEmail(text),
      hiringRole: inferHiringRole(j.title, j.tags?.[0] ?? null),
    };
  });
}

function extractSalarySnippet(text: string): string | null {
  const m = text.match(/(\$|£|€)\s*\d{2,3}[,.]?\d{0,3}\s*[kK]?(?:\s*[-–to]+\s*(\$|£|€)?\s*\d{2,3}[,.]?\d{0,3}\s*[kK]?)?/);
  return m ? m[0].trim() : null;
}

export async function fetchLiveJobs(params: {
  boards: BoardConfig[];
  roleQuery: string;
  keywords: string[];
  where: string;
}): Promise<{ jobs: JobPosting[]; stats: SourceStats[] }> {
  const { boards, roleQuery, keywords, where } = params;
  const statsMap = new Map<string, SourceStats>();

  const initStat = (source: string, name: string) => {
    if (!statsMap.has(source)) {
      statsMap.set(source, { source, name, scannedBoards: 0, fetchedJobs: 0 });
    }
    return statsMap.get(source)!;
  };

  const tasks: Array<Promise<JobPosting[]>> = [];

  for (const board of boards) {
    const label =
      board.provider === "greenhouse"
        ? "Greenhouse"
        : board.provider === "lever"
          ? "Lever"
          : "Ashby";
    const stat = initStat(board.provider, label);
    stat.scannedBoards += 1;

    tasks.push(
      (async () => {
        try {
          const list =
            board.provider === "greenhouse"
              ? await fetchGreenhouseBoard(board)
              : board.provider === "lever"
                ? await fetchLeverBoard(board)
                : await fetchAshbyBoard(board);
          stat.fetchedJobs += list.length;
          return list;
        } catch {
          return [];
        }
      })()
    );
  }

  const remotiveStat = initStat("remotive", "Remotive");
  remotiveStat.scannedBoards = 1;
  tasks.push(
    fetchRemotiveJobs(roleQuery)
      .then((list) => {
        remotiveStat.fetchedJobs += list.length;
        return list;
      })
      .catch((err) => {
        remotiveStat.error = err instanceof Error ? err.message : "Failed";
        return [];
      })
  );

  const arbeitStat = initStat("arbeitnow", "Arbeitnow");
  arbeitStat.scannedBoards = 1;
  tasks.push(
    fetchArbeitnowJobs()
      .then((list) => {
        arbeitStat.fetchedJobs += list.length;
        return list;
      })
      .catch((err) => {
        arbeitStat.error = err instanceof Error ? err.message : "Failed";
        return [];
      })
  );

  // Isolated Naukri job-alert email adapter (IMAP read-only; skips cleanly if unconfigured or fails)
  const naukriStat = initStat("naukri", "Naukri (Alert Emails)");
  naukriStat.scannedBoards = 1;
  tasks.push(
    fetchNaukriAlertJobs()
      .then((list) => {
        naukriStat.fetchedJobs += list.length;
        return list;
      })
      .catch((err) => {
        naukriStat.error = err instanceof Error ? err.message : "Naukri alert adapter failed";
        return [];
      })
  );

  // Isolated Hirist public listings adapter (skips cleanly if blocked or layout changed)
  const hiristStat = initStat("hirist", "Hirist");
  hiristStat.scannedBoards = 1;
  tasks.push(
    fetchHiristJobs(roleQuery)
      .then((list) => {
        hiristStat.fetchedJobs += list.length;
        return list;
      })
      .catch((err) => {
        hiristStat.error = err instanceof Error ? err.message : "Hirist adapter failed";
        return [];
      })
  );

  // Promise.allSettled guarantees one broken source (e.g. Naukri/Hirist) never stops the rest.
  const settled = await Promise.allSettled(tasks);
  const allJobs = settled.flatMap((r) => (r.status === "fulfilled" ? r.value : []));

  // Pre-filter gently to relevant roles/locations when we have many results, keeping all strong title hits
  const queryTerms = [
    ...new Set(
      [roleQuery, ...keywords]
        .join(" ")
        .toLowerCase()
        .split(/[^a-z0-9.+#]+/)
        .filter((w) => w.length >= 2)
    ),
  ];

  const whereLower = where.trim().toLowerCase();
  const scoredPrefilter = allJobs
    .map((job) => {
      const titleLower = job.title.toLowerCase();
      let relevance = 0;
      for (const term of queryTerms) {
        if (titleLower.includes(term)) relevance += 3;
        else if (job.descriptionText.toLowerCase().includes(term)) relevance += 1;
      }
      if (matchesIndiaLocation(job.location, job.remote, whereLower)) {
        relevance += 2;
      }
      if (
        (whereLower === "india" || whereLower === "bengaluru" || whereLower === "bangalore" || whereLower === "gurugram" || whereLower === "gurgaon" || whereLower === "delhi" || whereLower === "mumbai" || whereLower === "hyderabad" || whereLower === "pune" || whereLower === "chennai") &&
        isUsOrEuRestrictedRemote(job.location, job.descriptionText)
      ) {
        relevance -= 3;
      }
      return { job, relevance };
    })
    .filter((item) => item.relevance > 0 || queryTerms.length === 0)
    .sort((a, b) => b.relevance - a.relevance)
    .slice(0, 80)
    .map((item) => item.job);

  return {
    jobs: scoredPrefilter,
    stats: Array.from(statsMap.values()),
  };
}

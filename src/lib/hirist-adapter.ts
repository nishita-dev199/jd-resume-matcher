import crypto from "node:crypto";
import { createLogger } from "./logger";
import type { JobPosting } from "./types";

function stripHtml(html: string): string {
  return html
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/\s+/g, " ")
    .trim();
}

interface JsonLdJobPosting {
  "@type"?: string;
  title?: string;
  description?: string;
  datePosted?: string;
  url?: string;
  hiringOrganization?: { name?: string };
  jobLocation?: { address?: { addressLocality?: string; addressRegion?: string } };
}

/**
 * Pure parser for Hirist public listing HTML (JSON-LD first, then public `/j/` anchor fallback).
 * Independently testable without network access.
 */
export function parseHiristListingHtml(html: string): JobPosting[] {
  const jobs: JobPosting[] = [];
  const seen = new Set<string>();

  // 1. Try structured JSON-LD JobPosting entries first
  const ldRegex =
    /<script[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi;
  let ldMatch: RegExpExecArray | null;
  while ((ldMatch = ldRegex.exec(html)) !== null) {
    try {
      const parsed = JSON.parse(ldMatch[1]) as unknown;
      const items: JsonLdJobPosting[] = Array.isArray(parsed)
        ? (parsed as JsonLdJobPosting[])
        : [parsed as JsonLdJobPosting];

      for (const item of items) {
        if (item?.["@type"] !== "JobPosting" || !item.title || !item.url) continue;
        if (seen.has(item.url)) continue;
        seen.add(item.url);

        const id = crypto
          .createHash("sha256")
          .update(`hirist:${item.url}`)
          .digest("hex")
          .slice(0, 20);
        const location =
          item.jobLocation?.address?.addressLocality ||
          item.jobLocation?.address?.addressRegion ||
          "India";
        const desc = stripHtml(item.description || "");

        jobs.push({
          id: `hirist:${id}`,
          externalId: id,
          source: "hirist",
          company: item.hiringOrganization?.name || "Hirist Listing",
          companySlug: (item.hiringOrganization?.name || "hirist")
            .toLowerCase()
            .replace(/[^a-z0-9]+/g, "-"),
          title: item.title.trim(),
          location,
          remote: /\bremote\b|\bwork from home\b|\bwfh\b/i.test(`${location} ${desc}`),
          department: null,
          salary: null,
          postedAt: item.datePosted || null,
          applyUrl: item.url,
          descriptionHtml: item.description || "",
          descriptionText: desc || `${item.title} at ${item.hiringOrganization?.name || "Hirist"}`,
          contactEmail: null,
          hiringRole: "Hiring Team",
        });
      }
    } catch {
      // Ignore malformed JSON-LD blocks and continue
    }
  }

  if (jobs.length > 0) return jobs;

  // 2. Fallback: extract public /j/ job links from listing HTML
  const linkRegex =
    /<a\s+[^>]*href=["'](https?:\/\/(?:www\.)?hirist\.tech\/j\/[^"']+|\/j\/[^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi;
  let linkMatch: RegExpExecArray | null;
  while ((linkMatch = linkRegex.exec(html)) !== null && jobs.length < 25) {
    const rawHref = linkMatch[1].startsWith("http")
      ? linkMatch[1]
      : `https://www.hirist.tech${linkMatch[1]}`;
    const url = rawHref.split("?")[0];
    if (seen.has(url)) continue;
    const title = stripHtml(linkMatch[2]).trim();
    if (title.length < 4 || title.length > 140) continue;
    seen.add(url);

    const id = crypto
      .createHash("sha256")
      .update(`hirist:${url}`)
      .digest("hex")
      .slice(0, 20);
    const snippet = stripHtml(html.slice(linkMatch.index, linkMatch.index + 500)).slice(0, 280);
    const loc =
      /\b(bengaluru|bangalore|mumbai|hyderabad|gurugram|gurgaon|noida|delhi|pune|chennai|remote)\b/i.exec(
        `${snippet} ${url}`
      )?.[1] ?? "India";

    jobs.push({
      id: `hirist:${id}`,
      externalId: id,
      source: "hirist",
      company: "Hirist Listing",
      companySlug: "hirist",
      title,
      location: loc,
      remote: /\bremote\b|\bwfh\b/i.test(`${snippet} ${url}`),
      department: null,
      salary: null,
      postedAt: null,
      applyUrl: url,
      descriptionHtml: "",
      descriptionText: snippet || `${title} (discovered on Hirist public listings).`,
      contactEmail: null,
      hiringRole: "Hiring Team",
    });
  }

  return jobs;
}

/**
 * Fetches public Hirist tech job listings (single polite request per scan).
 * Fails cleanly without throwing to other adapters if blocked or HTML changes.
 */
export async function fetchHiristJobs(roleQuery: string): Promise<JobPosting[]> {
  const log = createLogger("adapter:hirist");
  const slug = (roleQuery || "software-engineer")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
  const url = `https://www.hirist.tech/search/${encodeURIComponent(slug)}-jobs`;

  const res = await fetch(url, {
    headers: {
      "User-Agent": "Mozilla/5.0 (compatible; PersonalJobAssistant/1.0)",
      Accept: "text/html,application/xhtml+xml",
    },
    signal: AbortSignal.timeout(10000),
  });

  if (!res.ok) {
    throw new Error(`Hirist returned HTTP ${res.status}`);
  }

  const html = await res.text();
  if (/captcha|cf-browser-verification|access denied/i.test(html.slice(0, 4000))) {
    throw new Error("Hirist returned a verification/challenge page; skipped without bypassing.");
  }

  const jobs = parseHiristListingHtml(html);
  log.info("Fetched Hirist public listings", { url, jobsFound: jobs.length });
  return jobs;
}

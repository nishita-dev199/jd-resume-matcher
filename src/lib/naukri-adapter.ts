import crypto from "node:crypto";
import tls from "node:tls";
import { createLogger } from "./logger";
import type { JobPosting } from "./types";

function decodeQuotedPrintable(input: string): string {
  return input
    .replace(/=\r?\n/g, "")
    .replace(/=([0-9A-Fa-f]{2})/g, (_, hex) =>
      String.fromCharCode(parseInt(hex, 16))
    );
}

function stripTags(html: string): string {
  return html
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Pure parser for Naukri job-alert email HTML.
 * Independently testable without an IMAP connection.
 */
export function parseNaukriAlertHtml(
  rawEmail: string,
  fallbackSubject = "Naukri Job Alert"
): JobPosting[] {
  const decoded = decodeQuotedPrintable(rawEmail);
  const jobs: JobPosting[] = [];
  const seenUrls = new Set<string>();

  // Match public Naukri job-listing links inside alert emails
  const anchorRegex =
    /<a\s+[^>]*href=["'](https?:\/\/(?:www\.)?naukri\.com\/job-listings[^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi;

  let match: RegExpExecArray | null;
  while ((match = anchorRegex.exec(decoded)) !== null) {
    const rawUrl = match[1].replace(/&amp;/g, "&").split("?")[0];
    if (seenUrls.has(rawUrl)) continue;
    seenUrls.add(rawUrl);

    const anchorText = stripTags(match[2]).trim();
    const title = anchorText || fallbackSubject;
    if (title.length < 3 || /view all|unsubscribe|manage alert/i.test(title)) {
      continue;
    }

    // Grab nearby text after the link for best-effort company/location extraction
    const snippet = stripTags(decoded.slice(match.index, match.index + 600)).slice(0, 320);
    const id = crypto
      .createHash("sha256")
      .update(`naukri:${rawUrl}`)
      .digest("hex")
      .slice(0, 20);

    // Best-effort slug fallback from job-listings-<title>-<company>-<city>-...
    const slugPart = rawUrl.split("/job-listings-")[1] || "";
    const inferredLocation =
      /\b(bengaluru|bangalore|mumbai|hyderabad|gurugram|gurgaon|noida|delhi|pune|chennai|remote)\b/i.exec(
        `${snippet} ${slugPart}`
      )?.[1] ?? "India";

    jobs.push({
      id: `naukri:${id}`,
      externalId: id,
      source: "naukri",
      company: "Via Naukri Alert",
      companySlug: "naukri-alert",
      title,
      location: inferredLocation,
      remote: /\bremote\b|\bwork from home\b|\bwfh\b/i.test(snippet),
      department: null,
      salary: null,
      postedAt: new Date().toISOString(),
      applyUrl: rawUrl,
      descriptionHtml: "",
      descriptionText: snippet || `${title} — discovered from Naukri job-alert email.`,
      contactEmail: null,
      hiringRole: "Hiring Team",
    });
  }

  return jobs;
}

function sendImapCommand(
  socket: tls.TLSSocket,
  tag: string,
  command: string,
  timeoutMs = 10000
): Promise<string> {
  return new Promise((resolve, reject) => {
    let buffer = "";
    const timer = setTimeout(() => {
      cleanup();
      reject(new Error(`IMAP command timed out: ${command.split(" ")[0]}`));
    }, timeoutMs);

    const onData = (chunk: Buffer) => {
      buffer += chunk.toString("utf8");
      const doneRe = new RegExp(`^${tag} (OK|NO|BAD)\\b`, "m");
      if (doneRe.test(buffer)) {
        cleanup();
        resolve(buffer);
      }
    };
    const onErr = (err: Error) => {
      cleanup();
      reject(err);
    };
    const cleanup = () => {
      clearTimeout(timer);
      socket.off("data", onData);
      socket.off("error", onErr);
    };

    socket.on("data", onData);
    socket.on("error", onErr);
    socket.write(`${tag} ${command}\r\n`);
  });
}

function waitForGreeting(socket: tls.TLSSocket, timeoutMs = 8000): Promise<string> {
  return new Promise((resolve, reject) => {
    let buffer = "";
    const timer = setTimeout(() => {
      cleanup();
      reject(new Error("IMAP greeting timed out"));
    }, timeoutMs);
    const onData = (chunk: Buffer) => {
      buffer += chunk.toString("utf8");
      if (buffer.includes("\r\n")) {
        cleanup();
        resolve(buffer);
      }
    };
    const onErr = (err: Error) => {
      cleanup();
      reject(err);
    };
    const cleanup = () => {
      clearTimeout(timer);
      socket.off("data", onData);
      socket.off("error", onErr);
    };
    socket.on("data", onData);
    socket.on("error", onErr);
  });
}

function escapeImapString(val: string): string {
  return val.replace(/\\/g, "\\\\").replace(/"/g, '\\"');
}

/**
 * Reads Naukri job-alert emails over IMAP/TLS in read-only mode (EXAMINE + BODY.PEEK[]).
 * Never scrapes Naukri directly and never logs IMAP credentials.
 */
export async function fetchNaukriAlertJobs(): Promise<JobPosting[]> {
  const log = createLogger("adapter:naukri-imap");
  const host = process.env.IMAP_HOST?.trim() || "imap.gmail.com";
  const port = Number(process.env.IMAP_PORT || 993);
  const user = process.env.IMAP_USER?.trim() || "";
  const pass = process.env.IMAP_PASS?.trim() || "";
  const folder = process.env.NAUKRI_ALERT_FOLDER?.trim() || "INBOX";
  const maxEmails = Math.max(1, Math.min(30, Number(process.env.NAUKRI_MAX_EMAILS || 15)));

  if (!user || !pass) {
    throw new Error(
      "IMAP_USER / IMAP_PASS not set in .env.local (Naukri alert email reader skipped safely)."
    );
  }

  let socket: tls.TLSSocket | null = null;
  try {
    socket = await new Promise<tls.TLSSocket>((resolve, reject) => {
      const s = tls.connect({ host, port, servername: host }, () => resolve(s));
      s.setTimeout(12000, () => s.destroy(new Error("IMAP TLS connect timeout")));
      s.once("error", reject);
    });

    await waitForGreeting(socket);

    const loginRes = await sendImapCommand(
      socket,
      "A1",
      `LOGIN "${escapeImapString(user)}" "${escapeImapString(pass)}"`
    );
    if (!/^A1 OK\b/m.test(loginRes)) {
      throw new Error("IMAP login failed (check IMAP_USER / App Password in .env.local).");
    }

    // Read-only mailbox selection so we never alter message flags.
    const examineRes = await sendImapCommand(
      socket,
      "A2",
      `EXAMINE "${escapeImapString(folder)}"`
    );
    if (!/^A2 OK\b/m.test(examineRes)) {
      throw new Error(`IMAP mailbox "${folder}" could not be opened.`);
    }

    const searchRes = await sendImapCommand(socket, "A3", 'SEARCH FROM "naukri"');
    const match = searchRes.match(/^\* SEARCH\s*(.*)$/m);
    const ids = (match?.[1] || "")
      .trim()
      .split(/\s+/)
      .filter((n) => /^\d+$/.test(n))
      .slice(-maxEmails);

    if (ids.length === 0) {
      log.info("No Naukri job-alert emails found in mailbox", { folder });
      return [];
    }

    const allJobs: JobPosting[] = [];
    const seen = new Set<string>();
    let seq = 4;

    for (const msgId of ids) {
      const tag = `A${seq++}`;
      const fetchRes = await sendImapCommand(
        socket,
        tag,
        `FETCH ${msgId} (BODY.PEEK[])`,
        12000
      );
      const parsed = parseNaukriAlertHtml(fetchRes);
      for (const job of parsed) {
        if (!seen.has(job.applyUrl)) {
          seen.add(job.applyUrl);
          allJobs.push(job);
        }
      }
    }

    await sendImapCommand(socket, `A${seq}`, "LOGOUT").catch(() => {});
    log.info("Parsed Naukri job-alert emails", {
      emailsScanned: ids.length,
      jobsFound: allJobs.length,
    });
    return allJobs;
  } finally {
    if (socket && !socket.destroyed) {
      socket.destroy();
    }
  }
}

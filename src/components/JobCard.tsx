"use client";

import React, { useState } from "react";
import {
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  Mail,
  Send,
  Sparkles,
} from "lucide-react";
import type { MatchedJob } from "@/lib/types";

interface JobCardProps {
  job: MatchedJob;
  threshold: number;
  applyingId: string | null;
  onApply: (jobId: string, mode?: "dry_run" | "email_outreach" | "browser_assisted") => Promise<void>;
  onOpenDraft: (job: MatchedJob) => void;
}

export function JobCard({
  job,
  threshold,
  applyingId,
  onApply,
  onOpenDraft,
}: JobCardProps) {
  const [expanded, setExpanded] = useState(false);
  const score = job.match?.score ?? 0;
  const eligible = score >= threshold;
  const app = job.application;

  const badgeClass =
    score >= threshold
      ? "bg-emerald-500 text-white shadow-[0_8px_18px_-6px_#10b981]"
      : score >= 60
        ? "bg-amber-400 text-neutral-900"
        : "bg-neutral-200 text-neutral-700";

  const statusPill = app ? (
    <span
      className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold ${
        app.status === "applied"
          ? "bg-emerald-100 text-emerald-800"
          : app.status === "queued"
            ? "bg-sky-100 text-sky-800"
            : app.status === "needs_review"
              ? "bg-amber-100 text-amber-800"
              : app.status === "failed"
                ? "bg-rose-100 text-rose-700"
                : "bg-neutral-100 text-neutral-600"
      }`}
    >
      <CheckCircle2 className="w-3.5 h-3.5" />
      {app.status === "applied"
        ? "Applied"
        : app.status === "queued"
          ? "Auto-queued"
          : app.status === "needs_review"
            ? "Ready for review"
            : app.status}
    </span>
  ) : null;

  return (
    <article
      className={`rounded-3xl bg-white border p-5 transition-all shadow-[0_8px_24px_rgba(23,23,23,0.05)] ${
        eligible ? "border-emerald-300 ring-1 ring-emerald-100" : "border-neutral-200"
      }`}
    >
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex items-start gap-3.5 min-w-0 flex-1">
          <div
            className={`shrink-0 flex flex-col items-center justify-center w-16 h-16 rounded-2xl font-bold tabular-nums ${badgeClass}`}
          >
            <span className="text-xl leading-none">{score}%</span>
            <span className="text-[10px] uppercase tracking-wider opacity-90 mt-0.5">
              match
            </span>
          </div>

          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-sm font-bold text-neutral-500">{job.company}</span>
              <span className="px-2 py-0.5 rounded-full bg-neutral-100 text-[11px] font-semibold uppercase text-neutral-600">
                {job.source}
              </span>
              {eligible && (
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 text-xs font-bold">
                  <Sparkles className="w-3 h-3" /> {threshold}%+ Auto-Apply Match
                </span>
              )}
              {statusPill}
            </div>

            <h3 className="mt-1 font-serif text-[25px] leading-[1.12] text-neutral-900">
              {job.title}
            </h3>

            <div className="mt-2 flex flex-wrap items-center gap-2 text-xs font-semibold text-neutral-600">
              <span className="px-2.5 py-1 rounded-full bg-neutral-100">{job.location}</span>
              {job.salary && (
                <span className="px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-800">
                  {job.salary}
                </span>
              )}
              {job.contactEmail && (
                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-violet-50 text-violet-800">
                  <Mail className="w-3 h-3" /> {job.contactEmail}
                </span>
              )}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={applyingId === job.id}
            onClick={() => onApply(job.id)}
            className={`inline-flex items-center gap-1.5 h-10 px-4 rounded-xl text-sm font-bold transition-colors ${
              eligible
                ? "bg-rose-500 text-white hover:bg-neutral-900 shadow-[0_8px_18px_-6px_rgba(244,63,94,0.5)]"
                : "bg-neutral-900 text-white hover:bg-neutral-700"
            } disabled:opacity-50`}
          >
            <Send className="w-3.5 h-3.5" />
            <span>{applyingId === job.id ? "Applying..." : app ? "Apply / Re-run" : "Apply Now"}</span>
          </button>

          {app && (
            <button
              type="button"
              onClick={() => onOpenDraft(job)}
              className="h-10 px-3.5 rounded-xl border border-neutral-200 bg-neutral-50 text-sm font-semibold text-neutral-800 hover:border-neutral-900"
            >
              View Draft
            </button>
          )}

          <a
            href={job.applyUrl}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1 h-10 px-3.5 rounded-xl border border-neutral-200 bg-white text-sm font-semibold text-neutral-700 hover:border-neutral-900"
          >
            <span>JD</span>
            <ExternalLink className="w-3.5 h-3.5" />
          </a>
        </div>
      </div>

      {/* Matched & Missing Skills */}
      {job.match && (
        <div className="mt-4 pt-3 border-t border-dashed border-neutral-200 flex flex-col gap-2.5">
          <div className="flex flex-wrap gap-1.5">
            {job.match.matchedSkills.slice(0, 8).map((s) => (
              <span
                key={`m-${s}`}
                className="px-2.5 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-xs font-semibold text-emerald-800"
              >
                ✓ {s}
              </span>
            ))}
            {job.match.missingSkills.slice(0, 5).map((s) => (
              <span
                key={`x-${s}`}
                className="px-2.5 py-0.5 rounded-full bg-rose-50 border border-rose-200 text-xs font-medium text-rose-700"
              >
                Missing: {s}
              </span>
            ))}
          </div>

          <div className="flex items-center justify-between gap-2 text-xs text-neutral-500">
            <span>
              Skills {job.match.breakdown.skillsScore}/45 · Role {job.match.breakdown.roleScore}/20 ·
              Keywords {job.match.breakdown.semanticScore}/20 · Exp {job.match.breakdown.experienceScore}/10 ·
              Loc {job.match.breakdown.locationScore}/5 ({job.match.method})
            </span>
            <button
              type="button"
              onClick={() => setExpanded((v) => !v)}
              className="inline-flex items-center gap-1 font-semibold text-neutral-700 hover:text-neutral-900"
            >
              <span>{expanded ? "Hide JD" : "Show JD & reasons"}</span>
              {expanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
            </button>
          </div>

          {expanded && (
            <div className="mt-2 p-4 rounded-2xl bg-neutral-50 border border-neutral-200 text-xs sm:text-sm text-neutral-700 space-y-2">
              {job.match.reasons.length > 0 && (
                <ul className="list-disc pl-5 space-y-1">
                  {job.match.reasons.map((r, i) => (
                    <li key={i}>{r}</li>
                  ))}
                </ul>
              )}
              <p className="whitespace-pre-line text-xs text-neutral-600 max-h-60 overflow-y-auto pt-2 border-t border-neutral-200">
                {job.descriptionText.slice(0, 2400)}
                {job.descriptionText.length > 2400 ? "..." : ""}
              </p>
            </div>
          )}
        </div>
      )}
    </article>
  );
}

"use client";

import React, { useState } from "react";
import { Check, Chrome, Copy, Mail, X } from "lucide-react";
import type { MatchedJob } from "@/lib/types";

interface DraftModalProps {
  job: MatchedJob;
  onClose: () => void;
  onApplyWithMode: (
    jobId: string,
    mode: "email_outreach" | "browser_assisted",
    recipient?: string
  ) => Promise<void>;
  onMarkApplied: (jobId: string, subject: string, body: string) => Promise<void>;
}

export function DraftModal({
  job,
  onClose,
  onApplyWithMode,
  onMarkApplied,
}: DraftModalProps) {
  const app = job.application;
  const [recipient, setRecipient] = useState(app?.recipient ?? job.contactEmail ?? "");
  const [subject, setSubject] = useState(app?.draftSubject ?? "");
  const [body, setBody] = useState(app?.draftBody ?? "");
  const [copied, setCopied] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);

  if (!app) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-neutral-900/50 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl rounded-[28px] bg-white p-6 shadow-2xl space-y-4 max-h-[92vh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <span className="text-xs font-bold uppercase tracking-wider text-emerald-700">
              {app.matchScore}% Match · {app.status}
            </span>
            <h3 className="font-serif text-3xl text-neutral-900 leading-tight">
              {job.title} @ {job.company}
            </h3>
            {app.notes && <p className="mt-1 text-xs text-neutral-500">{app.notes}</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-9 h-9 rounded-full border border-neutral-200 flex items-center justify-center hover:border-neutral-900"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="space-y-3">
          <label className="block text-xs font-semibold text-neutral-600">
            Hiring / Recruiting Email (optional for email outreach)
            <input
              value={recipient}
              onChange={(e) => setRecipient(e.target.value)}
              placeholder="hiring@company.com"
              className="mt-1 w-full h-10 px-3 rounded-xl border border-neutral-200 text-sm text-neutral-900"
            />
          </label>
          <label className="block text-xs font-semibold text-neutral-600">
            Subject
            <input
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              className="mt-1 w-full h-10 px-3 rounded-xl border border-neutral-200 text-sm text-neutral-900"
            />
          </label>
          <label className="block text-xs font-semibold text-neutral-600">
            Tailored Cover Note / Cold Email
            <textarea
              value={body}
              onChange={(e) => setBody(e.target.value)}
              rows={9}
              className="mt-1 w-full rounded-xl border border-neutral-200 p-3 text-sm text-neutral-900 leading-relaxed"
            />
          </label>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={busy !== null || !recipient.trim()}
              onClick={async () => {
                setBusy("email");
                await onApplyWithMode(job.id, "email_outreach", recipient.trim());
                setBusy(null);
              }}
              className="inline-flex items-center gap-1.5 h-10 px-4 rounded-xl bg-rose-500 text-white text-sm font-bold hover:bg-neutral-900 disabled:opacity-40"
            >
              <Mail className="w-4 h-4" />
              <span>{busy === "email" ? "Sending..." : "Send Email + Resume"}</span>
            </button>

            <button
              type="button"
              disabled={busy !== null}
              onClick={async () => {
                setBusy("browser");
                await onApplyWithMode(job.id, "browser_assisted");
                setBusy(null);
              }}
              className="inline-flex items-center gap-1.5 h-10 px-4 rounded-xl bg-neutral-900 text-white text-sm font-bold hover:bg-neutral-700 disabled:opacity-40"
            >
              <Chrome className="w-4 h-4" />
              <span>{busy === "browser" ? "Opening Chrome..." : "Pre-fill ATS in Chrome"}</span>
            </button>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={async () => {
                await navigator.clipboard.writeText(`${subject}\n\n${body}`);
                setCopied(true);
                setTimeout(() => setCopied(false), 1500);
              }}
              className="inline-flex items-center gap-1.5 h-10 px-3.5 rounded-xl border border-neutral-200 text-sm font-semibold hover:border-neutral-900"
            >
              <Copy className="w-3.5 h-3.5" />
              <span>{copied ? "Copied" : "Copy"}</span>
            </button>
            <button
              type="button"
              onClick={async () => {
                await onMarkApplied(job.id, subject, body);
                onClose();
              }}
              className="inline-flex items-center gap-1.5 h-10 px-3.5 rounded-xl bg-emerald-600 text-white text-sm font-semibold hover:bg-emerald-700"
            >
              <Check className="w-4 h-4" />
              <span>Mark Applied</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

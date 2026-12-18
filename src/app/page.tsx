"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  CheckCircle2,
  ClipboardCheck,
  Loader2,
  PlusCircle,
  Radar,
  Settings,
  Sliders,
  Sparkles,
  Zap,
} from "lucide-react";
import type {
  AppSettings,
  ApplicationRecord,
  ApplyMode,
  CandidateProfile,
  EmailTone,
  MatchedJob,
  SourceStats,
} from "@/lib/types";
import { ProfilePanel } from "@/components/ProfilePanel";
import { JobCard } from "@/components/JobCard";
import { DraftModal } from "@/components/DraftModal";
import { SettingsModal } from "@/components/SettingsModal";

export default function HomePage() {
  const [loadingState, setLoadingState] = useState(true);
  const [profile, setProfile] = useState<CandidateProfile | null>(null);
  const [settings, setSettings] = useState<AppSettings | null>(null);
  const [jobs, setJobs] = useState<MatchedJob[]>([]);
  const [applications, setApplications] = useState<ApplicationRecord[]>([]);
  const [stats, setStats] = useState<SourceStats[]>([]);

  const [tab, setTab] = useState<"matches" | "applications">("matches");
  const [filter, setFilter] = useState<"all" | "eligible" | "applied">("all");
  const [showCustomJd, setShowCustomJd] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [draftJob, setDraftJob] = useState<MatchedJob | null>(null);

  const [uploading, setUploading] = useState(false);
  const [scanning, setScanning] = useState(false);
  const [applyingId, setApplyingId] = useState<string | null>(null);
  const [bannerMsg, setBannerMsg] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  // Local scan controls synced from settings
  const [roleQuery, setRoleQuery] = useState("Software Engineer");
  const [where, setWhere] = useState("remote");
  const [minScore, setMinScore] = useState(80);
  const [autoApplyEnabled, setAutoApplyEnabled] = useState(true);
  const [applyMode, setApplyMode] = useState<ApplyMode>("dry_run");
  const [tone, setTone] = useState<EmailTone>("confident");

  // Custom JD tester state
  const [customCompany, setCustomCompany] = useState("");
  const [customTitle, setCustomTitle] = useState("");
  const [customUrl, setCustomUrl] = useState("");
  const [customEmail, setCustomEmail] = useState("");
  const [customJdText, setCustomJdText] = useState("");
  const [scoringCustom, setScoringCustom] = useState(false);

  const loadState = useCallback(async () => {
    try {
      const res = await fetch("/api/state");
      if (!res.ok) return;
      const data = await res.json();
      setProfile(data.profile ?? null);
      setSettings(data.settings ?? null);
      setJobs(data.jobs ?? []);
      setApplications(data.applications ?? []);
      if (data.settings) {
        setRoleQuery(data.settings.roleQuery || data.profile?.roles?.[0] || "Software Engineer");
        setWhere(data.settings.where || "remote");
        setMinScore(data.settings.minScore ?? 80);
        setAutoApplyEnabled(Boolean(data.settings.autoApplyEnabled));
        setApplyMode(data.settings.applyMode || "dry_run");
        setTone(data.settings.tone || "confident");
      }
    } finally {
      setLoadingState(false);
    }
  }, []);

  useEffect(() => {
    void loadState();
  }, [loadState]);

  const handleUploadFile = async (file: File) => {
    setUploading(true);
    setBannerMsg(null);
    try {
      const form = new FormData();
      form.append("file", file);
      const res = await fetch("/api/resume", { method: "POST", body: form });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Upload failed");
      setProfile(data.profile);
      if (data.profile?.roles?.[0]) {
        setRoleQuery(data.profile.roles[0]);
      }
      setBannerMsg({
        type: "ok",
        text: `Parsed ${data.profile.fullName}'s resume (${data.profile.skills.length} skills found). Ready to scan live job boards.`,
      });
    } catch (err) {
      setBannerMsg({
        type: "err",
        text: err instanceof Error ? err.message : "Failed to parse resume",
      });
    } finally {
      setUploading(false);
    }
  };

  const handlePasteResume = async (text: string) => {
    setUploading(true);
    setBannerMsg(null);
    try {
      const res = await fetch("/api/resume", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text, fileName: "pasted-resume.txt" }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Parse failed");
      setProfile(data.profile);
      if (data.profile?.roles?.[0]) {
        setRoleQuery(data.profile.roles[0]);
      }
      setBannerMsg({
        type: "ok",
        text: `Resume parsed (${data.profile.skills.length} skills extracted).`,
      });
    } catch (err) {
      setBannerMsg({
        type: "err",
        text: err instanceof Error ? err.message : "Failed to parse resume",
      });
    } finally {
      setUploading(false);
    }
  };

  const handleUpdateProfile = async (patch: Partial<CandidateProfile>) => {
    const res = await fetch("/api/resume", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(patch),
    });
    const data = await res.json();
    if (res.ok && data.profile) setProfile(data.profile);
  };

  const handleScan = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!profile) {
      setBannerMsg({ type: "err", text: "Upload or paste your resume first." });
      return;
    }
    setScanning(true);
    setBannerMsg(null);
    try {
      const res = await fetch("/api/hunt/scan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          roleQuery,
          where,
          minScore,
          autoApplyEnabled,
          applyMode,
          tone,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Scan failed");
      setJobs(data.jobs ?? []);
      setStats(data.stats ?? []);
      await loadState();
      setBannerMsg({
        type: "ok",
        text: `Scanned ${data.summary.scanned} jobs · ${data.summary.eligibleCount} matched ≥ ${data.summary.threshold}% · ${data.summary.autoAppliedCount} auto-processed.`,
      });
    } catch (err) {
      setBannerMsg({
        type: "err",
        text: err instanceof Error ? err.message : "Scan failed",
      });
    } finally {
      setScanning(false);
    }
  };

  const handleScoreCustomJd = async (e: React.FormEvent) => {
    e.preventDefault();
    setScoringCustom(true);
    setBannerMsg(null);
    try {
      const res = await fetch("/api/jobs/custom", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          company: customCompany,
          title: customTitle,
          applyUrl: customUrl,
          contactEmail: customEmail,
          descriptionText: customJdText,
          autoApplyIfEligible: autoApplyEnabled,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to score JD");
      await loadState();
      setShowCustomJd(false);
      setCustomJdText("");
      setBannerMsg({
        type: "ok",
        text: `Custom JD scored ${data.match.score}% (${data.match.eligible ? `≥ ${minScore}% — auto-processed!` : `below ${minScore}% threshold`}).`,
      });
    } catch (err) {
      setBannerMsg({
        type: "err",
        text: err instanceof Error ? err.message : "Scoring failed",
      });
    } finally {
      setScoringCustom(false);
    }
  };

  const handleApplyJob = async (
    jobId: string,
    mode?: "dry_run" | "email_outreach" | "browser_assisted",
    recipient?: string
  ) => {
    setApplyingId(jobId);
    setBannerMsg(null);
    try {
      const res = await fetch("/api/apply", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          jobId,
          forceMode: mode,
          overrideRecipient: recipient,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Apply failed");
      await loadState();
      setBannerMsg({
        type: "ok",
        text: `${data.application.company} (${data.application.status}): ${data.application.notes}`,
      });
    } catch (err) {
      setBannerMsg({
        type: "err",
        text: err instanceof Error ? err.message : "Apply failed",
      });
    } finally {
      setApplyingId(null);
    }
  };

  const handleMarkApplied = async (jobId: string, subject: string, body: string) => {
    await fetch("/api/apply", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        jobId,
        markStatus: "applied",
        draftSubject: subject,
        draftBody: body,
      }),
    });
    await loadState();
  };

  const handleSaveSettings = async (patch: Partial<AppSettings>) => {
    const res = await fetch("/api/settings", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(patch),
    });
    if (res.ok) {
      await loadState();
      setBannerMsg({ type: "ok", text: "Settings saved." });
    }
  };

  const eligibleCount = useMemo(
    () => jobs.filter((j) => (j.match?.score ?? 0) >= minScore).length,
    [jobs, minScore]
  );

  const filteredJobs = useMemo(() => {
    if (filter === "eligible") return jobs.filter((j) => (j.match?.score ?? 0) >= minScore);
    if (filter === "applied") return jobs.filter((j) => Boolean(j.application));
    return jobs;
  }, [jobs, filter, minScore]);

  return (
    <div className="min-h-screen pb-20">
      {/* Top Navigation */}
      <nav className="max-w-6xl mx-auto px-5 md:px-8 py-5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <span className="flex items-center justify-center w-10 h-10 rounded-2xl bg-neutral-900 text-white font-serif text-2xl">
            *
          </span>
          <div>
            <span className="font-serif text-2xl text-neutral-900 block leading-none">
              The Anti Job Board
            </span>
            <span className="text-[11px] font-bold uppercase tracking-wider text-rose-600">
              Personal Edition · {minScore}%+ Auto-Apply
            </span>
          </div>
        </div>

        <div className="flex items-center gap-2 sm:gap-3">
          <button
            type="button"
            onClick={() => setTab("matches")}
            className={`h-10 px-4 rounded-full text-sm font-semibold transition-colors ${
              tab === "matches"
                ? "bg-neutral-900 text-white"
                : "bg-white/80 border border-neutral-200 text-neutral-700 hover:border-neutral-900"
            }`}
          >
            Matches ({jobs.length})
          </button>
          <button
            type="button"
            onClick={() => setTab("applications")}
            className={`h-10 px-4 rounded-full text-sm font-semibold transition-colors inline-flex items-center gap-1.5 ${
              tab === "applications"
                ? "bg-neutral-900 text-white"
                : "bg-white/80 border border-neutral-200 text-neutral-700 hover:border-neutral-900"
            }`}
          >
            <ClipboardCheck className="w-4 h-4" />
            <span>Applications ({applications.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setShowSettings(true)}
            className="h-10 px-4 rounded-full bg-white border border-neutral-200 text-sm font-semibold text-neutral-800 hover:border-neutral-900 inline-flex items-center gap-1.5"
          >
            <Settings className="w-4 h-4" />
            <span className="hidden sm:inline">Settings</span>
          </button>
        </div>
      </nav>

      <main className="max-w-5xl mx-auto px-5 md:px-8 space-y-6">
        {/* Hero */}
        <header className="text-center pt-4 pb-2 space-y-3">
          <h1 className="font-serif text-[46px] sm:text-[64px] leading-[1.02] tracking-[-0.02em] text-neutral-900">
            Your job search,{" "}
            <span className="relative inline-block">
              <span className="relative z-10">on autopilot.</span>
              <svg
                viewBox="0 0 300 10"
                preserveAspectRatio="none"
                aria-hidden="true"
                className="absolute left-0 -bottom-1.5 w-full h-3.5"
              >
                <path
                  d="M0 6 C 30 3, 60 8, 90 5 S 150 7, 180 4 S 240 8, 270 5 S 290 6, 300 5"
                  stroke="#f43f5e"
                  strokeWidth="2.8"
                  strokeLinecap="round"
                  fill="none"
                />
              </svg>
            </span>
          </h1>
          <p className="max-w-xl mx-auto text-sm sm:text-base text-neutral-600 font-medium">
            Give me your resume. I scan live startup job boards, compute your exact JD-to-resume
            match score, and automatically apply or draft tailored outreach when a role scores{" "}
            <strong className="text-neutral-900">{minScore}% or higher</strong>.
          </p>
        </header>

        {bannerMsg && (
          <div
            role="status"
            className={`rounded-2xl px-4 py-3 text-sm font-semibold border ${
              bannerMsg.type === "ok"
                ? "bg-emerald-50 border-emerald-200 text-emerald-900"
                : "bg-rose-50 border-rose-200 text-rose-800"
            }`}
          >
            {bannerMsg.text}
          </div>
        )}

        {/* Step 1: Resume Panel */}
        <ProfilePanel
          profile={profile}
          uploading={uploading}
          onUploadFile={handleUploadFile}
          onPasteResume={handlePasteResume}
          onUpdateProfile={handleUpdateProfile}
        />

        {/* Step 2: Hunt & 80%+ Auto-Apply Controls */}
        <section className="rounded-[28px] bg-white border border-neutral-200 p-5 sm:p-7 shadow-[0_20px_60px_rgba(23,23,23,0.08)] space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <span className="flex items-center justify-center w-11 h-11 rounded-2xl bg-amber-500 text-white shadow-[0_8px_18px_-6px_#f59e0b]">
                <Radar className={`w-5 h-5 ${scanning ? "spin-slow" : ""}`} />
              </span>
              <div>
                <h2 className="text-[19px] font-bold text-neutral-900 leading-tight">
                  2. Scan live boards & auto-apply above {minScore}%
                </h2>
                <p className="text-sm text-neutral-500">
                  Pulls live JDs from Greenhouse, Ashby, Lever, Remotive & Arbeitnow
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setShowCustomJd((v) => !v)}
              className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-full border border-neutral-200 bg-neutral-50 text-xs font-bold text-neutral-700 hover:border-neutral-900"
            >
              <PlusCircle className="w-3.5 h-3.5" />
              <span>{showCustomJd ? "Hide Custom JD" : "Test a Specific JD"}</span>
            </button>
          </div>

          <form onSubmit={handleScan} className="grid grid-cols-1 sm:grid-cols-12 gap-3">
            <div className="sm:col-span-4">
              <label className="block text-xs font-semibold text-neutral-500 mb-1">
                Target Role
              </label>
              <input
                value={roleQuery}
                onChange={(e) => setRoleQuery(e.target.value)}
                placeholder="e.g. Full-Stack Engineer"
                className="w-full h-11 px-3.5 rounded-xl border border-neutral-200 text-sm font-medium outline-none focus:border-neutral-900"
              />
            </div>

            <div className="sm:col-span-3">
              <label className="block text-xs font-semibold text-neutral-500 mb-1">
                Location
              </label>
              <select
                value={where}
                onChange={(e) => setWhere(e.target.value)}
                className="w-full h-11 px-3 rounded-xl border border-neutral-200 text-sm font-medium bg-white outline-none focus:border-neutral-900"
              >
                <option value="remote">Remote</option>
                <option value="anywhere">Anywhere</option>
                <option value="san francisco">San Francisco</option>
                <option value="new york">New York</option>
                <option value="london">London</option>
                <option value="berlin">Berlin</option>
                <option value="bangalore">Bangalore</option>
              </select>
            </div>

            <div className="sm:col-span-3">
              <label className="block text-xs font-semibold text-neutral-500 mb-1">
                Apply Action ({minScore}%+ matches)
              </label>
              <select
                value={applyMode}
                onChange={(e) => setApplyMode(e.target.value as ApplyMode)}
                className="w-full h-11 px-3 rounded-xl border border-neutral-200 text-sm font-medium bg-white outline-none focus:border-neutral-900"
              >
                <option value="dry_run">Dry Run (Draft & Queue)</option>
                <option value="email_outreach">Email Outreach (SMTP)</option>
                <option value="browser_assisted">Chrome ATS Pre-fill</option>
                <option value="both">Email first, else Chrome</option>
              </select>
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-neutral-500 mb-1">
                Email Tone
              </label>
              <select
                value={tone}
                onChange={(e) => setTone(e.target.value as EmailTone)}
                className="w-full h-11 px-3 rounded-xl border border-neutral-200 text-sm font-medium bg-white outline-none focus:border-neutral-900"
              >
                <option value="confident">Confident</option>
                <option value="polite">Polite</option>
                <option value="spicy">Spicy</option>
              </select>
            </div>

            <div className="sm:col-span-12 flex flex-wrap items-center justify-between gap-4 pt-2 border-t border-dashed border-neutral-200">
              <div className="flex flex-wrap items-center gap-5">
                <label className="flex items-center gap-2.5 text-xs sm:text-sm font-semibold text-neutral-700">
                  <Sliders className="w-4 h-4 text-rose-500" />
                  <span>Threshold:</span>
                  <input
                    type="range"
                    min={50}
                    max={95}
                    step={5}
                    value={minScore}
                    onChange={(e) => setMinScore(Number(e.target.value))}
                    className="accent-rose-500"
                  />
                  <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 font-bold tabular-nums">
                    {minScore}%
                  </span>
                </label>

                <label className="inline-flex items-center gap-2 text-xs sm:text-sm font-semibold text-neutral-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={autoApplyEnabled}
                    onChange={(e) => setAutoApplyEnabled(e.target.checked)}
                    className="w-4 h-4 accent-rose-500 rounded"
                  />
                  <span>Auto-trigger apply when ≥ {minScore}%</span>
                </label>
              </div>

              <button
                type="submit"
                disabled={scanning || !profile}
                className="inline-flex items-center gap-2 h-12 px-6 rounded-2xl bg-rose-500 text-white font-bold text-sm sm:text-base shadow-[0_12px_24px_rgba(244,63,94,0.35)] hover:bg-neutral-900 transition-colors disabled:opacity-40"
              >
                {scanning ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Scanning & Scoring...</span>
                  </>
                ) : (
                  <>
                    <Zap className="w-4 h-4" />
                    <span>Find & Match Jobs</span>
                  </>
                )}
              </button>
            </div>
          </form>

          {showCustomJd && (
            <form
              onSubmit={handleScoreCustomJd}
              className="p-4 rounded-2xl bg-neutral-50 border border-neutral-200 space-y-3"
            >
              <div className="text-xs font-bold uppercase tracking-wider text-neutral-500">
                Score any specific Job Description against your resume
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5">
                <input
                  value={customCompany}
                  onChange={(e) => setCustomCompany(e.target.value)}
                  placeholder="Company name"
                  className="h-10 px-3 rounded-xl border border-neutral-200 bg-white text-sm"
                />
                <input
                  value={customTitle}
                  onChange={(e) => setCustomTitle(e.target.value)}
                  placeholder="Role title"
                  className="h-10 px-3 rounded-xl border border-neutral-200 bg-white text-sm"
                />
                <input
                  value={customUrl}
                  onChange={(e) => setCustomUrl(e.target.value)}
                  placeholder="Apply URL (optional)"
                  className="h-10 px-3 rounded-xl border border-neutral-200 bg-white text-sm"
                />
                <input
                  value={customEmail}
                  onChange={(e) => setCustomEmail(e.target.value)}
                  placeholder="Hiring email (optional)"
                  className="h-10 px-3 rounded-xl border border-neutral-200 bg-white text-sm"
                />
              </div>
              <textarea
                value={customJdText}
                onChange={(e) => setCustomJdText(e.target.value)}
                rows={5}
                placeholder="Paste the full job description here..."
                className="w-full rounded-xl border border-neutral-200 bg-white p-3 text-sm"
              />
              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={scoringCustom || !profile}
                  className="h-10 px-5 rounded-xl bg-neutral-900 text-white text-sm font-bold disabled:opacity-40"
                >
                  {scoringCustom ? "Scoring..." : `Score JD & Auto-Apply if ≥ ${minScore}%`}
                </button>
              </div>
            </form>
          )}

          {stats.length > 0 && (
            <div className="flex flex-wrap gap-2 pt-1">
              {stats.map((s) => (
                <span
                  key={s.source}
                  className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-neutral-100 text-xs font-semibold text-neutral-700"
                >
                  <span className="w-2 h-2 rounded-full bg-emerald-500" />
                  {s.name}: {s.fetchedJobs} jobs ({s.scannedBoards}{" "}
                  {s.scannedBoards === 1 ? "board" : "boards"})
                </span>
              ))}
            </div>
          )}
        </section>

        {/* Results / Applications Section */}
        {tab === "matches" ? (
          <section className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setFilter("all")}
                  className={`h-9 px-3.5 rounded-full text-xs font-bold ${
                    filter === "all"
                      ? "bg-neutral-900 text-white"
                      : "bg-white border border-neutral-200 text-neutral-700"
                  }`}
                >
                  All Ranked ({jobs.length})
                </button>
                <button
                  type="button"
                  onClick={() => setFilter("eligible")}
                  className={`h-9 px-3.5 rounded-full text-xs font-bold inline-flex items-center gap-1 ${
                    filter === "eligible"
                      ? "bg-emerald-600 text-white"
                      : "bg-white border border-neutral-200 text-emerald-700"
                  }`}
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>
                    {minScore}%+ Eligible ({eligibleCount})
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => setFilter("applied")}
                  className={`h-9 px-3.5 rounded-full text-xs font-bold ${
                    filter === "applied"
                      ? "bg-rose-500 text-white"
                      : "bg-white border border-neutral-200 text-neutral-700"
                  }`}
                >
                  Processed ({jobs.filter((j) => j.application).length})
                </button>
              </div>
            </div>

            {loadingState ? (
              <div className="rounded-3xl bg-white border border-neutral-200 p-10 text-center text-sm text-neutral-500">
                Loading your local workspace...
              </div>
            ) : filteredJobs.length === 0 ? (
              <div className="rounded-3xl bg-white border border-neutral-200 p-10 text-center space-y-2">
                <p className="font-serif text-2xl text-neutral-800">No scored jobs yet</p>
                <p className="text-sm text-neutral-500">
                  Upload your resume above and click <strong>Find & Match Jobs</strong> (or paste a
                  custom JD) to see ranked match scores.
                </p>
              </div>
            ) : (
              <div className="space-y-3.5">
                {filteredJobs.map((job) => (
                  <JobCard
                    key={job.id}
                    job={job}
                    threshold={minScore}
                    applyingId={applyingId}
                    onApply={(id) => handleApplyJob(id)}
                    onOpenDraft={(j) => setDraftJob(j)}
                  />
                ))}
              </div>
            )}
          </section>
        ) : (
          <section className="rounded-[28px] bg-white border border-neutral-200 p-5 sm:p-7 shadow-[0_20px_60px_rgba(23,23,23,0.08)] space-y-4">
            <h2 className="font-serif text-3xl text-neutral-900">Applications & Queued Outreach</h2>
            {applications.length === 0 ? (
              <p className="text-sm text-neutral-500">
                No applications queued or sent yet. Roles scoring {minScore}%+ appear here
                automatically when you scan.
              </p>
            ) : (
              <div className="divide-y divide-neutral-200">
                {applications.map((app) => {
                  const matched = jobs.find((j) => j.id === app.jobId);
                  return (
                    <div
                      key={app.id}
                      className="py-4 flex flex-wrap items-center justify-between gap-3"
                    >
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-xs font-bold tabular-nums">
                            {app.matchScore}% match
                          </span>
                          <strong className="text-sm text-neutral-900">
                            {app.title} @ {app.company}
                          </strong>
                          <span className="px-2 py-0.5 rounded-full bg-neutral-100 text-xs font-semibold text-neutral-700">
                            {app.status} · {app.applyMethod}
                          </span>
                        </div>
                        {app.notes && <p className="text-xs text-neutral-500">{app.notes}</p>}
                      </div>

                      <div className="flex items-center gap-2">
                        {matched && (
                          <button
                            type="button"
                            onClick={() => setDraftJob(matched)}
                            className="h-9 px-3.5 rounded-xl border border-neutral-200 text-xs font-bold hover:border-neutral-900"
                          >
                            Open Draft / Send
                          </button>
                        )}
                        {app.status !== "applied" && (
                          <button
                            type="button"
                            onClick={() =>
                              handleMarkApplied(app.jobId, app.draftSubject, app.draftBody)
                            }
                            className="inline-flex items-center gap-1 h-9 px-3.5 rounded-xl bg-emerald-600 text-white text-xs font-bold"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            Mark Applied
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        )}
      </main>

      {draftJob && (
        <DraftModal
          job={draftJob}
          onClose={() => setDraftJob(null)}
          onApplyWithMode={(id, mode, rec) => handleApplyJob(id, mode, rec)}
          onMarkApplied={handleMarkApplied}
        />
      )}

      {showSettings && settings && (
        <SettingsModal
          settings={settings}
          onClose={() => setShowSettings(false)}
          onSave={handleSaveSettings}
        />
      )}
    </div>
  );
}
